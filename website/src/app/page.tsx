import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Package, ShoppingBag, Store, Wheat } from 'lucide-react';
import { HomeUpcomingShortcut } from '@/components/HomeUpcomingShortcut';
import { en } from '@/i18n/en';
import { buildPublicMetadata } from '@/lib/server-catalog';

export const metadata: Metadata = buildPublicMetadata({
  title: 'AgriLoop — Help good food find a home',
  description:
    'Collect safe surplus food from nearby bakeries, grocers and wholesale markets at a discount or for free — scheduled self-collection with clear pickup terms.',
  canonicalPath: '/',
});

export default function HomePage() {
  return (
    <div className="space-y-12 pb-8">
      <HomeUpcomingShortcut />

      {/* 1. Mission Hero with produce-packing visual composition */}
      <section className="relative overflow-hidden rounded-2xl border border-[#e2dac9] bg-[#163c27] px-6 py-12 text-white sm:px-10 sm:py-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-[#f2ede3]">
              <Wheat className="h-3.5 w-3.5" aria-hidden="true" />
              SDG 12.3 &amp; SDG 2.1 · Self-collection MVP
            </span>
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
              {en.home.heroTitle}
            </h1>
            <p className="text-base leading-relaxed text-[#e6f2eb] sm:text-lg">
              {en.home.heroSubtitle}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/marketplace"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-base font-semibold text-[#1b5e3a] hover:bg-[#f2ede3]"
              >
                {en.home.primaryCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/sell"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-white/40 bg-transparent px-5 py-2.5 text-base font-semibold text-white hover:bg-white/10"
              >
                {en.home.secondaryCta}
              </Link>
            </div>
          </div>

          {/* Local harvest & bakery crate artwork (self-contained, works offline) */}
          <figure
            aria-label="Illustration of local bakery bundles and wholesale produce crates packed for scheduled self-collection"
            className="rounded-xl border border-white/20 bg-gradient-to-br from-[#235439] via-[#1b462e] to-[#112d1e] p-6 shadow-lg"
          >
            <svg viewBox="0 0 360 220" role="img" aria-hidden="true" className="h-auto w-full">
              <rect x="12" y="24" width="336" height="176" rx="16" fill="#faf8f3" fillOpacity="0.08" />
              {/* Wholesale produce crate */}
              <rect x="34" y="96" width="142" height="82" rx="8" fill="#c58b43" />
              <rect x="42" y="110" width="126" height="10" rx="3" fill="#9c6828" />
              <rect x="42" y="132" width="126" height="10" rx="3" fill="#9c6828" />
              <rect x="42" y="154" width="126" height="10" rx="3" fill="#9c6828" />
              {/* Produce inside crate */}
              <circle cx="68" cy="84" r="18" fill="#d96b27" />
              <circle cx="102" cy="80" r="20" fill="#4f9d5a" />
              <circle cx="138" cy="85" r="17" fill="#e09f3e" />
              {/* Bakery paper bundle */}
              <rect x="202" y="76" width="118" height="102" rx="10" fill="#e8d5b5" />
              <path d="M202 96 H320" stroke="#c7ae86" strokeWidth="3" />
              <ellipse cx="242" cy="68" rx="22" ry="14" fill="#b8742a" />
              <ellipse cx="282" cy="70" rx="20" ry="12" fill="#c9863a" />
              <rect x="220" y="116" width="82" height="24" rx="5" fill="#1b5e3a" />
              <text x="261" y="132" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                5–6 PM PICKUP
              </text>
            </svg>
            <figcaption className="mt-3 text-xs text-[#e6f2eb]/90">
              Bakery evening bundles and Peliyagoda wholesale produce crates packed for scheduled self-collection.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* 2. Dual-stream explanation (Retail + Wholesale) */}
      <section className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-[#1e2420]">
            {en.home.whyTitle}
          </h2>
          <p className="text-[#4b554e]">{en.home.whyBody}</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#e6f2eb] text-[#1b5e3a]">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-[#1e2420]">
              {en.home.retailCardTitle}
            </h3>
            <p className="text-sm text-[#4b554e]">{en.home.retailCardBody}</p>
          </div>

          <div className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#fdf2e6] text-[#a85a16]">
              <Package className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-[#1e2420]">
              {en.home.wholesaleCardTitle}
            </h3>
            <p className="text-sm text-[#4b554e]">{en.home.wholesaleCardBody}</p>
          </div>
        </div>
      </section>

      {/* 3. Three steps for collectors and three for suppliers */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-[#1e2420]">
          {en.home.howTitle}
        </h2>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-4">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-[#1b5e3a]">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              {en.home.collectorStepsTitle}
            </h3>
            <ol className="space-y-3">
              {en.home.collectorSteps.map((step) => (
                <li key={step.title} className="rounded-lg bg-[#faf8f3] p-3.5">
                  <p className="font-semibold text-[#1e2420]">{step.title}</p>
                  <p className="text-sm text-[#4b554e]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-4">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-[#a85a16]">
              <Store className="h-5 w-5" aria-hidden="true" />
              {en.home.supplierStepsTitle}
            </h3>
            <ol className="space-y-3">
              {en.home.supplierSteps.map((step) => (
                <li key={step.title} className="rounded-lg bg-[#faf8f3] p-3.5">
                  <p className="font-semibold text-[#1e2420]">{step.title}</p>
                  <p className="text-sm text-[#4b554e]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 4. Common questions & repeated actions */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-[#1e2420]">
          {en.home.faqTitle}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {en.home.faqs.map((faq) => (
            <div
              key={faq.q}
              className="rounded-xl border border-[#e2dac9] bg-white p-5 space-y-2"
            >
              <h3 className="font-semibold text-[#1e2420]">{faq.q}</h3>
              <p className="text-sm text-[#4b554e]">{faq.a}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e2dac9] bg-[#f2ede3] p-6">
          <div className="space-y-1">
            <p className="font-semibold text-[#1e2420]">
              Ready to explore surplus offers or share extra stock?
            </p>
            <p className="text-sm text-[#4b554e]">
              Public browsing requires no sign-in or location access.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/marketplace"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
            >
              {en.home.primaryCta}
            </Link>
            <Link
              href="/sell"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[#1b5e3a] bg-white px-5 text-sm font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb]"
            >
              {en.home.secondaryCta}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
