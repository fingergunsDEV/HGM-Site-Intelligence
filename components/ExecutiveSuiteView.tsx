'use client';

import React, { useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  ShieldCheck,
  Activity,
  GitCompare,
  Plus,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Users,
  Laptop,
  ArrowRight,
  Clock,
  Lock,
  ExternalLink
} from 'lucide-react';
import { CrawlSummary, PageMetadata, AISuggestion } from '@/types/site-intelligence';
import { UserAccount, SeatPackageRequest } from '@/types/auth';
import {
  ANNUAL_LICENSE_PRICE,
  EXTRA_SEAT_ANNUAL_PRICE,
  LICENSE_TERM_DAYS,
  getLicenseStatus,
  activateAnnualLicense,
  reassignSeatToCurrentDevice,
  recordSeatPackageRequest,
  canUserExportData,
  isOwnerUser
} from '@/lib/auth-storage';
import { generateExecutiveDossierHtml } from '@/lib/executive-report';
import {
  useWatchlist,
  addWatchedUrl,
  removeWatchedUrl,
  updateWatchlistCheckResults,
  WatchedSiteItem
} from '@/lib/monitor-store';

interface RedirectHop {
  hop: number;
  url: string;
  status: number;
  location?: string;
}

interface PageBenchmark {
  role: 'target' | 'competitor';
  url: string;
  finalUrl: string;
  statusCode: number;
  responseTimeMs: number;
  redirectHops: RedirectHop[];
  title: string;
  titleLength: number;
  metaDescriptionLength: number;
  canonicalUrl: string;
  h1Text: string;
  h1Count: number;
  h2Count: number;
  h3Count: number;
  wordCount: number;
  listAndTableCount: number;
  hasFaq: boolean;
  hasOgTags: boolean;
  schemaTypes: string[];
  topKeywords: string[];
  headers: {
    cacheControl?: string;
    xRobotsTag?: string;
    hsts?: boolean;
    contentEncoding?: string;
  };
  error?: string;
}

interface CompareResponse {
  success: boolean;
  target: PageBenchmark;
  competitors: PageBenchmark[];
  gaps: {
    missingSchemaTypes: string[];
    missingTopicKeywords: string[];
    wordCountDelta: number;
    avgCompetitorWords: number;
  };
  error?: string;
}

interface ExecutiveSuiteViewProps {
  pages: PageMetadata[];
  summary: CrawlSummary;
  suggestions: AISuggestion[];
  baseUrl: string;
  user: UserAccount | null;
  onUpdateUser: (user: UserAccount) => void;
  onOpenSubscriptionModal: (reason?: 'copy' | 'export' | 'limit' | 'general') => void;
  onOpenAuthModal: () => void;
  onStartCrawl?: () => void;
  activeSubView?: string;
  onSubViewChange?: (view: string) => void;
}

type SuiteSubTab = 'reports' | 'watchlist' | 'compare' | 'license';

export function ExecutiveSuiteView({
  pages,
  summary,
  suggestions,
  baseUrl,
  user,
  onUpdateUser,
  onOpenSubscriptionModal,
  onOpenAuthModal,
  onStartCrawl,
  activeSubView,
  onSubViewChange
}: ExecutiveSuiteViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<SuiteSubTab>('reports');
  const subTab: SuiteSubTab =
    activeSubView === 'reports' || activeSubView === 'watchlist' || activeSubView === 'compare' || activeSubView === 'license'
      ? activeSubView
      : internalSubTab;
  const setSubTab = (next: SuiteSubTab) => {
    setInternalSubTab(next);
    onSubViewChange?.(next);
  };

  // Executive Report White-Label State
  const [orgName, setOrgName] = useState('Holistic Growth Intelligence');
  const [clientName, setClientName] = useState(() => baseUrl.replace(/^https?:\/\//, ''));
  const [preparedBy, setPreparedBy] = useState(user?.name || 'Technical SEO Lead');
  const [dossierFeedback, setDossierFeedback] = useState<string | null>(null);

  // Watchlist State
  const watchlist = useWatchlist();
  const [watchUrlInput, setWatchUrlInput] = useState(baseUrl);
  const [watchLabelInput, setWatchLabelInput] = useState('');
  const [watchCadence, setWatchCadence] = useState<'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [isCheckingWatchlist, setIsCheckingWatchlist] = useState(false);
  const [watchError, setWatchError] = useState<string | null>(null);

  // Competitor & Redirect Chain Lab State
  const [targetCompareUrl, setTargetCompareUrl] = useState(baseUrl);
  const [competitorUrl1, setCompetitorUrl1] = useState('');
  const [competitorUrl2, setCompetitorUrl2] = useState('');
  const [isComparing, setIsComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareResult, setCompareResult] = useState<CompareResponse | null>(null);

  // 1-Year License & Seat Fold-In Request State
  const [extraSeatsReq, setExtraSeatsReq] = useState(2);
  const [assigneeEmailsInput, setAssigneeEmailsInput] = useState('');
  const [seatRequestNotes, setSeatRequestNotes] = useState('');
  const [foldImmediately, setFoldImmediately] = useState(false);
  const [isSubmittingSeatReq, setIsSubmittingSeatReq] = useState(false);
  const [seatFeedback, setSeatFeedback] = useState<string | null>(null);

  const license = getLicenseStatus(user);
  const isOwner = isOwnerUser(user);
  const canExport = canUserExportData(user).allowed;

  const avgScore =
    summary.avgComprehensiveScore ||
    summary.avgHealthScore ||
    (pages.length
      ? Math.round(pages.reduce((a, p) => a + (p.comprehensiveScore ?? p.healthScore ?? 75), 0) / pages.length)
      : 0);

  const totalDiscovered = Math.max(pages.length, summary.totalPages || pages.length);
  const coveragePct = totalDiscovered > 0 ? ((pages.length / totalDiscovered) * 100).toFixed(1) : '0.0';

  const handleDownloadDossier = (openPrintWindow: boolean) => {
    if (pages.length === 0) {
      setDossierFeedback('Run or import a site crawl first so the executive dossier uses live audited pages.');
      return;
    }
    if (!canExport) {
      onOpenSubscriptionModal('export');
      return;
    }

    const html = generateExecutiveDossierHtml(pages, summary, suggestions, baseUrl, {
      organizationName: orgName,
      clientName: clientName || baseUrl,
      preparedBy,
      licenseKey: license.licenseKey || undefined,
      licenseSummary: license.isLicensed
        ? `1-Year Non-Exclusive License · ${license.totalSeats} ${license.totalSeats === 1 ? 'Seat' : 'Seats'}`
        : 'Pay-As-You-Go Export'
    });

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    if (openPrintWindow) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = url;
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // Fallback to download if browser blocks iframe print
          const a = document.createElement('a');
          a.href = url;
          a.download = `executive-seo-dossier-${Date.now()}.html`;
          a.click();
        }
        setTimeout(() => {
          document.body.removeChild(iframe);
          URL.revokeObjectURL(url);
        }, 4000);
      };
      document.body.appendChild(iframe);
      setDossierFeedback('Prepared print-ready dossier view.');
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = `executive-seo-dossier-${new Date().toISOString().slice(0, 10)}.html`;
      a.click();
      URL.revokeObjectURL(url);
      setDossierFeedback('Downloaded self-contained white-label HTML executive dossier.');
    }
  };

  const handleAddWatchTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!watchUrlInput.trim()) return;
    setWatchError(null);
    addWatchedUrl(watchUrlInput.trim(), watchLabelInput.trim() || undefined, watchCadence);
    setWatchLabelInput('');
  };

  const handleSeedFromCrawl = () => {
    const candidates = pages.slice(0, 5);
    if (candidates.length === 0) {
      addWatchedUrl(baseUrl, 'Primary Site Root', 'weekly');
      return;
    }
    candidates.forEach((p) => {
      addWatchedUrl(p.url, p.title?.slice(0, 38) || p.url, 'weekly');
    });
  };

  const handleRunLiveWatchCheck = async () => {
    if (watchlist.length === 0) return;
    setIsCheckingWatchlist(true);
    setWatchError(null);

    try {
      const baselines: Record<string, { title?: string; schemaCount?: number; statusCode?: number }> = {};
      watchlist.slice(0, 10).forEach((item) => {
        baselines[item.url] = {
          title: item.baselineTitle,
          schemaCount: item.baselineSchemaCount,
          statusCode: item.lastStatusCode
        };
      });

      const res = await fetch('/api/monitor/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          urls: watchlist.slice(0, 10).map((w) => w.url),
          baselines
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Watchlist monitor probe failed.');
      }

      updateWatchlistCheckResults(data.results || []);
    } catch (err: unknown) {
      setWatchError(err instanceof Error ? err.message : 'Unable to complete monitor check.');
    } finally {
      setIsCheckingWatchlist(false);
    }
  };

  const handleRunComparison = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCompareUrl.trim()) return;
    setIsComparing(true);
    setCompareError(null);

    try {
      const competitorUrls = [competitorUrl1.trim(), competitorUrl2.trim()].filter(Boolean);
      const res = await fetch('/api/crawl/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl: targetCompareUrl.trim(),
          competitorUrls
        })
      });
      const data: CompareResponse = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Comparison failed.');
      }
      setCompareResult(data);
    } catch (err: unknown) {
      setCompareError(err instanceof Error ? err.message : 'Failed to inspect target and competitor URLs.');
    } finally {
      setIsComparing(false);
    }
  };

  const handleSeatFoldRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuthModal();
      return;
    }

    setIsSubmittingSeatReq(true);
    setSeatFeedback(null);

    const parsedAssignees = assigneeEmailsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'));

    try {
      const res = await fetch('/api/license/seat-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedByEmail: user.email,
          organizationName: orgName,
          extraSeatsRequested: extraSeatsReq,
          assigneeEmails: parsedAssignees,
          notes: seatRequestNotes,
          autoFold: foldImmediately
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not submit seat fold-in request.');
      }

      const updatedUser = recordSeatPackageRequest(user, data.request as SeatPackageRequest, foldImmediately);
      onUpdateUser(updatedUser);
      setSeatFeedback(data.message);
      setSeatRequestNotes('');
    } catch (err: unknown) {
      setSeatFeedback(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setIsSubmittingSeatReq(false);
    }
  };

  const handleDownloadLicenseCertificate = () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    const cert = {
      certificateType: 'Site Intelligence Platform — 1-Year Non-Exclusive License',
      licenseKey: license.licenseKey || 'TRIAL-UNLICENSED',
      licenseHolder: user.name,
      email: user.email,
      grantScope: 'Non-exclusive, non-transferable single-entity operational license',
      termDays: LICENSE_TERM_DAYS,
      expiresAt: user.licenseExpiresAt || 'Inactive',
      includedSeats: license.includedSeats,
      extraSeatsFolded: license.extraSeats,
      totalActiveSeats: license.totalSeats,
      boundSeatId: license.boundSeatId || license.currentDeviceSeatId,
      annualPackagePriceUsd: ANNUAL_LICENSE_PRICE + license.extraSeats * EXTRA_SEAT_ANNUAL_PRICE,
      extraSeatRateUsd: EXTRA_SEAT_ANNUAL_PRICE,
      seatPackageRequests: user.seatPackageRequests || []
    };
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `site-intelligence-1yr-license-${license.licenseKey || 'draft'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const foldedPreviewTotal = ANNUAL_LICENSE_PRICE + extraSeatsReq * EXTRA_SEAT_ANNUAL_PRICE;

  return (
    <div className="space-y-6">
      {/* Top Executive Header Card */}
      <div className="bg-white rounded-lg border border-[#dadce0] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#1a73e8] font-medium">
              Annual License Deliverables &amp; Monitoring Suite
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[#202124]">
              Executive Reporting, Live Monitoring &amp; Seat Licensing
            </h1>
            <p className="text-xs text-[#5f6368] max-w-2xl">
              Generate white-label client dossiers, run regression watchlist probes, benchmark competitors and redirect chains, and manage your 1-Year Non-Exclusive Single-Seat License.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="px-3 py-2 rounded-md border border-[#dadce0] bg-[#f8fafd] font-mono tabular-nums">
              <div className="text-[10px] text-[#5f6368] uppercase">License Term</div>
              <div className="font-semibold text-[#202124]">
                {isOwner
                  ? 'Owner Unlimited'
                  : license.isLicensed
                  ? `1-Yr Active · ${license.daysRemaining}d left`
                  : 'Free Trial / PAYG'}
              </div>
            </div>
            <div className="px-3 py-2 rounded-md border border-[#dadce0] bg-[#f8fafd] font-mono tabular-nums">
              <div className="text-[10px] text-[#5f6368] uppercase">Seat Allocation</div>
              <div className="font-semibold text-[#202124]">
                {license.totalSeats} {license.totalSeats === 1 ? 'Seat (Base)' : `Seats (1 + ${license.extraSeats})`}
              </div>
            </div>
            {!license.isLicensed && !isOwner && (
              <button
                type="button"
                onClick={() => onOpenSubscriptionModal('general')}
                className="px-3.5 py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer transition-colors"
              >
                Activate 1-Yr License ($240)
              </button>
            )}
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-5 pt-4 border-t border-[#dadce0] flex flex-wrap items-center gap-1.5">
          {[
            { id: 'reports' as SuiteSubTab, label: 'Executive Reports', icon: FileText },
            { id: 'watchlist' as SuiteSubTab, label: `Site Watchlist (${watchlist.length})`, icon: Activity },
            { id: 'compare' as SuiteSubTab, label: 'Competitor & Redirect Lab', icon: GitCompare },
            { id: 'license' as SuiteSubTab, label: '1-Year License & Seats', icon: KeyRound }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e8f0fe] text-[#1967d2] border border-[#d2e3fc]'
                    : 'bg-white text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: EXECUTIVE REPORTS */}
      {subTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#202124]">White-Label Dossier Builder</h2>
              <p className="text-xs text-[#5f6368]">
                Generates a self-contained HTML or print-to-PDF technical report using real crawl coverage, remediation priorities, schema inventory, and internal link targets.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Agency / Organization Branding</label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Client / Domain Title</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Prepared By</label>
                <input
                  type="text"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
            </div>

            {dossierFeedback && (
              <div className="p-3 rounded-md bg-[#e8f0fe] border border-[#d2e3fc] text-xs text-[#1967d2]">
                {dossierFeedback}
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadDossier(false)}
                className="flex-1 py-2 px-3 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {!canExport && <Lock className="w-3.5 h-3.5" />}
                <Download className="w-3.5 h-3.5" />
                <span>Download Dossier (.html)</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadDossier(true)}
                className="py-2 px-3 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#dadce0] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#202124]">Live Dossier Telemetry Preview</h2>
                <p className="text-xs text-[#5f6368]">Values pulled directly from your active crawl session</p>
              </div>
              {pages.length === 0 && onStartCrawl && (
                <button
                  type="button"
                  onClick={onStartCrawl}
                  className="px-3 py-1.5 bg-[#1a73e8] text-white rounded-md text-xs font-medium cursor-pointer"
                >
                  Run Crawl First
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[11px] text-[#5f6368] font-sans">Composite Health</div>
                <div className="text-xl font-semibold text-[#202124] mt-1">{avgScore}/100</div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[11px] text-[#5f6368] font-sans">Sample Coverage</div>
                <div className="text-xl font-semibold text-[#202124] mt-1">{coveragePct}%</div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[11px] text-[#5f6368] font-sans">Audited URLs</div>
                <div className="text-xl font-semibold text-[#202124] mt-1">
                  {pages.length}/{totalDiscovered}
                </div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[11px] text-[#5f6368] font-sans">Open Defects</div>
                <div className="text-xl font-semibold text-[#202124] mt-1">
                  {summary.criticalIssuesCount}C / {summary.warningIssuesCount}W
                </div>
              </div>
            </div>

            <div className="border border-[#dadce0] rounded-md overflow-hidden">
              <div className="bg-[#f8fafd] px-3 py-2 border-b border-[#dadce0] text-xs font-medium text-[#3c4043]">
                Included 30 / 60 / 90-Day Sections
              </div>
              <ul className="divide-y divide-[#dadce0] text-xs text-[#3c4043]">
                <li className="px-3 py-2.5 flex items-center justify-between">
                  <span>01. Prioritized 30 / 60 / 90-Day Remediation Roadmap</span>
                  <span className="font-mono text-[11px] text-[#5f6368]">Critical → Notice</span>
                </li>
                <li className="px-3 py-2.5 flex items-center justify-between">
                  <span>02. Lowest-Scoring Priority Pages &amp; Schema Verification</span>
                  <span className="font-mono text-[11px] text-[#5f6368]">Top 15 pages</span>
                </li>
                <li className="px-3 py-2.5 flex items-center justify-between">
                  <span>03. Internal Link Opportunity Matrix</span>
                  <span className="font-mono text-[11px] text-[#5f6368]">{suggestions.length} suggestions</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CONTINUOUS SITE WATCHLIST */}
      {subTab === 'watchlist' && (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#202124]">Continuous Domain &amp; Schema Regression Watchlist</h2>
                <p className="text-xs text-[#5f6368]">
                  Track critical landing pages for HTTP errors, accidental <code className="font-mono">noindex</code> tags, canonical drift, and vanished JSON-LD schemas.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSeedFromCrawl}
                  className="px-3 py-1.5 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer"
                >
                  Import Top 5 Audited URLs
                </button>
                <button
                  type="button"
                  onClick={handleRunLiveWatchCheck}
                  disabled={watchlist.length === 0 || isCheckingWatchlist}
                  className="px-3.5 py-1.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingWatchlist ? 'animate-spin' : ''}`} />
                  <span>{isCheckingWatchlist ? 'Probing Live URLs...' : 'Run Live Monitor Check'}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleAddWatchTarget} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-[#dadce0]">
              <input
                type="url"
                required
                value={watchUrlInput}
                onChange={(e) => setWatchUrlInput(e.target.value)}
                placeholder="https://example.com/pricing"
                className="sm:col-span-5 px-3 py-2 text-xs rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
              />
              <input
                type="text"
                value={watchLabelInput}
                onChange={(e) => setWatchLabelInput(e.target.value)}
                placeholder="Label (e.g. Pricing Page)"
                className="sm:col-span-3 px-3 py-2 text-xs rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
              />
              <select
                value={watchCadence}
                onChange={(e) => setWatchCadence(e.target.value as 'weekly' | 'biweekly' | 'monthly')}
                className="sm:col-span-2 px-2.5 py-2 text-xs rounded-md border border-[#dadce0] bg-white focus:outline-none focus:border-[#1a73e8]"
              >
                <option value="weekly">Weekly</option>
                <option value="biweekly">Bi-weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 py-2 px-3 bg-[#202124] hover:bg-[#3c4043] text-white rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add URL</span>
              </button>
            </form>

            {watchError && (
              <div className="p-3 rounded-md bg-[#fce8e6] border border-[#fad2cf] text-xs text-[#c5221f]">
                {watchError}
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
            {watchlist.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5f6368] space-y-2">
                <p>No monitored URLs configured yet. Add a URL above or import top crawled pages.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8fafd] border-b border-[#dadce0] text-[#5f6368] font-medium">
                    <tr>
                      <th className="p-3">Target URL</th>
                      <th className="p-3">Cadence</th>
                      <th className="p-3 text-right">HTTP</th>
                      <th className="p-3 text-right">Latency</th>
                      <th className="p-3 text-right">JSON-LD</th>
                      <th className="p-3">Alerts &amp; Drift</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f3f4]">
                    {watchlist.map((item: WatchedSiteItem) => (
                      <tr key={item.id} className="hover:bg-[#f8fafd]">
                        <td className="p-3 max-w-xs">
                          <div className="font-medium text-[#202124] truncate">{item.label}</div>
                          <div className="text-[11px] text-[#5f6368] font-mono truncate">{item.url}</div>
                        </td>
                        <td className="p-3 capitalize text-[#3c4043]">{item.cadence}</td>
                        <td className="p-3 text-right font-mono tabular-nums">
                          {item.lastStatusCode ? (
                            <span className={item.lastStatusCode < 400 ? 'text-[#137333] font-semibold' : 'text-[#c5221f] font-semibold'}>
                              {item.lastStatusCode}
                            </span>
                          ) : (
                            <span className="text-[#80868b]">—</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums text-[#3c4043]">
                          {item.lastResponseTimeMs ? `${item.lastResponseTimeMs} ms` : '—'}
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums text-[#3c4043]">
                          {item.lastSchemaCount !== undefined ? item.lastSchemaCount : '—'}
                        </td>
                        <td className="p-3">
                          {!item.lastCheckedAt ? (
                            <span className="text-[#5f6368] flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Pending first probe
                            </span>
                          ) : item.lastAlerts.length === 0 ? (
                            <span className="text-[#137333] font-medium flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Healthy
                            </span>
                          ) : (
                            <div className="space-y-0.5 text-[#c5221f]">
                              {item.lastAlerts.slice(0, 2).map((al, i) => (
                                <div key={i} className="flex items-center gap-1 text-[11px]">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{al}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => removeWatchedUrl(item.id)}
                            className="p-1.5 text-[#5f6368] hover:text-[#c5221f] rounded hover:bg-[#fce8e6] cursor-pointer"
                            title="Remove from watchlist"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: COMPETITOR GAP & REDIRECT CHAIN LAB */}
      {subTab === 'compare' && (
        <div className="space-y-4">
          <form onSubmit={handleRunComparison} className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#202124]">Live Competitor Gap &amp; Redirect Hop Analyzer</h2>
              <p className="text-xs text-[#5f6368]">
                Compares your page live against up to 2 competitor URLs: traces 3xx redirect chains, security/indexing headers, word counts, heading depth, schema entities, and missing topic terms.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Your Target URL *</label>
                <input
                  type="url"
                  required
                  value={targetCompareUrl}
                  onChange={(e) => setTargetCompareUrl(e.target.value)}
                  placeholder="https://yoursite.com/page"
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Competitor URL #1</label>
                <input
                  type="url"
                  value={competitorUrl1}
                  onChange={(e) => setCompetitorUrl1(e.target.value)}
                  placeholder="https://competitor-a.com/page"
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Competitor URL #2 (Optional)</label>
                <input
                  type="url"
                  value={competitorUrl2}
                  onChange={(e) => setCompetitorUrl2(e.target.value)}
                  placeholder="https://competitor-b.com/page"
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              {compareError ? (
                <span className="text-xs text-[#c5221f]">{compareError}</span>
              ) : (
                <span className="text-[11px] text-[#5f6368]">Direct SSRF-checked HTTP probe · Max 6 redirect hops traced</span>
              )}
              <button
                type="submit"
                disabled={isComparing}
                className="px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span>{isComparing ? 'Inspecting Live URLs...' : 'Run Benchmark & Hop Trace'}</span>
              </button>
            </div>
          </form>

          {compareResult && (
            <div className="space-y-4">
              {/* Gap Summary */}
              {compareResult.competitors.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1">
                    <div className="text-xs text-[#5f6368]">Word Count Delta vs Competitors</div>
                    <div className="text-xl font-semibold font-mono tabular-nums text-[#202124]">
                      {compareResult.gaps.wordCountDelta >= 0 ? `+${compareResult.gaps.wordCountDelta}` : compareResult.gaps.wordCountDelta} words
                    </div>
                    <div className="text-[11px] text-[#5f6368]">
                      Competitor avg: {compareResult.gaps.avgCompetitorWords} words
                    </div>
                  </div>
                  <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1.5">
                    <div className="text-xs text-[#5f6368]">Missing Schema.org Types</div>
                    <div className="text-xs font-mono text-[#202124]">
                      {compareResult.gaps.missingSchemaTypes.length > 0
                        ? compareResult.gaps.missingSchemaTypes.join(', ')
                        : 'No missing competitor schema types'}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg border border-[#dadce0] p-4 space-y-1.5">
                    <div className="text-xs text-[#5f6368]">Topic Terms Competitors Emphasize</div>
                    <div className="text-xs text-[#3c4043] leading-relaxed">
                      {compareResult.gaps.missingTopicKeywords.length > 0
                        ? compareResult.gaps.missingTopicKeywords.slice(0, 8).join(', ')
                        : 'High keyword overlap'}
                    </div>
                  </div>
                </div>
              )}

              {/* Comparison Table */}
              <div className="bg-white rounded-lg border border-[#dadce0] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8fafd] border-b border-[#dadce0] text-[#5f6368] font-medium">
                    <tr>
                      <th className="p-3">Role &amp; URL</th>
                      <th className="p-3 text-right">Status</th>
                      <th className="p-3 text-right">Hops</th>
                      <th className="p-3 text-right">Latency</th>
                      <th className="p-3 text-right">Words</th>
                      <th className="p-3 text-right">H1 / H2 / H3</th>
                      <th className="p-3">Schema Types</th>
                      <th className="p-3">Headers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f3f4]">
                    {[compareResult.target, ...compareResult.competitors].map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#f8fafd]">
                        <td className="p-3 max-w-xs">
                          <div className="text-[10px] uppercase font-mono font-semibold text-[#1a73e8]">
                            {row.role === 'target' ? 'Primary Target' : `Competitor ${idx}`}
                          </div>
                          <div className="font-medium text-[#202124] truncate">{row.title || row.url}</div>
                          <div className="text-[11px] text-[#5f6368] font-mono truncate">{row.finalUrl}</div>
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums font-semibold">
                          <span className={row.statusCode < 400 ? 'text-[#137333]' : 'text-[#c5221f]'}>
                            {row.statusCode}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums">{row.redirectHops.length}</td>
                        <td className="p-3 text-right font-mono tabular-nums">{row.responseTimeMs} ms</td>
                        <td className="p-3 text-right font-mono tabular-nums">{row.wordCount}</td>
                        <td className="p-3 text-right font-mono tabular-nums">
                          {row.h1Count} / {row.h2Count} / {row.h3Count}
                        </td>
                        <td className="p-3 text-[11px] font-mono text-[#3c4043]">
                          {row.schemaTypes.length > 0 ? row.schemaTypes.join(', ') : 'None'}
                        </td>
                        <td className="p-3 text-[11px] text-[#5f6368]">
                          HSTS: {row.headers.hsts ? 'Yes' : 'No'}
                          {row.headers.xRobotsTag ? ` · ${row.headers.xRobotsTag}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: 1-YEAR NON-EXCLUSIVE SINGLE-SEAT LICENSE & SEAT FOLD-IN */}
      {subTab === 'license' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Active License Certificate Card */}
          <div className="lg:col-span-6 bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#dadce0] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#202124]">1-Year Non-Exclusive License Certificate</h2>
                <p className="text-xs text-[#5f6368]">
                  Licensed for 365 days with 1 seat included. Extra seats (+${EXTRA_SEAT_ANNUAL_PRICE}/yr each) can be folded into your annual package at request.
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-[#1a73e8] shrink-0" />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[10px] text-[#5f6368] font-sans uppercase">License Status</div>
                <div className="font-semibold text-[#202124] mt-1">
                  {isOwner ? 'Super Admin' : license.isLicensed ? 'Active (1-Year)' : 'Unlicensed / Trial'}
                </div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[10px] text-[#5f6368] font-sans uppercase">Grant Scope</div>
                <div className="font-semibold text-[#202124] mt-1">Non-Exclusive · {LICENSE_TERM_DAYS}d</div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[10px] text-[#5f6368] font-sans uppercase">License Key</div>
                <div className="font-semibold text-[#202124] mt-1 truncate">
                  {license.licenseKey || 'Not Issued Yet'}
                </div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[10px] text-[#5f6368] font-sans uppercase">Expiration</div>
                <div className="font-semibold text-[#202124] mt-1">{license.expiresLabel}</div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[10px] text-[#5f6368] font-sans uppercase">Included / Folded Seats</div>
                <div className="font-semibold text-[#202124] mt-1">
                  1 Base + {license.extraSeats} Extra = {license.totalSeats} Total
                </div>
              </div>
              <div className="p-3 rounded-md border border-[#dadce0] bg-[#f8fafd]">
                <div className="text-[10px] text-[#5f6368] font-sans uppercase">Current Browser Seat ID</div>
                <div className="font-semibold text-[#202124] mt-1 truncate">{license.currentDeviceSeatId}</div>
              </div>
            </div>

            {license.seatConflict && user && (
              <div className="p-3 rounded-md bg-[#fef7e0] border border-[#fce8b2] text-xs text-[#b06000] space-y-2">
                <div className="font-medium">
                  This single-seat license is currently bound to workstation {license.boundSeatId}.
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateUser(reassignSeatToCurrentDevice(user))}
                  className="px-3 py-1.5 bg-[#b06000] text-white rounded text-xs font-medium cursor-pointer"
                >
                  Transfer Seat Binding to This Device
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!license.isLicensed && !isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      onOpenAuthModal();
                    } else {
                      const activated = activateAnnualLicense(user, 0);
                      onUpdateUser(activated);
                    }
                  }}
                  className="px-3.5 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Activate 1-Year Single-Seat (${ANNUAL_LICENSE_PRICE}/yr)</span>
                </button>
              )}

              {user && license.isLicensed && !license.seatConflict && (
                <button
                  type="button"
                  onClick={() => onUpdateUser(reassignSeatToCurrentDevice(user))}
                  className="px-3 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Laptop className="w-3.5 h-3.5" />
                  <span>Re-Bind Seat to This Browser</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadLicenseCertificate}
                className="px-3 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Certificate (.json)</span>
              </button>
            </div>
          </div>

          {/* Fold Extra Seats into Annual Package Request Form */}
          <div className="lg:col-span-6 bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#dadce0] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#202124]">Fold Extra Seats Into Annual Package</h2>
                <p className="text-xs text-[#5f6368]">
                  Additional team seats are +${EXTRA_SEAT_ANNUAL_PRICE}/seat/year and can be folded into your 1-year agreement on request.
                </p>
              </div>
              <Users className="w-5 h-5 text-[#1a73e8] shrink-0" />
            </div>

            <form onSubmit={handleSeatFoldRequest} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#3c4043] mb-1">Additional Extra Seats</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={extraSeatsReq}
                    onChange={(e) => setExtraSeatsReq(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                    className="w-full px-3 py-2 rounded-md border border-[#dadce0] font-mono tabular-nums focus:outline-none focus:border-[#1a73e8]"
                  />
                </div>
                <div className="p-2.5 rounded-md border border-[#dadce0] bg-[#f8fafd] font-mono tabular-nums">
                  <div className="text-[10px] text-[#5f6368] font-sans uppercase">Folded 1-Yr Package</div>
                  <div className="text-base font-semibold text-[#202124] mt-0.5">
                    ${foldedPreviewTotal}/yr ({1 + extraSeatsReq} seats)
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#3c4043] mb-1">
                  Team Member Emails to Assign (comma separated)
                </label>
                <input
                  type="text"
                  value={assigneeEmailsInput}
                  onChange={(e) => setAssigneeEmailsInput(e.target.value)}
                  placeholder="analyst@company.com, lead@company.com"
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#3c4043] mb-1">Procurement / Fold-In Notes</label>
                <textarea
                  rows={2}
                  value={seatRequestNotes}
                  onChange={(e) => setSeatRequestNotes(e.target.value)}
                  placeholder="Optional billing contact or PO reference for consolidated invoice..."
                  className="w-full px-3 py-2 rounded-md border border-[#dadce0] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#3c4043] cursor-pointer">
                <input
                  type="checkbox"
                  checked={foldImmediately}
                  onChange={(e) => setFoldImmediately(e.target.checked)}
                  className="rounded border-[#dadce0]"
                />
                <span>Fold seats directly into my active annual package immediately</span>
              </label>

              {seatFeedback && (
                <div className="p-2.5 rounded-md bg-[#e6f4ea] border border-[#ceead6] text-xs text-[#137333]">
                  {seatFeedback}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmittingSeatReq}
                className="w-full py-2 px-4 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span>
                  {isSubmittingSeatReq
                    ? 'Submitting Request...'
                    : foldImmediately
                    ? `Fold +${extraSeatsReq} Seat(s) Into Annual Package ($${foldedPreviewTotal}/yr)`
                    : `Submit Seat Fold-In Request (+${extraSeatsReq} Seats)`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            {user?.seatPackageRequests && user.seatPackageRequests.length > 0 && (
              <div className="pt-3 border-t border-[#dadce0] space-y-2">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#5f6368]">
                  Recent Seat Package Requests
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {user.seatPackageRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded border border-[#dadce0] bg-[#f8fafd] flex items-center justify-between text-[11px] font-mono"
                    >
                      <div>
                        <span className="font-semibold text-[#202124]">{req.id}</span> · +{req.extraSeatsRequested} seat(s) → ${req.foldedTotalAnnualPrice}/yr
                      </div>
                      <span className="text-[#1a73e8] uppercase">{req.status.replace(/_/g, ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
