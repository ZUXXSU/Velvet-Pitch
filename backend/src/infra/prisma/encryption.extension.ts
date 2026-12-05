import { Prisma } from '../../generated/prisma/client.js';
import { maskEmail, maskPhone } from '../../common/mask.js';
import type { CryptoService } from '../crypto/crypto.service.js';

export interface PlainCreatorContact {
  creatorId: string;
  email: string;
  phone: string | null;
  whatsapp: string | null;
}

export interface CreatorContactInput {
  email: string;
  phone?: string | null;
  whatsapp?: string | null;
}

export interface PlainOauthToken {
  socialAccountId: string;
  accessToken: string;
  refreshToken: string | null;
  scopes: string[];
  expiresAt: Date | null;
}

export interface OauthTokenInput {
  accessToken: string;
  refreshToken?: string | null;
  scopes?: string[];
  expiresAt?: Date | null;
}

export function createEncryptionExtension(crypto: CryptoService) {
  return Prisma.defineExtension((client) =>
    client.$extends({
      name: 'velvet-encryption',
      model: {
        creatorContact: {
          async upsertPlain(creatorId: string, input: CreatorContactInput) {
            const email = input.email.trim().toLowerCase();
            const phone = input.phone ? `+91${input.phone.replace(/\D/g, '').slice(-10)}` : null;
            const whatsapp = input.whatsapp ? `+91${input.whatsapp.replace(/\D/g, '').slice(-10)}` : null;
            const data = {
              emailEnc: await crypto.encrypt(email),
              phoneEnc: await crypto.encryptNullable(phone),
              whatsappEnc: await crypto.encryptNullable(whatsapp),
              emailHash: crypto.blindIndexEmail(email),
              phoneHash: phone ? crypto.blindIndexPhone(phone) : null,
              whatsappHash: whatsapp ? crypto.blindIndexPhone(whatsapp) : null,
              emailMasked: maskEmail(email),
              phoneMasked: whatsapp ? maskPhone(whatsapp) : phone ? maskPhone(phone) : null,
            };
            return client.creatorContact.upsert({
              where: { creatorId },
              create: { creatorId, ...data },
              update: data,
              select: { creatorId: true, emailMasked: true, phoneMasked: true },
            });
          },
          async findPlain(creatorId: string): Promise<PlainCreatorContact | null> {
            const row = await client.creatorContact.findUnique({ where: { creatorId } });
            if (!row) return null;
            return {
              creatorId,
              email: await crypto.decrypt(row.emailEnc),
              phone: await crypto.decryptNullable(row.phoneEnc),
              whatsapp: await crypto.decryptNullable(row.whatsappEnc),
            };
          },
          async findCreatorIdByEmail(email: string): Promise<string | null> {
            const row = await client.creatorContact.findFirst({ where: { emailHash: crypto.blindIndexEmail(email) }, select: { creatorId: true } });
            return row?.creatorId ?? null;
          },
          async findCreatorIdByPhone(phone: string): Promise<string | null> {
            const hash = crypto.blindIndexPhone(phone);
            const row = await client.creatorContact.findFirst({
              where: { OR: [{ whatsappHash: hash }, { phoneHash: hash }] },
              select: { creatorId: true },
            });
            return row?.creatorId ?? null;
          },
        },
        oauthToken: {
          async upsertPlain(socialAccountId: string, input: OauthTokenInput) {
            const data = {
              accessTokenEnc: await crypto.encrypt(input.accessToken),
              refreshTokenEnc: await crypto.encryptNullable(input.refreshToken),
              scopes: input.scopes ?? [],
              expiresAt: input.expiresAt ?? null,
              refreshedAt: new Date(),
            };
            return client.oauthToken.upsert({
              where: { socialAccountId },
              create: { socialAccountId, ...data },
              update: data,
              select: { id: true, expiresAt: true },
            });
          },
          async findPlain(socialAccountId: string): Promise<PlainOauthToken | null> {
            const row = await client.oauthToken.findUnique({ where: { socialAccountId } });
            if (!row) return null;
            return {
              socialAccountId,
              accessToken: await crypto.decrypt(row.accessTokenEnc),
              refreshToken: await crypto.decryptNullable(row.refreshTokenEnc),
              scopes: row.scopes,
              expiresAt: row.expiresAt,
            };
          },
        },
        payoutAccount: {
          async revealAccountNumber(id: string): Promise<string | null> {
            const row = await client.payoutAccount.findUnique({ where: { id }, select: { accountNumberEnc: true } });
            return row ? crypto.decrypt(row.accountNumberEnc) : null;
          },
          async encryptAccountNumber(accountNumber: string) {
            const normalized = accountNumber.replace(/\s/g, '');
            return {
              accountNumberEnc: await crypto.encrypt(normalized),
              accountNumberHash: crypto.blindIndex(normalized),
              accountLast4: normalized.slice(-4),
            };
          },
        },
        kycDocument: {
          async revealNumber(id: string): Promise<string | null> {
            const row = await client.kycDocument.findUnique({ where: { id }, select: { numberEnc: true } });
            return row?.numberEnc ? crypto.decrypt(row.numberEnc) : null;
          },
          async encryptNumber(value: string) {
            const normalized = value.replace(/\s/g, '').toUpperCase();
            return {
              numberEnc: await crypto.encrypt(normalized),
              numberHash: crypto.blindIndex(normalized),
              last4: normalized.slice(-4),
            };
          },
        },
      },
    }),
  );
}
