import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DEMO_AREA_OPTIONS, areaName, isKnownArea } from '../../common/domain/areas';
import {
  bulkTotalMinor,
  displayQuantity,
  effectiveMinimumGrams,
  isRemainderOnly,
} from '../../common/domain/units';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { ListOffersQueryDto } from './listings.dto';

const PAGE_SIZE = 20;

const cardInclude = {
  lot: { select: { availableQty: true, offeredQty: true } },
  categoryPolicy: { select: { code: true, label: true, version: true } },
  vendor: {
    select: {
      id: true,
      publicDisplayName: true,
      ownerType: true,
      verificationStatus: true,
      areaKey: true,
      bio: true,
      organization: { select: { status: true } },
    },
  },
} satisfies Prisma.ListingInclude;

type CardListing = Prisma.ListingGetPayload<{ include: typeof cardInclude }>;

const PUBLIC_VENDOR_FILTER: Prisma.VendorProfileWhereInput = {
  OR: [{ ownerType: 'PERSONAL' }, { organization: { status: 'APPROVED' } }],
};

/** Reliability is derived in Milestone 5; until then every vendor is a New Member (docs/01 P11). */
const NEW_MEMBER = { label: 'New Member', percentage: null } as const;

interface Cursor {
  sort: 'ending' | 'newest';
  /** ISO timestamp of the pickup end (ending) or publication (newest). */
  at: string;
  id: string;
}

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw: string | undefined, sort: 'ending' | 'newest'): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<Cursor>;
    if (
      parsed.sort === sort &&
      typeof parsed.at === 'string' &&
      typeof parsed.id === 'string' &&
      !Number.isNaN(new Date(parsed.at).getTime()) &&
      /^[0-9a-f-]{36}$/i.test(parsed.id)
    ) {
      return parsed as Cursor;
    }
  } catch {
    // fall through
  }
  return null;
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  areas() {
    return { items: DEMO_AREA_OPTIONS.map((a) => ({ key: a.key, name: a.name })) };
  }

  async categories(stream?: 'RETAIL' | 'WHOLESALE') {
    const policies = await this.prisma.categoryPolicy.findMany({
      where: { isActive: true, ...(stream ? { stream } : {}) },
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
    });
    const latest = new Map<string, (typeof policies)[number]>();
    for (const p of policies) {
      if (!latest.has(p.code)) latest.set(p.code, p);
    }
    return {
      items: [...latest.values()].map((p) => ({
        code: p.code,
        label: p.label,
        stream: p.stream,
        version: p.version,
        formSchema: p.formSchema,
      })),
    };
  }

  async listOffers(query: ListOffersQueryDto) {
    const stream = query.stream ?? 'RETAIL';
    const sort = query.sort ?? 'ending';
    const now = new Date();
    const cursor = decodeCursor(query.cursor, sort);

    const and: Prisma.ListingWhereInput[] = [];
    if (cursor) {
      const at = new Date(cursor.at);
      if (sort === 'ending') {
        and.push({
          OR: [{ pickupEndAt: { gt: at } }, { pickupEndAt: at, id: { gt: cursor.id } }],
        });
      } else {
        and.push({
          OR: [{ publishedAt: { lt: at } }, { publishedAt: at, id: { lt: cursor.id } }],
        });
      }
    }
    const q = query.q?.trim();
    if (q) {
      and.push({
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { vendor: { publicDisplayName: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    const where: Prisma.ListingWhereInput = {
      status: 'ACTIVE',
      stream,
      pickupEndAt: { gt: now },
      lot: { availableQty: { gt: 0 } },
      vendor: PUBLIC_VENDOR_FILTER,
      ...(query.area && isKnownArea(query.area) ? { areaKey: query.area } : {}),
      ...(query.mode ? { mode: query.mode } : {}),
      ...(query.category ? { categoryPolicy: { code: query.category } } : {}),
      ...(and.length > 0 ? { AND: and } : {}),
    };

    const rows = await this.prisma.listing.findMany({
      where,
      include: cardInclude,
      orderBy:
        sort === 'ending'
          ? [{ pickupEndAt: 'asc' }, { id: 'asc' }]
          : [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE + 1,
    });

    const page = rows.slice(0, PAGE_SIZE);
    const hasMore = rows.length > PAGE_SIZE;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCursor({
            sort,
            at: (sort === 'ending' ? last.pickupEndAt : last.publishedAt)!.toISOString(),
            id: last.id,
          })
        : null;

    return {
      demo: true,
      stream,
      filters: {
        area: query.area && isKnownArea(query.area) ? query.area : null,
        mode: query.mode ?? null,
        category: query.category ?? null,
        q: q ?? null,
        sort,
      },
      items: page.map((l) => this.card(l)),
      nextCursor,
      generatedAt: now.toISOString(),
    };
  }

  async getOffer(id: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: cardInclude,
    });
    if (!listing || listing.status === 'DRAFT') {
      throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'This offer does not exist.' });
    }
    if (listing.vendor.ownerType === 'ORGANIZATION' && listing.vendor.organization?.status !== 'APPROVED') {
      throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'This offer does not exist.' });
    }

    const now = new Date();
    const reason = this.unavailableReason(listing, now);
    const card = this.card(listing);

    if (reason) {
      const alternatives = await this.alternatives(listing, now);
      return {
        demo: true,
        availability: { state: 'UNAVAILABLE' as const, reason },
        message: 'This offer is no longer available.',
        offer: {
          id: card.id,
          title: card.title,
          stream: card.stream,
          mode: card.mode,
          areaKey: card.areaKey,
          areaName: card.areaName,
          vendor: card.vendor,
        },
        alternatives,
        generatedAt: now.toISOString(),
      };
    }

    const loading = listing.stream === 'WHOLESALE' ? listing.loadingNotes : null;
    const details =
      listing.formDetails && typeof listing.formDetails === 'object' && !Array.isArray(listing.formDetails)
        ? (listing.formDetails as Record<string, string>)
        : {};
    return {
      demo: true,
      availability: { state: 'AVAILABLE' as const, reason: null },
      offer: {
        ...card,
        description: listing.description,
        loadingNotes: loading,
        details,
        eligibilityCutoffAt: listing.eligibilityCutoffAt?.toISOString() ?? null,
        publishedAt: listing.publishedAt?.toISOString() ?? null,
        collection: {
          method: 'SELF_COLLECTION',
          note: 'Collect in person during the pickup window. Exact directions are shared after your pickup is confirmed.',
          paymentNote:
            listing.mode === 'DONATION'
              ? 'Free donation. No payment or platform fee.'
              : 'Simulated payment to the vendor at pickup. No platform commission.',
        },
      },
      alternatives: [],
      generatedAt: now.toISOString(),
    };
  }

  async getVendor(id: string) {
    const vendor = await this.prisma.vendorProfile.findFirst({
      where: { id, ...PUBLIC_VENDOR_FILTER },
      select: {
        id: true,
        publicDisplayName: true,
        ownerType: true,
        areaKey: true,
        bio: true,
        verificationStatus: true,
        organization: { select: { status: true } },
      },
    });
    if (!vendor) {
      throw new NotFoundException({ code: 'VENDOR_NOT_FOUND', message: 'This vendor profile does not exist.' });
    }
    const now = new Date();
    const offers = await this.prisma.listing.findMany({
      where: {
        vendorId: id,
        status: 'ACTIVE',
        pickupEndAt: { gt: now },
        lot: { availableQty: { gt: 0 } },
      },
      include: cardInclude,
      orderBy: [{ pickupEndAt: 'asc' }, { id: 'asc' }],
      take: PAGE_SIZE,
    });
    return {
      demo: true,
      vendor: {
        id: vendor.id,
        name: vendor.publicDisplayName,
        ownerType: vendor.ownerType,
        areaKey: vendor.areaKey,
        areaName: areaName(vendor.areaKey),
        bio: vendor.bio,
        verified: this.isVerified(vendor),
        reliability: NEW_MEMBER,
      },
      offers: offers.map((l) => this.card(l)),
      generatedAt: now.toISOString(),
    };
  }

  /**
   * Public live URL entries eligible for XML sitemap generation when indexing is enabled.
   * Excludes drafts, closed/expired/exhausted/suspended offers, pending/declined/suspended
   * organizations, filter combinations, and all private routes.
   */
  async sitemapEntries() {
    const now = new Date();
    const [offers, vendors] = await Promise.all([
      this.prisma.listing.findMany({
        where: {
          status: 'ACTIVE',
          pickupEndAt: { gt: now },
          lot: { availableQty: { gt: 0 } },
          vendor: PUBLIC_VENDOR_FILTER,
        },
        select: { id: true, updatedAt: true },
        orderBy: [{ pickupEndAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.vendorProfile.findMany({
        where: PUBLIC_VENDOR_FILTER,
        select: { id: true, updatedAt: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    return {
      offers: offers.map((o) => ({ id: o.id, updatedAt: o.updatedAt.toISOString() })),
      vendors: vendors.map((v) => ({ id: v.id, updatedAt: v.updatedAt.toISOString() })),
      generatedAt: now.toISOString(),
    };
  }

  // ---------------------------------------------------------------------------

  private isVerified(vendor: {
    ownerType: 'PERSONAL' | 'ORGANIZATION';
    verificationStatus: string;
    organization: { status: string } | null;
  }): boolean {
    return vendor.ownerType === 'ORGANIZATION'
      ? vendor.organization?.status === 'APPROVED'
      : vendor.verificationStatus === 'VERIFIED';
  }

  private unavailableReason(l: CardListing, now: Date): string | null {
    if (l.status === 'WITHDRAWN') return 'WITHDRAWN';
    if (l.status === 'SUSPENDED') return 'SUSPENDED';
    if (l.status === 'EXPIRED' || !l.pickupEndAt || l.pickupEndAt.getTime() <= now.getTime()) return 'ENDED';
    if (l.status === 'EXHAUSTED' || l.lot.availableQty <= 0) return 'SOLD_OUT';
    return null;
  }

  private async alternatives(l: CardListing, now: Date) {
    const base: Prisma.ListingWhereInput = {
      status: 'ACTIVE',
      id: { not: l.id },
      pickupEndAt: { gt: now },
      lot: { availableQty: { gt: 0 } },
      vendor: PUBLIC_VENDOR_FILTER,
    };
    let rows = await this.prisma.listing.findMany({
      where: { ...base, vendorId: l.vendorId },
      include: cardInclude,
      orderBy: [{ pickupEndAt: 'asc' }, { id: 'asc' }],
      take: 3,
    });
    if (rows.length === 0) {
      rows = await this.prisma.listing.findMany({
        where: { ...base, areaKey: l.areaKey, stream: l.stream },
        include: cardInclude,
        orderBy: [{ pickupEndAt: 'asc' }, { id: 'asc' }],
        take: 3,
      });
    }
    return rows.map((r) => this.card(r));
  }

  /** Public card. Contains only fields safe for anonymous HTML, caches and search snippets. */
  card(l: CardListing) {
    const stream = l.stream;
    const available = l.lot.availableQty;
    const minGrams = l.minOrderQty;
    const effectiveMin =
      stream === 'WHOLESALE' && minGrams !== null ? effectiveMinimumGrams(minGrams, available) : null;
    const remainderOnly =
      stream === 'WHOLESALE' && minGrams !== null ? isRemainderOnly(minGrams, available) : false;

    let startingTotalMinor: number | null = null;
    if (l.mode === 'DONATION') {
      startingTotalMinor = 0;
    } else if (stream === 'RETAIL') {
      startingTotalMinor = l.unitPriceMinor;
    } else if (effectiveMin !== null) {
      startingTotalMinor = bulkTotalMinor(l.unitPriceMinor, effectiveMin);
    }

    return {
      id: l.id,
      title: l.title,
      stream,
      mode: l.mode,
      category: l.categoryPolicy
        ? { code: l.categoryPolicy.code, label: l.categoryPolicy.label }
        : null,
      unit: stream === 'WHOLESALE' ? ('kg' as const) : ('bundle' as const),
      available: displayQuantity(stream, available),
      offered: displayQuantity(stream, l.lot.offeredQty),
      unitPriceMinor: l.unitPriceMinor,
      priceBasis:
        l.mode === 'DONATION'
          ? ('FREE' as const)
          : stream === 'WHOLESALE'
            ? ('PER_KG' as const)
            : ('PER_BUNDLE' as const),
      minimumKg: minGrams === null ? null : displayQuantity('WHOLESALE', minGrams),
      effectiveMinimumKg: effectiveMin === null ? null : displayQuantity('WHOLESALE', effectiveMin),
      remainderOnly,
      confirmationPolicy: l.confirmationPolicy,
      startingTotalMinor,
      areaKey: l.areaKey,
      areaName: areaName(l.areaKey),
      pickupStartAt: l.pickupStartAt?.toISOString() ?? null,
      pickupEndAt: l.pickupEndAt?.toISOString() ?? null,
      vendor: {
        id: l.vendor.id,
        name: l.vendor.publicDisplayName,
        ownerType: l.vendor.ownerType,
        verified: this.isVerified(l.vendor),
        areaKey: l.vendor.areaKey,
        reliability: NEW_MEMBER,
      },
    };
  }
}
