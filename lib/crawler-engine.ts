import * as cheerio from 'cheerio';
import { CrawlConfig, PageMetadata, PageType, AuditIssue, LinkEdge, AISuggestion, LogMessage } from '@/types/site-intelligence';
import {
  auditImagesSeparatingChrome,
  buildFallbackSchema,
  detectPageLanguage,
  isLanguageOrRootHomeUrl,
  isLocalSeoTarget,
  isUtilityOrLegalPage,
  normalizeCrawlUrl
} from '@/lib/site-intel-helpers';

export const DEFAULT_CONFIG: CrawlConfig = {
  sitemap: 'https://holisticgrowthmarketing.com/sitemap.xml',
  output_dir: './schemas',
  base_url: 'https://holisticgrowthmarketing.com',
  delay: 0.2,
  concurrency: 4,
  cache_dir: './html_cache',
  no_fetch: false,
  no_cache: false,
  audit: true,
  link_graph: true,
  ai_suggest: true,
  schema_fix: true,
  max_pages: 2000,
  user_agent: 'Mozilla/5.0 (compatible; SiteIntelligenceBot/2.1; +https://holisticgrowthmarketing.com/bot)',
  url_filter_regex: '',
  exclude_paths: '/admin, /login, /cart',
  obey_robots: true,
  timeout_seconds: 10,
};

export interface SitePresetConfig {
  name: string;
  baseUrl: string;
  sitemap: string;
  description: string;
}

export const SITE_PRESETS: SitePresetConfig[] = [
  {
    name: 'Holistic Growth Marketing',
    baseUrl: 'https://holisticgrowthmarketing.com',
    sitemap: 'https://holisticgrowthmarketing.com/sitemap.xml',
    description: 'Enterprise Search Intelligence & AI Infrastructure (Live Production Site)'
  },
  {
    name: 'Jason Gibson Dev Portfolio',
    baseUrl: 'https://jasongibson.dev',
    sitemap: 'https://jasongibson.dev/sitemap.xml',
    description: 'Principal Full-Stack Architect & Growth Automation Portfolio'
  }
];

// Helper to generate schema JSON-LD based on page type & real metadata (never fabricates dates or assets)
export function generateSchema(page: Partial<PageMetadata>, baseUrl: string): Record<string, any> {
  return buildFallbackSchema(
    {
      url: page.url || baseUrl,
      title: page.title || 'Untitled',
      metaDescription: page.metaDescription || '',
      pageType: page.pageType || 'WebPage',
      h1: page.h1 || [],
      wordCount: page.wordCount,
      language: page.language
    },
    baseUrl
  );
}

// SEO Audit engine: checks a page against comprehensive enterprise rules
export function auditPage(page: Partial<PageMetadata>): AuditIssue[] {
  const issues: AuditIssue[] = [];

  // Parse HTML if present to perform deep DOM metadata & duplicate tags audit
  let htmlDoc: cheerio.CheerioAPI | null = null;
  if (page.rawHtml && typeof page.rawHtml === 'string' && page.rawHtml.trim() !== '') {
    try {
      htmlDoc = cheerio.load(page.rawHtml);
    } catch {
      htmlDoc = null;
    }
  }

  // --- Title Checks ---
  if (!page.title || page.title.trim() === '') {
    issues.push({
      id: `title-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'TITLE_MISSING',
      category: 'SEO',
      message: 'Page is missing a <title> tag entirely.',
      recommendation: 'Add a descriptive <title> tag between 50-60 characters including primary target keywords.'
    });
  } else if (page.title.length < 30) {
    issues.push({
      id: `title-short-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'TITLE_TOO_SHORT',
      category: 'SEO',
      message: `Title is too short (${page.title.length} chars). Recommended: 50-60 characters.`,
      recommendation: 'Expand the title to include brand name and primary topic value proposition.'
    });
  } else if (page.title.length > 70) {
    issues.push({
      id: `title-long-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'TITLE_TOO_LONG',
      category: 'SEO',
      message: `Title is lengthy (${page.title.length} chars) and may be truncated on Google SERPs.`,
      recommendation: 'Keep primary keyword in first 50 characters to prevent mobile truncation.'
    });
  }

  // Duplicate Title Check
  if (htmlDoc) {
    const titleTagsCount = htmlDoc('title').length;
    if (titleTagsCount > 1) {
      issues.push({
        id: `title-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'critical',
        code: 'DUPLICATE_TITLE',
        category: 'SEO',
        message: `Multiple <title> tags detected (${titleTagsCount} found). Search engines will pick one unpredictably.`,
        recommendation: 'Remove duplicate <title> tags so that exactly one canonical title is specified in <head>.'
      });
    }
  }

  // --- Meta Description Checks ---
  if (!page.metaDescription || page.metaDescription.trim() === '') {
    issues.push({
      id: `desc-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'META_DESC_MISSING',
      category: 'SEO',
      message: 'Missing meta description tag.',
      recommendation: 'Craft a compelling meta description (130-160 characters) with a clear Call to Action.'
    });
  } else if (page.metaDescription.length < 60) {
    issues.push({
      id: `desc-short-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'META_DESC_TOO_SHORT',
      category: 'SEO',
      message: `Meta description is under 60 chars (${page.metaDescription.length} chars).`,
      recommendation: 'Provide more context to improve search snippet Click-Through Rate.'
    });
  }

  // Duplicate Meta Description Check
  if (htmlDoc) {
    const metaDescCount = htmlDoc('meta[name="description"]').length;
    if (metaDescCount > 1) {
      issues.push({
        id: `desc-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'DUPLICATE_META_DESC',
        category: 'SEO',
        message: `Duplicate <meta name="description"> tags found (${metaDescCount} tags).`,
        recommendation: 'Consolidate down to a single optimized meta description per URL.'
      });
    }
  }

  // --- Canonical Checks ---
  if (!page.canonicalUrl || page.canonicalUrl.trim() === '') {
    issues.push({
      id: `canonical-missing-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'CANONICAL_MISSING',
      category: 'SEO',
      message: 'No rel="canonical" link found.',
      recommendation: 'Add a self-referencing canonical URL to protect against duplicate URL parameters.'
    });
  }

  // Duplicate Canonical Link Check
  if (htmlDoc) {
    const canonicalCount = htmlDoc('link[rel="canonical"]').length;
    if (canonicalCount > 1) {
      issues.push({
        id: `canonical-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'critical',
        code: 'DUPLICATE_CANONICAL',
        category: 'SEO',
        message: `Multiple canonical link tags detected (${canonicalCount} found). Google will ignore all canonical directives.`,
        recommendation: 'Remove duplicate rel="canonical" tags so that only one definitive target is declared.'
      });
    }
  }

  // --- Viewport & Character Encoding Metadata Checks ---
  if (htmlDoc) {
    const viewportTags = htmlDoc('meta[name="viewport"]');
    if (viewportTags.length === 0) {
      issues.push({
        id: `viewport-missing-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'VIEWPORT_MISSING',
        category: 'SEO',
        message: 'Missing responsive <meta name="viewport"> tag.',
        recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> for mobile friendliness and Core Web Vitals.'
      });
    } else if (viewportTags.length > 1) {
      issues.push({
        id: `viewport-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'DUPLICATE_VIEWPORT',
        category: 'SEO',
        message: `Duplicate <meta name="viewport"> tags detected (${viewportTags.length} found).`,
        recommendation: 'Remove duplicate viewport tags and maintain a single standard viewport declaration.'
      });
    }

    const charsetTags = htmlDoc('meta[charset], meta[http-equiv="Content-Type"]');
    if (charsetTags.length === 0) {
      issues.push({
        id: `charset-missing-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'CHARSET_MISSING',
        category: 'SEO',
        message: 'Missing <meta charset="UTF-8"> character encoding tag.',
        recommendation: 'Add <meta charset="UTF-8"> as the first element in <head> to ensure consistent text rendering.'
      });
    } else if (charsetTags.length > 1) {
      issues.push({
        id: `charset-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'DUPLICATE_CHARSET',
        category: 'SEO',
        message: `Multiple character encoding tags found (${charsetTags.length} tags).`,
        recommendation: 'Specify exactly one <meta charset="UTF-8"> tag at the top of <head>.'
      });
    }
  } else {
    if (page.viewport === undefined && page.rawHtml !== undefined) {
      issues.push({
        id: `viewport-missing-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'VIEWPORT_MISSING',
        category: 'SEO',
        message: 'Missing responsive <meta name="viewport"> tag.',
        recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> for mobile rendering.'
      });
    }
  }

  // --- OpenGraph and Social Metadata Checks ---
  const hasOgTitle = htmlDoc ? htmlDoc('meta[property="og:title"]').length > 0 : !!page.ogTitle;
  const hasOgDesc = htmlDoc ? htmlDoc('meta[property="og:description"]').length > 0 : !!page.ogDescription;
  const hasOgImage = htmlDoc ? htmlDoc('meta[property="og:image"]').length > 0 : !!page.ogImage;

  if (!hasOgTitle || !hasOgDesc) {
    issues.push({
      id: `og-tags-missing-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'OG_TAGS_MISSING',
      category: 'SEO',
      message: 'Incomplete Open Graph metadata (missing og:title or og:description).',
      recommendation: 'Add og:title, og:description, and og:image tags for rich preview rendering on social cards.'
    });
  }

  if (htmlDoc) {
    const ogTitleCount = htmlDoc('meta[property="og:title"]').length;
    const ogDescCount = htmlDoc('meta[property="og:description"]').length;
    if (ogTitleCount > 1 || ogDescCount > 1) {
      issues.push({
        id: `og-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'DUPLICATE_OG_TAGS',
        category: 'SEO',
        message: 'Duplicate OpenGraph properties (og:title or og:description) detected in head.',
        recommendation: 'Deduplicate social meta tags to avoid conflicting snippet generation.'
      });
    }

    const twitterCardCount = htmlDoc('meta[name="twitter:card"]').length;
    if (twitterCardCount === 0) {
      issues.push({
        id: `twitter-missing-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'TWITTER_CARD_MISSING',
        category: 'SEO',
        message: 'Missing Twitter card summary meta tags.',
        recommendation: 'Add <meta name="twitter:card" content="summary_large_image"> for Twitter card eligibility.'
      });
    } else if (twitterCardCount > 1) {
      issues.push({
        id: `twitter-duplicate-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'DUPLICATE_TWITTER_TAGS',
        category: 'SEO',
        message: `Duplicate Twitter card meta tags detected (${twitterCardCount} tags).`,
        recommendation: 'Keep only one <meta name="twitter:card"> tag per page.'
      });
    }
  }

  // --- Duplicate Tag Count Check ---
  if (page.duplicateTagsCount && page.duplicateTagsCount > 0) {
    issues.push({
      id: `duplicate-tags-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'DUPLICATE_TAGS',
      category: 'SEO',
      message: `${page.duplicateTagsCount} duplicate HTML tag(s) detected in document.`,
      recommendation: 'Run Fix All to deduplicate title, meta, canonical, and script tags.'
    });
  }

  // --- H1 Tag Checks ---
  if (!page.h1 || page.h1.length === 0) {
    issues.push({
      id: `h1-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'H1_MISSING',
      category: 'SEO',
      message: 'No <h1> heading found on the page.',
      recommendation: 'Ensure exactly one prominent <h1> tag is present summarizing the main subject.'
    });
  } else if (page.h1.length > 1) {
    issues.push({
      id: `h1-multiple-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'H1_MULTIPLE',
      category: 'SEO',
      message: `Multiple <h1> tags detected (${page.h1.length}).`,
      recommendation: 'Consolidate down to a single H1 per URL and use H2/H3 for hierarchical subheadings.'
    });
  }

  // --- Image Alt Attribute Audits (separate content images from repeated header/nav/footer chrome) ---
  if (htmlDoc) {
    const imgAudit = auditImagesSeparatingChrome(htmlDoc, page.url || '');
    if (imgAudit.contentImagesWithoutAlt > 0) {
      issues.push({
        id: `img-alt-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'IMG_ALT_MISSING',
        category: 'Accessibility',
        message: `${imgAudit.contentImagesWithoutAlt} of ${imgAudit.contentTotalImages} content image(s) lack an alt attribute (${imgAudit.templateChromeImagesWithoutAlt} repeated template chrome image(s) excluded).`,
        recommendation: 'Add descriptive alt text to all meaningful content images for accessibility and image search indexing.'
      });
    } else if (imgAudit.templateChromeImagesWithoutAlt > 0) {
      issues.push({
        id: `img-alt-chrome-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'TEMPLATE_IMG_ALT_MISSING',
        category: 'Accessibility',
        message: `${imgAudit.templateChromeImagesWithoutAlt} shared template chrome image(s) (header/nav/footer) lack an alt attribute.`,
        recommendation: 'Update shared layout template images once to add alt text (or mark purely decorative icons with alt="" and aria-hidden="true").'
      });
    }
  } else {
    const contentMissing = page.contentImagesWithoutAlt ?? page.imagesWithoutAlt ?? 0;
    const chromeMissing = page.templateImagesWithoutAlt ?? 0;
    if (contentMissing > 0) {
      issues.push({
        id: `img-alt-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'IMG_ALT_MISSING',
        category: 'Accessibility',
        message: `${contentMissing} content image(s) lack an alt attribute${chromeMissing > 0 ? ` (${chromeMissing} shared template chrome image(s) excluded)` : ''}.`,
        recommendation: 'Add descriptive alt text to all visual content for accessibility and image search indexing.'
      });
    } else if (chromeMissing > 0) {
      issues.push({
        id: `img-alt-chrome-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'TEMPLATE_IMG_ALT_MISSING',
        category: 'Accessibility',
        message: `${chromeMissing} shared template chrome image(s) lack an alt attribute.`,
        recommendation: 'Update shared header/nav/footer template image alt attributes globally.'
      });
    }
  }

  // --- Thin Content Check ---
  if (page.wordCount && page.wordCount < 500) {
    issues.push({
      id: `thin-content-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'THIN_CONTENT',
      category: 'SEO',
      message: `Low body word count (${page.wordCount} words).`,
      recommendation: 'Ensure standard content pages offer comprehensive depth (minimum 600-1000 words).'
    });
  }

  // ==========================================
  // --- Schema.org Structured Data & Graph Optimization Audits ---
  // ==========================================
  const schemaStr = JSON.stringify(page.schemaJson || {}).toLowerCase();
  const rawHtmlLower = (page.rawHtml || '').toLowerCase();
  const hasAnySchemaObj = Boolean(page.schemaJson && Object.keys(page.schemaJson).length > 0);
  const hasSchemaMarkup =
    page.hasExistingSchema !== undefined ? page.hasExistingSchema : hasAnySchemaObj;

  if (!hasSchemaMarkup) {
    issues.push({
      id: `schema-missing-${Math.random().toString(36).substring(7)}`,
      type: 'critical',
      code: 'SCHEMA_MISSING',
      category: 'Schema',
      message: 'No existing Schema.org JSON-LD structured data detected on live page.',
      recommendation: `Inject validated Schema.org @type: ${page.pageType || 'WebPage'} JSON-LD markup to achieve rich snippet eligibility and machine readability.`
    });
  } else {
    // Check @context
    if (!schemaStr.includes('"@context"') || !schemaStr.includes('schema.org')) {
      issues.push({
        id: `schema-context-invalid-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'SCHEMA_CONTEXT_INVALID',
        category: 'Schema',
        message: 'Schema markup lacks standard "@context": "https://schema.org".',
        recommendation: 'Ensure standard "@context": "https://schema.org" root attribute is present on all JSON-LD scripts.'
      });
    }

    // Check @id Entity Graph Node Linking
    if (!schemaStr.includes('"@id"')) {
      issues.push({
        id: `schema-id-missing-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'SCHEMA_MISSING_ID_GRAPH',
        category: 'Schema',
        message: 'Schema lacks URI "@id" entity node identifier for knowledge graph cross-referencing.',
        recommendation: 'Add canonical URI "@id": "https://.../#entity" anchors so search engines link disparate schemas into a connected entity knowledge graph.'
      });
    }

    // Check mainEntityOfPage on Article/TechArticle
    const pageUrlStr = page.url || '';
    if ((page.pageType === 'TechArticle' || pageUrlStr.includes('/blog')) && !schemaStr.includes('mainentityofpage')) {
      issues.push({
        id: `schema-main-entity-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'SCHEMA_MISSING_MAIN_ENTITY',
        category: 'Schema',
        message: 'Editorial schema lacks "mainEntityOfPage" cross-referencing the canonical document.',
        recommendation: 'Declare "mainEntityOfPage": { "@type": "WebPage", "@id": canonicalUrl } to resolve entity ownership.'
      });
    }

    // Check required properties per type
    if (page.pageType === 'TechArticle' && (!schemaStr.includes('"headline"') || !schemaStr.includes('"author"'))) {
      issues.push({
        id: `schema-article-props-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'SCHEMA_ARTICLE_PROPERTIES_INCOMPLETE',
        category: 'Schema',
        message: 'TechArticle schema is missing recommended "headline" or "author" fields.',
        recommendation: 'Include headline, author, datePublished, and publisher to qualify for Google News & Top Stories carousels.'
      });
    }

    if (page.pageType === 'Service' && !schemaStr.includes('"provider"')) {
      issues.push({
        id: `schema-service-provider-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'SCHEMA_SERVICE_PROVIDER_MISSING',
        category: 'Schema',
        message: 'Service schema lacks explicit "provider" Organization entity linking.',
        recommendation: 'Declare "provider": { "@type": "Organization", "name": "...", "@id": "..." } in Service schema.'
      });
    }
  }

  // ==========================================
  // --- AEO / GEO (Answer Engine Optimization) Audits ---
  // ==========================================

  // 1. Entity Disambiguation / sameAs Knowledge Graph triples
  const hasSameAs = schemaStr.includes('"sameas"') || 
    (Array.isArray(page.schemaJson?.sameAs) && page.schemaJson.sameAs.length > 0) ||
    (Array.isArray(page.schemaJson?.publisher?.sameAs) && page.schemaJson.publisher.sameAs.length > 0);

  if (!hasSameAs) {
    issues.push({
      id: `geo-sameas-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'GEO_ENTITY_SAMEAS_MISSING',
      category: 'AEO/GEO',
      message: 'Schema lacks authoritative "sameAs" entity graph triples.',
      recommendation: 'Add sameAs links to Wikipedia, Wikidata, LinkedIn, or official social entities to anchor entity disambiguation in ChatGPT, Perplexity, and Gemini.'
    });
  }

  // 2. Direct Answer & FAQ Q&A Structure for AI Overviews
  const hasFaqInSchema = schemaStr.includes('faqpage') || schemaStr.includes('question') || schemaStr.includes('acceptedanswer');
  const hasFaqInDom = htmlDoc ? (htmlDoc('dl').length > 0 || htmlDoc('.faq, [id*="faq"], [class*="faq"]').length > 0) : rawHtmlLower.includes('faq');

  if (!hasFaqInSchema && !hasFaqInDom && page.wordCount && page.wordCount > 600) {
    issues.push({
      id: `aeo-faq-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'AEO_FAQ_SCHEMA_MISSING',
      category: 'AEO/GEO',
      message: 'No FAQPage schema or structured Q&A definition format detected.',
      recommendation: 'Incorporate Schema.org FAQPage or Q&A triples with concise answers (<150 words) to enable direct citation in Google AI Overviews and answer engines.'
    });
  }

  // 3. E-E-A-T Author & Publisher Credentials
  const currentUrl = page.url || '';
  const isEditorial = page.pageType === 'TechArticle' || currentUrl.includes('/blog') || currentUrl.includes('/guide');
  const hasAuthorInSchema = schemaStr.includes('"author"') || schemaStr.includes('"creator"');
  if (isEditorial && !hasAuthorInSchema) {
    issues.push({
      id: `aeo-eeat-author-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'AEO_EEAT_AUTHOR_MISSING',
      category: 'AEO/GEO',
      message: 'Editorial content is missing explicit Schema.org Person author credentials.',
      recommendation: 'Declare an author entity with name, jobTitle, knowsAbout, and author profile URL to strengthen E-E-A-T citation trust.'
    });
  }

  // 4. AI Search Robots Directives (max-snippet & max-image-preview)
  if (htmlDoc) {
    const robotsMeta = htmlDoc('meta[name="robots"]').attr('content')?.toLowerCase() || '';
    if (robotsMeta.includes('noindex') || robotsMeta.includes('nosnippet')) {
      issues.push({
        id: `geo-robots-block-${Math.random().toString(36).substring(7)}`,
        type: 'critical',
        code: 'GEO_AI_SEARCH_BLOCKED',
        category: 'AEO/GEO',
        message: 'Robots meta tag restricts snippet synthesis or indexing.',
        recommendation: 'Remove restrictive noindex/nosnippet directives to permit AI generative citation.'
      });
    } else if (!robotsMeta.includes('max-snippet') && !robotsMeta.includes('max-image-preview')) {
      issues.push({
        id: `geo-robots-snippet-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'GEO_SNIPPET_DIRECTIVES_MISSING',
        category: 'AEO/GEO',
        message: 'Missing max-snippet and max-image-preview:large directives.',
        recommendation: 'Add <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1"> for full AI answer engine preview eligibility.'
      });
    }

    // 5. Structured Data Density (Lists & Comparison Tables for Generative Retrieval)
    const listCount = htmlDoc('ul, ol').length;
    const tableCount = htmlDoc('table').length;
    if (page.wordCount && page.wordCount > 800 && listCount === 0 && tableCount === 0) {
      issues.push({
        id: `aeo-table-list-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'AEO_STRUCTURED_LIST_DENSITY',
        category: 'AEO/GEO',
        message: 'Long-form content lacks structured bullet lists or comparison tables.',
        recommendation: 'Break key takeaways into ordered/unordered lists or summary tables to boost entity extraction rates by Perplexity and Google SGE.'
      });
    }
  }

  // ==========================================
  // --- Local Map Pack & Local SEO Audits (scoped strictly to location/contact pages) ---
  // ==========================================
  const localTargetUrl = page.url || '';
  const isLocalTarget = isLocalSeoTarget(localTargetUrl, page.pageType || 'WebPage', page.title || '');

  const hasLocalBusinessSchema = schemaStr.includes('localbusiness') || schemaStr.includes('store') || schemaStr.includes('restaurant') || schemaStr.includes('professionalservice');

  // 1. LocalBusiness / Organization Schema with Address
  if (isLocalTarget && !hasLocalBusinessSchema) {
    issues.push({
      id: `local-schema-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'LOCAL_MAP_PACK_SCHEMA_MISSING',
      category: 'Local SEO',
      message: 'Local or service page is missing Schema.org LocalBusiness structured data.',
      recommendation: 'Add Schema.org LocalBusiness markup with name, telephone, PostalAddress, and priceRange to qualify for Google Local Map Pack (3-pack) positioning.'
    });
  }

  // 2. GeoCoordinates (Latitude / Longitude Proximity)
  const hasGeoCoords = schemaStr.includes('"geo"') && (schemaStr.includes('latitude') || schemaStr.includes('"lat"'));
  if (isLocalTarget && hasLocalBusinessSchema && !hasGeoCoords) {
    issues.push({
      id: `local-geo-coords-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'LOCAL_GEO_COORDINATES_MISSING',
      category: 'Local SEO',
      message: 'LocalBusiness schema markup lacks precise GeoCoordinates (lat/long).',
      recommendation: 'Add "geo": { "@type": "GeoCoordinates", "latitude": 34.0..., "longitude": -118.4... } to anchor exact Google Maps geolocation radius.'
    });
  }

  // 3. Clickable Phone & NAP Consistency
  const hasTelLink = htmlDoc ? htmlDoc('a[href^="tel:"]').length > 0 : rawHtmlLower.includes('href="tel:');
  const phoneRegex = /(?:\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
  const hasPhoneText = phoneRegex.test(page.rawHtml || '');

  if (isLocalTarget && !hasTelLink && !hasPhoneText) {
    issues.push({
      id: `local-nap-phone-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'LOCAL_NAP_PHONE_MISSING',
      category: 'Local SEO',
      message: 'No phone number or clickable tel: link found on local target page.',
      recommendation: 'Include a prominent <a href="tel:+13239021031"> clickable phone link matching your Google Business Profile for NAP consistency and mobile click-to-call.'
    });
  }

  // 4. Google Maps Embed / Business Profile CID Link
  const hasMapsEmbed = htmlDoc ? (
    htmlDoc('iframe[src*="google.com/maps"], a[href*="google.com/maps"], a[href*="maps.google.com"], a[href*="goo.gl/maps"]').length > 0
  ) : (rawHtmlLower.includes('google.com/maps') || rawHtmlLower.includes('maps.google.com'));

  const hasMapsInSchema = schemaStr.includes('hasmap') || schemaStr.includes('maps.google.com');

  if (isLocalTarget && !hasMapsEmbed && !hasMapsInSchema) {
    issues.push({
      id: `local-maps-embed-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'LOCAL_GOOGLE_MAPS_EMBED_MISSING',
      category: 'Local SEO',
      message: 'No Google Maps embed, GBP CID link, or schema "hasMap" reference detected.',
      recommendation: 'Embed your verified Google Business Profile map or link your Google Place CID to maximize local proximity verification.'
    });
  }

  // 5. Opening Hours Specification
  const hasOpeningHours = schemaStr.includes('openinghours') || rawHtmlLower.includes('openinghours');
  if (isLocalTarget && hasLocalBusinessSchema && !hasOpeningHours) {
    issues.push({
      id: `local-hours-${Math.random().toString(36).substring(7)}`,
      type: 'notice',
      code: 'LOCAL_OPENING_HOURS_MISSING',
      category: 'Local SEO',
      message: 'Missing openingHoursSpecification in local schema markup.',
      recommendation: 'Define openingHoursSpecification so Google Search and Google Maps display accurate open/closed status directly in the Local Pack.'
    });
  }

  // ==========================================
  // --- Core Web Vitals & Technical DOM Audits ---
  // ==========================================
  if (htmlDoc) {
    // 1. Image Layout Shifts (Missing width/height causing CLS)
    let imagesWithoutDimensions = 0;
    htmlDoc('img').each((_, el) => {
      const width = htmlDoc(el).attr('width');
      const height = htmlDoc(el).attr('height');
      if (!width || !height) {
        imagesWithoutDimensions++;
      }
    });

    if (imagesWithoutDimensions > 0) {
      issues.push({
        id: `cwv-img-dims-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'CWV_IMAGES_MISSING_DIMENSIONS',
        category: 'Core Web Vitals',
        message: `${imagesWithoutDimensions} image(s) lack explicit width and height attributes (CLS risk).`,
        recommendation: 'Specify exact width and height on all <img> elements or apply aspect-ratio CSS to prevent Cumulative Layout Shifts during render.'
      });
    }

    // 2. DOM Node Bloat (High memory and INP degradation)
    const totalDomNodes = htmlDoc('*').length;
    if (totalDomNodes > 1400) {
      issues.push({
        id: `cwv-dom-bloat-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'CWV_DOM_NODE_BLOAT',
        category: 'Core Web Vitals',
        message: `High DOM node count (${totalDomNodes} elements, recommended < 1,400).`,
        recommendation: 'Flatten deeply nested wrappers and virtualize large repetitive lists to improve Interaction to Next Paint (INP) latency.'
      });
    }

    // 3. Render-Blocking External Scripts in <head>
    let renderBlockingScripts = 0;
    htmlDoc('head script[src]').each((_, el) => {
      const hasDefer = htmlDoc(el).attr('defer') !== undefined;
      const hasAsync = htmlDoc(el).attr('async') !== undefined;
      const isModule = htmlDoc(el).attr('type') === 'module';
      if (!hasDefer && !hasAsync && !isModule) {
        renderBlockingScripts++;
      }
    });

    if (renderBlockingScripts > 0) {
      issues.push({
        id: `cwv-render-blocking-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'CWV_RENDER_BLOCKING_SCRIPT',
        category: 'Core Web Vitals',
        message: `${renderBlockingScripts} synchronous render-blocking script(s) found in <head>.`,
        recommendation: 'Add defer or async attributes to non-critical external JavaScript, or move tags to the end of the <body>.'
      });
    }

    // 4. HTML Payload Size
    const rawByteSize = page.htmlSizeBytes || (page.rawHtml ? Buffer.byteLength(page.rawHtml, 'utf8') : 0);
    if (rawByteSize > 160000) {
      const sizeKb = Math.round(rawByteSize / 1024);
      issues.push({
        id: `cwv-payload-size-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'CWV_PAYLOAD_SIZE_HIGH',
        category: 'Core Web Vitals',
        message: `Heavy uncompressed HTML document size (${sizeKb} KB, threshold 160 KB).`,
        recommendation: 'Minify inline scripts, prune unused SVG symbols, and implement gzip/Brotli edge compression to accelerate Time to First Byte (TTFB).'
      });
    }

    // ==========================================
    // --- Information Gain & Helpful Content Systems ---
    // ==========================================
    const hasQuotes = htmlDoc('blockquote, q').length > 0;
    const hasCode = htmlDoc('pre, code').length > 0;
    const bodyText = htmlDoc('body').text();
    const hasStatsNumbers = /(?:\d+(?:\.\d+)?%|\$\d+(?:\.\d+)?|\b\d{2,}\s+(?:percent|users|companies|increase|decrease)\b)/i.test(bodyText);

    if (page.wordCount && page.wordCount > 600 && !hasQuotes && !hasCode && !hasStatsNumbers) {
      issues.push({
        id: `info-gain-originality-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'INFO_GAIN_LOW_ORIGINALITY',
        category: 'Information Gain',
        message: 'Content lacks empirical statistics, original quotes, case study data, or code examples.',
        recommendation: 'Enrich page with first-party benchmarks, statistical findings, or practitioner blockquotes to satisfy Google Information Gain and Helpful Content algorithms.'
      });
    }

    // ==========================================
    // --- Internal Link Equity & Semantic Anchors ---
    // ==========================================
    const GENERIC_ANCHORS = new Set(['click here', 'read more', 'learn more', 'here', 'more', 'link', 'view', 'page', 'check this out']);
    let genericAnchorsFound = 0;
    htmlDoc('a[href]').each((_, el) => {
      const anchorText = htmlDoc(el).text().trim().toLowerCase();
      if (GENERIC_ANCHORS.has(anchorText)) {
        genericAnchorsFound++;
      }
    });

    if (genericAnchorsFound > 0) {
      issues.push({
        id: `link-generic-anchors-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'GENERIC_ANCHOR_TEXT',
        category: 'Links',
        message: `${genericAnchorsFound} internal link(s) use non-descriptive anchor text (e.g. "click here", "read more").`,
        recommendation: 'Replace generic anchor text with descriptive keyword-rich phrases that signal destination topical context to Google and LLM crawlers.'
      });
    }

    // Internal Nofollow Leak
    let internalNofollowCount = 0;
    htmlDoc('a[rel*="nofollow"]').each((_, el) => {
      const href = htmlDoc(el).attr('href') || '';
      if (!href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('//')) {
        internalNofollowCount++;
      } else if (page.url) {
        try {
          const pageHost = new URL(page.url).hostname;
          const targetHost = new URL(href, page.url).hostname;
          if (pageHost === targetHost) internalNofollowCount++;
        } catch {
          // ignore
        }
      }
    });

    if (internalNofollowCount > 0) {
      issues.push({
        id: `link-internal-nofollow-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'INTERNAL_NOFOLLOW_LEAK',
        category: 'Links',
        message: `${internalNofollowCount} internal link(s) use rel="nofollow", leaking PageRank equity.`,
        recommendation: 'Remove rel="nofollow" on internal links so authority flows freely across your topical architecture.'
      });
    }

    // ==========================================
    // --- Canonical & Hierarchy Hygiene ---
    // ==========================================
    if (page.canonicalUrl && page.url) {
      try {
        const pageUrlObj = new URL(page.url);
        const canonUrlObj = new URL(page.canonicalUrl, page.url);
        if (pageUrlObj.hostname !== canonUrlObj.hostname) {
          issues.push({
            id: `canonical-cross-domain-${Math.random().toString(36).substring(7)}`,
            type: 'warning',
            code: 'CANONICAL_CROSS_DOMAIN',
            category: 'SEO',
            message: `Canonical points to an external domain (${canonUrlObj.hostname}).`,
            recommendation: 'Verify whether cross-domain canonicalization is intentional; this tells Google to index the external domain instead.'
          });
        } else if (pageUrlObj.pathname !== canonUrlObj.pathname) {
          issues.push({
            id: `canonical-path-mismatch-${Math.random().toString(36).substring(7)}`,
            type: 'notice',
            code: 'CANONICAL_PATH_MISMATCH',
            category: 'SEO',
            message: `Canonical path (${canonUrlObj.pathname}) differs from URL path (${pageUrlObj.pathname}).`,
            recommendation: 'Ensure canonical link accurately reflects the preferred URL variant (e.g. trailing slash consistency).'
          });
        }
      } catch {
        // invalid URL
      }
    }

    // Heading Jump Detection (e.g. H1 then H3 without H2)
    const headingsOrder: string[] = [];
    htmlDoc('h1, h2, h3, h4, h5, h6').each((_, el) => {
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (tag) headingsOrder.push(tag);
    });

    let hasHeadingJump = false;
    for (let i = 0; i < headingsOrder.length - 1; i++) {
      const currentLevel = parseInt(headingsOrder[i].replace('h', ''), 10);
      const nextLevel = parseInt(headingsOrder[i + 1].replace('h', ''), 10);
      if (nextLevel > currentLevel + 1) {
        hasHeadingJump = true;
        break;
      }
    }

    if (hasHeadingJump) {
      issues.push({
        id: `heading-hierarchy-jump-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'HEADING_HIERARCHY_JUMP',
        category: 'SEO',
        message: 'Headings hierarchy skips levels (e.g. <h1> directly to <h3> without <h2>).',
        recommendation: 'Maintain sequential heading hierarchy (H1 -> H2 -> H3) to support accessible document outline navigation and search clarity.'
      });
    }

    // Breadcrumbs Schema Check on Deep URLs
    if (page.url) {
      try {
        const urlPath = new URL(page.url).pathname;
        const segments = urlPath.split('/').filter(Boolean);
        const hasBreadcrumbInSchema = schemaStr.includes('breadcrumblist') || schemaStr.includes('breadcrumb');
        if (segments.length >= 2 && !hasBreadcrumbInSchema) {
          issues.push({
            id: `schema-breadcrumbs-missing-${Math.random().toString(36).substring(7)}`,
            type: 'notice',
            code: 'SCHEMA_BREADCRUMBS_MISSING',
            category: 'Schema',
            message: 'Nested URL lacks Schema.org BreadcrumbList structured data.',
            recommendation: 'Add BreadcrumbList JSON-LD to display categorical hierarchy rich breadcrumb snippets in Google Search.'
          });
        }
      } catch {
        // ignore
      }
    }

    // --- Search Optimization: HTML Lang Attribute ---
    const htmlLang = htmlDoc('html').attr('lang');
    if (!htmlLang || htmlLang.trim() === '') {
      issues.push({
        id: `html-lang-missing-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'HTML_LANG_MISSING',
        category: 'SEO',
        message: 'Missing lang attribute on <html> element (e.g. <html lang="en">).',
        recommendation: 'Specify the primary document language to prevent Google from misclassifying international targeting and improve accessibility.'
      });
    }

    // --- Search Optimization: Empty Headings ---
    let emptyHeadingsCount = 0;
    htmlDoc('h1, h2, h3, h4, h5, h6').each((_, el) => {
      const txt = htmlDoc(el).text().trim();
      if (!txt) emptyHeadingsCount++;
    });
    if (emptyHeadingsCount > 0) {
      issues.push({
        id: `empty-heading-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'EMPTY_HEADING_TAG',
        category: 'SEO',
        message: `${emptyHeadingsCount} heading tag(s) contain empty or whitespace-only content.`,
        recommendation: 'Populate or remove empty heading tags to avoid degrading semantic document outline and screen reader navigation.'
      });
    }

    // --- Search Optimization: Empty Anchor Text ---
    let emptyAnchorsCount = 0;
    htmlDoc('a[href]').each((_, el) => {
      const anchor = htmlDoc(el);
      const txt = anchor.text().trim();
      const ariaLabel = anchor.attr('aria-label')?.trim();
      const hasImgWithAlt = anchor.find('img[alt]').length > 0;
      if (!txt && !ariaLabel && !hasImgWithAlt) {
        emptyAnchorsCount++;
      }
    });
    if (emptyAnchorsCount > 0) {
      issues.push({
        id: `empty-anchor-text-${Math.random().toString(36).substring(7)}`,
        type: 'warning',
        code: 'EMPTY_ANCHOR_TEXT',
        category: 'Links',
        message: `${emptyAnchorsCount} hyperlink(s) contain no anchor text, aria-label, or image alt description.`,
        recommendation: 'Provide descriptive anchor text or an aria-label so search crawlers can evaluate the topical relevance of the target URL.'
      });
    }

    // --- Search Optimization: AI Direct Answer Hook (AEO / GEO) ---
    if (page.wordCount && page.wordCount > 400) {
      const bodyCleanText = htmlDoc('body').text().slice(0, 800).toLowerCase();
      const hasDirectAnswerDef = /\b(?:is an?|refers to|defined as|is the process of|consists of|stands for|provides|means)\b/i.test(bodyCleanText);
      if (!hasDirectAnswerDef && (page.pageType === 'TechArticle' || (page.url && page.url.includes('/blog')))) {
        issues.push({
          id: `aeo-direct-answer-${Math.random().toString(36).substring(7)}`,
          type: 'notice',
          code: 'AEO_DIRECT_DEFINITION_MISSING',
          category: 'AEO/GEO',
          message: 'Opening paragraphs lack a concise entity definition statement.',
          recommendation: 'Place a clear 1-2 sentence definition or summary in the opening 150 words ("X is a...") to optimize for Google AI Overview extraction and SearchGPT citations.'
        });
      }
    }
  }

  // --- Search Optimization: URL Structure Audits ---
  if (page.url) {
    try {
      const parsedUrl = new URL(page.url);
      const pathPart = parsedUrl.pathname;

      // 1. Underscores in URL Slug
      if (pathPart.includes('_')) {
        issues.push({
          id: `url-underscores-${Math.random().toString(36).substring(7)}`,
          type: 'notice',
          code: 'URL_SLUG_UNDERSCORES',
          category: 'SEO',
          message: 'URL slug contains underscores (_) instead of hyphens (-).',
          recommendation: 'Google explicitly recommends hyphens over underscores to delineate word boundaries in URL structures.'
        });
      }

      // 2. Uppercase Characters in URL
      if (/[A-Z]/.test(pathPart)) {
        issues.push({
          id: `url-uppercase-${Math.random().toString(36).substring(7)}`,
          type: 'warning',
          code: 'URL_UPPERCASE_CHARACTERS',
          category: 'SEO',
          message: 'URL path contains uppercase characters, risking duplicate indexation or server routing anomalies.',
          recommendation: 'Enforce all-lowercase URL rewriting and 301-redirect uppercase variants to their lowercase canonical counterparts.'
        });
      }
    } catch {
      // ignore
    }
  }

  // --- Search Optimization: Actionable Meta Description Hook for CTR ---
  if (page.metaDescription && page.metaDescription.length >= 60) {
    const hasActionVerb = /\b(?:discover|explore|learn|find|compare|get|read|build|view|schedule|start|boost|scale|uncover|master|calculate)\b/i.test(page.metaDescription);
    if (!hasActionVerb) {
      issues.push({
        id: `meta-desc-hook-${Math.random().toString(36).substring(7)}`,
        type: 'notice',
        code: 'META_DESC_NO_ACTION_HOOK',
        category: 'SEO',
        message: 'Meta description lacks an active Call to Action verb to incentivize user clicks.',
        recommendation: 'Incorporate actionable trigger verbs (e.g. "Discover how...", "Explore our guide...", "Learn the...") to increase Organic Click-Through Rate (CTR).'
      });
    }
  }

  // --- Search Optimization: Orphan Page Detection ---
  if (page.inlinksCount === 0 && page.url && !isLanguageOrRootHomeUrl(page.url)) {
    issues.push({
      id: `orphan-page-${Math.random().toString(36).substring(7)}`,
      type: 'warning',
      code: 'ORPHAN_PAGE_DETECTED',
      category: 'Links',
      message: 'Orphan page detected: 0 incoming internal links found across the crawled site.',
      recommendation: 'Link to this page from relevant contextual pillar articles or navigation menus to distribute internal PageRank equity.'
    });
  }

  return issues;
}

// Generate real internal link suggestions using Unicode/Arabic tokenization, language matching, utility exclusions, and source diversity
const STOP_WORDS = new Set([
  // English stop words
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'from',
  'by', 'for', 'with', 'about', 'against', 'between', 'into', 'through', 'during',
  'before', 'after', 'above', 'below', 'to', 'of', 'in', 'on', 'is', 'are', 'was',
  'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'can',
  'could', 'should', 'would', 'will', 'this', 'that', 'these', 'those', 'it', 'its',
  'our', 'your', 'more', 'page', 'home', 'html', 'https', 'http',
  // Arabic stop words
  'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'هؤلاء', 'ذلك', 'تلك',
  'التي', 'الذي', 'الذين', 'اللذين', 'اللتين', 'اللواتي', 'أن', 'ان', 'إن', 'كان', 'كانت',
  'يكون', 'تكون', 'ليس', 'ليست', 'لا', 'ما', 'ماذا', 'متى', 'أين', 'كيف', 'هل', 'هو',
  'هي', 'هم', 'هن', 'نحن', 'أنت', 'انتم', 'أو', 'او', 'ثم', 'بل', 'لكن', 'حتى', 'منذ',
  'عند', 'قد', 'لقد', 'كما', 'بين', 'بعد', 'قبل', 'كل', 'بعض', 'غير', 'سوى', 'أي', 'اي',
  'تم', 'يتم', 'حول', 'ضد', 'خلال', 'عبر', 'ضمن', 'نحو', 'فوق', 'تحت', 'أمام', 'وراء',
  'صفحة', 'الموقع', 'الرئيسية'
]);

function extractPageTokens(page: PageMetadata): Set<string> {
  let slugText = '';
  try {
    slugText = decodeURIComponent(new URL(page.url).pathname)
      .replace(/\.html?$/i, '')
      .replace(/[\/_-]+/g, ' ');
  } catch {
    // ignore
  }

  const textCorpus = [
    page.title || '',
    page.metaDescription || '',
    ...(page.h1 || []),
    ...(page.h2 || []),
    slugText
  ]
    .join(' ')
    .toLowerCase();

  const words = textCorpus.replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/);
  const filtered = new Set<string>();
  for (const w of words) {
    const clean = w.replace(/^-+|-+$/g, '');
    if (clean.length >= 3 && !STOP_WORDS.has(clean) && !/^\d+$/.test(clean)) {
      filtered.add(clean);
    }
  }
  return filtered;
}

export function generateLinkSuggestions(pages: PageMetadata[]): AISuggestion[] {
  const suggestions: AISuggestion[] = [];
  if (!pages || pages.length < 2) return suggestions;

  // Exclude legal, privacy, terms, cookie, accessibility, and cancel/checkout pages from link recommendations
  const eligible = pages.filter((p) => !isUtilityOrLegalPage(p.url, p.title));
  if (eligible.length < 2) return suggestions;

  const pageEntries = eligible.map((p) => {
    const normUrl = normalizeCrawlUrl(p.url) || p.url;
    const outboundSet = new Set(
      (p.extractedLinks || []).map((l) => normalizeCrawlUrl(l, normUrl) || l)
    );
    return {
      page: p,
      normUrl,
      lang: p.language || detectPageLanguage(normUrl, null, p.title),
      tokens: extractPageTokens(p),
      outboundSet
    };
  });

  const scoredPairs: {
    source: PageMetadata;
    target: PageMetadata;
    score: number;
    anchor: string;
    reasoning: string;
    cluster: string;
  }[] = [];

  for (let i = 0; i < pageEntries.length; i++) {
    const src = pageEntries[i];
    if (src.tokens.size === 0) continue;

    for (let j = 0; j < pageEntries.length; j++) {
      if (i === j) continue;
      const tgt = pageEntries[j];
      if (tgt.tokens.size === 0) continue;

      // Enforce same-language pairing
      if (src.lang && tgt.lang && src.lang !== tgt.lang) continue;

      // Skip if source already links to target (canonicalized)
      if (src.outboundSet.has(tgt.normUrl)) continue;

      // Never suggest linking back to a utility/root page just for volume
      if (isLanguageOrRootHomeUrl(tgt.normUrl)) continue;

      // 1. Unicode Jaccard similarity + shared keyword count
      let intersectionCount = 0;
      const sharedKeywords: string[] = [];
      src.tokens.forEach((token) => {
        if (tgt.tokens.has(token)) {
          intersectionCount++;
          if (sharedKeywords.length < 4) sharedKeywords.push(token);
        }
      });

      const unionSize = new Set([...src.tokens, ...tgt.tokens]).size;
      const jaccardSim = unionSize > 0 ? intersectionCount / unionSize : 0;

      // Require real topical overlap so unrelated pages aren't forced together
      if (intersectionCount === 0) continue;

      // 2. Link Equity & Orphan Deficit based on post-normalization inlinksCount
      const inlinkCount = tgt.page.inlinksCount ?? 0;
      const inlinkDeficitBoost =
        inlinkCount === 0 ? 0.18 : inlinkCount === 1 ? 0.12 : inlinkCount <= 3 ? 0.06 : 0.0;

      // 3. Structural taxonomy affinity
      let taxonomyBonus = 0.04;
      let cluster = 'Topical Authority';

      if (src.page.pageType === 'TechArticle' && tgt.page.pageType === 'Service') {
        taxonomyBonus = 0.14;
        cluster = 'Conversion Pathways';
      } else if (src.page.pageType === 'Service' && tgt.page.pageType === 'FAQPage') {
        taxonomyBonus = 0.12;
        cluster = 'User Experience & Trust';
      } else if (src.page.pageType === 'TechArticle' && tgt.page.pageType === 'TechArticle') {
        taxonomyBonus = 0.10;
        cluster = 'Topical Authority';
      } else if (src.page.pageType === 'AboutPage' && tgt.page.pageType === 'Service') {
        taxonomyBonus = 0.09;
        cluster = 'Service Discovery';
      } else if (tgt.page.pageType === 'LocalBusiness' || tgt.page.pageType === 'ContactPage') {
        taxonomyBonus = 0.08;
        cluster = 'Local & Contact Conversion';
      }

      // Smooth bounded scoring across [0.45, 0.95] so distinct pairs don't plateau at 0.98
      const overlapSignal = Math.min(0.45, jaccardSim * 1.45) + Math.min(0.18, intersectionCount * 0.035);
      const rawScore = 0.22 + overlapSignal + inlinkDeficitBoost + taxonomyBonus;
      const finalScore = Math.min(0.95, Math.max(0.45, Number(rawScore.toFixed(2))));

      if (finalScore >= 0.52) {
        let anchor =
          tgt.page.h1?.[0] ||
          tgt.page.title?.split('|')[0]?.split('–')[0]?.trim() ||
          tgt.page.pageType;
        if (anchor.length > 52) {
          anchor = anchor.substring(0, 50).trim() + '...';
        }

        const keywordContext = ` (shared concepts: ${sharedKeywords.slice(0, 3).join(', ')})`;
        const reasoning =
          inlinkCount === 0
            ? `Orphan recovery: target has 0 inbound links in graph; link from '${(src.page.title || src.normUrl).substring(0, 32)}'${keywordContext}.`
            : inlinkCount <= 2
            ? `Low-inlink reinforcement: target currently has ${inlinkCount} inbound link${inlinkCount === 1 ? '' : 's'} in the normalized graph${keywordContext}.`
            : `Semantic cluster reinforcement between ${src.page.pageType} and ${tgt.page.pageType} (${inlinkCount} existing inlinks)${keywordContext}.`;

        scoredPairs.push({
          source: src.page,
          target: tgt.page,
          score: finalScore,
          anchor,
          reasoning,
          cluster
        });
      }
    }
  }

  // Sort descending by score, preferring underrepresented targets on ties
  scoredPairs.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.target.inlinksCount ?? 0) - (b.target.inlinksCount ?? 0);
  });

  // Enforce diversity across source and target pages (max 2 suggestions per source, max 2 per target)
  const sourceCounts = new Map<string, number>();
  const targetCounts = new Map<string, number>();

  for (const p of scoredPairs) {
    if (suggestions.length >= 12) break;
    const sKey = normalizeCrawlUrl(p.source.url) || p.source.url;
    const tKey = normalizeCrawlUrl(p.target.url) || p.target.url;
    const sCount = sourceCounts.get(sKey) || 0;
    const tCount = targetCounts.get(tKey) || 0;
    if (sCount >= 2 || tCount >= 2) continue;

    sourceCounts.set(sKey, sCount + 1);
    targetCounts.set(tKey, tCount + 1);

    suggestions.push({
      id: `sug-${suggestions.length}-${sKey.slice(-6)}-${tKey.slice(-6)}`,
      sourceUrl: p.source.url,
      targetUrl: p.target.url,
      suggestedAnchor: p.anchor,
      relevanceScore: p.score,
      reasoning: p.reasoning,
      topicCluster: p.cluster
    });
  }

  return suggestions;
}

/**
 * Computes enterprise-grade diagnostics: Information Gain, Core Web Vitals,
 * Citation Probability, Semantic Entities, and Health Score.
 */
export function computeDeepPageDiagnostics(page: PageMetadata): Partial<PageMetadata> {
  const html = page.rawHtml || '';
  let domNodesCount = page.domNodesCount ?? 0;
  let imagesMissingDimensions = 0;
  let renderBlockingScriptsCount = 0;
  let genericAnchorCount = 0;
  let hasBreadcrumbsSchema = false;
  let hasAggregateRating = false;
  let informationGainScore = 50;
  let citationProbabilityScore = 50;
  let healthScore = 100;
  const topEntities: string[] = [];
  const keyTopics: string[] = [];
  const headingHierarchyValid = true;
  let canonicalStatus: 'MATCH' | 'MISMATCH' | 'CROSS_DOMAIN' | 'MISSING' = 'MATCH';

  const schemaStr = JSON.stringify(page.schemaJson || {}).toLowerCase();
  const rawHtmlLower = html.toLowerCase();

  if (html) {
    try {
      const $ = cheerio.load(html);
      domNodesCount = $('*').length;

      $('img').each((_, el) => {
        const w = $(el).attr('width');
        const h = $(el).attr('height');
        if (!w || !h) imagesMissingDimensions++;
      });

      $('head script[src]').each((_, el) => {
        const hasDefer = $(el).attr('defer') !== undefined;
        const hasAsync = $(el).attr('async') !== undefined;
        const isModule = $(el).attr('type') === 'module';
        if (!hasDefer && !hasAsync && !isModule) renderBlockingScriptsCount++;
      });

      const GENERIC_SET = new Set(['click here', 'read more', 'learn more', 'here', 'more', 'link', 'view', 'page']);
      $('a[href]').each((_, el) => {
        const txt = $(el).text().trim().toLowerCase();
        if (GENERIC_SET.has(txt)) genericAnchorCount++;
      });

      // Extract Unicode entities from H1, H2, and title
      const rawText = [page.title, ...(page.h1 || []), ...(page.h2 || [])].join(' ');
      const words = rawText.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 3);
      const counts: Record<string, number> = {};
      for (const w of words) {
        const low = w.toLowerCase();
        if (!STOP_WORDS.has(low)) counts[low] = (counts[low] || 0) + 1;
      }
      const sortedWords = Object.entries(counts).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
      topEntities.push(...sortedWords.slice(0, 5));

      // Key topics
      if (page.h2 && page.h2.length > 0) {
        keyTopics.push(...page.h2.slice(0, 4));
      } else if (page.h1 && page.h1.length > 0) {
        keyTopics.push(...page.h1);
      }

      // Information Gain scoring
      const hasQuotes = $('blockquote').length > 0;
      const hasCode = $('pre, code').length > 0;
      const hasTables = $('table').length > 0;
      const hasLists = $('ul, ol').length > 0;
      const bodyText = $('body').text();
      const hasStats = /(?:\d+(?:\.\d+)?%|\$\d+)/.test(bodyText);

      informationGainScore = 40;
      if (hasQuotes) informationGainScore += 15;
      if (hasCode) informationGainScore += 15;
      if (hasTables) informationGainScore += 15;
      if (hasLists) informationGainScore += 10;
      if (hasStats) informationGainScore += 15;
      if (page.wordCount > 1000) informationGainScore += 10;
      informationGainScore = Math.min(100, Math.max(20, informationGainScore));

      // Citation probability for LLMs
      citationProbabilityScore = 40;
      if (page.hasEntitySameAs) citationProbabilityScore += 20;
      if (page.hasFaqSchema || $('dl').length > 0) citationProbabilityScore += 20;
      if (page.hasLocalBusinessSchema) citationProbabilityScore += 10;
      if (hasTables || hasLists) citationProbabilityScore += 10;
      citationProbabilityScore = Math.min(100, Math.max(20, citationProbabilityScore));
    } catch {
      // ignore
    }
  }

  hasBreadcrumbsSchema = schemaStr.includes('breadcrumblist') || schemaStr.includes('breadcrumb');
  hasAggregateRating = schemaStr.includes('aggregaterating') || schemaStr.includes('reviewcount');

  if (!page.canonicalUrl || !page.url) {
    canonicalStatus = 'MISSING';
  } else {
    try {
      const pUrl = new URL(normalizeCrawlUrl(page.url) || page.url);
      const cUrl = new URL(normalizeCrawlUrl(page.canonicalUrl, page.url) || page.canonicalUrl, page.url);
      if (pUrl.hostname !== cUrl.hostname) canonicalStatus = 'CROSS_DOMAIN';
      else if (pUrl.pathname !== cUrl.pathname) canonicalStatus = 'MISMATCH';
      else canonicalStatus = 'MATCH';
    } catch {
      canonicalStatus = 'MISMATCH';
    }
  }

  // Calculate Pillar 1: Technical SEO Score (0 - 100)
  let seoScore = 100;
  if (!page.title || page.title.length < 30 || page.title.length > 70) seoScore -= 18;
  if (!page.metaDescription || page.metaDescription.length < 60 || page.metaDescription.length > 170) seoScore -= 18;
  if (!page.h1 || page.h1.length === 0) seoScore -= 22;
  else if (page.h1.length > 1) seoScore -= 10;
  if (!page.canonicalUrl) seoScore -= 15;
  if (page.duplicateTagsCount && page.duplicateTagsCount > 0) seoScore -= 10;
  seoScore = Math.min(100, Math.max(15, seoScore));

  // Calculate Pillar 2: Schema.org Graph Optimization Score (0 - 100)
  let schemaScore = 25;
  const hasRealSchema =
    page.hasExistingSchema !== undefined
      ? page.hasExistingSchema
      : Boolean(page.schemaJson && Object.keys(page.schemaJson).length > 0);
  if (hasRealSchema) {
    schemaScore += 35;
    if (schemaStr.includes('"@id"')) schemaScore += 15;
    if (schemaStr.includes('"sameas"')) schemaScore += 15;
    if (schemaStr.includes('mainentityofpage') || hasBreadcrumbsSchema) schemaScore += 10;
  } else if (page.schemaJson && Object.keys(page.schemaJson).length > 0) {
    // Synthesized schema available in export bundle
    schemaScore = 45;
  }
  schemaScore = Math.min(100, Math.max(10, schemaScore));

  // Calculate Pillar 3: AEO / GEO AI Search Readiness Score (0 - 100)
  let aeoScore = 40;
  if (schemaStr.includes('"sameas"')) aeoScore += 25;
  if (schemaStr.includes('faqpage') || schemaStr.includes('question')) aeoScore += 20;
  if (schemaStr.includes('"author"') || schemaStr.includes('"creator"')) aeoScore += 15;
  if (rawHtmlLower.includes('max-snippet')) aeoScore += 15;
  if (citationProbabilityScore >= 70) aeoScore += 10;
  aeoScore = Math.min(100, Math.max(15, aeoScore));

  // Calculate Pillar 4: Performance & Core Web Vitals Score (0 - 100)
  let cwvScore = 100;
  if (imagesMissingDimensions > 0) cwvScore -= Math.min(25, imagesMissingDimensions * 5);
  if (domNodesCount > 1400) cwvScore -= 20;
  if (renderBlockingScriptsCount > 0) cwvScore -= Math.min(25, renderBlockingScriptsCount * 10);
  if (genericAnchorCount > 0) cwvScore -= 10;
  cwvScore = Math.min(100, Math.max(20, cwvScore));

  // Local Map Pack Score: only scored for genuine local/contact target pages
  const localEligible = isLocalSeoTarget(page.url || '', page.pageType || 'WebPage', page.title || '');
  let localMapPackScore: number | undefined;
  if (localEligible) {
    let score = 40;
    if (page.hasLocalBusinessSchema || schemaStr.includes('localbusiness')) score += 25;
    if (page.hasGeoCoordinates || (schemaStr.includes('"geo"') && schemaStr.includes('latitude'))) score += 20;
    if (page.hasNapPhone || rawHtmlLower.includes('href="tel:')) score += 20;
    if (page.hasGoogleMapsLink || schemaStr.includes('maps.google.com') || rawHtmlLower.includes('maps.google.com')) score += 15;
    localMapPackScore = Math.min(100, Math.max(10, score));
  }

  // Unified Comprehensive Audit Score (Weighted 30% SEO + 25% Schema + 25% AEO/GEO + 20% CWV/InfoGain)
  const comprehensiveScore = Math.min(
    100,
    Math.max(
      10,
      Math.round(
        seoScore * 0.3 +
          schemaScore * 0.25 +
          aeoScore * 0.25 +
          ((cwvScore + informationGainScore) / 2) * 0.2
      )
    )
  );

  let scoreGrade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F' = 'B';
  if (comprehensiveScore >= 95) scoreGrade = 'A+';
  else if (comprehensiveScore >= 90) scoreGrade = 'A';
  else if (comprehensiveScore >= 80) scoreGrade = 'B';
  else if (comprehensiveScore >= 70) scoreGrade = 'C';
  else if (comprehensiveScore >= 60) scoreGrade = 'D';
  else scoreGrade = 'F';

  // Calculate Health Score from issues
  const criticalCount = page.issues.filter((i) => i.type === 'critical').length;
  const warningCount = page.issues.filter((i) => i.type === 'warning').length;
  const noticeCount = page.issues.filter((i) => i.type === 'notice').length;
  healthScore = Math.max(10, 100 - criticalCount * 25 - warningCount * 8 - noticeCount * 2);

  return {
    comprehensiveScore,
    scoreGrade,
    seoScore,
    schemaScore,
    aeoScore,
    localMapPackScore,
    domNodesCount,
    imagesMissingDimensions,
    renderBlockingScriptsCount,
    genericAnchorCount,
    hasBreadcrumbsSchema,
    hasAggregateRating,
    informationGainScore,
    citationProbabilityScore,
    healthScore,
    topEntities,
    keyTopics,
    headingHierarchyValid,
    canonicalStatus
  };
}

/**
 * Returns empty array. All page metadata must be fetched from genuine live sitemaps
 * via /api/crawl/live to guarantee 100% real data integrity.
 */
export function getHolisticGrowthMarketingPages(): PageMetadata[] {
  return [];
}


