import { NextRequest, NextResponse } from 'next/server';
import { XMLParser } from 'fast-xml-parser';

export const maxDuration = 30;

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache'
};

function parseUrlsFromXml(xmlContent: string, baseUrl?: string): string[] {
  const urls: string[] = [];
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_'
  });

  try {
    const parsedXml = parser.parse(xmlContent);

    // Standard urlset
    if (parsedXml.urlset && parsedXml.urlset.url) {
      const items = Array.isArray(parsedXml.urlset.url) ? parsedXml.urlset.url : [parsedXml.urlset.url];
      for (const item of items) {
        if (item.loc && typeof item.loc === 'string') {
          const cleanLoc = item.loc.trim();
          if (cleanLoc && !urls.includes(cleanLoc)) {
            urls.push(cleanLoc);
          }
        }
      }
    }
  } catch {
    // Parser error, fallback to regex
  }

  // Fallback regex to ensure no <loc> tag is missed
  if (urls.length === 0) {
    const locMatches = xmlContent.match(/<loc>(.*?)<\/loc>/g);
    if (locMatches) {
      for (const m of locMatches) {
        const clean = m.replace(/<\/?loc>/g, '').trim();
        if (clean && !urls.includes(clean) && !clean.endsWith('.xml')) {
          urls.push(clean);
        }
      }
    }
  }

  // Normalize relative URLs if baseUrl provided
  if (baseUrl) {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    return urls.map(u => {
      if (u.startsWith('http://') || u.startsWith('https://')) return u;
      return `${cleanBase}${u.startsWith('/') ? '' : '/'}${u}`;
    });
  }

  return urls;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let sitemapUrl = searchParams.get('url') || 'https://holisticgrowthmarketing.com/sitemap.xml';
    const baseUrl = searchParams.get('baseUrl') || 'https://holisticgrowthmarketing.com';

    // Normalize relative paths
    if (sitemapUrl.startsWith('/') && baseUrl) {
      sitemapUrl = `${baseUrl.replace(/\/+$/, '')}${sitemapUrl}`;
    } else if (!sitemapUrl.startsWith('http://') && !sitemapUrl.startsWith('https://')) {
      sitemapUrl = `https://${sitemapUrl}`;
    }

    const response = await fetch(sitemapUrl, {
      headers: BROWSER_HEADERS,
      next: { revalidate: 0 }
    });

    if (!response.ok) {
      return NextResponse.json({
        success: false,
        error: `Remote server returned HTTP ${response.status} ${response.statusText} for ${sitemapUrl}`
      }, { status: response.status });
    }

    const xmlContent = await response.text();
    const urls: string[] = [];

    // Parse XML Sitemap
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_'
    });

    try {
      const parsedXml = parser.parse(xmlContent);

      if (parsedXml.urlset && parsedXml.urlset.url) {
        const items = Array.isArray(parsedXml.urlset.url) ? parsedXml.urlset.url : [parsedXml.urlset.url];
        for (const item of items) {
          if (item.loc && typeof item.loc === 'string') {
            const clean = item.loc.trim();
            if (clean && !urls.includes(clean)) {
              urls.push(clean);
            }
          }
        }
      } else if (parsedXml.sitemapindex && parsedXml.sitemapindex.sitemap) {
        const subSitemaps = Array.isArray(parsedXml.sitemapindex.sitemap) ? parsedXml.sitemapindex.sitemap : [parsedXml.sitemapindex.sitemap];
        for (const sm of subSitemaps) {
          if (sm.loc) {
            try {
              const subRes = await fetch(sm.loc, { headers: BROWSER_HEADERS, next: { revalidate: 0 } });
              if (subRes.ok) {
                const subXml = await subRes.text();
                const subUrls = parseUrlsFromXml(subXml, baseUrl);
                for (const u of subUrls) {
                  if (!urls.includes(u)) urls.push(u);
                }
              }
            } catch {
              // ignore sub sitemap failure
            }
          }
        }
      }
    } catch {
      // Fallback
    }

    // Secondary regex scan to guarantee no missing <loc> tags
    if (urls.length === 0) {
      const locMatches = xmlContent.match(/<loc>(.*?)<\/loc>/g);
      if (locMatches) {
        for (const m of locMatches) {
          const clean = m.replace(/<\/?loc>/g, '').trim();
          if (clean && !urls.includes(clean) && !clean.endsWith('.xml')) {
            urls.push(clean);
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      sitemapUrl,
      source: 'live_network',
      totalUrls: urls.length,
      sampleUrls: urls.slice(0, 20),
      allUrls: urls,
      byteSize: Buffer.byteLength(xmlContent, 'utf8'),
      fetchedAt: new Date().toISOString()
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      error: `Failed to inspect sitemap: ${err.message}`
    }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, xmlContent, baseUrl } = body;

    if (xmlContent && typeof xmlContent === 'string') {
      // Parse uploaded or pasted raw XML directly
      const urls = parseUrlsFromXml(xmlContent, baseUrl);
      return NextResponse.json({
        success: true,
        source: 'uploaded_xml',
        sitemapUrl: url || 'Uploaded XML File',
        totalUrls: urls.length,
        sampleUrls: urls.slice(0, 20),
        allUrls: urls,
        byteSize: Buffer.byteLength(xmlContent, 'utf8'),
        fetchedAt: new Date().toISOString()
      });
    }

    let sitemapUrl = url || 'https://holisticgrowthmarketing.com/sitemap.xml';
    if (sitemapUrl.startsWith('/') && baseUrl) {
      sitemapUrl = `${baseUrl.replace(/\/+$/, '')}${sitemapUrl}`;
    } else if (!sitemapUrl.startsWith('http://') && !sitemapUrl.startsWith('https://')) {
      sitemapUrl = `https://${sitemapUrl}`;
    }

    const response = await fetch(sitemapUrl, {
      headers: BROWSER_HEADERS,
      next: { revalidate: 0 }
    });

    if (!response.ok) {
      return NextResponse.json({
        success: false,
        error: `Remote server returned HTTP ${response.status} ${response.statusText} for ${sitemapUrl}`
      }, { status: response.status });
    }

    const rawXml = await response.text();
    const urls = parseUrlsFromXml(rawXml, baseUrl);

    return NextResponse.json({
      success: true,
      source: 'live_network',
      sitemapUrl,
      totalUrls: urls.length,
      sampleUrls: urls.slice(0, 20),
      allUrls: urls,
      byteSize: Buffer.byteLength(rawXml, 'utf8'),
      fetchedAt: new Date().toISOString()
    });
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      error: `Failed to process sitemap: ${err.message}`
    }, { status: 500 });
  }
}
