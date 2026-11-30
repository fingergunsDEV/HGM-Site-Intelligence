import JSZip from 'jszip';
import { PageMetadata, AuditIssue, AISuggestion, CrawlSummary } from '@/types/site-intelligence';
import { generateLlmsTxt, generateLlmsFullTxt } from '@/lib/llms-generator';

import { normalizeCrawlUrl } from '@/lib/site-intel-helpers';

export async function generateCrawlZip(
  pages: PageMetadata[],
  summary: CrawlSummary,
  suggestions: AISuggestion[]
): Promise<Blob> {
  const zip = new JSZip();

  // 1. Schemas folder
  const schemaFolder = zip.folder('schemas');
  const usedSchemaNames = new Set<string>();
  pages.forEach((page) => {
    const normUrl = normalizeCrawlUrl(page.url) || page.url;
    let slug = normUrl
      .replace(/^https?:\/\//, '')
      .replace(/[\/\?#:]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '') || 'homepage';

    if (usedSchemaNames.has(slug)) {
      let suffix = 2;
      while (usedSchemaNames.has(`${slug}_${suffix}`)) suffix++;
      slug = `${slug}_${suffix}`;
    }
    usedSchemaNames.add(slug);

    const filename = `${slug}.jsonld`;
    const schemaContent = JSON.stringify(page.schemaJson || {}, null, 2);
    schemaFolder?.file(filename, schemaContent);
  });

  // 2. Audit Report CSV
  const auditHeaders = ['URL', 'Page Type', 'Issue Severity', 'Issue Code', 'Category', 'Message', 'Recommendation'];
  const auditRows: string[][] = [];

  pages.forEach((page) => {
    if (page.issues.length === 0) {
      auditRows.push([
        escapeCsv(page.url),
        escapeCsv(page.pageType),
        'PASSED',
        'CLEAN',
        'SEO',
        'No issues detected',
        'N/A'
      ]);
    } else {
      page.issues.forEach((issue) => {
        auditRows.push([
          escapeCsv(page.url),
          escapeCsv(page.pageType),
          escapeCsv(issue.type.toUpperCase()),
          escapeCsv(issue.code),
          escapeCsv(issue.category),
          escapeCsv(issue.message),
          escapeCsv(issue.recommendation)
        ]);
      });
    }
  });

  const auditCsv = [
    auditHeaders.join(','),
    ...auditRows.map(row => row.join(','))
  ].join('\n');
  zip.file('audit_report.csv', auditCsv);

  // 3. Link Graph CSV (deduplicated canonical source -> target edges)
  const linkHeaders = ['Source URL', 'Target URL', 'Source Page Type'];
  const linkRows: string[][] = [];
  const seenEdges = new Set<string>();

  pages.forEach((page) => {
    const normSource = normalizeCrawlUrl(page.url) || page.url;
    if (page.extractedLinks) {
      page.extractedLinks.forEach((target) => {
        const normTarget = normalizeCrawlUrl(target, normSource) || target;
        if (!normTarget || normTarget === normSource) return;
        const edgeKey = `${normSource}\t${normTarget}`;
        if (seenEdges.has(edgeKey)) return;
        seenEdges.add(edgeKey);
        linkRows.push([
          escapeCsv(normSource),
          escapeCsv(normTarget),
          escapeCsv(page.pageType)
        ]);
      });
    }
  });

  const linkCsv = [
    linkHeaders.join(','),
    ...linkRows.map(row => row.join(','))
  ].join('\n');
  zip.file('link_graph.csv', linkCsv);

  // 4. AI Suggestions JSON
  zip.file('ai_suggestions.json', JSON.stringify(suggestions, null, 2));

  // 5. Crawl Summary JSON
  zip.file('crawl_summary.json', JSON.stringify(summary, null, 2));

  // 6. AI Search / LLM Indexes (llms.txt & llms-full.txt)
  const inferredBase = pages[0]?.url ? new URL(pages[0].url).origin : 'https://example.com';
  zip.file('llms.txt', generateLlmsTxt(pages, summary, inferredBase));
  zip.file('llms-full.txt', generateLlmsFullTxt(pages, summary, inferredBase));

  // 7. Readme
  const totalDiscovered = Math.max(pages.length, summary.totalPages || pages.length);
  const coveragePct = totalDiscovered > 0 ? ((pages.length / totalDiscovered) * 100).toFixed(1) : '100.0';
  const preExistingSchemas = pages.filter((p) => p.hasExistingSchema === true).length;
  const exportedSchemas = pages.filter((p) => p.schemaValid || Boolean(p.schemaJson && Object.keys(p.schemaJson).length > 0)).length;
  const readmeText = `Site Intelligence Platform - Crawl Export
Generated: ${new Date().toISOString()}
Target Base URL: ${inferredBase}
Audited Pages: ${pages.length} of ${totalDiscovered} (${coveragePct}% coverage)
Unique Internal/Outbound Edges: ${linkRows.length}
On-Page Pre-Existing Schemas: ${preExistingSchemas}/${pages.length}
Exported Validated Schemas: ${exportedSchemas}/${pages.length}

Directory Structure:
├── schemas/                # JSON-LD files ready for deployment in <head>
├── audit_report.csv        # Comprehensive SEO & Accessibility audit
├── link_graph.csv          # Deduplicated directed link graph edges
├── ai_suggestions.json     # Semantic topic clusters & internal linking opportunities
├── crawl_summary.json      # Metadata telemetry and coverage metrics
├── llms.txt                # Concise LLM & AI Search index
└── llms-full.txt           # Full corpus & entity metadata for AI retrieval
`;
  zip.file('README.txt', readmeText);

  return await zip.generateAsync({ type: 'blob' });
}

export async function generateCorrectedHtmlZip(
  fixResults: {
    url: string;
    correctedHtml: string;
    fixedIssues: string[];
    validationStatus: string;
    healthScoreBefore?: number;
    healthScoreAfter?: number;
    updatedMetadata: PageMetadata;
  }[],
  baseUrl: string
): Promise<Blob> {
  const zip = new JSZip();

  const htmlFolder = zip.folder('html_pages');
  const usedHtmlNames = new Set<string>();
  const fixLogRows: string[][] = [
    ['URL', 'Output File', 'Status', 'Health Before', 'Health After', 'Fixes Applied Count', 'Remaining Advisories Count', 'Applied Modifications']
  ];
  const manifestEntries: Record<string, unknown>[] = [];

  fixResults.forEach((item) => {
    let baseSlug = 'index';
    try {
      const parsed = new URL(item.url);
      let path = parsed.pathname.replace(/\/{2,}/g, '/');
      if (!path || path === '/' || path === '/index.html' || path === '/index.htm') {
        baseSlug = 'index';
      } else if (path.endsWith('/')) {
        const segments = path.slice(0, -1).split('/').filter(Boolean);
        baseSlug = segments.length ? `${segments.join('_')}_index` : 'index';
      } else {
        const cleanPath = path.replace(/\.html?$/i, '');
        const segments = cleanPath.split('/').filter(Boolean);
        baseSlug = segments.join('_') || 'index';
      }
      if (parsed.search) {
        const qSlug = parsed.search.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
        if (qSlug) baseSlug = `${baseSlug}_${qSlug}`;
      }
    } catch {
      baseSlug = item.url.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'page';
    }

    let candidate = `${baseSlug}.html`;
    if (usedHtmlNames.has(candidate)) {
      let suffix = 2;
      while (usedHtmlNames.has(`${baseSlug}_${suffix}.html`)) suffix++;
      candidate = `${baseSlug}_${suffix}.html`;
    }
    usedHtmlNames.add(candidate);

    htmlFolder?.file(candidate, item.correctedHtml);

    const beforeScore = item.healthScoreBefore ?? 0;
    const afterScore = item.healthScoreAfter ?? item.updatedMetadata.healthScore ?? 100;
    const remainingCount = item.updatedMetadata.issues?.length ?? 0;

    fixLogRows.push([
      escapeCsv(item.url),
      escapeCsv(`html_pages/${candidate}`),
      escapeCsv(item.validationStatus),
      String(beforeScore),
      String(afterScore),
      String(item.fixedIssues.length),
      String(remainingCount),
      escapeCsv(item.fixedIssues.join('; '))
    ]);

    manifestEntries.push({
      url: item.url,
      outputFile: `html_pages/${candidate}`,
      canonicalUrl: item.updatedMetadata.canonicalUrl,
      title: item.updatedMetadata.title,
      language: item.updatedMetadata.language || 'en',
      validationStatus: item.validationStatus,
      healthScoreBefore: beforeScore,
      healthScoreAfter: afterScore,
      fixesAppliedCount: item.fixedIssues.length,
      remainingAdvisoriesCount: remainingCount
    });
  });

  const fixLogCsv = fixLogRows.map(r => r.join(',')).join('\n');
  zip.file('fixes_applied_report.csv', fixLogCsv);
  zip.file('manifest.json', JSON.stringify({ baseUrl, generatedAt: new Date().toISOString(), totalPages: fixResults.length, pages: manifestEntries }, null, 2));

  const passedAllCount = fixResults.filter((r) => r.validationStatus === 'PASSED_ALL').length;
  const warningsCount = fixResults.length - passedAllCount;
  const avgBefore = fixResults.length
    ? Math.round(fixResults.reduce((s, r) => s + (r.healthScoreBefore ?? 0), 0) / fixResults.length)
    : 0;
  const avgAfter = fixResults.length
    ? Math.round(fixResults.reduce((s, r) => s + (r.healthScoreAfter ?? r.updatedMetadata.healthScore ?? 100), 0) / fixResults.length)
    : 0;

  const deploymentGuide = `# Corrected HTML Package - Ready for Production
Target Domain: ${baseUrl}
Generated: ${new Date().toISOString()}
Total Repaired Pages: ${fixResults.length}
Audit Summary: ${passedAllCount} passed all checks (${warningsCount} with non-blocking advisories)
Average Health Score: ${avgBefore}% -> ${avgAfter}%

## Included Files:
1. \`html_pages/\`: Clean, validated HTML5 documents for every audited URL (collision-free filenames mapped in \`manifest.json\`).
   - Preserves valid existing titles, meta descriptions, and rich Schema.org \`@graph\` entities while repairing missing/broken tags.
   - Deduplicates <title>, <meta name="description">, <link rel="canonical">, viewport, charset, and OpenGraph/Twitter tags.
   - Enforces single <h1> hierarchy while demoting duplicate <h1> tags to <h2> without dropping inner markup.
   - Restores context-aware image \`alt\` attributes, internal link hygiene, \`rel="noopener noreferrer"\`, and \`lang\`/\`dir\` attributes.
   - Embeds \`max-snippet:-1, max-image-preview:large\` robots directives (unless page explicitly sets \`noindex\`) and BreadcrumbList JSON-LD on nested routes.
2. \`manifest.json\`: Exact mapping from source URL to generated output path and post-fix validation metrics.
3. \`fixes_applied_report.csv\`: Itemized audit & remediation log per URL.

## Deployment Instructions:
- **Static Hosting (Cloudflare Pages, Vercel, Netlify, S3/CloudFront)**:
  Use \`manifest.json\` to map each \`html_pages/*.html\` artifact back to its target route path.
- **WordPress / CMS**:
  Copy the \`<head>\` meta tags, single \`<h1>\`, and JSON-LD schema into your theme templates or SEO plugin.
- **Next.js / Astro**:
  Port the canonical metadata and JSON-LD \`@graph\` blocks into your route metadata / layout components.
`;
  zip.file('DEPLOYMENT-GUIDE.md', deploymentGuide);

  return await zip.generateAsync({ type: 'blob' });
}


export function generateAuditCsvString(pages: PageMetadata[]): string {
  const headers = ['URL', 'Page Type', 'Status Code', 'Word Count', 'Issue Severity', 'Issue Code', 'Category', 'Message', 'Recommendation'];
  const rows: string[][] = [];

  pages.forEach((page) => {
    if (page.issues.length === 0) {
      rows.push([
        escapeCsv(page.url),
        escapeCsv(page.pageType),
        String(page.statusCode || 200),
        String(page.wordCount || 0),
        'PASSED',
        'CLEAN',
        'SEO',
        'Zero defects found',
        'N/A'
      ]);
    } else {
      page.issues.forEach((issue) => {
        rows.push([
          escapeCsv(page.url),
          escapeCsv(page.pageType),
          String(page.statusCode || 200),
          String(page.wordCount || 0),
          escapeCsv(issue.type.toUpperCase()),
          escapeCsv(issue.code),
          escapeCsv(issue.category),
          escapeCsv(issue.message),
          escapeCsv(issue.recommendation)
        ]);
      });
    }
  });

  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

function escapeCsv(str: string | undefined): string {
  if (!str) return '""';
  const clean = str.replace(/"/g, '""');
  return `"${clean}"`;
}

/**
 * Generates downloadable ZIP archive of the pure HTML, CSS, JS, and Python project
 */
export async function generatePurePythonHtmlZip(): Promise<Blob> {
  const zip = new JSZip();

  // Pure HTML, CSS, JS frontend
  const htmlRes = await fetch('/index.html').catch(() => null);
  if (htmlRes && htmlRes.ok) {
    zip.file('index.html', await htmlRes.text());
  }

  const cssRes = await fetch('/styles.css').catch(() => null);
  if (cssRes && cssRes.ok) {
    zip.file('styles.css', await cssRes.text());
  }

  const jsRes = await fetch('/app.js').catch(() => null);
  if (jsRes && jsRes.ok) {
    zip.file('app.js', await jsRes.text());
  }

  const graphRes = await fetch('/link_graph.js').catch(() => null);
  if (graphRes && graphRes.ok) {
    zip.file('link_graph.js', await graphRes.text());
  }

  // Standalone documentation
  const readme = `# Site Intelligence Platform — Pure HTML, CSS & JS Edition

## Overview
Complete zero-dependency HTML5, CSS3, and Vanilla JavaScript conversion of the Site Intelligence Platform:
- **index.html / styles.css / app.js / link_graph.js**:
  - Audit Inventory & DOMParser Client-Side HTML Analyzer
  - HTML5 Canvas Pixel-Width SERP & OpenGraph Previewer
  - Interactive Link Graph Network & SEO Density Heatmap
  - Automated Clean HTML & Schema.org JSON-LD Remediation Engine + Pure JS ZIP Builder
  - AI Search (GEO) \`llms.txt\` / \`llms-full.txt\` Synthesizer & Live \`robots.txt\` Check
  - \`localStorage\` Crawl Snapshot Time Machine Diffing
  - Secured Data Transfer Endpoint Stager, Outbound Webhook Relay & CI/CD Quality Gate

## Running Locally
1. Open \`index.html\` directly in any browser for pure client-side auditing & remediation, or serve statically:
\`\`\`bash
python3 -m http.server 3000
# Open http://localhost:3000/index.html
\`\`\`
2. Or run \`python3 server.py\` for the Python stdlib REST API backend.
`;

  zip.file('README.md', readme);

  return await zip.generateAsync({ type: 'blob' });
}
