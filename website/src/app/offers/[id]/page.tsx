import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OfferDetailClient } from './OfferDetailClient';
import { buildPublicMetadata, fetchServerOfferDetail } from '@/lib/server-catalog';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const res = await fetchServerOfferDetail(id);
  if (!res.data) {
    return buildPublicMetadata({
      title: 'Offer not found — AgriLoop',
      description: 'This surplus food offer could not be found.',
      canonicalPath: `/offers/${id}`,
      forceNoIndex: true,
    });
  }
  const { offer, availability } = res.data;
  return buildPublicMetadata({
    title: `${offer.title} · ${offer.areaName} — AgriLoop`,
    description:
      availability.state === 'AVAILABLE'
        ? `${offer.title} from ${offer.vendor.name} in ${offer.areaName}. Scheduled self-collection.`
        : `This offer from ${offer.vendor.name} is no longer available.`,
    canonicalPath: `/offers/${offer.id}`,
    forceNoIndex: availability.state !== 'AVAILABLE',
  });
}

export default async function OfferDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ qty?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const res = await fetchServerOfferDetail(id);
  if (res.status === 404 || !res.data) {
    notFound();
  }
  return <OfferDetailClient initial={res.data} initialRequestedQty={sp.qty} />;
}
