import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CryptoService } from '../../../infra/crypto/crypto.service.js';
import { AppError } from '../../../common/errors.js';
import { hashPassword, needsRehash, verifyPassword } from './password.util.js';

export const SET_PASSWORD_TTL_HOURS = 72;

@Injectable()
export class PasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  hash(password: string): Promise<string> {
    return hashPassword(password);
  }

  verify(hash: string | null | undefined, password: string): Promise<boolean> {
    return verifyPassword(hash, password);
  }

  needsRehash(hash: string): boolean {
    return needsRehash(hash);
  }

  async issueSetPasswordToken(userId: string, ttlHours = SET_PASSWORD_TTL_HOURS): Promise<{ token: string; expiresAt: Date }> {
    const token = this.crypto.randomToken(32);
    const expiresAt = new Date(Date.now() + ttlHours * 3600_000);
    await this.prisma.passwordReset.create({ data: { userId, tokenHash: this.crypto.sha256(token), expiresAt } });
    return { token, expiresAt };
  }

  async consumeToken(token: string): Promise<string> {
    const reset = await this.prisma.passwordReset.findUnique({ where: { tokenHash: this.crypto.sha256(token) } });
    if (!reset || reset.usedAt || reset.expiresAt.getTime() < Date.now()) {
      throw new AppError('INVALID_TOKEN', 'This link is invalid or has expired', 400);
    }
    const used = await this.prisma.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count === 0) throw new AppError('INVALID_TOKEN', 'This link was already used', 400);
    return reset.userId;
  }

  async setPassword(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { kind: true, email: true } });
    if (!user || user.kind === 'creator') throw new AppError('FORBIDDEN', 'Password sign-in is not available for this account', 403);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(password),
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
        emailVerifiedAt: user.email ? new Date() : undefined,
        status: 'active',
      },
    });
  }
}
