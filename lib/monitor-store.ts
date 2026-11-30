import { useSyncExternalStore } from 'react';

export interface WatchedSiteItem {
  id: string;
  url: string;
  label: string;
  cadence: 'weekly' | 'biweekly' | 'monthly';
  addedAt: string;
  lastCheckedAt?: string;
  lastStatusCode?: number;
  lastResponseTimeMs?: number;
  lastSchemaCount?: number;
  lastTitle?: string;
  lastAlerts: string[];
  baselineTitle?: string;
  baselineSchemaCount?: number;
}

const WATCHLIST_KEY = 'site_intelligence_watchlist_v1';
const EMPTY_WATCHLIST: WatchedSiteItem[] = [];

let listeners: Array<() => void> = [];
let cachedRaw: string | null | undefined = undefined;
let cachedList: WatchedSiteItem[] = EMPTY_WATCHLIST;

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeWatchlist(cb: () => void) {
  listeners.push(cb);
  return () => {
    listeners = listeners.filter((l) => l !== cb);
  };
}

export function getWatchlistSnapshot(): WatchedSiteItem[] {
  if (typeof window === 'undefined') return EMPTY_WATCHLIST;
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      if (!raw) {
        cachedList = EMPTY_WATCHLIST;
      } else {
        const parsed = JSON.parse(raw);
        cachedList = Array.isArray(parsed) ? parsed : EMPTY_WATCHLIST;
      }
    }
    return cachedList;
  } catch {
    return EMPTY_WATCHLIST;
  }
}

export function getServerWatchlistSnapshot(): WatchedSiteItem[] {
  return EMPTY_WATCHLIST;
}

export function useWatchlist(): WatchedSiteItem[] {
  return useSyncExternalStore(
    subscribeWatchlist,
    getWatchlistSnapshot,
    getServerWatchlistSnapshot
  );
}

function saveWatchlist(list: WatchedSiteItem[]) {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(list);
    localStorage.setItem(WATCHLIST_KEY, json);
    cachedRaw = json;
    cachedList = list;
  } catch {}
  notify();
}

export function addWatchedUrl(
  url: string,
  label?: string,
  cadence: 'weekly' | 'biweekly' | 'monthly' = 'weekly'
): WatchedSiteItem[] {
  const cleanUrl = url.trim();
  const list = [...getWatchlistSnapshot()];
  const existingIdx = list.findIndex((item) => item.url === cleanUrl);
  const item: WatchedSiteItem = {
    id: `watch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    url: cleanUrl,
    label: label?.trim() || cleanUrl.replace(/^https?:\/\//, '').slice(0, 48),
    cadence,
    addedAt: new Date().toISOString(),
    lastAlerts: []
  };
  if (existingIdx >= 0) {
    list[existingIdx] = { ...list[existingIdx], cadence, label: item.label };
  } else {
    list.unshift(item);
  }
  const trimmed = list.slice(0, 25);
  saveWatchlist(trimmed);
  return trimmed;
}

export function removeWatchedUrl(id: string): WatchedSiteItem[] {
  const filtered = getWatchlistSnapshot().filter((i) => i.id !== id);
  saveWatchlist(filtered);
  return filtered;
}

export function updateWatchlistCheckResults(
  results: {
    url: string;
    statusCode: number;
    responseTimeMs: number;
    schemaCount: number;
    title: string;
    alerts: string[];
    checkedAt: string;
  }[]
): WatchedSiteItem[] {
  const byUrl = new Map(results.map((r) => [r.url, r]));
  const updated = getWatchlistSnapshot().map((item) => {
    const r = byUrl.get(item.url);
    if (!r) return item;
    return {
      ...item,
      lastCheckedAt: r.checkedAt,
      lastStatusCode: r.statusCode,
      lastResponseTimeMs: r.responseTimeMs,
      lastSchemaCount: r.schemaCount,
      lastTitle: r.title || item.lastTitle,
      lastAlerts: r.alerts,
      baselineTitle: item.baselineTitle || r.title || undefined,
      baselineSchemaCount:
        item.baselineSchemaCount !== undefined ? item.baselineSchemaCount : r.schemaCount
    };
  });
  saveWatchlist(updated);
  return updated;
}
