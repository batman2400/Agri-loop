import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { VendorProfileClient } from './VendorProfileClient';
import { buildPublicMetadata, fetchServerVendorProfile } from '@/lib/server-catalog';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const res = await fetchServerVendorProfile(id);
  if (!res.data) {
    return buildPublicMetadata({
      title: 'Vendor not found — AgriLoop',
      description: 'This vendor profile could not be found.',
      canonicalPath: `/vendors/${id}`,
      forceNoIndex: true,
    });
  }
  const { vendor } = res.data;
  return buildPublicMetadata({
    title: `${vendor.name} (${vendor.areaName}) — AgriLoop`,
    description:
      vendor.bio ??
      `View currently available surplus food offers from ${vendor.name} in ${vendor.areaName}.`,
    canonicalPath: `/vendors/${vendor.id}`,
  });
}

export default async function VendorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await fetchServerVendorProfile(id);
  if (res.status === 404 || !res.data) {
    notFound();
  }
  return <VendorProfileClient initial={res.data} />;
}
