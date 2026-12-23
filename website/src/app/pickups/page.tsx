import Link from 'next/link';

export default function PickupsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[#1e2420]">My pickups</h1>
        <p className="text-sm text-[#4b554e]">
          Confirmed pickups, pending wholesale requests and receipts will appear here as retail and wholesale reservation flows land in Milestones 3–4.
        </p>
      </div>
      <div className="rounded-xl border border-[#e2dac9] bg-white p-6">
        <Link href="/account" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white">
          Open Account &amp; Organizations
        </Link>
      </div>
    </div>
  );
}
