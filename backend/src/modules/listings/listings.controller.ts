import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsUUID } from 'class-validator';
import { MembershipStatus } from '@prisma/client';
import type { RequestActor } from '../../common/auth/actor.types';
import { canPublishForVendorOrganization } from '../../common/auth/org-permissions';
import { SupabaseAuthGuard } from '../../common/auth/supabase-auth.guard';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { requireIdempotencyKey } from '../../common/operations/idempotency';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateListingDto, UpdateListingDraftDto, WithdrawListingDto } from './listings.dto';
import { ListingsService } from './listings.service';

export class CheckPublishEligibilityDto {
  @ApiProperty({ description: 'Vendor profile ID to publish under' })
  @IsUUID('4')
  vendorId: string;

  @ApiProperty({ enum: ['RETAIL', 'WHOLESALE'] })
  @IsEnum(['RETAIL', 'WHOLESALE'])
  stream: 'RETAIL' | 'WHOLESALE';
}

const IDEMPOTENCY_HEADER = {
  name: 'Idempotency-Key',
  required: true,
  description: 'Client-generated operation ID. Reuse it when retrying after a timeout.',
} as const;

@ApiTags('Listings & Inventory')
@Controller('listings')
export class ListingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listings: ListingsService,
  ) {}

  @Get('public-preview')
  @ApiOperation({ summary: 'Public preview of active demo offers (Milestone 1 read-only)' })
  async getPublicPreview() {
    const listings = await this.prisma.listing.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        title: true,
        stream: true,
        mode: true,
        areaKey: true,
        unitPriceMinor: true,
        pickupStartAt: true,
        pickupEndAt: true,
        lot: { select: { availableQty: true, unitLabel: true } },
        vendor: { select: { id: true, publicDisplayName: true, areaKey: true } },
      },
      orderBy: [{ pickupEndAt: 'asc' }, { id: 'asc' }],
      take: 20,
    });
    return { items: listings, demo: true };
  }

  @Post('check-publish-eligibility')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Verify vendor publishing eligibility (pending orgs, collectors and unverified wholesale are denied)',
  })
  async checkPublishEligibility(
    @CurrentActor() actor: RequestActor,
    @Body() dto: CheckPublishEligibilityDto,
  ) {
    const vendor = await this.prisma.vendorProfile.findUnique({
      where: { id: dto.vendorId },
      include: { organization: true },
    });

    if (!vendor) {
      throw new NotFoundException({
        code: 'VENDOR_NOT_FOUND',
        message: 'Vendor profile not found.',
      });
    }

    if (vendor.ownerType === 'PERSONAL') {
      if (vendor.personalProfileId !== actor.profileId) {
        throw new ForbiddenException({
          code: 'WRONG_VENDOR_IDENTITY',
          message: 'You can only publish under your own personal vendor profile.',
        });
      }
      if (!actor.emailVerified) {
        throw new ForbiddenException({
          code: 'EMAIL_VERIFICATION_REQUIRED',
          message: 'Verify your email address before publishing.',
        });
      }
      if (dto.stream === 'WHOLESALE' && vendor.verificationStatus !== 'VERIFIED') {
        throw new ForbiddenException({
          code: 'PERSONAL_VERIFICATION_REQUIRED',
          message: 'Personal vendor verification is required before publishing wholesale offers.',
        });
      }
      return {
        eligible: true,
        vendorId: vendor.id,
        ownerType: vendor.ownerType,
        activeListingLimit: vendor.activeListingLimit,
      };
    }

    if (!vendor.organizationId || !vendor.organization) {
      throw new BadRequestException({
        code: 'INVALID_VENDOR_PROFILE',
        message: 'Organization vendor profile is missing organization linkage.',
      });
    }

    const membership = await this.prisma.membership.findUnique({
      where: {
        organizationId_profileId: {
          organizationId: vendor.organizationId,
          profileId: actor.profileId,
        },
      },
    });
    if (!membership || membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenException({
        code: 'MEMBERSHIP_REQUIRED',
        message: 'Active membership in this vendor organization is required.',
      });
    }

    if (
      !canPublishForVendorOrganization(
        vendor.organization.status,
        vendor.organization.organizationType,
        membership.role,
      )
    ) {
      throw new ForbiddenException({
        code: 'ORGANIZATION_PUBLISH_DENIED',
        message: 'Your organization status or role does not permit publishing offers.',
      });
    }

    return {
      eligible: true,
      vendorId: vendor.id,
      ownerType: vendor.ownerType,
      role: membership.role,
      activeListingLimit: vendor.activeListingLimit,
    };
  }

  // ---- Owner dashboard (private) ------------------------------------------------

  @Get()
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List offers and used listing slots for the vendor identity of the acting context',
  })
  listOwned(@CurrentActor() actor: RequestActor) {
    return this.listings.listOwned(actor);
  }

  @Get(':id')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Owner view of one offer including private directions and publication readiness' })
  getOwned(@CurrentActor() actor: RequestActor, @Param('id', ParseUUIDPipe) id: string) {
    return this.listings.getOwned(actor, id);
  }

  @Post()
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({ summary: 'Create a draft offer and its lot under the acting vendor' })
  create(
    @CurrentActor() actor: RequestActor,
    @Body() dto: CreateListingDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.listings.createDraft(actor, dto, requireIdempotencyKey(key));
  }

  @Post(':id/draft')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({ summary: 'Update editable fields of a draft. Published terms are frozen.' })
  updateDraft(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateListingDraftDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.listings.updateDraft(actor, id, dto, requireIdempotencyKey(key));
  }

  @Post(':id/publish')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({
    summary:
      'Publish a draft. Rechecks vendor, role, verification, completeness and the listing cap under lock (403 / 409 / 422).',
  })
  publish(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.listings.publish(actor, id, requireIdempotencyKey(key));
  }

  @Post(':id/withdraw')
  @UseGuards(SupabaseAuthGuard)
  @ApiBearerAuth()
  @ApiHeader(IDEMPOTENCY_HEADER)
  @ApiOperation({ summary: 'Withdraw an offer: closes the lot, cancels outstanding commitments and notifies affected users' })
  withdraw(
    @CurrentActor() actor: RequestActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WithdrawListingDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.listings.withdraw(actor, id, dto.reason, requireIdempotencyKey(key));
  }
}
