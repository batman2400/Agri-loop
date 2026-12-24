'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Lock,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { LiveStatusBanner } from '@/components/LiveStatusBanner';
import { OfferCard } from '@/components/OfferCard';
import { en } from '@/i18n/en';
import { ApiError, apiRequest } from '@/lib/api';
import { DEMO_AREAS, getAreaLabel } from '@/lib/areas';
import type {
  CategoryOption,
  OwnedListingDetail,
  OwnedListingSummary,
  OwnedListingsResponse,
  PublicOfferCard,
} from '@/lib/catalog-types';
import {
  colomboDateTimeToIso,
  defaultColomboWindowInputs,
  formatLkr,
  formatPickupWindow,
  formatQuantity,
  isoToColomboParts,
} from '@/lib/format';
import { useLiveRefresh } from '@/lib/use-live-refresh';

type DashboardTab = 'offers' | 'wizard' | 'requests' | 'pickups' | 'history';
type WizardStep = 1 | 2 | 3 | 4;

interface DraftFormValues {
  id: string | null;
  stream: 'RETAIL' | 'WHOLESALE';
  mode: 'SALE' | 'DONATION';
  categoryCode: string;
  title: string;
  description: string;
  allergenNote: string;
  lotRef: string;
  quantity: string;
  priceLkr: string;
  minimumKg: string;
  confirmationPolicy: '' | 'INSTANT' | 'MANUAL';
  loadingNotes: string;
  areaKey: string;
  privateDirections: string;
  pickupDate: string;
  pickupStartTime: string;
  pickupEndTime: string;
  confirmationFrozen: boolean;
  status: OwnedListingSummary['status'];
}

function makeFreshDraft(defaultAreaKey: string): DraftFormValues {
  const win = defaultColomboWindowInputs();
  return {
    id: null,
    stream: 'RETAIL',
    mode: 'SALE',
    categoryCode: 'retail-bakery',
    title: '',
    description: '',
    allergenNote: '',
    lotRef: '',
    quantity: '6',
    priceLkr: '250',
    minimumKg: '10',
    confirmationPolicy: '',
    loadingNotes: '',
    areaKey: defaultAreaKey || 'dehiwala',
    privateDirections: '',
    pickupDate: win.date,
    pickupStartTime: win.startTime,
    pickupEndTime: win.endTime,
    confirmationFrozen: false,
    status: 'DRAFT',
  };
}

function detailToForm(d: OwnedListingDetail): DraftFormValues {
  const startParts = isoToColomboParts(d.pickupStartAt);
  const endParts = isoToColomboParts(d.pickupEndAt);
  const fallback = defaultColomboWindowInputs();
  return {
    id: d.id,
    stream: d.stream,
    mode: d.mode,
    categoryCode: d.category?.code ?? (d.stream === 'WHOLESALE' ? 'wholesale-produce' : 'retail-bakery'),
    title: d.title,
    description: d.description,
    allergenNote: d.formDetails?.allergenNote ?? '',
    lotRef: d.lotRef,
    quantity: d.quantity > 0 ? String(d.quantity) : '',
    priceLkr: d.mode === 'DONATION' ? '0' : d.priceLkr > 0 ? String(d.priceLkr) : '',
    minimumKg: d.minimumKg !== null ? String(d.minimumKg) : '',
    confirmationPolicy: d.confirmationPolicy ?? '',
    loadingNotes: d.loadingNotes ?? '',
    areaKey: d.areaKey,
    privateDirections: d.privateDirections,
    pickupDate: startParts.date || fallback.date,
    pickupStartTime: startParts.time || fallback.startTime,
    pickupEndTime: endParts.time || fallback.endTime,
    confirmationFrozen: d.confirmationFrozen,
    status: d.status,
  };
}

function SellContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftParamId = searchParams.get('draft');

  const {
    me,
    token,
    loading: authLoading,
    actingOrganizationId,
    setActingOrganizationId,
    refreshMe,
  } = useAuth();

  const [tab, setTab] = useState<DashboardTab>('offers');
  const [step, setStep] = useState<WizardStep>(1);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [owned, setOwned] = useState<OwnedListingsResponse | null>(null);
  const [activeDetail, setActiveDetail] = useState<OwnedListingDetail | null>(null);
  const [form, setForm] = useState<DraftFormValues>(() => makeFreshDraft('dehiwala'));

  // Personal vendor quick setup on /sell
  const [setupName, setSetupName] = useState('');
  const [setupArea, setSetupArea] = useState('dehiwala');

  // Withdraw confirmation state
  const [withdrawTarget, setWithdrawTarget] = useState<OwnedListingDetail | null>(null);
  const [withdrawReason, setWithdrawReason] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Array<{ field: string; message: string }>>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  const activeMembership = useMemo(
    () =>
      actingOrganizationId
        ? me?.memberships.find((m) => m.organizationId === actingOrganizationId) ?? null
        : null,
    [actingOrganizationId, me],
  );

  // Role check: Collectors or Recipient organizations cannot manage or publish offers
  const ineligibleContextReason = useMemo(() => {
    if (!activeMembership) return null;
    if (activeMembership.organizationType !== 'VENDOR') {
      return `${activeMembership.organizationName} is a recipient organization and cannot publish offers.`;
    }
    if (activeMembership.role === 'COLLECTOR') {
      return `Your role in ${activeMembership.organizationName} is Collector. Collectors cannot edit drafts or publish offers.`;
    }
    return null;
  }, [activeMembership]);

  const canDecideWholesaleRequests =
    !activeMembership || activeMembership.role === 'OWNER' || activeMembership.role === 'MANAGER';

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<{ items: CategoryOption[] }>('/categories');
        setCategories(res.items);
      } catch {
        setCategories([]);
      }
    })();
  }, []);

  const loadOwned = useCallback(async () => {
    if (!token || ineligibleContextReason) {
      setOwned(null);
      return;
    }
    const res = await apiRequest<OwnedListingsResponse>('/listings', {
      token,
      actingOrganizationId,
    });
    setOwned(res);
  }, [actingOrganizationId, ineligibleContextReason, token]);

  // Clear vendor state immediately when account or acting organization changes
  useEffect(() => {
    setOwned(null);
    setActiveDetail(null);
    setWithdrawTarget(null);
    setError(null);
    setFieldErrors([]);
    setMsg(null);
    if (token && !ineligibleContextReason) {
      void loadOwned().catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load vendor offers.');
      });
    }
  }, [token, actingOrganizationId, ineligibleContextReason, loadOwned]);

  // Open ?draft=<id> directly when linked (e.g., returning after personal verification approval)
  useEffect(() => {
    if (!draftParamId || !token || ineligibleContextReason) return;
    void (async () => {
      try {
        const detail = await apiRequest<OwnedListingDetail>(`/listings/${draftParamId}`, {
          token,
          actingOrganizationId,
        });
        setActiveDetail(detail);
        setForm(detailToForm(detail));
        setTab('wizard');
        setStep(4);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'That draft belongs to a different vendor context or does not exist.',
        );
      }
    })();
  }, [actingOrganizationId, draftParamId, ineligibleContextReason, token]);

  const live = useLiveRefresh({
    watchInbox: Boolean(token),
    watchCatalog: Boolean(owned?.vendor),
    areaKey: owned?.vendor?.areaKey ?? null,
    token,
    actingOrganizationId,
    onRefresh: async () => {
      if (!token || ineligibleContextReason) return;
      await loadOwned();
    },
  });

  if (authLoading) {
    return <p className="text-sm text-[#4b554e]">Loading vendor dashboard…</p>;
  }

  if (!me || !token) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#e2dac9] bg-white p-8 space-y-5">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#1e2420]">Sell or Donate surplus food</h1>
          <p className="text-sm text-[#4b554e]">
            Individuals with a verified email can publish up to 3 active retail sales or free donations
            without registering a business. Verified personal vendors and approved vendor organizations
            can publish retail and wholesale lots (up to 10 active offers in the demo).
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/auth/sign-in?next=/sell"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
          >
            Sign in to sell or donate
          </Link>
          <Link
            href="/marketplace"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[#e2dac9] bg-white px-5 text-sm font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
          >
            Browse current offers
          </Link>
        </div>
      </div>
    );
  }

  // Context lacks vendor authority (e.g. Kitchen Collector) — explain & offer eligible contexts without auto-switching
  if (ineligibleContextReason) {
    const eligibleVendorOrgs = me.memberships.filter(
      (m) => m.organizationType === 'VENDOR' && m.role !== 'COLLECTOR',
    );
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#d5c39c] bg-[#fdf2e6] p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-[#a85a16]" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#1e2420]">
              This role cannot publish or manage offers
            </h1>
            <p className="text-sm text-[#4b554e]">{ineligibleContextReason}</p>
          </div>
        </div>

        <p className="text-xs text-[#6e3a0c]">
          Choose an eligible vendor identity below. Switching context never reassigns existing drafts.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setActingOrganizationId(null)}
            className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
          >
            Switch to Personal ({me.personalVendorProfile?.publicDisplayName ?? me.profile.fullName})
          </button>
          {eligibleVendorOrgs.map((org) => (
            <button
              key={org.organizationId}
              type="button"
              onClick={() => setActingOrganizationId(org.organizationId)}
              className="min-h-[44px] rounded-lg border border-[#1b5e3a] bg-white px-4 text-sm font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb]"
            >
              Switch to {org.organizationName} ({en.roles[org.role]})
            </button>
          ))}
          <Link
            href="/pickups"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[#d5c39c] bg-white px-4 text-sm font-medium text-[#1e2420]"
          >
            Open My pickups
          </Link>
        </div>
      </div>
    );
  }

  async function handlePersonalSetup(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await apiRequest('/vendors', {
        method: 'POST',
        token,
        body: {
          ownerType: 'PERSONAL',
          publicDisplayName: setupName,
          areaKey: setupArea,
        },
      });
      await refreshMe();
      await loadOwned();
      setMsg('Personal vendor profile created. You can create and publish retail offers right away.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to set up personal vendor profile.');
    } finally {
      setBusy(false);
    }
  }

  // First-time personal seller setup screen
  if (!actingOrganizationId && !me.personalVendorProfile) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-[#e2dac9] bg-white p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f2eb] px-3 py-1 text-xs font-semibold text-[#144a2d]">
              Personal context · No organization required
            </span>
            <h1 className="text-2xl font-bold text-[#1e2420]">Sell or donate as yourself</h1>
            <p className="text-sm text-[#4b554e]">
              Your email ({me.profile.email}) stays private. Visitors see only your public vendor name,
              pickup area and reliability. Basic personal vendors have 3 active retail listing slots;
              wholesale publishing requires manual operator verification.
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-[#e0b4b0] bg-[#fceceb] p-3 text-sm text-[#9f2920]">
              {error}
            </div>
          )}

          <form onSubmit={handlePersonalSetup} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="vendor-display-name" className="block text-sm font-semibold text-[#1e2420]">
                  Public vendor name
                </label>
                <input
                  id="vendor-display-name"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="e.g. Kasun Home Bakery (Demo)"
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="vendor-area" className="block text-sm font-semibold text-[#1e2420]">
                  Default pickup area
                </label>
                <select
                  id="vendor-area"
                  value={setupArea}
                  onChange={(e) => setSetupArea(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
                >
                  {DEMO_AREAS.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live public preview */}
            <div className="rounded-xl border border-[#e2dac9] bg-[#faf8f3] p-4 text-sm space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4b554e]">
                Public vendor preview
              </p>
              <p className="font-bold text-[#1e2420]">{setupName.trim() || 'Your public vendor name'}</p>
              <p className="text-xs text-[#4b554e]">
                {getAreaLabel(setupArea)} · Reliability: New Member · 3 active retail slots
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d] disabled:opacity-60"
              >
                {busy ? 'Creating profile…' : 'Start selling or donating'}
              </button>
              <Link
                href="/account"
                className="inline-flex min-h-[44px] items-center rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-medium text-[#1e2420]"
              >
                Or apply as an organization in Account
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const vendor = owned?.vendor ?? null;
  const currentStreamCategories = categories.filter((c) => c.stream === form.stream);
  const selectedCategory = categories.find((c) => c.code === form.categoryCode) ?? null;
  const requiresAllergen = Boolean(selectedCategory?.formSchema?.requiresAllergenNote);

  function startNewOffer(presetStream?: 'RETAIL' | 'WHOLESALE') {
    const fresh = makeFreshDraft(vendor?.areaKey ?? 'dehiwala');
    if (presetStream === 'WHOLESALE') {
      fresh.stream = 'WHOLESALE';
      fresh.categoryCode = 'wholesale-produce';
      fresh.quantity = '30';
      fresh.priceLkr = '100';
      fresh.minimumKg = '10';
    }
    setActiveDetail(null);
    setForm(fresh);
    setFieldErrors([]);
    setError(null);
    setMsg(null);
    setStep(1);
    setTab('wizard');
  }

  async function openExistingOffer(listingId: string) {
    setBusy(true);
    setError(null);
    setFieldErrors([]);
    setMsg(null);
    try {
      const detail = await apiRequest<OwnedListingDetail>(`/listings/${listingId}`, {
        token,
        actingOrganizationId,
      });
      setActiveDetail(detail);
      setForm(detailToForm(detail));
      setStep(detail.status === 'DRAFT' ? 1 : 4);
      setTab('wizard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load offer.');
    } finally {
      setBusy(false);
    }
  }

  function buildPayload() {
    const startIso = colomboDateTimeToIso(form.pickupDate, form.pickupStartTime);
    const endIso = colomboDateTimeToIso(form.pickupDate, form.pickupEndTime);

    const common: Record<string, unknown> = {
      mode: form.mode,
      categoryCode: form.categoryCode || undefined,
      title: form.title,
      description: form.description,
      areaKey: form.areaKey,
      privateDirections: form.privateDirections,
      formDetails: {
        allergenNote: form.allergenNote,
      },
    };
    if (form.lotRef.trim()) {
      common.lotRef = form.lotRef.trim();
    }
    if (form.quantity.trim()) {
      common.quantity = form.quantity.trim();
    }
    if (form.mode === 'SALE' && form.priceLkr.trim()) {
      common.priceLkr = form.priceLkr.trim();
    }
    if (form.stream === 'WHOLESALE') {
      if (form.minimumKg.trim()) {
        common.minimumKg = form.minimumKg.trim();
      }
      if (form.confirmationPolicy) {
        common.confirmationPolicy = form.confirmationPolicy;
      }
      common.loadingNotes = form.loadingNotes;
    }
    if (startIso) common.pickupStartAt = startIso;
    if (endIso) {
      common.pickupEndAt = endIso;
      common.eligibilityCutoffAt = endIso;
    }
    return common;
  }

  function extractApiFieldErrors(err: unknown) {
    if (err instanceof ApiError && Array.isArray(err.details)) {
      const list = (err.details as Array<{ field?: string; message?: string; constraints?: string[] }>).map(
        (d) => ({
          field: d.field ?? 'form',
          message: d.message ?? d.constraints?.[0] ?? err.message,
        }),
      );
      setFieldErrors(list);
    } else {
      setFieldErrors([]);
    }
  }

  async function saveDraftInternal(): Promise<OwnedListingDetail | null> {
    if (!vendor) return null;
    setBusy(true);
    setError(null);
    setFieldErrors([]);
    setMsg(null);
    try {
      const payload = buildPayload();
      let saved: OwnedListingDetail;
      if (!form.id) {
        saved = await apiRequest<OwnedListingDetail>('/listings', {
          method: 'POST',
          token,
          actingOrganizationId,
          body: {
            vendorId: vendor.id,
            stream: form.stream,
            ...payload,
          },
        });
      } else {
        saved = await apiRequest<OwnedListingDetail>(`/listings/${form.id}/draft`, {
          method: 'POST',
          token,
          actingOrganizationId,
          body: payload,
        });
      }
      setActiveDetail(saved);
      setForm(detailToForm(saved));
      await loadOwned();
      setMsg(`Draft saved under ${saved.vendor.name}.`);
      setAnnouncement('Draft saved.');
      return saved;
    } catch (err) {
      extractApiFieldErrors(err);
      setError(err instanceof Error ? err.message : 'Unable to save draft.');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    const saved = form.status === 'DRAFT' ? await saveDraftInternal() : activeDetail;
    if (!saved) return;

    setBusy(true);
    setError(null);
    setFieldErrors([]);
    setMsg(null);
    try {
      const published = await apiRequest<OwnedListingDetail>(`/listings/${saved.id}/publish`, {
        method: 'POST',
        token,
        actingOrganizationId,
      });
      setActiveDetail(published);
      setForm(detailToForm(published));
      await loadOwned();
      setMsg(`Published “${published.title}”. Wholesale confirmation policy and terms are now locked.`);
      setAnnouncement(`Offer ${published.title} is now live.`);
    } catch (err) {
      extractApiFieldErrors(err);
      setError(err instanceof Error ? err.message : 'Publication failed. Your draft is still saved.');
    } finally {
      setBusy(false);
    }
  }

  async function openWithdrawPrompt(listingId: string) {
    setBusy(true);
    setError(null);
    try {
      const detail = await apiRequest<OwnedListingDetail>(`/listings/${listingId}`, {
        token,
        actingOrganizationId,
      });
      setWithdrawTarget(detail);
      setWithdrawReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect offer before withdrawal.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmWithdraw() {
    if (!withdrawTarget) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/listings/${withdrawTarget.id}/withdraw`, {
        method: 'POST',
        token,
        actingOrganizationId,
        body: { reason: withdrawReason.trim() || 'Withdrawn by vendor.' },
      });
      setMsg(`Withdrew “${withdrawTarget.title}”. Remaining stock moved to set-aside.`);
      setWithdrawTarget(null);
      await loadOwned();
      if (activeDetail?.id === withdrawTarget.id) {
        const refreshed = await apiRequest<OwnedListingDetail>(`/listings/${withdrawTarget.id}`, {
          token,
          actingOrganizationId,
        });
        setActiveDetail(refreshed);
        setForm(detailToForm(refreshed));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to withdraw offer.');
    } finally {
      setBusy(false);
    }
  }

  // Construct public card preview from current wizard form
  const previewCard: PublicOfferCard = (() => {
    const qtyNum = Number.parseFloat(form.quantity) || 0;
    const minNum = form.stream === 'WHOLESALE' ? Number.parseFloat(form.minimumKg) || 0 : null;
    const priceMinor =
      form.mode === 'DONATION' ? 0 : Math.round((Number.parseFloat(form.priceLkr) || 0) * 100);
    const startIso = colomboDateTimeToIso(form.pickupDate, form.pickupStartTime);
    const endIso = colomboDateTimeToIso(form.pickupDate, form.pickupEndTime);

    return {
      id: form.id ?? 'preview',
      title: form.title.trim() || 'Untitled offer preview',
      stream: form.stream,
      mode: form.mode,
      category: selectedCategory
        ? { code: selectedCategory.code, label: selectedCategory.label }
        : null,
      unit: form.stream === 'WHOLESALE' ? 'kg' : 'bundle',
      available: qtyNum,
      offered: qtyNum,
      unitPriceMinor: priceMinor,
      priceBasis:
        form.mode === 'DONATION'
          ? 'FREE'
          : form.stream === 'WHOLESALE'
            ? 'PER_KG'
            : 'PER_BUNDLE',
      minimumKg: minNum,
      effectiveMinimumKg: minNum,
      remainderOnly: false,
      confirmationPolicy:
        form.stream === 'WHOLESALE' && form.confirmationPolicy
          ? form.confirmationPolicy
          : null,
      startingTotalMinor: form.mode === 'DONATION' ? 0 : priceMinor,
      areaKey: form.areaKey,
      areaName: getAreaLabel(form.areaKey),
      pickupStartAt: startIso,
      pickupEndAt: endIso,
      vendor: {
        id: vendor?.id ?? 'preview-vendor',
        name: vendor?.name ?? me.profile.fullName,
        ownerType: vendor?.ownerType ?? 'PERSONAL',
        verified: Boolean(vendor?.canPublishWholesale),
        areaKey: vendor?.areaKey ?? form.areaKey,
        reliability: { label: 'New Member', percentage: null },
      },
    };
  })();

  const personalWholesaleNeedsVerification =
    vendor?.ownerType === 'PERSONAL' && !vendor.canPublishWholesale && form.stream === 'WHOLESALE';
  const orgPendingApproval =
    vendor?.ownerType === 'ORGANIZATION' && vendor.organizationStatus !== 'APPROVED';
  const slotsFull = vendor ? vendor.slotsUsed >= vendor.activeListingLimit : false;

  return (
    <div className="space-y-6">
      <LiveStatusBanner
        connectionState={live.connectionState}
        lastUpdatedAt={live.lastUpdatedAt}
        refreshing={live.refreshing}
        onManualRefresh={live.manualRefresh}
        announcement={announcement}
      />

      {/* Persistent Owning Vendor & Listing Slot Header (docs/05 "Vendor offers") */}
      {vendor && (
        <section
          aria-label="Owning vendor and listing slots"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e2dac9] bg-white p-5"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f2eb] px-2.5 py-0.5 text-[#144a2d]">
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                Owning vendor: {vendor.name}
              </span>
              <span className="rounded-full bg-[#f2ede3] px-2.5 py-0.5 text-[#1e2420]">
                {vendor.ownerType === 'ORGANIZATION'
                  ? `Organization (${activeMembership?.role ?? 'Staff'})`
                  : `Personal (${en.statuses[vendor.verificationStatus]})`}
              </span>
            </div>
            <p className="text-xs text-[#4b554e]">
              <strong>
                {vendor.slotsUsed} of {vendor.activeListingLimit}
              </strong>{' '}
              active listing slots used · Fully held offers still occupy a slot until their pickup window closes.
              Switching context in Account never reassigns a draft.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => startNewOffer('RETAIL')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create offer
            </button>
            <Link
              href={`/vendors/${vendor.id}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#e2dac9] bg-[#faf8f3] px-3.5 text-xs font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
            >
              Public profile
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* Verification / Organization approval guidance */}
      {vendor?.ownerType === 'PERSONAL' && !vendor.canPublishWholesale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d5c39c] bg-[#fdf2e6] px-4 py-3 text-xs text-[#6e3a0c]">
          <span>
            Basic personal vendor tier: up to 3 active retail offers. You can save wholesale drafts now;
            publishing wholesale sales or donations requires manual operator verification.
          </span>
          <Link href="/account" className="font-bold underline">
            {vendor.verificationStatus === 'PENDING'
              ? 'View pending verification →'
              : 'Request wholesale verification →'}
          </Link>
        </div>
      )}

      {orgPendingApproval && (
        <div
          role="status"
          className="rounded-xl border border-[#d5c39c] bg-[#fdf2e6] px-4 py-3 text-xs text-[#6e3a0c]"
        >
          {vendor?.name} is currently <strong>{vendor?.organizationStatus?.toLowerCase()}</strong>.
          You can prepare and save drafts now; publishing unlocks once an operator approves the organization.
        </div>
      )}

      {/* Dashboard Navigation Tabs (Offers, Create/Edit, Requests, Pickups, History) */}
      <div className="flex flex-wrap gap-2 border-b border-[#e2dac9] pb-2" role="tablist">
        {(
          [
            { key: 'offers', label: `Offers (${owned?.items.length ?? 0})` },
            { key: 'wizard', label: form.id ? 'Edit / Preview offer' : 'Create offer' },
            ...(canDecideWholesaleRequests ? [{ key: 'requests', label: 'Requests' } as const] : []),
            { key: 'pickups', label: 'Pickups' },
            { key: 'history', label: 'History' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold ${
              tab === t.key
                ? 'bg-[#1b5e3a] text-white'
                : 'bg-white text-[#1e2420] border border-[#e2dac9] hover:bg-[#f2ede3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#e0b4b0] bg-[#fceceb] p-4 text-sm text-[#9f2920] space-y-2">
          <p className="font-semibold">{error}</p>
          {fieldErrors.length > 0 && (
            <ul className="list-disc pl-5 text-xs space-y-1">
              {fieldErrors.map((fe, idx) => (
                <li key={`${fe.field}-${idx}`}>
                  <strong>{fe.field}:</strong> {fe.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {msg && (
        <div role="status" className="rounded-xl border border-[#b5d6c3] bg-[#e6f2eb] p-4 text-sm text-[#144a2d]">
          {msg}
        </div>
      )}

      {/* Withdrawal confirmation dialog */}
      {withdrawTarget && (
        <section
          role="region"
          aria-label="Confirm offer withdrawal"
          className="rounded-2xl border border-[#e0b4b0] bg-[#fceceb] p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9f2920]" aria-hidden="true" />
            <div className="space-y-1 text-sm text-[#9f2920]">
              <h2 className="font-bold">Withdraw “{withdrawTarget.title}”?</h2>
              <p>
                This permanently closes lot <strong>{withdrawTarget.lotRef}</strong> and moves remaining stock to set-aside.
                Affected commitments:{' '}
                <strong>{withdrawTarget.affected.confirmedReservations} confirmed pickup(s)</strong> and{' '}
                <strong>{withdrawTarget.affected.pendingRequests} pending wholesale request(s)</strong>.
              </p>
            </div>
          </div>

          <input
            type="text"
            value={withdrawReason}
            onChange={(e) => setWithdrawReason(e.target.value)}
            placeholder="Reason shown to affected collectors (e.g. Cooler malfunction)"
            className="min-h-[44px] w-full rounded-lg border border-[#e0b4b0] bg-white px-3 text-sm text-[#1e2420]"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy || live.isOffline}
              onClick={() => void confirmWithdraw()}
              className="min-h-[44px] rounded-lg bg-[#9f2920] px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              Confirm withdrawal
            </button>
            <button
              type="button"
              onClick={() => setWithdrawTarget(null)}
              className="min-h-[44px] rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420]"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* TAB 1: OFFERS LIST */}
      {tab === 'offers' && (
        <section aria-label="Manage offers" className="space-y-4">
          {!owned || owned.items.length === 0 ? (
            <div className="rounded-2xl border border-[#e2dac9] bg-white p-8 text-center space-y-3">
              <p className="text-lg font-semibold text-[#1e2420]">No offers or drafts yet</p>
              <p className="text-sm text-[#4b554e]">
                Start a retail bundle or wholesale produce lot for {vendor?.name}. You can save a draft from any step.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => startNewOffer('RETAIL')}
                  className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
                >
                  Create retail offer
                </button>
                <button
                  type="button"
                  onClick={() => startNewOffer('WHOLESALE')}
                  className="min-h-[44px] rounded-lg border border-[#1b5e3a] bg-white px-5 text-sm font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb]"
                >
                  Create wholesale draft
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {owned.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e2dac9] bg-white p-5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span
                        className={`rounded-full px-2.5 py-0.5 ${
                          item.status === 'ACTIVE'
                            ? 'bg-[#e6f2eb] text-[#144a2d]'
                            : item.status === 'DRAFT'
                              ? 'bg-[#fdf2e6] text-[#6e3a0c]'
                              : 'bg-[#f2ede3] text-[#4b554e]'
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="text-[#4b554e]">
                        {item.stream} · {item.mode === 'DONATION' ? 'Free donation' : formatLkr(item.unitPriceMinor)}
                      </span>
                      {item.confirmationPolicy && (
                        <span className="text-[#4b554e]">
                          · {item.confirmationPolicy === 'INSTANT' ? 'Instant reservation' : 'Vendor approval'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#1e2420]">
                      {item.title || 'Untitled draft'}
                    </h3>
                    <p className="text-xs text-[#4b554e]">
                      Lot {item.lotRef} · {formatQuantity(item.available, item.unit)} available of{' '}
                      {formatQuantity(item.offered, item.unit)} ({formatQuantity(item.held, item.unit)} held) ·{' '}
                      {item.areaName} · {formatPickupWindow(item.pickupStartAt, item.pickupEndAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openExistingOffer(item.id)}
                      className="min-h-[44px] rounded-lg border border-[#e2dac9] bg-[#faf8f3] px-3.5 text-xs font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
                    >
                      {item.status === 'DRAFT' ? 'Edit & publish' : 'Inspect'}
                    </button>
                    {item.status === 'ACTIVE' && (
                      <Link
                        href={`/offers/${item.id}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-[#1b5e3a] bg-white px-3.5 text-xs font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb]"
                      >
                        View live offer
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    {['DRAFT', 'ACTIVE', 'EXHAUSTED'].includes(item.status) && (
                      <button
                        type="button"
                        onClick={() => void openWithdrawPrompt(item.id)}
                        className="min-h-[44px] rounded-lg border border-[#e0b4b0] bg-white px-3.5 text-xs font-semibold text-[#9f2920] hover:bg-[#fceceb]"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: 4-STEP CREATE / EDIT / PREVIEW WIZARD */}
      {tab === 'wizard' && vendor && (
        <section aria-label="Offer publishing wizard" className="space-y-6">
          {/* Owning vendor badge on every draft step */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2dac9] bg-[#faf8f3] px-4 py-3 text-xs">
            <span>
              Draft owner: <strong className="text-[#1e2420]">{vendor.name}</strong> · Slots used:{' '}
              <strong>
                {vendor.slotsUsed} / {vendor.activeListingLimit}
              </strong>{' '}
              · Status: <strong>{form.status}</strong>
            </span>
            {form.id && (
              <span className="font-mono text-[#4b554e]">Lot: {form.lotRef}</span>
            )}
          </div>

          {/* Step selector */}
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Offer steps">
            {(
              [
                { n: 1, title: '1. Food' },
                { n: 2, title: '2. Terms' },
                { n: 3, title: '3. Collection' },
                { n: 4, title: '4. Preview & Publish' },
              ] as const
            ).map((s) => (
              <li key={s.n}>
                <button
                  type="button"
                  onClick={() => setStep(s.n)}
                  aria-current={step === s.n ? 'step' : undefined}
                  className={`min-h-[44px] w-full rounded-lg border px-3 text-left text-xs font-semibold ${
                    step === s.n
                      ? 'border-[#1b5e3a] bg-[#e6f2eb] text-[#144a2d]'
                      : 'border-[#e2dac9] bg-white text-[#1e2420] hover:bg-[#f2ede3]'
                  }`}
                >
                  {s.title}
                </button>
              </li>
            ))}
          </ol>

          {form.status !== 'DRAFT' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b5d6c3] bg-[#e6f2eb] p-4 text-sm text-[#144a2d]">
              <span className="inline-flex items-center gap-2 font-medium">
                <Lock className="h-4 w-4" aria-hidden="true" />
                This offer is {form.status.toLowerCase()}. Published terms and confirmation policy are frozen.
              </span>
              {form.status === 'ACTIVE' && form.id && (
                <Link
                  href={`/offers/${form.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1b5e3a] px-4 text-xs font-semibold text-white"
                >
                  Open live offer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}

          {/* STEP 1: FOOD */}
          {step === 1 && (
            <div className="rounded-2xl border border-[#e2dac9] bg-white p-6 space-y-5">
              <h2 className="text-lg font-bold text-[#1e2420]">1. Food details</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <fieldset disabled={Boolean(form.id) || form.status !== 'DRAFT'} className="space-y-2">
                  <legend className="text-sm font-semibold text-[#1e2420]">
                    Stream {form.id ? '(locked after draft creation)' : ''}
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(['RETAIL', 'WHOLESALE'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={Boolean(form.id)}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            stream: st,
                            categoryCode:
                              st === 'WHOLESALE' ? 'wholesale-produce' : 'retail-bakery',
                            quantity: st === 'WHOLESALE' ? '30' : '6',
                            minimumKg: st === 'WHOLESALE' ? '10' : '',
                          }))
                        }
                        className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold disabled:opacity-70 ${
                          form.stream === st
                            ? 'border-[#1b5e3a] bg-[#e6f2eb] text-[#144a2d]'
                            : 'border-[#e2dac9] bg-[#faf8f3] text-[#1e2420]'
                        }`}
                      >
                        {st === 'RETAIL' ? 'Retail bundles' : 'Wholesale lot'}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset disabled={form.status !== 'DRAFT'} className="space-y-2">
                  <legend className="text-sm font-semibold text-[#1e2420]">Transaction mode</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(['SALE', 'DONATION'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            mode: m,
                            // Donation hides price and resets it to zero (docs/05 "Vendor offers")
                            priceLkr: m === 'DONATION' ? '0' : prev.priceLkr === '0' ? '250' : prev.priceLkr,
                          }))
                        }
                        className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold ${
                          form.mode === m
                            ? 'border-[#1b5e3a] bg-[#e6f2eb] text-[#144a2d]'
                            : 'border-[#e2dac9] bg-[#faf8f3] text-[#1e2420]'
                        }`}
                      >
                        {m === 'SALE' ? 'Discounted sale' : 'Free donation'}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="offer-title" className="block text-sm font-semibold text-[#1e2420]">
                    Offer title
                  </label>
                  <input
                    id="offer-title"
                    disabled={form.status !== 'DRAFT'}
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder={
                      form.stream === 'WHOLESALE'
                        ? 'e.g. Grade-B Peliyagoda tomatoes, 50 kg (Demo)'
                        : 'e.g. Evening sourdough & pastry bundle (Demo)'
                    }
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="offer-category" className="block text-sm font-semibold text-[#1e2420]">
                    Category policy
                  </label>
                  <select
                    id="offer-category"
                    disabled={form.status !== 'DRAFT'}
                    value={form.categoryCode}
                    onChange={(e) => setForm((p) => ({ ...p, categoryCode: e.target.value }))}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
                  >
                    {currentStreamCategories.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label} (v{c.version})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="offer-desc" className="block text-sm font-semibold text-[#1e2420]">
                  Contents &amp; handling description
                </label>
                <textarea
                  id="offer-desc"
                  disabled={form.status !== 'DRAFT'}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe items, packaging and any containers collectors should bring."
                  className="min-h-[96px] w-full rounded-lg border border-[#cfc5b1] p-3 text-sm"
                />
              </div>

              {requiresAllergen && (
                <div className="space-y-1.5">
                  <label htmlFor="offer-allergen" className="block text-sm font-semibold text-[#1e2420]">
                    Allergens &amp; ingredients note (required for {selectedCategory?.label})
                  </label>
                  <input
                    id="offer-allergen"
                    disabled={form.status !== 'DRAFT'}
                    value={form.allergenNote}
                    onChange={(e) => setForm((p) => ({ ...p, allergenNote: e.target.value }))}
                    placeholder="e.g. Contains wheat, dairy and sesame (fictional)"
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="offer-lotref" className="block text-sm font-semibold text-[#1e2420]">
                  Supplier lot reference (optional — auto-generated if blank)
                </label>
                <input
                  id="offer-lotref"
                  disabled={form.status !== 'DRAFT'}
                  value={form.lotRef}
                  onChange={(e) => setForm((p) => ({ ...p, lotRef: e.target.value }))}
                  placeholder="e.g. DEMO-LOT-20261224-01"
                  className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm font-mono"
                />
              </div>
            </div>
          )}

          {/* STEP 2: TERMS */}
          {step === 2 && (
            <div className="rounded-2xl border border-[#e2dac9] bg-white p-6 space-y-5">
              <h2 className="text-lg font-bold text-[#1e2420]">2. Quantity, price &amp; policy</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="offer-qty" className="block text-sm font-semibold text-[#1e2420]">
                    {form.stream === 'WHOLESALE'
                      ? 'Offered weight (kg, up to 3 decimals)'
                      : 'Offered bundles (whole numbers)'}
                  </label>
                  <input
                    id="offer-qty"
                    type="text"
                    inputMode={form.stream === 'WHOLESALE' ? 'decimal' : 'numeric'}
                    disabled={form.status !== 'DRAFT'}
                    value={form.quantity}
                    onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>

                {form.mode === 'SALE' ? (
                  <div className="space-y-1.5">
                    <label htmlFor="offer-price" className="block text-sm font-semibold text-[#1e2420]">
                      Sale price in LKR per {form.stream === 'WHOLESALE' ? 'kg' : 'bundle'}
                    </label>
                    <input
                      id="offer-price"
                      type="text"
                      inputMode="decimal"
                      disabled={form.status !== 'DRAFT'}
                      value={form.priceLkr}
                      onChange={(e) => setForm((p) => ({ ...p, priceLkr: e.target.value }))}
                      placeholder={form.stream === 'WHOLESALE' ? '100' : '250'}
                      className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#b5d6c3] bg-[#e6f2eb] p-4 text-xs text-[#144a2d] space-y-1">
                    <p className="font-bold">Free donation — LKR 0</p>
                    <p>Donations always have zero food price and zero platform fee.</p>
                  </div>
                )}
              </div>

              {form.stream === 'WHOLESALE' && (
                <div className="space-y-5 border-t border-[#e2dac9] pt-5">
                  <div className="space-y-1.5">
                    <label htmlFor="offer-min-kg" className="block text-sm font-semibold text-[#1e2420]">
                      Minimum request (kg, up to 3 decimals)
                    </label>
                    <input
                      id="offer-min-kg"
                      type="text"
                      inputMode="decimal"
                      disabled={form.status !== 'DRAFT'}
                      value={form.minimumKg}
                      onChange={(e) => setForm((p) => ({ ...p, minimumKg: e.target.value }))}
                      className="min-h-[44px] w-full max-w-xs rounded-lg border border-[#cfc5b1] px-3 text-sm"
                    />
                    <p className="text-xs text-[#4b554e]">
                      If available stock later drops below this minimum, buyers can take the entire smaller remainder.
                    </p>
                  </div>

                  <fieldset disabled={form.status !== 'DRAFT' || form.confirmationFrozen} className="space-y-2">
                    <legend className="text-sm font-semibold text-[#1e2420]">
                      Wholesale confirmation policy (required — locks on publication)
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm ${
                          form.confirmationPolicy === 'INSTANT'
                            ? 'border-[#1b5e3a] bg-[#e6f2eb]'
                            : 'border-[#e2dac9] bg-[#faf8f3]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="confirmationPolicy"
                          value="INSTANT"
                          checked={form.confirmationPolicy === 'INSTANT'}
                          onChange={() => setForm((p) => ({ ...p, confirmationPolicy: 'INSTANT' }))}
                          className="mt-1 h-4 w-4 accent-[#1b5e3a]"
                        />
                        <div>
                          <p className="font-bold text-[#1e2420]">Instant reservation</p>
                          <p className="text-xs text-[#4b554e]">
                            First eligible request holds stock and confirms pickup immediately without manual review.
                          </p>
                        </div>
                      </label>

                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm ${
                          form.confirmationPolicy === 'MANUAL'
                            ? 'border-[#1b5e3a] bg-[#e6f2eb]'
                            : 'border-[#e2dac9] bg-[#faf8f3]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="confirmationPolicy"
                          value="MANUAL"
                          checked={form.confirmationPolicy === 'MANUAL'}
                          onChange={() => setForm((p) => ({ ...p, confirmationPolicy: 'MANUAL' }))}
                          className="mt-1 h-4 w-4 accent-[#1b5e3a]"
                        />
                        <div>
                          <p className="font-bold text-[#1e2420]">Vendor approval required</p>
                          <p className="text-xs text-[#4b554e]">
                            Requests wait in your inbox with no stock held until you accept in full or decline with a reason.
                          </p>
                        </div>
                      </label>
                    </div>
                  </fieldset>

                  <div className="space-y-1.5">
                    <label htmlFor="offer-loading" className="block text-sm font-semibold text-[#1e2420]">
                      Loading &amp; container details (required for wholesale)
                    </label>
                    <textarea
                      id="offer-loading"
                      disabled={form.status !== 'DRAFT'}
                      value={form.loadingNotes}
                      onChange={(e) => setForm((p) => ({ ...p, loadingNotes: e.target.value }))}
                      placeholder="e.g. Loading bay access off rear lane; bring covered food-grade crates."
                      className="min-h-[80px] w-full rounded-lg border border-[#cfc5b1] p-3 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: COLLECTION */}
          {step === 3 && (
            <div className="rounded-2xl border border-[#e2dac9] bg-white p-6 space-y-5">
              <h2 className="text-lg font-bold text-[#1e2420]">3. Collection area, private directions &amp; window</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="offer-area" className="block text-sm font-semibold text-[#1e2420]">
                    Public pickup area
                  </label>
                  <select
                    id="offer-area"
                    disabled={form.status !== 'DRAFT'}
                    value={form.areaKey}
                    onChange={(e) => setForm((p) => ({ ...p, areaKey: e.target.value }))}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
                  >
                    {DEMO_AREAS.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="offer-date" className="block text-sm font-semibold text-[#1e2420]">
                    Pickup date (Colombo)
                  </label>
                  <input
                    id="offer-date"
                    type="date"
                    disabled={form.status !== 'DRAFT'}
                    value={form.pickupDate}
                    onChange={(e) => setForm((p) => ({ ...p, pickupDate: e.target.value }))}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="offer-start" className="block text-sm font-semibold text-[#1e2420]">
                    Window start (Asia/Colombo, +05:30)
                  </label>
                  <input
                    id="offer-start"
                    type="time"
                    disabled={form.status !== 'DRAFT'}
                    value={form.pickupStartTime}
                    onChange={(e) => setForm((p) => ({ ...p, pickupStartTime: e.target.value }))}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="offer-end" className="block text-sm font-semibold text-[#1e2420]">
                    Window end (Asia/Colombo, +05:30)
                  </label>
                  <input
                    id="offer-end"
                    type="time"
                    disabled={form.status !== 'DRAFT'}
                    value={form.pickupEndTime}
                    onChange={(e) => setForm((p) => ({ ...p, pickupEndTime: e.target.value }))}
                    className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="offer-directions" className="block text-sm font-semibold text-[#1e2420]">
                  Private pickup directions (hidden from public catalog — shown only to the confirmed collector)
                </label>
                <textarea
                  id="offer-directions"
                  disabled={form.status !== 'DRAFT'}
                  value={form.privateDirections}
                  onChange={(e) => setForm((p) => ({ ...p, privateDirections: e.target.value }))}
                  placeholder="e.g. Side bakery counter at 42 Galle Road, Dehiwala (demo fictional address)."
                  className="min-h-[88px] w-full rounded-lg border border-[#cfc5b1] p-3 text-sm"
                />
              </div>
            </div>
          )}

          {/* STEP 4: PREVIEW & PUBLISH */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="grid items-start gap-6 lg:grid-cols-[360px_1fr]">
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#4b554e]">
                    <Eye className="h-3.5 w-3.5 text-[#1b5e3a]" aria-hidden="true" />
                    Exact public catalog card preview
                  </p>
                  <OfferCard offer={previewCard} />
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#e2dac9] bg-white p-6 space-y-3">
                    <h2 className="text-lg font-bold text-[#1e2420]">Public offer detail preview</h2>
                    <p className="text-sm text-[#1e2420] whitespace-pre-line">
                      {form.description.trim() || 'No description entered yet.'}
                    </p>
                    {requiresAllergen && (
                      <p className="text-xs text-[#4b554e]">
                        <strong>Allergens note:</strong> {form.allergenNote.trim() || 'Missing (required before publish)'}
                      </p>
                    )}
                    {form.stream === 'WHOLESALE' && (
                      <div className="rounded-lg bg-[#faf8f3] p-3 text-xs space-y-1">
                        <p>
                          <strong>Confirmation policy:</strong>{' '}
                          {form.confirmationPolicy === 'INSTANT'
                            ? 'Instant reservation (locks at publication)'
                            : form.confirmationPolicy === 'MANUAL'
                              ? 'Vendor approval required (locks at publication)'
                              : 'Not selected yet (required before publish)'}
                        </p>
                        <p>
                          <strong>Loading notes:</strong> {form.loadingNotes.trim() || 'Not entered yet'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Separately labeled private fields */}
                  <div className="rounded-2xl border border-[#d5c39c] bg-[#fdf2e6]/70 p-5 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#6e3a0c]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Private fields (never shown on public pages)
                    </p>
                    <p className="text-xs text-[#1e2420]">
                      <strong>Exact directions:</strong>{' '}
                      {form.privateDirections.trim() || 'Not entered yet'}
                    </p>
                    <p className="text-xs text-[#1e2420]">
                      <strong>Internal lot reference:</strong>{' '}
                      {form.lotRef.trim() || 'Will auto-generate on save'}
                    </p>
                  </div>

                  {personalWholesaleNeedsVerification && (
                    <div
                      role="status"
                      className="rounded-xl border border-[#d5c39c] bg-[#fdf2e6] p-4 text-xs text-[#6e3a0c] space-y-2"
                    >
                      <p className="font-bold">
                        Wholesale publishing requires personal vendor verification
                      </p>
                      <p>
                        Save this wholesale draft now. Once an operator approves your personal wholesale verification,
                        open this draft directly to publish it.
                      </p>
                      <Link href="/account" className="inline-block font-bold underline">
                        Open verification status in Account →
                      </Link>
                    </div>
                  )}

                  {slotsFull && form.status === 'DRAFT' && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#e0b4b0] bg-[#fceceb] p-4 text-xs text-[#9f2920]"
                    >
                      All {vendor.activeListingLimit} active listing slots are currently in use. You can save this draft,
                      and publish once an active or held offer closes.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Persistent wizard action bar — Save draft available from ANY step */}
          {form.status === 'DRAFT' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2dac9] bg-white p-4">
              <div className="flex flex-wrap gap-2">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s - 1) as WizardStep)}
                    className="min-h-[44px] rounded-lg border border-[#e2dac9] bg-[#faf8f3] px-4 text-sm font-semibold text-[#1e2420]"
                  >
                    Previous step
                  </button>
                )}
                {step < 4 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s + 1) as WizardStep)}
                    className="min-h-[44px] rounded-lg border border-[#1b5e3a] bg-white px-4 text-sm font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb]"
                  >
                    Next step →
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy || live.isOffline}
                  onClick={() => void saveDraftInternal()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1b5e3a] bg-white px-4 text-sm font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save draft
                </button>

                <button
                  type="button"
                  disabled={
                    busy ||
                    live.isOffline ||
                    personalWholesaleNeedsVerification ||
                    Boolean(orgPendingApproval) ||
                    slotsFull
                  }
                  onClick={() => void handlePublish()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Publish offer
                </button>
              </div>
            </div>
          )}

          {form.status === 'ACTIVE' && form.id && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b5d6c3] bg-[#e6f2eb] p-4">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#144a2d]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                Live on the public marketplace
              </span>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/offers/${form.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1b5e3a] px-4 text-xs font-semibold text-white"
                >
                  View live offer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => router.push('/sell')}
                  className="min-h-[44px] rounded-lg border border-[#1b5e3a] bg-white px-4 text-xs font-semibold text-[#1b5e3a]"
                >
                  Manage all offers
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TABS 3–5: REQUESTS, PICKUPS, HISTORY (Milestones 3 & 4 handover tabs) */}
      {(tab === 'requests' || tab === 'pickups' || tab === 'history') && (
        <section className="rounded-2xl border border-[#e2dac9] bg-white p-6 space-y-2">
          <h2 className="text-lg font-bold text-[#1e2420]">
            {tab === 'requests'
              ? 'Pending wholesale approval inbox'
              : tab === 'pickups'
                ? 'Reference verification & handover'
                : 'Completed vendor history'}
          </h2>
          <p className="text-sm text-[#4b554e]">
            {tab === 'requests'
              ? `Manual wholesale request decisions for ${vendor?.name} appear here in Milestone 4.`
              : tab === 'pickups'
                ? `Collector reference lookup and actual quantity confirmation for ${vendor?.name} connect in Milestones 3–4.`
                : `Receipts and discrepancy records for ${vendor?.name} appear here as pickups complete.`}
          </p>
        </section>
      )}
    </div>
  );
}

export default function SellPage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#4b554e]">Loading vendor dashboard…</p>}>
      <SellContent />
    </Suspense>
  );
}
