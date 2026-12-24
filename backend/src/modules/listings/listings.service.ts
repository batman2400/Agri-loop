import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { RequestActor } from '../../common/auth/actor.types';
import { areaName, isKnownArea } from '../../common/domain/areas';
import {
  MAX_RETAIL_BUNDLES,
  MAX_UNIT_PRICE_MINOR,
  MAX_WHOLESALE_GRAMS,
  displayQuantity,
  kgToGrams,
  lkrToMinor,
  minorToLkr,
  parseScaledDecimal,
} from '../../common/domain/units';
import { runIdempotent } from '../../common/operations/idempotency';
import { PrismaService } from '../../common/prisma/prisma.service';
import { bumpCatalogRevision, bumpInboxRevision } from '../../common/realtime/revisions';
import type { CreateListingDto, UpdateListingDraftDto } from './listings.dto';
import {
  collectPublicationIssues,
  type ListingDraftState,
  type ListingIssue,
} from './listing-rules';
import { resolveVendorAuthority } from './vendor-authority';

const TZ_SUFFIX = /(Z|[+-]\d{2}:?\d{2})$/;
const FORM_DETAIL_KEYS = ['allergenNote', 'storageNote', 'packaging', 'contents'] as const;

type ListingWithRelations = Prisma.ListingGetPayload<{
  include: { lot: true; categoryPolicy: true; vendor: { include: { organization: true } } };
}>;

interface InputBag {
  mode?: 'SALE' | 'DONATION';
  categoryCode?: string;
  title?: string;
  description?: string;
  lotRef?: string;
  quantity?: string;
  priceLkr?: string;
  minimumKg?: string;
  confirmationPolicy?: 'INSTANT' | 'MANUAL';
  loadingNotes?: string;
  areaKey?: string;
  privateDirections?: string;
  pickupStartAt?: string;
  pickupEndAt?: string;
  eligibilityCutoffAt?: string;
  formDetails?: Record<string, string>;
}

function unprocessable(issues: ListingIssue[]): never {
  throw new UnprocessableEntityException({
    code: 'VALIDATION_ERROR',
    message: 'Some offer fields are invalid.',
    details: issues,
  });
}

function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

@Injectable()
export class ListingsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------
  // Reads for the owning vendor
  // ---------------------------------------------------------------------------

  /** Offers and used listing slots for the vendor identity of the current acting context. */
  async listOwned(actor: RequestActor) {
    return this.prisma.runAsActor(actor, async (tx) => {
      const vendor = await this.vendorForContext(tx, actor);
      if (!vendor) {
        return { context: actor.actingContext, vendor: null, items: [] as unknown[] };
      }
      const now = await this.dbNow(tx);
      const used = await this.countSlotsUsed(tx, vendor.id, now);
      const listings = await tx.listing.findMany({
        where: { vendorId: vendor.id },
        include: { lot: true, categoryPolicy: true, vendor: { include: { organization: true } } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        take: 100,
      });
      return {
        context: actor.actingContext,
        vendor: this.vendorSummary(vendor, used),
        items: listings.map((l) => this.ownerSummary(l)),
      };
    });
  }

  async getOwned(actor: RequestActor, listingId: string) {
    return this.prisma.runAsActor(actor, async (tx) => {
      const listing = await this.loadListing(tx, listingId);
      await this.authorizeExistingListing(tx, actor, listing.vendorId, 'LISTING_DRAFT_EDIT', false);
      return this.ownerDetail(tx, listing);
    });
  }

  // ---------------------------------------------------------------------------
  // Draft creation and editing
  // ---------------------------------------------------------------------------

  async createDraft(actor: RequestActor, dto: CreateListingDto, idempotencyKey: string) {
    return this.run(actor, async (tx) => {
      const result = await runIdempotent(tx, actor, 'listing.create', idempotencyKey, dto, async () => {
        const { vendor } = await resolveVendorAuthority(tx, actor, dto.vendorId, {
          permission: 'LISTING_DRAFT_EDIT',
          lockVendor: true,
        });

        const blank: ListingDraftState = {
          stream: dto.stream,
          mode: dto.mode,
          confirmationPolicy: null,
          title: '',
          description: '',
          areaKey: vendor.areaKey,
          privateDirections: '',
          loadingNotes: null,
          formDetails: null,
          unitPriceMinor: 0,
          minOrderQty: null,
          pickupStartAt: null,
          pickupEndAt: null,
          eligibilityCutoffAt: null,
          categoryPolicyId: null,
          categoryFormSchema: null,
          offeredQty: 0,
        };
        const { next, lotRef, categoryPolicy } = await this.applyInput(tx, blank, null, dto);

        const lot = await tx.lot.create({
          data: {
            vendorId: vendor.id,
            externalLotRef: lotRef ?? this.generateLotRef(),
            unitLabel: next.stream === 'WHOLESALE' ? 'g' : 'bundle',
            offeredQty: next.offeredQty,
            availableQty: next.offeredQty,
            heldQty: 0,
            collectedQty: 0,
            setAsideQty: 0,
          },
        });
        const listing = await tx.listing.create({
          data: {
            lotId: lot.id,
            vendorId: vendor.id,
            categoryPolicyId: categoryPolicy?.id ?? null,
            ...this.listingColumns(next),
            status: 'DRAFT',
            createdByProfileId: actor.profileId,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorProfileId: actor.profileId,
            actingContext: actor.actingContext,
            action: 'LISTING_DRAFT_CREATED',
            resourceType: 'listing',
            resourceId: listing.id,
            metadata: { vendorId: vendor.id, stream: next.stream, mode: next.mode },
          },
        });
        const view = await this.ownerDetail(tx, await this.loadListing(tx, listing.id));
        return { resultId: listing.id, response: view as unknown as Prisma.InputJsonObject };
      });
      return { ...(result.response as Record<string, unknown>), replayed: result.replayed };
    });
  }

  async updateDraft(
    actor: RequestActor,
    listingId: string,
    dto: UpdateListingDraftDto,
    idempotencyKey: string,
  ) {
    return this.run(actor, async (tx) => {
      const result = await runIdempotent(
        tx,
        actor,
        'listing.draft',
        idempotencyKey,
        { listingId, ...dto },
        async () => {
          const preview = await this.loadListing(tx, listingId);
          await this.authorizeExistingListing(tx, actor, preview.vendorId, 'LISTING_DRAFT_EDIT', true);

          const listing = await this.lockAndLoad(tx, listingId);
          if (listing.status !== 'DRAFT') {
            throw new ConflictException({
              code: 'LISTING_FROZEN',
              message: 'Published terms are frozen. Withdraw this offer and create a new lot to change them.',
            });
          }
          if (
            listing.lot.heldQty !== 0 ||
            listing.lot.collectedQty !== 0 ||
            listing.lot.setAsideQty !== 0
          ) {
            throw new ConflictException({
              code: 'LOT_ALREADY_MOVED',
              message: 'This lot already has stock movements and can no longer be edited.',
            });
          }

          const current = this.toDraftState(listing);
          const { next, lotRef, categoryPolicy } = await this.applyInput(
            tx,
            current,
            listing.categoryPolicy,
            dto,
          );

          await tx.lot.update({
            where: { id: listing.lotId },
            data: {
              ...(lotRef ? { externalLotRef: lotRef } : {}),
              offeredQty: next.offeredQty,
              availableQty: next.offeredQty,
            },
          });
          await tx.listing.update({
            where: { id: listing.id },
            data: {
              categoryPolicyId: categoryPolicy?.id ?? listing.categoryPolicyId,
              ...this.listingColumns(next),
            },
          });
          const view = await this.ownerDetail(tx, await this.loadListing(tx, listing.id));
          return { resultId: listing.id, response: view as unknown as Prisma.InputJsonObject };
        },
      );
      return { ...(result.response as Record<string, unknown>), replayed: result.replayed };
    });
  }

  // ---------------------------------------------------------------------------
  // Publication and withdrawal
  // ---------------------------------------------------------------------------

  async publish(actor: RequestActor, listingId: string, idempotencyKey: string) {
    return this.run(actor, async (tx) => {
      const result = await runIdempotent(tx, actor, 'listing.publish', idempotencyKey, { listingId }, async () => {
        const preview = await this.loadListing(tx, listingId);
        // 1. Lock the vendor profile, then re-check identity, role, status and caps under that lock.
        const { vendor } = await this.authorizeExistingListing(
          tx,
          actor,
          preview.vendorId,
          'LISTING_PUBLISH',
          true,
          true,
        );
        // 2. Lock lot then listing; re-read after locks.
        const listing = await this.lockAndLoad(tx, listingId);

        if (listing.status !== 'DRAFT') {
          throw new ConflictException({
            code: 'LISTING_NOT_DRAFT',
            message: 'This offer is no longer a draft. Refresh to see its current status.',
          });
        }

        const now = await this.dbNow(tx);
        const issues = collectPublicationIssues(this.toDraftState(listing), now);
        if (issues.length > 0) {
          throw new UnprocessableEntityException({
            code: 'LISTING_INCOMPLETE',
            message: 'Complete the highlighted fields before publishing. Your draft has been kept.',
            details: issues,
          });
        }

        if (listing.stream === 'WHOLESALE' && vendor.ownerType === 'PERSONAL' && vendor.verificationStatus !== 'VERIFIED') {
          throw new ForbiddenException({
            code: 'PERSONAL_VERIFICATION_REQUIRED',
            message:
              'Wholesale publishing needs operator verification of your personal vendor profile. Your draft is saved.',
          });
        }

        const restricted = await tx.temporaryRestriction.findFirst({
          where: {
            role: 'VENDOR',
            startsAt: { lte: now },
            endsAt: { gt: now },
            OR: [
              { vendorProfileId: vendor.id },
              ...(vendor.ownerType === 'PERSONAL' && vendor.personalProfileId
                ? [{ profileId: vendor.personalProfileId }]
                : []),
              ...(vendor.organizationId ? [{ organizationId: vendor.organizationId }] : []),
            ],
          },
        });
        if (restricted) {
          throw new ForbiddenException({
            code: 'VENDOR_RESTRICTED',
            message: 'A temporary vendor restriction is active, so new offers cannot be published right now.',
          });
        }

        const used = await this.countSlotsUsed(tx, vendor.id, now);
        if (used >= vendor.activeListingLimit) {
          throw new ConflictException({
            code: 'LISTING_LIMIT_REACHED',
            message: `This vendor already uses ${used} of ${vendor.activeListingLimit} active listing slots. Fully held offers still occupy a slot until their pickup window closes.`,
            details: { limit: vendor.activeListingLimit, used },
          });
        }

        await tx.listing.update({
          where: { id: listing.id },
          data: { status: 'ACTIVE', publishedAt: now },
        });
        await tx.activityEvent.create({
          data: {
            recipientProfileId: actor.profileId,
            actingContext: actor.actingContext,
            eventType: 'LISTING_PUBLISHED',
            resourceType: 'listing',
            resourceId: listing.id,
            summary: `“${listing.title}” is now live for ${areaName(listing.areaKey)}.`,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorProfileId: actor.profileId,
            actingContext: actor.actingContext,
            action: 'LISTING_PUBLISHED',
            resourceType: 'listing',
            resourceId: listing.id,
            metadata: {
              vendorId: vendor.id,
              stream: listing.stream,
              mode: listing.mode,
              confirmationPolicy: listing.confirmationPolicy,
              policyVersion: listing.categoryPolicy?.version ?? null,
            },
          },
        });
        await bumpCatalogRevision(tx, [listing.areaKey]);
        await bumpInboxRevision(tx, [actor.profileId]);

        const view = await this.ownerDetail(tx, await this.loadListing(tx, listing.id));
        return { resultId: listing.id, response: view as unknown as Prisma.InputJsonObject };
      });
      return { ...(result.response as Record<string, unknown>), replayed: result.replayed };
    });
  }

  async withdraw(actor: RequestActor, listingId: string, reason: string | undefined, idempotencyKey: string) {
    const trimmedReason = reason?.trim() || 'Withdrawn by the vendor.';
    return this.run(actor, async (tx) => {
      const result = await runIdempotent(
        tx,
        actor,
        'listing.withdraw',
        idempotencyKey,
        { listingId, reason: trimmedReason },
        async () => {
          const preview = await this.loadListing(tx, listingId);
          await this.authorizeExistingListing(tx, actor, preview.vendorId, 'LISTING_PUBLISH', true);
          const listing = await this.lockAndLoad(tx, listingId);

          if (!['DRAFT', 'ACTIVE', 'EXHAUSTED'].includes(listing.status)) {
            throw new ConflictException({
              code: 'LISTING_NOT_WITHDRAWABLE',
              message: `This offer is already ${listing.status.toLowerCase()}.`,
            });
          }

          const now = await this.dbNow(tx);
          const reservations = await tx.reservation.findMany({
            where: { listingId: listing.id, status: 'RESERVED' },
            orderBy: { id: 'asc' },
          });
          const pending = await tx.bulkRequest.findMany({
            where: { listingId: listing.id, status: 'PENDING' },
            orderBy: { id: 'asc' },
          });

          // Remaining available stock and affected holds move to "set aside" exactly once.
          await tx.$executeRaw`
            UPDATE "lots"
            SET "set_aside_qty" = "set_aside_qty" + "available_qty" + "held_qty",
                "available_qty" = 0,
                "held_qty" = 0,
                "updated_at" = now()
            WHERE "id" = ${listing.lotId}::uuid
          `;
          if (reservations.length > 0) {
            await tx.reservation.updateMany({
              where: { id: { in: reservations.map((r) => r.id) } },
              data: { status: 'VENDOR_CANCELLED', statusReason: trimmedReason },
            });
          }
          if (pending.length > 0) {
            await tx.bulkRequest.updateMany({
              where: { id: { in: pending.map((p) => p.id) } },
              data: { status: 'CLOSED', decisionReason: trimmedReason, decidedAt: now },
            });
          }
          await tx.listing.update({
            where: { id: listing.id },
            data: { status: 'WITHDRAWN', closedAt: now },
          });

          const affectedProfiles = new Set<string>();
          for (const r of reservations) {
            affectedProfiles.add(r.requesterProfileId);
            affectedProfiles.add(r.collectorProfileId);
          }
          for (const p of pending) {
            affectedProfiles.add(p.requesterProfileId);
            affectedProfiles.add(p.collectorProfileId);
          }
          for (const profileId of [...affectedProfiles].sort()) {
            await tx.activityEvent.create({
              data: {
                recipientProfileId: profileId,
                actingContext: 'personal',
                eventType: 'LISTING_WITHDRAWN',
                resourceType: 'listing',
                resourceId: listing.id,
                summary: `The vendor withdrew “${listing.title}”. Please do not travel.`,
              },
            });
          }
          await tx.activityEvent.create({
            data: {
              recipientProfileId: actor.profileId,
              actingContext: actor.actingContext,
              eventType: 'LISTING_WITHDRAWN',
              resourceType: 'listing',
              resourceId: listing.id,
              summary: `You withdrew “${listing.title}”. ${reservations.length} pickup(s) and ${pending.length} request(s) were closed.`,
            },
          });
          await tx.auditEvent.create({
            data: {
              actorProfileId: actor.profileId,
              actingContext: actor.actingContext,
              action: 'LISTING_WITHDRAWN',
              resourceType: 'listing',
              resourceId: listing.id,
              reason: trimmedReason,
              metadata: { cancelledReservations: reservations.length, closedRequests: pending.length },
            },
          });
          await bumpCatalogRevision(tx, [listing.areaKey]);
          await bumpInboxRevision(tx, [actor.profileId, ...affectedProfiles]);

          const view = await this.ownerDetail(tx, await this.loadListing(tx, listing.id));
          return {
            resultId: listing.id,
            response: {
              ...(view as unknown as Prisma.InputJsonObject),
              withdrawal: {
                cancelledReservations: reservations.length,
                closedRequests: pending.length,
              },
            },
          };
        },
      );
      return { ...(result.response as Record<string, unknown>), replayed: result.replayed };
    });
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  /** Runs a transaction in the actor's database context and maps late database constraint errors. */
  private async run<T>(actor: RequestActor, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.runAsActor(actor, fn);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          const target = JSON.stringify(error.meta?.target ?? '');
          if (target.includes('external_lot_ref') || target.includes('lots_vendor_id')) {
            throw new ConflictException({
              code: 'DUPLICATE_LOT_REF',
              message: 'This supplier lot reference is already used. Each physical lot is one listing.',
            });
          }
        }
        if (error.code === 'P2004' || error.code === 'P2010') {
          const text = `${error.message}`;
          if (/lots_vendor_id_external_lot_ref/.test(text)) {
            throw new ConflictException({
              code: 'DUPLICATE_LOT_REF',
              message: 'This supplier lot reference is already used. Each physical lot is one listing.',
            });
          }
          if (/frozen|check constraint|23514|exceeds offered/i.test(text)) {
            throw new ConflictException({
              code: 'CONSTRAINT_VIOLATION',
              message: 'The change violates an offer rule and was rolled back.',
            });
          }
        }
      }
      throw error;
    }
  }

  private async dbNow(tx: Prisma.TransactionClient): Promise<Date> {
    const rows = await tx.$queryRaw<Array<{ now: Date }>>`SELECT now() AS now`;
    return rows[0].now;
  }

  private generateLotRef(): string {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `LOT-${day}-${suffix}`;
  }

  /** Slots in use: active listings plus fully held (exhausted) listings until their window closes. */
  async countSlotsUsed(tx: Prisma.TransactionClient, vendorId: string, now: Date): Promise<number> {
    const rows = await tx.$queryRaw<Array<{ used: number }>>`
      SELECT count(*)::int AS used
      FROM "listings" l
      JOIN "lots" lo ON lo."id" = l."lot_id"
      WHERE l."vendor_id" = ${vendorId}::uuid
        AND (
          l."status" = 'ACTIVE'
          OR (l."status" = 'EXHAUSTED' AND lo."held_qty" > 0 AND l."pickup_end_at" > ${now})
        )
    `;
    return rows[0]?.used ?? 0;
  }

  private async loadListing(tx: Prisma.TransactionClient, id: string): Promise<ListingWithRelations> {
    const listing = await tx.listing.findUnique({
      where: { id },
      include: { lot: true, categoryPolicy: true, vendor: { include: { organization: true } } },
    });
    if (!listing) {
      throw new NotFoundException({ code: 'LISTING_NOT_FOUND', message: 'Offer not found.' });
    }
    return listing;
  }

  /** Lock order: lot, then listing (the vendor profile is locked earlier by the caller). */
  private async lockAndLoad(tx: Prisma.TransactionClient, id: string): Promise<ListingWithRelations> {
    const rows = await tx.$queryRaw<Array<{ lot_id: string }>>`
      SELECT "lot_id" FROM "listings" WHERE "id" = ${id}::uuid
    `;
    if (rows.length === 0) {
      throw new NotFoundException({ code: 'LISTING_NOT_FOUND', message: 'Offer not found.' });
    }
    await tx.$queryRaw`SELECT "id" FROM "lots" WHERE "id" = ${rows[0].lot_id}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "listings" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return this.loadListing(tx, id);
  }

  /**
   * Existing listings hide from actors with no relationship to the vendor (404) while
   * related actors with the wrong context or role receive an explicit 403.
   */
  private async authorizeExistingListing(
    tx: Prisma.TransactionClient,
    actor: RequestActor,
    vendorId: string,
    permission: 'LISTING_DRAFT_EDIT' | 'LISTING_PUBLISH',
    lockVendor: boolean,
    requirePublishable = false,
  ) {
    try {
      return await resolveVendorAuthority(tx, actor, vendorId, {
        permission,
        lockVendor,
        requirePublishable,
      });
    } catch (error) {
      if (
        error instanceof ForbiddenException &&
        ['WRONG_VENDOR_IDENTITY', 'MEMBERSHIP_REQUIRED'].includes(
          (error.getResponse() as { code?: string }).code ?? '',
        )
      ) {
        throw new NotFoundException({ code: 'LISTING_NOT_FOUND', message: 'Offer not found.' });
      }
      throw error;
    }
  }

  /** Vendor identity for the acting context, used by the owner dashboard. */
  private async vendorForContext(tx: Prisma.TransactionClient, actor: RequestActor) {
    if (actor.actingOrganizationId) {
      const membership = actor.actingMembership;
      if (!membership || membership.organizationType !== 'VENDOR') {
        return null;
      }
      if (!['OWNER', 'MANAGER', 'STAFF'].includes(membership.role)) {
        throw new ForbiddenException({
          code: 'ORG_ROLE_DENIED',
          message: 'Collectors cannot manage offers. Open My pickups for your assignments.',
        });
      }
      return tx.vendorProfile.findUnique({
        where: { organizationId: actor.actingOrganizationId },
        include: { organization: true },
      });
    }
    return tx.vendorProfile.findUnique({
      where: { personalProfileId: actor.profileId },
      include: { organization: true },
    });
  }

  private vendorSummary(
    vendor: Prisma.VendorProfileGetPayload<{ include: { organization: true } }>,
    slotsUsed: number,
  ) {
    const isPersonal = vendor.ownerType === 'PERSONAL';
    const wholesaleAllowed = isPersonal
      ? vendor.verificationStatus === 'VERIFIED'
      : vendor.organization?.status === 'APPROVED';
    const canPublish = isPersonal ? true : vendor.organization?.status === 'APPROVED';
    return {
      id: vendor.id,
      name: vendor.publicDisplayName,
      ownerType: vendor.ownerType,
      areaKey: vendor.areaKey,
      verificationStatus: vendor.verificationStatus,
      organizationStatus: vendor.organization?.status ?? null,
      activeListingLimit: vendor.activeListingLimit,
      slotsUsed,
      canPublishRetail: canPublish,
      canPublishWholesale: canPublish && wholesaleAllowed,
    };
  }

  private toDraftState(listing: ListingWithRelations): ListingDraftState {
    const schema = listing.categoryPolicy?.formSchema;
    return {
      stream: listing.stream,
      mode: listing.mode,
      confirmationPolicy: listing.confirmationPolicy,
      title: listing.title,
      description: listing.description,
      areaKey: listing.areaKey,
      privateDirections: listing.privateDirections,
      loadingNotes: listing.loadingNotes,
      formDetails:
        listing.formDetails && typeof listing.formDetails === 'object' && !Array.isArray(listing.formDetails)
          ? (listing.formDetails as Record<string, unknown>)
          : null,
      unitPriceMinor: listing.unitPriceMinor,
      minOrderQty: listing.minOrderQty,
      pickupStartAt: listing.pickupStartAt,
      pickupEndAt: listing.pickupEndAt,
      eligibilityCutoffAt: listing.eligibilityCutoffAt,
      categoryPolicyId: listing.categoryPolicyId,
      categoryFormSchema:
        schema && typeof schema === 'object' && !Array.isArray(schema)
          ? (schema as Record<string, unknown>)
          : null,
      offeredQty: listing.lot.offeredQty,
    };
  }

  private listingColumns(state: ListingDraftState) {
    return {
      stream: state.stream,
      mode: state.mode,
      confirmationPolicy: state.confirmationPolicy,
      title: state.title,
      description: state.description,
      areaKey: state.areaKey,
      privateDirections: state.privateDirections,
      loadingNotes: state.loadingNotes,
      formDetails: state.formDetails ? (state.formDetails as Prisma.InputJsonObject) : Prisma.DbNull,
      unitPriceMinor: state.unitPriceMinor,
      minOrderQty: state.minOrderQty,
      pickupStartAt: state.pickupStartAt,
      pickupEndAt: state.pickupEndAt,
      eligibilityCutoffAt: state.eligibilityCutoffAt,
    };
  }

  /**
   * Applies submitted fields to the current draft state with field-level validation.
   * Malformed values are always rejected; missing-but-required values only block publication.
   */
  private async applyInput(
    tx: Prisma.TransactionClient,
    current: ListingDraftState,
    currentPolicy: { id: string; code: string; formSchema: Prisma.JsonValue } | null,
    input: InputBag,
  ): Promise<{
    next: ListingDraftState;
    lotRef: string | undefined;
    categoryPolicy: { id: string; formSchema: Prisma.JsonValue } | null;
  }> {
    const issues: ListingIssue[] = [];
    const bad = (field: string, code: string, message: string) => issues.push({ field, code, message });
    const next: ListingDraftState = { ...current };

    if (input.mode) {
      next.mode = input.mode;
      if (input.mode === 'DONATION') {
        next.unitPriceMinor = 0;
      }
    }

    let categoryPolicy: { id: string; formSchema: Prisma.JsonValue } | null = currentPolicy;
    if (input.categoryCode !== undefined && input.categoryCode !== currentPolicy?.code) {
      const policy = await tx.categoryPolicy.findFirst({
        where: { code: input.categoryCode, stream: next.stream, isActive: true },
        orderBy: { version: 'desc' },
      });
      if (!policy) {
        bad('categoryCode', 'UNKNOWN_CATEGORY', 'Choose a category that is available for this stream.');
      } else {
        categoryPolicy = policy;
        next.categoryPolicyId = policy.id;
        next.categoryFormSchema = policy.formSchema as Record<string, unknown>;
      }
    }

    if (input.title !== undefined) next.title = input.title.trim();
    if (input.description !== undefined) next.description = input.description.trim();
    if (input.privateDirections !== undefined) next.privateDirections = input.privateDirections.trim();

    if (input.loadingNotes !== undefined) {
      const notes = input.loadingNotes.trim();
      next.loadingNotes = notes.length > 0 ? notes : null;
    }

    if (input.areaKey !== undefined) {
      if (!isKnownArea(input.areaKey)) {
        bad('areaKey', 'UNKNOWN_AREA', 'Choose one of the demo pickup areas.');
      } else {
        next.areaKey = input.areaKey;
      }
    }

    if (input.formDetails !== undefined) {
      const details: Record<string, string> = {};
      for (const [key, value] of Object.entries(input.formDetails)) {
        if (!(FORM_DETAIL_KEYS as readonly string[]).includes(key)) {
          bad(`formDetails.${key}`, 'UNKNOWN_FORM_FIELD', 'This category detail is not recognised.');
        } else if (typeof value !== 'string' || value.length > 500) {
          bad(`formDetails.${key}`, 'INVALID_FORM_FIELD', 'Use plain text of at most 500 characters.');
        } else if (value.trim().length > 0) {
          details[key] = value.trim();
        }
      }
      next.formDetails = Object.keys(details).length > 0 ? details : null;
    }

    if (input.quantity !== undefined) {
      if (next.stream === 'RETAIL') {
        const bundles = parseScaledDecimal(input.quantity, 0);
        if (bundles === null) {
          bad('quantity', 'INVALID_QUANTITY', 'Retail offers use whole bundles (no fractions).');
        } else if (bundles <= 0) {
          bad('quantity', 'QUANTITY_MUST_BE_POSITIVE', 'Enter at least one bundle.');
        } else if (bundles > MAX_RETAIL_BUNDLES) {
          bad('quantity', 'QUANTITY_TOO_LARGE', `Retail offers are limited to ${MAX_RETAIL_BUNDLES} bundles.`);
        } else {
          next.offeredQty = bundles;
        }
      } else {
        const grams = kgToGrams(input.quantity);
        if (grams === null) {
          bad('quantity', 'INVALID_QUANTITY', 'Enter kilograms with up to three decimal places.');
        } else if (grams <= 0) {
          bad('quantity', 'QUANTITY_MUST_BE_POSITIVE', 'Enter a quantity greater than zero.');
        } else if (grams > MAX_WHOLESALE_GRAMS) {
          bad('quantity', 'QUANTITY_TOO_LARGE', 'Wholesale lots are limited to 100,000 kg in the demo.');
        } else {
          next.offeredQty = grams;
        }
      }
    }

    if (input.priceLkr !== undefined) {
      const minor = lkrToMinor(input.priceLkr);
      if (minor === null) {
        bad('priceLkr', 'INVALID_PRICE', 'Enter LKR with up to two decimal places.');
      } else if (next.mode === 'DONATION') {
        if (minor !== 0) {
          bad('priceLkr', 'DONATION_PRICE_FORBIDDEN', 'Donations are always free. Leave the price empty.');
        }
      } else if (minor <= 0) {
        bad('priceLkr', 'PRICE_MUST_BE_POSITIVE', 'A sale price must be greater than zero.');
      } else if (minor > MAX_UNIT_PRICE_MINOR) {
        bad('priceLkr', 'PRICE_TOO_LARGE', 'The demo price limit is LKR 100,000 per unit.');
      } else {
        next.unitPriceMinor = minor;
      }
    }

    if (input.minimumKg !== undefined) {
      if (next.stream === 'RETAIL') {
        bad('minimumKg', 'MINIMUM_NOT_ALLOWED', 'Retail bundles are reserved whole and have no minimum.');
      } else {
        const grams = kgToGrams(input.minimumKg);
        if (grams === null) {
          bad('minimumKg', 'INVALID_QUANTITY', 'Enter the minimum in kilograms with up to three decimals.');
        } else if (grams <= 0) {
          bad('minimumKg', 'MINIMUM_MUST_BE_POSITIVE', 'The bulk minimum must be greater than zero.');
        } else {
          next.minOrderQty = grams;
        }
      }
    }

    if (input.confirmationPolicy !== undefined) {
      if (next.stream === 'RETAIL') {
        bad('confirmationPolicy', 'POLICY_NOT_ALLOWED', 'Retail bundles are always reserved immediately.');
      } else {
        next.confirmationPolicy = input.confirmationPolicy;
      }
    }

    const parseInstant = (field: string, raw: string | undefined): Date | null | undefined => {
      if (raw === undefined) return undefined;
      if (!TZ_SUFFIX.test(raw)) {
        bad(field, 'TIMEZONE_REQUIRED', 'Send timestamps as ISO 8601 with a UTC offset.');
        return undefined;
      }
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) {
        bad(field, 'INVALID_TIMESTAMP', 'This date and time is not valid.');
        return undefined;
      }
      return parsed;
    };
    const start = parseInstant('pickupStartAt', input.pickupStartAt);
    const end = parseInstant('pickupEndAt', input.pickupEndAt);
    const cutoff = parseInstant('eligibilityCutoffAt', input.eligibilityCutoffAt);
    if (start) next.pickupStartAt = start;
    if (end) next.pickupEndAt = end;
    if (cutoff) next.eligibilityCutoffAt = cutoff;
    if (next.pickupEndAt && !next.eligibilityCutoffAt) {
      next.eligibilityCutoffAt = next.pickupEndAt;
    }
    // When the end moves later than a previously defaulted cutoff, keep the invariant end <= cutoff.
    if (
      end &&
      !cutoff &&
      current.eligibilityCutoffAt &&
      current.pickupEndAt &&
      current.eligibilityCutoffAt.getTime() === current.pickupEndAt.getTime()
    ) {
      next.eligibilityCutoffAt = end;
    }
    if (next.pickupStartAt && next.pickupEndAt && next.pickupStartAt.getTime() >= next.pickupEndAt.getTime()) {
      bad('pickupEndAt', 'WINDOW_INVALID', 'The pickup window must end after it starts.');
    }
    if (next.pickupEndAt && next.eligibilityCutoffAt && next.eligibilityCutoffAt.getTime() < next.pickupEndAt.getTime()) {
      bad('eligibilityCutoffAt', 'CUTOFF_INVALID', 'The eligibility cut-off cannot be earlier than the pickup end.');
    }

    if (
      next.stream === 'WHOLESALE' &&
      next.minOrderQty !== null &&
      next.offeredQty > 0 &&
      next.minOrderQty > next.offeredQty
    ) {
      bad('minimumKg', 'MINIMUM_EXCEEDS_STOCK', 'The minimum cannot be larger than the offered quantity.');
    }

    if (issues.length > 0) {
      unprocessable(issues);
    }

    return { next, lotRef: input.lotRef, categoryPolicy };
  }

  // ---------------------------------------------------------------------------
  // Views
  // ---------------------------------------------------------------------------

  private unitFor(stream: 'RETAIL' | 'WHOLESALE'): 'bundle' | 'kg' {
    return stream === 'WHOLESALE' ? 'kg' : 'bundle';
  }

  private ownerSummary(l: ListingWithRelations) {
    const stream = l.stream;
    return {
      id: l.id,
      status: l.status,
      stream,
      mode: l.mode,
      confirmationPolicy: l.confirmationPolicy,
      title: l.title,
      areaKey: l.areaKey,
      areaName: areaName(l.areaKey),
      unit: this.unitFor(stream),
      offered: displayQuantity(stream, l.lot.offeredQty),
      available: displayQuantity(stream, l.lot.availableQty),
      held: displayQuantity(stream, l.lot.heldQty),
      unitPriceMinor: l.unitPriceMinor,
      pickupStartAt: toIso(l.pickupStartAt),
      pickupEndAt: toIso(l.pickupEndAt),
      lotRef: l.lot.externalLotRef,
      publishedAt: toIso(l.publishedAt),
      updatedAt: l.updatedAt.toISOString(),
    };
  }

  private async ownerDetail(tx: Prisma.TransactionClient, l: ListingWithRelations) {
    const now = await this.dbNow(tx);
    const stream = l.stream;
    const state = this.toDraftState(l);
    const issues = l.status === 'DRAFT' ? collectPublicationIssues(state, now) : [];
    const used = await this.countSlotsUsed(tx, l.vendorId, now);

    const [pendingRequests, confirmedReservations] = await Promise.all([
      tx.bulkRequest.count({ where: { listingId: l.id, status: 'PENDING' } }),
      tx.reservation.count({ where: { listingId: l.id, status: 'RESERVED' } }),
    ]);

    const blockers: Array<{ code: string; message: string }> = [];
    if (l.status === 'DRAFT') {
      if (l.vendor.ownerType === 'PERSONAL' && !l.vendor.verificationStatus.match(/VERIFIED/) && stream === 'WHOLESALE') {
        blockers.push({
          code: 'PERSONAL_VERIFICATION_REQUIRED',
          message: 'Wholesale publishing needs operator verification. You can keep saving this draft.',
        });
      }
      if (l.vendor.ownerType === 'PERSONAL' && l.vendor.verificationStatus === 'PENDING' && stream === 'WHOLESALE') {
        // message already covers the pending case
      }
      if (l.vendor.ownerType === 'ORGANIZATION' && l.vendor.organization?.status !== 'APPROVED') {
        blockers.push({
          code: 'ORGANIZATION_NOT_APPROVED',
          message: 'This vendor organization must be approved by an operator before publishing.',
        });
      }
      if (used >= l.vendor.activeListingLimit) {
        blockers.push({
          code: 'LISTING_LIMIT_REACHED',
          message: `All ${l.vendor.activeListingLimit} listing slots are in use. Fully held offers still occupy a slot until their window closes.`,
        });
      }
    }

    return {
      id: l.id,
      vendor: this.vendorSummary(l.vendor, used),
      status: l.status,
      stream,
      mode: l.mode,
      confirmationPolicy: l.confirmationPolicy,
      confirmationFrozen: l.status !== 'DRAFT',
      title: l.title,
      description: l.description,
      category: l.categoryPolicy
        ? {
            code: l.categoryPolicy.code,
            label: l.categoryPolicy.label,
            version: l.categoryPolicy.version,
            formSchema: l.categoryPolicy.formSchema,
          }
        : null,
      formDetails: state.formDetails,
      lotRef: l.lot.externalLotRef,
      unit: this.unitFor(stream),
      quantity: displayQuantity(stream, l.lot.offeredQty),
      minimumKg: l.minOrderQty === null ? null : l.minOrderQty / 1000,
      priceLkr: minorToLkr(l.unitPriceMinor),
      unitPriceMinor: l.unitPriceMinor,
      loadingNotes: l.loadingNotes,
      areaKey: l.areaKey,
      areaName: areaName(l.areaKey),
      privateDirections: l.privateDirections,
      pickupStartAt: toIso(l.pickupStartAt),
      pickupEndAt: toIso(l.pickupEndAt),
      eligibilityCutoffAt: toIso(l.eligibilityCutoffAt),
      balances: {
        offered: displayQuantity(stream, l.lot.offeredQty),
        available: displayQuantity(stream, l.lot.availableQty),
        held: displayQuantity(stream, l.lot.heldQty),
        collected: displayQuantity(stream, l.lot.collectedQty),
        setAside: displayQuantity(stream, l.lot.setAsideQty),
      },
      affected: { pendingRequests, confirmedReservations },
      issues,
      blockers,
      publicPath: `/offers/${l.id}`,
      publishedAt: toIso(l.publishedAt),
      closedAt: toIso(l.closedAt),
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    };
  }
}
