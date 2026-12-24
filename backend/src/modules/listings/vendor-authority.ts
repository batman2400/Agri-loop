import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MembershipStatus, type OrganizationRole, Prisma } from '@prisma/client';
import type { RequestActor } from '../../common/auth/actor.types';
import { hasOrgPermission, type OrgPermission } from '../../common/auth/org-permissions';

export type VendorWithOwner = Prisma.VendorProfileGetPayload<{ include: { organization: true } }>;

export interface VendorAuthority {
  vendor: VendorWithOwner;
  role: OrganizationRole | null;
}

interface AuthorityOptions {
  /** Permission required inside an organization (ignored for personal vendors). */
  permission: OrgPermission;
  /** Publication needs an approved organization and email-verified personal vendor. */
  requirePublishable?: boolean;
  /** Lock the vendor profile row so cap checks serialize per vendor (publication). */
  lockVendor?: boolean;
}

/**
 * Resolves whether the signed-in actor may act for the given vendor profile, rechecking
 * identity, membership, organization status and role under the caller's transaction
 * (docs/02 "Personal and organization permissions", docs/03 lock order).
 *
 * The acting context must match the vendor owner: Personal for personal vendors and the
 * owning organization for organization vendors. A draft is never reassigned by switching
 * context — the mismatch is rejected instead.
 */
export async function resolveVendorAuthority(
  tx: Prisma.TransactionClient,
  actor: RequestActor,
  vendorId: string,
  options: AuthorityOptions,
): Promise<VendorAuthority> {
  if (options.lockVendor) {
    // Lock order: vendor profile row first; callers lock lot/listing afterwards.
    await tx.$queryRaw`SELECT "id" FROM "vendor_profiles" WHERE "id" = ${vendorId}::uuid FOR UPDATE`;
  }

  const vendor = await tx.vendorProfile.findUnique({
    where: { id: vendorId },
    include: { organization: true },
  });
  if (!vendor) {
    throw new NotFoundException({ code: 'VENDOR_NOT_FOUND', message: 'Vendor profile not found.' });
  }

  if (vendor.ownerType === 'PERSONAL') {
    if (vendor.personalProfileId !== actor.profileId) {
      throw new ForbiddenException({
        code: 'WRONG_VENDOR_IDENTITY',
        message: 'You can only act under your own personal vendor profile.',
      });
    }
    if (actor.actingOrganizationId) {
      throw new ForbiddenException({
        code: 'CONTEXT_MISMATCH',
        message: 'Switch to your Personal context to act for your personal vendor profile.',
      });
    }
    if (!actor.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email address before publishing.',
      });
    }
    return { vendor, role: null };
  }

  if (!vendor.organizationId || !vendor.organization) {
    throw new ForbiddenException({
      code: 'INVALID_VENDOR_PROFILE',
      message: 'Organization vendor profile is missing organization linkage.',
    });
  }

  // Check active membership BEFORE context mismatch so non-members never learn private org ownership.
  const membership = await tx.membership.findUnique({
    where: {
      organizationId_profileId: { organizationId: vendor.organizationId, profileId: actor.profileId },
    },
  });
  if (!membership || membership.status !== MembershipStatus.ACTIVE) {
    throw new ForbiddenException({
      code: 'MEMBERSHIP_REQUIRED',
      message: 'Active membership in this vendor organization is required.',
    });
  }
  if (actor.actingOrganizationId !== vendor.organizationId) {
    throw new ForbiddenException({
      code: 'CONTEXT_MISMATCH',
      message: `Switch to ${vendor.organization.name} before acting for this vendor.`,
    });
  }
  if (!hasOrgPermission(membership.role, options.permission)) {
    throw new ForbiddenException({
      code: 'ORG_ROLE_DENIED',
      message: 'Your role in this organization does not permit this action.',
    });
  }

  const org = vendor.organization;
  if (org.organizationType !== 'VENDOR') {
    throw new ForbiddenException({
      code: 'ORGANIZATION_NOT_VENDOR',
      message: 'This organization is not a vendor organization.',
    });
  }
  if (org.status === 'SUSPENDED' || org.status === 'DECLINED') {
    throw new ForbiddenException({
      code: 'ORGANIZATION_NOT_ACTIVE',
      message: `This organization is ${org.status.toLowerCase()} and cannot manage offers.`,
    });
  }
  if (options.requirePublishable && org.status !== 'APPROVED') {
    throw new ForbiddenException({
      code: 'ORGANIZATION_NOT_APPROVED',
      message: 'A vendor organization must be approved by an operator before publishing offers.',
    });
  }

  return { vendor, role: membership.role };
}
