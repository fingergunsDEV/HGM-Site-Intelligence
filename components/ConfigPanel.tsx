'use client';

import React, { useState } from 'react';
import { 
  Sliders, 
  Settings2, 
  Layers, 
  Cpu, 
  ShieldCheck, 
  Upload, 
  HelpCircle, 
  Info, 
  Clock, 
  Zap, 
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Globe,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FileCode2
} from 'lucide-react';
import { CrawlConfig } from '@/types/site-intelligence';
import { safeParseJsonResponse } from '@/lib/utils';

interface ConfigPanelProps {
  config: CrawlConfig;
  setConfig: React.Dispatch<React.SetStateAction<CrawlConfig>>;
  isRunning: boolean;
  onImportSitemap?: (url?: string, xmlContent?: string) => Promise<void>;
}

export function ConfigPanel({ config, setConfig, isRunning, onImportSitemap }: ConfigPanelProps) {
  const [activeTab, setActiveTab] = useState<'general' | 'performance' | 'modules' | 'advanced'>('general');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showPasteXml, setShowPasteXml] = useState(false);
  const [pastedXml, setPastedXml] = useState('');
  const [verificationResult, setVerificationResult] = useState<{
    success: boolean;
    totalUrls?: number;
    sampleUrls?: string[];
    error?: string;
    source?: string;
  } | null>(null);
  const [showSampleUrls, setShowSampleUrls] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleInputChange = (field: keyof CrawlConfig, value: any) => {
    setConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleVerifyLiveSitemap = async () => {
    setIsVerifying(true);
    setVerificationResult(null);
    try {
      const res = await fetch(`/api/crawl/sitemap-preview?url=${encodeURIComponent(config.sitemap)}&baseUrl=${encodeURIComponent(config.base_url)}`);
      const parsed = await safeParseJsonResponse(res);
      const data = parsed.data;
      if (parsed.ok && data?.success) {
        setVerificationResult({
          success: true,
          totalUrls: data.totalUrls,
          sampleUrls: data.sampleUrls || [],
          source: data.source
        });
      } else {
        setVerificationResult({
          success: false,
          error: parsed.error || data?.error || 'Failed to parse live sitemap XML.'
        });
      }
    } catch (err: any) {
      setVerificationResult({
        success: false,
        error: err.message || 'Network error verifying remote sitemap'
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleImportClick = async () => {
    if (!onImportSitemap) return;
    setIsImporting(true);
    try {
      await onImportSitemap(config.sitemap);
    } finally {
      setIsImporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      if (content && onImportSitemap) {
        setIsImporting(true);
        try {
          await onImportSitemap(file.name, content);
        } finally {
          setIsImporting(false);
        }
      }
    };
    reader.readAsText(file);
    // Reset input so same file can be uploaded again if needed
    e.target.value = '';
  };

  const handlePasteXmlSubmit = async () => {
    if (!pastedXml.trim() || !onImportSitemap) return;
    setIsImporting(true);
    try {
      await onImportSitemap('Pasted XML Content', pastedXml);
      setShowPasteXml(false);
      setPastedXml('');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
      {/* Settings Tab Navigation */}
      <div className="flex border-b border-[#dadce0] bg-[#f8fafd] p-1.5 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-all ${
            activeTab === 'general'
              ? 'bg-white text-[#1a73e8] border border-[#dadce0] shadow-2xs'
              : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
          General
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('performance')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-all ${
            activeTab === 'performance'
              ? 'bg-white text-[#1a73e8] border border-[#dadce0] shadow-2xs'
              : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          Performance
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('modules')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-all ${
            activeTab === 'modules'
              ? 'bg-white text-[#1a73e8] border border-[#dadce0] shadow-2xs'
              : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Modules
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('advanced')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-all ${
            activeTab === 'advanced'
              ? 'bg-white text-[#1a73e8] border border-[#dadce0] shadow-2xs'
              : 'text-[#5f6368] hover:text-[#202124] hover:bg-[#f1f3f4]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Advanced
        </button>
      </div>

      {/* Tab Body */}
      <div className="p-4 sm:p-5">
        {/* General Settings */}
        {activeTab === 'general' && (
          <div className="space-y-4">
            {/* Live Remote Engine Indicator */}
            <div className="p-3 bg-[#f8fafd] border border-[#d2e3fc] text-[#202124] rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-[#e8f0fe] border border-[#d2e3fc] flex items-center justify-center">
                  <Zap className="w-4 h-4 text-[#1a73e8]" />
                </div>
                <div>
                  <h4 className="text-xs font-medium text-[#202124]">Enterprise Crawl Engine</h4>
                  <p className="text-[11px] text-[#5f6368]">
                    Real-time remote HTTP fetching, DOM parsing, structured data generation & technical SEO audit
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">
                ACTIVE
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-[#3c4043]">
                  Sitemap Source (URL or local path)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => {
                      handleInputChange('sitemap', 'https://holisticgrowthmarketing.com/sitemap.xml');
                      handleInputChange('base_url', 'https://holisticgrowthmarketing.com');
                    }}
                    className="text-[11px] text-[#1a73e8] hover:text-[#1557b0] font-medium cursor-pointer"
                  >
                    Use holisticgrowthmarketing.com sitemap
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  disabled={isRunning || isImporting}
                  value={config.sitemap}
                  onChange={(e) => handleInputChange('sitemap', e.target.value)}
                  placeholder="https://example.com/sitemap.xml or /path/to/sitemap.xml"
                  className="flex-1 min-w-[200px] px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                />
                
                {onImportSitemap && (
                  <button
                    type="button"
                    disabled={isRunning || isImporting}
                    onClick={handleImportClick}
                    className="px-3 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer shadow-2xs shrink-0"
                    title="Import genuine sitemap XML and crawl real pages directly"
                  >
                    {isImporting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Importing...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Import Real Sitemap</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  disabled={isRunning || isVerifying || isImporting}
                  onClick={handleVerifyLiveSitemap}
                  className="px-3 py-2 bg-white hover:bg-[#e8f0fe] border border-[#dadce0] text-[#1a73e8] rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer shadow-2xs shrink-0"
                  title="Verify remote sitemap.xml directly on live server"
                >
                  {isVerifying ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Globe className="w-3.5 h-3.5" />
                      <span>Verify Live XML</span>
                    </>
                  )}
                </button>
              </div>

              {/* Upload or Paste XML Bar */}
              <div className="flex items-center gap-2 mt-2 pt-1.5">
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  accept=".xml,.txt" 
                  onChange={handleFileUpload} 
                  className="hidden" 
                />
                <button
                  type="button"
                  disabled={isRunning || isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5f6368] hover:text-[#1a73e8] bg-[#f8f9fa] hover:bg-[#e8f0fe] px-2.5 py-1 rounded border border-[#dadce0] cursor-pointer transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload .xml Sitemap</span>
                </button>
                <button
                  type="button"
                  disabled={isRunning || isImporting}
                  onClick={() => setShowPasteXml(!showPasteXml)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5f6368] hover:text-[#1a73e8] bg-[#f8f9fa] hover:bg-[#e8f0fe] px-2.5 py-1 rounded border border-[#dadce0] cursor-pointer transition-colors"
                >
                  <FileText className="w-3 h-3" />
                  <span>{showPasteXml ? 'Hide XML Input' : 'Paste Raw XML'}</span>
                </button>
              </div>

              {/* Paste XML Expandable Box */}
              {showPasteXml && (
                <div className="mt-2 p-3 bg-[#f8fafd] border border-[#d2e3fc] rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#202124] flex items-center gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5 text-[#1a73e8]" />
                      Paste Raw Sitemap XML
                    </span>
                    <span className="text-[10px] text-[#5f6368]">Supports &lt;urlset&gt; or &lt;sitemapindex&gt;</span>
                  </div>
                  <textarea
                    rows={4}
                    value={pastedXml}
                    onChange={(e) => setPastedXml(e.target.value)}
                    placeholder='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/page1</loc></url></urlset>'
                    className="w-full p-2 bg-white border border-[#dadce0] rounded text-xs font-mono text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPasteXml(false)}
                      className="px-2.5 py-1 text-xs text-[#5f6368] hover:text-[#202124] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!pastedXml.trim() || isImporting}
                      onClick={handlePasteXmlSubmit}
                      className="px-3 py-1 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded text-xs font-medium cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isImporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>Parse & Import XML</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Real Sitemap Verification Feedback */}
              {verificationResult && (
                <div className={`mt-2 p-2.5 rounded-md border text-xs ${
                  verificationResult.success
                    ? 'bg-[#e6f4ea] border-[#ceead6] text-[#137333]'
                    : 'bg-[#fce8e6] border-[#fad2cf] text-[#c5221f]'
                }`}>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 font-medium">
                      {verificationResult.success ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#137333]" />
                          <span>Live Remote XML Verified: Found {verificationResult.totalUrls} genuine URLs in sitemap!</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 shrink-0 text-[#c5221f]" />
                          <span>Sitemap Error: {verificationResult.error}</span>
                        </>
                      )}
                    </div>
                    {verificationResult.success && (
                      <div className="flex items-center gap-2">
                        {onImportSitemap && (
                          <button
                            type="button"
                            disabled={isImporting}
                            onClick={handleImportClick}
                            className="px-2.5 py-1 bg-[#137333] hover:bg-[#0d652d] text-white rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            <span>Import All {verificationResult.totalUrls} Pages</span>
                          </button>
                        )}
                        {verificationResult.sampleUrls && verificationResult.sampleUrls.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowSampleUrls(!showSampleUrls)}
                            className="text-[11px] underline font-medium hover:text-[#0d652d] flex items-center gap-0.5 cursor-pointer ml-1"
                          >
                            {showSampleUrls ? 'Hide' : `View ${Math.min(verificationResult.sampleUrls.length, 15)} Sample URLs`}
                            {showSampleUrls ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {showSampleUrls && verificationResult.sampleUrls && (
                    <div className="mt-2 pt-2 border-t border-[#ceead6] space-y-1 font-mono text-[11px] max-h-36 overflow-y-auto">
                      {verificationResult.sampleUrls.map((u, idx) => (
                        <div key={idx} className="truncate text-[#202124] hover:text-[#1a73e8] flex items-center gap-1">
                          <span className="text-[#5f6368]">{idx + 1}.</span>
                          <span className="truncate">{u}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[#5f6368] mt-1">
                Fetches real XML directly from remote host with live HTTP verification and XML tree extraction.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                  Base URL (Target Domain)
                </label>
                <input
                  type="text"
                  disabled={isRunning}
                  value={config.base_url}
                  onChange={(e) => handleInputChange('base_url', e.target.value)}
                  placeholder="https://holisticgrowthmarketing.com"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                  Output Directory
                </label>
                <div className="relative">
                  <input
                    type="text"
                    disabled={isRunning}
                    value={config.output_dir}
                    onChange={(e) => handleInputChange('output_dir', e.target.value)}
                    placeholder="./schemas"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                  />
                  <FolderOpen className="w-4 h-4 text-[#5f6368] absolute right-3 top-2.5 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Performance Settings */}
        {activeTab === 'performance' && (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-[#3c4043] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#5f6368]" />
                  Request Delay (Throttle)
                </label>
                <span className="text-xs font-medium text-[#1a73e8] bg-[#e8f0fe] px-2 py-0.5 rounded border border-[#d2e3fc]">
                  {config.delay.toFixed(1)}s per request
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="3.0"
                step="0.1"
                disabled={isRunning}
                value={config.delay}
                onChange={(e) => handleInputChange('delay', parseFloat(e.target.value))}
                className="w-full accent-[#1a73e8] h-2 bg-[#e8eaed] rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#5f6368] mt-1">
                <span>0.1s (Fast / Low overhead)</span>
                <span>1.0s (Polite default)</span>
                <span>3.0s (Strict rate limit)</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                  Concurrency (Workers)
                </label>
                <select
                  disabled={isRunning}
                  value={config.concurrency}
                  onChange={(e) => handleInputChange('concurrency', parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                >
                  <option value={1}>1 Worker (Sequential)</option>
                  <option value={2}>2 Parallel Workers</option>
                  <option value={4}>4 Parallel Workers</option>
                  <option value={8}>8 High-Throughput Workers</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                  Cache Directory
                </label>
                <input
                  type="text"
                  disabled={isRunning}
                  value={config.cache_dir}
                  onChange={(e) => handleInputChange('cache_dir', e.target.value)}
                  placeholder="./html_cache"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#dadce0]">
              <label className="flex items-center justify-between p-2.5 rounded-md border border-[#dadce0] hover:bg-[#f8fafd] cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-[#202124]">--no-fetch</div>
                  <div className="text-[10px] text-[#5f6368]">Only parse locally cached HTML files</div>
                </div>
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={config.no_fetch}
                  onChange={(e) => handleInputChange('no_fetch', e.target.checked)}
                  className="rounded border-[#dadce0] text-[#1a73e8] focus:ring-[#1a73e8] h-4 w-4"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-md border border-[#dadce0] hover:bg-[#f8fafd] cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-[#202124]">--no-cache</div>
                  <div className="text-[10px] text-[#5f6368]">Bypass cache & fetch fresh response</div>
                </div>
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={config.no_cache}
                  onChange={(e) => handleInputChange('no_cache', e.target.checked)}
                  className="rounded border-[#dadce0] text-[#1a73e8] focus:ring-[#1a73e8] h-4 w-4"
                />
              </label>
            </div>
          </div>
        )}

        {/* Module Toggles */}
        {activeTab === 'modules' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-start justify-between p-3 rounded-md border border-[#dadce0] hover:border-[#1a73e8] hover:bg-[#f8fafd] transition-all cursor-pointer">
              <div className="pr-2">
                <div className="text-xs font-medium text-[#202124] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1a73e8]" />
                  SEO Audit Engine
                </div>
                <p className="text-[11px] text-[#5f6368] mt-0.5">
                  Check meta titles, descriptions, H1 hierarchy, canonical tags & missing alt texts.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={isRunning}
                checked={config.audit}
                onChange={(e) => handleInputChange('audit', e.target.checked)}
                className="mt-0.5 rounded border-[#dadce0] text-[#1a73e8] focus:ring-[#1a73e8] h-4 w-4"
              />
            </label>

            <label className="flex items-start justify-between p-3 rounded-md border border-[#dadce0] hover:border-[#1a73e8] hover:bg-[#f8fafd] transition-all cursor-pointer">
              <div className="pr-2">
                <div className="text-xs font-medium text-[#202124] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#1a73e8]" />
                  Internal Link Graph
                </div>
                <p className="text-[11px] text-[#5f6368] mt-0.5">
                  Extract directed edge graph, detect orphan pages & calculate internal PageRank flow.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={isRunning}
                checked={config.link_graph}
                onChange={(e) => handleInputChange('link_graph', e.target.checked)}
                className="mt-0.5 rounded border-[#dadce0] text-[#1a73e8] focus:ring-[#1a73e8] h-4 w-4"
              />
            </label>

            <label className="flex items-start justify-between p-3 rounded-md border border-[#dadce0] hover:border-[#1a73e8] hover:bg-[#f8fafd] transition-all cursor-pointer">
              <div className="pr-2">
                <div className="text-xs font-medium text-[#202124] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#1a73e8]" />
                  AI Suggestions & Clusters
                </div>
                <p className="text-[11px] text-[#5f6368] mt-0.5">
                  Compute semantic topic clusters and find high-intent cross-linking opportunities.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={isRunning}
                checked={config.ai_suggest}
                onChange={(e) => handleInputChange('ai_suggest', e.target.checked)}
                className="mt-0.5 rounded border-[#dadce0] text-[#1a73e8] focus:ring-[#1a73e8] h-4 w-4"
              />
            </label>

            <label className="flex items-start justify-between p-3 rounded-md border border-[#dadce0] hover:border-[#1a73e8] hover:bg-[#f8fafd] transition-all cursor-pointer">
              <div className="pr-2">
                <div className="text-xs font-medium text-[#202124] flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#1a73e8]" />
                  Schema Generator & Validation
                </div>
                <p className="text-[11px] text-[#5f6368] mt-0.5">
                  Emit JSON-LD for TechArticle, LocalBusiness, FAQPage, Organization and Product.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={isRunning}
                checked={config.schema_fix}
                onChange={(e) => handleInputChange('schema_fix', e.target.checked)}
                className="mt-0.5 rounded border-[#dadce0] text-[#1a73e8] focus:ring-[#1a73e8] h-4 w-4"
              />
            </label>
          </div>
        )}

        {/* Advanced Settings */}
        {activeTab === 'advanced' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                  Max Pages Cap
                </label>
                <input
                  type="number"
                  min="1"
                  max="2500"
                  disabled={isRunning}
                  value={config.max_pages}
                  onChange={(e) => handleInputChange('max_pages', parseInt(e.target.value, 10) || 10)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                  Exclude Path Patterns
                </label>
                <input
                  type="text"
                  disabled={isRunning}
                  value={config.exclude_paths || ''}
                  onChange={(e) => handleInputChange('exclude_paths', e.target.value)}
                  placeholder="/admin, /cart, /checkout, /login"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                Custom User-Agent
              </label>
              <input
                type="text"
                disabled={isRunning}
                value={config.user_agent}
                onChange={(e) => handleInputChange('user_agent', e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3c4043] mb-1.5">
                URL Filter Regex (Optional)
              </label>
              <input
                type="text"
                disabled={isRunning}
                value={config.url_filter_regex || ''}
                onChange={(e) => handleInputChange('url_filter_regex', e.target.value)}
                placeholder="^https:\/\/holisticgrowthmarketing\.com\/(blog|services)\/.*"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#dadce0] rounded-md focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124] disabled:opacity-60"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
