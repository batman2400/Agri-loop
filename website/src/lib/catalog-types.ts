export interface AreaOption {
  key: string;
  name: string;
}

export interface CategoryOption {
  code: string;
  label: string;
  stream: 'RETAIL' | 'WHOLESALE';
  version: number;
  formSchema: {
    requiresAllergenNote?: boolean;
    requiresLoadingNotes?: boolean;
    unit?: string;
  };
}

export interface ReliabilitySummary {
  label: string;
  percentage: number | null;
}

export interface PublicOfferCard {
  id: string;
  title: string;
  stream: 'RETAIL' | 'WHOLESALE';
  mode: 'SALE' | 'DONATION';
  category: { code: string; label: string } | null;
  unit: 'bundle' | 'kg';
  available: number;
  offered: number;
  unitPriceMinor: number;
  priceBasis: 'FREE' | 'PER_BUNDLE' | 'PER_KG';
  minimumKg: number | null;
  effectiveMinimumKg: number | null;
  remainderOnly: boolean;
  confirmationPolicy: 'INSTANT' | 'MANUAL' | null;
  startingTotalMinor: number | null;
  areaKey: string;
  areaName: string;
  pickupStartAt: string | null;
  pickupEndAt: string | null;
  vendor: {
    id: string;
    name: string;
    ownerType: 'PERSONAL' | 'ORGANIZATION';
    verified: boolean;
    areaKey: string;
    reliability: ReliabilitySummary;
  };
}

export interface PublicOffersListResponse {
  demo: boolean;
  stream: 'RETAIL' | 'WHOLESALE';
  filters: {
    area: string | null;
    mode: 'SALE' | 'DONATION' | null;
    category: string | null;
    q: string | null;
    sort: 'ending' | 'newest';
  };
  items: PublicOfferCard[];
  nextCursor: string | null;
  generatedAt: string;
}

export interface PublicOfferAvailableDetail extends PublicOfferCard {
  description: string;
  loadingNotes: string | null;
  details: Record<string, string>;
  eligibilityCutoffAt: string | null;
  publishedAt: string | null;
  collection: {
    method: 'SELF_COLLECTION';
    note: string;
    paymentNote: string;
  };
}

export interface PublicOfferUnavailableStub {
  id: string;
  title: string;
  stream: 'RETAIL' | 'WHOLESALE';
  mode: 'SALE' | 'DONATION';
  areaKey: string;
  areaName: string;
  vendor: PublicOfferCard['vendor'];
}

export interface PublicOfferAvailableResponse {
  demo: boolean;
  availability: { state: 'AVAILABLE'; reason: null };
  offer: PublicOfferAvailableDetail;
  alternatives: PublicOfferCard[];
  generatedAt: string;
}

export interface PublicOfferUnavailableResponse {
  demo: boolean;
  availability: { state: 'UNAVAILABLE'; reason: string };
  message: string;
  offer: PublicOfferUnavailableStub;
  alternatives: PublicOfferCard[];
  generatedAt: string;
}

export type PublicOfferDetailResponse =
  | PublicOfferAvailableResponse
  | PublicOfferUnavailableResponse;

export function isOfferAvailable(
  res: PublicOfferDetailResponse,
): res is PublicOfferAvailableResponse {
  return res.availability.state === 'AVAILABLE';
}

export interface PublicVendorResponse {
  demo: boolean;
  vendor: {
    id: string;
    name: string;
    ownerType: 'PERSONAL' | 'ORGANIZATION';
    areaKey: string;
    areaName: string;
    bio: string | null;
    verified: boolean;
    reliability: ReliabilitySummary;
  };
  offers: PublicOfferCard[];
  generatedAt: string;
}

export interface OwnedVendorSummary {
  id: string;
  name: string;
  ownerType: 'PERSONAL' | 'ORGANIZATION';
  areaKey: string;
  verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'DECLINED';
  organizationStatus: 'PENDING' | 'APPROVED' | 'DECLINED' | 'SUSPENDED' | null;
  activeListingLimit: number;
  slotsUsed: number;
  canPublishRetail: boolean;
  canPublishWholesale: boolean;
}

export interface OwnedListingSummary {
  id: string;
  status: 'DRAFT' | 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'SUSPENDED' | 'WITHDRAWN';
  stream: 'RETAIL' | 'WHOLESALE';
  mode: 'SALE' | 'DONATION';
  confirmationPolicy: 'INSTANT' | 'MANUAL' | null;
  title: string;
  areaKey: string;
  areaName: string;
  unit: 'bundle' | 'kg';
  offered: number;
  available: number;
  held: number;
  unitPriceMinor: number;
  pickupStartAt: string | null;
  pickupEndAt: string | null;
  lotRef: string;
  publishedAt: string | null;
  updatedAt: string;
}

export interface OwnedListingsResponse {
  context: string;
  vendor: OwnedVendorSummary | null;
  items: OwnedListingSummary[];
}

export interface OwnedListingDetail {
  id: string;
  vendor: OwnedVendorSummary;
  status: OwnedListingSummary['status'];
  stream: 'RETAIL' | 'WHOLESALE';
  mode: 'SALE' | 'DONATION';
  confirmationPolicy: 'INSTANT' | 'MANUAL' | null;
  confirmationFrozen: boolean;
  title: string;
  description: string;
  category: {
    code: string;
    label: string;
    version: number;
    formSchema: Record<string, unknown>;
  } | null;
  formDetails: Record<string, string> | null;
  lotRef: string;
  unit: 'bundle' | 'kg';
  quantity: number;
  minimumKg: number | null;
  priceLkr: number;
  unitPriceMinor: number;
  loadingNotes: string | null;
  areaKey: string;
  areaName: string;
  privateDirections: string;
  pickupStartAt: string | null;
  pickupEndAt: string | null;
  eligibilityCutoffAt: string | null;
  balances: {
    offered: number;
    available: number;
    held: number;
    collected: number;
    setAside: number;
  };
  affected: {
    pendingRequests: number;
    confirmedReservations: number;
  };
  issues: Array<{ field: string; code: string; message: string }>;
  blockers: Array<{ code: string; message: string }>;
  publicPath: string;
  publishedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEventItem {
  id: string;
  recipientProfileId: string;
  actingContext: string;
  eventType: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  createdAt: string;
}
