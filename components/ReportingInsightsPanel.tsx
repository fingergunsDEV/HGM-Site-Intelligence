'use client';

import React, { useMemo, useState } from 'react';
import {
  Zap,
  Download,
  FileSpreadsheet,
  Eye,
  ArrowUpRight,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  Network,
  Sparkles,
  Gauge,
  Globe2,
  ShieldCheck,
  Search
} from 'lucide-react';
import { PageMetadata, CrawlSummary, AISuggestion } from '@/types/site-intelligence';
import { FixAllSummary, PageFixResult } from '@/lib/html-fixer';

interface ReportingInsightsPanelProps {
  pages: PageMetadata[];
  summary: CrawlSummary;
  suggestions: AISuggestion[];
  fixAllSummary: FixAllSummary | null;
  isFixing: boolean;
  fixProgress: number;
  currentFixingUrl?: string;
  onRunFixAll: () => void;
  onInspectDiff: () => void;
  onDownloadZip: () => void;
  onDownloadCsv: () => void;
  onSelectPageAudit: (page: PageMetadata) => void;
  onSelectPageSchema: (page: PageMetadata) => void;
  onOpenAllPages: () => void;
  activeSubView?: string;
  onSubViewChange?: (view: string) => void;
}

interface CategoryInsight {
  key: string;
  label: string;
  detail: string;
  affectedBefore: number;
  fixedCount: number;
  remainingCount: number;
  passRatePct: number;
}

export function ReportingInsightsPanel({
  pages,
  summary,
  suggestions,
  fixAllSummary,
  isFixing,
  fixProgress,
  currentFixingUrl,
  onRunFixAll,
  onInspectDiff,
  onDownloadZip,
  onDownloadCsv,
  onSelectPageAudit,
  onSelectPageSchema,
  onOpenAllPages,
  activeSubView,
  onSubViewChange
}: ReportingInsightsPanelProps) {
  const [internalTableFilter, setInternalTableFilter] = useState<'priority' | 'improved' | 'advisories'>('priority');
  const tableFilter: 'priority' | 'improved' | 'advisories' =
    activeSubView === 'improved' || activeSubView === 'advisories' || activeSubView === 'priority'
      ? activeSubView
      : internalTableFilter;
  const setTableFilter = (next: 'priority' | 'improved' | 'advisories') => {
    setInternalTableFilter(next);
    onSubViewChange?.(next);
  };
  const [searchQuery, setSearchQuery] = useState('');

  const fixMap = useMemo(() => {
    const map = new Map<string, PageFixResult>();
    if (fixAllSummary?.pagesFixed) {
      for (const item of fixAllSummary.pagesFixed) {
        map.set(item.url, item);
      }
    }
    return map;
  }, [fixAllSummary]);

  const analytics = useMemo(() => {
    const total = pages.length;
    if (total === 0) {
      return null;
    }

    let criticalCount = 0;
    let warningCount = 0;
    let noticeCount = 0;
    let healthSum = 0;
    let seoSum = 0;
    let schemaSum = 0;
    let aeoSum = 0;
    let validSchemas = 0;
    let orphanPages = 0;
    let thinPages = 0;
    let totalInlinks = 0;

    let seoDefects = 0;
    let schemaDefects = 0;
    let headingDefects = 0;
    let imageDefects = 0;
    let linkDefects = 0;
    let aeoDefects = 0;

    for (const p of pages) {
      const issues = p.issues || [];
      criticalCount += issues.filter(i => i.type === 'critical').length;
      warningCount += issues.filter(i => i.type === 'warning').length;
      noticeCount += issues.filter(i => i.type === 'notice').length;

      healthSum += p.comprehensiveScore ?? p.healthScore ?? 75;
      seoSum += p.seoScore ?? 75;
      schemaSum += p.schemaScore ?? (p.schemaValid ? 90 : 45);
      aeoSum += p.aeoScore ?? 65;

      if (p.schemaValid) validSchemas += 1;
      if ((p.inlinksCount || 0) === 0) orphanPages += 1;
      if ((p.wordCount || 0) > 0 && (p.wordCount || 0) < 250) thinPages += 1;
      totalInlinks += p.inlinksCount || 0;

      const hasCat = (cat: string) => issues.some(i => i.category === cat);
      if (hasCat('SEO') || !p.title || !p.metaDescription || !p.canonicalUrl) seoDefects += 1;
      if (hasCat('Schema') || !p.schemaValid) schemaDefects += 1;
      if (!p.h1 || p.h1.length !== 1 || issues.some(i => i.code.includes('H1'))) headingDefects += 1;
      if ((p.imagesWithoutAlt || 0) > 0 || hasCat('Accessibility')) imageDefects += 1;
      if ((p.inlinksCount || 0) === 0 || issues.some(i => i.code.includes('NOFOLLOW') || i.code.includes('ORPHAN'))) linkDefects += 1;
      if (hasCat('AEO/GEO') || (p.aeoScore ?? 100) < 75) aeoDefects += 1;
    }

    const avgHealth = Math.round(healthSum / total);
    const avgSeo = Math.round(seoSum / total);
    const avgSchema = Math.round(schemaSum / total);
    const avgAeo = Math.round(aeoSum / total);
    const schemaPct = Math.round((validSchemas / total) * 100);

    // Compute per-category fixed vs remaining when fixAllSummary exists
    const countFixedMatching = (matcher: (fixText: string) => boolean) => {
      if (!fixAllSummary) return 0;
      let count = 0;
      for (const r of fixAllSummary.pagesFixed) {
        if (r.fixedIssues.some(matcher)) count += 1;
      }
      return count;
    };

    const seoFixed = countFixedMatching(t => /title|meta description|canonical|robots|opengraph|charset|viewport/i.test(t));
    const schemaFixed = countFixedMatching(t => /json-ld|schema|breadcrumb|sameas|@graph/i.test(t));
    const headingFixed = countFixedMatching(t => /h1|heading|lang|rtl/i.test(t));
    const imageFixed = countFixedMatching(t => /alt/i.test(t));
    const linkFixed = countFixedMatching(t => /nofollow|noopener|link/i.test(t));
    const aeoFixed = countFixedMatching(t => /max-snippet|robots|schema|faq/i.test(t));

    const categories: CategoryInsight[] = [
      {
        key: 'seo',
        label: 'Technical Metadata & Canonicals',
        detail: 'Title length (30–60 chars), meta descriptions, self-canonicals, OpenGraph, viewport',
        affectedBefore: fixAllSummary ? Math.max(seoDefects, seoFixed) : seoDefects,
        fixedCount: seoFixed,
        remainingCount: seoDefects,
        passRatePct: Math.round(((total - seoDefects) / total) * 100)
      },
      {
        key: 'schema',
        label: 'Schema.org @graph Synthesis',
        detail: 'Linked Organization / WebSite / WebPage / BreadcrumbList & page-type JSON-LD entities',
        affectedBefore: fixAllSummary ? Math.max(schemaDefects, schemaFixed) : schemaDefects,
        fixedCount: schemaFixed,
        remainingCount: schemaDefects,
        passRatePct: Math.round(((total - schemaDefects) / total) * 100)
      },
      {
        key: 'headings',
        label: 'Heading Hierarchy & Locale',
        detail: 'Single-H1 enforcement, empty heading cleanup, HTML lang & RTL dir attributes',
        affectedBefore: fixAllSummary ? Math.max(headingDefects, headingFixed) : headingDefects,
        fixedCount: headingFixed,
        remainingCount: headingDefects,
        passRatePct: Math.round(((total - headingDefects) / total) * 100)
      },
      {
        key: 'accessibility',
        label: 'Media & Image Accessibility',
        detail: 'Content vs. chrome separation and contextual ALT attribute injection',
        affectedBefore: fixAllSummary ? Math.max(imageDefects, imageFixed) : imageDefects,
        fixedCount: imageFixed,
        remainingCount: imageDefects,
        passRatePct: Math.round(((total - imageDefects) / total) * 100)
      },
      {
        key: 'links',
        label: 'Internal Link Hygiene',
        detail: 'Internal rel="nofollow" leak repair, noopener security, and orphan discovery',
        affectedBefore: fixAllSummary ? Math.max(linkDefects, linkFixed) : linkDefects,
        fixedCount: linkFixed,
        remainingCount: linkDefects,
        passRatePct: Math.round(((total - linkDefects) / total) * 100)
      },
      {
        key: 'aeo',
        label: 'AI Search & Snippet Directives',
        detail: 'max-snippet:-1, max-image-preview:large, max-video-preview:-1 & structured Q&A signals',
        affectedBefore: fixAllSummary ? Math.max(aeoDefects, aeoFixed) : aeoDefects,
        fixedCount: aeoFixed,
        remainingCount: aeoDefects,
        passRatePct: Math.round(((total - aeoDefects) / total) * 100)
      }
    ];

    const autoFixableTotal = pages.reduce((acc, p) => {
      const fixable = (p.issues || []).filter(i =>
        !i.code.startsWith('HTTP_') &&
        i.code !== 'ORPHAN_PAGE' &&
        i.code !== 'THIN_CONTENT'
      ).length;
      return acc + fixable;
    }, 0);

    const remainingAdvisories: Array<{ label: string; count: number; description: string }> = [];
    const httpErrorPages = pages.filter(p => (p.statusCode || 200) >= 400).length;
    if (httpErrorPages > 0) {
      remainingAdvisories.push({
        label: 'Server Status Errors (4xx / 5xx)',
        count: httpErrorPages,
        description: 'Requires server routing or redirect rules at origin.'
      });
    }
    if (orphanPages > 0) {
      remainingAdvisories.push({
        label: 'Zero-Inlink Orphan URLs',
        count: orphanPages,
        description: 'Add contextual internal links from pillar pages or navigation.'
      });
    }
    if (thinPages > 0) {
      remainingAdvisories.push({
        label: 'Thin Content (<250 words)',
        count: thinPages,
        description: 'Expand editorial depth beyond automated metadata repairs.'
      });
    }

    return {
      total,
      criticalCount,
      warningCount,
      noticeCount,
      totalIssues: criticalCount + warningCount + noticeCount,
      avgHealth,
      avgSeo,
      avgSchema,
      avgAeo,
      schemaPct,
      validSchemas,
      orphanPages,
      thinPages,
      totalInlinks,
      autoFixableTotal,
      categories,
      remainingAdvisories
    };
  }, [pages, fixAllSummary]);

  const prioritizedPages = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = pages.filter(p => {
      if (query && !p.url.toLowerCase().includes(query) && !(p.title || '').toLowerCase().includes(query)) {
        return false;
      }
      if (tableFilter === 'improved') {
        const res = fixMap.get(p.url);
        return Boolean(res && res.fixedIssues.length > 0);
      }
      if (tableFilter === 'advisories') {
        return (p.issues?.length || 0) > 0;
      }
      return true;
    });

    return [...filtered]
      .sort((a, b) => {
        if (tableFilter === 'improved') {
          const liftA = (fixMap.get(a.url)?.healthScoreAfter ?? 0) - (fixMap.get(a.url)?.healthScoreBefore ?? 0);
          const liftB = (fixMap.get(b.url)?.healthScoreAfter ?? 0) - (fixMap.get(b.url)?.healthScoreBefore ?? 0);
          return liftB - liftA;
        }
        const scoreA = a.comprehensiveScore ?? a.healthScore ?? 75;
        const scoreB = b.comprehensiveScore ?? b.healthScore ?? 75;
        if (scoreA !== scoreB) return scoreA - scoreB;
        return (b.issues?.length || 0) - (a.issues?.length || 0);
      })
      .slice(0, 12);
  }, [pages, tableFilter, searchQuery, fixMap]);

  if (!analytics) {
    return (
      <div className="bg-white rounded-lg border border-[#dadce0] p-8 text-center space-y-3">
        <div className="w-10 h-10 rounded-lg bg-[#f1f3f4] text-[#5f6368] flex items-center justify-center mx-auto">
          <Gauge className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-[#202124]">
          No Audit Insights Loaded Yet
        </h3>
        <p className="text-xs text-[#5f6368] max-w-md mx-auto">
          Enter a target domain or sitemap URL above and click Scan &amp; Fix All to crawl live pages, resolve technical defects automatically, and populate detailed reporting insights.
        </p>
      </div>
    );
  }

  const coveragePct = summary.totalPages > 0
    ? Math.min(100, Number(((pages.length / summary.totalPages) * 100).toFixed(1)))
    : 100;

  return (
    <div className="space-y-4">
      {/* Live Fix All Execution Bar */}
      {isFixing && (
        <div className="bg-white rounded-lg border border-[#1a73e8]/40 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#1a73e8] truncate max-w-xl">
              Applying automated HTML, schema, and accessibility repairs: {currentFixingUrl || 'Processing pages...'}
            </span>
            <span className="font-mono tabular-nums font-semibold text-[#1a73e8]">{fixProgress}%</span>
          </div>
          <div className="w-full h-1.5 bg-[#e8eaed] rounded-full overflow-hidden">
            <div className="h-full bg-[#1a73e8] transition-all duration-200" style={{ width: `${fixProgress}%` }} />
          </div>
        </div>
      )}

      {/* Executive Summary KPI Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#5f6368]">
            <span>Site Health Score</span>
            <Gauge className="w-4 h-4 text-[#1a73e8]" />
          </div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            {fixAllSummary ? (
              <>
                <span className="text-sm text-[#5f6368] line-through">{fixAllSummary.overallHealthScoreBefore}%</span>
                <span className="text-2xl font-semibold text-[#137333]">{fixAllSummary.overallHealthScoreAfter}%</span>
                {fixAllSummary.overallHealthScoreAfter > fixAllSummary.overallHealthScoreBefore && (
                  <span className="text-xs font-medium text-[#137333]">
                    +{fixAllSummary.overallHealthScoreAfter - fixAllSummary.overallHealthScoreBefore} pts
                  </span>
                )}
              </>
            ) : (
              <span className="text-2xl font-semibold text-[#202124]">{analytics.avgHealth}%</span>
            )}
          </div>
          <div className="text-[11px] text-[#5f6368] font-mono tabular-nums">
            SEO {analytics.avgSeo}% · AEO {analytics.avgAeo}% · {coveragePct}% sitemap coverage
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#5f6368]">
            <span>{fixAllSummary ? 'Defects Repaired' : 'Defects Detected'}</span>
            {fixAllSummary ? (
              <CheckCircle2 className="w-4 h-4 text-[#1e8e3e]" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#b06000]" />
            )}
          </div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            {fixAllSummary ? (
              <>
                <span className="text-2xl font-semibold text-[#137333]">{fixAllSummary.totalIssuesFixed}</span>
                <span className="text-xs text-[#5f6368]">fixes applied</span>
              </>
            ) : (
              <>
                <span className="text-2xl font-semibold text-[#202124]">{analytics.totalIssues}</span>
                <span className="text-xs text-[#5f6368]">
                  ({analytics.autoFixableTotal} auto-fixable)
                </span>
              </>
            )}
          </div>
          <div className="text-[11px] text-[#5f6368] font-mono tabular-nums">
            {analytics.criticalCount} critical · {analytics.warningCount} warnings remaining
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#5f6368]">
            <span>JSON-LD @graph Coverage</span>
            <FileCode2 className="w-4 h-4 text-[#1e8e3e]" />
          </div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#202124]">{analytics.schemaPct}%</span>
            <span className="text-xs text-[#5f6368]">
              {analytics.validSchemas}/{analytics.total} valid
            </span>
          </div>
          <div className="text-[11px] text-[#5f6368] font-mono tabular-nums">
            Avg schema quality {analytics.avgSchema}% · Breadcrumbs &amp; @graph
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#5f6368]">
            <span>Crawl &amp; Link Topology</span>
            <Network className="w-4 h-4 text-[#1a73e8]" />
          </div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#202124]">{analytics.totalInlinks}</span>
            <span className="text-xs text-[#5f6368]">
              {analytics.orphanPages} orphan{analytics.orphanPages === 1 ? '' : 's'}
            </span>
          </div>
          <div className="text-[11px] text-[#5f6368] font-mono tabular-nums">
            {summary.responseTimeMeasured && typeof summary.avgResponseTimeMs === 'number'
              ? `Avg latency ${summary.avgResponseTimeMs}ms`
              : 'Latency unmeasured'} · {suggestions.length} link opps
          </div>
        </div>
      </div>

      {/* Category Diagnostic Breakdown + Remaining Advisories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-lg border border-[#dadce0] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#dadce0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#202124]">
                Detailed Diagnostic Insights by Category
              </h3>
              <p className="text-xs text-[#5f6368]">
                Automated pass rates and remediation impact across all {analytics.total} audited pages
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!fixAllSummary ? (
                <button
                  type="button"
                  onClick={onRunFixAll}
                  disabled={isFixing}
                  className="px-3 py-1.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Fix All Now</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onInspectDiff}
                  className="px-3 py-1.5 bg-[#e8f0fe] hover:bg-[#d2e3fc] text-[#1967d2] rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Inspect HTML Diff</span>
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#eef1f4]">
            {analytics.categories.map((cat) => (
              <div key={cat.key} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#202124]">{cat.label}</span>
                  </div>
                  <p className="text-[11px] text-[#5f6368] mt-0.5">{cat.detail}</p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  {fixAllSummary && cat.fixedCount > 0 && (
                    <span className="text-xs font-mono tabular-nums font-medium text-[#137333]">
                      {cat.fixedCount} repaired
                    </span>
                  )}
                  <span className={`text-xs font-mono tabular-nums w-24 text-right ${
                    cat.remainingCount === 0 ? 'text-[#137333]' : 'text-[#b06000]'
                  }`}>
                    {cat.remainingCount === 0 ? '0 defects' : `${cat.remainingCount} page${cat.remainingCount === 1 ? '' : 's'}`}
                  </span>
                  <div className="w-28 flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-[#e8eaed] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          cat.passRatePct >= 85 ? 'bg-[#1e8e3e]' : cat.passRatePct >= 60 ? 'bg-[#ea8600]' : 'bg-[#d93025]'
                        }`}
                        style={{ width: `${cat.passRatePct}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#202124] w-9 text-right">
                      {cat.passRatePct}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Remediation Export & Non-Automatable Advisories */}
        <div className="lg:col-span-4 bg-white rounded-lg border border-[#dadce0] flex flex-col justify-between">
          <div className="p-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[#202124]">
                Actionable Insights &amp; Deliverables
              </h3>
              <p className="text-xs text-[#5f6368] mt-0.5">
                {fixAllSummary
                  ? `Generated ${fixAllSummary.totalPages} corrected HTML documents ready for deployment.`
                  : 'Run one-click remediation to repair tags, schemas, and export clean HTML.'}
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onRunFixAll}
                disabled={isFixing}
                className="w-full py-2.5 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{fixAllSummary ? 'Re-Run Fix All & Regenerate' : `Fix All ${analytics.autoFixableTotal} Issues Now`}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onDownloadZip}
                  className="py-2 px-3 bg-white hover:bg-[#f8fafd] text-[#202124] border border-[#dadce0] rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#1e8e3e]" />
                  <span>Clean HTML ZIP</span>
                </button>
                <button
                  type="button"
                  onClick={onDownloadCsv}
                  className="py-2 px-3 bg-white hover:bg-[#f8fafd] text-[#202124] border border-[#dadce0] rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#1a73e8]" />
                  <span>Insights CSV</span>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-[#eef1f4] space-y-2.5">
              <div className="text-xs font-medium text-[#202124]">
                Structural Advisories Requiring Source Context
              </div>
              {analytics.remainingAdvisories.length === 0 ? (
                <div className="p-3 rounded-md bg-[#e6f4ea]/60 border border-[#ceead6] text-xs text-[#137333] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>No structural origin, orphan, or thin-content bottlenecks detected in this batch.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {analytics.remainingAdvisories.map(item => (
                    <div key={item.label} className="p-2.5 rounded-md bg-[#f8fafd] border border-[#dadce0] space-y-0.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#202124]">{item.label}</span>
                        <span className="font-mono tabular-nums font-semibold text-[#b06000]">
                          {item.count}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5f6368]">{item.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[#eef1f4] bg-[#f8fafd] flex items-center justify-between text-[11px] text-[#5f6368]">
            <span>{pages.length} of {summary.totalPages || pages.length} discovered URLs</span>
            <button
              type="button"
              onClick={onOpenAllPages}
              className="text-[#1a73e8] hover:underline font-medium flex items-center gap-1 cursor-pointer"
            >
              <span>Full Inventory</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Priority Pages Diagnostic Table */}
      <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#dadce0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#202124]">
              Page-Level Diagnostic Report
            </h3>
            <p className="text-xs text-[#5f6368]">
              Lowest-scoring URLs and post-fix score improvements — click Inspect for live HTML diff &amp; SERP metrics
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#80868b] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter URL or title..."
                className="pl-8 pr-3 py-1.5 text-xs bg-[#f8fafd] border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] w-48"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-[#f1f3f4] rounded-md">
              <button
                type="button"
                onClick={() => setTableFilter('priority')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  tableFilter === 'priority' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Lowest Health
              </button>
              <button
                type="button"
                onClick={() => setTableFilter('improved')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  tableFilter === 'improved' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Most Improved
              </button>
              <button
                type="button"
                onClick={() => setTableFilter('advisories')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  tableFilter === 'advisories' ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                Has Advisories
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#dadce0] bg-[#f8fafd] text-[11px] font-medium text-[#5f6368]">
                <th className="py-2.5 px-4">Page URL &amp; Title</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Health Score</th>
                <th className="py-2.5 px-3 text-right">Issues / Fixed</th>
                <th className="py-2.5 px-3 text-right">Inlinks</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1f4] text-xs">
              {prioritizedPages.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-4 text-center text-[#5f6368]">
                    No pages match this filter.
                  </td>
                </tr>
              ) : (
                prioritizedPages.map((page) => {
                  const fixRes = fixMap.get(page.url);
                  const currentScore = page.comprehensiveScore ?? page.healthScore ?? 75;
                  const issueCount = page.issues?.length || 0;
                  const critCount = page.issues?.filter(i => i.type === 'critical').length || 0;
                  let pathname = page.url;
                  try {
                    pathname = new URL(page.url).pathname || '/';
                  } catch {}

                  return (
                    <tr key={page.url} className="hover:bg-[#f8fafd] transition-colors">
                      <td className="py-2.5 px-4 max-w-xs">
                        <div className="font-mono text-[11px] text-[#202124] truncate" title={page.url}>
                          {pathname}
                        </div>
                        <div className="text-[11px] text-[#5f6368] truncate" title={page.title}>
                          {page.title || 'Untitled page'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-[#5f6368] whitespace-nowrap">
                        {page.pageType || 'WebPage'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {fixRes ? (
                          <span>
                            <span className="text-[#5f6368] mr-1.5">{fixRes.healthScoreBefore}% →</span>
                            <span className={fixRes.healthScoreAfter >= 85 ? 'text-[#137333] font-semibold' : 'text-[#b06000] font-semibold'}>
                              {fixRes.healthScoreAfter}%
                            </span>
                          </span>
                        ) : (
                          <span className={currentScore >= 85 ? 'text-[#137333] font-semibold' : currentScore >= 65 ? 'text-[#b06000] font-semibold' : 'text-[#c5221f] font-semibold'}>
                            {currentScore}%
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {fixRes ? (
                          <span className="text-[#137333]">
                            {fixRes.fixedIssues.length} fixed · {issueCount} left
                          </span>
                        ) : (
                          <span className={critCount > 0 ? 'text-[#c5221f]' : issueCount > 0 ? 'text-[#b06000]' : 'text-[#137333]'}>
                            {issueCount} ({critCount} crit)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5f6368]">
                        {page.inlinksCount || 0}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectPageAudit(page)}
                            className="px-2 py-1 text-[11px] font-medium text-[#1a73e8] hover:bg-[#e8f0fe] rounded cursor-pointer"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectPageSchema(page)}
                            className="px-2 py-1 text-[11px] font-medium text-[#3c4043] hover:bg-[#f1f3f4] rounded cursor-pointer"
                          >
                            Schema
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
