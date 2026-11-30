import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { XMLParser } from 'fast-xml-parser';
import { PageMetadata, AuditIssue, CrawlSummary } from '@/types/site-intelligence';
import {
  auditImagesSeparatingChrome,
  buildFallbackSchema,
  detectPageLanguage,
  detectPageType,
  extractAllJsonLd,
  isLanguageOrRootHomeUrl,
  isLocalSeoTarget,
  normalizeCrawlUrl,
  resolveUrlInMap,
  stratifyUrlsForSampling
} from '@/lib/site-intel-helpers';
import { computeDeepPageDiagnostics, generateLinkSuggestions } from '@/lib/crawler-engine';
import { validateExternalUrl } from '@/lib/url-security';

export const maxDuration = 60; // Set timeout for serverless scraping

interface LiveCrawlRequest {
  sitemapUrl?: string;
  xmlContent?: string;
  baseUrl?: string;
  maxPages?: number;
  timeoutMs?: number;
  userAgent?: string;
  includeRobotsTxt?: boolean;
}

// Perform deep HTML auditing on live scraped DOM
function auditScrapedHtml(
  html: string,
  rawUrl: string,
  statusCode: number,
  loadTimeMs: number,
  cleanBaseUrl: string
): PageMetadata {
  const url = normalizeCrawlUrl(rawUrl, cleanBaseUrl) || rawUrl;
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

  // Extract ALL JSON-LD blocks BEFORE stripping script tags
  const { schemaJson: extractedSchemaJson, hasExistingSchema, schemaTypes } = extractAllJsonLd($);

  // Headings
  const h1: string[] = [];
  $('h1').each((_, el) => {
    const text = $(el).text().trim();
    if (text) h1.push(text);
  });

  const h2: string[] = [];
  $('h2').each((_, el) => {
    const text = $(el).text().trim();
    if (text) h2.push(text);
  });

  // Extract and deduplicate normalized outbound links (excluding self-links)
  const linkSet = new Set<string>();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (
      href &&
      !href.startsWith('javascript:') &&
      !href.startsWith('mailto:') &&
      !href.startsWith('tel:') &&
      !href.startsWith('#')
    ) {
      const normalizedLink = normalizeCrawlUrl(href, url);
      if (normalizedLink && normalizedLink !== url) {
        linkSet.add(normalizedLink);
      }
    }
  });
  const extractedLinks = Array.from(linkSet);

  // Image alt audit separating content images from repeated header/nav/footer chrome
  const imgAudit = auditImagesSeparatingChrome($, url);

  // Duplicate & head metadata tag counts BEFORE modifying DOM
  const titleCount = $('title').length;
  const metaDescCount = $('meta[name="description"]').length;
  const canonicalCount = $('link[rel="canonical"]').length;
  const viewportCount = $('meta[name="viewport"]').length;
  const viewportContent = $('meta[name="viewport"]').attr('content');
  const charsetAttr = $('meta[charset]').attr('charset') || 'UTF-8';
  const charsetCount = $('meta[charset], meta[http-equiv="Content-Type"]').length;
  const twitterCardCount = $('meta[name="twitter:card"]').length;
  const robotsMeta = $('meta[name="robots"]').attr('content')?.toLowerCase() || '';
  const listCount = $('ul, ol').length;
  const tableCount = $('table').length;
  const hasFaqInDom =
    $('dl').length > 0 || $('.faq, [id*="faq"], [class*="faq"]').length > 0;
  const hasTelLink =
    $('a[href^="tel:"]').length > 0 || html.toLowerCase().includes('href="tel:');
  const hasMapsEmbed =
    $(
      'iframe[src*="google.com/maps"], a[href*="google.com/maps"], a[href*="maps.google.com"], a[href*="goo.gl/maps"]'
    ).length > 0 ||
    html.toLowerCase().includes('google.com/maps') ||
    html.toLowerCase().includes('maps.google.com');

  const language = detectPageLanguage(url, $, title);
  const pageType = detectPageType(url, title, h1[0] || '', $, schemaTypes);

  // Word count (approximate clean text on a clone or stripped copy)
  const $textCopy = cheerio.load(html);
  $textCopy('script, style, noscript, svg').remove();
  const bodyText = $textCopy('body').text().replace(/\s+/g, ' ').trim();
  const words = bodyText.length > 0 ? bodyText.split(' ').filter((w) => w.length > 0) : [];
  const wordCount = words.length;

  // Preserve valid existing JSON-LD graph verbatim; only synthesize fallback when none exists
  const schemaJson = hasExistingSchema
    ? extractedSchemaJson
    : buildFallbackSchema(
        {
          url,
          title: title || 'Web Page',
          metaDescription,
          pageType,
          h1,
          wordCount,
          language
        },
        cleanBaseUrl,
        $
      );
  const schemaValid = Boolean(schemaJson && Object.keys(schemaJson).length > 0);

  // Auditing issues
  const issues: AuditIssue[] = [];

  // Title issues
  if (!title) {
    issues.push({
      id: `issue-title-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'MISSING_TITLE',
      message: 'Page has no <title> tag in the HTML <head>.',
      category: 'SEO',
      recommendation: 'Add a descriptive, keyword-optimized <title> tag between 50-60 characters.'
    });
  } else if (title.length < 25) {
    issues.push({
      id: `issue-title-short-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'TITLE_TOO_SHORT',
      message: `Title length (${title.length} chars) is below the recommended minimum of 25 characters.`,
      category: 'SEO',
      recommendation: 'Expand the title tag with primary intent keywords and brand modifiers.'
    });
  } else if (title.length > 65) {
    issues.push({
      id: `issue-title-long-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'TITLE_TOO_LONG',
      message: `Title length (${title.length} chars) exceeds 65 characters and may truncate in Google SERPs.`,
      category: 'SEO',
      recommendation: 'Condense title to under 60 characters for optimal search snippet display.'
    });
  }

  // Meta description issues
  if (!metaDescription) {
    issues.push({
      id: `issue-desc-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'MISSING_META_DESCRIPTION',
      message: 'Missing meta description tag. Search engines will generate automated snippets.',
      category: 'SEO',
      recommendation: 'Write an actionable 140-160 character meta description with a clear call to action.'
    });
  } else if (metaDescription.length < 50) {
    issues.push({
      id: `issue-desc-short-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'META_DESCRIPTION_TOO_SHORT',
      message: `Meta description is too short (${metaDescription.length} chars).`,
      category: 'SEO',
      recommendation: 'Expand the description to 130-160 characters for maximum CTR.'
    });
  }

  // Canonical tag
  if (!canonicalUrl) {
    issues.push({
      id: `issue-canonical-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'MISSING_CANONICAL',
      message: 'Missing <link rel="canonical"> tag. Susceptible to duplicate content penalties.',
      category: 'SEO',
      recommendation: `Add <link rel="canonical" href="${url}"> to specify the primary URL index.`
    });
  }

  // H1 Headings
  if (h1.length === 0) {
    issues.push({
      id: `issue-h1-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'MISSING_H1',
      message: 'No primary <h1> heading tag found on the page.',
      category: 'SEO',
      recommendation: 'Add exactly one clear, prominent <h1> tag representing the main topic.'
    });
  } else if (h1.length > 1) {
    issues.push({
      id: `issue-h1-multiple-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'MULTIPLE_H1',
      message: `Found ${h1.length} <h1> tags. Multiple H1 tags can dilute thematic relevance.`,
      category: 'SEO',
      recommendation: 'Consolidate headings so only one <h1> tag is used per page, with subheadings in <h2>-<h6>.'
    });
  }

  // Word count / thin content
  if (wordCount < 150) {
    issues.push({
      id: `issue-thin-content-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'THIN_CONTENT',
      message: `Low word count (${wordCount} words). Search engines may classify this as thin content.`,
      category: 'SEO',
      recommendation: 'Enrich page with comprehensive topic coverage, structured FAQ, or case studies.'
    });
  }

  // Missing image alts (template chrome separated from page content)
  if (imgAudit.contentImagesWithoutAlt > 0) {
    issues.push({
      id: `issue-img-alt-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'MISSING_IMAGE_ALT',
      message: `${imgAudit.contentImagesWithoutAlt} of ${imgAudit.contentTotalImages} content image(s) lack descriptive 'alt' attributes${imgAudit.templateChromeImagesWithoutAlt > 0 ? ` (${imgAudit.templateChromeImagesWithoutAlt} shared template chrome image(s) excluded)` : ''}.`,
      category: 'Accessibility',
      recommendation: 'Add contextual, screen-reader-friendly alt descriptions to all meaningful content images.'
    });
  } else if (imgAudit.templateChromeImagesWithoutAlt > 0) {
    issues.push({
      id: `issue-img-alt-chrome-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'TEMPLATE_IMAGE_ALT_MISSING',
      message: `${imgAudit.templateChromeImagesWithoutAlt} shared template chrome image(s) (header/nav/footer) lack descriptive 'alt' attributes.`,
      category: 'Accessibility',
      recommendation: 'Fix shared layout template images once globally (or mark decorative icons aria-hidden="true").'
    });
  }

  // Schema presence audit (distinguish pre-existing on-page schema from synthesized fallback)
  if (!hasExistingSchema) {
    issues.push({
      id: `issue-schema-missing-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'SCHEMA_MISSING',
      message: 'No pre-existing JSON-LD structured data found on live page; fallback @graph schema synthesized for export.',
      category: 'Schema',
      recommendation: `Embed the generated Schema.org ${pageType} JSON-LD graph in <head> before deployment.`
    });
  }

  // OpenGraph & Social Metadata check
  if (!ogTitle || !ogDescription) {
    issues.push({
      id: `issue-og-missing-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'INCOMPLETE_OPENGRAPH',
      message: 'Incomplete Open Graph meta tags (missing og:title, og:description, or og:image).',
      category: 'SEO',
      recommendation: 'Provide complete Open Graph tags for optimal social sharing and rich previews.'
    });
  }

  // Duplicate Tags and Metadata Tags Deep Check
  if (titleCount > 1) {
    issues.push({
      id: `issue-title-dup-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'DUPLICATE_TITLE',
      message: `Multiple <title> tags (${titleCount}) detected in HTML head.`,
      category: 'SEO',
      recommendation: 'Consolidate to a single definitive <title> tag.'
    });
  }

  if (metaDescCount > 1) {
    issues.push({
      id: `issue-desc-dup-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'DUPLICATE_META_DESCRIPTION',
      message: `Found ${metaDescCount} <meta name="description"> tags.`,
      category: 'SEO',
      recommendation: 'Remove duplicate meta description tags and specify only one per URL.'
    });
  }

  if (canonicalCount > 1) {
    issues.push({
      id: `issue-canonical-dup-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'DUPLICATE_CANONICAL',
      message: `Multiple rel="canonical" tags (${canonicalCount}) detected. Search engines will ignore all canonical links.`,
      category: 'SEO',
      recommendation: 'Remove duplicate canonical tags to specify exactly one canonical URL.'
    });
  }

  if (viewportCount === 0) {
    issues.push({
      id: `issue-viewport-missing-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'VIEWPORT_MISSING',
      message: 'Missing responsive <meta name="viewport"> tag.',
      category: 'SEO',
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> for mobile friendliness.'
    });
  } else if (viewportCount > 1) {
    issues.push({
      id: `issue-viewport-dup-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'DUPLICATE_VIEWPORT',
      message: `Duplicate <meta name="viewport"> tags detected (${viewportCount} tags).`,
      category: 'SEO',
      recommendation: 'Keep only one viewport tag.'
    });
  }

  if (charsetCount === 0) {
    issues.push({
      id: `issue-charset-missing-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'CHARSET_MISSING',
      message: 'Missing <meta charset="UTF-8"> character encoding tag.',
      category: 'SEO',
      recommendation: 'Add <meta charset="UTF-8"> in <head>.'
    });
  }

  if (twitterCardCount === 0) {
    issues.push({
      id: `issue-twitter-missing-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'TWITTER_CARD_MISSING',
      message: 'Missing Twitter card summary meta tag.',
      category: 'SEO',
      recommendation: 'Add <meta name="twitter:card" content="summary_large_image">.'
    });
  }

  // ==========================================
  // --- AEO / GEO (Answer Engine Optimization) Audits ---
  // ==========================================
  const schemaStr = JSON.stringify(schemaJson || {}).toLowerCase();
  const rawHtmlLower = html.toLowerCase();

  const hasSameAs =
    schemaStr.includes('"sameas"') ||
    (Array.isArray(schemaJson?.sameAs) && schemaJson.sameAs.length > 0) ||
    (Array.isArray((schemaJson?.publisher as Record<string, unknown> | undefined)?.sameAs) &&
      ((schemaJson?.publisher as Record<string, unknown>).sameAs as unknown[]).length > 0);

  if (!hasSameAs) {
    issues.push({
      id: `issue-geo-sameas-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'GEO_ENTITY_SAMEAS_MISSING',
      category: 'AEO/GEO',
      message: 'Schema lacks authoritative "sameAs" entity graph triples.',
      recommendation:
        'Add sameAs links to Wikipedia, Wikidata, LinkedIn, or official social profiles to anchor entity disambiguation in ChatGPT, Perplexity, and Gemini.'
    });
  }

  const hasFaqInSchema =
    schemaStr.includes('faqpage') ||
    schemaStr.includes('question') ||
    schemaStr.includes('acceptedanswer');

  if (!hasFaqInSchema && !hasFaqInDom && wordCount > 600) {
    issues.push({
      id: `issue-aeo-faq-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'AEO_FAQ_SCHEMA_MISSING',
      category: 'AEO/GEO',
      message: 'No FAQPage schema or structured Q&A definition format detected.',
      recommendation:
        'Incorporate Schema.org FAQPage or Q&A triples with concise answers (<150 words) to enable direct citation in Google AI Overviews and answer engines.'
    });
  }

  const isEditorial = pageType === 'TechArticle' || url.includes('/blog') || url.includes('/guide');
  const hasAuthorInSchema = schemaStr.includes('"author"') || schemaStr.includes('"creator"');
  if (isEditorial && !hasAuthorInSchema) {
    issues.push({
      id: `issue-aeo-eeat-author-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'AEO_EEAT_AUTHOR_MISSING',
      category: 'AEO/GEO',
      message: 'Editorial content is missing explicit Schema.org Person author credentials.',
      recommendation:
        'Declare an author entity with name, jobTitle, knowsAbout, and author profile URL to strengthen E-E-A-T citation trust.'
    });
  }

  if (robotsMeta.includes('noindex') || robotsMeta.includes('nosnippet')) {
    issues.push({
      id: `issue-geo-robots-block-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'GEO_AI_SEARCH_BLOCKED',
      category: 'AEO/GEO',
      message: 'Robots meta tag restricts snippet synthesis or indexing.',
      recommendation: 'Remove restrictive noindex/nosnippet directives to permit AI generative citation.'
    });
  } else if (!robotsMeta.includes('max-snippet') && !robotsMeta.includes('max-image-preview')) {
    issues.push({
      id: `issue-geo-robots-snippet-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'GEO_SNIPPET_DIRECTIVES_MISSING',
      category: 'AEO/GEO',
      message: 'Missing max-snippet and max-image-preview:large directives.',
      recommendation:
        'Add <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1"> for full AI answer engine preview eligibility.'
    });
  }

  if (wordCount > 800 && listCount === 0 && tableCount === 0) {
    issues.push({
      id: `issue-aeo-table-list-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'AEO_STRUCTURED_LIST_DENSITY',
      category: 'AEO/GEO',
      message: 'Long-form content lacks structured bullet lists or comparison tables.',
      recommendation:
        'Break key takeaways into ordered/unordered lists or summary tables to boost entity extraction rates by Perplexity and Google SGE.'
    });
  }

  // ==========================================
  // --- Local Map Pack & Local SEO Audits (scoped strictly to genuine location/contact pages) ---
  // ==========================================
  const isLocalTarget = isLocalSeoTarget(url, pageType, title);

  const hasLocalBusinessSchema =
    schemaStr.includes('localbusiness') ||
    schemaStr.includes('"store"') ||
    schemaStr.includes('"restaurant"') ||
    schemaStr.includes('professionalservice');
  const hasGeoCoords =
    schemaStr.includes('"geo"') && (schemaStr.includes('latitude') || schemaStr.includes('"lat"'));
  const phoneRegex = /(?:\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
  const hasPhoneText = phoneRegex.test(html);
  const hasMapsInSchema = schemaStr.includes('hasmap') || schemaStr.includes('maps.google.com');

  if (isLocalTarget && !hasLocalBusinessSchema) {
    issues.push({
      id: `issue-local-schema-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'LOCAL_MAP_PACK_SCHEMA_MISSING',
      category: 'Local SEO',
      message: 'Local or contact target page is missing Schema.org LocalBusiness structured data.',
      recommendation:
        'Add Schema.org LocalBusiness markup with name, telephone, PostalAddress, and priceRange to qualify for Google Local Map Pack positioning.'
    });
  }

  if (isLocalTarget && hasLocalBusinessSchema && !hasGeoCoords) {
    issues.push({
      id: `issue-local-geo-coords-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'LOCAL_GEO_COORDINATES_MISSING',
      category: 'Local SEO',
      message: 'LocalBusiness schema markup lacks precise GeoCoordinates (lat/long).',
      recommendation:
        'Add "geo": { "@type": "GeoCoordinates", "latitude": ..., "longitude": ... } to anchor Google Maps geolocation.'
    });
  }

  if (isLocalTarget && !hasTelLink && !hasPhoneText) {
    issues.push({
      id: `issue-local-nap-phone-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'LOCAL_NAP_PHONE_MISSING',
      category: 'Local SEO',
      message: 'No phone number or clickable tel: link found on local target page.',
      recommendation:
        'Include a prominent clickable tel: link matching your Google Business Profile for NAP consistency.'
    });
  }

  if (isLocalTarget && !hasMapsEmbed && !hasMapsInSchema) {
    issues.push({
      id: `issue-local-maps-embed-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'LOCAL_GOOGLE_MAPS_EMBED_MISSING',
      category: 'Local SEO',
      message: 'No Google Maps embed, GBP CID link, or schema "hasMap" reference detected.',
      recommendation:
        'Embed your verified Google Business Profile map or link your Google Place CID to maximize local proximity verification.'
    });
  }

  const hasOpeningHours =
    schemaStr.includes('openinghours') || rawHtmlLower.includes('openinghours');
  if (isLocalTarget && hasLocalBusinessSchema && !hasOpeningHours) {
    issues.push({
      id: `issue-local-hours-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'LOCAL_OPENING_HOURS_MISSING',
      category: 'Local SEO',
      message: 'Missing openingHoursSpecification in local schema markup.',
      recommendation:
        'Define openingHoursSpecification so Google Search and Google Maps display accurate open/closed status.'
    });
  }

  let duplicateTagsFound = 0;
  if (titleCount > 1) duplicateTagsFound += titleCount - 1;
  if (metaDescCount > 1) duplicateTagsFound += metaDescCount - 1;
  if (canonicalCount > 1) duplicateTagsFound += canonicalCount - 1;
  if (viewportCount > 1) duplicateTagsFound += viewportCount - 1;

  const basePage: PageMetadata = {
    url,
    title: title || 'Untitled Page',
    metaDescription,
    canonicalUrl,
    h1,
    h2,
    ogTitle,
    ogDescription,
    ogImage,
    ogUrl: canonicalUrl || url,
    viewport: viewportContent,
    charset: charsetAttr,
    duplicateTagsCount: duplicateTagsFound,
    wordCount,
    statusCode,
    loadTimeMs,
    pageType,
    language,
    inlinksCount: 0,
    outlinksCount: extractedLinks.length,
    schemaValid,
    hasExistingSchema,
    schemaJson,
    issues,
    extractedLinks,
    imagesWithoutAlt: imgAudit.imagesWithoutAlt,
    totalImages: imgAudit.totalImages,
    contentImagesWithoutAlt: imgAudit.contentImagesWithoutAlt,
    templateImagesWithoutAlt: imgAudit.templateChromeImagesWithoutAlt,
    rawHtml: html,
    htmlSizeBytes: Buffer.byteLength(html, 'utf8'),
    isLiveFetched: true,
    lastFetchedAt: new Date().toISOString(),
    hasFaqSchema: hasFaqInSchema,
    hasEntitySameAs: hasSameAs,
    hasLocalBusinessSchema,
    hasGeoCoordinates: hasGeoCoords,
    hasNapPhone: hasTelLink || hasPhoneText,
    hasGoogleMapsLink: hasMapsEmbed || hasMapsInSchema
  };

  const deepDiagnostics = computeDeepPageDiagnostics(basePage);
  return {
    ...basePage,
    ...deepDiagnostics
  };
}

export async function POST(req: NextRequest) {
  try {
    const body: LiveCrawlRequest = await req.json();
    const rawBaseUrl = (body.baseUrl || 'https://holisticgrowthmarketing.com').trim();
    const normalizedBase = normalizeCrawlUrl(rawBaseUrl) || rawBaseUrl.replace(/\/+$/, '');
    let cleanBaseUrl = normalizedBase.replace(/\/+$/, '');
    try {
      cleanBaseUrl = new URL(normalizedBase).origin;
    } catch {
      // keep cleanBaseUrl
    }

    let sitemapUrl = (body.sitemapUrl || `${cleanBaseUrl}/sitemap.xml`).trim();
    if (sitemapUrl.startsWith('/')) {
      sitemapUrl = `${cleanBaseUrl}${sitemapUrl}`;
    } else if (!sitemapUrl.startsWith('http://') && !sitemapUrl.startsWith('https://')) {
      sitemapUrl = `https://${sitemapUrl}`;
    }

    const maxPages = Math.min(Math.max(1, Number(body.maxPages) || 2000), 2500);
    const hasUploadedXml = Boolean(
      body.xmlContent && typeof body.xmlContent === 'string' && body.xmlContent.trim()
    );

    const hostValidationCache = new Map<string, boolean>();
    const assertSafeExternalUrl = async (target: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const parsed = new URL(target);
        const hostKey = `${parsed.protocol}//${parsed.host}`;
        const cached = hostValidationCache.get(hostKey);
        if (cached === true) return { ok: true };
      } catch {
        return { ok: false, error: `Invalid URL: ${target}` };
      }

      const check = await validateExternalUrl(target, { allowHttp: true });
      if (!check.valid || !check.url) {
        return { ok: false, error: check.error || 'Target URL is not permitted' };
      }
      hostValidationCache.set(`${check.url.protocol}//${check.url.host}`, true);
      return { ok: true };
    };

    const startTime = Date.now();
    const fetchedUrlsSet = new Set<string>();
    const discoveredSitemaps: string[] = [];

    const addDiscoveredUrl = (rawLoc: string) => {
      const normalized = normalizeCrawlUrl(rawLoc, cleanBaseUrl);
      if (normalized) {
        fetchedUrlsSet.add(normalized);
      }
    };

    const browserHeaders = {
      'User-Agent':
        body.userAgent ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9,ar;q=0.8',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache'
    };

    let xmlContent = '';

    if (hasUploadedXml && body.xmlContent) {
      xmlContent = body.xmlContent.trim();
    } else {
      const sitemapCheck = await assertSafeExternalUrl(sitemapUrl);
      if (!sitemapCheck.ok) {
        return NextResponse.json(
          { success: false, error: sitemapCheck.error || 'Invalid sitemap URL' },
          { status: 400 }
        );
      }

      const fetchSitemapWithTimeout = async (target: string, headers: Record<string, string>) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 10000);
        try {
          return await fetch(target, {
            headers,
            signal: ctrl.signal,
            next: { revalidate: 0 }
          });
        } finally {
          clearTimeout(timer);
        }
      };

      let sitemapResponse: Response;
      try {
        sitemapResponse = await fetchSitemapWithTimeout(sitemapUrl, browserHeaders);
      } catch (fetchErr: unknown) {
        return NextResponse.json(
          {
            success: false,
            error: `Sitemap request timed out or failed for ${sitemapUrl}: ${fetchErr instanceof Error ? fetchErr.message : 'Network error'}`
          },
          { status: 504 }
        );
      }

      if (!sitemapResponse.ok) {
        try {
          sitemapResponse = await fetchSitemapWithTimeout(sitemapUrl, {
            'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
            Accept: '*/*'
          });
        } catch {
          // keep initial non-ok response handling below
        }
      }

      if (!sitemapResponse.ok) {
        return NextResponse.json(
          {
            success: false,
            error: `Failed to fetch live sitemap from ${sitemapUrl}: HTTP ${sitemapResponse.status} ${sitemapResponse.statusText}`
          },
          { status: 400 }
        );
      }

      xmlContent = await sitemapResponse.text();
    }

    // Parse XML Sitemap
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_'
    });
    const parsedXml = parser.parse(xmlContent);

    if (parsedXml.sitemapindex && parsedXml.sitemapindex.sitemap) {
      const sitemaps = Array.isArray(parsedXml.sitemapindex.sitemap)
        ? parsedXml.sitemapindex.sitemap
        : [parsedXml.sitemapindex.sitemap];

      for (const sm of sitemaps) {
        if (sm.loc) {
          const smUrl = normalizeCrawlUrl(String(sm.loc), cleanBaseUrl);
          if (smUrl && !discoveredSitemaps.includes(smUrl)) {
            discoveredSitemaps.push(smUrl);
          }
        }
      }

      for (const subSitemapUrl of discoveredSitemaps) {
        try {
          const subCheck = await assertSafeExternalUrl(subSitemapUrl);
          if (!subCheck.ok) continue;

          const subCtrl = new AbortController();
          const subTimer = setTimeout(() => subCtrl.abort(), 9000);
          let subRes: Response;
          try {
            subRes = await fetch(subSitemapUrl, {
              headers: browserHeaders,
              signal: subCtrl.signal,
              next: { revalidate: 0 }
            });
          } finally {
            clearTimeout(subTimer);
          }
          if (subRes.ok) {
            const subXml = await subRes.text();
            const subParsed = parser.parse(subXml);
            if (subParsed.urlset && subParsed.urlset.url) {
              const urls = Array.isArray(subParsed.urlset.url)
                ? subParsed.urlset.url
                : [subParsed.urlset.url];
              for (const u of urls) {
                if (u.loc) addDiscoveredUrl(String(u.loc));
              }
            } else {
              const locMatches = subXml.match(/<loc>(.*?)<\/loc>/g);
              if (locMatches) {
                for (const match of locMatches) {
                  const clean = match.replace(/<\/?loc>/g, '').trim();
                  if (clean && !clean.endsWith('.xml')) {
                    addDiscoveredUrl(clean);
                  }
                }
              }
            }
          }
        } catch (e) {
          console.error(`Failed to parse sub-sitemap: ${subSitemapUrl}`, e);
        }
      }
    } else if (parsedXml.urlset && parsedXml.urlset.url) {
      const urls = Array.isArray(parsedXml.urlset.url)
        ? parsedXml.urlset.url
        : [parsedXml.urlset.url];
      for (const u of urls) {
        if (u.loc) addDiscoveredUrl(String(u.loc));
      }
    } else {
      const locMatches = xmlContent.match(/<loc>(.*?)<\/loc>/g);
      if (locMatches) {
        for (const match of locMatches) {
          const clean = match.replace(/<\/?loc>/g, '').trim();
          if (clean && !clean.endsWith('.xml')) {
            addDiscoveredUrl(clean);
          }
        }
      }
    }

    const fetchedUrls = Array.from(fetchedUrlsSet);
    if (fetchedUrls.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Parsed sitemap at ${sitemapUrl} but found 0 <loc> URLs.`
        },
        { status: 400 }
      );
    }

    // Ensure canonical homepage `/` is included and sample proportionally across languages/sections
    const targetUrls = stratifyUrlsForSampling(fetchedUrls, cleanBaseUrl, maxPages);
    const totalDiscoveredCount = Math.max(fetchedUrls.length, targetUrls.length);

    // Scrape each URL live with bounded concurrency
    const auditedPages: PageMetadata[] = [];
    const concurrency = 6;

    for (let i = 0; i < targetUrls.length; i += concurrency) {
      const chunk = targetUrls.slice(i, i + concurrency);

      const chunkPromises = chunk.map(async (targetUrl) => {
        const safeCheck = await assertSafeExternalUrl(targetUrl);
        if (!safeCheck.ok) {
          return {
            url: targetUrl,
            title: 'Blocked Target URL',
            metaDescription: '',
            canonicalUrl: '',
            h1: [],
            h2: [],
            wordCount: 0,
            statusCode: 400,
            loadTimeMs: 0,
            pageType: 'WebPage',
            inlinksCount: 0,
            outlinksCount: 0,
            schemaValid: false,
            hasExistingSchema: false,
            schemaJson: {},
            extractedLinks: [],
            imagesWithoutAlt: 0,
            totalImages: 0,
            isLiveFetched: false,
            issues: [
              {
                id: `issue-ssrf-block-${Math.random().toString(36).substring(7)}`,
                type: 'critical',
                code: 'URL_BLOCKED',
                message: safeCheck.error || 'Target URL rejected by security policy.',
                category: 'Performance',
                recommendation: 'Use a public HTTP/HTTPS URL on an external host.'
              }
            ]
          } as PageMetadata;
        }

        const pageStart = Date.now();
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 12000);

          const response = await fetch(targetUrl, {
            headers: browserHeaders,
            signal: controller.signal,
            next: { revalidate: 0 }
          });

          clearTimeout(timeout);
          const loadTimeMs = Math.max(1, Date.now() - pageStart);
          const html = await response.text();

          return auditScrapedHtml(html, targetUrl, response.status, loadTimeMs, cleanBaseUrl);
        } catch (err: unknown) {
          const loadTimeMs = Math.max(1, Date.now() - pageStart);
          const isTimeout = err instanceof Error && err.name === 'AbortError';
          const errMsg = err instanceof Error ? err.message : 'Unknown network error';

          return {
            url: targetUrl,
            title: 'Failed to Load Page',
            metaDescription: '',
            canonicalUrl: '',
            h1: [],
            h2: [],
            wordCount: 0,
            statusCode: isTimeout ? 408 : 500,
            loadTimeMs,
            pageType: 'WebPage',
            inlinksCount: 0,
            outlinksCount: 0,
            schemaValid: false,
            hasExistingSchema: false,
            schemaJson: {},
            extractedLinks: [],
            imagesWithoutAlt: 0,
            totalImages: 0,
            isLiveFetched: false,
            issues: [
              {
                id: `issue-fetch-fail-${Math.random().toString(36).substring(7)}`,
                type: 'critical',
                code: isTimeout ? 'REQUEST_TIMEOUT' : 'FETCH_ERROR',
                message: isTimeout
                  ? 'Page request timed out after 12s.'
                  : `HTTP connection error: ${errMsg}`,
                category: 'Performance',
                recommendation: 'Check server availability, DNS propagation, and firewall rate-limiting.'
              }
            ]
          } as PageMetadata;
        }
      });

      const chunkResults = await Promise.all(chunkPromises);
      auditedPages.push(...chunkResults);
    }

    // Build canonical URL map so /ar/, /ar/index.html, and /ar collapse to the SAME target page
    const urlMap = new Map<string, PageMetadata>();
    for (const page of auditedPages) {
      const normKey = normalizeCrawlUrl(page.url, cleanBaseUrl) || page.url;
      urlMap.set(normKey, page);
    }

    // Deduplicate normalized edges and compute exact inlinksCount
    for (const page of auditedPages) {
      const uniqueResolvedLinks = new Set<string>();
      for (const rawTarget of page.extractedLinks || []) {
        const resolved = resolveUrlInMap(rawTarget, urlMap);
        if (resolved) {
          if (resolved.url !== page.url) {
            uniqueResolvedLinks.add(resolved.url);
          }
        } else {
          const normTarget = normalizeCrawlUrl(rawTarget, page.url) || rawTarget;
          if (normTarget && normTarget !== page.url) {
            uniqueResolvedLinks.add(normTarget);
          }
        }
      }

      page.extractedLinks = Array.from(uniqueResolvedLinks);
      page.outlinksCount = page.extractedLinks.length;

      for (const targetUrl of page.extractedLinks) {
        const targetObj = resolveUrlInMap(targetUrl, urlMap);
        if (targetObj && targetObj.url !== page.url) {
          targetObj.inlinksCount = (targetObj.inlinksCount || 0) + 1;
        }
      }
    }

    // Emit orphan warnings ONLY AFTER normalized graph inlinks are computed
    for (const page of auditedPages) {
      if (!isLanguageOrRootHomeUrl(page.url) && page.inlinksCount === 0) {
        page.issues.push({
          id: `issue-orphan-${Math.random().toString(36).substring(7)}`,
          type: 'warning',
          code: 'ORPHAN_PAGE',
          message: 'Zero internal inlinks found within crawled sitemap pages.',
          category: 'Links',
          recommendation:
            'Add contextual internal links from high-authority topic clusters and category hubs.'
        });
        const refreshed = computeDeepPageDiagnostics(page);
        page.healthScore = refreshed.healthScore;
      }
    }

    // Generate AI internal link suggestions from final normalized graph & inlinksCount
    const aiSuggestions = generateLinkSuggestions(auditedPages);

    const elapsedSeconds = (Date.now() - startTime) / 1000;
    const criticalCount = auditedPages.reduce(
      (acc, p) => acc + p.issues.filter((i) => i.type === 'critical').length,
      0
    );
    const warningCount = auditedPages.reduce(
      (acc, p) => acc + p.issues.filter((i) => i.type === 'warning').length,
      0
    );
    const noticeCount = auditedPages.reduce(
      (acc, p) => acc + p.issues.filter((i) => i.type === 'notice').length,
      0
    );

    const coveragePct =
      totalDiscoveredCount > 0
        ? Number(((auditedPages.length / totalDiscoveredCount) * 100).toFixed(1))
        : 100;

    const measuredTimes = auditedPages
      .filter((p) => p.isLiveFetched && typeof p.loadTimeMs === 'number' && p.loadTimeMs > 0)
      .map((p) => p.loadTimeMs);

    const avgResponseTimeMs =
      measuredTimes.length > 0
        ? Math.round(measuredTimes.reduce((a, b) => a + b, 0) / measuredTimes.length)
        : null;

    const avgHealthScore = auditedPages.length
      ? Math.round(
          auditedPages.reduce((acc, p) => acc + (p.healthScore ?? 70), 0) / auditedPages.length
        )
      : 0;

    const avgComprehensiveScore = auditedPages.length
      ? Math.round(
          auditedPages.reduce(
            (acc, p) => acc + (p.comprehensiveScore ?? p.healthScore ?? 70),
            0
          ) / auditedPages.length
        )
      : 0;

    const avgSeoScore = auditedPages.length
      ? Math.round(
          auditedPages.reduce((acc, p) => acc + (p.seoScore ?? 70), 0) / auditedPages.length
        )
      : 0;

    const avgSchemaScore = auditedPages.length
      ? Math.round(
          auditedPages.reduce((acc, p) => acc + (p.schemaScore ?? 50), 0) / auditedPages.length
        )
      : 0;

    const avgAeoScore = auditedPages.length
      ? Math.round(
          auditedPages.reduce((acc, p) => acc + (p.aeoScore ?? 50), 0) / auditedPages.length
        )
      : 0;

    const localPages = auditedPages.filter((p) => typeof p.localMapPackScore === 'number');
    const avgLocalScore = localPages.length
      ? Math.round(
          localPages.reduce((acc, p) => acc + (p.localMapPackScore || 0), 0) / localPages.length
        )
      : undefined;

    const summary: CrawlSummary = {
      taskId: `live-crawl-${Date.now()}`,
      status: 'done',
      totalPages: totalDiscoveredCount,
      crawledPages: auditedPages.length,
      percent: coveragePct,
      coveragePercent: coveragePct,
      criticalIssuesCount: criticalCount,
      warningIssuesCount: warningCount,
      noticeIssuesCount: noticeCount,
      totalLinksFound: auditedPages.reduce((acc, p) => acc + (p.extractedLinks?.length || 0), 0),
      schemasGeneratedCount: auditedPages.filter((p) => p.schemaValid).length,
      existingSchemasCount: auditedPages.filter((p) => p.hasExistingSchema).length,
      aiSuggestionsCount: aiSuggestions.length,
      elapsedSeconds: Math.round(elapsedSeconds),
      avgResponseTimeMs,
      responseTimeMeasured: measuredTimes.length > 0,
      avgHealthScore,
      avgComprehensiveScore,
      avgSeoScore,
      avgSchemaScore,
      avgAeoScore,
      avgLocalScore,
      startTime,
      endTime: Date.now()
    };

    return NextResponse.json({
      success: true,
      source: 'live-sitemap',
      sitemapUrl,
      totalSitemapUrls: totalDiscoveredCount,
      crawledCount: auditedPages.length,
      summary,
      pages: auditedPages,
      suggestions: aiSuggestions
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal crawler exception';
    console.error('[Live Crawler Error]', error);
    return NextResponse.json(
      {
        success: false,
        error: `Failed to crawl live sitemap: ${message}`
      },
      { status: 500 }
    );
  }
}
