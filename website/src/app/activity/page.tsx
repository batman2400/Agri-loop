'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Bell } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { LiveStatusBanner } from '@/components/LiveStatusBanner';
import { apiRequest } from '@/lib/api';
import type { ActivityEventItem } from '@/lib/catalog-types';
import { formatColomboTimestamp } from '@/lib/format';
import { useLiveRefresh } from '@/lib/use-live-refresh';

function resolveResourceHref(item: ActivityEventItem): { href: string; label: string } {
  if (item.resourceType === 'listing') {
    if (item.eventType === 'LISTING_PUBLISHED') {
      return { href: `/offers/${item.resourceId}`, label: 'View live offer' };
    }
    return { href: '/sell', label: 'Open vendor offers' };
  }
  if (item.resourceType === 'organization') {
    return { href: `/organizations/${item.resourceId}`, label: 'View organization' };
  }
  if (item.resourceType === 'vendor_profile') {
    return { href: '/sell', label: 'Open vendor dashboard' };
  }
  if (item.resourceType === 'reservation' || item.resourceType === 'bulk_request') {
    return { href: '/pickups', label: 'Open My pickups' };
  }
  return { href: '/account', label: 'Open Account' };
}

export default function ActivityPage() {
  const { me, token, loading, actingOrganizationId } = useAuth();
  const [items, setItems] = useState<ActivityEventItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  // Merge activity by immutable event ID (docs/02 "Live update contract")
  const mergeActivity = useCallback((incoming: ActivityEventItem[], announceNew: boolean) => {
    setItems((prev) => {
      const map = new Map<string, ActivityEventItem>();
      for (const item of [...incoming, ...prev]) {
        map.set(item.id, item);
      }
      const merged = [...map.values()].sort((a, b) => {
        const tDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (tDiff !== 0) return tDiff;
        return a.id < b.id ? 1 : -1;
      });
      if (announceNew && merged.length > prev.length && merged[0]) {
        setAnnouncement(merged[0].summary);
      }
      return merged;
    });
  }, []);

  // Immediately clear private activity state on sign-out or account change
  useEffect(() => {
    setItems([]);
    setNextCursor(null);
    setError(null);
    if (!token) return;

    let active = true;
    void (async () => {
      try {
        const res = await apiRequest<{ items: ActivityEventItem[]; nextCursor: string | null }>(
          '/activity',
          { token, actingOrganizationId },
        );
        if (!active) return;
        setItems(res.items);
        setNextCursor(res.nextCursor);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load activity feed.');
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [token, me?.profile.id, actingOrganizationId]);

  const live = useLiveRefresh({
    watchInbox: Boolean(token),
    token,
    actingOrganizationId,
    onRefresh: async () => {
      if (!token) return;
      const res = await apiRequest<{ items: ActivityEventItem[]; nextCursor: string | null }>(
        '/activity',
        { token, actingOrganizationId },
      );
      mergeActivity(res.items, true);
      setError(null);
    },
  });

  if (loading) {
    return <p className="text-sm text-[#4b554e]">Loading activity…</p>;
  }

  if (!me || !token) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#e2dac9] bg-white p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#1e2420]">Sign in to view your activity</h1>
        <p className="text-sm text-[#4b554e]">
          Publication updates, operator review decisions, confirmations and withdrawals appear here in real time.
        </p>
        <Link
          href="/auth/sign-in?next=/activity"
          className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-5 text-sm font-semibold text-white hover:bg-[#144a2d]"
        >
          Sign in
        </Link>
      </div>
    );
  }

  async function handleLoadOlder() {
    if (!nextCursor || !token) return;
    try {
      const res = await apiRequest<{ items: ActivityEventItem[]; nextCursor: string | null }>(
        `/activity?cursor=${encodeURIComponent(nextCursor)}`,
        { token, actingOrganizationId },
      );
      mergeActivity(res.items, false);
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load older activity.');
    }
  }

  return (
    <div className="space-y-6">
      <LiveStatusBanner
        connectionState={live.connectionState}
        lastUpdatedAt={live.lastUpdatedAt}
        refreshing={live.refreshing}
        onManualRefresh={live.manualRefresh}
        announcement={announcement}
      />

      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-[#1e2420]">Activity</h1>
        <p className="text-sm text-[#4b554e]">
          Private updates for {me.profile.fullName}. Always open the linked record for the latest live status.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#e0b4b0] bg-[#fceceb] p-4 text-sm text-[#9f2920]">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#e2dac9] bg-white p-8 text-center space-y-3">
          <Bell className="mx-auto h-7 w-7 text-[#1b5e3a]" aria-hidden="true" />
          <p className="font-semibold text-[#1e2420]">No activity updates yet</p>
          <p className="text-sm text-[#4b554e]">
            Publish an offer, submit an application or reserve food to receive live updates here.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/marketplace"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1b5e3a] px-4 text-sm font-semibold text-white"
            >
              Browse food
            </Link>
            <Link
              href="/sell"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420]"
            >
              Sell or Donate
            </Link>
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const target = resolveResourceHref(item);
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e2dac9] bg-white p-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#1e2420]">{item.summary}</p>
                  <p className="text-xs text-[#4b554e]">
                    {formatColomboTimestamp(item.createdAt)} (Colombo) · Context:{' '}
                    {item.actingContext === 'personal' ? 'Personal' : 'Organization'}
                  </p>
                </div>
                <Link
                  href={target.href}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#e2dac9] bg-[#faf8f3] px-3.5 text-xs font-semibold text-[#1b5e3a] hover:bg-[#e6f2eb]"
                >
                  {target.label}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {nextCursor && (
        <button
          type="button"
          onClick={() => void handleLoadOlder()}
          className="min-h-[44px] rounded-lg border border-[#e2dac9] bg-white px-4 text-sm font-semibold text-[#1e2420]"
        >
          Load older activity
        </button>
      )}
    </div>
  );
}
