import { PageMetadata, CrawlSummary } from '@/types/site-intelligence';

export interface GeoReadinessReport {
  overallGeoScore: number;
  ssrVisibilityPercent: number;
  faqCoveragePercent: number;
  entitySameAsPercent: number;
  avgCitationProbability: number;
  avgWordCount: number;
  highReadinessPages: number;
  atRiskPages: {
    url: string;
    title: string;
    reasons: string[];
    aeoScore: number;
  }[];
}

export function generateLlmsTxt(
  pages: PageMetadata[],
  summary: CrawlSummary,
  baseUrl: string
): string {
  const cleanBase = (baseUrl || pages[0]?.url || 'https://example.com').replace(/\/$/, '');
  let hostLabel = cleanBase;
  try {
    hostLabel = new URL(cleanBase).hostname;
  } catch {
    // keep cleanBase
  }

  const sorted = [...pages].sort((a, b) => (b.comprehensiveScore ?? b.healthScore ?? 0) - (a.comprehensiveScore ?? a.healthScore ?? 0));

  const corePages = sorted.filter((p) =>
    ['WebPage', 'Service', 'Product', 'AboutPage', 'ContactPage', 'LocalBusiness'].includes(p.pageType)
  );
  const knowledgePages = sorted.filter((p) =>
    ['TechArticle', 'FAQPage', 'CollectionPage', 'Organization'].includes(p.pageType)
  );

  const discoveredTotal = Math.max(pages.length, summary?.totalPages || pages.length);
  const coveragePct =
    discoveredTotal > 0 ? Number(((pages.length / discoveredTotal) * 100).toFixed(1)) : 100;

  const computedScore = pages.length
    ? Math.round(
        pages.reduce((acc, p) => {
          const crit = p.issues?.filter((i) => i.type === 'critical').length || 0;
          const warn = p.issues?.filter((i) => i.type === 'warning').length || 0;
          const notice = p.issues?.filter((i) => i.type === 'notice').length || 0;
          const fallbackHealth = Math.max(10, 100 - crit * 25 - warn * 8 - notice * 2);
          return acc + (p.comprehensiveScore ?? p.healthScore ?? fallbackHealth);
        }, 0) / pages.length
      )
    : 0;
  const displayScore =
    summary?.avgComprehensiveScore || summary?.avgHealthScore || computedScore;

  const preExistingSchemas = pages.filter((p) => p.hasExistingSchema === true).length;
  const exportedValidSchemas = pages.filter(
    (p) => p.schemaValid || Boolean(p.schemaJson && Object.keys(p.schemaJson).length > 0)
  ).length;

  const lines: string[] = [
    `# ${hostLabel}`,
    '',
    `> Structured site intelligence index for LLM retrieval, AI Search engines, and automated agents. Generated from ${pages.length} audited pages out of ${discoveredTotal} discovered (${coveragePct}% coverage).`,
    '',
    `- Primary Domain: ${cleanBase}`,
    `- Audited Pages: ${pages.length} of ${discoveredTotal} (${coveragePct}%)`,
    `- Average Health Score: ${displayScore}/100`,
    `- On-Page Pre-Existing Schemas: ${preExistingSchemas}/${pages.length} detected`,
    `- Exported Validated JSON-LD Schemas: ${exportedValidSchemas}/${pages.length} valid`,
    ''
  ];

  if (corePages.length > 0) {
    lines.push('## Core Pages & Offerings', '');
    corePages.forEach((p) => {
      const desc = (p.metaDescription || p.h1?.[0] || 'Core landing page').replace(/\s+/g, ' ').trim();
      lines.push(`- [${p.title || p.url}](${p.url}): ${desc}`);
    });
    lines.push('');
  }

  if (knowledgePages.length > 0) {
    lines.push('## Guides, Articles & FAQs', '');
    knowledgePages.forEach((p) => {
      const desc = (p.metaDescription || p.h1?.[0] || 'Knowledge base article').replace(/\s+/g, ' ').trim();
      lines.push(`- [${p.title || p.url}](${p.url}): ${desc}`);
    });
    lines.push('');
  }

  const optionalPages = sorted.filter((p) => !corePages.includes(p) && !knowledgePages.includes(p));
  if (optionalPages.length > 0) {
    lines.push('## Additional Resources', '');
    optionalPages.forEach((p) => {
      const desc = (p.metaDescription || p.h1?.[0] || 'Supporting page').replace(/\s+/g, ' ').trim();
      lines.push(`- [${p.title || p.url}](${p.url}): ${desc}`);
    });
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

export function generateLlmsFullTxt(
  pages: PageMetadata[],
  summary: CrawlSummary,
  baseUrl: string
): string {
  const header = generateLlmsTxt(pages, summary, baseUrl);
  const sections: string[] = [header, '---', '', '# Detailed Page Corpus & Entity Metadata', ''];

  pages.forEach((page, idx) => {
    sections.push(`## ${idx + 1}. ${page.title || page.url}`);
    sections.push(`- URL: ${page.url}`);
    sections.push(`- Canonical: ${page.canonicalUrl || 'None'}`);
    sections.push(`- Entity Type: ${page.pageType}`);
    sections.push(`- Word Count: ${page.wordCount}`);
    sections.push(`- AEO / Citability Score: ${page.aeoScore ?? page.citationProbabilityScore ?? 70}/100`);
    if (page.h1?.length) {
      sections.push(`- Primary Heading (H1): ${page.h1[0]}`);
    }
    if (page.h2?.length) {
      sections.push(`- Key Sections (H2): ${page.h2.slice(0, 8).join(' | ')}`);
    }
    if (page.topEntities?.length) {
      sections.push(`- Detected Entities: ${page.topEntities.join(', ')}`);
    }
    sections.push('');
    sections.push(page.metaDescription || 'No meta description provided.');
    sections.push('');
  });

  return sections.join('\n');
}

export function evaluateGeoReadiness(pages: PageMetadata[]): GeoReadinessReport {
  if (!pages.length) {
    return {
      overallGeoScore: 0,
      ssrVisibilityPercent: 0,
      faqCoveragePercent: 0,
      entitySameAsPercent: 0,
      avgCitationProbability: 0,
      avgWordCount: 0,
      highReadinessPages: 0,
      atRiskPages: []
    };
  }

  const total = pages.length;
  const ssrReadable = pages.filter((p) => (p.wordCount || 0) >= 120).length;
  const faqReady = pages.filter(
    (p) => p.hasFaqSchema || p.pageType === 'FAQPage' || (p.h2 || []).some((h) => h.includes('?'))
  ).length;
  const entityLinked = pages.filter(
    (p) =>
      p.hasEntitySameAs ||
      Boolean(p.schemaJson && JSON.stringify(p.schemaJson).includes('sameAs'))
  ).length;

  let aeoSum = 0;
  let citationSum = 0;
  let wordSum = 0;
  let highReadinessPages = 0;
  const atRiskPages: GeoReadinessReport['atRiskPages'] = [];

  for (const p of pages) {
    const aeo = p.aeoScore ?? Math.min(100, Math.round(((p.wordCount >= 300 ? 40 : 15) + (p.schemaValid ? 35 : 0) + (p.h2?.length >= 2 ? 25 : 10))));
    const cit = p.citationProbabilityScore ?? aeo;
    aeoSum += aeo;
    citationSum += cit;
    wordSum += p.wordCount || 0;

    if (aeo >= 75) {
      highReadinessPages++;
    } else {
      const reasons: string[] = [];
      if ((p.wordCount || 0) < 250) reasons.push(`Low crawlable text (${p.wordCount || 0} words)`);
      if (!p.schemaValid) reasons.push('Missing/invalid JSON-LD entity');
      if (!p.hasEntitySameAs && !JSON.stringify(p.schemaJson || {}).includes('sameAs')) {
        reasons.push('Missing sameAs entity disambiguation');
      }
      if ((p.h2?.length || 0) < 2) reasons.push('Weak H2 section structure for passage extraction');

      atRiskPages.push({
        url: p.url,
        title: p.title || p.url,
        reasons: reasons.slice(0, 3),
        aeoScore: aeo
      });
    }
  }

  return {
    overallGeoScore: Math.round(aeoSum / total),
    ssrVisibilityPercent: Math.round((ssrReadable / total) * 100),
    faqCoveragePercent: Math.round((faqReady / total) * 100),
    entitySameAsPercent: Math.round((entityLinked / total) * 100),
    avgCitationProbability: Math.round(citationSum / total),
    avgWordCount: Math.round(wordSum / total),
    highReadinessPages,
    atRiskPages: atRiskPages.sort((a, b) => a.aeoScore - b.aeoScore).slice(0, 12)
  };
}
