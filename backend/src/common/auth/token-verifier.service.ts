import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';

export interface VerifiedTokenPayload {
  sub: string;
  email: string;
  emailVerified: boolean;
  fullName?: string;
  isDemoToken?: boolean;
}

@Injectable()
export class TokenVerifierService {
  private remoteJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
  private remoteJwksUrl: string | null = null;

  constructor(private readonly config: ConfigService) {}

  async verifyAccessToken(token: string): Promise<VerifiedTokenPayload> {
    if (!token || token.trim().length === 0) {
      throw new UnauthorizedException({
        code: 'TOKEN_MISSING',
        message: 'Authentication token is required.',
      });
    }

    const jwtSecret = this.config.get<string>('SUPABASE_JWT_SECRET');
    const supabaseUrl = this.config.get<string>('SUPABASE_URL');

    // Attempt asymmetric JWKS verification when SUPABASE_URL is configured.
    if (supabaseUrl && supabaseUrl.startsWith('http')) {
      const normalized = supabaseUrl.replace(/\/$/, '');
      const jwksEndpoint = `${normalized}/auth/v1/.well-known/jwks.json`;
      if (this.remoteJwksUrl !== jwksEndpoint) {
        this.remoteJwks = createRemoteJWKSet(new URL(jwksEndpoint));
        this.remoteJwksUrl = jwksEndpoint;
      }
      try {
        const { payload } = await jwtVerify(token, this.remoteJwks!, {
          issuer: `${normalized}/auth/v1`,
        });
        return this.extractPayload(payload as Record<string, unknown>);
      } catch {
        // Fall through to HS256 secret check if configured (legacy Supabase or local demo tokens).
        if (!jwtSecret) {
          throw new UnauthorizedException({
            code: 'TOKEN_INVALID',
            message: 'Invalid or expired authentication token.',
          });
        }
      }
    }

    if (!jwtSecret) {
      throw new UnauthorizedException({
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Token verification is not configured on this server.',
      });
    }

    try {
      const secretKey = new TextEncoder().encode(jwtSecret);
      const { payload } = await jwtVerify(token, secretKey, {
        algorithms: ['HS256'],
      });
      return this.extractPayload(payload as Record<string, unknown>);
    } catch {
      throw new UnauthorizedException({
        code: 'TOKEN_INVALID',
        message: 'Invalid or expired authentication token.',
      });
    }
  }

  async signDemoToken(user: {
    sub: string;
    email: string;
    fullName: string;
    emailVerified: boolean;
  }): Promise<string> {
    const jwtSecret = this.config.get<string>('SUPABASE_JWT_SECRET');
    if (!jwtSecret || jwtSecret.length < 16) {
      throw new UnauthorizedException({
        code: 'AUTH_NOT_CONFIGURED',
        message: 'SUPABASE_JWT_SECRET must be set to issue demo tokens.',
      });
    }
    const secretKey = new TextEncoder().encode(jwtSecret);
    return new SignJWT({
      email: user.email,
      email_verified: user.emailVerified,
      user_metadata: { full_name: user.fullName },
      is_demo: true,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.sub)
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(secretKey);
  }

  private extractPayload(payload: Record<string, unknown>): VerifiedTokenPayload {
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
    if (!sub || !email) {
      throw new UnauthorizedException({
        code: 'TOKEN_CLAIMS_INVALID',
        message: 'Token is missing required identity claims.',
      });
    }

    const userMeta = (payload.user_metadata ?? {}) as Record<string, unknown>;
    const emailVerified =
      payload.email_verified === true ||
      payload.email_confirmed_at !== undefined ||
      userMeta.email_verified === true;
    const fullName =
      typeof userMeta.full_name === 'string'
        ? userMeta.full_name
        : typeof userMeta.name === 'string'
          ? userMeta.name
          : undefined;

    return {
      sub,
      email,
      emailVerified,
      fullName,
      isDemoToken: payload.is_demo === true,
    };
  }
}
