'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Send,
  KeyRound,
  Download,
  Copy,
  Check,
  FileJson,
  FileSpreadsheet,
  Archive,
  Trash2,
  RefreshCw,
  ShieldCheck,
  Globe,
  Terminal,
  FileText,
  Lock
} from 'lucide-react';
import { PageMetadata, CrawlSummary, AISuggestion } from '@/types/site-intelligence';
import { generateLlmsTxt } from '@/lib/llms-generator';
import { generateAuditCsvString, generateCrawlZip, generatePurePythonHtmlZip } from '@/lib/export-utils';

interface StagedTransferSummary {
  id: string;
  baseUrl: string;
  createdAt: string;
  expiresAt: string;
  pagesCount: number;
  criticalIssuesCount: number;
  avgHealthScore: number;
}

interface PushDeliveryResult {
  targetUrl: string;
  format: string;
  status: number;
  statusText: string;
  latencyMs: number;
  responsePreview: string;
}

interface DataTransferViewProps {
  pages: PageMetadata[];
  summary: CrawlSummary;
  suggestions: AISuggestion[];
  baseUrl: string;
  onStartCrawl?: () => void;
  activeSubView?: string;
}

export function DataTransferView({
  pages,
  summary,
  suggestions,
  baseUrl,
  onStartCrawl,
  activeSubView = 'all'
}: DataTransferViewProps) {
  const showPull = activeSubView === 'all' || activeSubView === 'pull';
  const showPush = activeSubView === 'all' || activeSubView === 'push';
  const showStaged = activeSubView === 'all' || activeSubView === 'pull' || activeSubView === 'staged';
  const [stagedList, setStagedList] = useState<StagedTransferSummary[]>([]);
  const [hasEnvMasterSecret, setHasEnvMasterSecret] = useState(false);
  const [isStaging, setIsStaging] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [includeRawHtml, setIncludeRawHtml] = useState(false);
  const [ttlMinutes, setTtlMinutes] = useState(1440);

  // Newly created transfer details (secret shown once)
  const [createdTransfer, setCreatedTransfer] = useState<{
    transfer: StagedTransferSummary;
    accessSecret: string;
    endpoints: Record<string, string>;
  } | null>(null);

  // Snippet format selector
  const [codeLang, setCodeLang] = useState<'curl' | 'node' | 'python'>('curl');
  const [pullFormat, setPullFormat] = useState<'json' | 'files' | 'zip' | 'csv' | 'llms'>('json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Outbound webhook push form
  const [targetUrl, setTargetUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [pushFormat, setPushFormat] = useState<'json' | 'files' | 'zip-base64' | 'multipart-zip'>('json');
  const [pushResult, setPushResult] = useState<PushDeliveryResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testPullOutput, setTestPullOutput] = useState<string | null>(null);
  const [isTestingPull, setIsTestingPull] = useState(false);

  const loadTransfers = useCallback(async () => {
    try {
      const res = await fetch('/api/audit-transfer');
      const data = await res.json();
      if (data.success) {
        setStagedList(data.transfers || []);
        setHasEnvMasterSecret(Boolean(data.hasEnvMasterSecret));
      }
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/audit-transfer');
        const data = await res.json();
        if (active && data.success) {
          setStagedList(data.transfers || []);
          setHasEnvMasterSecret(Boolean(data.hasEnvMasterSecret));
        }
      } catch {
        // Ignore transient error
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleStageTransfer = async () => {
    if (!pages.length) return;
    setIsStaging(true);
    setErrorMsg(null);
    setTestPullOutput(null);

    try {
      const res = await fetch('/api/audit-transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'stage',
          baseUrl,
          pages,
          summary,
          suggestions,
          expiresInMinutes: ttlMinutes,
          includeRawHtml
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Failed to stage audit package.');
      } else {
        setCreatedTransfer({
          transfer: data.transfer,
          accessSecret: data.accessSecret,
          endpoints: data.endpoints
        });
        await loadTransfers();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create staged transfer.');
    } finally {
      setIsStaging(false);
    }
  };

  const handlePushTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pages.length || !targetUrl.trim()) return;
    setIsPushing(true);
    setErrorMsg(null);
    setPushResult(null);

    try {
      const res = await fetch('/api/audit-transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'push',
          baseUrl,
          pages,
          summary,
          suggestions,
          targetUrl: targetUrl.trim(),
          webhookSecret: webhookSecret.trim() || undefined,
          format: pushFormat,
          includeRawHtml
        })
      });
      const data = await res.json();
      if (data.transfer && data.accessSecret) {
        setCreatedTransfer({
          transfer: data.transfer,
          accessSecret: data.accessSecret,
          endpoints: data.endpoints
        });
        await loadTransfers();
      }
      if (data.delivery) {
        setPushResult(data.delivery);
      }
      if (!data.success && data.error) {
        setErrorMsg(data.error);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Outbound transfer failed.');
    } finally {
      setIsPushing(false);
    }
  };

  const handleVerifyPullEndpoint = async () => {
    if (!createdTransfer) return;
    setIsTestingPull(true);
    setTestPullOutput(null);
    try {
      const endpoint = createdTransfer.endpoints[pullFormat] || createdTransfer.endpoints.json;
      const res = await fetch(endpoint, {
        headers: {
          Authorization: `Bearer ${createdTransfer.accessSecret}`
        }
      });
      if (pullFormat === 'zip') {
        const blob = await res.blob();
        setTestPullOutput(`HTTP ${res.status} · Binary ZIP verified (${(blob.size / 1024).toFixed(1)} KB)`);
      } else {
        const text = await res.text();
        setTestPullOutput(`HTTP ${res.status} · Preview:\n${text.slice(0, 900)}${text.length > 900 ? '\n...' : ''}`);
      }
    } catch (err: unknown) {
      setTestPullOutput(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsTestingPull(false);
    }
  };

  const handleDownloadDirectFromEndpoint = async (format: 'json' | 'files' | 'zip' | 'csv' | 'llms') => {
    if (!createdTransfer) return;
    const endpoint = createdTransfer.endpoints[format];
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${createdTransfer.accessSecret}` }
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const extMap: Record<string, string> = {
      json: `audit-${createdTransfer.transfer.id}.json`,
      files: `audit-files-${createdTransfer.transfer.id}.json`,
      zip: `site-intelligence-${createdTransfer.transfer.id}.zip`,
      csv: `audit-${createdTransfer.transfer.id}.csv`,
      llms: 'llms.txt'
    };
    a.download = extMap[format];
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRevokeTransfer = async (id: string) => {
    try {
      await fetch(`/api/audit-transfer/${id}`, { method: 'DELETE' });
      if (createdTransfer?.transfer.id === id) {
        setCreatedTransfer(null);
      }
      await loadTransfers();
    } catch {
      // Ignore
    }
  };

  const handleLocalFileExport = async (kind: 'json' | 'csv' | 'llms' | 'zip' | 'html-project') => {
    if (kind === 'html-project') {
      const blob = await generatePurePythonHtmlZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `site-intelligence-html-project.zip`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    if (!pages.length) return;
    if (kind === 'zip') {
      const blob = await generateCrawlZip(pages, summary, suggestions);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `site-intelligence-bundle-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    let content = '';
    let mime = 'application/json';
    let filename = 'site-audit.json';

    if (kind === 'json') {
      content = JSON.stringify({ baseUrl, exportedAt: new Date().toISOString(), summary, pages, suggestions }, null, 2);
    } else if (kind === 'csv') {
      content = generateAuditCsvString(pages);
      mime = 'text/csv';
      filename = 'site-audit.csv';
    } else if (kind === 'llms') {
      content = generateLlmsTxt(pages, summary, baseUrl);
      mime = 'text/plain';
      filename = 'llms.txt';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://your-app.run.app';
  const activeEndpointUrl = createdTransfer
    ? `${originUrl}${createdTransfer.endpoints[pullFormat]}`
    : `${originUrl}/api/audit-transfer/<transfer_id>?format=${pullFormat}`;
  const displaySecret = createdTransfer?.accessSecret || '<YOUR_AUDIT_SECRET>';

  const codeSnippet =
    codeLang === 'curl'
      ? `curl -H "Authorization: Bearer ${displaySecret}" \\\n  "${activeEndpointUrl}"${pullFormat === 'zip' ? ' -o audit-bundle.zip' : ''}`
      : codeLang === 'node'
      ? `const res = await fetch("${activeEndpointUrl}", {\n  headers: {\n    "Authorization": "Bearer ${displaySecret}"\n  }\n});\nconst data = await ${pullFormat === 'zip' ? 'res.arrayBuffer()' : pullFormat === 'csv' || pullFormat === 'llms' ? 'res.text()' : 'res.json()'};`
      : `import requests\n\nres = requests.get(\n    "${activeEndpointUrl}",\n    headers={"Authorization": "Bearer ${displaySecret}"}\n)\n${pullFormat === 'zip' ? 'open("audit-bundle.zip", "wb").write(res.content)' : pullFormat === 'csv' || pullFormat === 'llms' ? 'print(res.text)' : 'print(res.json())'}`;

  if (pages.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-[#dadce0] p-10 text-center space-y-3">
        <KeyRound className="w-8 h-8 text-[#1a73e8] mx-auto" />
        <h2 className="text-base font-semibold text-[#202124]">Audit Data Transfer Hub</h2>
        <p className="text-xs text-[#5f6368] max-w-md mx-auto leading-relaxed">
          Run a crawl first to stage secured JSON, file bundles, or signed webhook deliveries to external applications.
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
      {/* Header & Direct Local Downloads */}
      <div className="bg-white rounded-lg border border-[#dadce0] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#202124]">
            Audit Data Transfer & Secured API Hub
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6368]">
            <span>{pages.length} audited pages ready</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{summary.criticalIssuesCount} critical issues</span>
            <span aria-hidden="true">·</span>
            <span>Bearer Token & HMAC-SHA256 Signing</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleLocalFileExport('json')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileJson className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => handleLocalFileExport('csv')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#137333]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleLocalFileExport('llms')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-[#5f6368]" />
            <span>Download llms.txt</span>
          </button>
          <button
            type="button"
            onClick={() => handleLocalFileExport('zip')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Download Full ZIP</span>
          </button>
          <button
            type="button"
            onClick={() => handleLocalFileExport('html-project')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5 text-[#1a73e8]" />
            <span>Download HTML/JS Project</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-[#fce8e6] border border-[#fad2cf] rounded-lg text-xs text-[#c5221f] font-medium">
          {errorMsg}
        </div>
      )}

      {/* Two-Column Operational Layout: Secured Pull vs Outbound Push */}
      {(showPull || showPush) && (
      <div className={`grid grid-cols-1 ${showPull && showPush ? 'lg:grid-cols-2' : ''} gap-6 items-start`}>
        {/* Left: Secured Pull Endpoint Generator */}
        {showPull && (
        <div className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-[#dadce0] pb-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[#202124] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#1a73e8]" />
                <span>Secured Pull Endpoint (With Secret)</span>
              </h3>
              <p className="text-xs text-[#5f6368] mt-0.5">
                Stage current audit data behind a scrypt-hashed secret so external apps can pull JSON, CSV, files map, or ZIP archives.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#5f6368] font-medium block">Expiration Window</span>
              <select
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#dadce0] rounded-md bg-white text-[#202124] text-xs"
              >
                <option value={60}>1 Hour</option>
                <option value={1440}>24 Hours</option>
                <option value={4320}>3 Days</option>
                <option value={10080}>7 Days</option>
              </select>
            </label>

            <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRawHtml}
                onChange={(e) => setIncludeRawHtml(e.target.checked)}
                className="rounded border-[#dadce0] text-[#1a73e8]"
              />
              <span className="text-xs text-[#3c4043]">Include scraped raw HTML bodies</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleStageTransfer}
            disabled={isStaging}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            <span>{isStaging ? 'Generating Secured Endpoint...' : 'Stage Audit Package & Generate Secret'}</span>
          </button>

          {createdTransfer && (
            <div className="space-y-3 pt-2 border-t border-[#dadce0]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#137333] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Transfer Staged ({createdTransfer.transfer.id})</span>
                </span>
                <span className="text-[#5f6368] font-mono tabular-nums">
                  Expires {new Date(createdTransfer.transfer.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              {/* One-Time Access Secret */}
              <div className="p-3 bg-[#f8fafd] border border-[#dadce0] rounded-md space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#5f6368]">
                  <span className="font-medium text-[#202124]">Scoped Access Secret (copied to clipboard safely)</span>
                  <button
                    type="button"
                    onClick={() => copyText('secret', createdTransfer.accessSecret)}
                    className="flex items-center gap-1 text-[#1a73e8] hover:underline font-medium cursor-pointer"
                  >
                    {copiedKey === 'secret' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'secret' ? 'Copied' : 'Copy Secret'}</span>
                  </button>
                </div>
                <div className="font-mono text-xs text-[#202124] break-all select-all">
                  {createdTransfer.accessSecret}
                </div>
              </div>

              {/* Format Switcher + Language Snippet */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 bg-[#f1f3f4] rounded-md">
                    {(['json', 'files', 'zip', 'csv', 'llms'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setPullFormat(fmt)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer uppercase whitespace-nowrap ${
                          pullFormat === fmt ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#f1f3f4] rounded-md">
                    {(['curl', 'node', 'python'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setCodeLang(lang)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer capitalize whitespace-nowrap ${
                          codeLang === lang ? 'bg-white text-[#202124] shadow-2xs' : 'text-[#5f6368] hover:text-[#202124]'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative bg-[#202124] rounded-md p-3 font-mono text-[11px] text-[#e8eaed] overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => copyText('snippet', codeSnippet)}
                    className="absolute top-2 right-2 px-2 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'snippet' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <pre className="whitespace-pre-wrap pr-14">{codeSnippet}</pre>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleVerifyPullEndpoint}
                    disabled={isTestingPull}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <Terminal className="w-3.5 h-3.5 text-[#1a73e8]" />
                    <span>{isTestingPull ? 'Testing Auth Pull...' : `Test Live ${pullFormat.toUpperCase()} Pull`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadDirectFromEndpoint(pullFormat)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#f1f3f4] text-[#3c4043] border border-[#dadce0] rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#137333]" />
                    <span>Download via Endpoint</span>
                  </button>
                </div>

                {testPullOutput && (
                  <pre className="p-3 bg-[#f8fafd] border border-[#dadce0] rounded-md text-[11px] font-mono text-[#202124] overflow-x-auto max-h-48 whitespace-pre-wrap">
                    {testPullOutput}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Right: Outbound Push Webhook Relay */}
        {showPush && (
        <div className="bg-white rounded-lg border border-[#dadce0] p-5 space-y-4">
          <div className="border-b border-[#dadce0] pb-3.5">
            <h3 className="text-sm font-semibold text-[#202124] flex items-center gap-2">
              <Send className="w-4 h-4 text-[#1a73e8]" />
              <span>Push Audit Data to External App</span>
            </h3>
            <p className="text-xs text-[#5f6368] mt-0.5">
              Deliver signed JSON, a virtual files dictionary, or a ZIP archive directly to Zapier, Make, n8n, or your custom backend webhook.
            </p>
          </div>

          <form onSubmit={handlePushTransfer} className="space-y-3.5">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#3c4043]">Destination Webhook URL</span>
              <div className="relative">
                <Globe className="w-3.5 h-3.5 text-[#5f6368] absolute left-3 top-2.5" />
                <input
                  type="url"
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://api.yourapp.com/webhooks/site-audit"
                  className="w-full pl-8 pr-3 py-2 border border-[#dadce0] rounded-md text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#3c4043]">Transfer Payload Format</span>
                <select
                  value={pushFormat}
                  onChange={(e) => setPushFormat(e.target.value as typeof pushFormat)}
                  className="w-full px-3 py-2 border border-[#dadce0] rounded-md text-xs text-[#202124] bg-white"
                >
                  <option value="json">Structured Audit JSON</option>
                  <option value="files">Files Map JSON (CSV + Schemas + llms.txt)</option>
                  <option value="zip-base64">Base64 ZIP Bundle (JSON Wrapper)</option>
                  <option value="multipart-zip">Multipart Binary ZIP Upload</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#3c4043]">Signing Secret (Optional)</span>
                <input
                  type="password"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder="Shared secret for HMAC-SHA256"
                  className="w-full px-3 py-2 border border-[#dadce0] rounded-md text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                />
              </label>
            </div>

            <div className="p-3 bg-[#f8fafd] border border-[#dadce0] rounded-md text-[11px] text-[#5f6368] space-y-1">
              <div className="font-medium text-[#202124]">Included Security Headers</div>
              <div className="font-mono">X-SiteIntel-Signature: sha256=&lt;hmac&gt; · X-SiteIntel-Timestamp · Authorization: Bearer</div>
            </div>

            <button
              type="submit"
              disabled={isPushing || !targetUrl.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-[#202124] hover:bg-[#3c4043] text-white rounded-md text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isPushing ? 'Dispatching Signed Payload...' : 'Send Audit Package Now'}</span>
            </button>
          </form>

          {pushResult && (
            <div className="p-3.5 bg-[#f8fafd] border border-[#dadce0] rounded-md space-y-2 text-xs">
              <div className="flex items-center justify-between font-medium">
                <span className={pushResult.status >= 200 && pushResult.status < 300 ? 'text-[#137333]' : 'text-[#c5221f]'}>
                  HTTP {pushResult.status} {pushResult.statusText}
                </span>
                <span className="text-[#5f6368] font-mono tabular-nums">{pushResult.latencyMs}ms · {pushResult.format}</span>
              </div>
              {pushResult.responsePreview && (
                <pre className="p-2 bg-white border border-[#dadce0] rounded text-[11px] font-mono text-[#3c4043] overflow-x-auto max-h-36 whitespace-pre-wrap">
                  {pushResult.responsePreview}
                </pre>
              )}
            </div>
          )}
        </div>
        )}
      </div>
      )}

      {/* Staged Active Endpoints Table */}
      {showStaged && (
      <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#dadce0] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#202124]">Active Staged Endpoints ({stagedList.length})</h3>
            <p className="text-xs text-[#5f6368]">
              {hasEnvMasterSecret
                ? 'Master secret AUDIT_TRANSFER_SECRET is configured on server and accepted across all staged IDs.'
                : 'Each package uses an isolated per-transfer scoped secret (or configure AUDIT_TRANSFER_SECRET in environment secrets).'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadTransfers}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#f1f3f4] border border-[#dadce0] rounded-md text-xs font-medium text-[#3c4043] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {stagedList.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5f6368]">
            No active staged transfers yet. Click &ldquo;Stage Audit Package &amp; Generate Secret&rdquo; above to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f8fafd] border-b border-[#dadce0] text-[#5f6368] font-medium">
                <tr>
                  <th className="px-4 py-2.5">Transfer ID</th>
                  <th className="px-4 py-2.5">Domain</th>
                  <th className="px-4 py-2.5 text-right">Pages</th>
                  <th className="px-4 py-2.5 text-right">Health Score</th>
                  <th className="px-4 py-2.5">Expires</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dadce0]">
                {stagedList.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f8fafd]">
                    <td className="px-4 py-2.5 font-mono text-[#202124]">{item.id}</td>
                    <td className="px-4 py-2.5 text-[#3c4043] truncate max-w-[220px]">{item.baseUrl}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{item.pagesCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{item.avgHealthScore}/100</td>
                    <td className="px-4 py-2.5 text-[#5f6368] font-mono tabular-nums">
                      {new Date(item.expiresAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRevokeTransfer(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[#c5221f] hover:bg-[#fce8e6] rounded text-xs font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
