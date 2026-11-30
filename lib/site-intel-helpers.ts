import * as cheerio from 'cheerio';
import { PageType } from '@/types/site-intelligence';

const LANG_PREFIX_RE = /^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)(\/|$)/i;
const UTILITY_LEGAL_PATTERNS = [
  'privacy',
  'terms',
  'tos',
  'legal',
  'cookie',
  'cookies',
  'accessibility',
  'cancel',
  'cancellation',
  'refund',
  'checkout',
  'cart',
  'basket',
  'login',
  'signin',
  'signup',
  'register',
  'account',
  'disclaimer',
  'gdpr',
  'ccpa',
  'dmca',
  'imprint',
  'unsubscribe',
  '404',
  // Arabic utility/legal terms
  'الخصوصية',
  'الشروط',
  'الأحكام',
  'ملفات-الارتباط',
  'إمكانية-الوصول',
  'إلغاء',
  'الاسترجاع',
  'الدفع',
  'السلة'
];

/**
 * Canonicalizes a crawled or extracted URL so that equivalents like:
 * - https://example.com
 * - https://example.com/
 * - https://example.com/index.html
 * and
 * - https://example.com/ar
 * - https://example.com/ar/
 * - https://example.com/ar/index.html
 * collapse onto a single canonical node.
 */
export function normalizeCrawlUrl(rawUrl: string, baseUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';

  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }

    parsed.hash = '';
    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    if (
      (parsed.protocol === 'https:' && parsed.port === '443') ||
      (parsed.protocol === 'http:' && parsed.port === '80')
    ) {
      parsed.port = '';
    }

    let pathname = parsed.pathname.replace(/\/{2,}/g, '/');
    // Collapse /index.html or /index.htm -> /
    pathname = pathname.replace(/\/index\.html?$/i, '/');
    if (!pathname) pathname = '/';

    // Unify language directory root (/ar -> /ar/) so /ar, /ar/, and /ar/index.html match
    if (/^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)$/i.test(pathname)) {
      pathname = `${pathname.toLowerCase()}/`;
    }

    parsed.pathname = pathname;
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Resolves a target URL against a map/set of crawled canonical URLs,
 * handling trailing-slash variations gracefully.
 */
export function resolveUrlInMap<T>(targetUrl: string, urlMap: Map<string, T>): T | undefined {
  const normalized = normalizeCrawlUrl(targetUrl);
  if (!normalized) return undefined;
  const direct = urlMap.get(normalized);
  if (direct !== undefined) return direct;

  try {
    const u = new URL(normalized);
    if (u.pathname.length > 1) {
      if (u.pathname.endsWith('/')) {
        u.pathname = u.pathname.slice(0, -1);
      } else {
        u.pathname = `${u.pathname}/`;
      }
      return urlMap.get(u.toString());
    }
  } catch {
    // ignore
  }
  return undefined;
}

export function isRootHomeUrl(rawUrl: string): boolean {
  try {
    const normalized = normalizeCrawlUrl(rawUrl) || rawUrl;
    const u = new URL(normalized);
    return u.pathname === '/' || u.pathname === '';
  } catch {
    return false;
  }
}

export function isLanguageOrRootHomeUrl(rawUrl: string): boolean {
  try {
    const normalized = normalizeCrawlUrl(rawUrl) || rawUrl;
    const u = new URL(normalized);
    return u.pathname === '/' || /^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)\/?$/i.test(u.pathname);
  } catch {
    return false;
  }
}

function getDecodedPathname(rawUrl: string): string {
  try {
    const pathname = new URL(rawUrl).pathname;
    try {
      return decodeURIComponent(pathname).toLowerCase();
    } catch {
      return pathname.toLowerCase();
    }
  } catch {
    return (rawUrl || '').split('?')[0].split('#')[0].toLowerCase();
  }
}

export function isUtilityOrLegalPage(rawUrl: string, title = ''): boolean {
  const pathname = getDecodedPathname(rawUrl);
  const pathWithoutLang = pathname.replace(LANG_PREFIX_RE, '/');
  const slugWords = pathWithoutLang.replace(/\.html?$/i, '').split(/[\/_-]+/).filter(Boolean);

  for (const token of UTILITY_LEGAL_PATTERNS) {
    if (slugWords.includes(token) || pathWithoutLang.includes(`/${token}`)) {
      return true;
    }
  }

  const lowerTitle = (title || '').toLowerCase();
  if (
    /\b(privacy policy|terms of service|terms of use|cookie policy|accessibility statement|cancel subscription|refund policy|checkout|shopping cart)\b/i.test(
      lowerTitle
    )
  ) {
    return true;
  }

  return false;
}

export function detectPageLanguage(
  rawUrl: string,
  $?: cheerio.CheerioAPI | null,
  title = ''
): string {
  if ($) {
    const htmlLang = $('html').attr('lang')?.trim().toLowerCase();
    if (htmlLang) {
      return htmlLang.split('-')[0];
    }
    const ogLocale = $('meta[property="og:locale"]').attr('content')?.trim().toLowerCase();
    if (ogLocale) {
      return ogLocale.split('_')[0].split('-')[0];
    }
  }

  const pathname = getDecodedPathname(rawUrl);
  const match = pathname.match(LANG_PREFIX_RE);
  if (match && match[1]) {
    return match[1].toLowerCase();
  }

  const sampleText = `${title} ${$ ? $('h1').first().text() : ''}`;
  if (/[\u0600-\u06FF]/.test(sampleText)) {
    return 'ar';
  }

  return 'en';
}

/**
 * Classifies a page's Schema.org PageType strictly by URL pathname, DOM cues,
 * and existing schema — never by matching words in the domain hostname.
 */
export function detectPageType(
  rawUrl: string,
  title = '',
  h1 = '',
  $?: cheerio.CheerioAPI | null,
  existingSchemaTypes: string[] = []
): PageType {
  const pathname = getDecodedPathname(rawUrl);
  const pathWithoutLang = pathname.replace(LANG_PREFIX_RE, '/') || '/';
  const lowerTitle = `${title} ${h1}`.toLowerCase();

  // 1. Utility / Legal / Checkout / Policy pages MUST NEVER become Service or LocalBusiness
  if (isUtilityOrLegalPage(rawUrl, title)) {
    return 'WebPage';
  }

  // 2. Homepage (root or language root)
  if (pathWithoutLang === '/' || pathWithoutLang === '/index.html' || pathWithoutLang === '/index.htm') {
    return 'WebPage';
  }

  // 3. About / Team / Story
  if (
    /(?:^|\/)(about|about-us|who-we-are|our-story|team|company|mission)(?:\/|\.html?|$)/i.test(pathWithoutLang) ||
    pathname.includes('من-نحن')
  ) {
    return 'AboutPage';
  }

  // 4. Contact / Support
  if (
    /(?:^|\/)(contact|contact-us|get-in-touch|support|reach-us)(?:\/|\.html?|$)/i.test(pathWithoutLang) ||
    pathname.includes('اتصل') ||
    pathname.includes('تواصل')
  ) {
    return 'ContactPage';
  }

  // 5. FAQ
  if (/(?:^|\/)(faq|faqs|questions|help)(?:\/|\.html?|$)/i.test(pathWithoutLang)) {
    return 'FAQPage';
  }

  // 6. Editorial / Blog / Articles / Guides / Case Studies
  const ogType = $ ? ($('meta[property="og:type"]').attr('content') || '').toLowerCase() : '';
  if (
    /(?:^|\/)(blog|blogs|post|posts|article|articles|news|guide|guides|insights|resources|case-stud|tutorial|journal|glossary)(?:\/|-|\.html?|$)/i.test(
      pathWithoutLang
    ) ||
    ogType === 'article'
  ) {
    return 'TechArticle';
  }

  // 7. Product / Pricing / Plans
  if (/(?:^|\/)(product|products|pricing|plans|shop|store)(?:\/|\.html?|$)/i.test(pathWithoutLang)) {
    return 'Product';
  }

  // 8. Collection / Category / Archive
  if (/(?:^|\/)(category|categories|collection|collections|archive|tags)(?:\/|\.html?|$)/i.test(pathWithoutLang)) {
    return 'CollectionPage';
  }

  // 9. Explicit Location / Branch / Clinic pages
  if (
    /(?:^|\/)(location|locations|office|offices|branch|branches|clinic|beverly-hills|los-angeles|find-us|store-locator)(?:\/|-|\.html?|$)/i.test(
      pathWithoutLang
    )
  ) {
    return 'LocalBusiness';
  }

  // 10. Honor explicit existing JSON-LD @type when unambiguous
  const typeSet = new Set(existingSchemaTypes.map((t) => t.toLowerCase()));
  if (typeSet.has('faqpage')) return 'FAQPage';
  if (typeSet.has('product')) return 'Product';
  if (typeSet.has('localbusiness') || typeSet.has('professionalservice') || typeSet.has('medicalclinic')) return 'LocalBusiness';
  if (typeSet.has('techarticle') || typeSet.has('article') || typeSet.has('blogposting') || typeSet.has('newsarticle')) {
    return 'TechArticle';
  }
  if (typeSet.has('aboutpage')) return 'AboutPage';
  if (typeSet.has('contactpage')) return 'ContactPage';
  if (typeSet.has('collectionpage')) return 'CollectionPage';
  if (typeSet.has('service')) return 'Service';

  // 11. Explicit Service paths (only pathname, NOT hostname!)
  if (
    /(?:^|\/)(service|services|solution|solutions|consulting|agency|audit|optimization|capabilities)(?:\/|-|\.html?|$)/i.test(
      pathWithoutLang
    )
  ) {
    return 'Service';
  }

  if (/\b(services?|solutions|packages)\b/i.test(lowerTitle) && !/\b(about|privacy|terms|cookie|cancel|accessibility)\b/i.test(lowerTitle)) {
    return 'Service';
  }

  return 'WebPage';
}

/**
 * Only apply LocalBusiness / NAP / Maps audits to genuine location or contact pages,
 * never to legal/utility/policy/blog/about/generic service pages.
 */
export function isLocalSeoTarget(rawUrl: string, pageType: PageType, title = ''): boolean {
  if (isUtilityOrLegalPage(rawUrl, title)) return false;
  if (pageType === 'LocalBusiness' || pageType === 'ContactPage') return true;

  const pathname = getDecodedPathname(rawUrl);
  const pathWithoutLang = pathname.replace(LANG_PREFIX_RE, '/') || '/';
  return /(?:^|\/)(contact|contact-us|location|locations|office|offices|branch|clinic|beverly-hills|los-angeles|find-us|store-locator)(?:\/|-|\.html?|$)/i.test(
    pathWithoutLang
  );
}

function collectTypesFromNode(node: unknown, out: Set<string>) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectTypesFromNode(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  const t = obj['@type'];
  if (typeof t === 'string' && t.trim()) {
    out.add(t.trim());
  } else if (Array.isArray(t)) {
    for (const entry of t) {
      if (typeof entry === 'string' && entry.trim()) out.add(entry.trim());
    }
  }
  if (Array.isArray(obj['@graph'])) {
    for (const g of obj['@graph']) collectTypesFromNode(g, out);
  }
}

/**
 * Extracts and preserves ALL valid JSON-LD scripts (including @graph entities like
 * Organization, Person, WebSite, WebPage) without overwriting or flattening them.
 */
export function extractAllJsonLd($: cheerio.CheerioAPI): {
  parsedScripts: Record<string, unknown>[];
  schemaJson: Record<string, unknown>;
  hasExistingSchema: boolean;
  schemaTypes: string[];
} {
  const parsedScripts: Record<string, unknown>[] = [];
  const typeSet = new Set<string>();

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = ($(el).html() || $(el).text() || '').trim();
    if (!raw) return;

    const cleaned = raw
      .replace(/^\/\*\s*<!\[CDATA\[\s*\*\/\s*/i, '')
      .replace(/\s*\/\*\s*\]\]>\s*\*\/$/i, '')
      .replace(/^<!\[CDATA\[\s*/i, '')
      .replace(/\s*\]\]>$/i, '')
      .trim();

    try {
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') {
            parsedScripts.push(item as Record<string, unknown>);
            collectTypesFromNode(item, typeSet);
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        parsedScripts.push(parsed as Record<string, unknown>);
        collectTypesFromNode(parsed, typeSet);
      }
    } catch {
      // Ignore unparseable script block
    }
  });

  if (parsedScripts.length === 0) {
    return {
      parsedScripts: [],
      schemaJson: {},
      hasExistingSchema: false,
      schemaTypes: []
    };
  }

  // Single block: preserve verbatim (whether single entity or @graph)
  if (parsedScripts.length === 1) {
    return {
      parsedScripts,
      schemaJson: parsedScripts[0],
      hasExistingSchema: typeSet.size > 0 || Array.isArray(parsedScripts[0]['@graph']),
      schemaTypes: Array.from(typeSet)
    };
  }

  // Multiple script tags: preserve every entity inside a unified @graph
  const graphNodes: Record<string, unknown>[] = [];
  for (const scriptObj of parsedScripts) {
    if (Array.isArray(scriptObj['@graph'])) {
      for (const node of scriptObj['@graph']) {
        if (node && typeof node === 'object') {
          graphNodes.push(node as Record<string, unknown>);
        }
      }
    } else {
      const { ['@context']: _ctx, ...entityWithoutContext } = scriptObj;
      graphNodes.push(entityWithoutContext);
    }
  }

  return {
    parsedScripts,
    schemaJson: {
      '@context': 'https://schema.org',
      '@graph': graphNodes
    },
    hasExistingSchema: typeSet.size > 0 || graphNodes.length > 0,
    schemaTypes: Array.from(typeSet)
  };
}

function resolveLogoUrlFromDom($: cheerio.CheerioAPI | null | undefined, pageUrl: string): string | undefined {
  if (!$) return undefined;
  const candidateSrcs = [
    $('img[class*="logo" i], img[id*="logo" i], img[alt*="logo" i], img[src*="logo" i]').first().attr('src'),
    $('meta[property="og:image"]').first().attr('content'),
    $('link[rel="apple-touch-icon"]').first().attr('href'),
    $('link[rel="icon"]').first().attr('href')
  ];

  for (const candidate of candidateSrcs) {
    const trimmed = candidate?.trim();
    if (!trimmed || trimmed.startsWith('data:')) continue;
    try {
      return new URL(trimmed, pageUrl).toString();
    } catch {
      // try next
    }
  }
  return undefined;
}

function extractPublishedDateFromDom($?: cheerio.CheerioAPI | null): string | undefined {
  if (!$) return undefined;
  const candidates = [
    $('meta[property="article:published_time"]').attr('content'),
    $('meta[name="publish-date"]').attr('content'),
    $('meta[name="date"]').attr('content'),
    $('meta[property="og:updated_time"]').attr('content'),
    $('time[datetime]').first().attr('datetime')
  ];
  for (const val of candidates) {
    const trimmed = val?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

function deriveSiteName(baseUrl: string, title: string, $?: cheerio.CheerioAPI | null): string {
  const ogSiteName = $ ? $('meta[property="og:site_name"]').attr('content')?.trim() : '';
  if (ogSiteName) return ogSiteName;

  if (title && title.includes('|')) {
    const tail = title.split('|').pop()?.trim();
    if (tail && tail.length >= 3 && tail.length <= 60) return tail;
  }

  try {
    return new URL(baseUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'Website';
  }
}

function deriveServiceType(url: string, title: string, h1: string[]): string {
  const primary = (h1[0] || title.split('|')[0].split('–')[0] || '').trim();
  if (primary && primary.toLowerCase() !== 'untitled' && primary.toLowerCase() !== 'untitled page') {
    return primary;
  }
  const pathname = getDecodedPathname(url);
  const slug = pathname
    .replace(LANG_PREFIX_RE, '/')
    .replace(/\.html?$/i, '')
    .split('/')
    .filter(Boolean)
    .pop();
  if (slug) {
    return slug
      .split(/[-_]+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return 'Service';
}

/**
 * Generates an accurate Schema.org @graph fallback ONLY when the crawled page
 * has no valid existing JSON-LD. Never invents nonexistent /logo.png paths
 * or fake current-day publish dates.
 */
function extractSocialSameAsFromDom($?: cheerio.CheerioAPI | null): string[] {
  if (!$) return [];
  const socialHosts = [
    'linkedin.com',
    'x.com',
    'twitter.com',
    'github.com',
    'youtube.com',
    'facebook.com',
    'instagram.com',
    'wikidata.org',
    'wikipedia.org'
  ];
  const found = new Set<string>();
  $('a[href^="http://"], a[href^="https://"]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (!href) return;
    try {
      const u = new URL(href);
      const host = u.hostname.replace(/^www\./i, '').toLowerCase();
      if (socialHosts.some((s) => host === s || host.endsWith(`.${s}`))) {
        found.add(u.toString());
      }
    } catch {
      // ignore invalid href
    }
  });
  return Array.from(found).slice(0, 8);
}

function extractAuthorNameFromDom($?: cheerio.CheerioAPI | null): string | undefined {
  if (!$) return undefined;
  const candidates = [
    $('meta[name="author"]').attr('content'),
    $('meta[property="article:author"]').attr('content'),
    $('[rel="author"]').first().text(),
    $('[itemprop="author"] [itemprop="name"]').first().text(),
    $('[itemprop="author"]').first().text()
  ];
  for (const c of candidates) {
    const cleaned = c?.replace(/\s+/g, ' ').trim();
    if (cleaned && cleaned.length >= 2 && cleaned.length <= 80 && !cleaned.startsWith('http')) {
      return cleaned;
    }
  }
  return undefined;
}

export function buildFallbackSchema(
  page: {
    url: string;
    title: string;
    metaDescription: string;
    pageType: PageType;
    h1: string[];
    wordCount?: number;
    language?: string;
  },
  baseUrl: string,
  $?: cheerio.CheerioAPI | null
): Record<string, unknown> {
  const fullUrl = normalizeCrawlUrl(page.url, baseUrl) || page.url || baseUrl;
  let origin = baseUrl.replace(/\/+$/, '');
  try {
    origin = new URL(fullUrl).origin;
  } catch {
    // keep baseUrl origin
  }

  const title = (page.title || page.h1[0] || 'Web Page').trim();
  const cleanName = title.split(/\s(?:\||—|–)\s/)[0].trim() || title;
  const description = (page.metaDescription || '').trim();
  const siteName = deriveSiteName(origin, title, $);
  const lang = page.language || detectPageLanguage(fullUrl, $, title);
  const logoUrl = resolveLogoUrlFromDom($, fullUrl);
  const datePublished = extractPublishedDateFromDom($);
  const sameAs = extractSocialSameAsFromDom($);
  const authorName = extractAuthorNameFromDom($);

  const orgNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: siteName,
    url: `${origin}/`,
    ...(sameAs.length > 0 ? { sameAs } : {})
  };
  if (logoUrl) {
    orgNode.logo = { '@type': 'ImageObject', url: logoUrl };
  }

  const webSiteNode: Record<string, unknown> = {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    url: `${origin}/`,
    name: siteName,
    inLanguage: lang,
    publisher: { '@id': `${origin}/#organization` }
  };

  let primaryNode: Record<string, unknown>;
  switch (page.pageType) {
    case 'TechArticle':
      primaryNode = {
        '@type': 'TechArticle',
        '@id': `${fullUrl}#article`,
        headline: page.h1[0] || cleanName,
        ...(description ? { description } : {}),
        url: fullUrl,
        inLanguage: lang,
        mainEntityOfPage: { '@type': 'WebPage', '@id': fullUrl },
        author: authorName
          ? { '@type': 'Person', name: authorName }
          : { '@id': `${origin}/#organization` },
        publisher: { '@id': `${origin}/#organization` },
        ...(page.wordCount ? { wordCount: page.wordCount } : {}),
        ...(datePublished ? { datePublished } : {})
      };
      break;

    case 'Service':
      primaryNode = {
        '@type': 'Service',
        '@id': `${fullUrl}#service`,
        name: page.h1[0] || cleanName,
        ...(description ? { description } : {}),
        url: fullUrl,
        serviceType: deriveServiceType(fullUrl, title, page.h1),
        provider: { '@id': `${origin}/#organization` }
      };
      break;

    case 'Product':
      primaryNode = {
        '@type': 'Product',
        '@id': `${fullUrl}#product`,
        name: page.h1[0] || cleanName,
        ...(description ? { description } : {}),
        url: fullUrl,
        brand: { '@type': 'Brand', name: siteName }
      };
      break;

    case 'FAQPage':
      primaryNode = {
        '@type': 'FAQPage',
        '@id': `${fullUrl}#faq`,
        name: cleanName,
        ...(description ? { description } : {}),
        url: fullUrl,
        inLanguage: lang,
        isPartOf: { '@id': `${origin}/#website` }
      };
      break;

    case 'LocalBusiness':
      primaryNode = {
        '@type': 'LocalBusiness',
        '@id': `${fullUrl}#localbusiness`,
        name: page.h1[0] || siteName,
        ...(description ? { description } : {}),
        url: fullUrl,
        parentOrganization: { '@id': `${origin}/#organization` }
      };
      break;

    case 'AboutPage':
    case 'ContactPage':
    case 'CollectionPage':
    case 'WebPage':
    default:
      primaryNode = {
        '@type': page.pageType || 'WebPage',
        '@id': `${fullUrl}#webpage`,
        name: cleanName,
        ...(description ? { description } : {}),
        url: fullUrl,
        inLanguage: lang,
        isPartOf: { '@id': `${origin}/#website` },
        about: { '@id': `${origin}/#organization` }
      };
      break;
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [orgNode, webSiteNode, primaryNode]
  };
}

/**
 * Separates main-content images from repeated template chrome (header, nav, footer)
 * and ignores decorative aria-hidden / role="presentation" / 1x1 tracking pixels.
 */
export function auditImagesSeparatingChrome(
  $: cheerio.CheerioAPI,
  pageUrl: string
): {
  totalImages: number;
  imagesWithoutAlt: number;
  contentTotalImages: number;
  contentImagesWithoutAlt: number;
  templateChromeImages: number;
  templateChromeImagesWithoutAlt: number;
} {
  const seenContent = new Set<string>();
  const seenContentMissing = new Set<string>();
  const seenChrome = new Set<string>();
  const seenChromeMissing = new Set<string>();

  $('img').each((idx, el) => {
    const img = $(el);
    const ariaHidden = (img.attr('aria-hidden') || '').toLowerCase() === 'true';
    const role = (img.attr('role') || '').toLowerCase();
    const width = img.attr('width');
    const height = img.attr('height');
    if (ariaHidden || role === 'presentation' || role === 'none' || (width === '1' && height === '1')) {
      return;
    }

    const rawSrc = img.attr('src') || img.attr('data-src') || `inline-${idx}`;
    let key = rawSrc;
    try {
      key = new URL(rawSrc, pageUrl).toString();
    } catch {
      // keep rawSrc
    }

    const alt = img.attr('alt');
    const isMissingAlt = alt === undefined || alt === null || alt.trim() === '';
    const inChrome = img.closest('header, nav, footer').length > 0;

    if (inChrome) {
      seenChrome.add(key);
      if (isMissingAlt) seenChromeMissing.add(key);
    } else {
      seenContent.add(key);
      if (isMissingAlt) seenContentMissing.add(key);
    }
  });

  const contentTotalImages = seenContent.size;
  const contentImagesWithoutAlt = seenContentMissing.size;
  const templateChromeImages = seenChrome.size;
  const templateChromeImagesWithoutAlt = seenChromeMissing.size;

  return {
    totalImages: contentTotalImages + templateChromeImages,
    imagesWithoutAlt: contentImagesWithoutAlt + templateChromeImagesWithoutAlt,
    contentTotalImages,
    contentImagesWithoutAlt,
    templateChromeImages,
    templateChromeImagesWithoutAlt
  };
}

/**
 * Guarantees canonical homepage inclusion and proportional round-robin sampling
 * across language/top-level path buckets whenever maxPages < totalUrls.
 */
export function stratifyUrlsForSampling(
  urls: string[],
  cleanBaseUrl: string,
  maxPages: number
): string[] {
  const normalizedBase = normalizeCrawlUrl(cleanBaseUrl) || cleanBaseUrl;
  const seen = new Set<string>();
  const uniqueUrls: string[] = [];

  for (const raw of urls) {
    const norm = normalizeCrawlUrl(raw, normalizedBase);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      uniqueUrls.push(norm);
    }
  }

  // Ensure homepage `/` is included first if the root exists or if none matches `/`
  const homeUrl = normalizeCrawlUrl('/', normalizedBase) || `${normalizedBase.replace(/\/+$/, '')}/`;
  const homeIndex = uniqueUrls.findIndex((u) => isRootHomeUrl(u));
  let orderedHome: string | null = null;
  if (homeIndex >= 0) {
    orderedHome = uniqueUrls.splice(homeIndex, 1)[0];
  } else {
    orderedHome = homeUrl;
  }

  if (uniqueUrls.length + 1 <= maxPages) {
    return [orderedHome, ...uniqueUrls];
  }

  // Group remaining URLs by language/first-segment bucket for balanced coverage
  const buckets = new Map<string, string[]>();
  for (const u of uniqueUrls) {
    let bucketKey = 'root';
    try {
      const pathname = new URL(u).pathname;
      const langMatch = pathname.match(LANG_PREFIX_RE);
      if (langMatch) {
        bucketKey = `lang:${langMatch[1].toLowerCase()}`;
      } else {
        const seg = pathname.split('/').filter(Boolean)[0] || 'root';
        bucketKey = `en:${seg.toLowerCase()}`;
      }
    } catch {
      bucketKey = 'other';
    }
    const list = buckets.get(bucketKey) || [];
    list.push(u);
    buckets.set(bucketKey, list);
  }

  // Collapse English sub-buckets into one balanced `lang:en` vs `lang:ar` round-robin
  // while preserving path diversity inside English!
  const langQueues = new Map<string, string[]>();
  const bucketEntries = Array.from(buckets.entries());
  const nonLangBuckets = bucketEntries.filter(([k]) => !k.startsWith('lang:'));
  const langBuckets = bucketEntries.filter(([k]) => k.startsWith('lang:'));

  if (nonLangBuckets.length > 0) {
    const enQueue: string[] = [];
    let idx = 0;
    let added = true;
    while (added) {
      added = false;
      for (const [, list] of nonLangBuckets) {
        if (idx < list.length) {
          enQueue.push(list[idx]);
          added = true;
        }
      }
      idx++;
    }
    langQueues.set('lang:default', enQueue);
  }

  for (const [k, list] of langBuckets) {
    langQueues.set(k, [...list]);
  }

  const selected: string[] = [orderedHome];
  const queueEntries = Array.from(langQueues.values());
  let pointer = 0;
  while (selected.length < maxPages) {
    let pushedAny = false;
    for (const q of queueEntries) {
      if (pointer < q.length && selected.length < maxPages) {
        selected.push(q[pointer]);
        pushedAny = true;
      }
    }
    if (!pushedAny) break;
    pointer++;
  }

  return selected;
}
