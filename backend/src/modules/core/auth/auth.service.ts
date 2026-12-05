import { Injectable, Logger } from '@nestjs/common';
import {
  tierForFollowers,
  type AuthTokens,
  type BrandSignupBody,
  type CreatorSignupBody,
  type OtpSendBody,
  type OtpSent,
} from '@velvet/shared';
import { ConfigService } from '../../../config/config.service.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { QueueService } from '../../../infra/queue/queue.service.js';
import { AppError } from '../../../common/errors.js';
import { maskEmail, maskPhone } from '../../../common/mask.js';
import { AuditService } from '../audit/audit.service.js';
import { MeService } from '../me/me.service.js';
import { EMAIL_JOBS } from '../notifications/notification.service.js';
import { GoogleIdVerifier } from './google-id.verifier.js';
import { MfaService } from './mfa.service.js';
import { OtpService, type SignupPayload } from './otp.service.js';
import { hashPassword, needsRehash, verifyPassword } from './password.util.js';
import { PasswordService } from './password.service.js';
import { SessionService, type IssuedTokens, type SessionContext } from './session.service.js';
import { TokenService } from './token.service.js';
import { APP_NAME } from '../../../common/app-name.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { isTestEmail, isTestLabel } from '../../marketplace/test-data.js';

const MAX_FAILED_LOGINS = 10;
const LOCK_MINUTES = 15;
const RESET_TTL_MIN = 30;

export interface AuthResult {
  tokens: IssuedTokens;
  body: AuthTokens;
}

export interface MfaChallengeResult {
  mfaRequired: true;
  mfaToken: string;
  enrollmentRequired?: boolean;
  methods: ('totp' | 'webauthn')[];
}

type CreatorPayload = SignupPayload & { type: 'creator' } & CreatorSignupBody;
type BrandPayload = SignupPayload & {
  type: 'brand';
  companyName: string;
  gstin: string;
  workEmail: string;
  phone: string;
  passwordHash: string;
  contactName?: string;
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly mfa: MfaService,
    private readonly google: GoogleIdVerifier,
    private readonly me: MeService,
    private readonly audit: AuditService,
    private readonly queue: QueueService,
    private readonly passwords: PasswordService,
  ) {}

  async sendOtp(body: OtpSendBody, ip?: string): Promise<OtpSent> {
    return body.purpose === 'signup' ? this.otp.resendSignup(body.channel, body.identifier, ip) : this.otp.sendLogin(body.channel, body.identifier, ip);
  }

  async verifyOtp(otpId: string, code: string, ctx: SessionContext): Promise<AuthResult> {
    const challenge = await this.otp.verify(otpId, code);
    if (challenge.purpose === 'login') {
      const user = await this.prisma.user.findUniqueOrThrow({ where: { id: challenge.userId! }, select: { id: true, kind: true } });
      if (user.kind === 'admin') throw new AppError('FORBIDDEN', 'Staff accounts must sign in with password and MFA', 403);
      const now = new Date();
      await this.prisma.user.update({
        where: { id: user.id },
        data: challenge.channel === 'email' ? { emailVerifiedAt: now } : { phoneVerifiedAt: now },
      });
      await this.audit.record({ actorId: user.id, actorType: 'user', action: 'auth.login', entityType: 'user', entityId: user.id, data: { method: 'otp', channel: challenge.channel }, ip: ctx.ip });
      return this.complete(user.id, ['otp'], ctx, false);
    }
    const payload = challenge.payload!;
    const userId = payload.type === 'creator' ? await this.createCreator(payload as CreatorPayload) : await this.createBrand(payload as BrandPayload);
    await this.audit.record({ actorId: userId, actorType: 'user', action: `auth.signup.${payload.type}`, entityType: 'user', entityId: userId, ip: ctx.ip });
    this.sendWelcome(userId, payload).catch((err: Error) => this.logger.warn(`welcome email failed: ${err.message}`));
    return this.complete(userId, ['otp'], ctx, true);
  }

  async creatorSignup(body: CreatorSignupBody, ip?: string): Promise<OtpSent> {
    const emailHash = this.crypto.blindIndexEmail(body.email);
    const phoneHash = this.crypto.blindIndexPhone(body.whatsapp);
    const handle = `@${body.instagram}`;
    const [userClash, contactClash, handleClash] = await Promise.all([
      this.prisma.user.findFirst({ where: { OR: [{ emailHash }, { phoneHash }] }, select: { id: true } }),
      this.prisma.creatorContact.findFirst({ where: { OR: [{ emailHash }, { whatsappHash: phoneHash }, { phoneHash }] }, select: { creatorId: true } }),
      this.prisma.creator.findUnique({ where: { handle }, select: { id: true } }),
    ]);
    if (userClash || contactClash) throw AppError.conflict('ALREADY_REGISTERED', 'An account already exists with this email or WhatsApp number. Sign in instead.');
    if (handleClash) throw AppError.conflict('ALREADY_REGISTERED', 'This Instagram handle is already registered', { field: 'instagram' });
    const payload: CreatorPayload = { type: 'creator', ...body };
    return this.otp.startSignup('whatsapp', body.whatsapp, payload, ip);
  }

  async brandSignup(body: BrandSignupBody, ip?: string): Promise<OtpSent> {
    const emailHash = this.crypto.blindIndexEmail(body.workEmail);
    const [userClash, gstClash] = await Promise.all([
      this.prisma.user.findFirst({ where: { OR: [{ emailHash }, { email: body.workEmail }] }, select: { id: true } }),
      this.prisma.brand.findUnique({ where: { gstin: body.gstin }, select: { id: true } }),
    ]);
    if (userClash) throw AppError.conflict('ALREADY_REGISTERED', 'An account already exists with this work email. Sign in instead.');
    if (gstClash) throw AppError.conflict('ALREADY_REGISTERED', 'A brand with this GSTIN is already registered. Ask your team owner for an invite.', { field: 'gstin' });
    const payload: BrandPayload = {
      type: 'brand',
      companyName: body.companyName,
      gstin: body.gstin,
      workEmail: body.workEmail,
      phone: body.phone,
      contactName: body.contactName,
      passwordHash: await hashPassword(body.password),
    };
    return this.otp.startSignup('email', body.workEmail, payload, ip);
  }

  async login(email: string, password: string, ctx: SessionContext): Promise<AuthResult | MfaChallengeResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, kind: true, status: true, passwordHash: true, lockedUntil: true, failedLoginCount: true, mfaEnabled: true },
    });
    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new AppError('ACCOUNT_LOCKED', 'Too many failed attempts. Try again later or reset your password.', 429);
    }
    const ok = await verifyPassword(user?.passwordHash, password);
    if (!user || !ok || user.kind === 'creator') {
      if (user) {
        const failed = user.failedLoginCount + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: failed, lockedUntil: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
        });
        await this.audit.record({ actorId: user.id, actorType: 'user', action: 'auth.login_failed', entityType: 'user', entityId: user.id, ip: ctx.ip });
      }
      throw new AppError('INVALID_CREDENTIALS', 'Incorrect email or password', 401);
    }
    if (user.status === 'suspended' || user.status === 'deleted') throw new AppError('ACCOUNT_SUSPENDED', 'This account is not active', 403);
    if (user.passwordHash && needsRehash(user.passwordHash)) {
      await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
    }
    if (user.kind === 'admin' || user.mfaEnabled) {
      return this.mfaChallenge(user.id, ['pwd'], ctx.clientType);
    }
    await this.audit.record({ actorId: user.id, actorType: 'user', action: 'auth.login', entityType: 'user', entityId: user.id, data: { method: 'pwd' }, ip: ctx.ip });
    return this.complete(user.id, ['pwd'], ctx, false);
  }

  async loginWithGoogle(idToken: string, ctx: SessionContext): Promise<AuthResult | MfaChallengeResult> {
    const identity = await this.google.verify(idToken);
    if (!identity.emailVerified) throw new AppError('INVALID_CREDENTIALS', 'Your Google email is not verified', 401);
    const emailHash = this.crypto.blindIndexEmail(identity.email);
    let user = await this.prisma.user.findUnique({ where: { googleSub: identity.sub }, select: { id: true, kind: true, status: true, mfaEnabled: true } });
    if (!user) {
      user = await this.prisma.user.findFirst({
        where: { OR: [{ emailHash }, { email: identity.email }] },
        select: { id: true, kind: true, status: true, mfaEnabled: true },
      });
      if (!user) {
        const creatorId = await this.prisma.creatorContact.findCreatorIdByEmail(identity.email);
        if (creatorId) {
          const creator = await this.prisma.creator.findUnique({ where: { id: creatorId }, select: { user: { select: { id: true, kind: true, status: true, mfaEnabled: true } } } });
          user = creator?.user ?? null;
        }
      }
      if (!user) throw new AppError('ACCOUNT_NOT_FOUND', `No ${APP_NAME} account uses this Google email yet`, 404, { email: identity.email });
      await this.prisma.user.update({ where: { id: user.id }, data: { googleSub: identity.sub } });
    }
    if (user.status === 'suspended' || user.status === 'deleted') throw new AppError('ACCOUNT_SUSPENDED', 'This account is not active', 403);
    if (user.kind === 'admin' || user.mfaEnabled) return this.mfaChallenge(user.id, ['google'], ctx.clientType);
    await this.audit.record({ actorId: user.id, actorType: 'user', action: 'auth.login', entityType: 'user', entityId: user.id, data: { method: 'google' }, ip: ctx.ip });
    return this.complete(user.id, ['google'], ctx, false);
  }

  async verifyMfa(mfaToken: string, code: string, ctx: SessionContext): Promise<AuthResult> {
    const claims = await this.tokens.verifyMfa(mfaToken);
    await this.mfa.verifyTotp(claims.sub, code);
    await this.audit.record({ actorId: claims.sub, actorType: 'user', action: 'auth.login', entityType: 'user', entityId: claims.sub, data: { method: [...claims.amr, 'totp'].join('+') }, ip: ctx.ip });
    return this.complete(claims.sub, [...claims.amr, 'totp', 'mfa'], ctx, false, true);
  }

  async verifyMfaWebauthn(mfaToken: string, response: Record<string, unknown>, ctx: SessionContext): Promise<AuthResult> {
    const claims = await this.tokens.verifyMfa(mfaToken);
    await this.mfa.webauthnAuthVerify(claims.sub, response);
    await this.audit.record({ actorId: claims.sub, actorType: 'user', action: 'auth.login', entityType: 'user', entityId: claims.sub, data: { method: [...claims.amr, 'webauthn'].join('+') }, ip: ctx.ip });
    return this.complete(claims.sub, [...claims.amr, 'webauthn', 'mfa'], ctx, false, true);
  }

  async mfaWebauthnOptions(mfaToken: string) {
    const claims = await this.tokens.verifyMfa(mfaToken);
    return this.mfa.webauthnAuthOptions(claims.sub);
  }

  async enrollTotpWithMfaToken(mfaToken: string) {
    const claims = await this.tokens.verifyMfa(mfaToken);
    if (await this.mfa.hasAnyFactor(claims.sub)) throw new AppError('FORBIDDEN', 'MFA is already set up; verify with your existing factor', 403);
    return this.mfa.totpSetup(claims.sub);
  }

  async enableTotpWithMfaToken(mfaToken: string, code: string, ctx: SessionContext): Promise<AuthResult> {
    const claims = await this.tokens.verifyMfa(mfaToken);
    if (await this.mfa.hasAnyFactor(claims.sub)) throw new AppError('FORBIDDEN', 'MFA is already set up', 403);
    await this.mfa.totpEnable(claims.sub, code);
    return this.complete(claims.sub, [...claims.amr, 'totp', 'mfa'], ctx, false, true);
  }

  async refresh(refreshToken: string, ctx: SessionContext): Promise<AuthResult> {
    const tokens = await this.sessions.refresh(refreshToken, ctx);
    return { tokens, body: await this.toBody(tokens, false) };
  }

  async switchBrand(user: AuthUser, brandId: string, ctx: SessionContext): Promise<AuthResult> {
    const member = await this.prisma.brandMember.findFirst({
      where: { userId: user.userId, brandId, removedAt: null, brand: { deletedAt: null } },
      select: { brandId: true },
    });
    if (!member) throw AppError.forbidden('You are not a member of this brand');
    const current = await this.prisma.authSession.findUnique({ where: { id: user.sessionId }, select: { amr: true, mfaAt: true } });
    const tokens = await this.sessions.issue(user.userId, current?.amr ?? user.amr ?? [], ctx, { brandId, mfa: Boolean(current?.mfaAt) });
    await this.sessions.revoke(user.sessionId, 'switch_brand');
    await this.audit.record({ actorId: user.userId, action: 'auth.switch_brand', entityType: 'brand', entityId: brandId });
    return { tokens, body: await this.toBody(tokens, false) };
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.sessions.revoke(sessionId, 'logout');
    await this.audit.record({ actorId: userId, action: 'auth.logout', entityType: 'auth_session', entityId: sessionId });
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, kind: true, name: true, status: true, email: true } });
    if (!user || !user.email || user.kind === 'creator' || user.status !== 'active') return;
    const recent = await this.prisma.passwordReset.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
    if (recent >= 3) return;
    const token = this.crypto.randomToken(32);
    await this.prisma.passwordReset.create({
      data: { userId: user.id, tokenHash: this.crypto.sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MIN * 60_000) },
    });
    const base = (user.kind === 'admin' ? this.config.get('PUBLIC_ADMIN_URL') : this.config.get('PUBLIC_WEB_URL')).replace(/\/$/, '');
    await this.queue.enqueue('email', EMAIL_JOBS.send, {
      to: user.email,
      template: 'password_reset',
      data: { name: user.name, resetUrl: `${base}/reset-password/?token=${encodeURIComponent(token)}`, ttlMinutes: RESET_TTL_MIN },
    });
    await this.audit.record({ actorId: user.id, actorType: 'user', action: 'auth.password_reset_requested', entityType: 'user', entityId: user.id });
  }

  async resetPassword(token: string, password: string, action: 'reset' | 'set' = 'reset'): Promise<string> {
    const userId = await this.passwords.consumeToken(token);
    await this.passwords.setPassword(userId, password);
    await this.sessions.revokeAllForUser(userId, action === 'set' ? 'password_set' : 'password_reset');
    await this.audit.record({ actorId: userId, actorType: 'user', action: `auth.password_${action}`, entityType: 'user', entityId: userId });
    return userId;
  }

  async setPasswordAndSignIn(token: string, password: string, ctx: SessionContext): Promise<AuthResult | MfaChallengeResult> {
    const userId = await this.resetPassword(token, password, 'set');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { kind: true, mfaEnabled: true } });
    if (user.kind === 'admin' || user.mfaEnabled) return this.mfaChallenge(userId, ['pwd'], ctx.clientType);
    return this.complete(userId, ['pwd'], ctx, true);
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true, kind: true } });
    if (user.kind === 'creator') throw new AppError('FORBIDDEN', 'Creator accounts sign in with OTP', 403);
    if (!(await verifyPassword(user.passwordHash, current))) throw new AppError('INVALID_CREDENTIALS', 'Current password is incorrect', 400);
    if (current === next) throw new AppError('VALIDATION_FAILED', 'New password must be different', 400);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() } });
    await this.sessions.revokeAllForUser(userId, 'password_change', sessionId);
    await this.audit.record({ actorId: userId, action: 'auth.password_change', entityType: 'user', entityId: userId });
  }

  private async mfaChallenge(userId: string, amr: string[], clientType: string): Promise<MfaChallengeResult> {
    const [totp, passkeys] = await Promise.all([this.mfa.hasTotp(userId), this.prisma.webauthnCredential.count({ where: { userId } })]);
    const methods: ('totp' | 'webauthn')[] = [];
    if (totp) methods.push('totp');
    if (passkeys) methods.push('webauthn');
    const mfaToken = await this.tokens.signMfa({ sub: userId, amr, clientType });
    return { mfaRequired: true, mfaToken, methods, ...(methods.length ? {} : { enrollmentRequired: true }) };
  }

  private async complete(userId: string, amr: string[], ctx: SessionContext, isNewUser: boolean, mfa = false): Promise<AuthResult> {
    const tokens = await this.sessions.issue(userId, amr, ctx, { mfa });
    return { tokens, body: await this.toBody(tokens, isNewUser) };
  }

  private async toBody(tokens: IssuedTokens, isNewUser: boolean): Promise<AuthTokens> {
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user: await this.me.build(tokens.userId, tokens.brandId),
      isNewUser,
    };
  }

  private async createCreator(p: CreatorPayload): Promise<string> {
    const email = p.email.toLowerCase();
    const whatsapp = `+91${p.whatsapp.replace(/\D/g, '').slice(-10)}`;
    const emailHash = this.crypto.blindIndexEmail(email);
    const phoneHash = this.crypto.blindIndexPhone(whatsapp);
    const contact = {
      emailEnc: await this.crypto.encrypt(email),
      whatsappEnc: await this.crypto.encrypt(whatsapp),
      phoneEnc: await this.crypto.encrypt(whatsapp),
      emailHash,
      whatsappHash: phoneHash,
      phoneHash,
      emailMasked: maskEmail(email),
      phoneMasked: maskPhone(whatsapp),
    };
    const monthlyFree = this.config.get('MONTHLY_FREE_CREDITS');
    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const resetsOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const dob = p.dateOfBirth ? new Date(`${p.dateOfBirth}T00:00:00Z`) : null;
    const isMinor = dob ? Date.now() - dob.getTime() < 18 * 365.25 * 86_400_000 : false;
    const defaultCategory = (await this.prisma.category.findFirst({ where: { key: 'lifestyle' }, select: { key: true } }))
      ?? (await this.prisma.category.findFirst({ where: { active: true }, orderBy: { position: 'asc' }, select: { key: true } }));
    if (!defaultCategory) throw new AppError('INTERNAL', 'Reference data missing: run the database seed', 500);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { kind: 'creator', name: p.name, emailHash, phoneHash, phoneVerifiedAt: now, dateOfBirth: dob, settings: { create: {} } },
          select: { id: true },
        });
        const creator = await tx.creator.create({
          data: {
            userId: user.id,
            name: p.name,
            isTest: isTestLabel(p.name) || isTestEmail(p.email),
            handle: `@${p.instagram}`,
            categoryKey: defaultCategory.key,
            tier: tierForFollowers(0),
            yearsExperience: p.yearsExperience,
            onboardingStage: 'profile',
            isMinor,
            contact: { create: contact },
            socialAccounts: {
              create: [
                { platform: 'instagram', username: p.instagram, connected: false, status: 'disconnected' },
                ...(p.youtube ? [{ platform: 'youtube' as const, username: p.youtube, connected: false, status: 'disconnected' as const }] : []),
              ],
            },
          },
          select: { id: true },
        });
        await tx.creditWallet.create({
          data: {
            creatorId: creator.id,
            balance: monthlyFree,
            monthlyFree,
            periodStart,
            resetsOn,
            ledger: {
              create: {
                delta: monthlyFree,
                reason: 'monthly_free',
                label: 'Monthly free credits',
                balanceAfter: monthlyFree,
                idempotencyKey: `signup:${creator.id}`,
              },
            },
          },
        });
        return user.id;
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw AppError.conflict('ALREADY_REGISTERED', 'An account already exists with these details. Sign in instead.');
      throw err;
    }
  }

  private async createBrand(p: BrandPayload): Promise<string> {
    const email = p.workEmail.toLowerCase();
    const phone = `+91${p.phone.replace(/\D/g, '').slice(-10)}`;
    const defaultCategory = await this.prisma.category.findFirst({ where: { active: true }, orderBy: { position: 'asc' }, select: { key: true } });
    if (!defaultCategory) throw new AppError('INTERNAL', 'Reference data missing: run the database seed', 500);
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            kind: 'brand_member',
            name: p.contactName ?? p.companyName,
            email,
            phone,
            emailHash: this.crypto.blindIndexEmail(email),
            phoneHash: this.crypto.blindIndexPhone(phone),
            emailVerifiedAt: now,
            passwordHash: p.passwordHash,
            passwordChangedAt: now,
            settings: { create: {} },
          },
          select: { id: true },
        });
        await tx.brand.create({
          data: {
            name: p.companyName,
            isTest: isTestLabel(p.companyName) || isTestEmail(email),
            gstin: p.gstin,
            stateCode: p.gstin.slice(0, 2),
            categoryKey: defaultCategory.key,
            status: 'pending',
            billingEmail: email,
            settings: { create: {} },
            members: { create: { userId: user.id, role: 'owner', joinedAt: now } },
          },
        });
        return user.id;
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw AppError.conflict('ALREADY_REGISTERED', 'An account or brand already exists with these details.');
      throw err;
    }
  }

  private async sendWelcome(userId: string, payload: SignupPayload): Promise<void> {
    const to = payload.type === 'creator' ? String((payload as CreatorPayload).email) : String((payload as BrandPayload).workEmail);
    const name = payload.type === 'creator' ? (payload as CreatorPayload).name : ((payload as BrandPayload).contactName ?? (payload as BrandPayload).companyName);
    await this.queue.enqueue('email', EMAIL_JOBS.send, {
      to,
      template: payload.type === 'creator' ? 'welcome_creator' : 'welcome_brand',
      data: { name, appUrl: this.config.get('PUBLIC_WEB_URL') },
    }, { jobId: `welcome-${userId}` });
  }
}
