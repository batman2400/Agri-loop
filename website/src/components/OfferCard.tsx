import Link from 'next/link';
import { Clock, MapPin, Package, ShieldCheck, Store, Utensils, Wheat } from 'lucide-react';
import type { PublicOfferCard } from '@/lib/catalog-types';
import { formatLkr, formatPickupWindow, formatQuantity } from '@/lib/format';

function CategoryArtwork({
  categoryCode,
  stream,
}: {
  categoryCode: string | null;
  stream: 'RETAIL' | 'WHOLESALE';
}) {
  const isWholesale = stream === 'WHOLESALE';
  const tone = isWholesale
    ? 'from-[#3a4d2c] via-[#27472e] to-[#1b3c27] text-[#f5efe2]'
    : categoryCode === 'retail-meals'
      ? 'from-[#5a3b1c] via-[#4a341d] to-[#2e2418] text-[#fdf2e6]'
      : 'from-[#1f4d34] via-[#18402b] to-[#123020] text-[#e6f2eb]';

  const Icon =
    categoryCode === 'retail-meals'
      ? Utensils
      : isWholesale
        ? Wheat
        : Package;

  return (
    <div
      aria-hidden="true"
      className={`relative flex h-28 items-end justify-between overflow-hidden bg-gradient-to-br px-4 py-3 ${tone}`}
    >
      <div className="space-y-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider opacity-85">
          {stream === 'WHOLESALE' ? 'Wholesale lot' : 'Retail surplus'}
        </p>
        <p className="text-xs opacity-90">Self-collection · Colombo time</p>
      </div>
      <Icon className="h-10 w-10 opacity-35" />
    </div>
  );
}

export function OfferCard({ offer }: { offer: PublicOfferCard }) {
  const isDonation = offer.mode === 'DONATION';
  const priceText = isDonation
    ? 'Free donation'
    : offer.stream === 'WHOLESALE'
      ? `${formatLkr(offer.unitPriceMinor)} / kg`
      : `${formatLkr(offer.unitPriceMinor)} / bundle`;

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#e2dac9] bg-white shadow-xs transition-shadow hover:shadow-md">
      <div>
        <CategoryArtwork categoryCode={offer.category?.code ?? null} stream={offer.stream} />

        <div className="space-y-3 p-4">
          {/* Badges — neutral, equal dignity for sales and donations */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            <span
              className={`rounded-full px-2.5 py-0.5 ${
                isDonation
                  ? 'bg-[#e6f2eb] text-[#144a2d]'
                  : 'bg-[#f2ede3] text-[#1e2420]'
              }`}
            >
              {isDonation ? 'Free donation' : 'Discounted sale'}
            </span>

            {offer.category && (
              <span className="rounded-full bg-[#faf8f3] border border-[#e2dac9] px-2.5 py-0.5 font-medium text-[#4b554e]">
                {offer.category.label}
              </span>
            )}

            {offer.stream === 'WHOLESALE' && offer.confirmationPolicy && (
              <span
                className={`rounded-full px-2.5 py-0.5 ${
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

          <div>
            <h3 className="text-lg font-bold leading-snug text-[#1e2420]">
              <Link
                href={`/offers/${offer.id}`}
                className="hover:text-[#1b5e3a] hover:underline"
              >
                {offer.title}
              </Link>
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4b554e]">
              <Link
                href={`/vendors/${offer.vendor.id}`}
                className="inline-flex items-center gap-1 font-medium text-[#1b5e3a] hover:underline"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                {offer.vendor.name}
              </Link>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#1b5e3a]" aria-hidden="true" />
                {offer.vendor.reliability.label}
              </span>
            </div>
          </div>

          {/* Quantity, price basis & wholesale minimum/remainder */}
          <div className="rounded-lg bg-[#faf8f3] p-3 text-sm space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold text-[#1e2420]">
                {formatQuantity(offer.available, offer.unit)} available
              </span>
              <span className="font-bold text-[#1b5e3a]">{priceText}</span>
            </div>

            {offer.stream === 'WHOLESALE' && offer.minimumKg !== null && (
              <p className="text-xs text-[#4b554e]">
                {offer.remainderOnly
                  ? `Only ${formatQuantity(offer.available, 'kg')} left · Take all ${formatQuantity(offer.available, 'kg')} (usual minimum ${formatQuantity(offer.minimumKg, 'kg')})`
                  : `Minimum request: ${formatQuantity(offer.minimumKg, 'kg')}`}
              </p>
            )}
          </div>

          {/* Area & Colombo pickup window */}
          <div className="space-y-1 text-xs text-[#4b554e]">
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
              <span>{offer.areaName}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
              <span>{formatPickupWindow(offer.pickupStartAt, offer.pickupEndAt)}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-[#e2dac9] bg-[#faf8f3]/60 px-4 py-3">
        <Link
          href={`/offers/${offer.id}`}
          className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
        >
          View terms &amp; {offer.stream === 'WHOLESALE' && offer.confirmationPolicy === 'MANUAL' ? 'request' : 'reserve'}
        </Link>
      </div>
    </article>
  );
}
