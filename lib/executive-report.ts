import { PageMetadata, CrawlSummary, AISuggestion } from '@/types/site-intelligence';
import { evaluateGeoReadiness } from '@/lib/llms-generator';

export interface ExecutiveReportOptions {
  organizationName?: string;
  clientName?: string;
  preparedBy?: string;
  licenseKey?: string;
  licenseSummary?: string;
}

function esc(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateExecutiveDossierHtml(
  pages: PageMetadata[],
  summary: CrawlSummary,
  suggestions: AISuggestion[],
  baseUrl: string,
  options: ExecutiveReportOptions = {}
): string {
  const orgName = options.organizationName?.trim() || 'Site Intelligence Platform';
  const clientName = options.clientName?.trim() || baseUrl.replace(/^https?:\/\//, '');
  const preparedBy = options.preparedBy?.trim() || 'Search Infrastructure Lead';
  const generatedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const totalDiscovered = Math.max(pages.length, summary.totalPages || pages.length);
  const coveragePct = totalDiscovered > 0 ? ((pages.length / totalDiscovered) * 100).toFixed(1) : '100.0';
  const avgHealth =
    summary.avgComprehensiveScore ||
    summary.avgHealthScore ||
    (pages.length
      ? Math.round(
          pages.reduce((acc, p) => acc + (p.comprehensiveScore ?? p.healthScore ?? 75), 0) / pages.length
        )
      : 0);

  const avgSeo =
    summary.avgSeoScore ||
    (pages.length ? Math.round(pages.reduce((a, p) => a + (p.seoScore ?? 75), 0) / pages.length) : 0);
  const avgSchema =
    summary.avgSchemaScore ||
    (pages.length ? Math.round(pages.reduce((a, p) => a + (p.schemaScore ?? 65), 0) / pages.length) : 0);

  const geo = evaluateGeoReadiness(pages);
  const preExistingSchemas = pages.filter((p) => p.hasExistingSchema).length;
  const criticalCount = pages.reduce((a, p) => a + (p.issues?.filter((i) => i.type === 'critical').length || 0), 0);
  const warningCount = pages.reduce((a, p) => a + (p.issues?.filter((i) => i.type === 'warning').length || 0), 0);

  // Group issues by code to build prioritized 30/60/90-day remediation roadmap
  const issueMap = new Map<
    string,
    { code: string; severity: 'critical' | 'warning' | 'notice'; category: string; count: number; recommendation: string; sampleUrls: string[] }
  >();
  for (const p of pages) {
    for (const iss of p.issues || []) {
      const existing = issueMap.get(iss.code);
      if (existing) {
        existing.count++;
        if (existing.sampleUrls.length < 3 && !existing.sampleUrls.includes(p.url)) {
          existing.sampleUrls.push(p.url);
        }
      } else {
        issueMap.set(iss.code, {
          code: iss.code,
          severity: iss.type,
          category: iss.category,
          count: 1,
          recommendation: iss.recommendation,
          sampleUrls: [p.url]
        });
      }
    }
  }

  const severityWeight = { critical: 3, warning: 2, notice: 1 };
  const topFindings = Array.from(issueMap.values())
    .sort((a, b) => severityWeight[b.severity] * b.count - severityWeight[a.severity] * a.count)
    .slice(0, 12);

  const lowestScoringPages = [...pages]
    .sort((a, b) => (a.comprehensiveScore ?? a.healthScore ?? 100) - (b.comprehensiveScore ?? b.healthScore ?? 100))
    .slice(0, 15);

  const latencyText =
    summary.responseTimeMeasured && typeof summary.avgResponseTimeMs === 'number'
      ? `${summary.avgResponseTimeMs} ms`
      : 'Not measured';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Executive SEO, Schema &amp; GEO Dossier — ${esc(clientName)}</title>
  <style>
    :root { --ink: #0f172a; --muted: #475569; --border: #e2e8f0; --bg: #f8fafc; --accent: #1a73e8; --good: #15803d; --warn: #b45309; --bad: #b91c1c; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: var(--ink); background: #fff; line-height: 1.55; }
    .page { max-width: 980px; margin: 0 auto; padding: 40px 32px; }
    header { border-bottom: 2px solid var(--ink); padding-bottom: 20px; margin-bottom: 28px; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; flex-wrap: wrap; }
    .kicker { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 6px; }
    h1 { font-size: 26px; margin: 0 0 6px; letter-spacing: -0.02em; }
    .meta-line { font-size: 13px; color: var(--muted); }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 28px; }
    .kpi { border: 1px solid var(--border); border-radius: 8px; padding: 14px 16px; background: var(--bg); }
    .kpi-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-val { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 4px; }
    .kpi-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    section { margin-bottom: 30px; }
    h2 { font-size: 16px; border-bottom: 1px solid var(--border); padding-bottom: 8px; margin: 0 0 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); background: var(--bg); }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, monospace; }
    .sev-critical { color: var(--bad); font-weight: 700; }
    .sev-warning { color: var(--warn); font-weight: 700; }
    .sev-notice { color: var(--accent); font-weight: 600; }
    footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 11px; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
    @media print { .page { padding: 20px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="page">
    <header>
      <div>
        <div class="kicker">${esc(orgName)} · Executive Technical Audit</div>
        <h1>Search, Schema &amp; AI Readiness Dossier: ${esc(clientName)}</h1>
        <div class="meta-line">Target: ${esc(baseUrl)} · Prepared by ${esc(preparedBy)} · ${esc(generatedDate)}</div>
      </div>
      <div class="no-print">
        <button onclick="window.print()" style="padding:8px 14px;background:#1a73e8;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;">Print / Save as PDF</button>
      </div>
    </header>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Composite Health</div>
        <div class="kpi-val">${avgHealth}/100</div>
        <div class="kpi-sub">SEO ${avgSeo} · Schema ${avgSchema} · GEO ${geo.overallGeoScore}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Sampled Coverage</div>
        <div class="kpi-val">${coveragePct}%</div>
        <div class="kpi-sub">${pages.length} of ${totalDiscovered} URLs · Latency: ${esc(latencyText)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Audit Findings</div>
        <div class="kpi-val">${criticalCount} Crit / ${warningCount} Warn</div>
        <div class="kpi-sub">${topFindings.length} distinct remediation groups</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Structured Data</div>
        <div class="kpi-val">${preExistingSchemas}/${pages.length}</div>
        <div class="kpi-sub">Pre-existing JSON-LD · ${suggestions.length} AI link opps</div>
      </div>
    </div>

    <section>
      <h2>01. Prioritized 30 / 60 / 90-Day Remediation Roadmap</h2>
      <table>
        <thead>
          <tr>
            <th>Horizon</th>
            <th>Severity</th>
            <th>Finding Code</th>
            <th class="num">Affected</th>
            <th>Actionable Engineering Fix</th>
          </tr>
        </thead>
        <tbody>
          ${
            topFindings.length === 0
              ? '<tr><td colspan="5">No open defects detected in audited pages.</td></tr>'
              : topFindings
                  .map((f) => {
                    const horizon =
                      f.severity === 'critical' ? 'Days 1–30' : f.severity === 'warning' ? 'Days 31–60' : 'Days 61–90';
                    return `<tr>
                      <td>${horizon}</td>
                      <td class="sev-${f.severity}">${f.severity.toUpperCase()}</td>
                      <td><code>${esc(f.code)}</code></td>
                      <td class="num">${f.count}</td>
                      <td>${esc(f.recommendation)}</td>
                    </tr>`;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </section>

    <section>
      <h2>02. Priority Pages Requiring Remediation</h2>
      <table>
        <thead>
          <tr>
            <th>URL</th>
            <th>Type</th>
            <th class="num">Score</th>
            <th class="num">Inlinks</th>
            <th class="num">Issues</th>
            <th>Schema Detected</th>
          </tr>
        </thead>
        <tbody>
          ${lowestScoringPages
            .map(
              (p) => `<tr>
                <td style="word-break:break-all;">${esc(p.url)}</td>
                <td>${esc(p.pageType)}</td>
                <td class="num">${p.comprehensiveScore ?? p.healthScore ?? 0}/100</td>
                <td class="num">${p.inlinksCount ?? 0}</td>
                <td class="num">${p.issues?.length ?? 0}</td>
                <td>${p.hasExistingSchema ? 'On-page @graph' : 'Fallback ready'}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </section>

    ${
      suggestions.length > 0
        ? `<section>
      <h2>03. High-Impact Internal Link Recommendations</h2>
      <table>
        <thead>
          <tr>
            <th>Source URL</th>
            <th>Target URL</th>
            <th>Recommended Anchor</th>
            <th class="num">Score</th>
          </tr>
        </thead>
        <tbody>
          ${suggestions
            .slice(0, 12)
            .map(
              (s) => `<tr>
                <td style="word-break:break-all;">${esc(s.sourceUrl)}</td>
                <td style="word-break:break-all;">${esc(s.targetUrl)}</td>
                <td>${esc(s.suggestedAnchor)}</td>
                <td class="num">${(s.relevanceScore * 100).toFixed(0)}%</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </section>`
        : ''
    }

    <footer>
      <span>Generated by ${esc(orgName)}</span>
      <span>${esc(options.licenseSummary || '1-Year Non-Exclusive Single-Seat License')}${options.licenseKey ? ` · Key: ${esc(options.licenseKey)}` : ''}</span>
    </footer>
  </div>
</body>
</html>`;
}
