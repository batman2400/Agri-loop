import Link from 'next/link';

export default function ActivityPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[#1e2420]">Activity</h1>
        <p className="text-sm text-[#4b554e]">
          Your private in-app updates (confirmations, decisions, cancellations and withdrawals) will stream here via Supabase Realtime in Milestones 2–3.
        </p>
      </div>
      <div className="rounded-xl border border-[#e2dac9] bg-white p-6">
        <Link href="/marketplace" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white">
          Browse food
        </Link>
      </div>
    </div>
  );
}
