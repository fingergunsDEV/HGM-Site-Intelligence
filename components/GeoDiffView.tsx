'use client';

import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Download,
  Bot,
  History,
  GitCompare,
  Plus,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { PageMetadata, CrawlSummary } from '@/types/site-intelligence';
import { generateLlmsTxt, generateLlmsFullTxt, evaluateGeoReadiness } from '@/lib/llms-generator';
import {
  buildSnapshotFromCrawl,
  useCrawlSnapshots,
  saveCrawlSnapshot,
  deleteCrawlSnapshot,
  diffSnapshots
} from '@/lib/snapshot-diff';

interface BotDirective {
  bot: string;
  vendor: string;
  purpose: string;
  status: 'allowed' | 'blocked' | 'partial';
  matchedRules: string[];
}

interface GeoDiffViewProps {
  pages: PageMetadata[];
  summary: CrawlSummary;
  baseUrl: string;
  onOpenAudit?: (page: PageMetadata) => void;
  onStartCrawl?: () => void;
  activeSubView?: string;
  onSubViewChange?: (view: string) => void;
}

export function GeoDiffView({
  pages,
  summary,
  baseUrl,
  onOpenAudit,
  onStartCrawl,
  activeSubView,
  onSubViewChange
}: GeoDiffViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<'geo' | 'diff'>('geo');
  const subTab: 'geo' | 'diff' =
    activeSubView === 'geo' || activeSubView === 'diff' ? activeSubView : internalSubTab;
  const setSubTab = (next: 'geo' | 'diff') => {
    setInternalSubTab(next);
    onSubViewChange?.(next);
  };
  const [llmsMode, setLlmsMode] = useState<'concise' | 'full'>('concise');
  const [copiedLlms, setCopiedLlms] = useState(false);

  // Robots AI crawler check state
  const [botDirectives, setBotDirectives] = useState<BotDirective[] | null>(null);
  const [robotsUrl, setRobotsUrl] = useState<string | null>(null);
  const [robotsFound, setRobotsFound] = useState<boolean>(false);
  const [isCheckingRobots, setIsCheckingRobots] = useState(false);
  const [robotsError, setRobotsError] = useState<string | null>(null);

  // Snapshots & Time Machine Diff state (SSR-safe via useSyncExternalStore)
  const snapshots = useCrawlSnapshots();
  const [selectedBaselineId, setSelectedBaselineId] = useState<string>('');
  const [compareTarget, setCompareTarget] = useState<string>('current');
  const [snapshotLabel, setSnapshotLabel] = useState('');

  const baselineId = useMemo(() => {
    if (selectedBaselineId && snapshots.some((s) => s.id === selectedBaselineId)) {
      return selectedBaselineId;
    }
    return snapshots[0]?.id || '';
  }, [selectedBaselineId, snapshots]);

  const geoReport = useMemo(() => evaluateGeoReadiness(pages), [pages]);

  const llmsContent = useMemo(() => {
    if (!pages.length) return '';
    return llmsMode === 'concise'
      ? generateLlmsTxt(pages, summary, baseUrl)
      : generateLlmsFullTxt(pages, summary, baseUrl);
  }, [pages, summary, baseUrl, llmsMode]);

  const currentLiveSnapshot = useMemo(() => {
    if (!pages.length) return null;
    return buildSnapshotFromCrawl(pages, summary, baseUrl, 'Current Live Crawl');
  }, [pages, summary, baseUrl]);

  const diffResult = useMemo(() => {
    const baseline = snapshots.find((s) => s.id === baselineId);
    if (!baseline) return null;
    const target =
      compareTarget === 'current'
        ? currentLiveSnapshot
        : snapshots.find((s) => s.id === compareTarget) || null;
    if (!target) return null;
    return diffSnapshots(baseline, target);
  }, [snapshots, baselineId, compareTarget, currentLiveSnapshot]);

  const handleCheckRobots = async () => {
    setIsCheckingRobots(true);
    setRobotsError(null);
    try {
      const res = await fetch('/api/aeo/robots-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRobotsError(data.error || 'Failed to inspect robots.txt');
      } else {
        setBotDirectives(data.directives || []);
        setRobotsUrl(data.robotsUrl || null);
        setRobotsFound(Boolean(data.found));
      }
    } catch (err: unknown) {
      setRobotsError(err instanceof Error ? err.message : 'Network error checking robots.txt');
    } finally {
      setIsCheckingRobots(false);
    }
  };

  const handleSaveSnapshot = () => {
    if (!pages.length) return;
    const snap = buildSnapshotFromCrawl(pages, summary, baseUrl, snapshotLabel.trim() || undefined);
    saveCrawlSnapshot(snap);
    setSelectedBaselineId(snap.id);
    setSnapshotLabel('');
  };

  const handleDeleteSnapshot = (id: string) => {
    const updated = deleteCrawlSnapshot(id);
    if (selectedBaselineId === id) {
      setSelectedBaselineId(updated[0]?.id || '');
    }
  };

  const handleCopyLlms = () => {
    navigator.clipboard.writeText(llmsContent);
    setCopiedLlms(true);
    setTimeout(() => setCopiedLlms(false), 2000);
  };

  const handleDownloadLlms = () => {
    const blob = new Blob([llmsContent], { type: 'text/plain; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = llmsMode === 'concise' ? 'llms.txt' : 'llms-full.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (pages.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-[#dadce0] p-10 text-center space-y-3">
        <Sparkles className="w-8 h-8 text-[#1a73e8] mx-auto" />
        <h2 className="text-base font-semibold text-[#202124]">AI Search Readiness &amp; Crawl Diff</h2>
        <p className="text-xs text-[#5f6368] max-w-md mx-auto leading-relaxed">
          Run a crawl first to generate llms.txt files, inspect AI crawler access rules, and compare historical crawl snapshots.
        </p>
        {onStartCrawl && (
          <button
            type="button"
            onClick={onStartCrawl}
            className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            Start Crawl Engine
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header + Segmented View Switcher */}
      <div className="bg-white rounded-lg border border-[#dadce0] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#202124]">
            AI Search (GEO) Studio &amp; Crawl Time Machine
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
            <span>GEO Score {geoReport.overallGeoScore}/100</span>
            <span aria-hidden="true">·</span>
            <span>{geoReport.ssrVisibilityPercent}% SSR crawlable</span>
            <span aria-hidden="true">·</span>
            <span>{snapshots.length} saved baseline snapshot{snapshots.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#f1f3f4] rounded-md">
          <button
            type="button"
            onClick={() => setSubTab('geo')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'geo' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>AI Search &amp; llms.txt</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('diff')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'diff' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Crawl Time Machine ({snapshots.length})</span>
          </button>
        </div>
      </div>

      {subTab === 'geo' ? (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1">
              <div className="text-xs text-[#5f6368]">Overall GEO Score</div>
              <div className="text-2xl font-semibold text-[#202124] font-mono tabular-nums">
                {geoReport.overallGeoScore}/100
              </div>
              <div className="text-[11px] text-[#5f6368]">{geoReport.highReadinessPages} high-citability pages</div>
            </div>
            <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1">
              <div className="text-xs text-[#5f6368]">SSR Text Visibility</div>
              <div className="text-2xl font-semibold text-[#202124] font-mono tabular-nums">
                {geoReport.ssrVisibilityPercent}%
              </div>
              <div className="text-[11px] text-[#5f6368]">Avg {geoReport.avgWordCount} words / page</div>
            </div>
            <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1">
              <div className="text-xs text-[#5f6368]">Entity sameAs Graph</div>
              <div className="text-2xl font-semibold text-[#202124] font-mono tabular-nums">
                {geoReport.entitySameAsPercent}%
              </div>
              <div className="text-[11px] text-[#5f6368]">Pages with disambiguated entities</div>
            </div>
            <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1">
              <div className="text-xs text-[#5f6368]">FAQ / Direct-Answer Coverage</div>
              <div className="text-2xl font-semibold text-[#202124] font-mono tabular-nums">
                {geoReport.faqCoveragePercent}%
              </div>
              <div className="text-[11px] text-[#5f6368]">FAQPage schema or Q&amp;A headings</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* llms.txt Synthesizer */}
            <div className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dadce0] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#202124]">Generated llms.txt Corpus</h3>
                  <p className="text-xs text-[#5f6368]">Deploy at domain root (/llms.txt) for AI agents and RAG pipelines.</p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#f1f3f4] rounded-md">
                  <button
                    type="button"
                    onClick={() => setLlmsMode('concise')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      llmsMode === 'concise' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368]'
                    }`}
                  >
                    llms.txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setLlmsMode('full')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                      llmsMode === 'full' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368]'
                    }`}
                  >
                    llms-full.txt
                  </button>
                </div>
              </div>

              <div className="bg-[#202124] rounded-md p-4 max-h-80 overflow-y-auto font-mono text-[11px] text-[#e8eaed] leading-relaxed whitespace-pre-wrap">
                {llmsContent}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLlms}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  {copiedLlms ? <Check className="w-3.5 h-3.5 text-[#137333]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLlms ? 'Copied' : `Copy ${llmsMode === 'concise' ? 'llms.txt' : 'llms-full.txt'}`}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadLlms}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download File</span>
                </button>
              </div>
            </div>

            {/* Live AI Bot Policy Check */}
            <div className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dadce0] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#202124]">Live AI Crawler Access Policy</h3>
                  <p className="text-xs text-[#5f6368]">Inspect live robots.txt directives for OpenAI, Anthropic, Perplexity &amp; Google.</p>
                </div>
                <button
                  type="button"
                  onClick={handleCheckRobots}
                  disabled={isCheckingRobots}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingRobots ? 'animate-spin' : ''}`} />
                  <span>{isCheckingRobots ? 'Checking...' : 'Check Live robots.txt'}</span>
                </button>
              </div>

              {robotsError && (
                <div className="p-3 bg-[#fce8e6] border border-[#fad2cf] rounded text-xs text-[#c5221f]">
                  {robotsError}
                </div>
              )}

              {botDirectives ? (
                <div className="space-y-2">
                  <div className="text-[11px] text-[#5f6368] font-mono">
                    Source: {robotsUrl} · {robotsFound ? 'robots.txt found' : 'No robots.txt (defaults to allowed)'}
                  </div>
                  <div className="divide-y divide-[#dadce0] border border-[#dadce0] rounded-md">
                    {botDirectives.map((d) => (
                      <div key={d.bot} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-medium text-[#202124]">
                            {d.bot} <span className="text-[#5f6368] font-normal">· {d.vendor}</span>
                          </div>
                          <div className="text-[11px] text-[#5f6368]">{d.purpose}</div>
                        </div>
                        <span
                          className={`text-xs font-medium shrink-0 ${
                            d.status === 'allowed'
                              ? 'text-[#137333]'
                              : d.status === 'blocked'
                              ? 'text-[#c5221f]'
                              : 'text-[#b06000]'
                          }`}
                        >
                          {d.status === 'allowed' ? 'Allowed' : d.status === 'blocked' ? 'Blocked' : 'Partial'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 bg-[#f8fafd] border border-[#dadce0] rounded-md text-center text-xs text-[#5f6368]">
                  Click &ldquo;Check Live robots.txt&rdquo; to verify whether AI search crawlers (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot) can index {baseUrl}.
                </div>
              )}
            </div>
          </div>

          {/* At-Risk GEO Pages */}
          {geoReport.atRiskPages.length > 0 && (
            <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#dadce0]">
                <h3 className="text-sm font-semibold text-[#202124]">Pages Needing GEO / Answer-Engine Hardening</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8fafd] border-b border-[#dadce0] text-[#5f6368]">
                    <tr>
                      <th className="px-4 py-2.5">Page URL</th>
                      <th className="px-4 py-2.5 text-right">AEO Score</th>
                      <th className="px-4 py-2.5">Missing Readiness Signals</th>
                      <th className="px-4 py-2.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dadce0]">
                    {geoReport.atRiskPages.map((item) => {
                      const matched = pages.find((p) => p.url === item.url);
                      return (
                        <tr key={item.url} className="hover:bg-[#f8fafd]">
                          <td className="px-4 py-2.5 font-mono text-[#202124] truncate max-w-[260px]">{item.url}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#b06000] font-medium">
                            {item.aeoScore}/100
                          </td>
                          <td className="px-4 py-2.5 text-[#5f6368]">{item.reasons.join(' · ')}</td>
                          <td className="px-4 py-2.5 text-right">
                            {matched && onOpenAudit && (
                              <button
                                type="button"
                                onClick={() => onOpenAudit(matched)}
                                className="text-[#1a73e8] hover:underline font-medium cursor-pointer whitespace-nowrap"
                              >
                                Inspect Page
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* CRAWL TIME MACHINE (BEFORE / AFTER DIFF) */
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#dadce0] pb-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#202124] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#1a73e8]" />
                  <span>Save Baseline Snapshot</span>
                </h3>
                <p className="text-xs text-[#5f6368]">
                  Capture the current crawl state before applying fixes or deploying changes to compare deltas side-by-side.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="Optional label (e.g. Pre-Fix Baseline)"
                  className="px-3 py-2 border border-[#dadce0] rounded-md text-xs text-[#202124] w-56 focus:outline-none focus:border-[#1a73e8]"
                />
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save Snapshot</span>
                </button>
              </div>
            </div>

            {snapshots.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5f6368] bg-[#f8fafd] rounded-md border border-[#dadce0]">
                No saved snapshots yet. Click &ldquo;Save Snapshot&rdquo; above, then run Auto-Fix or re-crawl to inspect exact before/after diffs.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-[#3c4043]">Baseline (Before)</span>
                  <select
                    value={baselineId}
                    onChange={(e) => setSelectedBaselineId(e.target.value)}
                    className="w-full px-3 py-2 border border-[#dadce0] rounded-md bg-white text-[#202124]"
                  >
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.totalPages} pages · Score {s.avgHealthScore}/100)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-[#3c4043]">Compare Against (After)</span>
                  <select
                    value={compareTarget}
                    onChange={(e) => setCompareTarget(e.target.value)}
                    className="w-full px-3 py-2 border border-[#dadce0] rounded-md bg-white text-[#202124]"
                  >
                    <option value="current">Current Live Crawl ({pages.length} pages)</option>
                    {snapshots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.totalPages} pages · Score {s.avgHealthScore}/100)
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>

          {diffResult && (
            <div className="space-y-4">
              {/* Delta Summary */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="bg-white rounded-lg border border-[#dadce0] p-3.5">
                  <div className="text-[11px] text-[#5f6368]">Health Score Delta</div>
                  <div className={`text-xl font-semibold font-mono tabular-nums flex items-center gap-1 mt-1 ${
                    diffResult.healthScoreDelta > 0 ? 'text-[#137333]' : diffResult.healthScoreDelta < 0 ? 'text-[#c5221f]' : 'text-[#202124]'
                  }`}>
                    {diffResult.healthScoreDelta > 0 && <ArrowUpRight className="w-4 h-4" />}
                    {diffResult.healthScoreDelta < 0 && <ArrowDownRight className="w-4 h-4" />}
                    <span>{diffResult.healthScoreDelta > 0 ? `+${diffResult.healthScoreDelta}` : diffResult.healthScoreDelta} pts</span>
                  </div>
                </div>
                <div className="bg-white rounded-lg border border-[#dadce0] p-3.5">
                  <div className="text-[11px] text-[#5f6368]">Critical Issues Delta</div>
                  <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                    diffResult.criticalIssuesDelta < 0 ? 'text-[#137333]' : diffResult.criticalIssuesDelta > 0 ? 'text-[#c5221f]' : 'text-[#202124]'
                  }`}>
                    {diffResult.criticalIssuesDelta > 0 ? `+${diffResult.criticalIssuesDelta}` : diffResult.criticalIssuesDelta}
                  </div>
                </div>
                <div className="bg-white rounded-lg border border-[#dadce0] p-3.5">
                  <div className="text-[11px] text-[#5f6368]">Improved Pages</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-[#137333] mt-1">{diffResult.improvedCount}</div>
                </div>
                <div className="bg-white rounded-lg border border-[#dadce0] p-3.5">
                  <div className="text-[11px] text-[#5f6368]">Regressed Pages</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-[#c5221f] mt-1">{diffResult.regressedCount}</div>
                </div>
                <div className="bg-white rounded-lg border border-[#dadce0] p-3.5">
                  <div className="text-[11px] text-[#5f6368]">Added / Removed</div>
                  <div className="text-xl font-semibold font-mono tabular-nums text-[#202124] mt-1">
                    +{diffResult.addedCount} / -{diffResult.removedCount}
                  </div>
                </div>
              </div>

              {/* Page-by-Page Diff Table */}
              <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
                <div className="px-5 py-3 border-b border-[#dadce0] flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#202124]">
                    Comparing {diffResult.baselineLabel} -&gt; {diffResult.currentLabel}
                  </span>
                  <span className="text-[#5f6368] font-mono tabular-nums">{diffResult.changes.length} URLs compared</span>
                </div>
                <div className="overflow-x-auto max-h-[420px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8fafd] border-b border-[#dadce0] text-[#5f6368] sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">Change</th>
                        <th className="px-4 py-2.5">URL</th>
                        <th className="px-4 py-2.5 text-right">Score Delta</th>
                        <th className="px-4 py-2.5">Detected Changes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dadce0]">
                      {diffResult.changes.map((c) => {
                        const scoreBefore = c.before?.healthScore ?? null;
                        const scoreAfter = c.after?.healthScore ?? null;
                        return (
                          <tr key={c.url} className="hover:bg-[#f8fafd]">
                            <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                              <span
                                className={
                                  c.changeType === 'improved' || c.changeType === 'added'
                                    ? 'text-[#137333]'
                                    : c.changeType === 'regressed' || c.changeType === 'removed'
                                    ? 'text-[#c5221f]'
                                    : c.changeType === 'modified'
                                    ? 'text-[#b06000]'
                                    : 'text-[#5f6368]'
                                }
                              >
                                {c.changeType === 'regressed' && <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />}
                                {c.changeType === 'improved' && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />}
                                {c.changeType.charAt(0).toUpperCase() + c.changeType.slice(1)}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[#202124] truncate max-w-[260px]">{c.url}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              {scoreBefore !== null && scoreAfter !== null
                                ? `${scoreBefore} -> ${scoreAfter}`
                                : scoreAfter !== null
                                ? `${scoreAfter}`
                                : 'Removed'}
                            </td>
                            <td className="px-4 py-2.5 text-[#5f6368]">{c.deltas.join(' · ')}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Saved Snapshots Manager */}
          {snapshots.length > 0 && (
            <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#dadce0] text-xs font-semibold text-[#202124]">
                Saved Crawl Snapshots
              </div>
              <div className="divide-y divide-[#dadce0]">
                {snapshots.map((snap) => (
                  <div key={snap.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-medium text-[#202124]">{snap.label}</span>
                      <span className="text-[#5f6368] ml-2 font-mono tabular-nums">
                        {snap.totalPages} pages · {snap.avgHealthScore}/100 · {new Date(snap.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSnapshot(snap.id)}
                      className="inline-flex items-center gap-1 text-[#c5221f] hover:bg-[#fce8e6] px-2.5 py-1 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
