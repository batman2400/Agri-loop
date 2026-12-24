import type { MetadataRoute } from 'next';

export interface SitemapApiPayload {
  offers: Array<{ id: string; updatedAt: string }>;
  vendors: Array<{ id: string; updatedAt: string }>;
  generatedAt: string;
}

/**
 * Pure builder for XML sitemap entries (docs/02 "Public search visibility"):
 * - When indexing is disabled (default on demo and preview builds), returns an empty list so
 *   fictional inventory is omitted from public sitemaps.
 * - When indexing is enabled, includes Home, /marketplace, eligible public vendor profiles, and
 *   currently available active offers — omitting filter query URLs and all private routes.
 */
export async function buildCatalogSitemap(opts: {
  allowIndexing: boolean;
  siteUrl: string;
  apiBaseUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<MetadataRoute.Sitemap> {
  if (!opts.allowIndexing) {
    return [];
  }

  const base = opts.siteUrl.replace(/\/$/, '');
  const api = opts.apiBaseUrl.replace(/\/$/, '');
  const fetcher = opts.fetchImpl ?? fetch;

  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1.0 },
    { url: `${base}/marketplace`, changeFrequency: 'hourly', priority: 0.9 },
  ];

  try {
    const res = await fetcher(`${api}/api/v1/catalog/sitemap`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return entries;
    const payload = (await res.json()) as SitemapApiPayload;

    for (const v of payload.vendors) {
      entries.push({
        url: `${base}/vendors/${v.id}`,
        lastModified: new Date(v.updatedAt),
        changeFrequency: 'daily',
        priority: 0.7,
      });
    }
    for (const o of payload.offers) {
      entries.push({
        url: `${base}/offers/${o.id}`,
        lastModified: new Date(o.updatedAt),
        changeFrequency: 'hourly',
        priority: 0.8,
      });
    }
  } catch {
    // Return static public root entries if API is temporarily unreachable
  }

  return entries;
}
