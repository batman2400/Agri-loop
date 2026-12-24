'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Search, SlidersHorizontal, X } from 'lucide-react';
import { LiveStatusBanner } from '@/components/LiveStatusBanner';
import { OfferCard } from '@/components/OfferCard';
import { apiRequest } from '@/lib/api';
import { getAreaLabel, requestAreaSuggestion } from '@/lib/areas';
import type {
  AreaOption,
  CategoryOption,
  PublicOfferCard,
  PublicOffersListResponse,
} from '@/lib/catalog-types';
import { useLiveRefresh } from '@/lib/use-live-refresh';

const SESSION_PREFS_KEY = 'agriloop.browse_prefs';

interface MarketplaceClientProps {
  initialData: PublicOffersListResponse;
  initialReachable: boolean;
  areas: AreaOption[];
  categories: CategoryOption[];
  hasExplicitUrlFilters: boolean;
}

export function MarketplaceClient({
  initialData,
  initialReachable,
  areas,
  categories,
  hasExplicitUrlFilters,
}: MarketplaceClientProps) {
  const router = useRouter();

  const [stream, setStream] = useState<'RETAIL' | 'WHOLESALE'>(initialData.stream);
  const [area, setArea] = useState<string>(initialData.filters.area ?? '');
  const [mode, setMode] = useState<'' | 'SALE' | 'DONATION'>(initialData.filters.mode ?? '');
  const [category, setCategory] = useState<string>(initialData.filters.category ?? '');
  const [searchInput, setSearchInput] = useState<string>(initialData.filters.q ?? '');
  const [appliedQuery, setAppliedQuery] = useState<string>(initialData.filters.q ?? '');
  const [sort, setSort] = useState<'ending' | 'newest'>(initialData.filters.sort);

  const [items, setItems] = useState<PublicOfferCard[]>(initialData.items);
  const [nextCursor, setNextCursor] = useState<string | null>(initialData.nextCursor);
  const [apiError, setApiError] = useState<string | null>(
    initialReachable ? null : 'The catalog API could not be reached. Retry below.',
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  // Optional one-time discovery location state (no coordinates stored)
  const [locating, setLocating] = useState(false);
  const [suggestedArea, setSuggestedArea] = useState<AreaOption | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const prevIdsRef = useRef<string>(initialData.items.map((i) => `${i.id}:${i.available}`).join(','));

  const buildQueryString = useCallback(
    (next: {
      stream: 'RETAIL' | 'WHOLESALE';
      area: string;
      mode: '' | 'SALE' | 'DONATION';
      category: string;
      q: string;
      sort: 'ending' | 'newest';
    }) => {
      const qs = new URLSearchParams();
      qs.set('stream', next.stream);
      if (next.area) qs.set('area', next.area);
      if (next.mode) qs.set('mode', next.mode);
      if (next.category) qs.set('category', next.category);
      if (next.q.trim()) qs.set('q', next.q.trim());
      if (next.sort !== 'ending') qs.set('sort', next.sort);
      return qs.toString();
    },
    [],
  );

  const fetchOffers = useCallback(
    async (
      filters: {
        stream: 'RETAIL' | 'WHOLESALE';
        area: string;
        mode: '' | 'SALE' | 'DONATION';
        category: string;
        q: string;
        sort: 'ending' | 'newest';
      },
      announceChanges = false,
    ) => {
      const qs = buildQueryString(filters);
      const res = await apiRequest<PublicOffersListResponse>(`/offers?${qs}`);
      setItems(res.items);
      setNextCursor(res.nextCursor);
      setApiError(null);

      const signature = res.items.map((i) => `${i.id}:${i.available}`).join(',');
      if (announceChanges && signature !== prevIdsRef.current) {
        setAnnouncement(
          `${res.items.length} ${filters.stream.toLowerCase()} offer${res.items.length === 1 ? '' : 's'} available.`,
        );
      }
      prevIdsRef.current = signature;
    },
    [buildQueryString],
  );

  const activeFiltersRef = useRef({ stream, area, mode, category, q: appliedQuery, sort });
  activeFiltersRef.current = { stream, area, mode, category, q: appliedQuery, sort };

  // Restore last stream & area for the session ONLY when no explicit URL filters were supplied
  useEffect(() => {
    if (hasExplicitUrlFilters) return;
    try {
      const raw = window.sessionStorage.getItem(SESSION_PREFS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { stream?: 'RETAIL' | 'WHOLESALE'; area?: string };
      const nextStream = saved.stream === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL';
      const nextArea = typeof saved.area === 'string' ? saved.area : '';
      if (nextStream !== stream || nextArea !== area) {
        setStream(nextStream);
        setArea(nextArea);
        void fetchOffers({ stream: nextStream, area: nextArea, mode, category: '', q: appliedQuery, sort });
      }
    } catch {
      // ignore sessionStorage failure
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyFilterChange = useCallback(
    async (patch: Partial<{
      stream: 'RETAIL' | 'WHOLESALE';
      area: string;
      mode: '' | 'SALE' | 'DONATION';
      category: string;
      q: string;
      sort: 'ending' | 'newest';
    }>) => {
      const current = activeFiltersRef.current;
      const nextStream = patch.stream ?? current.stream;
      let nextCategory = patch.category !== undefined ? patch.category : current.category;

      // Reset stream-specific category if switching between Retail and Wholesale
      if (patch.stream && patch.stream !== current.stream && nextCategory) {
        const matchesNewStream = categories.some(
          (c) => c.code === nextCategory && c.stream === patch.stream,
        );
        if (!matchesNewStream) {
          nextCategory = '';
        }
      }

      const next = {
        stream: nextStream,
        area: patch.area !== undefined ? patch.area : current.area,
        mode: patch.mode !== undefined ? patch.mode : current.mode,
        category: nextCategory,
        q: patch.q !== undefined ? patch.q : current.q,
        sort: patch.sort ?? current.sort,
      };

      setStream(next.stream);
      setArea(next.area);
      setMode(next.mode);
      setCategory(next.category);
      setAppliedQuery(next.q);
      setSort(next.sort);

      try {
        window.sessionStorage.setItem(
          SESSION_PREFS_KEY,
          JSON.stringify({ stream: next.stream, area: next.area }),
        );
      } catch {
        // ignore
      }

      const qs = buildQueryString(next);
      router.replace(qs ? `/marketplace?${qs}` : '/marketplace', { scroll: false });

      try {
        await fetchOffers(next, false);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Unable to load offers.');
      }
    },
    [buildQueryString, categories, fetchOffers, router],
  );

  const live = useLiveRefresh({
    watchCatalog: true,
    areaKey: area || null,
    onRefresh: async () => {
      await fetchOffers(activeFiltersRef.current, true);
    },
  });

  const streamCategories = useMemo(
    () => categories.filter((c) => c.stream === stream),
    [categories, stream],
  );

  async function handleUseMyLocation() {
    setLocating(true);
    setLocationMessage(null);
    setSuggestedArea(null);
    try {
      const outcome = await requestAreaSuggestion();
      if (outcome.status === 'matched') {
        setSuggestedArea(outcome.suggestedArea);
      } else {
        setLocationMessage(outcome.message);
      }
    } finally {
      setLocating(false);
    }
  }

  async function handleLoadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const qs = buildQueryString(activeFiltersRef.current);
      const res = await apiRequest<PublicOffersListResponse>(
        `/offers?${qs}&cursor=${encodeURIComponent(nextCursor)}`,
      );
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
      });
      setNextCursor(res.nextCursor);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to load more offers.');
    } finally {
      setLoadingMore(false);
    }
  }

  function handleClearFilters() {
    setSearchInput('');
    setSuggestedArea(null);
    setLocationMessage(null);
    void applyFilterChange({ area: '', mode: '', category: '', q: '', sort: 'ending' });
  }

  const hasActiveFilters = Boolean(area || mode || category || appliedQuery);

  const retailHref = `/marketplace?${buildQueryString({
    stream: 'RETAIL',
    area,
    mode,
    category: '',
    q: appliedQuery,
    sort,
  })}`;
  const wholesaleHref = `/marketplace?${buildQueryString({
    stream: 'WHOLESALE',
    area,
    mode,
    category: '',
    q: appliedQuery,
    sort,
  })}`;

  return (
    <div className="space-y-6">
      <LiveStatusBanner
        connectionState={live.connectionState}
        lastUpdatedAt={live.lastUpdatedAt}
        refreshing={live.refreshing}
        onManualRefresh={live.manualRefresh}
        announcement={announcement}
      />

      {/* Header & Retail / Wholesale Stream Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[#1e2420]">Browse surplus food</h1>
          <p className="text-sm text-[#4b554e]">
            Discounted sales and free donations for scheduled self-collection across Colombo demo areas.
          </p>
        </div>

        <div
          role="group"
          aria-label="Food stream"
          className="inline-flex rounded-xl border border-[#e2dac9] bg-white p-1"
        >
          <Link
            href={retailHref}
            onClick={(e) => {
              e.preventDefault();
              void applyFilterChange({ stream: 'RETAIL' });
            }}
            aria-current={stream === 'RETAIL' ? 'page' : undefined}
            className={`inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold transition-colors ${
              stream === 'RETAIL'
                ? 'bg-[#1b5e3a] text-white'
                : 'text-[#1e2420] hover:bg-[#f2ede3]'
            }`}
          >
            Retail bundles
          </Link>
          <Link
            href={wholesaleHref}
            onClick={(e) => {
              e.preventDefault();
              void applyFilterChange({ stream: 'WHOLESALE' });
            }}
            aria-current={stream === 'WHOLESALE' ? 'page' : undefined}
            className={`inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold transition-colors ${
              stream === 'WHOLESALE'
                ? 'bg-[#1b5e3a] text-white'
                : 'text-[#1e2420] hover:bg-[#f2ede3]'
            }`}
          >
            Wholesale lots
          </Link>
        </div>
      </div>

      {/* Tablet / Mobile filter drawer toggle (< 1024px) */}
      <div className="flex flex-wrap items-center justify-between gap-2 lg:hidden">
        <button
          type="button"
          aria-expanded={mobileFiltersOpen}
          onClick={() => setMobileFiltersOpen((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420]"
        >
          <SlidersHorizontal className="h-4 w-4 text-[#1b5e3a]" aria-hidden="true" />
          {mobileFiltersOpen ? 'Hide filters' : 'Filters & area'}
          {hasActiveFilters ? ' (active)' : ''}
        </button>

        <div className="flex items-center gap-2">
          <label htmlFor="mobile-sort" className="text-xs font-medium text-[#4b554e]">
            Sort
          </label>
          <select
            id="mobile-sort"
            value={sort}
            onChange={(e) => void applyFilterChange({ sort: e.target.value as 'ending' | 'newest' })}
            className="min-h-[44px] rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
          >
            <option value="ending">Ending soonest</option>
            <option value="newest">Newest listed</option>
          </select>
        </div>
      </div>

      {/* Desktop 1200px layout: left filter column (260px) + 2–3 offer columns */}
      <div className="grid items-start gap-6 lg:grid-cols-[260px_1fr]">
        <aside
          aria-label="Catalog filters"
          className={`space-y-5 rounded-xl border border-[#e2dac9] bg-white p-5 ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Search food or vendor */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void applyFilterChange({ q: searchInput });
            }}
            className="space-y-2"
          >
            <label htmlFor="catalog-search" className="block text-sm font-semibold text-[#1e2420]">
              Search food or vendor
            </label>
            <div className="flex gap-1.5">
              <input
                id="catalog-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="e.g. bread, carrots, bakery"
                className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] px-3 text-sm"
              />
              <button
                type="submit"
                aria-label="Apply search"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-[#1b5e3a] text-white hover:bg-[#144a2d]"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* Area picker + optional local location suggestion */}
          <div className="space-y-2 border-t border-[#e2dac9] pt-4">
            <label htmlFor="area-select" className="block text-sm font-semibold text-[#1e2420]">
              Pickup area
            </label>
            <select
              id="area-select"
              value={area}
              onChange={(e) => void applyFilterChange({ area: e.target.value })}
              className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
            >
              <option value="">All Colombo demo areas</option>
              {areas.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={locating}
              onClick={() => void handleUseMyLocation()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#e2dac9] bg-[#faf8f3] px-3 text-xs font-semibold text-[#1e2420] hover:bg-[#f2ede3] disabled:opacity-60"
            >
              <LocateFixed className="h-4 w-4 text-[#1b5e3a]" aria-hidden="true" />
              {locating ? 'Checking nearby demo area…' : 'Use my location'}
            </button>

            {suggestedArea && (
              <div
                role="region"
                aria-label="Suggested area confirmation"
                className="rounded-lg border border-[#b5d6c3] bg-[#e6f2eb] p-3 text-xs space-y-2"
              >
                <p className="font-semibold text-[#144a2d]">
                  Suggested area: {suggestedArea.name}
                </p>
                <p className="text-[#1e2420]/80">
                  Matched locally in your browser. Coordinates were discarded.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = suggestedArea.key;
                      setSuggestedArea(null);
                      void applyFilterChange({ area: chosen });
                    }}
                    className="min-h-[44px] rounded-lg bg-[#1b5e3a] px-3 font-semibold text-white hover:bg-[#144a2d]"
                  >
                    Confirm {suggestedArea.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestedArea(null)}
                    className="min-h-[44px] rounded-lg border border-[#b5d6c3] bg-white px-3 font-medium text-[#1e2420]"
                  >
                    Keep current
                  </button>
                </div>
              </div>
            )}

            {locationMessage && (
              <p role="status" className="rounded-lg bg-[#faf8f3] p-2.5 text-xs text-[#4b554e]">
                {locationMessage}
              </p>
            )}
          </div>

          {/* Mode filter: All / For sale / Free */}
          <div className="space-y-2 border-t border-[#e2dac9] pt-4">
            <p className="text-sm font-semibold text-[#1e2420]">Price mode</p>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Price mode">
              {(
                [
                  { value: '', label: 'All' },
                  { value: 'SALE', label: 'For sale' },
                  { value: 'DONATION', label: 'Free' },
                ] as const
              ).map((opt) => {
                const href = `/marketplace?${buildQueryString({
                  stream,
                  area,
                  mode: opt.value,
                  category,
                  q: appliedQuery,
                  sort,
                })}`;
                return (
                  <Link
                    key={opt.label}
                    href={href}
                    onClick={(e) => {
                      e.preventDefault();
                      void applyFilterChange({ mode: opt.value });
                    }}
                    aria-current={mode === opt.value ? 'true' : undefined}
                    className={`flex min-h-[44px] items-center justify-center rounded-lg border px-2 text-xs font-semibold ${
                      mode === opt.value
                        ? 'border-[#1b5e3a] bg-[#e6f2eb] text-[#144a2d]'
                        : 'border-[#e2dac9] bg-[#faf8f3] text-[#1e2420] hover:bg-[#f2ede3]'
                    }`}
                  >
                    {opt.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Category filter */}
          {streamCategories.length > 0 && (
            <div className="space-y-2 border-t border-[#e2dac9] pt-4">
              <label htmlFor="category-select" className="block text-sm font-semibold text-[#1e2420]">
                Category
              </label>
              <select
                id="category-select"
                value={category}
                onChange={(e) => void applyFilterChange({ category: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
              >
                <option value="">All categories</option>
                {streamCategories.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Desktop sort */}
          <div className="hidden space-y-2 border-t border-[#e2dac9] pt-4 lg:block">
            <label htmlFor="desktop-sort" className="block text-sm font-semibold text-[#1e2420]">
              Sort order
            </label>
            <select
              id="desktop-sort"
              value={sort}
              onChange={(e) => void applyFilterChange({ sort: e.target.value as 'ending' | 'newest' })}
              className="min-h-[44px] w-full rounded-lg border border-[#cfc5b1] bg-white px-3 text-sm"
            >
              <option value="ending">Ending soonest</option>
              <option value="newest">Newest listed</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#e2dac9] bg-white px-3 text-xs font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear filters
            </button>
          )}
        </aside>

        {/* Results column */}
        <section aria-label="Available offers" className="space-y-4">
          {/* Active filter summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#4b554e]">
            <p>
              Showing <strong className="text-[#1e2420]">{items.length}</strong>{' '}
              {stream === 'WHOLESALE' ? 'wholesale' : 'retail'} offer{items.length === 1 ? '' : 's'}
              {' · '}
              <span>{getAreaLabel(area)}</span>
              {mode === 'DONATION' ? ' · Free donations' : mode === 'SALE' ? ' · Discounted sales' : ''}
              {appliedQuery ? ` · Matching “${appliedQuery}”` : ''}
            </p>
          </div>

          {apiError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e0b4b0] bg-[#fceceb] p-4 text-sm text-[#9f2920]"
            >
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => void fetchOffers(activeFiltersRef.current, false)}
                className="min-h-[44px] rounded-lg bg-[#9f2920] px-4 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          )}

          {items.length === 0 ? (
            <div className="rounded-xl border border-[#e2dac9] bg-white p-8 text-center space-y-3">
              <h2 className="text-lg font-semibold text-[#1e2420]">
                No {stream.toLowerCase()} offers match these filters right now
              </h2>
              <p className="text-sm text-[#4b554e]">
                Try another Colombo pickup area, switch between Retail and Wholesale, or clear your filters.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
                  >
                    Clear filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void applyFilterChange({
                      stream: stream === 'RETAIL' ? 'WHOLESALE' : 'RETAIL',
                    })
                  }
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420] hover:bg-[#f2ede3]"
                >
                  View {stream === 'RETAIL' ? 'Wholesale lots' : 'Retail bundles'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((offer) => (
                <OfferCard key={offer.id} offer={offer} />
              ))}
            </div>
          )}

          {nextCursor && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-[#e2dac9] bg-white px-5 text-sm font-semibold text-[#1e2420] hover:bg-[#f2ede3] disabled:opacity-60"
              >
                {loadingMore ? 'Loading more offers…' : 'Load more offers'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
