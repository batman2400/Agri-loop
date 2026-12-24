'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from './api';
import { getSupabaseBrowserClient } from './supabase';

export type LiveConnectionState = 'live' | 'paused' | 'offline';

export interface UseLiveRefreshOptions {
  /** Subscribe to public catalog_revisions signals (optionally scoped to an areaKey or null for all areas). */
  watchCatalog?: boolean;
  areaKey?: string | null;
  /** Subscribe to authenticated personal inbox_revisions signals. */
  watchInbox?: boolean;
  /** Auth token & acting org context used to isolate requests and tear down stale listeners. */
  token?: string | null;
  supabaseAuthId?: string | null;
  actingOrganizationId?: string | null;
  /** Async callback that re-reads the view from NestJS. */
  onRefresh: () => Promise<void>;
}

export interface LiveRefreshStatus {
  connectionState: LiveConnectionState;
  isOffline: boolean;
  lastUpdatedAt: Date | null;
  refreshing: boolean;
  manualRefresh: () => Promise<void>;
}

function decodeJwtSubject(token: string | null | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown };
    return typeof json.sub === 'string' ? json.sub : null;
  } catch {
    return null;
  }
}

/**
 * Implements the P13 Live Update Contract (docs/02-technical-requirements.md, docs/05-ui-ux.md):
 * - Subscribes to Supabase Realtime Postgres Changes (`catalog_revisions`, `inbox_revisions`) when configured,
 *   or to NestJS `/api/v1/revisions/stream` SSE in local/demo Postgres-only environments.
 * - Combines rapid signals (~250ms debounce) into one server re-read.
 * - Discards out-of-order responses and responses from a previous account or organization context.
 * - Refreshes active views every 60s while connected; falls back to 30s polling when live stream drops.
 * - Disables live mode and surfaces offline state when `navigator.onLine === false`.
 */
export function useLiveRefresh({
  watchCatalog = false,
  areaKey = null,
  watchInbox = false,
  token = null,
  supabaseAuthId = null,
  actingOrganizationId = null,
  onRefresh,
}: UseLiveRefreshOptions): LiveRefreshStatus {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('live');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const identityKey = `${token ?? 'anon'}::${actingOrganizationId ?? 'personal'}`;
  const identityRef = useRef(identityKey);
  identityRef.current = identityKey;

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const requestSeqRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelConnectedRef = useRef(false);

  const runGuardedRefresh = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setConnectionState('offline');
      return;
    }
    const expectedIdentity = identityRef.current;
    const seq = ++requestSeqRef.current;
    setRefreshing(true);
    try {
      await onRefreshRef.current();
      if (identityRef.current !== expectedIdentity || seq !== requestSeqRef.current) {
        return; // Discard stale or previous-account response
      }
      setLastUpdatedAt(new Date());
      if (channelConnectedRef.current) {
        setConnectionState('live');
      }
    } catch {
      if (identityRef.current === expectedIdentity && seq === requestSeqRef.current) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnectionState('offline');
        } else if (!channelConnectedRef.current) {
          setConnectionState('paused');
        }
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setRefreshing(false);
      }
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void runGuardedRefresh();
    }, 220);
  }, [runGuardedRefresh]);

  useEffect(() => {
    if (!watchCatalog && !watchInbox) return;

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let activeAbort: AbortController | null = null;
    let backoffMs = 1500;

    const supabase = getSupabaseBrowserClient();
    const resolvedAuthId = supabaseAuthId ?? decodeJwtSubject(token);

    // Path A: Live Supabase Realtime Postgres Changes
    if (supabase) {
      const channelName = `agriloop-${watchCatalog ? 'cat' : ''}-${watchInbox ? 'inb' : ''}-${Math.random().toString(36).slice(2, 8)}`;
      const channel = supabase.channel(channelName);

      if (watchCatalog) {
        channel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'catalog_revisions',
            ...(areaKey ? { filter: `area_key=eq.${areaKey}` } : {}),
          },
          () => scheduleRefresh(),
        );
      }
      if (watchInbox && resolvedAuthId) {
        channel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'inbox_revisions',
            filter: `supabase_auth_id=eq.${resolvedAuthId}`,
          },
          () => scheduleRefresh(),
        );
      }

      channel.subscribe((status) => {
        if (cancelled) return;
        if (status === 'SUBSCRIBED') {
          channelConnectedRef.current = true;
          void runGuardedRefresh();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          channelConnectedRef.current = false;
          setConnectionState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'paused');
        }
      });

      return () => {
        cancelled = true;
        channelConnectedRef.current = false;
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        void supabase.removeChannel(channel);
      };
    }

    // Path B: Local/CI SSE stream backed by catalog_revisions & inbox_revisions
    const connectSse = async () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        channelConnectedRef.current = false;
        setConnectionState('offline');
        return;
      }

      const controller = new AbortController();
      activeAbort = controller;

      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch(`${API_BASE_URL}/api/v1/revisions/stream`, {
          headers,
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok || !res.body) {
          throw new Error(`Stream status ${res.status}`);
        }

        channelConnectedRef.current = true;
        backoffMs = 1500;
        void runGuardedRefresh();

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((line) => line.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const evt = JSON.parse(dataLine.slice(6)) as {
                type?: string;
                areaKey?: string;
              };
              if (
                watchCatalog &&
                evt.type === 'catalog_revisions' &&
                (!areaKey || evt.areaKey === areaKey)
              ) {
                scheduleRefresh();
              } else if (watchInbox && evt.type === 'inbox_revisions') {
                scheduleRefresh();
              }
            } catch {
              // ignore malformed keepalive frame
            }
          }
        }

        // Normal serverless 55s rollover reconnects immediately without warning
        if (!cancelled) {
          reconnectTimer = setTimeout(() => void connectSse(), 300);
        }
      } catch {
        if (cancelled) return;
        channelConnectedRef.current = false;
        setConnectionState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'paused');
        const delay = Math.min(30_000, backoffMs);
        backoffMs = Math.min(30_000, backoffMs * 2);
        reconnectTimer = setTimeout(() => void connectSse(), delay);
      }
    };

    void connectSse();

    return () => {
      cancelled = true;
      channelConnectedRef.current = false;
      activeAbort?.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [
    watchCatalog,
    areaKey,
    watchInbox,
    token,
    supabaseAuthId,
    actingOrganizationId,
    runGuardedRefresh,
    scheduleRefresh,
  ]);

  // Periodic recovery refresh: 60s when live, 30s fallback polling when paused
  useEffect(() => {
    if (!watchCatalog && !watchInbox) return;
    if (connectionState === 'offline') return;

    const intervalMs = connectionState === 'paused' ? 30_000 : 60_000;
    const id = setInterval(() => {
      void runGuardedRefresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [watchCatalog, watchInbox, connectionState, runGuardedRefresh]);

  // Tab visibility & browser online/offline transitions
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runGuardedRefresh();
      }
    };
    const handleOffline = () => {
      setConnectionState('offline');
    };
    const handleOnline = () => {
      void runGuardedRefresh();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [runGuardedRefresh]);

  return {
    connectionState,
    isOffline: connectionState === 'offline',
    lastUpdatedAt,
    refreshing,
    manualRefresh: runGuardedRefresh,
  };
}
