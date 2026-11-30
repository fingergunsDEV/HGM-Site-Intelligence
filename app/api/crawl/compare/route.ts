import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { validateExternalUrl } from '@/lib/url-security';
import { extractAllJsonLd, normalizeCrawlUrl } from '@/lib/site-intel-helpers';

export interface RedirectHop {
  hop: number;
  url: string;
  status: number;
  location?: string;
}

export interface PageBenchmark {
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

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'your', 'are', 'was',
  'have', 'has', 'not', 'but', 'can', 'all', 'our', 'more', 'about', 'into',
  'how', 'what', 'when', 'where', 'which', 'will', 'than', 'then', 'their',
  'they', 'you', 'use', 'using', 'page', 'site', 'home', 'also', 'been'
]);

function extractTopKeywords(text: string): string[] {
  const counts = new Map<string, number>();
  const words = text.toLowerCase().match(/\b[a-z\u0600-\u06FF]{4,24}\b/g) || [];
  for (const w of words) {
    if (STOP_WORDS.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word]) => word);
}

async function analyzeUrlWithRedirects(rawUrl: string, role: 'target' | 'competitor'): Promise<PageBenchmark> {
  const initialCheck = await validateExternalUrl(rawUrl, { allowHttp: true });
  if (!initialCheck.valid || !initialCheck.url) {
    return {
      role,
      url: rawUrl,
      finalUrl: rawUrl,
      statusCode: 400,
      responseTimeMs: 0,
      redirectHops: [],
      title: '',
      titleLength: 0,
      metaDescriptionLength: 0,
      canonicalUrl: '',
      h1Text: '',
      h1Count: 0,
      h2Count: 0,
      h3Count: 0,
      wordCount: 0,
      listAndTableCount: 0,
      hasFaq: false,
      hasOgTags: false,
      schemaTypes: [],
      topKeywords: [],
      headers: {},
      error: initialCheck.error || 'URL rejected by security policy'
    };
  }

  const hops: RedirectHop[] = [];
  let currentUrl = initialCheck.url.toString();
  let finalResponse: Response | null = null;
  const start = Date.now();

  try {
    for (let hop = 1; hop <= 6; hop++) {
      const hopCheck = await validateExternalUrl(currentUrl, { allowHttp: true });
      if (!hopCheck.valid || !hopCheck.url) {
        throw new Error(hopCheck.error || 'Redirect target blocked');
      }

      const res = await fetch(hopCheck.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'SiteIntelligenceCompare/2.0',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8'
        },
        signal: AbortSignal.timeout(12000),
        next: { revalidate: 0 }
      });

      const location = res.headers.get('location') || undefined;
      hops.push({
        hop,
        url: hopCheck.url.toString(),
        status: res.status,
        ...(location ? { location } : {})
      });

      if (res.status >= 300 && res.status < 400 && location) {
        currentUrl = new URL(location, hopCheck.url).toString();
        continue;
      }

      finalResponse = res;
      break;
    }

    const responseTimeMs = Math.max(1, Date.now() - start);
    if (!finalResponse) {
      throw new Error('Exceeded maximum 6 redirect hops');
    }

    const html = await finalResponse.text();
    const $ = cheerio.load(html);
    const title = $('title').first().text().trim();
    const metaDesc = $('meta[name="description"]').attr('content')?.trim() || '';
    const canonRaw = $('link[rel="canonical"]').attr('href')?.trim() || '';
    const canonicalUrl = canonRaw ? normalizeCrawlUrl(canonRaw, currentUrl) || canonRaw : '';
    const h1Text = $('h1').first().text().trim();
    const h1Count = $('h1').length;
    const h2Count = $('h2').length;
    const h3Count = $('h3').length;
    const listAndTableCount = $('ul, ol, table').length;
    const hasOgTags = Boolean($('meta[property="og:title"]').length && $('meta[property="og:description"]').length);

    const extracted = extractAllJsonLd($);
    const schemaStr = JSON.stringify(extracted.schemaJson || {}).toLowerCase();
    const hasFaq =
      schemaStr.includes('faqpage') ||
      $('details, [itemtype*="FAQPage"]').length > 0 ||
      $('h2, h3').filter((_, el) => $(el).text().includes('?')).length >= 2;

    $('script, style, noscript, svg').remove();
    const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
    const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

    return {
      role,
      url: rawUrl,
      finalUrl: currentUrl,
      statusCode: finalResponse.status,
      responseTimeMs,
      redirectHops: hops,
      title,
      titleLength: title.length,
      metaDescriptionLength: metaDesc.length,
      canonicalUrl,
      h1Text,
      h1Count,
      h2Count,
      h3Count,
      wordCount,
      listAndTableCount,
      hasFaq,
      hasOgTags,
      schemaTypes: extracted.schemaTypes,
      topKeywords: extractTopKeywords(`${title} ${h1Text} ${bodyText}`),
      headers: {
        cacheControl: finalResponse.headers.get('cache-control') || undefined,
        xRobotsTag: finalResponse.headers.get('x-robots-tag') || undefined,
        hsts: Boolean(finalResponse.headers.get('strict-transport-security')),
        contentEncoding: finalResponse.headers.get('content-encoding') || undefined
      }
    };
  } catch (err: unknown) {
    return {
      role,
      url: rawUrl,
      finalUrl: currentUrl,
      statusCode: 500,
      responseTimeMs: Math.max(1, Date.now() - start),
      redirectHops: hops,
      title: '',
      titleLength: 0,
      metaDescriptionLength: 0,
      canonicalUrl: '',
      h1Text: '',
      h1Count: 0,
      h2Count: 0,
      h3Count: 0,
      wordCount: 0,
      listAndTableCount: 0,
      hasFaq: false,
      hasOgTags: false,
      schemaTypes: [],
      topKeywords: [],
      headers: {},
      error: err instanceof Error ? err.message : 'Comparison fetch failed'
    };
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const targetUrl = String(body.targetUrl || '').trim();
    const competitorUrls: string[] = Array.isArray(body.competitorUrls)
      ? body.competitorUrls.map((u: unknown) => String(u || '').trim()).filter(Boolean).slice(0, 2)
      : [];

    if (!targetUrl) {
      return NextResponse.json(
        { success: false, error: 'A primary target URL is required.' },
        { status: 400 }
      );
    }

    const [target, ...competitors] = await Promise.all([
      analyzeUrlWithRedirects(targetUrl, 'target'),
      ...competitorUrls.map((u) => analyzeUrlWithRedirects(u, 'competitor'))
    ]);

    const targetSchemas = new Set(target.schemaTypes.map((s) => s.toLowerCase()));
    const competitorSchemas = new Set<string>();
    const targetKeywords = new Set(target.topKeywords);
    const missingKeywords = new Set<string>();

    for (const comp of competitors) {
      for (const s of comp.schemaTypes) {
        if (!targetSchemas.has(s.toLowerCase())) competitorSchemas.add(s);
      }
      for (const kw of comp.topKeywords) {
        if (!targetKeywords.has(kw)) missingKeywords.add(kw);
      }
    }

    const avgCompetitorWords = competitors.length
      ? Math.round(competitors.reduce((acc, c) => acc + c.wordCount, 0) / competitors.length)
      : target.wordCount;

    return NextResponse.json({
      success: true,
      target,
      competitors,
      gaps: {
        missingSchemaTypes: Array.from(competitorSchemas),
        missingTopicKeywords: Array.from(missingKeywords).slice(0, 14),
        wordCountDelta: target.wordCount - avgCompetitorWords,
        avgCompetitorWords
      }
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Failed to compare URLs' },
      { status: 500 }
    );
  }
}
