import { Injectable } from '@nestjs/common';
import { authenticator } from 'otplib';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { ConfigService } from '../../../config/config.service.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { RedisService } from '../../../infra/redis/redis.service.js';
import { AppError } from '../../../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import { APP_NAME } from '../../../common/app-name.js';

authenticator.options = { window: 1, step: 30, digits: 6 };

const CHALLENGE_TTL_SEC = 300;
const PENDING_TOTP_TTL_SEC = 900;

@Injectable()
export class MfaService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async totpSetup(userId: string): Promise<{ secret: string; otpauthUrl: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, name: true } });
    const secret = authenticator.generateSecret(20);
    await this.redis.client.set(this.redis.key('totp', 'pending', userId), await this.crypto.encrypt(secret), 'EX', PENDING_TOTP_TTL_SEC);
    const label = user.email ?? user.name;
    return { secret, otpauthUrl: authenticator.keyuri(label, APP_NAME, secret) };
  }

  async totpEnable(userId: string, code: string): Promise<void> {
    const pendingKey = this.redis.key('totp', 'pending', userId);
    const enc = await this.redis.client.get(pendingKey);
    if (!enc) throw new AppError('INVALID_MFA', 'Start authenticator setup again', 400);
    const secret = await this.crypto.decrypt(enc);
    if (!authenticator.check(code, secret)) throw new AppError('INVALID_MFA', 'Incorrect authenticator code', 400);
    await this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: true, mfaTotpSecretEnc: await this.crypto.encrypt(secret) } });
    await this.redis.client.del(pendingKey);
    await this.audit.record({ actorId: userId, action: 'auth.mfa.totp_enabled', entityType: 'user', entityId: userId });
  }

  async hasTotp(userId: string): Promise<boolean> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { mfaEnabled: true, mfaTotpSecretEnc: true } });
    return Boolean(u?.mfaEnabled && u.mfaTotpSecretEnc);
  }

  async hasAnyFactor(userId: string): Promise<boolean> {
    if (await this.hasTotp(userId)) return true;
    return (await this.prisma.webauthnCredential.count({ where: { userId } })) > 0;
  }

  async verifyTotp(userId: string, code: string): Promise<void> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { mfaTotpSecretEnc: true } });
    if (!u?.mfaTotpSecretEnc) throw new AppError('INVALID_MFA', 'Authenticator app is not set up', 400);
    const attemptsKey = this.redis.key('totp', 'attempts', userId);
    const attempts = await this.redis.incrWithTtl(attemptsKey, 900);
    if (attempts > 10) throw new AppError('RATE_LIMITED', 'Too many MFA attempts, try again later', 429);
    const secret = await this.crypto.decrypt(u.mfaTotpSecretEnc);
    if (!authenticator.check(code, secret)) throw new AppError('INVALID_MFA', 'Incorrect authenticator code', 401);
    if (!(await this.redis.setNx(this.redis.key('totp', 'used', userId, code), '1', 90))) {
      throw new AppError('INVALID_MFA', 'This code was already used, wait for the next one', 401);
    }
    await this.redis.client.del(attemptsKey);
  }

  async listDevices(userId: string): Promise<Array<{ id: string; type: 'totp' | 'passkey'; name?: string; createdAt: string; lastUsedAt?: string }>> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        mfaEnabled: true,
        mfaTotpSecretEnc: true,
        createdAt: true,
        webauthnCredentials: { select: { id: true, name: true, createdAt: true, lastUsedAt: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    const devices: Array<{ id: string; type: 'totp' | 'passkey'; name?: string; createdAt: string; lastUsedAt?: string }> = [];
    if (user.mfaEnabled && user.mfaTotpSecretEnc) devices.push({ id: 'totp', type: 'totp', name: 'Authenticator app', createdAt: user.createdAt.toISOString() });
    for (const c of user.webauthnCredentials) {
      devices.push({
        id: c.id,
        type: 'passkey',
        name: c.name ?? 'Passkey',
        createdAt: c.createdAt.toISOString(),
        ...(c.lastUsedAt ? { lastUsedAt: c.lastUsedAt.toISOString() } : {}),
      });
    }
    return devices;
  }

  async removeDevice(userId: string, deviceId: string, requireFactor: boolean): Promise<void> {
    const devices = await this.listDevices(userId);
    const target = devices.find((d) => d.id === deviceId);
    if (!target) throw AppError.notFound('MFA device');
    if (requireFactor && devices.length <= 1) throw AppError.conflict('LAST_MFA_FACTOR', 'Add another authenticator or passkey before removing this one');
    if (target.type === 'totp') {
      await this.prisma.user.update({ where: { id: userId }, data: { mfaTotpSecretEnc: null, mfaEnabled: devices.length > 1 } });
    } else {
      await this.prisma.webauthnCredential.delete({ where: { id: target.id } });
      if (devices.length <= 1) await this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: false } });
    }
    await this.audit.record({ actorId: userId, action: `auth.mfa.${target.type}_removed`, entityType: 'user', entityId: userId });
  }

  async webauthnRegisterOptions(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, name: true, webauthnCredentials: { select: { id: true, transports: true } } },
    });
    const options = await generateRegistrationOptions({
      rpName: this.config.get('WEBAUTHN_RP_NAME'),
      rpID: this.config.get('WEBAUTHN_RP_ID'),
      userName: user.email ?? user.name,
      userDisplayName: user.name,
      userID: new TextEncoder().encode(userId),
      attestationType: 'none',
      excludeCredentials: user.webauthnCredentials.map((c) => ({ id: c.id, transports: c.transports as AuthenticatorTransportFuture[] })),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    });
    await this.redis.client.set(this.redis.key('webauthn', 'reg', userId), options.challenge, 'EX', CHALLENGE_TTL_SEC);
    return options;
  }

  async webauthnRegisterVerify(userId: string, response: Record<string, unknown>, name?: string): Promise<{ id: string }> {
    const key = this.redis.key('webauthn', 'reg', userId);
    const expectedChallenge = await this.redis.client.get(key);
    if (!expectedChallenge) throw new AppError('INVALID_MFA', 'Passkey registration expired, start again', 400);
    await this.redis.client.del(key);
    const verification = await verifyRegistrationResponse({
      response: response as unknown as RegistrationResponseJSON,
      expectedChallenge,
      expectedOrigin: this.config.webauthnOrigins,
      expectedRPID: this.config.get('WEBAUTHN_RP_ID'),
      requireUserVerification: true,
    }).catch((err: Error) => {
      throw new AppError('INVALID_MFA', `Passkey registration failed: ${err.message}`, 400);
    });
    if (!verification.verified || !verification.registrationInfo) throw new AppError('INVALID_MFA', 'Passkey could not be verified', 400);
    const info = verification.registrationInfo;
    await this.prisma.webauthnCredential.create({
      data: {
        id: info.credential.id,
        userId,
        publicKey: new Uint8Array(info.credential.publicKey),
        counter: BigInt(info.credential.counter),
        transports: info.credential.transports ?? [],
        deviceType: info.credentialDeviceType,
        backedUp: info.credentialBackedUp,
        name: name ?? 'Passkey',
      },
    });
    await this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
    await this.audit.record({ actorId: userId, action: 'auth.mfa.passkey_added', entityType: 'user', entityId: userId });
    return { id: info.credential.id };
  }

  async webauthnAuthOptions(userId: string) {
    const creds = await this.prisma.webauthnCredential.findMany({ where: { userId }, select: { id: true, transports: true } });
    if (!creds.length) throw new AppError('INVALID_MFA', 'No passkeys registered', 400);
    const options = await generateAuthenticationOptions({
      rpID: this.config.get('WEBAUTHN_RP_ID'),
      allowCredentials: creds.map((c) => ({ id: c.id, transports: c.transports as AuthenticatorTransportFuture[] })),
      userVerification: 'required',
    });
    await this.redis.client.set(this.redis.key('webauthn', 'auth', userId), options.challenge, 'EX', CHALLENGE_TTL_SEC);
    return options;
  }

  async webauthnAuthVerify(userId: string, response: Record<string, unknown>): Promise<void> {
    const key = this.redis.key('webauthn', 'auth', userId);
    const expectedChallenge = await this.redis.client.get(key);
    if (!expectedChallenge) throw new AppError('INVALID_MFA', 'Passkey challenge expired, try again', 400);
    await this.redis.client.del(key);
    const body = response as unknown as AuthenticationResponseJSON;
    const cred = await this.prisma.webauthnCredential.findFirst({ where: { id: body.id, userId } });
    if (!cred) throw new AppError('INVALID_MFA', 'Unknown passkey', 401);
    const verification = await verifyAuthenticationResponse({
      response: body,
      expectedChallenge,
      expectedOrigin: this.config.webauthnOrigins,
      expectedRPID: this.config.get('WEBAUTHN_RP_ID'),
      requireUserVerification: true,
      credential: {
        id: cred.id,
        publicKey: new Uint8Array(cred.publicKey),
        counter: Number(cred.counter),
        transports: cred.transports as AuthenticatorTransportFuture[],
      },
    }).catch((err: Error) => {
      throw new AppError('INVALID_MFA', `Passkey verification failed: ${err.message}`, 401);
    });
    if (!verification.verified) throw new AppError('INVALID_MFA', 'Passkey verification failed', 401);
    await this.prisma.webauthnCredential.update({
      where: { id: cred.id },
      data: { counter: BigInt(verification.authenticationInfo.newCounter), lastUsedAt: new Date() },
    });
  }
}
