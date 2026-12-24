import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApplicationStatus,
  ApplicationType,
  MembershipStatus,
  OrganizationRole,
  OrganizationStatus,
  VendorOwnerType,
  VendorVerificationStatus,
} from '@prisma/client';
import type { RequestActor } from '../../common/auth/actor.types';
import {
  canManageTargetRole,
  canRemoveOrChangeMember,
  hasOrgPermission,
} from '../../common/auth/org-permissions';
import { TokenVerifierService } from '../../common/auth/token-verifier.service';
import { isKnownArea } from '../../common/domain/areas';
import { PrismaService } from '../../common/prisma/prisma.service';
import { bumpCatalogRevision, bumpInboxRevision } from '../../common/realtime/revisions';
import type {
  AddMemberDto,
  ChangeMemberRoleDto,
  CreateOrganizationDto,
  CreateVendorDto,
  ReviewOrganizationDto,
  ReviewVendorVerificationDto,
  SubmitPersonalVerificationDto,
  TransferOwnershipDto,
} from './accounts.dto';

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tokenVerifier: TokenVerifierService,
  ) {}

  async issueDemoToken(email: string) {
    const demoEnabled = this.config.get<string>('DEMO_AUTH_ENABLED') === 'true';
    const appStage = (this.config.get<string>('APP_STAGE') ?? 'demo').toLowerCase();
    if (!demoEnabled || appStage === 'live') {
      throw new ForbiddenException({
        code: 'DEMO_AUTH_DISABLED',
        message: 'Demo authentication is disabled in this environment.',
      });
    }

    const profile = await this.prisma.profile.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    if (!profile) {
      throw new NotFoundException({
        code: 'DEMO_ACCOUNT_NOT_FOUND',
        message: 'Seeded demo account was not found.',
      });
    }

    const accessToken = await this.tokenVerifier.signDemoToken({
      sub: profile.supabaseAuthId,
      email: profile.email,
      fullName: profile.fullName,
      emailVerified: profile.emailVerified,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresInSeconds: 7200,
      user: {
        profileId: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        isOperator: profile.isOperator,
      },
    };
  }

  async getMe(actor: RequestActor) {
    const now = new Date();
    const profile = await this.prisma.profile.findUnique({
      where: { id: actor.profileId },
      include: {
        memberships: {
          where: { status: MembershipStatus.ACTIVE },
          include: {
            organization: {
              include: { vendorProfile: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        personalVendorProfile: true,
        restrictions: {
          where: {
            startsAt: { lte: now },
            endsAt: { gt: now },
          },
          orderBy: { endsAt: 'asc' },
        },
        submittedApplications: {
          orderBy: { submittedAt: 'desc' },
          take: 10,
          select: {
            id: true,
            applicationType: true,
            status: true,
            organizationId: true,
            vendorProfileId: true,
            organizationName: true,
            submittedAt: true,
            reviews: {
              orderBy: { reviewedAt: 'desc' },
              take: 1,
              select: { decision: true, reason: true, reviewedAt: true },
            },
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException({
        code: 'PROFILE_NOT_FOUND',
        message: 'Account profile could not be found.',
      });
    }

    return {
      profile: {
        id: profile.id,
        email: profile.email,
        emailVerified: profile.emailVerified,
        fullName: profile.fullName,
        isOperator: profile.isOperator,
      },
      actingContext: actor.actingContext,
      actingOrganizationId: actor.actingOrganizationId,
      personalVendorProfile: profile.personalVendorProfile
        ? {
            id: profile.personalVendorProfile.id,
            publicDisplayName: profile.personalVendorProfile.publicDisplayName,
            areaKey: profile.personalVendorProfile.areaKey,
            verificationStatus: profile.personalVendorProfile.verificationStatus,
            activeListingLimit: profile.personalVendorProfile.activeListingLimit,
          }
        : null,
      memberships: profile.memberships.map((m) => ({
        membershipId: m.id,
        organizationId: m.organizationId,
        organizationName: m.organization.name,
        organizationType: m.organization.organizationType,
        organizationStatus: m.organization.status,
        role: m.role,
        vendorProfileId: m.organization.vendorProfile?.id ?? null,
      })),
      activeRestrictions: profile.restrictions.map((r) => ({
        id: r.id,
        role: r.role,
        reason: r.reason,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
      })),
      applications: profile.submittedApplications,
    };
  }

  async createOrganization(actor: RequestActor, dto: CreateOrganizationDto) {
    if (!actor.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email address before submitting an organization application.',
      });
    }
    if (!isKnownArea(dto.areaKey.trim())) {
      throw new UnprocessableEntityException({
        code: 'UNKNOWN_AREA',
        message: 'Choose one of the supported Colombo demo pickup areas.',
      });
    }
    if (!dto.registrationDetails || dto.registrationDetails.trim().length === 0) {
      throw new UnprocessableEntityException({
        code: 'REGISTRATION_REQUIRED',
        message: 'Organization registration details are required.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          organizationType: dto.organizationType,
          status: OrganizationStatus.PENDING,
          registrationDetails: dto.registrationDetails.trim(),
          contactNumber: dto.contactNumber.trim(),
          operatingAddress: dto.operatingAddress.trim(),
          activityDescription: dto.activityDescription.trim(),
          areaKey: dto.areaKey.trim(),
        },
      });

      await tx.membership.create({
        data: {
          organizationId: org.id,
          profileId: actor.profileId,
          role: OrganizationRole.OWNER,
          status: MembershipStatus.ACTIVE,
        },
      });

      let vendorProfileId: string | null = null;
      if (dto.organizationType === 'VENDOR') {
        const vp = await tx.vendorProfile.create({
          data: {
            ownerType: VendorOwnerType.ORGANIZATION,
            organizationId: org.id,
            publicDisplayName: org.name,
            areaKey: org.areaKey,
            verificationStatus: VendorVerificationStatus.PENDING,
            activeListingLimit: 10,
          },
        });
        vendorProfileId = vp.id;
      }

      const application = await tx.vendorApplication.create({
        data: {
          applicationType: ApplicationType.VENDOR_ORGANIZATION,
          applicantProfileId: actor.profileId,
          organizationId: org.id,
          vendorProfileId,
          status: ApplicationStatus.PENDING,
          fullName: actor.fullName,
          verifiedEmail: actor.email,
          contactNumber: dto.contactNumber.trim(),
          operatingAddress: dto.operatingAddress.trim(),
          activityDescription: dto.activityDescription.trim(),
          organizationName: org.name,
          registrationDetails: dto.registrationDetails.trim(),
          photoAssetIds: dto.photoAssetIds ?? [],
        },
      });

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: actor.actingContext,
          action: 'ORGANIZATION_CREATED',
          resourceType: 'organization',
          resourceId: org.id,
          reason: 'Submitted fictional organization application.',
        },
      });

      return {
        organization: org,
        applicationId: application.id,
        vendorProfileId,
      };
    });
  }

  async getOrganization(actor: RequestActor, organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        vendorProfile: true,
        memberships: {
          where: { status: MembershipStatus.ACTIVE },
          include: {
            profile: {
              select: { id: true, fullName: true, email: true, emailVerified: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!org) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization not found.',
      });
    }

    const membership = org.memberships.find((m) => m.profileId === actor.profileId);
    if (!membership && !actor.isOperator) {
      throw new NotFoundException({
        code: 'ORGANIZATION_NOT_FOUND',
        message: 'Organization not found.',
      });
    }

    return {
      id: org.id,
      name: org.name,
      organizationType: org.organizationType,
      status: org.status,
      areaKey: org.areaKey,
      registrationDetails: org.registrationDetails,
      operatingAddress: org.operatingAddress,
      activityDescription: org.activityDescription,
      vendorProfileId: org.vendorProfile?.id ?? null,
      actorRole: membership?.role ?? null,
      members: org.memberships.map((m) => ({
        membershipId: m.id,
        profileId: m.profileId,
        fullName: m.profile.fullName,
        email: m.profile.email,
        role: m.role,
        status: m.status,
      })),
    };
  }

  async reviewOrganization(
    actor: RequestActor,
    organizationId: string,
    dto: ReviewOrganizationDto,
  ) {
    if (!actor.isOperator) {
      throw new ForbiddenException({
        code: 'OPERATOR_REQUIRED',
        message: 'Only platform operators may review organizations.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        include: {
          memberships: { where: { status: MembershipStatus.ACTIVE } },
          vendorProfile: true,
          applications: { orderBy: { submittedAt: 'desc' }, take: 1 },
        },
      });

      if (!org) {
        throw new NotFoundException({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found.',
        });
      }

      // Deny self-approval by an applicant or member of the organization.
      const isApplicantOrMember =
        org.memberships.some((m) => m.profileId === actor.profileId) ||
        org.applications.some((a) => a.applicantProfileId === actor.profileId);
      if (isApplicantOrMember) {
        throw new ForbiddenException({
          code: 'SELF_REVIEW_DENIED',
          message: 'You cannot review your own organization application.',
        });
      }

      const nextStatus = dto.decision as OrganizationStatus;
      const updated = await tx.organization.update({
        where: { id: org.id },
        data: { status: nextStatus },
      });

      if (org.vendorProfile) {
        const vendorStatus: VendorVerificationStatus =
          dto.decision === 'APPROVED'
            ? VendorVerificationStatus.VERIFIED
            : dto.decision === 'DECLINED'
              ? VendorVerificationStatus.DECLINED
              : VendorVerificationStatus.PENDING;
        await tx.vendorProfile.update({
          where: { id: org.vendorProfile.id },
          data: { verificationStatus: vendorStatus },
        });
      }

      const latestApp = org.applications[0];
      if (latestApp) {
        await tx.vendorApplication.update({
          where: { id: latestApp.id },
          data: { status: dto.decision as ApplicationStatus },
        });
        await tx.vendorReview.create({
          data: {
            applicationId: latestApp.id,
            reviewerProfileId: actor.profileId,
            decision: dto.decision as ApplicationStatus,
            reason: dto.reason.trim(),
          },
        });
      }

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: 'operator',
          action: `ORGANIZATION_${dto.decision}`,
          resourceType: 'organization',
          resourceId: org.id,
          reason: dto.reason.trim(),
        },
      });

      const memberIds = org.memberships.map((m) => m.profileId);
      for (const memberId of memberIds) {
        await tx.activityEvent.create({
          data: {
            recipientProfileId: memberId,
            actingContext: `org:${org.id}`,
            eventType: `ORGANIZATION_${dto.decision}`,
            resourceType: 'organization',
            resourceId: org.id,
            summary: `${org.name} was marked ${dto.decision.toLowerCase()} by an operator: ${dto.reason.trim()}`,
          },
        });
      }
      await bumpInboxRevision(tx, memberIds);
      if (org.organizationType === 'VENDOR') {
        await bumpCatalogRevision(tx, [org.areaKey]);
      }

      return updated;
    });
  }

  private async requireActiveMembership(organizationId: string, profileId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: {
        organizationId_profileId: { organizationId, profileId },
      },
      include: { organization: true },
    });
    if (!membership || membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'MEMBERSHIP_REQUIRED',
        message: 'Active membership in this organization is required.',
      });
    }
    return membership;
  }

  async addMember(actor: RequestActor, organizationId: string, dto: AddMemberDto) {
    const actorMembership = await this.requireActiveMembership(organizationId, actor.profileId);

    if (!canManageTargetRole(actorMembership.role, dto.role)) {
      throw new ForbiddenException({
        code: 'ROLE_MANAGEMENT_DENIED',
        message: `Your role (${actorMembership.role}) cannot assign the ${dto.role} role.`,
      });
    }

    const targetProfile = await this.prisma.profile.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (!targetProfile) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'No account found for that email address.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.membership.findUnique({
        where: {
          organizationId_profileId: {
            organizationId,
            profileId: targetProfile.id,
          },
        },
      });
      if (existing && existing.status === MembershipStatus.ACTIVE) {
        throw new ConflictException({
          code: 'ALREADY_MEMBER',
          message: 'That person is already an active member of this organization.',
        });
      }

      const saved = existing
        ? await tx.membership.update({
            where: { id: existing.id },
            data: { role: dto.role, status: MembershipStatus.ACTIVE },
          })
        : await tx.membership.create({
            data: {
              organizationId,
              profileId: targetProfile.id,
              role: dto.role,
              status: MembershipStatus.ACTIVE,
            },
          });

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: `org:${organizationId}`,
          action: 'MEMBER_ADDED',
          resourceType: 'membership',
          resourceId: saved.id,
          metadata: { targetProfileId: targetProfile.id, role: dto.role },
        },
      });

      return saved;
    });
  }

  async changeMemberRole(
    actor: RequestActor,
    organizationId: string,
    memberId: string,
    dto: ChangeMemberRoleDto,
  ) {
    const actorMembership = await this.requireActiveMembership(organizationId, actor.profileId);

    const target = await this.prisma.membership.findFirst({
      where: { id: memberId, organizationId, status: MembershipStatus.ACTIVE },
    });
    if (!target) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Active member not found in this organization.',
      });
    }

    if (!canRemoveOrChangeMember(actorMembership.role, target.role, dto.role)) {
      throw new ForbiddenException({
        code: 'ROLE_MANAGEMENT_DENIED',
        message: `Your role (${actorMembership.role}) cannot change ${target.role} to ${dto.role}.`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.membership.update({
        where: { id: target.id },
        data: { role: dto.role },
      });

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: `org:${organizationId}`,
          action: 'MEMBER_ROLE_CHANGED',
          resourceType: 'membership',
          resourceId: target.id,
          metadata: { fromRole: target.role, toRole: dto.role },
        },
      });

      return updated;
    });
  }

  async removeMember(actor: RequestActor, organizationId: string, memberId: string) {
    const actorMembership = await this.requireActiveMembership(organizationId, actor.profileId);

    const target = await this.prisma.membership.findFirst({
      where: { id: memberId, organizationId, status: MembershipStatus.ACTIVE },
    });
    if (!target) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Active member not found in this organization.',
      });
    }

    if (!canRemoveOrChangeMember(actorMembership.role, target.role)) {
      throw new ForbiddenException({
        code: 'ROLE_MANAGEMENT_DENIED',
        message: `Your role (${actorMembership.role}) cannot remove a ${target.role}.`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.membership.update({
        where: { id: target.id },
        data: { status: MembershipStatus.REVOKED },
      });

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: `org:${organizationId}`,
          action: 'MEMBER_REMOVED',
          resourceType: 'membership',
          resourceId: target.id,
          metadata: { removedProfileId: target.profileId, role: target.role },
        },
      });

      return updated;
    });
  }

  async transferOwnership(
    actor: RequestActor,
    organizationId: string,
    dto: TransferOwnershipDto,
  ) {
    const actorMembership = await this.requireActiveMembership(organizationId, actor.profileId);

    if (!hasOrgPermission(actorMembership.role, 'ORG_OWNERSHIP_TRANSFER')) {
      throw new ForbiddenException({
        code: 'OWNER_REQUIRED',
        message: 'Only the organization Owner can transfer ownership.',
      });
    }

    if (dto.newOwnerProfileId === actor.profileId) {
      throw new UnprocessableEntityException({
        code: 'INVALID_TRANSFER_TARGET',
        message: 'Select a different active member to receive ownership.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.membership.findUnique({
        where: {
          organizationId_profileId: {
            organizationId,
            profileId: dto.newOwnerProfileId,
          },
        },
      });

      if (!target || target.status !== MembershipStatus.ACTIVE) {
        throw new NotFoundException({
          code: 'TARGET_MEMBER_NOT_FOUND',
          message: 'The selected user is not an active member of this organization.',
        });
      }

      await tx.membership.update({
        where: { id: actorMembership.id },
        data: { role: OrganizationRole.MANAGER },
      });

      await tx.membership.update({
        where: { id: target.id },
        data: { role: OrganizationRole.OWNER },
      });

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: `org:${organizationId}`,
          action: 'OWNERSHIP_TRANSFERRED',
          resourceType: 'organization',
          resourceId: organizationId,
          reason: dto.reason.trim(),
          metadata: {
            previousOwnerProfileId: actor.profileId,
            newOwnerProfileId: dto.newOwnerProfileId,
          },
        },
      });

      return {
        organizationId,
        previousOwnerProfileId: actor.profileId,
        newOwnerProfileId: dto.newOwnerProfileId,
        previousOwnerNewRole: OrganizationRole.MANAGER,
      };
    });
  }

  async getOrganizationFinancials(actor: RequestActor, organizationId: string) {
    const actorMembership = await this.requireActiveMembership(organizationId, actor.profileId);

    if (!hasOrgPermission(actorMembership.role, 'FINANCIALS_VIEW')) {
      throw new ForbiddenException({
        code: 'FINANCIALS_ACCESS_DENIED',
        message: 'Only Owners and Managers can view organization financials.',
      });
    }

    const vendorProfile = await this.prisma.vendorProfile.findUnique({
      where: { organizationId },
    });

    const outcomes = vendorProfile
      ? await this.prisma.outcome.findMany({
          where: { reservation: { listing: { vendorId: vendorProfile.id } } },
          select: {
            id: true,
            finalAmountMinor: true,
            measuredQty: true,
            completedAt: true,
            paymentReport: { select: { status: true, amountMinor: true } },
            reservation: { select: { listing: { select: { mode: true, stream: true } } } },
          },
        })
      : [];

    const totalSalesMinor = outcomes
      .filter((o) => o.reservation.listing.mode === 'SALE')
      .reduce((sum, o) => sum + o.finalAmountMinor, 0);

    return {
      organizationId,
      simulated: true,
      currency: 'LKR',
      commissionMinor: 0,
      completedSalesCount: outcomes.filter((o) => o.reservation.listing.mode === 'SALE').length,
      completedDonationsCount: outcomes.filter((o) => o.reservation.listing.mode === 'DONATION').length,
      totalSalesMinor,
      label: 'Demo · Simulated vendor-reported totals at pickup (zero platform commission).',
    };
  }

  async createVendor(actor: RequestActor, dto: CreateVendorDto) {
    if (!isKnownArea(dto.areaKey.trim())) {
      throw new UnprocessableEntityException({
        code: 'UNKNOWN_AREA',
        message: 'Choose one of the supported Colombo demo pickup areas.',
      });
    }
    if (dto.ownerType === 'PERSONAL') {
      if (!actor.emailVerified) {
        throw new ForbiddenException({
          code: 'EMAIL_VERIFICATION_REQUIRED',
          message: 'Verify your email before setting up personal selling or donating.',
        });
      }
      const existing = await this.prisma.vendorProfile.findUnique({
        where: { personalProfileId: actor.profileId },
      });
      if (existing) {
        return existing;
      }
      return this.prisma.vendorProfile.create({
        data: {
          ownerType: VendorOwnerType.PERSONAL,
          personalProfileId: actor.profileId,
          publicDisplayName: dto.publicDisplayName.trim(),
          areaKey: dto.areaKey.trim(),
          bio: dto.bio?.trim() ?? null,
          verificationStatus: VendorVerificationStatus.UNVERIFIED,
          activeListingLimit: 3,
        },
      });
    }

    if (!dto.organizationId) {
      throw new BadRequestException({
        code: 'ORGANIZATION_ID_REQUIRED',
        message: 'organizationId is required when creating an organization vendor profile.',
      });
    }
    const membership = await this.requireActiveMembership(dto.organizationId, actor.profileId);
    if (
      !hasOrgPermission(membership.role, 'ORG_SETTINGS_EDIT') &&
      membership.role !== 'MANAGER'
    ) {
      throw new ForbiddenException({
        code: 'ORG_VENDOR_SETUP_DENIED',
        message: 'Only an Owner or Manager can configure the organization vendor profile.',
      });
    }
    const existing = await this.prisma.vendorProfile.findUnique({
      where: { organizationId: dto.organizationId },
    });
    if (existing) {
      return existing;
    }
    return this.prisma.vendorProfile.create({
      data: {
        ownerType: VendorOwnerType.ORGANIZATION,
        organizationId: dto.organizationId,
        publicDisplayName: dto.publicDisplayName.trim(),
        areaKey: dto.areaKey.trim(),
        bio: dto.bio?.trim() ?? null,
        verificationStatus:
          membership.organization.status === 'APPROVED'
            ? VendorVerificationStatus.VERIFIED
            : VendorVerificationStatus.PENDING,
        activeListingLimit: 10,
      },
    });
  }

  async submitPersonalVerification(
    actor: RequestActor,
    vendorId: string,
    dto: SubmitPersonalVerificationDto,
  ) {
    if (!actor.emailVerified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email address before requesting wholesale verification.',
      });
    }

    const vendor = await this.prisma.vendorProfile.findUnique({
      where: { id: vendorId },
    });
    if (!vendor || vendor.ownerType !== 'PERSONAL' || vendor.personalProfileId !== actor.profileId) {
      throw new NotFoundException({
        code: 'VENDOR_NOT_FOUND',
        message: 'Personal vendor profile not found.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.vendorProfile.update({
        where: { id: vendor.id },
        data: { verificationStatus: VendorVerificationStatus.PENDING },
      });

      const app = await tx.vendorApplication.create({
        data: {
          applicationType: ApplicationType.PERSONAL_VENDOR,
          applicantProfileId: actor.profileId,
          vendorProfileId: vendor.id,
          status: ApplicationStatus.PENDING,
          fullName: dto.fullName.trim(),
          verifiedEmail: actor.email,
          contactNumber: dto.contactNumber.trim(),
          operatingAddress: dto.operatingAddress.trim(),
          activityDescription: dto.activityDescription.trim(),
          registrationDetails: dto.registrationDetails?.trim() ?? null,
          photoAssetIds: dto.photoAssetIds ?? [],
        },
      });

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: 'personal',
          action: 'PERSONAL_VERIFICATION_SUBMITTED',
          resourceType: 'vendor_application',
          resourceId: app.id,
        },
      });

      return app;
    });
  }

  async reviewPersonalVerification(
    actor: RequestActor,
    vendorId: string,
    dto: ReviewVendorVerificationDto,
  ) {
    if (!actor.isOperator) {
      throw new ForbiddenException({
        code: 'OPERATOR_REQUIRED',
        message: 'Only platform operators may review vendor verifications.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const vendor = await tx.vendorProfile.findUnique({
        where: { id: vendorId },
        include: {
          applications: { orderBy: { submittedAt: 'desc' }, take: 1 },
        },
      });
      if (!vendor || vendor.ownerType !== 'PERSONAL') {
        throw new NotFoundException({
          code: 'VENDOR_NOT_FOUND',
          message: 'Personal vendor profile not found.',
        });
      }

      if (vendor.personalProfileId === actor.profileId) {
        throw new ForbiddenException({
          code: 'SELF_REVIEW_DENIED',
          message: 'You cannot review your own verification application.',
        });
      }

      const nextStatus: VendorVerificationStatus =
        dto.decision === 'APPROVED'
          ? VendorVerificationStatus.VERIFIED
          : VendorVerificationStatus.DECLINED;
      const nextLimit = dto.decision === 'APPROVED' ? 10 : 3;

      const updatedVendor = await tx.vendorProfile.update({
        where: { id: vendor.id },
        data: {
          verificationStatus: nextStatus,
          activeListingLimit: nextLimit,
        },
      });

      const latestApp = vendor.applications[0];
      if (latestApp) {
        await tx.vendorApplication.update({
          where: { id: latestApp.id },
          data: { status: dto.decision as ApplicationStatus },
        });
        await tx.vendorReview.create({
          data: {
            applicationId: latestApp.id,
            reviewerProfileId: actor.profileId,
            decision: dto.decision as ApplicationStatus,
            reason: dto.reason.trim(),
          },
        });
      }

      await tx.auditEvent.create({
        data: {
          actorProfileId: actor.profileId,
          actingContext: 'operator',
          action: `PERSONAL_VENDOR_${dto.decision}`,
          resourceType: 'vendor_profile',
          resourceId: vendor.id,
          reason: dto.reason.trim(),
        },
      });

      if (vendor.personalProfileId) {
        await tx.activityEvent.create({
          data: {
            recipientProfileId: vendor.personalProfileId,
            actingContext: 'personal',
            eventType: `PERSONAL_VENDOR_${dto.decision}`,
            resourceType: 'vendor_profile',
            resourceId: vendor.id,
            summary:
              dto.decision === 'APPROVED'
                ? `${vendor.publicDisplayName} is verified for wholesale publishing (up to 10 active offers).`
                : `Wholesale verification for ${vendor.publicDisplayName} was declined: ${dto.reason.trim()}. Basic retail access remains active.`,
          },
        });
        await bumpInboxRevision(tx, [vendor.personalProfileId]);
      }

      return updatedVendor;
    });
  }

  async getOperatorReviewQueue(actor: RequestActor) {
    if (!actor.isOperator) {
      throw new ForbiddenException({
        code: 'OPERATOR_REQUIRED',
        message: 'Only platform operators can view the review queue.',
      });
    }

    const applications = await this.prisma.vendorApplication.findMany({
      orderBy: [{ status: 'asc' }, { submittedAt: 'asc' }],
      include: {
        organization: {
          select: { id: true, name: true, status: true, organizationType: true },
        },
        vendorProfile: {
          select: { id: true, publicDisplayName: true, verificationStatus: true },
        },
        reviews: {
          orderBy: { reviewedAt: 'desc' },
          take: 3,
          select: { decision: true, reason: true, reviewedAt: true },
        },
      },
    });

    return {
      organizationApplications: applications.filter(
        (a) => a.applicationType === ApplicationType.VENDOR_ORGANIZATION,
      ),
      personalApplications: applications.filter(
        (a) => a.applicationType === ApplicationType.PERSONAL_VENDOR,
      ),
    };
  }
}
