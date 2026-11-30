import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { validateExternalUrl } from '@/lib/url-security';
import { extractAllJsonLd, normalizeCrawlUrl } from '@/lib/site-intel-helpers';

export interface WatchCheckResult {
  url: string;
  reachable: boolean;
  statusCode: number;
  responseTimeMs: number;
  title: string;
  canonicalUrl: string;
  canonicalMatches: boolean;
  noindexDetected: boolean;
  schemaCount: number;
  schemaTypes: string[];
  h1Count: number;
  wordCount: number;
  checkedAt: string;
  alerts: string[];
  error?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawUrls: string[] = Array.isArray(body.urls) ? body.urls : [];
    const baselineMap: Record<string, { title?: string; schemaCount?: number; statusCode?: number }> =
      body.baselines && typeof body.baselines === 'object' ? body.baselines : {};

    const cleanUrls = rawUrls
      .map((u) => String(u || '').trim())
      .filter(Boolean)
      .slice(0, 10);

    if (cleanUrls.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Provide between 1 and 10 HTTP/HTTPS URLs to monitor.' },
        { status: 400 }
      );
    }

    const results: WatchCheckResult[] = [];

    for (const targetUrl of cleanUrls) {
      const check = await validateExternalUrl(targetUrl, { allowHttp: true });
      if (!check.valid || !check.url) {
        results.push({
          url: targetUrl,
          reachable: false,
          statusCode: 400,
          responseTimeMs: 0,
          title: '',
          canonicalUrl: '',
          canonicalMatches: false,
          noindexDetected: false,
          schemaCount: 0,
          schemaTypes: [],
          h1Count: 0,
          wordCount: 0,
          checkedAt: new Date().toISOString(),
          alerts: [check.error || 'Blocked URL'],
          error: check.error || 'Blocked URL'
        });
        continue;
      }

      const start = Date.now();
      try {
        const res = await fetch(check.url.toString(), {
          headers: {
            'User-Agent': 'SiteIntelligenceMonitor/2.0 (+https://holisticgrowthmarketing.com)',
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8'
          },
          signal: AbortSignal.timeout(12000),
          next: { revalidate: 0 }
        });
        const responseTimeMs = Math.max(1, Date.now() - start);
        const html = await res.text();
        const $ = cheerio.load(html);

        const title = $('title').first().text().trim();
        const rawCanon = $('link[rel="canonical"]').attr('href')?.trim() || '';
        const canonicalUrl = rawCanon ? normalizeCrawlUrl(rawCanon, check.url.toString()) || rawCanon : '';
        const normUrl = normalizeCrawlUrl(check.url.toString()) || check.url.toString();
        const canonicalMatches = Boolean(canonicalUrl && canonicalUrl === normUrl);

        const robotsMeta = ($('meta[name="robots"]').attr('content') || '').toLowerCase();
        const xRobots = (res.headers.get('x-robots-tag') || '').toLowerCase();
        const noindexDetected = robotsMeta.includes('noindex') || xRobots.includes('noindex');

        const extracted = extractAllJsonLd($);
        const h1Count = $('h1').length;

        $('script, style, noscript, svg').remove();
        const text = $('body').text().replace(/\s+/g, ' ').trim();
        const wordCount = text ? text.split(/\s+/).length : 0;

        const alerts: string[] = [];
        if (res.status >= 400) {
          alerts.push(`HTTP ${res.status} status error`);
        }
        if (noindexDetected) {
          alerts.push('Critical: noindex directive detected');
        }
        if (!title) {
          alerts.push('Missing <title> tag');
        }
        if (!canonicalUrl) {
          alerts.push('Missing canonical link tag');
        } else if (!canonicalMatches) {
          alerts.push(`Canonical points to ${canonicalUrl}`);
        }
        if (!extracted.hasExistingSchema) {
          alerts.push('No JSON-LD structured data detected');
        }
        if (h1Count === 0) {
          alerts.push('Missing primary H1 heading');
        }

        const base = baselineMap[targetUrl] || baselineMap[normUrl];
        if (base) {
          if (typeof base.schemaCount === 'number' && base.schemaCount > 0 && extracted.parsedScripts.length === 0) {
            alerts.push('Regression: pre-existing JSON-LD schema disappeared');
          }
          if (base.title && title && base.title !== title) {
            alerts.push(`Title changed from "${base.title.slice(0, 40)}"`);
          }
        }

        results.push({
          url: check.url.toString(),
          reachable: res.status < 400,
          statusCode: res.status,
          responseTimeMs,
          title,
          canonicalUrl,
          canonicalMatches,
          noindexDetected,
          schemaCount: extracted.parsedScripts.length,
          schemaTypes: extracted.schemaTypes,
          h1Count,
          wordCount,
          checkedAt: new Date().toISOString(),
          alerts
        });
      } catch (err: unknown) {
        results.push({
          url: check.url.toString(),
          reachable: false,
          statusCode: 500,
          responseTimeMs: Math.max(1, Date.now() - start),
          title: '',
          canonicalUrl: '',
          canonicalMatches: false,
          noindexDetected: false,
          schemaCount: 0,
          schemaTypes: [],
          h1Count: 0,
          wordCount: 0,
          checkedAt: new Date().toISOString(),
          alerts: [err instanceof Error ? err.message : 'Fetch error'],
          error: err instanceof Error ? err.message : 'Fetch error'
        });
      }
    }

    return NextResponse.json({
      success: true,
      checkedAt: new Date().toISOString(),
      totalChecked: results.length,
      alertCount: results.reduce((acc, r) => acc + r.alerts.length, 0),
      results
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Monitoring probe failed' },
      { status: 500 }
    );
  }
}
