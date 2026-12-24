import type { Metadata } from 'next';
import { MarketplaceClient } from './MarketplaceClient';
import {
  buildPublicMetadata,
  fetchServerAreas,
  fetchServerCategories,
  fetchServerOffers,
} from '@/lib/server-catalog';

export const metadata: Metadata = buildPublicMetadata({
  title: 'Browse surplus food — AgriLoop',
  description:
    'Discover discounted retail food bundles, free donations and wholesale produce lots for scheduled self-collection across Colombo demo areas.',
  canonicalPath: '/marketplace',
});

interface SearchParamsShape {
  stream?: string;
  area?: string;
  mode?: string;
  category?: string;
  q?: string;
  sort?: string;
}

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsShape>;
}) {
  const sp = await searchParams;
  const stream = sp.stream === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL';
  const mode = sp.mode === 'SALE' || sp.mode === 'DONATION' ? sp.mode : undefined;
  const sort = sp.sort === 'newest' ? 'newest' : 'ending';
  const area = typeof sp.area === 'string' && sp.area.length > 0 ? sp.area : undefined;
  const category = typeof sp.category === 'string' && sp.category.length > 0 ? sp.category : undefined;
  const q = typeof sp.q === 'string' && sp.q.trim().length > 0 ? sp.q.trim() : undefined;

  const hasExplicitUrlFilters = Boolean(
    sp.stream || sp.area || sp.mode || sp.category || sp.q || sp.sort,
  );

  const [areas, categories, offersResult] = await Promise.all([
    fetchServerAreas(),
    fetchServerCategories(),
    fetchServerOffers({ stream, area, mode, category, q, sort }),
  ]);

  return (
    <MarketplaceClient
      initialData={offersResult.response}
      initialReachable={offersResult.reachable}
      areas={areas}
      categories={categories}
      hasExplicitUrlFilters={hasExplicitUrlFilters}
    />
  );
}
