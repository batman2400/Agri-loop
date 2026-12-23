'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Home,
  PackageCheck,
  Search,
  ShieldCheck,
  Sprout,
  Store,
  User,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { en } from '@/i18n/en';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { me, actingOrganizationId } = useAuth();

  const activeMembership = me?.memberships.find(
    (m) => m.organizationId === actingOrganizationId,
  );
  const activeContextLabel = activeMembership
    ? `${activeMembership.organizationName} (${en.roles[activeMembership.role]})`
    : en.nav.personal;

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Persistent global simulation banner (docs/04 & docs/05) */}
      <div
        role="status"
        className="border-b border-[#d5c39c] bg-[#fdf2e6] px-4 py-1.5 text-center text-sm font-medium text-[#6e3a0c]"
      >
        {en.brand.demoBanner}
      </div>

      {/* Shared desktop & tablet header */}
      <header className="sticky top-0 z-30 border-b border-[#e2dac9] bg-[#faf8f3]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2 text-lg font-bold tracking-tight text-[#1b5e3a]"
          >
            <Sprout className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{en.brand.name}</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            <Link
              href="/marketplace"
              className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center ${
                isActive('/marketplace')
                  ? 'bg-[#e6f2eb] text-[#1b5e3a]'
                  : 'text-[#1e2420] hover:bg-[#f2ede3]'
              }`}
            >
              {en.nav.browse}
            </Link>
            <Link
              href="/pickups"
              className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center ${
                isActive('/pickups')
                  ? 'bg-[#e6f2eb] text-[#1b5e3a]'
                  : 'text-[#1e2420] hover:bg-[#f2ede3]'
              }`}
            >
              {en.nav.myPickups}
            </Link>
            <Link
              href="/sell"
              className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center ${
                isActive('/sell')
                  ? 'bg-[#e6f2eb] text-[#1b5e3a]'
                  : 'text-[#1e2420] hover:bg-[#f2ede3]'
              }`}
            >
              {en.nav.sellOrDonate}
            </Link>
            {me?.profile.isOperator && (
              <Link
                href="/review"
                className={`min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center gap-1.5 ${
                  isActive('/review')
                    ? 'bg-[#e6f2eb] text-[#1b5e3a]'
                    : 'text-[#1e2420] hover:bg-[#f2ede3]'
                }`}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {en.nav.review}
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/activity"
              aria-label={en.nav.activity}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#1e2420] transition-colors hover:bg-[#f2ede3] ${
                isActive('/activity') ? 'bg-[#e6f2eb] text-[#1b5e3a]' : ''
              }`}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
            </Link>

            {me ? (
              <Link
                href="/account"
                className="flex min-h-[44px] max-w-[200px] items-center gap-2 rounded-lg border border-[#e2dac9] bg-white px-3 py-1.5 text-sm font-medium text-[#1e2420] hover:bg-[#f2ede3]"
              >
                <User className="h-4 w-4 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
                <span className="truncate">{activeContextLabel}</span>
              </Link>
            ) : (
              <Link
                href="/auth/sign-in"
                className="flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
              >
                {en.nav.signIn}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main content; bottom padding protects mobile content from fixed bottom nav */}
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-12">
        {children}
      </main>

      <footer className="hidden border-t border-[#e2dac9] bg-[#f2ede3]/70 py-6 md:block">
        <div className="mx-auto max-w-[1200px] px-6 text-sm text-[#4b554e]">
          {en.brand.footerNote}
        </div>
      </footer>

      {/* Mobile bottom navigation bar (< 640px per docs/06-app-flow.md) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-[#e2dac9] bg-[#faf8f3] px-1 py-1 sm:hidden"
      >
        <Link
          href="/"
          className={`flex min-h-[48px] flex-1 flex-col items-center justify-center rounded-lg text-[11px] font-medium ${
            isActive('/') ? 'text-[#1b5e3a]' : 'text-[#4b554e]'
          }`}
        >
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>{en.nav.home}</span>
        </Link>
        <Link
          href="/marketplace"
          className={`flex min-h-[48px] flex-1 flex-col items-center justify-center rounded-lg text-[11px] font-medium ${
            isActive('/marketplace') ? 'text-[#1b5e3a]' : 'text-[#4b554e]'
          }`}
        >
          <Search className="h-5 w-5" aria-hidden="true" />
          <span>{en.nav.browse}</span>
        </Link>
        <Link
          href="/sell"
          className={`flex min-h-[48px] flex-1 flex-col items-center justify-center rounded-lg text-[11px] font-medium ${
            isActive('/sell') ? 'text-[#1b5e3a]' : 'text-[#4b554e]'
          }`}
        >
          <Store className="h-5 w-5" aria-hidden="true" />
          <span>Sell</span>
        </Link>
        <Link
          href="/pickups"
          className={`flex min-h-[48px] flex-1 flex-col items-center justify-center rounded-lg text-[11px] font-medium ${
            isActive('/pickups') ? 'text-[#1b5e3a]' : 'text-[#4b554e]'
          }`}
        >
          <PackageCheck className="h-5 w-5" aria-hidden="true" />
          <span>Pickups</span>
        </Link>
        <Link
          href={me ? '/account' : '/auth/sign-in'}
          className={`flex min-h-[48px] flex-1 flex-col items-center justify-center rounded-lg text-[11px] font-medium ${
            isActive('/account') || isActive('/auth') ? 'text-[#1b5e3a]' : 'text-[#4b554e]'
          }`}
        >
          <User className="h-5 w-5" aria-hidden="true" />
          <span>{me ? en.nav.account : en.nav.signIn}</span>
        </Link>
      </nav>
    </div>
  );
}
