'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, PackageCheck } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { apiRequest } from '@/lib/api';
import { formatColomboTimestamp } from '@/lib/format';

interface UpcomingReservation {
  id: string;
  pickupDeadlineAt: string;
  status: string;
  listing: { title: string; areaKey: string };
}

/**
 * Returning-visitor shortcut on Home (docs/06-app-flow.md):
 * "A signed-in user with a confirmed upcoming pickup gets a shortcut to it on Home."
 */
export function HomeUpcomingShortcut() {
  const { token, actingOrganizationId } = useAuth();
  const [nextPickup, setNextPickup] = useState<UpcomingReservation | null>(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setNextPickup(null);
      return;
    }
    void (async () => {
      try {
        const res = await apiRequest<{ items: UpcomingReservation[] }>('/reservations', {
          token,
          actingOrganizationId,
        });
        if (!active) return;
        const confirmed = res.items.find((r) => r.status === 'RESERVED');
        setNextPickup(confirmed ?? null);
      } catch {
        if (active) setNextPickup(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, actingOrganizationId]);

  if (!nextPickup) return null;

  return (
    <section
      aria-label="Upcoming confirmed pickup"
      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#b5d6c3] bg-[#e6f2eb] px-5 py-4"
    >
      <div className="flex items-start gap-3">
        <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1b5e3a]" aria-hidden="true" />
        <div className="text-sm">
          <p className="font-semibold text-[#144a2d]">
            Confirmed upcoming pickup: {nextPickup.listing.title}
          </p>
          <p className="text-xs text-[#1e2420]/80">
            Collect before {formatColomboTimestamp(nextPickup.pickupDeadlineAt)} (Colombo time)
          </p>
        </div>
      </div>
      <Link
        href="/pickups"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white hover:bg-[#144a2d]"
      >
        Open My pickups
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}
