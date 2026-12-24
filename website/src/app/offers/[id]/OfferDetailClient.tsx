'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Flag,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { LiveStatusBanner } from '@/components/LiveStatusBanner';
import { OfferCard } from '@/components/OfferCard';
import { apiRequest } from '@/lib/api';
import {
  isOfferAvailable,
  type PublicOfferAvailableDetail,
  type PublicOfferDetailResponse,
} from '@/lib/catalog-types';
import {
  computeBulkTotalMinor,
  formatLkr,
  formatPickupWindow,
  formatQuantity,
  isoToColomboParts,
  parseKgToGrams,
} from '@/lib/format';
import { useLiveRefresh } from '@/lib/use-live-refresh';

interface OrgRosterMember {
  profileId: string;
  fullName: string;
  role: string;
  status: string;
}

export function OfferDetailClient({
  initial,
  initialRequestedQty,
}: {
  initial: PublicOfferDetailResponse;
  initialRequestedQty?: string;
}) {
  const { me, token, actingOrganizationId, setActingOrganizationId } = useAuth();

  const [detail, setDetail] = useState<PublicOfferDetailResponse>(initial);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [stockChangedBanner, setStockChangedBanner] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [checkingStock, setCheckingStock] = useState(false);

  const availableOffer: PublicOfferAvailableDetail | null = isOfferAvailable(detail)
    ? detail.offer
    : null;

  // Quantity controls (Retail: whole bundles starting at 1; Wholesale: kg starting at effective min)
  const initialBundles = useMemo(() => {
    if (!availableOffer || availableOffer.stream !== 'RETAIL') return 1;
    const parsed = initialRequestedQty ? Number.parseInt(initialRequestedQty, 10) : 1;
    if (!Number.isFinite(parsed) || parsed < 1) return 1;
    return Math.min(parsed, availableOffer.available);
  }, [availableOffer, initialRequestedQty]);

  const initialKg = useMemo(() => {
    if (!availableOffer || availableOffer.stream !== 'WHOLESALE') return '10';
    if (availableOffer.remainderOnly) {
      return String(availableOffer.available);
    }
    if (initialRequestedQty && parseKgToGrams(initialRequestedQty) !== null) {
      return initialRequestedQty;
    }
    return String(availableOffer.effectiveMinimumKg ?? availableOffer.minimumKg ?? availableOffer.available);
  }, [availableOffer, initialRequestedQty]);

  const [bundles, setBundles] = useState<number>(initialBundles);
  const [kgInput, setKgInput] = useState<string>(initialKg);
  const [arrivalTime, setArrivalTime] = useState<string>(() => {
    if (!availableOffer?.pickupStartAt) return '17:00';
    return isoToColomboParts(availableOffer.pickupStartAt).time || '17:00';
  });
  const [capacityConfirmed, setCapacityConfirmed] = useState(false);
  const [orgMembers, setOrgMembers] = useState<OrgRosterMember[]>([]);
  const [collectorId, setCollectorId] = useState<string>('');

  const prevAvailableRef = useRef<number | null>(
    availableOffer ? availableOffer.available : null,
  );

  const applyFreshResponse = useCallback((fresh: PublicOfferDetailResponse, fromUserCommit = false) => {
    setDetail(fresh);
    if (!isOfferAvailable(fresh)) {
      const lostLastUnit = prevAvailableRef.current !== null && fresh.availability.reason === 'SOLD_OUT';
      const msg = lostLastUnit
        ? 'That bundle was just reserved. See other offers in this area.'
        : 'This offer is no longer available.';
      setAnnouncement(msg);
      if (fromUserCommit) {
        setStockChangedBanner(msg);
      }
      prevAvailableRef.current = null;
      return false;
    }

    const prevAvail = prevAvailableRef.current;
    prevAvailableRef.current = fresh.offer.available;

    if (prevAvail !== null && prevAvail !== fresh.offer.available) {
      const updatedText = `${formatQuantity(fresh.offer.available, fresh.offer.unit)} now available.`;
      setAnnouncement(updatedText);
      setStockChangedBanner(
        `Availability changed to ${formatQuantity(fresh.offer.available, fresh.offer.unit)}. Review the updated maximum and total before confirming.`,
      );
      if (fresh.offer.stream === 'RETAIL') {
        setBundles((curr) => Math.min(curr, fresh.offer.available));
      } else if (fresh.offer.remainderOnly) {
        setKgInput(String(fresh.offer.available));
      }
      return false;
    }
    return true;
  }, []);

  const refreshOffer = useCallback(async () => {
    const offerId = detail.offer.id;
    const fresh = await apiRequest<PublicOfferDetailResponse>(`/offers/${offerId}`);
    applyFreshResponse(fresh, false);
  }, [applyFreshResponse, detail.offer.id]);

  const live = useLiveRefresh({
    watchCatalog: true,
    areaKey: detail.offer.areaKey,
    onRefresh: refreshOffer,
  });

  // Load active organization members for collector nomination when acting as Owner/Manager
  const activeMembership = useMemo(
    () =>
      actingOrganizationId
        ? me?.memberships.find((m) => m.organizationId === actingOrganizationId) ?? null
        : null,
    [actingOrganizationId, me],
  );

  useEffect(() => {
    let active = true;
    if (!token || !activeMembership) {
      setOrgMembers([]);
      setCollectorId(me?.profile.id ?? '');
      return;
    }
    if (activeMembership.role !== 'OWNER' && activeMembership.role !== 'MANAGER') {
      setOrgMembers([]);
      return;
    }
    void (async () => {
      try {
        const org = await apiRequest<{ members: OrgRosterMember[] }>(
          `/organizations/${activeMembership.organizationId}`,
          { token },
        );
        if (!active) return;
        setOrgMembers(org.members);
        setCollectorId((prev) =>
          org.members.some((m) => m.profileId === prev)
            ? prev
            : (me?.profile.id ?? org.members[0]?.profileId ?? ''),
        );
      } catch {
        if (active) setOrgMembers([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeMembership, me?.profile.id, token]);

  if (!isOfferAvailable(detail)) {
    const { offer, alternatives, availability } = detail;
    const headline =
      availability.reason === 'SOLD_OUT' && stockChangedBanner
        ? stockChangedBanner
        : 'This offer is no longer available.';

    return (
      <div className="space-y-8">
        <LiveStatusBanner
          connectionState={live.connectionState}
          lastUpdatedAt={live.lastUpdatedAt}
          refreshing={live.refreshing}
          onManualRefresh={live.manualRefresh}
          announcement={announcement}
        />

        <nav aria-label="Breadcrumb" className="text-sm text-[#4b554e]">
          <Link href="/marketplace" className="font-medium text-[#1b5e3a] hover:underline">
            Browse
          </Link>{' '}
          / <span>{offer.stream === 'WHOLESALE' ? 'Wholesale' : 'Retail'}</span> /{' '}
          <span>{offer.title}</span>
        </nav>

        <section
          role="status"
          className="rounded-2xl border border-[#d5c39c] bg-[#fdf2e6] p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-[#a85a16]" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-[#1e2420]">{headline}</h1>
              <p className="text-sm text-[#4b554e]">
                “{offer.title}” from {offer.vendor.name} ({offer.areaName}) is closed to new reservations.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/vendors/${offer.vendor.id}`}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              View {offer.vendor.name}
            </Link>
            <Link
              href={`/marketplace?stream=${offer.stream}&area=${offer.areaKey}`}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[#d5c39c] bg-white px-4 text-sm font-semibold text-[#1e2420] hover:bg-[#faf8f3]"
            >
              See other offers in {offer.areaName}
            </Link>
          </div>
        </section>

        {alternatives.length > 0 && (
          <section aria-label="Alternative offers" className="space-y-4">
            <h2 className="text-xl font-bold text-[#1e2420]">Available nearby or from this vendor</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {alternatives.map((alt) => (
                <OfferCard key={alt.id} offer={alt} />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  const offer: PublicOfferAvailableDetail = detail.offer;
  const isDonation = offer.mode === 'DONATION';
  const isWholesale = offer.stream === 'WHOLESALE';

  // Price & quantity validation
  const effectiveKgStr = offer.remainderOnly ? String(offer.available) : kgInput;
  const parsedGrams = isWholesale ? parseKgToGrams(effectiveKgStr) : null;
  const availGrams = isWholesale ? Math.round(offer.available * 1000) : 0;
  const effMinGrams = isWholesale
    ? Math.round((offer.effectiveMinimumKg ?? offer.minimumKg ?? offer.available) * 1000)
    : 0;

  const estimatedTotalMinor = isDonation
    ? 0
    : isWholesale
      ? parsedGrams !== null
        ? computeBulkTotalMinor(offer.unitPriceMinor, parsedGrams)
        : 0
      : offer.unitPriceMinor * bundles;

  const returnQtyParam = isWholesale ? effectiveKgStr : String(bundles);
  const signInHref = `/auth/sign-in?next=${encodeURIComponent(`/offers/${offer.id}?qty=${returnQtyParam}`)}`;

  // Check if selected acting organization lacks permission or approval
  const orgIneligibleReason = !activeMembership
    ? null
    : activeMembership.organizationStatus !== 'APPROVED'
      ? `${activeMembership.organizationName} is ${activeMembership.organizationStatus.toLowerCase()}. Approved status is required to reserve on behalf of an organization.`
      : activeMembership.role !== 'OWNER' && activeMembership.role !== 'MANAGER'
        ? `Your role in ${activeMembership.organizationName} is ${activeMembership.role}. Only Owners and Managers can place organization reservations or nominate collectors.`
        : null;

  async function handleVerifyAndCommit() {
    setInputError(null);
    setReviewNotice(null);

    if (isWholesale) {
      if (parsedGrams === null || parsedGrams <= 0) {
        setInputError('Enter a valid quantity in kilograms with up to 3 decimal places.');
        return;
      }
      if (parsedGrams < effMinGrams) {
        setInputError(
          `Minimum eligible quantity is ${formatQuantity(effMinGrams / 1000, 'kg')}.`,
        );
        return;
      }
      if (parsedGrams > availGrams) {
        setInputError(
          `Only ${formatQuantity(offer.available, 'kg')} remains available.`,
        );
        return;
      }
      if (!capacityConfirmed) {
        setInputError('Confirm transport capacity and required containers before submitting.');
        return;
      }
    } else if (!Number.isInteger(bundles) || bundles < 1 || bundles > offer.available) {
      setInputError(`Choose between 1 and ${offer.available} whole bundle(s).`);
      return;
    }

    setCheckingStock(true);
    try {
      const fresh = await apiRequest<PublicOfferDetailResponse>(`/offers/${offer.id}`);
      const unchanged = applyFreshResponse(fresh, true);
      if (!unchanged) {
        return;
      }
      setStockChangedBanner(null);
      setReviewNotice(
        'Live availability and terms verified. Durable retail and wholesale pickup holds connect in Milestones 3–4.',
      );
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Unable to refresh live stock.');
    } finally {
      setCheckingStock(false);
    }
  }

  const primaryActionLabel = isWholesale
    ? offer.remainderOnly
      ? `${offer.confirmationPolicy === 'INSTANT' ? 'Reserve' : 'Request'} all ${formatQuantity(offer.available, 'kg')}`
      : `${offer.confirmationPolicy === 'INSTANT' ? 'Reserve' : 'Request'} ${effectiveKgStr || '0'} kg`
    : isDonation
      ? bundles === 1
        ? 'Reserve free bundle'
        : `Reserve ${bundles} free bundles`
      : `Reserve ${bundles} ${bundles === 1 ? 'bundle' : 'bundles'}`;

  return (
    <div className="space-y-6">
      <LiveStatusBanner
        connectionState={live.connectionState}
        lastUpdatedAt={live.lastUpdatedAt}
        refreshing={live.refreshing}
        onManualRefresh={live.manualRefresh}
        announcement={announcement}
      />

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-sm text-[#4b554e]">
        <Link href="/marketplace" className="font-medium text-[#1b5e3a] hover:underline">
          Browse
        </Link>{' '}
        /{' '}
        <Link
          href={`/marketplace?stream=${offer.stream}`}
          className="font-medium text-[#1b5e3a] hover:underline"
        >
          {isWholesale ? 'Wholesale' : 'Retail'}
        </Link>
        {offer.category ? ` / ${offer.category.label}` : ''}
      </nav>

      {/* Desktop: description on left, 360px reservation panel beside it; mobile: terms first, controls below */}
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_360px]">
        {/* Left column: What can I collect? When and where? */}
        <div className="space-y-6 rounded-2xl border border-[#e2dac9] bg-white p-6 sm:p-8">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span
                className={`rounded-full px-3 py-1 ${
                  isDonation ? 'bg-[#e6f2eb] text-[#144a2d]' : 'bg-[#f2ede3] text-[#1e2420]'
                }`}
              >
                {isDonation ? 'Free donation' : 'Discounted sale'}
              </span>
              {offer.category && (
                <span className="rounded-full border border-[#e2dac9] bg-[#faf8f3] px-3 py-1 font-medium text-[#4b554e]">
                  {offer.category.label}
                </span>
              )}
              {isWholesale && offer.confirmationPolicy && (
                <span
                  className={`rounded-full px-3 py-1 ${
                    offer.confirmationPolicy === 'INSTANT'
                      ? 'bg-[#e6f2eb] text-[#144a2d]'
                      : 'bg-[#fdf2e6] text-[#6e3a0c]'
                  }`}
                >
                  {offer.confirmationPolicy === 'INSTANT'
                    ? 'Instant reservation'
                    : 'Vendor approval required'}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-[#1e2420] sm:text-3xl">{offer.title}</h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#4b554e]">
              <Link
                href={`/vendors/${offer.vendor.id}`}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1b5e3a] hover:underline"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                {offer.vendor.name}
              </Link>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#1b5e3a]" aria-hidden="true" />
                Reliability: <strong className="text-[#1e2420]">{offer.vendor.reliability.label}</strong>
              </span>
            </div>
          </div>

          <div className="grid gap-3 rounded-xl border border-[#e2dac9] bg-[#faf8f3] p-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-[#4b554e]">Available stock</p>
              <p className="text-lg font-bold text-[#1e2420]">
                {formatQuantity(offer.available, offer.unit)} available
              </p>
              {isWholesale && offer.minimumKg !== null && (
                <p className="text-xs text-[#4b554e]">
                  {offer.remainderOnly
                    ? `Only ${formatQuantity(offer.available, 'kg')} left. Take all ${formatQuantity(offer.available, 'kg')}. Usual minimum ${formatQuantity(offer.minimumKg, 'kg')}.`
                    : `Usual minimum: ${formatQuantity(offer.minimumKg, 'kg')}`}
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#4b554e]">Price basis</p>
              <p className="text-lg font-bold text-[#1b5e3a]">
                {isDonation
                  ? 'Free donation (LKR 0)'
                  : `${formatLkr(offer.unitPriceMinor)} / ${offer.unit}`}
              </p>
              <p className="text-xs text-[#4b554e]">{offer.collection.paymentNote}</p>
            </div>
          </div>

          {/* Area & Colombo time window */}
          <div className="space-y-2 border-t border-[#e2dac9] pt-5 text-sm">
            <h2 className="text-base font-bold text-[#1e2420]">When and where to collect</h2>
            <p className="flex items-center gap-2 text-[#1e2420]">
              <MapPin className="h-4 w-4 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
              <span>
                <strong>{offer.areaName}</strong> · Self-collection · Colombo time
              </span>
            </p>
            <p className="flex items-center gap-2 text-[#1e2420]">
              <Clock className="h-4 w-4 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
              <span>{formatPickupWindow(offer.pickupStartAt, offer.pickupEndAt)}</span>
            </p>
            <p className="text-xs text-[#4b554e]">{offer.collection.note}</p>
          </div>

          {/* Contents & vendor notes */}
          <div className="space-y-3 border-t border-[#e2dac9] pt-5 text-sm">
            <h2 className="text-base font-bold text-[#1e2420]">Contents and vendor notes</h2>
            <p className="whitespace-pre-line leading-relaxed text-[#1e2420]">{offer.description}</p>

            {offer.details?.allergenNote && (
              <div className="rounded-lg border border-[#e2dac9] bg-[#faf8f3] p-3">
                <p className="text-xs font-semibold text-[#1e2420]">Allergens &amp; ingredients note</p>
                <p className="text-xs text-[#4b554e]">{offer.details.allergenNote}</p>
              </div>
            )}

            {isWholesale && offer.loadingNotes && (
              <div className="rounded-lg border border-[#d5c39c] bg-[#fdf2e6]/60 p-3.5 space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#6e3a0c]">
                  <Truck className="h-4 w-4" aria-hidden="true" />
                  Loading &amp; container requirements
                </p>
                <p className="text-xs text-[#1e2420]">{offer.loadingNotes}</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2dac9] pt-4 text-xs text-[#4b554e]">
            <Link href={`/vendors/${offer.vendor.id}`} className="font-semibold text-[#1b5e3a] underline">
              See other offers from {offer.vendor.name}
            </Link>
            <span className="inline-flex items-center gap-1">
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Self-collection · Bring suitable clean bags or crates
            </span>
          </div>
        </div>

        {/* Right column (360px on desktop): What will I owe & commitment review */}
        <aside
          aria-label="Reservation review"
          className="space-y-4 rounded-2xl border border-[#e2dac9] bg-white p-6"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#1e2420]">
              {activeMembership
                ? `${isWholesale && offer.confirmationPolicy === 'MANUAL' ? 'Request' : 'Reserve'} for ${activeMembership.organizationName}`
                : `${isWholesale && offer.confirmationPolicy === 'MANUAL' ? 'Request' : 'Reserve'} for yourself`}
            </h2>
            <p className="text-xs text-[#4b554e]">
              {isWholesale
                ? offer.confirmationPolicy === 'INSTANT'
                  ? 'Instant reservation holds eligible stock immediately on confirmation.'
                  : 'Vendor approval required — please wait for confirmation before travelling.'
                : 'Whole bundles only · One offer per reservation without a cart.'}
            </p>
          </div>

          {stockChangedBanner && (
            <div
              role="alert"
              className="rounded-lg border border-[#d5c39c] bg-[#fdf2e6] p-3 text-xs font-medium text-[#6e3a0c]"
            >
              {stockChangedBanner}
            </div>
          )}

          {orgIneligibleReason && (
            <div
              role="alert"
              className="rounded-lg border border-[#d5c39c] bg-[#fdf2e6] p-3 text-xs text-[#6e3a0c] space-y-2"
            >
              <p>{orgIneligibleReason}</p>
              <button
                type="button"
                onClick={() => setActingOrganizationId(null)}
                className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-3 font-semibold text-white"
              >
                Switch to Personal context
              </button>
            </div>
          )}

          {/* Quantity selector */}
          {!isWholesale ? (
            <div className="space-y-2">
              <label htmlFor="bundle-qty" className="block text-sm font-semibold text-[#1e2420]">
                Quantity (bundles)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease bundles"
                  disabled={bundles <= 1}
                  onClick={() => {
                    setBundles((b) => Math.max(1, b - 1));
                    setStockChangedBanner(null);
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#cfc5b1] bg-[#faf8f3] text-[#1e2420] disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <input
                  id="bundle-qty"
                  type="number"
                  min={1}
                  max={offer.available}
                  step={1}
                  value={bundles}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(v)) {
                      setBundles(Math.max(1, Math.min(offer.available, v)));
                      setStockChangedBanner(null);
                    }
                  }}
                  className="min-h-[44px] w-20 rounded-lg border border-[#cfc5b1] text-center text-base font-bold"
                />
                <button
                  type="button"
                  aria-label="Increase bundles"
                  disabled={bundles >= offer.available}
                  onClick={() => {
                    setBundles((b) => Math.min(offer.available, b + 1));
                    setStockChangedBanner(null);
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#cfc5b1] bg-[#faf8f3] text-[#1e2420] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {offer.remainderOnly && offer.minimumKg !== null ? (
                <div className="rounded-lg border border-[#d5c39c] bg-[#fdf2e6] p-3 text-xs text-[#6e3a0c]">
                  Only {formatQuantity(offer.available, 'kg')} left. Take all{' '}
                  {formatQuantity(offer.available, 'kg')}. Usual minimum{' '}
                  {formatQuantity(offer.minimumKg, 'kg')}.
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="wholesale-kg" className="block text-sm font-semibold text-[#1e2420]">
                  Quantity (kg, up to 3 decimals)
                </label>
                <input
                  id="wholesale-kg"
                  type="text"
                  inputMode="decimal"
                  readOnly={offer.remainderOnly}
                  value={effectiveKgStr}
                  onChange={(e) => {
                    setKgInput(e.target.value);
                    setStockChangedBanner(null);
                  }}
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-base font-semibold read-only:bg-[#faf8f3]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="arrival-time" className="block text-sm font-semibold text-[#1e2420]">
                  Planned arrival time (Colombo)
                </label>
                <input
                  id="arrival-time"
                  type="time"
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
                />
              </div>

              {activeMembership && orgMembers.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor="collector-select" className="block text-sm font-semibold text-[#1e2420]">
                    Assigned collector
                  </label>
                  <select
                    id="collector-select"
                    value={collectorId}
                    onChange={(e) => setCollectorId(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
                  >
                    {orgMembers.map((m) => (
                      <option key={m.profileId} value={m.profileId}>
                        {m.fullName} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label className="flex items-start gap-2.5 rounded-lg bg-[#faf8f3] p-3 text-xs text-[#1e2420]">
                <input
                  type="checkbox"
                  checked={capacityConfirmed}
                  onChange={(e) => setCapacityConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#1b5e3a]"
                />
                <span>
                  I confirm vehicle/carrying capacity and clean containers for self-collection.
                </span>
              </label>
            </div>
          )}

          {/* Total summary */}
          <div className="space-y-1.5 rounded-xl bg-[#faf8f3] p-4 text-sm">
            {!isDonation && (
              <div className="flex justify-between text-xs text-[#4b554e]">
                <span>
                  {isWholesale
                    ? `${effectiveKgStr || '0'} kg × ${formatLkr(offer.unitPriceMinor)}/kg`
                    : `${bundles} × ${formatLkr(offer.unitPriceMinor)}`}
                </span>
                <span>Zero platform fee</span>
              </div>
            )}
            <div className="flex items-baseline justify-between">
              <span className="font-semibold text-[#1e2420]">Due at pickup</span>
              <span className="text-lg font-bold text-[#1b5e3a]">
                {isDonation ? 'Free (LKR 0)' : formatLkr(estimatedTotalMinor)}
              </span>
            </div>
            <p className="text-xs text-[#4b554e]">
              {me
                ? activeMembership
                  ? `Collecting for ${activeMembership.organizationName}`
                  : `Collector: ${me.profile.fullName} (yourself)`
                : 'Sign in to confirm acting identity and collector'}
            </p>
          </div>

          {inputError && (
            <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] p-3 text-xs text-[#9f2920]">
              {inputError}
            </div>
          )}

          {reviewNotice && (
            <div role="status" className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] p-3 text-xs text-[#144a2d]">
              {reviewNotice}
            </div>
          )}

          {!me ? (
            <Link
              href={signInHref}
              className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              Sign in to {isWholesale && offer.confirmationPolicy === 'MANUAL' ? 'request' : 'reserve'}
            </Link>
          ) : (
            <button
              type="button"
              disabled={live.isOffline || checkingStock || Boolean(orgIneligibleReason)}
              onClick={() => void handleVerifyAndCommit()}
              className="min-h-[48px] w-full rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d] disabled:opacity-50"
            >
              {live.isOffline
                ? 'Offline — reconnect to commit'
                : checkingStock
                  ? 'Checking live availability…'
                  : primaryActionLabel}
            </button>
          )}

          <p className="text-center text-xs text-[#4b554e]">
            Exact directions after confirmation
          </p>
        </aside>
      </div>
    </div>
  );
}
