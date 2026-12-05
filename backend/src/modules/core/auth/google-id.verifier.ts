import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { ConfigService } from '../../../config/config.service.js';
import { AppError } from '../../../common/errors.js';

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

@Injectable()
export class GoogleIdVerifier {
  private readonly jwks: JWTVerifyGetKey;
  private readonly issuers: string[];

  constructor(private readonly config: ConfigService) {
    this.jwks = createRemoteJWKSet(new URL(config.get('GOOGLE_JWKS_URL')), { cooldownDuration: 30_000, cacheMaxAge: 3_600_000 });
    const issuer = config.get('GOOGLE_OIDC_ISSUER').replace(/\/$/, '');
    const bare = issuer.replace(/^https?:\/\//, '');
    this.issuers = [...new Set([issuer, bare])];
  }

  async verify(idToken: string): Promise<GoogleIdentity> {
    const audience = this.config.get('GOOGLE_CLIENT_IDS');
    if (!audience.length) throw new AppError('FORBIDDEN', 'Google sign-in is not enabled', 403);
    try {
      const { payload } = await jwtVerify(idToken, this.jwks, { issuer: this.issuers, audience, algorithms: ['RS256'], clockTolerance: 30 });
      const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
      if (!payload.sub || !email) throw new Error('missing claims');
      return {
        sub: payload.sub,
        email,
        emailVerified: payload.email_verified === true || payload.email_verified === 'true',
        name: typeof payload.name === 'string' ? payload.name : undefined,
        picture: typeof payload.picture === 'string' ? payload.picture : undefined,
      };
    } catch {
      throw new AppError('INVALID_CREDENTIALS', 'Google sign-in could not be verified', 401);
    }
  }
}
