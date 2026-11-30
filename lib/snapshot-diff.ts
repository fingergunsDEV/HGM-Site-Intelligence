import { useSyncExternalStore } from 'react';
import {
  PageMetadata,
  CrawlSummary,
  CrawlSnapshot,
  CrawlSnapshotPage,
  CrawlDiffResult,
  PageDiffChange
} from '@/types/site-intelligence';

const SNAPSHOT_STORAGE_KEY = 'site_intel_crawl_snapshots_v1';
const MAX_SNAPSHOTS = 12;
const SERVER_EMPTY_SNAPSHOTS: CrawlSnapshot[] = [];

let snapshotListeners: Array<() => void> = [];
let cachedSnapshotsRaw: string | null | undefined = undefined;
let cachedSnapshotsList: CrawlSnapshot[] = SERVER_EMPTY_SNAPSHOTS;

function subscribeSnapshots(callback: () => void) {
  snapshotListeners.push(callback);
  return () => {
    snapshotListeners = snapshotListeners.filter((l) => l !== callback);
  };
}

function notifySnapshotsChanged() {
  cachedSnapshotsRaw = undefined;
  snapshotListeners.forEach((l) => {
    try {
      l();
    } catch {
      // Ignore listener errors
    }
  });
}

function getSnapshotsStore(): CrawlSnapshot[] {
  if (typeof window === 'undefined') return SERVER_EMPTY_SNAPSHOTS;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (raw !== cachedSnapshotsRaw) {
      cachedSnapshotsRaw = raw;
      if (!raw) {
        cachedSnapshotsList = SERVER_EMPTY_SNAPSHOTS;
      } else {
        const parsed = JSON.parse(raw);
        cachedSnapshotsList = Array.isArray(parsed) ? parsed : SERVER_EMPTY_SNAPSHOTS;
      }
    }
    return cachedSnapshotsList;
  } catch {
    return SERVER_EMPTY_SNAPSHOTS;
  }
}

function getServerSnapshotsStore(): CrawlSnapshot[] {
  return SERVER_EMPTY_SNAPSHOTS;
}

export function useCrawlSnapshots(): CrawlSnapshot[] {
  return useSyncExternalStore(
    subscribeSnapshots,
    getSnapshotsStore,
    getServerSnapshotsStore
  );
}

export function buildSnapshotFromCrawl(
  pages: PageMetadata[],
  summary: CrawlSummary,
  baseUrl: string,
  label?: string
): CrawlSnapshot {
  const compactPages: CrawlSnapshotPage[] = pages.map((p) => ({
    url: p.url,
    statusCode: p.statusCode || 200,
    title: p.title || '',
    metaDescription: p.metaDescription || '',
    canonicalUrl: p.canonicalUrl || '',
    h1: p.h1 || [],
    wordCount: p.wordCount || 0,
    inlinksCount: p.inlinksCount || 0,
    issuesCount: p.issues?.length || 0,
    criticalCount: p.issues?.filter((i) => i.type === 'critical').length || 0,
    healthScore: p.comprehensiveScore ?? p.healthScore ?? 80,
    schemaValid: Boolean(p.schemaValid)
  }));

  const avgScore =
    summary.avgComprehensiveScore ??
    summary.avgHealthScore ??
    (compactPages.length
      ? Math.round(compactPages.reduce((acc, p) => acc + p.healthScore, 0) / compactPages.length)
      : 0);

  return {
    id: `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label: label || `${new URL(baseUrl || 'https://example.com').hostname} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    baseUrl,
    createdAt: new Date().toISOString(),
    totalPages: compactPages.length,
    avgHealthScore: avgScore,
    criticalIssuesCount: summary.criticalIssuesCount || compactPages.reduce((acc, p) => acc + p.criticalCount, 0),
    warningIssuesCount: summary.warningIssuesCount || 0,
    pages: compactPages
  };
}

export function listCrawlSnapshots(): CrawlSnapshot[] {
  return getSnapshotsStore();
}

export function saveCrawlSnapshot(snapshot: CrawlSnapshot): CrawlSnapshot[] {
  if (typeof window === 'undefined') return [];
  const existing = listCrawlSnapshots().filter((s) => s.id !== snapshot.id);
  const next = [snapshot, ...existing].slice(0, MAX_SNAPSHOTS);
  try {
    window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  notifySnapshotsChanged();
  return next;
}

export function deleteCrawlSnapshot(snapshotId: string): CrawlSnapshot[] {
  if (typeof window === 'undefined') return [];
  const next = listCrawlSnapshots().filter((s) => s.id !== snapshotId);
  try {
    window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  notifySnapshotsChanged();
  return next;
}

export function diffSnapshots(baseline: CrawlSnapshot, current: CrawlSnapshot): CrawlDiffResult {
  const baselineMap = new Map<string, CrawlSnapshotPage>();
  baseline.pages.forEach((p) => baselineMap.set(p.url, p));

  const currentMap = new Map<string, CrawlSnapshotPage>();
  current.pages.forEach((p) => currentMap.set(p.url, p));

  const allUrls = new Set<string>([...baselineMap.keys(), ...currentMap.keys()]);
  const changes: PageDiffChange[] = [];

  let addedCount = 0;
  let removedCount = 0;
  let regressedCount = 0;
  let improvedCount = 0;

  allUrls.forEach((url) => {
    const before = baselineMap.get(url);
    const after = currentMap.get(url);

    if (!before && after) {
      addedCount++;
      changes.push({
        url,
        changeType: 'added',
        deltas: [`New page discovered (${after.statusCode}, ${after.wordCount} words)`],
        after
      });
      return;
    }

    if (before && !after) {
      removedCount++;
      changes.push({
        url,
        changeType: 'removed',
        deltas: ['URL no longer present in crawl'],
        before
      });
      return;
    }

    if (!before || !after) return;

    const deltas: string[] = [];
    let scoreDelta = after.healthScore - before.healthScore;

    if (before.statusCode !== after.statusCode) {
      deltas.push(`Status ${before.statusCode} -> ${after.statusCode}`);
      if (after.statusCode >= 400 && before.statusCode < 400) scoreDelta -= 15;
    }
    if (before.title !== after.title) {
      deltas.push('Title tag modified');
    }
    if (before.canonicalUrl !== after.canonicalUrl) {
      deltas.push(after.canonicalUrl ? 'Canonical URL changed' : 'Canonical URL removed');
    }
    if ((before.h1?.[0] || '') !== (after.h1?.[0] || '')) {
      deltas.push('Primary H1 changed');
    }
    if (before.schemaValid !== after.schemaValid) {
      deltas.push(after.schemaValid ? 'JSON-LD Schema fixed' : 'JSON-LD Schema broke');
    }
    if (after.criticalCount !== before.criticalCount) {
      const diffCrit = after.criticalCount - before.criticalCount;
      deltas.push(`Critical issues ${diffCrit > 0 ? `+${diffCrit}` : diffCrit}`);
    }
    if (Math.abs(after.wordCount - before.wordCount) >= 50) {
      const diffWords = after.wordCount - before.wordCount;
      deltas.push(`Word count ${diffWords > 0 ? `+${diffWords}` : diffWords}`);
    }
    if (before.inlinksCount > 0 && after.inlinksCount === 0) {
      deltas.push('Became orphan page (0 inlinks)');
    }

    let changeType: PageDiffChange['changeType'] = 'unchanged';
    if (deltas.length > 0 || scoreDelta !== 0) {
      if (scoreDelta <= -3 || after.criticalCount > before.criticalCount || (after.statusCode >= 400 && before.statusCode < 400)) {
        changeType = 'regressed';
        regressedCount++;
      } else if (scoreDelta >= 3 || after.criticalCount < before.criticalCount || (!before.schemaValid && after.schemaValid)) {
        changeType = 'improved';
        improvedCount++;
      } else {
        changeType = 'modified';
      }
    }

    changes.push({
      url,
      changeType,
      deltas: deltas.length > 0 ? deltas : ['No structural changes'],
      before,
      after
    });
  });

  // Sort regressions and removals first
  const priority: Record<PageDiffChange['changeType'], number> = {
    regressed: 0,
    removed: 1,
    added: 2,
    modified: 3,
    improved: 4,
    unchanged: 5
  };
  changes.sort((a, b) => priority[a.changeType] - priority[b.changeType]);

  return {
    baselineLabel: baseline.label,
    currentLabel: current.label,
    healthScoreDelta: current.avgHealthScore - baseline.avgHealthScore,
    criticalIssuesDelta: current.criticalIssuesCount - baseline.criticalIssuesCount,
    pagesCountDelta: current.totalPages - baseline.totalPages,
    addedCount,
    removedCount,
    regressedCount,
    improvedCount,
    changes
  };
}
