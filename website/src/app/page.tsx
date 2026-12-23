import Link from 'next/link';
import { ArrowRight, Package, ShoppingBag, Store, Wheat } from 'lucide-react';
import { en } from '@/i18n/en';

export default function HomePage() {
  return (
    <div className="space-y-14 pb-8">
      {/* 1. Mission Hero */}
      <section className="overflow-hidden rounded-2xl border border-[#e2dac9] bg-[#163c27] px-6 py-12 text-white sm:px-10 sm:py-16">
        <div className="max-w-2xl space-y-6">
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

      {/* 3. How self-collection works */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-[#1e2420]">
          {en.home.howTitle}
        </h2>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-[#e2dac9] bg-white p-6">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-[#1b5e3a]">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              {en.home.collectorStepsTitle}
            </h3>
            <ol className="space-y-4">
              {en.home.collectorSteps.map((step) => (
                <li key={step.title} className="space-y-1">
                  <p className="font-semibold text-[#1e2420]">{step.title}</p>
                  <p className="text-sm text-[#4b554e]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="space-y-4 rounded-xl border border-[#e2dac9] bg-white p-6">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-[#a85a16]">
              <Store className="h-5 w-5" aria-hidden="true" />
              {en.home.supplierStepsTitle}
            </h3>
            <ol className="space-y-4">
              {en.home.supplierSteps.map((step) => (
                <li key={step.title} className="space-y-1">
                  <p className="font-semibold text-[#1e2420]">{step.title}</p>
                  <p className="text-sm text-[#4b554e]">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* 4. FAQ + repeated actions */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-[#1e2420]">
          {en.home.faqTitle}
        </h2>
        <div className="space-y-4">
          {en.home.faqs.map((item) => (
            <div key={item.q} className="rounded-xl border border-[#e2dac9] bg-white p-5">
              <h3 className="font-semibold text-[#1e2420]">{item.q}</h3>
              <p className="mt-1.5 text-sm text-[#4b554e]">{item.a}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3 rounded-xl border border-[#e2dac9] bg-[#e6f2eb] p-6">
          <Link
            href="/marketplace"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
          >
            {en.home.primaryCta}
          </Link>
          <Link
            href="/sell"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1b5e3a] bg-white px-5 text-sm font-semibold text-[#1b5e3a] hover:bg-[#f2ede3]"
          >
            {en.home.secondaryCta}
          </Link>
        </div>
      </section>
    </div>
  );
}
