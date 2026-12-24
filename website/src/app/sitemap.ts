import type { MetadataRoute } from 'next';
import { API_BASE_URL } from '@/lib/api';
import { getPublicSiteUrl, isIndexingAllowed } from '@/lib/server-catalog';
import { buildCatalogSitemap } from '@/lib/sitemap-builder';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildCatalogSitemap({
    allowIndexing: isIndexingAllowed(),
    siteUrl: getPublicSiteUrl(),
    apiBaseUrl: API_BASE_URL,
  });
}
