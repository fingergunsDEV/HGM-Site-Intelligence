import * as cheerio from 'cheerio';
import { PageMetadata, AuditIssue, PageType } from '@/types/site-intelligence';
import { auditPage, computeDeepPageDiagnostics } from './crawler-engine';
import {
  auditImagesSeparatingChrome,
  buildFallbackSchema,
  detectPageLanguage,
  extractAllJsonLd,
  normalizeCrawlUrl
} from './site-intel-helpers';

export interface PageFixResult {
  url: string;
  originalHtml: string;
  originalIssues: AuditIssue[];
  fixedIssues: string[];
  correctedHtml: string;
  updatedMetadata: PageMetadata;
  validationStatus: 'PASSED_ALL' | 'WARNINGS_REMAINING';
  healthScoreBefore: number;
  healthScoreAfter: number;
}

export interface FixAllSummary {
  totalPages: number;
  totalIssuesFixed: number;
  criticalIssuesResolved: number;
  warningIssuesResolved: number;
  noticeIssuesResolved: number;
  pagesFixed: PageFixResult[];
  overallHealthScoreBefore: number;
  overallHealthScoreAfter: number;
}

const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);

function trimToWordBoundary(text: string, maxLen: number, ellipsis = ''): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const budget = Math.max(10, maxLen - ellipsis.length);
  const sliced = clean.slice(0, budget);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(budget * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,\s:;|–—-]+$/g, '')}${ellipsis}`;
}

function escapeJsonForHtmlScript(obj: unknown): string {
  return JSON.stringify(obj, null, 2).replace(/<\/script/gi, '<\\/script');
}

export function deriveBrandName(
  $?: cheerio.CheerioAPI | null,
  rawTitle = '',
  baseUrl = ''
): string {
  const ogSiteName = $ ? $('meta[property="og:site_name"]').first().attr('content')?.trim() : '';
  if (ogSiteName && ogSiteName.length >= 2 && ogSiteName.length <= 60) {
    return ogSiteName;
  }

  // Only split on explicit spaced brand separators, never bare hyphens inside words
  const brandSepMatch = rawTitle.match(/\s(?:\||—|–|-)\s([^|—–-]+)$/);
  if (brandSepMatch && brandSepMatch[1]) {
    const tail = brandSepMatch[1].trim();
    if (tail.length >= 2 && tail.length <= 50) {
      return tail;
    }
  }

  try {
    const host = new URL(baseUrl).hostname.replace(/^www\./i, '');
    if (host === 'holisticgrowthmarketing.com') return 'Holistic Growth Marketing';
    if (host === 'jasongibson.dev') return 'Jason Gibson';
    return host;
  } catch {
    return 'Website';
  }
}

function deriveSlugSubject(url: string): string {
  try {
    const parsed = new URL(url);
    const segments = decodeURIComponent(parsed.pathname)
      .replace(/\/index\.html?$/i, '')
      .replace(/\.html?$/i, '')
      .split('/')
      .filter((s) => s && !/^(ar|en|fr|es|de|it|pt)$/i.test(s));
    if (segments.length === 0) return '';
    const last = segments[segments.length - 1];
    return last
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  } catch {
    return '';
  }
}

function isNonLatinText(text: string): boolean {
  return /[^\u0000-\u024F\s\p{P}\p{S}]/u.test(text);
}

// Optimize <title> non-destructively (preserve valid titles, never mangle hyphenated words or non-English copy)
export function optimizeTitle(
  rawTitle: string,
  url: string,
  h1: string[],
  pageType: PageType,
  brandName = ''
): string {
  const cleanRaw = (rawTitle || '').replace(/\s+/g, ' ').trim();
  const brand = (brandName || '').trim();
  const isGenericTitle = /^(?:untitled(?:\s+page)?|home|index|document|page|welcome)$/i.test(cleanRaw);

  // Preserve valid titles already within SERP limits (30–65 chars)
  if (cleanRaw && !isGenericTitle && cleanRaw.length >= 30 && cleanRaw.length <= 65) {
    return cleanRaw;
  }

  // If valid title is just slightly long (> 65 chars), trim cleanly at word boundary without erasing brand/intent
  if (cleanRaw && !isGenericTitle && cleanRaw.length > 65) {
    return trimToWordBoundary(cleanRaw, 60);
  }

  // Determine base subject
  let subject = !isGenericTitle ? cleanRaw : '';
  if (!subject) {
    subject = (h1?.[0] || '').replace(/\s+/g, ' ').trim();
  }
  if (!subject) {
    subject = deriveSlugSubject(url) || brand || 'Overview';
  }

  // Respect non-Latin / multilingual pages without injecting English suffixes
  if (isNonLatinText(subject) || (brand && isNonLatinText(brand))) {
    const candidate = brand && !subject.includes(brand) ? `${subject} | ${brand}` : subject;
    return trimToWordBoundary(candidate, 60);
  }

  let candidate = subject;
  if (brand && !candidate.toLowerCase().includes(brand.toLowerCase())) {
    const withBrand = `${candidate} | ${brand}`;
    if (withBrand.length <= 60) {
      candidate = withBrand;
    } else {
      const budget = 60 - ` | ${brand}`.length;
      if (budget >= 20) {
        candidate = `${trimToWordBoundary(candidate, budget)} | ${brand}`;
      } else {
        candidate = trimToWordBoundary(candidate, 60);
      }
    }
  }

  if (candidate.length < 30 && brand) {
    const qualifier =
      pageType === 'TechArticle'
        ? 'Technical Guide'
        : pageType === 'Service'
        ? 'Services & Solutions'
        : pageType === 'FAQPage'
        ? 'Frequently Asked Questions'
        : pageType === 'AboutPage'
        ? 'About Us'
        : pageType === 'ContactPage'
        ? 'Contact & Support'
        : 'Official Overview';

    const expanded = candidate.includes(brand)
      ? `${subject} — ${qualifier} | ${brand}`
      : `${subject} — ${qualifier}`;
    if (expanded.length <= 60) {
      candidate = expanded;
    }
  }

  return trimToWordBoundary(candidate, 60);
}

// Optimize <meta name="description"> non-destructively (70–160 chars, prefers real DOM copy over boilerplate)
export function optimizeMetaDescription(
  rawDesc: string,
  title: string,
  pageType: PageType,
  url: string,
  brandName = '',
  domSnippet = '',
  lang = 'en'
): string {
  const cleanRaw = (rawDesc || '').replace(/\s+/g, ' ').trim();

  // Preserve valid descriptions already within healthy bounds
  if (cleanRaw.length >= 70 && cleanRaw.length <= 160) {
    return cleanRaw;
  }

  // Trim overly long existing descriptions cleanly at a word boundary
  if (cleanRaw.length > 160) {
    return trimToWordBoundary(cleanRaw, 157, '...');
  }

  // Try extracting real opening copy from page DOM before falling back
  const cleanDom = (domSnippet || '').replace(/\s+/g, ' ').trim();
  if (cleanDom.length >= 70) {
    return trimToWordBoundary(cleanDom, 157, cleanDom.length > 157 ? '...' : '');
  }

  const brand = (brandName || '').trim() || 'our team';
  const subject =
    title.split(/\s(?:\||—|–)\s/)[0].trim() || deriveSlugSubject(url) || brand;

  // For non-English pages without an English fallback requested, combine existing DOM snippet & title cleanly
  if (lang !== 'en' || isNonLatinText(subject) || isNonLatinText(cleanRaw)) {
    const combined = [cleanRaw, cleanDom, subject, brand].filter(Boolean).join(' — ');
    return trimToWordBoundary(combined, 157);
  }

  let desc = '';
  switch (pageType) {
    case 'TechArticle':
      desc = `Explore ${subject} from ${brand}. Read detailed technical guidance, structured architecture notes, and practical implementation steps.`;
      break;
    case 'Service':
      desc = `Discover ${subject} by ${brand}. Review core capabilities, deliverables, and technical implementation standards built for measurable growth.`;
      break;
    case 'LocalBusiness':
      desc = `Visit ${subject} (${brand}). Find verified location details, hours, services, and direct contact information.`;
      break;
    case 'FAQPage':
      desc = `Find clear answers to frequently asked questions about ${subject} from ${brand}, including setup guidance and best practices.`;
      break;
    case 'AboutPage':
      desc = `Learn about ${brand}—our engineering standards, team background, and mission powering ${subject}.`;
      break;
    case 'ContactPage':
      desc = `Get in touch with ${brand} for inquiries, support, and technical consultations regarding ${subject}.`;
      break;
    default:
      desc = `Explore ${subject} at ${brand}. Access verified documentation, structured resources, and key service details.`;
      break;
  }

  return trimToWordBoundary(desc, 157, desc.length > 157 ? '...' : '');
}

// Generate contextual alt text from DOM clues, logo detection, and filename
export function generateContextualAlt(
  imgEl: cheerio.Cheerio<any>,
  $: cheerio.CheerioAPI,
  pageTitle: string,
  brandName: string,
  index: number
): { alt: string; decorative: boolean } {
  const ariaLabel = imgEl.attr('aria-label')?.trim();
  if (ariaLabel) return { alt: ariaLabel, decorative: false };

  const titleAttr = imgEl.attr('title')?.trim();
  if (titleAttr) return { alt: titleAttr, decorative: false };

  const dataAlt = imgEl.attr('data-alt')?.trim();
  if (dataAlt) return { alt: dataAlt, decorative: false };

  const figCaption = imgEl.closest('figure').find('figcaption').first().text().replace(/\s+/g, ' ').trim();
  if (figCaption) return { alt: trimToWordBoundary(figCaption, 125), decorative: false };

  const src = (imgEl.attr('src') || imgEl.attr('data-src') || '').trim();
  const width = imgEl.attr('width');
  const height = imgEl.attr('height');
  const classes = (imgEl.attr('class') || '').toLowerCase();
  const idAttr = (imgEl.attr('id') || '').toLowerCase();
  const roleAttr = (imgEl.attr('role') || '').toLowerCase();

  // Detect purely decorative spacers/pixels/icons
  if (
    roleAttr === 'presentation' ||
    roleAttr === 'none' ||
    (width === '1' && height === '1') ||
    /(?:spacer|pixel|divider|bullet)/.test(src.toLowerCase())
  ) {
    return { alt: '', decorative: true };
  }

  // Header/footer brand logo
  const inChrome = imgEl.closest('header, nav, footer').length > 0;
  if (inChrome && (/logo/.test(classes) || /logo/.test(idAttr) || /logo/.test(src.toLowerCase()))) {
    return { alt: `${brandName || 'Site'} logo`, decorative: false };
  }

  const subject = pageTitle.split(/\s(?:\||—|–)\s/)[0].trim() || brandName || 'Page';

  try {
    const filename = src.split('/').pop()?.split('?')[0]?.replace(/\.[^/.]+$/, '') || '';
    const cleanedFile = filename
      .replace(/[-_]+/g, ' ')
      .replace(/\b(?:img|image|photo|pic|dsc|px|min)\b/gi, '')
      .replace(/\b\d{3,4}x\d{3,4}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanedFile && cleanedFile.length >= 3 && !/^[a-f0-9]{8,}$/i.test(cleanedFile)) {
      const formatted = cleanedFile
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      return {
        alt: formatted.toLowerCase().includes(subject.toLowerCase())
          ? formatted
          : `${formatted} — ${subject}`,
        decorative: false
      };
    }
  } catch {
    // ignore URL parse fallback
  }

  return { alt: `${subject} visual (${index + 1})`, decorative: false };
}

function setOrDedupeMeta(
  $: cheerio.CheerioAPI,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): boolean {
  const existing = $(`head meta[${attrName}="${attrValue}"]`);
  if (existing.length > 1) {
    existing.slice(1).remove();
  }
  if (existing.length === 0) {
    const el = $('<meta>');
    el.attr(attrName, attrValue);
    el.attr('content', content);
    $('head').append('\n  ').append(el);
    return true;
  }
  existing.first().attr('content', content);
  return false;
}

function buildBreadcrumbNode(url: string, cleanTitle: string, baseOrigin: string): Record<string, unknown> | null {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) return null;

    const itemListElement: Record<string, unknown>[] = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${baseOrigin}/`
      }
    ];

    let cumulative = '';
    segments.forEach((seg, idx) => {
      cumulative += `/${seg}`;
      const isLast = idx === segments.length - 1;
      const cleanName = isLast
        ? cleanTitle
        : decodeURIComponent(seg)
            .replace(/\.html?$/i, '')
            .split(/[-_]+/)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
      itemListElement.push({
        '@type': 'ListItem',
        position: idx + 2,
        name: cleanName || seg,
        item: `${baseOrigin}${cumulative}${isLast ? '' : '/'}`
      });
    });

    return {
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement
    };
  } catch {
    return null;
  }
}

function ensureBreadcrumbsAndContext(
  schema: Record<string, unknown>,
  url: string,
  cleanTitle: string,
  baseOrigin: string,
  pageType: PageType,
  metaDescription: string,
  h1s: string[],
  wordCount: number | undefined,
  lang: string,
  $: cheerio.CheerioAPI
): { schema: Record<string, unknown>; addedBreadcrumb: boolean; enrichedGraph: boolean } {
  const cloned = JSON.parse(JSON.stringify(schema)) as Record<string, unknown>;
  if (!cloned['@context']) {
    cloned['@context'] = 'https://schema.org';
  }

  let enrichedGraph = false;
  let addedBreadcrumb = false;

  // Ensure @graph has a primary page entity (e.g., TechArticle/Service/WebPage) if existing graph only listed Organization/Person
  if (Array.isArray(cloned['@graph'])) {
    const graphNodes = cloned['@graph'] as Record<string, unknown>[];
    const hasPrimaryNode = graphNodes.some((n) => {
      const t = String(n['@type'] || '').toLowerCase();
      return ['webpage', 'aboutpage', 'contactpage', 'faqpage', 'collectionpage', 'techarticle', 'article', 'blogposting', 'service', 'product', 'localbusiness'].includes(t);
    });

    if (!hasPrimaryNode) {
      const fallback = buildFallbackSchema(
        { url, title: cleanTitle, metaDescription, pageType, h1: h1s, wordCount, language: lang },
        baseOrigin,
        $
      );
      const fallbackGraph = (fallback['@graph'] as Record<string, unknown>[]) || [];
      const primaryFromFallback = fallbackGraph[fallbackGraph.length - 1];
      if (primaryFromFallback) {
        const existingOrg = graphNodes.find((n) => String(n['@type'] || '').toLowerCase() === 'organization');
        const existingPerson = graphNodes.find((n) => String(n['@type'] || '').toLowerCase() === 'person');
        if (existingOrg && existingOrg['@id']) {
          if (primaryFromFallback.publisher) primaryFromFallback.publisher = { '@id': existingOrg['@id'] };
          if (primaryFromFallback.provider) primaryFromFallback.provider = { '@id': existingOrg['@id'] };
          if (primaryFromFallback.about) primaryFromFallback.about = { '@id': existingOrg['@id'] };
        }
        if (existingPerson && existingPerson['@id'] && pageType === 'TechArticle') {
          primaryFromFallback.author = { '@id': existingPerson['@id'] };
        }
        graphNodes.push(primaryFromFallback);
        enrichedGraph = true;
      }
    }
  }

  const serialized = JSON.stringify(cloned).toLowerCase();
  const hasBreadcrumb = serialized.includes('breadcrumblist');
  const breadcrumbNode = !hasBreadcrumb ? buildBreadcrumbNode(url, cleanTitle, baseOrigin) : null;

  if (breadcrumbNode) {
    if (Array.isArray(cloned['@graph'])) {
      (cloned['@graph'] as Record<string, unknown>[]).push(breadcrumbNode);
      addedBreadcrumb = true;
    } else if (cloned['@type']) {
      const { ['@context']: ctx, ...rootEntity } = cloned;
      return {
        schema: {
          '@context': ctx || 'https://schema.org',
          '@graph': [rootEntity, breadcrumbNode]
        },
        addedBreadcrumb: true,
        enrichedGraph
      };
    }
  }

  return { schema: cloned, addedBreadcrumb, enrichedGraph };
}

// Fix and generate complete, production-ready HTML for a single page
export function fixPageHtml(page: PageMetadata, baseUrl = 'https://example.com'): PageFixResult {
  const fixesApplied: string[] = [];
  const originalHtml = page.rawHtml || '';
  const originalIssues =
    page.issues && page.issues.length > 0
      ? [...page.issues]
      : auditPage(page);

  const cleanUrl = normalizeCrawlUrl(page.url, baseUrl) || page.url;
  let baseOrigin = baseUrl.replace(/\/+$/, '');
  try {
    baseOrigin = new URL(cleanUrl).origin;
  } catch {
    // keep provided baseUrl
  }

  let $ = cheerio.load(originalHtml || '');
  const initialLang = page.language || detectPageLanguage(cleanUrl, $, page.title);

  // Synthesize baseline HTML5 DOM only if document lacks <html>/<body>
  const hasBasicHtml = $('html').length > 0 && $('body').length > 0 && $('head').length > 0;
  if (!hasBasicHtml) {
    const fallbackTitle = page.title || deriveSlugSubject(cleanUrl) || 'Page';
    const fallbackH1 = page.h1?.[0] || fallbackTitle;
    const brandForSkeleton = deriveBrandName(null, fallbackTitle, baseOrigin);

    $ = cheerio.load('<!DOCTYPE html><html><head></head><body><header><nav></nav></header><main></main><footer></footer></body></html>');
    $('html').attr('lang', initialLang);
    if (RTL_LANGS.has(initialLang)) $('html').attr('dir', 'rtl');

    const titleEl = $('<title>').text(fallbackTitle);
    $('head').append('\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  ').append(titleEl).append('\n');

    $('header nav')
      .append($('<a>').attr('href', `${baseOrigin}/`).text('Home'))
      .append(' · ')
      .append($('<a>').attr('href', `${baseOrigin}/about`).text('About'));

    $('main')
      .append('\n    ')
      .append($('<h1>').text(fallbackH1))
      .append('\n    ')
      .append($('<p>').text(page.metaDescription || `${fallbackH1} documentation and resources.`))
      .append('\n  ');

    $('footer').append($('<p>').text(`© ${new Date().getFullYear()} ${brandForSkeleton}`));
    fixesApplied.push('Constructed semantic HTML5 document skeleton');
  }

  // 0. Deduplicate head tags before modifying
  const titleEls = $('head title, title');
  if (titleEls.length > 1) {
    const removed = titleEls.length - 1;
    titleEls.slice(1).remove();
    fixesApplied.push(`Removed ${removed} duplicate <title> tag(s)`);
  }

  const descEls = $('meta[name="description"]');
  if (descEls.length > 1) {
    const removed = descEls.length - 1;
    descEls.slice(1).remove();
    fixesApplied.push(`Removed ${removed} duplicate <meta name="description"> tag(s)`);
  }

  const canonicalEls = $('link[rel="canonical"]');
  if (canonicalEls.length > 1) {
    const removed = canonicalEls.length - 1;
    canonicalEls.slice(1).remove();
    fixesApplied.push(`Removed ${removed} duplicate <link rel="canonical"> tag(s)`);
  }

  const charsetEls = $('meta[charset]');
  if (charsetEls.length > 1) {
    charsetEls.slice(1).remove();
    fixesApplied.push('Removed duplicate <meta charset> tag(s)');
  }

  const viewportEls = $('meta[name="viewport"]');
  if (viewportEls.length > 1) {
    viewportEls.slice(1).remove();
    fixesApplied.push('Removed duplicate <meta name="viewport"> tag(s)');
  }

  const robotsEls = $('meta[name="robots"]');
  if (robotsEls.length > 1) {
    robotsEls.slice(1).remove();
    fixesApplied.push('Removed duplicate <meta name="robots"> tag(s)');
  }

  // Generic exact-duplicate <meta> cleanup
  const seenMetas = new Set<string>();
  let exactDupes = 0;
  $('head meta').each((_, el) => {
    const key = [
      $(el).attr('name') || '',
      $(el).attr('property') || '',
      $(el).attr('http-equiv') || '',
      $(el).attr('charset') || '',
      $(el).attr('content') || ''
    ].join('|');
    if (key !== '||||') {
      if (seenMetas.has(key)) {
        $(el).remove();
        exactDupes++;
      } else {
        seenMetas.add(key);
      }
    }
  });
  if (exactDupes > 0) {
    fixesApplied.push(`Removed ${exactDupes} exact duplicate <meta> tag(s)`);
  }

  // Extract & merge existing JSON-LD BEFORE removing multiple script blocks
  const extractedExistingSchema = extractAllJsonLd($);
  const scriptSchemas = $('script[type="application/ld+json"]');
  if (scriptSchemas.length > 1) {
    fixesApplied.push(`Consolidated ${scriptSchemas.length} JSON-LD scripts into unified @graph`);
  }

  // 1. Language, Directionality, Charset, Viewport & AI-Ready Robots Directives
  const resolvedLang = ($('html').attr('lang') || '').trim() || page.language || detectPageLanguage(cleanUrl, $, page.title);
  if (!$('html').attr('lang')) {
    $('html').attr('lang', resolvedLang);
    fixesApplied.push(`Added lang="${resolvedLang}" to <html>`);
  }
  const baseLangCode = resolvedLang.split('-')[0].toLowerCase();
  if (RTL_LANGS.has(baseLangCode) && !$('html').attr('dir')) {
    $('html').attr('dir', 'rtl');
    fixesApplied.push(`Added dir="rtl" for ${baseLangCode} document`);
  }

  if ($('meta[charset], meta[http-equiv="Content-Type"]').length === 0) {
    $('head').prepend('\n  <meta charset="UTF-8">');
    fixesApplied.push('Added <meta charset="UTF-8">');
  }

  if ($('meta[name="viewport"]').length === 0) {
    $('head').append('\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">');
    fixesApplied.push('Added responsive <meta name="viewport">');
  }

  const existingRobots = $('meta[name="robots"]').first().attr('content')?.trim() || '';
  const robotsLower = existingRobots.toLowerCase();
  if (!existingRobots) {
    const robotsEl = $('<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1">');
    $('head').append('\n  ').append(robotsEl);
    fixesApplied.push('Added <meta name="robots"> with full AI search snippet & preview directives');
  } else if (!robotsLower.includes('noindex') && !robotsLower.includes('nosnippet') && !robotsLower.includes('max-snippet')) {
    const updatedRobots = `${existingRobots.replace(/,\s*$/, '')}, max-snippet:-1, max-image-preview:large, max-video-preview:-1`;
    $('meta[name="robots"]').first().attr('content', updatedRobots);
    fixesApplied.push('Upgraded <meta name="robots"> with max-snippet & max-image-preview:large');
  }

  // 2. Title Optimization (non-destructive)
  const rawTitle = ($('title').first().text() || page.title || '').replace(/\s+/g, ' ').trim();
  const brandName = deriveBrandName($, rawTitle, baseOrigin);
  const domH1s: string[] = [];
  $('h1').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t) domH1s.push(t);
  });
  const newTitle = optimizeTitle(rawTitle, cleanUrl, domH1s.length ? domH1s : page.h1, page.pageType, brandName);

  if ($('title').length === 0) {
    $('head').append('\n  ').append($('<title>').text(newTitle));
    fixesApplied.push(`Added missing <title>: "${newTitle}"`);
  } else if (rawTitle !== newTitle) {
    $('title').first().text(newTitle);
    fixesApplied.push(`Refined <title> (${rawTitle.length} → ${newTitle.length} chars): "${newTitle}"`);
  }

  // 3. Meta Description Optimization (prefers real page copy over boilerplate)
  const rawDesc = ($('meta[name="description"]').first().attr('content') || page.metaDescription || '').replace(/\s+/g, ' ').trim();
  const domLeadParagraph = $('main p, article p, p').first().text().replace(/\s+/g, ' ').trim();
  const newDesc = optimizeMetaDescription(rawDesc, newTitle, page.pageType, cleanUrl, brandName, domLeadParagraph, baseLangCode);

  if ($('meta[name="description"]').length === 0) {
    setOrDedupeMeta($, 'name', 'description', newDesc);
    fixesApplied.push(`Added <meta name="description"> (${newDesc.length} chars)`);
  } else if (rawDesc !== newDesc) {
    setOrDedupeMeta($, 'name', 'description', newDesc);
    fixesApplied.push(`Refined <meta name="description"> (${rawDesc.length} → ${newDesc.length} chars)`);
  }

  // 4. Canonical Link Tag (preserve intentional cross-domain canonicals; repair same-domain stale/mismatched paths)
  const rawCanonical = page.canonicalUrl || $('link[rel="canonical"]').first().attr('href') || '';
  let cleanCanonical = cleanUrl;
  if (rawCanonical) {
    try {
      const resolvedCanon = normalizeCrawlUrl(rawCanonical, cleanUrl) || rawCanonical;
      const canonHost = new URL(resolvedCanon).hostname;
      const pageHost = new URL(cleanUrl).hostname;
      if (canonHost !== pageHost) {
        cleanCanonical = resolvedCanon;
      }
    } catch {
      cleanCanonical = cleanUrl;
    }
  }
  if ($('link[rel="canonical"]').length === 0) {
    const canonEl = $('<link rel="canonical">').attr('href', cleanCanonical);
    $('head').append('\n  ').append(canonEl);
    fixesApplied.push(`Added self-referencing canonical link: ${cleanCanonical}`);
  } else if ($('link[rel="canonical"]').first().attr('href') !== cleanCanonical) {
    $('link[rel="canonical"]').first().attr('href', cleanCanonical);
    fixesApplied.push(`Repaired canonical URL to ${cleanCanonical}`);
  }

  // 5. OpenGraph & Twitter Social Meta (properly escaped via Cheerio .attr())
  const ogTitle = newTitle;
  const ogDescription = newDesc;
  const ogImage = page.ogImage || $('meta[property="og:image"]').first().attr('content')?.trim() || undefined;
  const ogType = page.pageType === 'TechArticle' ? 'article' : 'website';

  const addedOgTitle = setOrDedupeMeta($, 'property', 'og:title', ogTitle);
  const addedOgDesc = setOrDedupeMeta($, 'property', 'og:description', ogDescription);
  if (addedOgTitle || addedOgDesc) {
    fixesApplied.push('Completed OpenGraph og:title & og:description metadata');
  }
  setOrDedupeMeta($, 'property', 'og:url', cleanCanonical);
  if ($('meta[property="og:type"]').length === 0) {
    setOrDedupeMeta($, 'property', 'og:type', ogType);
  }
  if ($('meta[property="og:site_name"]').length === 0) {
    setOrDedupeMeta($, 'property', 'og:site_name', brandName);
  }
  if (ogImage) {
    const addedOgImg = setOrDedupeMeta($, 'property', 'og:image', ogImage);
    if (addedOgImg) fixesApplied.push('Added og:image social preview tag');
  }

  const twitterCardType = ogImage ? 'summary_large_image' : 'summary';
  const addedTwitter = setOrDedupeMeta($, 'name', 'twitter:card', twitterCardType);
  setOrDedupeMeta($, 'name', 'twitter:title', ogTitle);
  setOrDedupeMeta($, 'name', 'twitter:description', ogDescription);
  if (ogImage) {
    setOrDedupeMeta($, 'name', 'twitter:image', ogImage);
  }
  if (addedTwitter) {
    fixesApplied.push(`Added Twitter Card (${twitterCardType}) metadata`);
  }

  // 6. Clean Empty Headings & Enforce Single <h1>
  let removedEmptyHeadings = 0;
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    if (!$(el).text().trim() && $(el).find('img[alt]').length === 0) {
      $(el).remove();
      removedEmptyHeadings++;
    }
  });
  if (removedEmptyHeadings > 0) {
    fixesApplied.push(`Removed ${removedEmptyHeadings} empty heading tag(s)`);
  }

  const h1Elements = $('h1');
  if (h1Elements.length === 0) {
    const defaultH1 = newTitle.split(/\s(?:\||—|–)\s/)[0].trim() || newTitle;
    const newH1 = $('<h1>').text(defaultH1);
    if ($('main').length > 0) {
      $('main').prepend('\n  ').prepend(newH1);
    } else {
      $('body').prepend('\n  ').prepend(newH1);
    }
    fixesApplied.push(`Added missing primary <h1>: "${defaultH1}"`);
  } else if (h1Elements.length > 1) {
    const demotedCount = h1Elements.length - 1;
    h1Elements.each((idx, el) => {
      if (idx > 0 && 'tagName' in el) {
        el.tagName = 'h2';
      }
    });
    fixesApplied.push(`Demoted ${demotedCount} extra <h1> tag(s) to <h2> while preserving inner markup`);
  }

  // 7. Image Alt Text Restoration (context-aware & respects decorative icons)
  let fixedAltsCount = 0;
  $('img').each((idx, el) => {
    const imgEl = $(el);
    const currentAlt = imgEl.attr('alt');
    const ariaHidden = (imgEl.attr('aria-hidden') || '').toLowerCase() === 'true';
    const role = (imgEl.attr('role') || '').toLowerCase();
    if (ariaHidden || role === 'presentation' || role === 'none') return;

    if (currentAlt === undefined || currentAlt === null || currentAlt.trim() === '') {
      const { alt, decorative } = generateContextualAlt(imgEl, $, newTitle, brandName, idx);
      imgEl.attr('alt', alt);
      if (decorative) {
        imgEl.attr('aria-hidden', 'true');
      }
      fixedAltsCount++;
    }
  });
  if (fixedAltsCount > 0) {
    fixesApplied.push(`Restored descriptive alt attributes on ${fixedAltsCount} image(s)`);
  }

  // 8. Link Hygiene: fix internal rel="nofollow" leaks and add noopener noreferrer on target="_blank"
  let fixedNofollowCount = 0;
  let securedBlankCount = 0;
  $('a[href]').each((_, el) => {
    const anchor = $(el);
    const href = (anchor.attr('href') || '').trim();
    const rel = anchor.attr('rel') || '';
    const relTokens = rel.split(/\s+/).filter(Boolean);

    let isInternal = false;
    try {
      if (!href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('//')) {
        isInternal = !href.startsWith('mailto:') && !href.startsWith('tel:') && !href.startsWith('javascript:');
      } else {
        isInternal = new URL(href, cleanUrl).hostname === new URL(cleanUrl).hostname;
      }
    } catch {
      // ignore
    }

    if (isInternal && relTokens.some((t) => t.toLowerCase() === 'nofollow')) {
      const nextTokens = relTokens.filter((t) => t.toLowerCase() !== 'nofollow');
      if (nextTokens.length > 0) anchor.attr('rel', nextTokens.join(' '));
      else anchor.removeAttr('rel');
      fixedNofollowCount++;
    }

    if ((anchor.attr('target') || '').toLowerCase() === '_blank') {
      const curTokens = (anchor.attr('rel') || '').split(/\s+/).filter(Boolean);
      const lowerSet = new Set(curTokens.map((t) => t.toLowerCase()));
      let changed = false;
      if (!lowerSet.has('noopener')) {
        curTokens.push('noopener');
        changed = true;
      }
      if (!lowerSet.has('noreferrer')) {
        curTokens.push('noreferrer');
        changed = true;
      }
      if (changed) {
        anchor.attr('rel', curTokens.join(' '));
        securedBlankCount++;
      }
    }
  });
  if (fixedNofollowCount > 0) {
    fixesApplied.push(`Removed internal rel="nofollow" from ${fixedNofollowCount} link(s)`);
  }
  if (securedBlankCount > 0) {
    fixesApplied.push(`Added rel="noopener noreferrer" to ${securedBlankCount} target="_blank" link(s)`);
  }

  // 9. Non-Destructive Schema.org @graph Preservation & BreadcrumbList Enrichment
  const cleanShortTitle = newTitle.split(/\s(?:\||—|–)\s/)[0].trim() || newTitle;
  const baseSchema: Record<string, unknown> = extractedExistingSchema.hasExistingSchema
    ? extractedExistingSchema.schemaJson
    : page.hasExistingSchema && page.schemaJson && Object.keys(page.schemaJson).length > 0
    ? page.schemaJson
    : buildFallbackSchema(
        {
          url: cleanUrl,
          title: newTitle,
          metaDescription: newDesc,
          pageType: page.pageType,
          h1: $('h1')
            .map((_, el) => $(el).text().trim())
            .get()
            .filter(Boolean),
          wordCount: page.wordCount,
          language: baseLangCode
        },
        baseOrigin,
        $
      );

  const postFixH1s = $('h1')
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);
  const { schema: finalSchema, addedBreadcrumb, enrichedGraph } = ensureBreadcrumbsAndContext(
    baseSchema,
    cleanUrl,
    cleanShortTitle,
    baseOrigin,
    page.pageType,
    newDesc,
    postFixH1s,
    page.wordCount,
    baseLangCode,
    $
  );

  $('script[type="application/ld+json"]').remove();
  const formattedJsonLd = `\n${escapeJsonForHtmlScript(finalSchema)
    .split('\n')
    .map((l) => `  ${l}`)
    .join('\n')}\n  `;
  const ldScript = $('<script type="application/ld+json">').text(formattedJsonLd);
  $('head').append('\n  ').append(ldScript).append('\n');

  if (extractedExistingSchema.hasExistingSchema) {
    const extras = [
      enrichedGraph ? `added linked ${page.pageType} node` : '',
      addedBreadcrumb ? 'added BreadcrumbList' : ''
    ].filter(Boolean);
    fixesApplied.push(
      extras.length > 0
        ? `Preserved existing Schema.org @graph (${extras.join(' & ')})`
        : 'Preserved existing Schema.org @graph structured data'
    );
  } else {
    const graphLabel = Array.isArray(finalSchema['@graph'])
      ? `@graph (${(finalSchema['@graph'] as unknown[]).length} entities)`
      : String(finalSchema['@type'] || page.pageType);
    fixesApplied.push(`Embedded Schema.org ${graphLabel} JSON-LD`);
  }

  // Serialize final HTML5 document cleanly
  const correctedHtml = $.html();

  // 10. Re-extract true DOM values & re-audit honestly
  const finalH1s: string[] = [];
  $('h1').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t) finalH1s.push(t);
  });
  const finalH2s: string[] = [];
  $('h2').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t) finalH2s.push(t);
  });

  const postImgAudit = auditImagesSeparatingChrome($, cleanUrl);
  const schemaTextLower = JSON.stringify(finalSchema).toLowerCase();

  const updatedMetadata: PageMetadata = {
    ...page,
    url: cleanUrl,
    title: newTitle,
    metaDescription: newDesc,
    canonicalUrl: cleanCanonical,
    language: baseLangCode,
    ogTitle,
    ogDescription,
    ogImage,
    ogUrl: cleanCanonical,
    ogType,
    twitterCard: twitterCardType,
    twitterTitle: ogTitle,
    twitterDescription: ogDescription,
    viewport: $('meta[name="viewport"]').first().attr('content') || 'width=device-width, initial-scale=1.0',
    charset: $('meta[charset]').first().attr('charset') || 'UTF-8',
    duplicateTagsCount: 0,
    h1: finalH1s,
    h2: finalH2s,
    totalImages: postImgAudit.totalImages,
    imagesWithoutAlt: postImgAudit.imagesWithoutAlt,
    contentImagesWithoutAlt: postImgAudit.contentImagesWithoutAlt,
    templateImagesWithoutAlt: postImgAudit.templateChromeImagesWithoutAlt,
    hasExistingSchema: true,
    schemaValid: true,
    schemaJson: finalSchema,
    hasEntitySameAs: schemaTextLower.includes('"sameas"'),
    hasFaqSchema: schemaTextLower.includes('faqpage') || schemaTextLower.includes('question'),
    rawHtml: correctedHtml,
    htmlSizeBytes: Buffer.byteLength(correctedHtml, 'utf8'),
    issues: [],
    lastFetchedAt: new Date().toISOString()
  };

  const postAuditIssues = auditPage(updatedMetadata);
  updatedMetadata.issues = postAuditIssues;

  const diagnostics = computeDeepPageDiagnostics(updatedMetadata);
  updatedMetadata.seoScore = diagnostics.seoScore;
  updatedMetadata.schemaScore = diagnostics.schemaScore;
  updatedMetadata.aeoScore = diagnostics.aeoScore;
  updatedMetadata.comprehensiveScore = diagnostics.comprehensiveScore;
  updatedMetadata.scoreGrade = diagnostics.scoreGrade;
  updatedMetadata.healthScore = diagnostics.healthScore;
  updatedMetadata.localMapPackScore = diagnostics.localMapPackScore;
  updatedMetadata.headingHierarchyValid = diagnostics.headingHierarchyValid;
  updatedMetadata.canonicalStatus = diagnostics.canonicalStatus;
  updatedMetadata.hasBreadcrumbsSchema = diagnostics.hasBreadcrumbsSchema;

  const healthScoreBefore = page.healthScore ?? calculateHealthScore(originalIssues);
  const healthScoreAfter = diagnostics.healthScore ?? calculateHealthScore(postAuditIssues);

  return {
    url: cleanUrl,
    originalHtml,
    originalIssues,
    fixedIssues: fixesApplied,
    correctedHtml,
    updatedMetadata,
    validationStatus: postAuditIssues.length === 0 ? 'PASSED_ALL' : 'WARNINGS_REMAINING',
    healthScoreBefore,
    healthScoreAfter
  };
}

// Calculate 0-100 Health Score matching computeDeepPageDiagnostics formula
export function calculateHealthScore(issues: AuditIssue[]): number {
  let score = 100;
  for (const issue of issues) {
    if (issue.type === 'critical') score -= 25;
    else if (issue.type === 'warning') score -= 8;
    else if (issue.type === 'notice') score -= 2;
  }
  return Math.max(10, Math.min(100, score));
}

// Fix all pages in the sitemap batch
export function fixAllPages(pages: PageMetadata[], baseUrl = 'https://example.com'): FixAllSummary {
  const results: PageFixResult[] = [];
  let totalFixed = 0;
  let criticalResolved = 0;
  let warningResolved = 0;
  let noticeResolved = 0;

  for (const page of pages) {
    const fixed = fixPageHtml(page, baseUrl);
    results.push(fixed);

    const remainingCodes = new Set(fixed.updatedMetadata.issues.map((i) => i.code));
    for (const orig of fixed.originalIssues) {
      if (!remainingCodes.has(orig.code)) {
        if (orig.type === 'critical') criticalResolved++;
        else if (orig.type === 'warning') warningResolved++;
        else if (orig.type === 'notice') noticeResolved++;
        totalFixed++;
      }
    }
  }

  const scoreBefore = Math.round(
    results.reduce((acc, r) => acc + r.healthScoreBefore, 0) / Math.max(1, results.length)
  );
  const scoreAfter = Math.round(
    results.reduce((acc, r) => acc + r.healthScoreAfter, 0) / Math.max(1, results.length)
  );

  return {
    totalPages: pages.length,
    totalIssuesFixed: totalFixed,
    criticalIssuesResolved: criticalResolved,
    warningIssuesResolved: warningResolved,
    noticeIssuesResolved: noticeResolved,
    pagesFixed: results,
    overallHealthScoreBefore: scoreBefore,
    overallHealthScoreAfter: scoreAfter
  };
}
