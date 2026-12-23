import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestActor } from './actor.types';
import { TokenVerifierService } from './token-verifier.service';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(
    private readonly tokenVerifier: TokenVerifierService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      actor?: RequestActor;
    }>();

    const authHeader = req.headers.authorization;
    const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;
    if (!headerValue || !headerValue.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'TOKEN_MISSING',
        message: 'Bearer access token is required.',
      });
    }

    const token = headerValue.slice('Bearer '.length).trim();
    const verified = await this.tokenVerifier.verifyAccessToken(token);

    // Resolve profile strictly from the verified Supabase Auth subject ID.
    let profile = await this.prisma.profile.findUnique({
      where: { supabaseAuthId: verified.sub },
    });

    if (!profile) {
      profile = await this.prisma.profile.create({
        data: {
          supabaseAuthId: verified.sub,
          email: verified.email,
          emailVerified: verified.emailVerified,
          fullName: verified.fullName ?? verified.email.split('@')[0],
          isOperator: false, // Sign-in alone never grants operator or org privileges.
        },
      });
    } else if (verified.emailVerified && !profile.emailVerified) {
      profile = await this.prisma.profile.update({
        where: { id: profile.id },
        data: { emailVerified: true },
      });
    }

    const orgHeaderRaw = req.headers['x-acting-organization-id'];
    const orgHeader = Array.isArray(orgHeaderRaw) ? orgHeaderRaw[0] : orgHeaderRaw;
    let actingOrganizationId: string | null = null;
    let actingMembership: RequestActor['actingMembership'] = null;

    if (orgHeader && orgHeader.trim().length > 0) {
      const candidateOrgId = orgHeader.trim();
      if (!UUID_REGEX.test(candidateOrgId)) {
        throw new ForbiddenException({
          code: 'INVALID_ACTING_ORGANIZATION',
          message: 'Acting organization identifier is invalid.',
        });
      }

      const membership = await this.prisma.membership.findUnique({
        where: {
          organizationId_profileId: {
            organizationId: candidateOrgId,
            profileId: profile.id,
          },
        },
        include: {
          organization: true,
        },
      });

      if (!membership || membership.status !== 'ACTIVE') {
        throw new ForbiddenException({
          code: 'MEMBERSHIP_REQUIRED',
          message: 'You do not have an active membership in the requested organization.',
        });
      }

      actingOrganizationId = membership.organizationId;
      actingMembership = {
        membershipId: membership.id,
        organizationId: membership.organizationId,
        organizationName: membership.organization.name,
        organizationType: membership.organization.organizationType,
        organizationStatus: membership.organization.status,
        role: membership.role,
        status: membership.status,
      };
    }

    req.actor = {
      profileId: profile.id,
      supabaseAuthId: profile.supabaseAuthId,
      email: profile.email,
      emailVerified: profile.emailVerified,
      fullName: profile.fullName,
      isOperator: profile.isOperator,
      actingOrganizationId,
      actingMembership,
      actingContext: actingOrganizationId ? `org:${actingOrganizationId}` : 'personal',
    };

    return true;
  }
}
