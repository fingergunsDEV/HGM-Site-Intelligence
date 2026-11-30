'use client';

import React, { useState } from 'react';
import { 
  Search, 
  ExternalLink, 
  FileCode2, 
  AlertTriangle, 
  CheckCircle2, 
  Layers, 
  Filter, 
  ArrowUpDown,
  Sparkles,
  ShieldAlert,
  SlidersHorizontal,
  FileSpreadsheet,
  Code2,
  Globe,
  Download
} from 'lucide-react';
import { PageMetadata, PageType } from '@/types/site-intelligence';

interface ResultsTableProps {
  pages: PageMetadata[];
  onOpenSchema: (page: PageMetadata) => void;
  onOpenAudit: (page: PageMetadata) => void;
  onOpenAiFix: (page: PageMetadata) => void;
  onOpenHtml?: (page: PageMetadata) => void;
  onOpenFixAll?: () => void;
  onImportSitemap?: () => void;
  activeSubView?: string;
  onSubViewChange?: (view: string) => void;
}

export function ResultsTable({
  pages,
  onOpenSchema,
  onOpenAudit,
  onOpenAiFix,
  onOpenHtml,
  onOpenFixAll,
  onImportSitemap,
  activeSubView,
  onSubViewChange
}: ResultsTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [internalIssueFilter, setInternalIssueFilter] = useState<'ALL' | 'ISSUES_ONLY' | 'CLEAN_ONLY'>('ALL');
  const [internalCategoryFilter, setInternalCategoryFilter] = useState<'ALL' | 'AEO/GEO' | 'Local SEO' | 'SEO' | 'Schema' | 'Accessibility'>('ALL');
  const [sortBy, setSortBy] = useState<'score' | 'url' | 'issues' | 'words' | 'inlinks'>('score');
  const [sortAsc, setSortAsc] = useState(false);

  const issueFilter: 'ALL' | 'ISSUES_ONLY' | 'CLEAN_ONLY' =
    activeSubView === 'ISSUES_ONLY' || activeSubView === 'CLEAN_ONLY'
      ? activeSubView
      : activeSubView === 'ALL'
      ? 'ALL'
      : internalIssueFilter;
  const categoryFilter: 'ALL' | 'AEO/GEO' | 'Local SEO' | 'SEO' | 'Schema' | 'Accessibility' =
    activeSubView === 'Schema' || activeSubView === 'AEO/GEO' || activeSubView === 'Accessibility'
      ? activeSubView
      : activeSubView === 'ALL' || activeSubView === 'ISSUES_ONLY' || activeSubView === 'CLEAN_ONLY'
      ? 'ALL'
      : internalCategoryFilter;

  const setIssueFilter = (next: 'ALL' | 'ISSUES_ONLY' | 'CLEAN_ONLY') => {
    setInternalIssueFilter(next);
    setInternalCategoryFilter('ALL');
    onSubViewChange?.(next);
  };
  const setCategoryFilter = (next: 'ALL' | 'AEO/GEO' | 'Local SEO' | 'SEO' | 'Schema' | 'Accessibility') => {
    setInternalCategoryFilter(next);
    if (next === 'Schema' || next === 'AEO/GEO' || next === 'Accessibility' || next === 'ALL') {
      setInternalIssueFilter('ALL');
      onSubViewChange?.(next);
    }
  };

  const totalIssuesCount = pages.reduce((acc, p) => acc + p.issues.length, 0);
  const totalPagesWithIssues = pages.filter(p => p.issues.length > 0).length;


  // Filtering & Sorting
  const filteredPages = pages.filter((page) => {
    const matchesSearch =
      searchTerm === '' ||
      page.url.toLowerCase().includes(searchTerm.toLowerCase()) ||
      page.title.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = selectedType === 'ALL' || page.pageType === selectedType;

    const matchesIssue =
      issueFilter === 'ALL' ||
      (issueFilter === 'ISSUES_ONLY' && page.issues.length > 0) ||
      (issueFilter === 'CLEAN_ONLY' && page.issues.length === 0);

    const matchesCategory =
      categoryFilter === 'ALL' ||
      page.issues.some(issue => issue.category === categoryFilter);

    return matchesSearch && matchesType && matchesIssue && matchesCategory;
  });

  const sortedPages = [...filteredPages].sort((a, b) => {
    let result = 0;
    if (sortBy === 'score') {
      result = (a.comprehensiveScore || a.healthScore || 0) - (b.comprehensiveScore || b.healthScore || 0);
    } else if (sortBy === 'url') {
      result = a.url.localeCompare(b.url);
    } else if (sortBy === 'issues') {
      result = (a.issues.length || 0) - (b.issues.length || 0);
    } else if (sortBy === 'words') {
      result = (a.wordCount || 0) - (b.wordCount || 0);
    } else if (sortBy === 'inlinks') {
      result = (a.inlinksCount || 0) - (b.inlinksCount || 0);
    }
    return sortAsc ? result : -result;
  });

  const toggleSort = (column: 'score' | 'url' | 'issues' | 'words' | 'inlinks') => {
    if (sortBy === column) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(column);
      setSortAsc(false);
    }
  };

  const getPageTypeBadge = (type: PageType) => {
    switch (type) {
      case 'TechArticle':
        return 'bg-[#f3e8fd] text-[#7627bb] border-[#e9d5ff]';
      case 'Service':
        return 'bg-[#e8f0fe] text-[#1a73e8] border-[#d2e3fc]';
      case 'LocalBusiness':
        return 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]';
      case 'FAQPage':
        return 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]';
      case 'Product':
        return 'bg-[#fce8e6] text-[#c5221f] border-[#fad2cf]';
      case 'Organization':
        return 'bg-[#e8f0fe] text-[#1967d2] border-[#d2e3fc]';
      default:
        return 'bg-[#f1f3f4] text-[#3c4043] border-[#dadce0]';
    }
  };

  return (
    <div className="bg-white rounded-lg border border-[#dadce0] overflow-hidden">
      {/* Auto-Fix All Callout Banner */}
      {onOpenFixAll && (
        <div className="p-3.5 sm:p-4 bg-[#f8fafd] text-[#202124] flex flex-wrap items-center justify-between gap-3 border-b border-[#dadce0]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-[#e8f0fe] text-[#1a73e8] border border-[#d2e3fc] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#1a73e8]" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-medium text-[#202124] flex items-center gap-2">
                <span>Auto-Fix All Pages & Generate Clean HTML</span>
                {totalIssuesCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#fef7e0] text-[#b06000] border border-[#feefc3]">
                    {totalIssuesCount} Issues Detected ({totalPagesWithIssues} Pages)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">
                    ✓ All Clean & Validated
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#5f6368]">
                Fix all SEO audit errors, enforce single H1, restore image alt tags, embed Schema.org JSON-LD, and generate full production-ready HTML for every page in your sitemap.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenFixAll}
            className="px-3.5 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>Fix All Pages & Download HTML</span>
          </button>
        </div>
      )}

      {/* Table Toolbar */}
      <div className="p-3 sm:p-4 border-b border-[#dadce0] bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Input */}
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="w-4 h-4 text-[#5f6368] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by URL or title..."
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-[#dadce0] rounded-md text-xs sm:text-sm focus:outline-none focus:border-[#1a73e8] focus:ring-1 focus:ring-[#1a73e8] text-[#202124]"
            />
          </div>

          {/* Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-3 py-1.5 bg-white border border-[#dadce0] rounded-md text-xs font-medium text-[#3c4043] focus:outline-none focus:border-[#1a73e8] cursor-pointer"
          >
            <option value="ALL">All Schema Types</option>
            <option value="TechArticle">TechArticle</option>
            <option value="Service">Service</option>
            <option value="FAQPage">FAQPage</option>
            <option value="LocalBusiness">LocalBusiness</option>
            <option value="Product">Product</option>
            <option value="Organization">Organization</option>
            <option value="WebPage">WebPage</option>
          </select>

          {/* Issue Filter */}
          <select
            value={issueFilter}
            onChange={(e) => setIssueFilter(e.target.value as any)}
            className="px-3 py-1.5 bg-white border border-[#dadce0] rounded-md text-xs font-medium text-[#3c4043] focus:outline-none focus:border-[#1a73e8] cursor-pointer"
          >
            <option value="ALL">All Status</option>
            <option value="ISSUES_ONLY">Has Issues</option>
            <option value="CLEAN_ONLY">Clean (0 Issues)</option>
          </select>

          {/* Audit Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as any)}
            className="px-3 py-1.5 bg-white border border-[#dadce0] rounded-md text-xs font-medium text-[#3c4043] focus:outline-none focus:border-[#1a73e8] cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            <option value="AEO/GEO">⚡ AEO / GEO AI Engine</option>
            <option value="Local SEO">📍 Local Map Pack (3-Pack)</option>
            <option value="SEO">Core Technical SEO</option>
            <option value="Schema">Schema.org Structured</option>
            <option value="Accessibility">Accessibility & Alt</option>
          </select>
        </div>

        <div className="text-xs text-[#5f6368]">
          Showing <span className="font-medium text-[#202124]">{sortedPages.length}</span> of {pages.length} pages
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#dadce0] bg-[#f8fafd] text-[#5f6368] font-medium text-[11px]">
              <th className="py-3 px-4">Status</th>
              <th 
                onClick={() => toggleSort('score')} 
                className="py-3 px-4 cursor-pointer hover:text-[#202124] select-none text-center"
              >
                <div className="flex items-center justify-center gap-1">
                  Overall Score
                  <ArrowUpDown className="w-3 h-3 text-[#5f6368]" />
                </div>
              </th>
              <th 
                onClick={() => toggleSort('url')} 
                className="py-3 px-4 cursor-pointer hover:text-[#202124] select-none"
              >
                <div className="flex items-center gap-1">
                  URL & Page Title
                  <ArrowUpDown className="w-3 h-3 text-[#5f6368]" />
                </div>
              </th>
              <th className="py-3 px-4">Schema Type</th>
              <th className="py-3 px-4 text-center">AEO & Map Pack</th>
              <th 
                onClick={() => toggleSort('issues')} 
                className="py-3 px-4 cursor-pointer hover:text-[#202124] select-none text-center"
              >
                <div className="flex items-center justify-center gap-1">
                  SEO Audit
                  <ArrowUpDown className="w-3 h-3 text-[#5f6368]" />
                </div>
              </th>
              <th 
                onClick={() => toggleSort('inlinks')} 
                className="py-3 px-4 cursor-pointer hover:text-[#202124] select-none text-center hidden md:table-cell"
              >
                <div className="flex items-center justify-center gap-1">
                  Inlinks / Outlinks
                  <ArrowUpDown className="w-3 h-3 text-[#5f6368]" />
                </div>
              </th>
              <th 
                onClick={() => toggleSort('words')} 
                className="py-3 px-4 cursor-pointer hover:text-[#202124] select-none text-right hidden lg:table-cell"
              >
                <div className="flex items-center justify-end gap-1">
                  Words
                  <ArrowUpDown className="w-3 h-3 text-[#5f6368]" />
                </div>
              </th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1f3f4]">
            {sortedPages.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center py-16 text-[#5f6368]">
                  <div className="flex flex-col items-center justify-center space-y-3">
                    <Globe className="w-8 h-8 text-[#dadce0]" />
                    <p className="text-sm font-medium text-[#3c4043]">
                      {pages.length === 0 ? 'No sitemap pages imported or crawled yet.' : 'No pages matching current search or filters.'}
                    </p>
                    <p className="text-xs text-[#5f6368] max-w-sm">
                      {pages.length === 0 
                        ? 'Import genuine URLs directly from your live XML sitemap or run a real-time site crawl.'
                        : 'Try adjusting your search query, schema type, or issue severity filter.'}
                    </p>
                    {pages.length === 0 && onImportSitemap && (
                      <button
                        type="button"
                        onClick={onImportSitemap}
                        className="mt-2 px-4 py-2 bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium rounded-md shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Import Real Sitemap Now</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              sortedPages.map((page) => {
                const criticalCount = page.issues.filter(i => i.type === 'critical').length;
                const warnCount = page.issues.filter(i => i.type === 'warning').length;

                return (
                  <tr key={page.url} className="hover:bg-[#f8fafd] transition-colors group">
                    {/* Status Code */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {page.statusCode >= 400 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#fce8e6] text-[#c5221f] border border-[#fad2cf]">
                          {page.statusCode} {page.statusCode === 404 ? 'Not Found' : page.statusCode === 403 ? 'Forbidden' : 'Error'}
                        </span>
                      ) : page.statusCode >= 300 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#fef7e0] text-[#b06000] border border-[#feefc3]">
                          {page.statusCode} Redirect
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">
                          {page.statusCode || 200} OK
                        </span>
                      )}
                    </td>

                    {/* Overall Comprehensive Score */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-center">
                      <div className="inline-flex flex-col items-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold font-mono border ${
                          (page.comprehensiveScore ?? page.healthScore ?? 80) >= 90
                            ? 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]'
                            : (page.comprehensiveScore ?? page.healthScore ?? 80) >= 80
                            ? 'bg-[#e8f0fe] text-[#1a73e8] border-[#d2e3fc]'
                            : (page.comprehensiveScore ?? page.healthScore ?? 80) >= 70
                            ? 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]'
                            : 'bg-[#fce8e6] text-[#c5221f] border-[#fad2cf]'
                        }`}>
                          <span>{page.comprehensiveScore ?? page.healthScore ?? 80}</span>
                          <span className="text-[10px] opacity-80 font-sans">({page.scoreGrade ?? 'B'})</span>
                        </span>
                        <div className="flex items-center gap-1 text-[9px] text-[#5f6368] mt-0.5 font-mono">
                          <span title="Technical SEO">SEO {page.seoScore ?? 90}</span>
                          <span>•</span>
                          <span title="Schema Graph">Sch {page.schemaScore ?? 75}</span>
                          <span>•</span>
                          <span title="AEO Engine">AEO {page.aeoScore ?? 70}</span>
                        </div>
                      </div>
                    </td>

                    {/* URL & Title */}
                    <td className="py-3.5 px-4 max-w-xs sm:max-w-md lg:max-w-lg">
                      <div className="flex items-center gap-1.5 font-medium text-[#202124] truncate">
                        <span className="truncate">{page.title || 'Untitled WebPage'}</span>
                        {page.isLiveFetched ? (
                          <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-medium bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">
                            LIVE
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[#5f6368] text-xs truncate flex items-center gap-1.5 mt-0.5">
                        <span className="truncate">{page.url}</span>
                        {page.htmlSizeBytes ? (
                          <span className="text-[10px] text-[#80868b] shrink-0">
                            ({(page.htmlSizeBytes / 1024).toFixed(1)} KB)
                          </span>
                        ) : null}
                        <a
                          href={page.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#5f6368] hover:text-[#1a73e8] opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <ExternalLink className="w-3 h-3 inline" />
                        </a>
                      </div>
                    </td>

                    {/* Schema Type */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-medium border ${getPageTypeBadge(page.pageType)}`}>
                        {page.pageType}
                      </span>
                    </td>

                    {/* AEO & Local Map Pack Signals */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {page.aeoScore !== undefined ? (
                          <span 
                            title={`Answer Engine (AEO/GEO) Readiness: ${page.aeoScore}%`}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium font-mono border ${
                              page.aeoScore >= 80 
                                ? 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]' 
                                : page.aeoScore >= 60 
                                ? 'bg-[#e8f0fe] text-[#1a73e8] border-[#d2e3fc]' 
                                : 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]'
                            }`}
                          >
                            ⚡ AEO {page.aeoScore}%
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#80868b] font-mono">—</span>
                        )}
                        {page.localMapPackScore !== undefined && (
                          <span 
                            title={`Google Local Map Pack (3-Pack) Readiness: ${page.localMapPackScore}%`}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium font-mono border ${
                              page.localMapPackScore >= 80 
                                ? 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]' 
                                : page.localMapPackScore >= 60 
                                ? 'bg-[#f3e8fd] text-[#7627bb] border-[#e9d5ff]' 
                                : 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]'
                            }`}
                          >
                            📍 Map {page.localMapPackScore}%
                          </span>
                        )}
                      </div>
                    </td>

                    {/* SEO Issues */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-center">
                      {page.issues.length === 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-[#e6f4ea] text-[#137333] border border-[#ceead6]">
                          <CheckCircle2 className="w-3 h-3" />
                          Passed
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenAudit(page)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-[#fce8e6] text-[#c5221f] border border-[#fad2cf] hover:bg-[#fad2cf] transition-colors cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5 text-[#c5221f]" />
                          <span>{page.issues.length} {page.issues.length === 1 ? 'issue' : 'issues'}</span>
                          {criticalCount > 0 && (
                            <span className="w-2 h-2 rounded-full bg-[#d93025]"></span>
                          )}
                        </button>
                      )}
                    </td>

                    {/* Link Graph Metrics */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-center hidden md:table-cell text-xs">
                      <span className="text-[#1a73e8] font-medium">{page.inlinksCount || 0} in</span>
                      <span className="text-[#dadce0] mx-1">/</span>
                      <span className="text-[#5f6368]">{page.outlinksCount || page.extractedLinks?.length || 0} out</span>
                    </td>

                    {/* Word Count */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-right hidden lg:table-cell text-xs text-[#5f6368]">
                      {page.wordCount?.toLocaleString() || 0} w
                    </td>

                    {/* Action Buttons */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1">
                        {onOpenHtml && (
                          <button
                            type="button"
                            onClick={() => onOpenHtml(page)}
                            className="p-1.5 text-[#5f6368] hover:text-[#1e8e3e] hover:bg-[#f1f3f4] border border-[#dadce0] rounded-md text-xs font-medium transition-colors cursor-pointer"
                            title="Inspect & Copy Clean HTML"
                          >
                            <Code2 className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenSchema(page)}
                          className="p-1.5 text-[#5f6368] hover:text-[#1a73e8] hover:bg-[#f1f3f4] border border-[#dadce0] rounded-md text-xs font-medium transition-colors cursor-pointer"
                          title="View & validate JSON-LD schema"
                        >
                          <FileCode2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenAudit(page)}
                          className="p-1.5 text-[#5f6368] hover:text-[#b06000] hover:bg-[#f1f3f4] border border-[#dadce0] rounded-md text-xs font-medium transition-colors cursor-pointer"
                          title="View detailed SEO audit"
                        >
                          <AlertTriangle className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenAiFix(page)}
                          className="p-1.5 text-[#1a73e8] hover:text-[#1557b0] hover:bg-[#e8f0fe] border border-[#dadce0] rounded-md text-xs font-medium transition-colors cursor-pointer"
                          title="AI Metadata & Schema Fix"
                        >
                          <Sparkles className="w-4 h-4" />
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
  );
}
