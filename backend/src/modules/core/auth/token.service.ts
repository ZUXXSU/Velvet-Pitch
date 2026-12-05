import { Injectable } from '@nestjs/common';
import { createHash, createPublicKey, type KeyObject } from 'node:crypto';
import { errors as joseErrors, exportJWK, importPKCS8, jwtVerify, SignJWT, type JWK } from 'jose';
import { ConfigService } from '../../../config/config.service.js';
import { AppError } from '../../../common/errors.js';
import type { AccessTokenClaims } from '../../../common/types/auth-user.js';

const ACCESS_AUDIENCE = 'velvet-api';
const MFA_AUDIENCE = 'velvet-mfa';
const ALG = 'EdDSA';

type SigningKey = Awaited<ReturnType<typeof importPKCS8>>;

export interface MfaTokenClaims {
  sub: string;
  amr: string[];
  clientType: string;
}

@Injectable()
export class TokenService {
  private privateKey: SigningKey | null = null;
  private readonly publicKey: KeyObject;
  readonly kid: string;
  private readonly issuer: string;

  constructor(private readonly config: ConfigService) {
    this.publicKey = createPublicKey(config.get('JWT_PRIVATE_KEY'));
    const spki = this.publicKey.export({ type: 'spki', format: 'der' });
    this.kid = createHash('sha256').update(spki).digest('base64url').slice(0, 16);
    this.issuer = new URL(config.get('PUBLIC_API_URL')).origin;
  }

  get accessTtlSec(): number {
    return this.config.get('ACCESS_TOKEN_TTL_SEC');
  }

  private async key(): Promise<SigningKey> {
    if (!this.privateKey) this.privateKey = await importPKCS8(this.config.get('JWT_PRIVATE_KEY'), ALG);
    return this.privateKey;
  }

  async signAccess(claims: AccessTokenClaims): Promise<string> {
    const { sub, ...rest } = claims;
    return new SignJWT({ ...rest })
      .setProtectedHeader({ alg: ALG, kid: this.kid, typ: 'at+jwt' })
      .setSubject(sub)
      .setIssuer(this.issuer)
      .setAudience(ACCESS_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.accessTtlSec}s`)
      .sign(await this.key());
  }

  async verifyAccess(token: string): Promise<AccessTokenClaims> {
    try {
      const { payload } = await jwtVerify(token, this.publicKey, {
        algorithms: [ALG],
        issuer: this.issuer,
        audience: ACCESS_AUDIENCE,
        typ: 'at+jwt',
        clockTolerance: 5,
      });
      if (!payload.sub || typeof payload.sid !== 'string' || typeof payload.knd !== 'string') throw AppError.unauthenticated('Malformed token');
      return payload as unknown as AccessTokenClaims;
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof joseErrors.JWTExpired) throw new AppError('UNAUTHENTICATED', 'Access token expired', 401, { reason: 'expired' });
      throw AppError.unauthenticated('Invalid access token');
    }
  }

  async signMfa(claims: MfaTokenClaims): Promise<string> {
    return new SignJWT({ amr: claims.amr, ct: claims.clientType })
      .setProtectedHeader({ alg: ALG, kid: this.kid, typ: 'mfa+jwt' })
      .setSubject(claims.sub)
      .setIssuer(this.issuer)
      .setAudience(MFA_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(await this.key());
  }

  async verifyMfa(token: string): Promise<MfaTokenClaims> {
    try {
      const { payload } = await jwtVerify(token, this.publicKey, {
        algorithms: [ALG],
        issuer: this.issuer,
        audience: MFA_AUDIENCE,
        typ: 'mfa+jwt',
      });
      return { sub: String(payload.sub), amr: (payload.amr as string[]) ?? [], clientType: String(payload.ct ?? 'web') };
    } catch {
      throw new AppError('INVALID_MFA', 'MFA session expired or invalid; sign in again', 401);
    }
  }

  async jwks(): Promise<{ keys: JWK[] }> {
    const jwk = await exportJWK(this.publicKey);
    return { keys: [{ ...jwk, kid: this.kid, alg: ALG, use: 'sig' }] };
  }
}
