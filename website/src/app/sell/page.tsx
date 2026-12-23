import Link from 'next/link';

export default function SellPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-[#1e2420]">Sell or Donate</h1>
        <p className="text-sm text-[#4b554e]">
          Set up your personal vendor profile or apply for a vendor organization in Account. Listing creation and draft preview arrive in Milestone 2.
        </p>
      </div>
      <div className="rounded-xl border border-[#e2dac9] bg-white p-6 flex flex-wrap gap-3">
        <Link href="/account" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]">
          Manage vendor setup &amp; verification
        </Link>
        <Link href="/auth/sign-in?next=/sell" className="inline-flex min-h-[44px] items-center rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420]">
          Sign in
        </Link>
      </div>
    </div>
  );
}
