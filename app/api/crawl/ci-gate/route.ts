import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { XMLParser } from 'fast-xml-parser';
import { validateExternalUrl } from '@/lib/url-security';

interface CiGateRequest {
  sitemapUrl?: string;
  urls?: string[];
  minHealthScore?: number;
  maxCriticalIssues?: number;
  requireCanonical?: boolean;
  blockNoindex?: boolean;
  maxPages?: number;
}

interface GatePageResult {
  url: string;
  statusCode: number;
  title: string;
  h1Count: number;
  hasCanonical: boolean;
  hasNoindex: boolean;
  hasJsonLd: boolean;
  imagesWithoutAlt: number;
  healthScore: number;
  issues: string[];
}

function checkOptionalCiAuth(req: NextRequest): boolean {
  const configuredSecret = process.env.AUDIT_TRANSFER_SECRET?.trim();
  if (!configuredSecret) return true;
  if (req.headers.get('sec-fetch-site') === 'same-origin') return true;

  const authHeader = req.headers.get('authorization');
  const token = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : req.headers.get('x-audit-secret')?.trim() || '';

  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(configuredSecret, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    if (!checkOptionalCiAuth(req)) {
      return NextResponse.json({ success: false, error: 'Unauthorized CI Gate call.' }, { status: 401 });
    }

    const body = (await req.json()) as CiGateRequest;
    const minHealthScore = typeof body.minHealthScore === 'number' ? body.minHealthScore : 75;
    const maxCriticalIssues = typeof body.maxCriticalIssues === 'number' ? body.maxCriticalIssues : 0;
    const requireCanonical = body.requireCanonical !== false;
    const blockNoindex = body.blockNoindex !== false;
    const maxPages = Math.min(Math.max(body.maxPages || 6, 1), 15);

    const candidateUrls: string[] = [];

    if (Array.isArray(body.urls) && body.urls.length > 0) {
      for (const u of body.urls.slice(0, maxPages)) {
        if (typeof u === 'string') candidateUrls.push(u.trim());
      }
    } else if (body.sitemapUrl) {
      const sitemapCheck = await validateExternalUrl(body.sitemapUrl, { allowHttp: true });
      if (!sitemapCheck.valid || !sitemapCheck.url) {
        return NextResponse.json({ success: false, error: sitemapCheck.error || 'Invalid sitemapUrl' }, { status: 400 });
      }

      const sitemapRes = await fetch(sitemapCheck.url.toString(), {
        headers: { 'User-Agent': 'SiteIntelligence-CIGate/1.0' },
        signal: AbortSignal.timeout(10000)
      });

      if (!sitemapRes.ok) {
        return NextResponse.json(
          { success: false, error: `Failed to fetch sitemap: HTTP ${sitemapRes.status}` },
          { status: 422 }
        );
      }

      const xmlText = await sitemapRes.text();
      const parser = new XMLParser({ ignoreAttributes: false });
      const parsed = parser.parse(xmlText);
      const urlEntries = parsed?.urlset?.url;
      if (Array.isArray(urlEntries)) {
        for (const item of urlEntries.slice(0, maxPages)) {
          if (item?.loc) candidateUrls.push(String(item.loc).trim());
        }
      } else if (urlEntries?.loc) {
        candidateUrls.push(String(urlEntries.loc).trim());
      } else {
        // Fallback: treat sitemapUrl root origin if not a urlset
        candidateUrls.push(sitemapCheck.url.origin);
      }
    } else {
      return NextResponse.json(
        { success: false, error: 'Provide either sitemapUrl or urls[] to execute the CI quality gate.' },
        { status: 400 }
      );
    }

    const results: GatePageResult[] = [];
    const gateFailures: string[] = [];
    let totalCritical = 0;

    for (const rawUrl of candidateUrls) {
      const check = await validateExternalUrl(rawUrl, { allowHttp: true });
      if (!check.valid || !check.url) {
        gateFailures.push(`Blocked/invalid URL: ${rawUrl}`);
        continue;
      }

      try {
        const res = await fetch(check.url.toString(), {
          headers: { 'User-Agent': 'SiteIntelligence-CIGate/1.0' },
          signal: AbortSignal.timeout(10000)
        });
        const html = await res.text();
        const $ = cheerio.load(html);

        const title = $('title').first().text().trim();
        const metaDesc = $('meta[name="description"]').attr('content')?.trim() || '';
        const canonical = $('link[rel="canonical"]').attr('href')?.trim() || '';
        const robotsMeta = ($('meta[name="robots"]').attr('content') || '').toLowerCase();
        const h1Count = $('h1').length;
        const hasJsonLd = $('script[type="application/ld+json"]').length > 0;
        let imagesWithoutAlt = 0;
        $('img').each((_, el) => {
          if (!$(el).attr('alt')?.trim()) imagesWithoutAlt++;
        });

        const issues: string[] = [];
        let score = 100;
        let pageCritical = 0;

        if (res.status >= 400) {
          issues.push(`HTTP ${res.status}`);
          score -= 40;
          pageCritical++;
        }
        if (!title) {
          issues.push('Missing <title>');
          score -= 20;
          pageCritical++;
        }
        if (!metaDesc) {
          issues.push('Missing meta description');
          score -= 10;
        }
        if (h1Count !== 1) {
          issues.push(h1Count === 0 ? 'Missing <h1>' : `Multiple <h1> tags (${h1Count})`);
          score -= 15;
          if (h1Count === 0) pageCritical++;
        }
        if (!canonical) {
          issues.push('Missing canonical tag');
          score -= 12;
          if (requireCanonical) pageCritical++;
        }
        const hasNoindex = robotsMeta.includes('noindex');
        if (hasNoindex) {
          issues.push('Unexpected meta robots noindex');
          score -= 30;
          if (blockNoindex) pageCritical++;
        }
        if (!hasJsonLd) {
          issues.push('Missing JSON-LD Schema');
          score -= 8;
        }
        if (imagesWithoutAlt > 0) {
          issues.push(`${imagesWithoutAlt} image(s) missing alt attribute`);
          score -= Math.min(10, imagesWithoutAlt * 2);
        }

        totalCritical += pageCritical;
        results.push({
          url: check.url.toString(),
          statusCode: res.status,
          title,
          h1Count,
          hasCanonical: Boolean(canonical),
          hasNoindex,
          hasJsonLd,
          imagesWithoutAlt,
          healthScore: Math.max(0, score),
          issues
        });
      } catch (fetchErr: unknown) {
        const msg = fetchErr instanceof Error ? fetchErr.message : 'Fetch error';
        totalCritical++;
        gateFailures.push(`Failed fetching ${check.url.toString()}: ${msg}`);
        results.push({
          url: check.url.toString(),
          statusCode: 0,
          title: '',
          h1Count: 0,
          hasCanonical: false,
          hasNoindex: false,
          hasJsonLd: false,
          imagesWithoutAlt: 0,
          healthScore: 0,
          issues: [msg]
        });
      }
    }

    const avgHealthScore = results.length
      ? Math.round(results.reduce((acc, r) => acc + r.healthScore, 0) / results.length)
      : 0;

    if (avgHealthScore < minHealthScore) {
      gateFailures.push(`Health score ${avgHealthScore}/100 is below threshold (${minHealthScore})`);
    }
    if (totalCritical > maxCriticalIssues) {
      gateFailures.push(`Detected ${totalCritical} critical regression(s), max allowed is ${maxCriticalIssues}`);
    }

    const passed = gateFailures.length === 0 && results.length > 0;

    return NextResponse.json(
      {
        success: true,
        passed,
        verdict: passed ? 'PASS' : 'FAIL',
        checkedAt: new Date().toISOString(),
        thresholds: { minHealthScore, maxCriticalIssues, requireCanonical, blockNoindex },
        metrics: {
          pagesChecked: results.length,
          avgHealthScore,
          criticalIssuesCount: totalCritical
        },
        failures: gateFailures,
        pages: results
      },
      { status: passed ? 200 : 422 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'CI Gate execution error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
