import * as cheerio from 'cheerio';
import { PageMetadata, AuditIssue, PageType, CodebaseItem } from '@/types/site-intelligence';
import { auditPage, generateSchema } from './crawler-engine';
import {
  auditImagesSeparatingChrome,
  detectPageLanguage,
  detectPageType,
  extractAllJsonLd,
  normalizeCrawlUrl
} from './site-intel-helpers';

/**
 * Parses raw HTML string into structured PageMetadata and runs technical SEO audit
 */
export function parseAndAuditHtml(
  html: string,
  urlOrPath: string = 'https://holisticgrowthmarketing.com/custom-page.html'
): PageMetadata {
  let rawUrl = urlOrPath;
  if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
    rawUrl = `https://holisticgrowthmarketing.com${rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl}`;
  }
  const url = normalizeCrawlUrl(rawUrl) || rawUrl;
  const $ = cheerio.load(html);

  const title = $('title').first().text().trim();
  const metaDescription =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    '';
  const rawCanonical = $('link[rel="canonical"]').attr('href')?.trim() || '';
  const canonicalUrl = rawCanonical ? normalizeCrawlUrl(rawCanonical, url) || rawCanonical : '';

  const ogTitle = $('meta[property="og:title"]').attr('content')?.trim();
  const ogDescription = $('meta[property="og:description"]').attr('content')?.trim();
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim();

  const h1: string[] = [];
  $('h1').each((_, el) => {
    const t = $(el).text().trim();
    if (t) h1.push(t);
  });

  const h2: string[] = [];
  $('h2').each((_, el) => {
    const t = $(el).text().trim();
    if (t) h2.push(t);
  });

  const imgAudit = auditImagesSeparatingChrome($, url);

  const linkSet = new Set<string>();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (
      href &&
      !href.startsWith('#') &&
      !href.startsWith('javascript:') &&
      !href.startsWith('mailto:') &&
      !href.startsWith('tel:')
    ) {
      const normalized = normalizeCrawlUrl(href, url);
      if (normalized && normalized !== url) {
        linkSet.add(normalized);
      }
    }
  });
  const extractedLinks = Array.from(linkSet);

  // Extract & preserve all JSON-LD blocks (including @graph) before modifying DOM
  const { schemaJson: extractedSchemaJson, hasExistingSchema, schemaTypes } = extractAllJsonLd($);

  const $textCopy = cheerio.load(html);
  $textCopy('script, style, noscript, svg').remove();
  const bodyText = $textCopy('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

  const language = detectPageLanguage(url, $, title);
  const pageType = detectPageType(url, title, h1[0] || '', $, schemaTypes);

  let baseOrigin = 'https://holisticgrowthmarketing.com';
  try {
    baseOrigin = new URL(url).origin;
  } catch {
    // keep default
  }

  const schemaJson = hasExistingSchema
    ? extractedSchemaJson
    : generateSchema(
        {
          url,
          title: title || 'Web Page',
          pageType,
          metaDescription,
          h1,
          wordCount,
          language
        },
        baseOrigin
      );
  const schemaValid = Boolean(schemaJson && Object.keys(schemaJson).length > 0);

  // Assemble PageMetadata
  const metadata: PageMetadata = {
    url,
    title,
    metaDescription,
    canonicalUrl,
    h1,
    h2,
    ogTitle,
    ogDescription,
    ogImage,
    wordCount,
    statusCode: 200,
    loadTimeMs: 0,
    pageType,
    language,
    inlinksCount: 1,
    outlinksCount: extractedLinks.length,
    schemaValid,
    hasExistingSchema,
    schemaJson,
    issues: [],
    extractedLinks,
    imagesWithoutAlt: imgAudit.imagesWithoutAlt,
    totalImages: imgAudit.totalImages,
    contentImagesWithoutAlt: imgAudit.contentImagesWithoutAlt,
    templateImagesWithoutAlt: imgAudit.templateChromeImagesWithoutAlt,
    rawHtml: html
  };

  // Run audit engine
  const issues = auditPage(metadata);

  // Additional HTML-specific audits
  if (!html.includes('<!DOCTYPE html>')) {
    issues.push({
      id: `doctype-missing-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'DOCTYPE_MISSING',
      category: 'Performance',
      message: 'Missing standard <!DOCTYPE html> declaration.',
      recommendation: 'Add <!DOCTYPE html> at the very beginning of the document to trigger standards mode.'
    });
  }

  if (!/<html[^>]*lang=["'][^"']+["']/i.test(html)) {
    issues.push({
      id: `lang-missing-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'HTML_LANG_MISSING',
      category: 'Accessibility',
      message: 'The <html> element is missing a lang attribute (e.g. lang="en").',
      recommendation: 'Declare <html lang="en"> for internationalization and screen reader compatibility.'
    });
  }

  if (!/<meta[^>]*name=["']viewport["']/i.test(html)) {
    issues.push({
      id: `viewport-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'VIEWPORT_MISSING',
      category: 'Performance',
      message: 'Missing responsive viewport meta tag.',
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> in <head>.'
    });
  }

  metadata.issues = issues;
  return metadata;
}

/**
 * Injects or updates a <title> tag in the HTML head
 */
export function injectTitle(html: string, newTitle: string): string {
  if (/<title[^>]*>[\s\S]*?<\/title>/i.test(html)) {
    return html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${newTitle}</title>`);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `  <title>${newTitle}</title>\n</head>`);
  }
  return `<title>${newTitle}</title>\n` + html;
}

/**
 * Injects or updates meta description in HTML head
 */
export function injectMetaDescription(html: string, description: string): string {
  const metaTag = `<meta name="description" content="${description}">`;
  if (/<meta[^>]*name=["']description["'][^>]*>/i.test(html)) {
    return html.replace(/<meta[^>]*name=["']description["'][^>]*content=["'][^"']*["'][^>]*>/i, metaTag);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `  ${metaTag}\n</head>`);
  }
  return `${metaTag}\n` + html;
}

/**
 * Injects or updates canonical URL link in HTML head
 */
export function injectCanonical(html: string, canonicalUrl: string): string {
  const linkTag = `<link rel="canonical" href="${canonicalUrl}">`;
  if (/<link[^>]*rel=["']canonical["'][^>]*>/i.test(html)) {
    return html.replace(/<link[^>]*rel=["']canonical["'][^>]*href=["'][^"']*["'][^>]*>/i, linkTag);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `  ${linkTag}\n</head>`);
  }
  return `${linkTag}\n` + html;
}

/**
 * Injects OpenGraph meta tags in HTML head
 */
export function injectOpenGraph(
  html: string,
  og: { title?: string; description?: string; image?: string; url?: string }
): string {
  const tags: string[] = [];
  if (og.title) tags.push(`  <meta property="og:title" content="${og.title}">`);
  if (og.description) tags.push(`  <meta property="og:description" content="${og.description}">`);
  if (og.image) tags.push(`  <meta property="og:image" content="${og.image}">`);
  if (og.url) tags.push(`  <meta property="og:url" content="${og.url}">`);
  tags.push('  <meta property="og:type" content="website">');

  const block = tags.join('\n');
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${block}\n</head>`);
  }
  return block + '\n' + html;
}

/**
 * Injects JSON-LD Schema Script in HTML head
 */
export function injectJsonLd(html: string, schema: Record<string, any>): string {
  const scriptTag = `  <script type="application/ld+json">\n${JSON.stringify(schema, null, 2).split('\n').map(l => '  ' + l).join('\n')}\n  </script>`;
  if (/<script\s+[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i.test(html)) {
    return html.replace(/<script\s+[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i, scriptTag.trim());
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${scriptTag}\n</head>`);
  }
  return `${scriptTag}\n` + html;
}

/**
 * Fixes missing alt attributes on <img> tags
 */
export function fixMissingImageAlts(html: string, defaultAlt: string = 'Illustrative graphic for content section'): string {
  return html.replace(/<img\s+([^>]*?)>/gi, (fullMatch, attrs) => {
    if (!/alt=["']/i.test(attrs)) {
      return `<img ${attrs} alt="${defaultAlt}">`;
    }
    // If alt is empty: alt=""
    if (/alt=["']\s*["']/i.test(attrs)) {
      return `<img ${attrs.replace(/alt=["']\s*["']/i, `alt="${defaultAlt}"`)}>`;
    }
    return fullMatch;
  });
}

/**
 * Initial Default Codebase Template File Tree
 */
export const INITIAL_CODEBASE_FILES: CodebaseItem[] = [
  {
    id: 'root-dir',
    name: 'project-root',
    path: '/',
    type: 'directory',
    parentId: null
  },
  {
    id: 'file-index-html',
    name: 'index.html',
    path: '/index.html',
    type: 'file',
    extension: 'html',
    parentId: 'root-dir',
    size: 2150,
    lastModified: 'Today',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Holistic Growth Marketing | Scale Organic Traffic & Revenue</title>
  <meta name="description" content="Holistic growth marketing strategies integrating technical SEO, schema optimization, content clustering, and CRO for high-growth B2B brands.">
  <link rel="canonical" href="https://holisticgrowthmarketing.com/">
  <meta property="og:title" content="Holistic Growth Marketing | Scale Organic Traffic">
  <meta property="og:description" content="Data-driven technical SEO, entity architecture, and organic conversion pipelines.">
  <meta property="og:type" content="website">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Holistic Growth Marketing",
    "url": "https://holisticgrowthmarketing.com/",
    "logo": "https://holisticgrowthmarketing.com/assets/logo.png",
    "description": "Enterprise Technical SEO and Organic Growth Consultancy"
  }
  </script>
</head>
<body class="font-sans antialiased text-slate-900 bg-white">
  <header>
    <nav>
      <a href="/">Home</a>
      <a href="/services/technical-seo.html">Technical SEO</a>
      <a href="/blog/internal-linking-guide.html">Blog</a>
      <a href="/contact.html">Contact</a>
    </nav>
  </header>

  <main>
    <section class="hero">
      <h1>Data-Driven Holistic Growth Marketing</h1>
      <p>Transform organic search visibility into sustainable recurring revenue pipelines through technical precision and semantic authority.</p>
      <img src="https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800" alt="Holistic growth analytics chart and organic search traffic metrics" width="800" height="450">
    </section>

    <section class="pillars">
      <h2>Our 4-Pillar Growth Engine</h2>
      <p>From deep architectural crawl audits to automated schema graph deployment, we eliminate indexing friction and command top SERP rankings.</p>
    </section>
  </main>
</body>
</html>`
  },
  {
    id: 'file-about-html',
    name: 'about.html',
    path: '/about.html',
    type: 'file',
    extension: 'html',
    parentId: 'root-dir',
    size: 1420,
    lastModified: 'Today',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>About Holistic Growth Marketing | Enterprise SEO Agency</title>
  <meta name="description" content="Learn about our team of data scientists, SEO engineers, and content architects dedicated to scaling enterprise search visibility.">
  <link rel="canonical" href="https://holisticgrowthmarketing.com/about.html">
</head>
<body>
  <h1>About Our Growth Philosophy</h1>
  <p>We blend graph theory, semantic web standards, and conversion rate optimization to build enduring search advantages for modern companies.</p>
  <img src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800" alt="Our executive strategy team collaborating on technical SEO architecture">
</body>
</html>`
  },
  {
    id: 'dir-services',
    name: 'services',
    path: '/services',
    type: 'directory',
    parentId: 'root-dir'
  },
  {
    id: 'file-service-tech-seo',
    name: 'technical-seo.html',
    path: '/services/technical-seo.html',
    type: 'file',
    extension: 'html',
    parentId: 'dir-services',
    size: 2600,
    lastModified: 'Today',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Enterprise Technical SEO Audits & Implementation Services</title>
  <meta name="description" content="Fix crawl budgets, rendering bottlenecks, core web vitals, and structured data hierarchy to dominate organic search results.">
  <link rel="canonical" href="https://holisticgrowthmarketing.com/services/technical-seo.html">
</head>
<body>
  <header>
    <a href="/">Home</a> | <a href="/services/technical-seo.html">Technical SEO</a>
  </header>
  <main>
    <h1>Technical SEO Architecture & Auditing</h1>
    <p>Comprehensive code-level diagnosis of server response times, canonical loops, orphan pages, and JavaScript rendering barriers.</p>
    
    <h2>Crawl Optimization & Log Analysis</h2>
    <p>We analyze server log files and Googlebot access patterns to eliminate wasted crawl budget and ensure vital high-converting assets are indexed rapidly.</p>

    <img src="https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800" alt="Server log analysis dashboard illustrating crawl frequency">
  </main>
</body>
</html>`
  },
  {
    id: 'dir-blog',
    name: 'blog',
    path: '/blog',
    type: 'directory',
    parentId: 'root-dir'
  },
  {
    id: 'file-blog-internal-linking',
    name: 'internal-linking-guide.html',
    path: '/blog/internal-linking-guide.html',
    type: 'file',
    extension: 'html',
    parentId: 'dir-blog',
    size: 3200,
    lastModified: 'Today',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>The Definitive Guide to Internal Link Graphs for SEO (2026)</title>
  <meta name="description" content="How to structure internal PageRank flow, eliminate orphan pages, and build algorithmic topic relevance across your website.">
  <link rel="canonical" href="https://holisticgrowthmarketing.com/blog/internal-linking-guide.html">
</head>
<body>
  <article>
    <h1>The Definitive Guide to Internal Link Graphs</h1>
    <p>Internal linking is the single most controllable lever in technical SEO. By structuring internal equity flow and semantic anchor relationships, search crawlers understand topical hierarchy instantaneously.</p>

    <h2>Hub & Spoke Architecture</h2>
    <p>Connecting pillar articles directly with cluster subtopics concentrates domain authority and prevents crawl fragmentation.</p>

    <img src="https://images.unsplash.com/photo-1504868584819-f8e8b4b6d7e3?w=800" alt="Network graph visualization of internal link relationships">
  </article>
</body>
</html>`
  },
  {
    id: 'file-sitemap-xml',
    name: 'sitemap.xml',
    path: '/sitemap.xml',
    type: 'file',
    extension: 'xml',
    parentId: 'root-dir',
    size: 980,
    lastModified: 'Today',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://holisticgrowthmarketing.com/</loc>
    <lastmod>2026-08-24</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://holisticgrowthmarketing.com/about.html</loc>
    <lastmod>2026-08-20</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://holisticgrowthmarketing.com/services/technical-seo.html</loc>
    <lastmod>2026-08-22</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://holisticgrowthmarketing.com/blog/internal-linking-guide.html</loc>
    <lastmod>2026-08-24</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>`
  },
  {
    id: 'file-robots-txt',
    name: 'robots.txt',
    path: '/robots.txt',
    type: 'file',
    extension: 'txt',
    parentId: 'root-dir',
    size: 240,
    lastModified: 'Today',
    content: `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /api/
Disallow: /checkout/

Sitemap: https://holisticgrowthmarketing.com/sitemap.xml`
  },
  {
    id: 'file-styles-css',
    name: 'styles.css',
    path: '/styles.css',
    type: 'file',
    extension: 'css',
    parentId: 'root-dir',
    size: 8740,
    lastModified: 'Today',
    content: `/* Site Intelligence Platform — Pure CSS Design System */
:root {
  --bg-primary: #0f172a;
  --bg-secondary: #1e293b;
  --text-primary: #f8fafc;
  --accent-cyan: #06b6d4;
  --accent-blue: #3b82f6;
  --accent-emerald: #10b981;
}
body { font-family: sans-serif; background: var(--bg-primary); color: var(--text-primary); }`
  },
  {
    id: 'file-app-js',
    name: 'app.js',
    path: '/app.js',
    type: 'file',
    extension: 'js',
    parentId: 'root-dir',
    size: 18600,
    lastModified: 'Today',
    content: `// Site Intelligence Platform — Pure Vanilla JS Controller
document.addEventListener('DOMContentLoaded', () => {
  console.log('[Site Intelligence] Pure Vanilla Web Engine initialized.');
});`
  },
  {
    id: 'file-link-graph-js',
    name: 'link_graph.js',
    path: '/link_graph.js',
    type: 'file',
    extension: 'js',
    parentId: 'root-dir',
    size: 7400,
    lastModified: 'Today',
    content: `// Interactive HTML5 Canvas Link Graph Engine
class LinkGraphVisualizer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
  }
}`
  },
  {
    id: 'file-crawler-py',
    name: 'crawler.py',
    path: '/crawler.py',
    type: 'file',
    extension: 'py',
    parentId: 'root-dir',
    size: 15200,
    lastModified: 'Today',
    content: `#!/usr/bin/env python3
"""Site Intelligence Platform — Python Multi-threaded Crawler"""
import urllib.request, urllib.parse, re, json, gzip
from html.parser import HTMLParser
from concurrent.futures import ThreadPoolExecutor

def crawl_site(sitemap_url, concurrency=6, max_pages=150):
    print(f"Crawling sitemap {sitemap_url} with {concurrency} threads...")
    return []`
  },
  {
    id: 'file-audit-engine-py',
    name: 'audit_engine.py',
    path: '/audit_engine.py',
    type: 'file',
    extension: 'py',
    parentId: 'root-dir',
    size: 12700,
    lastModified: 'Today',
    content: `#!/usr/bin/env python3
"""Site Intelligence Platform — Python SEO, AEO, and Schema Audit Engine"""
def audit_page(page):
    issues = []
    # Audits Title, Meta Description, Headings, Schema.org, AEO/GEO
    return issues`
  },
  {
    id: 'file-schema-gen-py',
    name: 'schema_generator.py',
    path: '/schema_generator.py',
    type: 'file',
    extension: 'py',
    parentId: 'root-dir',
    size: 5900,
    lastModified: 'Today',
    content: `#!/usr/bin/env python3
"""Site Intelligence Platform — Python Schema.org Synthesizer"""
def generate_schema(page, base_url="https://holisticgrowthmarketing.com"):
    return {
        "@context": "https://schema.org",
        "@type": page.get("pageType", "WebPage"),
        "name": page.get("title")
    }`
  },
  {
    id: 'file-html-fixer-py',
    name: 'html_fixer.py',
    path: '/html_fixer.py',
    type: 'file',
    extension: 'py',
    parentId: 'root-dir',
    size: 6800,
    lastModified: 'Today',
    content: `#!/usr/bin/env python3
"""Site Intelligence Platform — Python HTML Remediation Engine"""
import re, json
def fix_html(html, page_metadata, base_url="https://holisticgrowthmarketing.com"):
    # Fixes titles, canonicals, alt tags, and embeds JSON-LD
    return html, ["Remediated HTML markup"]`
  },
  {
    id: 'file-server-py',
    name: 'server.py',
    path: '/server.py',
    type: 'file',
    extension: 'py',
    parentId: 'root-dir',
    size: 6300,
    lastModified: 'Today',
    content: `#!/usr/bin/env python3
"""Site Intelligence Platform — Python HTTP Server & REST API"""
import http.server, socketserver, json, os

def run_server(port=3000):
    print(f"Site Intelligence Platform (Python) listening on http://localhost:{port}")
    # Hosts UI and REST endpoints`
  },
  {
    id: 'file-cli-py',
    name: 'cli.py',
    path: '/cli.py',
    type: 'file',
    extension: 'py',
    parentId: 'root-dir',
    size: 2800,
    lastModified: 'Today',
    content: `#!/usr/bin/env python3
"""Site Intelligence Platform — Python CLI Runner"""
import argparse
# python3 cli.py --sitemap https://holisticgrowthmarketing.com/sitemap.xml --output report.json`
  },
  {
    id: 'file-requirements-txt',
    name: 'requirements.txt',
    path: '/requirements.txt',
    type: 'file',
    extension: 'txt',
    parentId: 'root-dir',
    size: 320,
    lastModified: 'Today',
    content: `# Optional Python enhancements
beautifulsoup4>=4.12.0
requests>=2.31.0
google-genai>=2.4.0`
  }
];
