'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { ArrowLeft, CheckCircle2, MapPin, ShieldCheck, Store } from 'lucide-react';
import { LiveStatusBanner } from '@/components/LiveStatusBanner';
import { OfferCard } from '@/components/OfferCard';
import { apiRequest } from '@/lib/api';
import type { PublicVendorResponse } from '@/lib/catalog-types';
import { useLiveRefresh } from '@/lib/use-live-refresh';

export function VendorProfileClient({ initial }: { initial: PublicVendorResponse }) {
  const [data, setData] = useState<PublicVendorResponse>(initial);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  const refreshVendor = useCallback(async () => {
    const fresh = await apiRequest<PublicVendorResponse>(`/vendors/${initial.vendor.id}`);
    setData((prev) => {
      if (prev.offers.length !== fresh.offers.length) {
        setAnnouncement(`${fresh.vendor.name} now has ${fresh.offers.length} available offer(s).`);
      }
      return fresh;
    });
  }, [initial.vendor.id]);

  const live = useLiveRefresh({
    watchCatalog: true,
    onRefresh: refreshVendor,
  });

  const { vendor, offers } = data;

  return (
    <div className="space-y-8">
      <LiveStatusBanner
        connectionState={live.connectionState}
        lastUpdatedAt={live.lastUpdatedAt}
        refreshing={live.refreshing}
        onManualRefresh={live.manualRefresh}
        announcement={announcement}
      />

      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/marketplace" className="inline-flex items-center gap-1.5 font-medium text-[#1b5e3a] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Browse
        </Link>
      </nav>

      <section className="rounded-2xl border border-[#e2dac9] bg-white p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f2eb] px-3 py-1 text-xs font-semibold text-[#144a2d]">
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                {vendor.ownerType === 'ORGANIZATION' ? 'Vendor organization' : 'Personal vendor'}
              </span>
              {vendor.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f2ede3] px-3 py-1 text-xs font-semibold text-[#1e2420]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#1b5e3a]" aria-hidden="true" />
                  Verified for wholesale
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-[#1e2420] sm:text-3xl">{vendor.name}</h1>
          </div>

          <div className="rounded-xl border border-[#e2dac9] bg-[#faf8f3] px-4 py-3 text-sm">
            <p className="text-xs text-[#4b554e]">Vendor reliability</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-bold text-[#1e2420]">
              <ShieldCheck className="h-4 w-4 text-[#1b5e3a]" aria-hidden="true" />
              {vendor.reliability.percentage !== null
                ? `${vendor.reliability.percentage}%`
                : vendor.reliability.label}
            </p>
          </div>
        </div>

        <p className="flex items-center gap-1.5 text-sm text-[#4b554e]">
          <MapPin className="h-4 w-4 text-[#1b5e3a]" aria-hidden="true" />
          <span>{vendor.areaName} · Exact pickup directions are shared only with confirmed collectors</span>
        </p>

        {vendor.bio && <p className="max-w-2xl text-sm text-[#1e2420]">{vendor.bio}</p>}
      </section>

      <section aria-label="Available offers from this vendor" className="space-y-4">
        <h2 className="text-xl font-bold text-[#1e2420]">
          Available offers ({offers.length})
        </h2>

        {offers.length === 0 ? (
          <div className="rounded-xl border border-[#e2dac9] bg-white p-8 text-center space-y-3">
            <p className="font-semibold text-[#1e2420]">
              No active offers available from {vendor.name} right now.
            </p>
            <p className="text-sm text-[#4b554e]">
              Check other surplus bundles and wholesale produce lots across Colombo demo areas.
            </p>
            <Link
              href="/marketplace"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              Browse marketplace
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => (
              <OfferCard key={offer.id} offer={offer} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
