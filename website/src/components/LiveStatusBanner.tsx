'use client';

import { RefreshCw, WifiOff } from 'lucide-react';
import { formatColomboTimestamp } from '@/lib/format';
import type { LiveConnectionState } from '@/lib/use-live-refresh';

export function LiveStatusBanner({
  connectionState,
  lastUpdatedAt,
  refreshing,
  onManualRefresh,
  announcement,
}: {
  connectionState: LiveConnectionState;
  lastUpdatedAt: Date | null;
  refreshing: boolean;
  onManualRefresh: () => Promise<void>;
  announcement?: string | null;
}) {
  return (
    <>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement ?? ''}
      </div>

      {connectionState === 'paused' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d5c39c] bg-[#fdf2e6] px-4 py-2.5 text-sm text-[#6e3a0c]"
        >
          <span>Live updates paused. Checking every 30 seconds.</span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void onManualRefresh()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#d5c39c] bg-white px-3 text-xs font-semibold text-[#6e3a0c] hover:bg-[#faf8f3] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh now
          </button>
        </div>
      )}

      {connectionState === 'offline' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e0b4b0] bg-[#fceceb] px-4 py-2.5 text-sm text-[#9f2920]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            Offline. Availability may have changed.
          </span>
          {lastUpdatedAt && (
            <span className="text-xs">
              Last updated {formatColomboTimestamp(lastUpdatedAt.toISOString())}
            </span>
          )}
        </div>
      )}
    </>
  );
}
