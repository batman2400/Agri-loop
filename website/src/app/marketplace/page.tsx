import Link from 'next/link';

export default function MarketplacePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[#1e2420]">Browse surplus food</h1>
        <p className="text-sm text-[#4b554e]">
          Public marketplace shell ready for Milestone 2 (Retail &amp; Wholesale switch, area picker, Free filter, public vendor profiles and live Supabase Realtime updates).
        </p>
      </div>
      <div className="rounded-xl border border-[#e2dac9] bg-white p-6 space-y-3">
        <p className="font-semibold text-[#1e2420]">Milestone 1 foundation complete</p>
        <p className="text-sm text-[#4b554e]">
          Accounts, organization role permissions, vendor applications and operator review are active now. Next up in Milestone 2: publishing lots, discovery filters and real-time stock updates.
        </p>
        <Link href="/account" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]">
          Go to Account &amp; Roles
        </Link>
      </div>
    </div>
  );
}
