import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { PageMetadata, CrawlSummary, AISuggestion } from '@/types/site-intelligence';
import { generateLlmsTxt, generateLlmsFullTxt } from '@/lib/llms-generator';

export interface StagedAuditTransfer {
  id: string;
  baseUrl: string;
  createdAt: string;
  expiresAt: string;
  pagesCount: number;
  criticalIssuesCount: number;
  avgHealthScore: number;
  secretSalt: string;
  secretHash: string;
  payload: {
    baseUrl: string;
    exportedAt: string;
    summary: CrawlSummary;
    pages: PageMetadata[];
    suggestions: AISuggestion[];
    llmsTxt: string;
    llmsFullTxt: string;
  };
}

export interface StagedTransferSummary {
  id: string;
  baseUrl: string;
  createdAt: string;
  expiresAt: string;
  pagesCount: number;
  criticalIssuesCount: number;
  avgHealthScore: number;
}

const STORE_DIR = '/tmp/site-intel-transfers';

declare global {
  var __siteIntelTransferStore: Map<string, StagedAuditTransfer> | undefined;
}

function getStore(): Map<string, StagedAuditTransfer> {
  if (!globalThis.__siteIntelTransferStore) {
    globalThis.__siteIntelTransferStore = new Map<string, StagedAuditTransfer>();
    try {
      if (fs.existsSync(STORE_DIR)) {
        const files = fs.readdirSync(STORE_DIR);
        for (const f of files) {
          if (!f.endsWith('.json')) continue;
          try {
            const raw = fs.readFileSync(path.join(STORE_DIR, f), 'utf8');
            const parsed = JSON.parse(raw) as StagedAuditTransfer;
            if (parsed?.id && new Date(parsed.expiresAt).getTime() > Date.now()) {
              globalThis.__siteIntelTransferStore.set(parsed.id, parsed);
            } else {
              fs.unlinkSync(path.join(STORE_DIR, f));
            }
          } catch {
            // Skip malformed cache entry
          }
        }
      }
    } catch {
      // Ignore filesystem cache read errors
    }
  }
  return globalThis.__siteIntelTransferStore;
}

function persistRecordToTmp(record: StagedAuditTransfer) {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    const safeFile = path.basename(record.id).replace(/[^a-zA-Z0-9_-]/g, '');
    const targetPath = path.resolve(STORE_DIR, `${safeFile}.json`);
    if (!targetPath.startsWith(STORE_DIR + path.sep)) return;
    fs.writeFileSync(targetPath, JSON.stringify(record), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

function removeRecordFromTmp(id: string) {
  try {
    const safeFile = path.basename(id).replace(/[^a-zA-Z0-9_-]/g, '');
    const targetPath = path.resolve(STORE_DIR, `${safeFile}.json`);
    if (targetPath.startsWith(STORE_DIR + path.sep) && fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // Non-fatal
  }
}

export function pruneExpiredTransfers() {
  const store = getStore();
  const now = Date.now();
  for (const [id, item] of store.entries()) {
    if (new Date(item.expiresAt).getTime() <= now) {
      store.delete(id);
      removeRecordFromTmp(id);
    }
  }
}

function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 32).toString('hex');
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createStagedTransfer(input: {
  baseUrl: string;
  pages: PageMetadata[];
  summary: CrawlSummary;
  suggestions?: AISuggestion[];
  expiresInMinutes?: number;
}): { summary: StagedTransferSummary; accessSecret: string } {
  pruneExpiredTransfers();

  const id = `trf_${crypto.randomBytes(8).toString('hex')}`;
  const accessSecret = `sit_${crypto.randomBytes(24).toString('hex')}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const secretHash = hashSecret(accessSecret, salt);

  const ttlMinutes = Math.min(Math.max(input.expiresInMinutes || 1440, 5), 10080);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();

  // Strip heavy rawHtml from staged payload copies if massive, while keeping schema, audit, and metadata intact
  const sanitizedPages: PageMetadata[] = input.pages.map((p) => ({
    ...p,
    rawHtml: p.rawHtml && p.rawHtml.length > 250000 ? p.rawHtml.slice(0, 250000) : p.rawHtml
  }));

  const llmsTxt = generateLlmsTxt(sanitizedPages, input.summary, input.baseUrl);
  const llmsFullTxt = generateLlmsFullTxt(sanitizedPages, input.summary, input.baseUrl);

  const avgHealthScore =
    input.summary.avgComprehensiveScore ??
    input.summary.avgHealthScore ??
    (sanitizedPages.length
      ? Math.round(
          sanitizedPages.reduce((acc, p) => acc + (p.comprehensiveScore ?? p.healthScore ?? 80), 0) /
            sanitizedPages.length
        )
      : 0);

  const record: StagedAuditTransfer = {
    id,
    baseUrl: input.baseUrl,
    createdAt: now.toISOString(),
    expiresAt,
    pagesCount: sanitizedPages.length,
    criticalIssuesCount: input.summary.criticalIssuesCount || 0,
    avgHealthScore,
    secretSalt: salt,
    secretHash,
    payload: {
      baseUrl: input.baseUrl,
      exportedAt: now.toISOString(),
      summary: input.summary,
      pages: sanitizedPages,
      suggestions: input.suggestions || [],
      llmsTxt,
      llmsFullTxt
    }
  };

  const store = getStore();
  // Cap store to 50 entries to bound memory
  if (store.size >= 50) {
    const oldestKey = store.keys().next().value;
    if (oldestKey) {
      store.delete(oldestKey);
      removeRecordFromTmp(oldestKey);
    }
  }
  store.set(id, record);
  persistRecordToTmp(record);

  return {
    summary: {
      id: record.id,
      baseUrl: record.baseUrl,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      pagesCount: record.pagesCount,
      criticalIssuesCount: record.criticalIssuesCount,
      avgHealthScore: record.avgHealthScore
    },
    accessSecret
  };
}

export function listStagedTransfers(): StagedTransferSummary[] {
  pruneExpiredTransfers();
  const store = getStore();
  return Array.from(store.values())
    .map((r) => ({
      id: r.id,
      baseUrl: r.baseUrl,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      pagesCount: r.pagesCount,
      criticalIssuesCount: r.criticalIssuesCount,
      avgHealthScore: r.avgHealthScore
    }))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getStagedTransfer(id: string): StagedAuditTransfer | null {
  pruneExpiredTransfers();
  const store = getStore();
  return store.get(id) || null;
}

export function verifyTransferSecret(record: StagedAuditTransfer, providedSecret: string | null): boolean {
  if (!providedSecret) return false;
  const trimmed = providedSecret.trim();
  if (!trimmed) return false;

  // Check per-transfer scoped secret hash
  const computedHash = hashSecret(trimmed, record.secretSalt);
  if (timingSafeEqualString(computedHash, record.secretHash)) {
    return true;
  }

  // Check server-configured master transfer secret if set
  const envSecret = process.env.AUDIT_TRANSFER_SECRET?.trim();
  if (envSecret && timingSafeEqualString(trimmed, envSecret)) {
    return true;
  }

  return false;
}

export function deleteStagedTransfer(id: string): boolean {
  const store = getStore();
  const existed = store.delete(id);
  removeRecordFromTmp(id);
  return existed;
}

function escapeCsvCell(val: string | undefined): string {
  if (!val) return '""';
  return `"${String(val).replace(/"/g, '""')}"`;
}

export function buildAuditCsv(pages: PageMetadata[]): string {
  const headers = ['URL', 'Page Type', 'Status Code', 'Word Count', 'Health Score', 'Issue Severity', 'Issue Code', 'Category', 'Message', 'Recommendation'];
  const rows: string[][] = [];

  for (const page of pages) {
    const score = String(page.comprehensiveScore ?? page.healthScore ?? 80);
    if (!page.issues?.length) {
      rows.push([
        escapeCsvCell(page.url),
        escapeCsvCell(page.pageType),
        String(page.statusCode || 200),
        String(page.wordCount || 0),
        score,
        'PASSED',
        'CLEAN',
        'SEO',
        'No issues detected',
        'N/A'
      ]);
    } else {
      for (const issue of page.issues) {
        rows.push([
          escapeCsvCell(page.url),
          escapeCsvCell(page.pageType),
          String(page.statusCode || 200),
          String(page.wordCount || 0),
          score,
          escapeCsvCell(issue.type.toUpperCase()),
          escapeCsvCell(issue.code),
          escapeCsvCell(issue.category),
          escapeCsvCell(issue.message),
          escapeCsvCell(issue.recommendation)
        ]);
      }
    }
  }

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function buildVirtualFilesMap(payload: StagedAuditTransfer['payload']): Record<string, string> {
  const files: Record<string, string> = {};

  files['crawl_summary.json'] = JSON.stringify(
    {
      baseUrl: payload.baseUrl,
      exportedAt: payload.exportedAt,
      summary: payload.summary
    },
    null,
    2
  );

  files['audit_report.csv'] = buildAuditCsv(payload.pages);
  files['llms.txt'] = payload.llmsTxt;
  files['llms-full.txt'] = payload.llmsFullTxt;
  files['ai_suggestions.json'] = JSON.stringify(payload.suggestions || [], null, 2);

  const linkRows = ['Source URL,Target URL,Source Page Type'];
  const seenEdges = new Set<string>();
  const cleanUrl = (raw: string, base?: string): string => {
    try {
      const u = base ? new URL(raw, base) : new URL(raw);
      u.hash = '';
      u.pathname = u.pathname.replace(/\/{2,}/g, '/').replace(/\/index\.html?$/i, '/') || '/';
      if (/^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)$/i.test(u.pathname)) {
        u.pathname = `${u.pathname.toLowerCase()}/`;
      }
      return u.toString();
    } catch {
      return raw;
    }
  };
  for (const p of payload.pages) {
    const normSource = cleanUrl(p.url);
    for (const target of p.extractedLinks || []) {
      const normTarget = cleanUrl(target, normSource);
      if (!normTarget || normTarget === normSource) continue;
      const edgeKey = `${normSource}\t${normTarget}`;
      if (seenEdges.has(edgeKey)) continue;
      seenEdges.add(edgeKey);
      linkRows.push(`${escapeCsvCell(normSource)},${escapeCsvCell(normTarget)},${escapeCsvCell(p.pageType)}`);
    }
  }
  files['link_graph.csv'] = linkRows.join('\n');

  const usedSlugs = new Set<string>();
  for (const p of payload.pages) {
    const normSource = cleanUrl(p.url);
    let slug =
      normSource
        .replace(/^https?:\/\//, '')
        .replace(/[\/\?#:]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '') || 'homepage';
    if (usedSlugs.has(slug)) {
      let suffix = 2;
      while (usedSlugs.has(`${slug}_${suffix}`)) suffix++;
      slug = `${slug}_${suffix}`;
    }
    usedSlugs.add(slug);
    files[`schemas/${slug}.jsonld`] = JSON.stringify(p.schemaJson || {}, null, 2);
  }

  return files;
}

export async function buildTransferZipBuffer(payload: StagedAuditTransfer['payload']): Promise<Buffer> {
  const zip = new JSZip();
  const files = buildVirtualFilesMap(payload);
  for (const [filePath, content] of Object.entries(files)) {
    zip.file(filePath, content);
  }
  return await zip.generateAsync({ type: 'nodebuffer' });
}

export function signWebhookPayload(bodyString: string, secret: string, timestamp: string): string {
  return (
    'sha256=' +
    crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${bodyString}`)
      .digest('hex')
  );
}
