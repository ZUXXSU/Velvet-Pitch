import { Injectable, Logger } from '@nestjs/common';
import { emailSchema, indianMobileSchema, type OtpChannel, type OtpPurpose, type OtpSent } from '@velvet/shared';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { RedisService } from '../../../infra/redis/redis.service.js';
import { OtpProvider } from '../../../infra/otp/otp.provider.js';
import { AppError } from '../../../common/errors.js';
import { maskTarget } from '../../../common/mask.js';

export const OTP_TTL_SEC = 300;
export const OTP_RESEND_AFTER_SEC = 30;
const OTP_MAX_ATTEMPTS = 5;
const SENDS_PER_10_MIN = 3;
const SENDS_PER_DAY = 10;
const SENDS_PER_IP_HOUR = 30;

export interface SignupPayload {
  type: 'creator' | 'brand';
  [key: string]: unknown;
}

export interface VerifiedChallenge {
  id: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  userId: string | null;
  targetHash: string;
  payload: SignupPayload | null;
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly redis: RedisService,
    private readonly provider: OtpProvider,
  ) {}

  normalizeTarget(channel: OtpChannel, identifier: string): { target: string; hash: string } {
    if (channel === 'email') {
      const parsed = emailSchema.safeParse(identifier);
      if (!parsed.success) throw new AppError('VALIDATION_FAILED', 'Enter a valid email address', 400);
      return { target: parsed.data, hash: this.crypto.blindIndexEmail(parsed.data) };
    }
    const parsed = indianMobileSchema.safeParse(identifier);
    if (!parsed.success) throw new AppError('VALIDATION_FAILED', 'Enter a valid Indian mobile number', 400);
    return { target: parsed.data, hash: this.crypto.blindIndexPhone(parsed.data) };
  }

  async sendLogin(channel: OtpChannel, identifier: string, ip?: string): Promise<OtpSent> {
    const { target, hash } = this.normalizeTarget(channel, identifier);
    const user = await this.findUserByTarget(channel, hash);
    const deliver = Boolean(user && user.status !== 'deleted' && user.status !== 'suspended');
    return this.issue({ channel, purpose: 'login', target, targetHash: hash, userId: deliver ? user!.id : null, ip, deliver });
  }

  async resendSignup(channel: OtpChannel, identifier: string, ip?: string): Promise<OtpSent> {
    const { target, hash } = this.normalizeTarget(channel, identifier);
    const pending = await this.prisma.otpChallenge.findFirst({
      where: { targetHash: hash, purpose: 'signup', consumedAt: null, payloadEnc: { not: null }, createdAt: { gte: new Date(Date.now() - 30 * 60_000) } },
      orderBy: { createdAt: 'desc' },
    });
    return this.issue({
      channel,
      purpose: 'signup',
      target,
      targetHash: hash,
      userId: null,
      ip,
      deliver: Boolean(pending),
      payloadEnc: pending?.payloadEnc ?? null,
    });
  }

  async startSignup(channel: OtpChannel, target: string, payload: SignupPayload, ip?: string): Promise<OtpSent> {
    const { target: normalized, hash } = this.normalizeTarget(channel, target);
    const payloadEnc = await this.crypto.encryptJson(payload);
    return this.issue({ channel, purpose: 'signup', target: normalized, targetHash: hash, userId: null, ip, deliver: true, payloadEnc });
  }

  async verify(otpId: string, code: string): Promise<VerifiedChallenge> {
    const challenge = await this.prisma.otpChallenge.findUnique({ where: { id: otpId } });
    if (!challenge || challenge.consumedAt) throw new AppError('INVALID_OTP', 'Invalid or expired code', 400);
    if (challenge.expiresAt.getTime() < Date.now()) throw new AppError('OTP_EXPIRED', 'This code has expired, request a new one', 400);
    if (challenge.attempts >= challenge.maxAttempts) throw new AppError('OTP_ATTEMPTS_EXCEEDED', 'Too many attempts, request a new code', 429);
    const updated = await this.prisma.otpChallenge.updateMany({
      where: { id: otpId, consumedAt: null, attempts: { lt: challenge.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    if (updated.count === 0) throw new AppError('OTP_ATTEMPTS_EXCEEDED', 'Too many attempts, request a new code', 429);
    const matches = this.crypto.safeEqual(this.crypto.hashOtp(challenge.id, code), challenge.codeHash);
    const deliverable = challenge.purpose === 'signup' ? Boolean(challenge.payloadEnc) : Boolean(challenge.userId);
    if (!matches || !deliverable) {
      const left = challenge.maxAttempts - challenge.attempts - 1;
      throw new AppError('INVALID_OTP', 'Incorrect code', 400, { attemptsLeft: Math.max(0, left) });
    }
    const consumed = await this.prisma.otpChallenge.updateMany({ where: { id: otpId, consumedAt: null }, data: { consumedAt: new Date() } });
    if (consumed.count === 0) throw new AppError('INVALID_OTP', 'Invalid or expired code', 400);
    return {
      id: challenge.id,
      channel: challenge.channel,
      purpose: challenge.purpose,
      userId: challenge.userId,
      targetHash: challenge.targetHash,
      payload: challenge.payloadEnc ? await this.crypto.decryptJson<SignupPayload>(challenge.payloadEnc) : null,
    };
  }

  private async findUserByTarget(channel: OtpChannel, hash: string) {
    if (channel === 'email') {
      const byUser = await this.prisma.user.findUnique({ where: { emailHash: hash }, select: { id: true, status: true } });
      if (byUser) return byUser;
      const contact = await this.prisma.creatorContact.findFirst({ where: { emailHash: hash }, select: { creator: { select: { user: { select: { id: true, status: true } } } } } });
      return contact?.creator.user ?? null;
    }
    return this.prisma.user.findUnique({ where: { phoneHash: hash }, select: { id: true, status: true } });
  }

  private async issue(input: {
    channel: OtpChannel;
    purpose: OtpPurpose;
    target: string;
    targetHash: string;
    userId: string | null;
    ip?: string;
    deliver: boolean;
    payloadEnc?: string | null;
  }): Promise<OtpSent> {
    await this.enforceLimits(input.targetHash, input.ip);
    const code = this.crypto.randomDigits(6);
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        channel: input.channel,
        purpose: input.purpose,
        targetHash: input.targetHash,
        targetMasked: maskTarget(input.channel, input.target),
        codeHash: 'pending',
        maxAttempts: OTP_MAX_ATTEMPTS,
        userId: input.userId,
        payloadEnc: input.payloadEnc ?? null,
        ip: input.ip ?? null,
        expiresAt: new Date(Date.now() + OTP_TTL_SEC * 1000),
      },
      select: { id: true, targetMasked: true },
    });
    await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { codeHash: this.crypto.hashOtp(challenge.id, code) } });
    let channel = input.channel;
    if (input.deliver) {
      try {
        const result = await this.provider.send({ channel: input.channel, to: input.target, code, purpose: input.purpose, ttlMinutes: OTP_TTL_SEC / 60 });
        channel = result.channel;
        if (result.providerRef) await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { providerRef: result.providerRef } });
      } catch (err) {
        this.logger.error(`OTP delivery failed via ${this.provider.name}: ${(err as Error).message}`);
        await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } });
        throw new AppError('OTP_DELIVERY_FAILED', 'We could not send the code right now, try another channel', 502);
      }
    }
    return {
      otpId: challenge.id,
      maskedTarget: challenge.targetMasked,
      channel,
      resendAfterSec: OTP_RESEND_AFTER_SEC,
      expiresInSec: OTP_TTL_SEC,
    };
  }

  private async enforceLimits(targetHash: string, ip?: string): Promise<void> {
    const gapKey = this.redis.key('otp', 'gap', targetHash);
    if (!(await this.redis.setNx(gapKey, '1', OTP_RESEND_AFTER_SEC))) {
      const ttl = await this.redis.client.ttl(gapKey);
      throw new AppError('OTP_SEND_LIMIT', 'Please wait before requesting another code', 429, { retryAfterSec: Math.max(1, ttl) });
    }
    const short = await this.redis.incrWithTtl(this.redis.key('otp', '10m', targetHash), 600);
    const day = await this.redis.incrWithTtl(this.redis.key('otp', '1d', targetHash), 86_400);
    if (short > SENDS_PER_10_MIN || day > SENDS_PER_DAY) {
      throw new AppError('OTP_SEND_LIMIT', 'Too many codes requested, try again later', 429);
    }
    if (ip) {
      const perIp = await this.redis.incrWithTtl(this.redis.key('otp', 'ip', ip), 3600);
      if (perIp > SENDS_PER_IP_HOUR) throw new AppError('OTP_SEND_LIMIT', 'Too many codes requested from this network', 429);
    }
  }
}
