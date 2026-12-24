import type { Metadata } from 'next';
import { API_BASE_URL } from './api';
import type {
  AreaOption,
  CategoryOption,
  PublicOfferDetailResponse,
  PublicOffersListResponse,
  PublicVendorResponse,
} from './catalog-types';

export function getPublicSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
}

export function isIndexingAllowed(): boolean {
  return process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true';
}

export function buildPublicMetadata(opts: {
  title: string;
  description: string;
  canonicalPath: string;
  forceNoIndex?: boolean;
}): Metadata {
  const allowIndex = isIndexingAllowed() && !opts.forceNoIndex;
  const canonicalUrl = `${getPublicSiteUrl()}${opts.canonicalPath}`;
  return {
    title: opts.title,
    description: opts.description,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: allowIndex
      ? { index: true, follow: true }
      : { index: false, follow: false },
  };
}

async function fetchPublicJson<T>(path: string): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1${path}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    return { status: res.status, data: (await res.json()) as T };
  } catch {
    return { status: 0, data: null };
  }
}

export async function fetchServerAreas(): Promise<AreaOption[]> {
  const res = await fetchPublicJson<{ items: AreaOption[] }>('/areas');
  return res.data?.items ?? [
    { key: 'colombo-03', name: 'Colombo 03' },
    { key: 'dehiwala', name: 'Dehiwala' },
    { key: 'maharagama', name: 'Maharagama' },
    { key: 'nugegoda', name: 'Nugegoda' },
    { key: 'peliyagoda', name: 'Peliyagoda' },
  ];
}

export async function fetchServerCategories(): Promise<CategoryOption[]> {
  const res = await fetchPublicJson<{ items: CategoryOption[] }>('/categories');
  return res.data?.items ?? [];
}

export async function fetchServerOffers(params: {
  stream?: 'RETAIL' | 'WHOLESALE';
  area?: string;
  mode?: 'SALE' | 'DONATION';
  category?: string;
  q?: string;
  sort?: 'ending' | 'newest';
}): Promise<{ reachable: boolean; response: PublicOffersListResponse }> {
  const qs = new URLSearchParams();
  const stream = params.stream ?? 'RETAIL';
  qs.set('stream', stream);
  if (params.area) qs.set('area', params.area);
  if (params.mode) qs.set('mode', params.mode);
  if (params.category) qs.set('category', params.category);
  if (params.q) qs.set('q', params.q);
  if (params.sort) qs.set('sort', params.sort);

  const res = await fetchPublicJson<PublicOffersListResponse>(`/offers?${qs.toString()}`);
  if (res.data) {
    return { reachable: true, response: res.data };
  }
  return {
    reachable: false,
    response: {
      demo: true,
      stream,
      filters: {
        area: params.area ?? null,
        mode: params.mode ?? null,
        category: params.category ?? null,
        q: params.q ?? null,
        sort: params.sort ?? 'ending',
      },
      items: [],
      nextCursor: null,
      generatedAt: new Date().toISOString(),
    },
  };
}

export async function fetchServerOfferDetail(
  id: string,
): Promise<{ status: number; data: PublicOfferDetailResponse | null }> {
  return fetchPublicJson<PublicOfferDetailResponse>(`/offers/${encodeURIComponent(id)}`);
}

export async function fetchServerVendorProfile(
  id: string,
): Promise<{ status: number; data: PublicVendorResponse | null }> {
  return fetchPublicJson<PublicVendorResponse>(`/vendors/${encodeURIComponent(id)}`);
}
