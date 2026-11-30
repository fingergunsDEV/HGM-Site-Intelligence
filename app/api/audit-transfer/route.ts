import { NextRequest, NextResponse } from 'next/server';
import {
  createStagedTransfer,
  listStagedTransfers,
  buildVirtualFilesMap,
  buildTransferZipBuffer,
  signWebhookPayload,
  getStagedTransfer
} from '@/lib/audit-transfer-store';
import { validateExternalUrl } from '@/lib/url-security';
import { PageMetadata, CrawlSummary, AISuggestion } from '@/types/site-intelligence';

export async function GET() {
  try {
    const transfers = listStagedTransfers();
    return NextResponse.json({
      success: true,
      hasEnvMasterSecret: Boolean(process.env.AUDIT_TRANSFER_SECRET?.trim()),
      transfers
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to list transfers';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

interface TransferPostBody {
  mode?: 'stage' | 'push';
  baseUrl?: string;
  pages?: PageMetadata[];
  summary?: CrawlSummary;
  suggestions?: AISuggestion[];
  expiresInMinutes?: number;
  targetUrl?: string;
  webhookSecret?: string;
  format?: 'json' | 'files' | 'zip-base64' | 'multipart-zip';
  includeRawHtml?: boolean;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as TransferPostBody;
    const mode = body.mode === 'push' ? 'push' : 'stage';

    if (!Array.isArray(body.pages) || body.pages.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one audited page is required to create a transfer package.' },
        { status: 400 }
      );
    }

    if (body.pages.length > 2500) {
      return NextResponse.json(
        { success: false, error: 'Transfer payload exceeds maximum limit of 2500 pages per batch.' },
        { status: 413 }
      );
    }

    const baseUrl = typeof body.baseUrl === 'string' && body.baseUrl.trim() ? body.baseUrl.trim() : body.pages[0].url;
    const summary: CrawlSummary = body.summary || {
      taskId: `trf_${Date.now()}`,
      status: 'done',
      totalPages: body.pages.length,
      crawledPages: body.pages.length,
      percent: 100,
      coveragePercent: 100,
      elapsedSeconds: 0,
      criticalIssuesCount: body.pages.reduce((acc, p) => acc + (p.issues?.filter((i) => i.type === 'critical').length || 0), 0),
      warningIssuesCount: body.pages.reduce((acc, p) => acc + (p.issues?.filter((i) => i.type === 'warning').length || 0), 0),
      noticeIssuesCount: body.pages.reduce((acc, p) => acc + (p.issues?.filter((i) => i.type === 'notice').length || 0), 0),
      totalLinksFound: 0,
      schemasGeneratedCount: body.pages.filter((p) => p.schemaValid || Boolean(p.schemaJson && Object.keys(p.schemaJson).length > 0)).length,
      existingSchemasCount: body.pages.filter((p) => p.hasExistingSchema === true).length,
      aiSuggestionsCount: body.suggestions?.length || 0,
      avgResponseTimeMs: null,
      responseTimeMeasured: false
    };

    const pagesToStage = body.includeRawHtml
      ? body.pages
      : body.pages.map((p) => {
          const { rawHtml: _ignored, ...rest } = p;
          return rest as PageMetadata;
        });

    const { summary: transferSummary, accessSecret } = createStagedTransfer({
      baseUrl,
      pages: pagesToStage,
      summary,
      suggestions: Array.isArray(body.suggestions) ? body.suggestions : [],
      expiresInMinutes: body.expiresInMinutes
    });

    const endpointBase = `/api/audit-transfer/${transferSummary.id}`;
    const endpoints = {
      json: `${endpointBase}?format=json`,
      files: `${endpointBase}?format=files`,
      zip: `${endpointBase}?format=zip`,
      csv: `${endpointBase}?format=csv`,
      llms: `${endpointBase}?format=llms`
    };

    if (mode === 'stage') {
      return NextResponse.json({
        success: true,
        mode: 'stage',
        transfer: transferSummary,
        accessSecret,
        endpoints
      });
    }

    // Outbound Push Mode -> send data/files directly to external app URL
    if (!body.targetUrl) {
      return NextResponse.json(
        { success: false, error: 'Target endpoint URL is required for outbound push.' },
        { status: 400 }
      );
    }

    const urlCheck = await validateExternalUrl(body.targetUrl, { allowHttp: true });
    if (!urlCheck.valid || !urlCheck.url) {
      return NextResponse.json(
        { success: false, error: urlCheck.error || 'Target URL is not allowed.' },
        { status: 400 }
      );
    }

    const stagedRecord = getStagedTransfer(transferSummary.id);
    if (!stagedRecord) {
      return NextResponse.json({ success: false, error: 'Failed to load staged payload.' }, { status: 500 });
    }

    const format = body.format || 'json';
    const signingSecret = (body.webhookSecret || process.env.AUDIT_TRANSFER_SECRET || accessSecret).trim();
    const timestamp = new Date().toISOString();
    const startMs = Date.now();

    let response: Response;
    if (format === 'multipart-zip') {
      const zipBuffer = await buildTransferZipBuffer(stagedRecord.payload);
      const formData = new FormData();
      const zipBytes = new Uint8Array(zipBuffer);
      formData.append('archive', new Blob([zipBytes], { type: 'application/zip' }), `site-audit-${transferSummary.id}.zip`);
      formData.append('metadata', JSON.stringify({
        transferId: transferSummary.id,
        baseUrl: stagedRecord.baseUrl,
        exportedAt: stagedRecord.payload.exportedAt,
        summary: stagedRecord.payload.summary
      }));

      const sig = signWebhookPayload(`${transferSummary.id}:${stagedRecord.payload.exportedAt}`, signingSecret, timestamp);
      response = await fetch(urlCheck.url.toString(), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${signingSecret}`,
          'X-SiteIntel-Transfer-Id': transferSummary.id,
          'X-SiteIntel-Timestamp': timestamp,
          'X-SiteIntel-Signature': sig
        },
        body: formData,
        signal: AbortSignal.timeout(15000)
      });
    } else {
      let outboundBodyObj: Record<string, unknown>;
      if (format === 'files') {
        outboundBodyObj = {
          transferId: transferSummary.id,
          baseUrl: stagedRecord.baseUrl,
          exportedAt: stagedRecord.payload.exportedAt,
          summary: stagedRecord.payload.summary,
          files: buildVirtualFilesMap(stagedRecord.payload)
        };
      } else if (format === 'zip-base64') {
        const zipBuffer = await buildTransferZipBuffer(stagedRecord.payload);
        outboundBodyObj = {
          transferId: transferSummary.id,
          baseUrl: stagedRecord.baseUrl,
          exportedAt: stagedRecord.payload.exportedAt,
          summary: stagedRecord.payload.summary,
          archiveFilename: `site-audit-${transferSummary.id}.zip`,
          archiveMimeType: 'application/zip',
          archiveBase64: zipBuffer.toString('base64')
        };
      } else {
        outboundBodyObj = {
          transferId: transferSummary.id,
          ...stagedRecord.payload
        };
      }

      const serialized = JSON.stringify(outboundBodyObj);
      const sig = signWebhookPayload(serialized, signingSecret, timestamp);

      response = await fetch(urlCheck.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${signingSecret}`,
          'X-SiteIntel-Transfer-Id': transferSummary.id,
          'X-SiteIntel-Timestamp': timestamp,
          'X-SiteIntel-Signature': sig
        },
        body: serialized,
        signal: AbortSignal.timeout(15000)
      });
    }

    const latencyMs = Date.now() - startMs;
    const responseText = await response.text().catch(() => '');

    return NextResponse.json({
      success: response.ok,
      mode: 'push',
      transfer: transferSummary,
      accessSecret,
      endpoints,
      delivery: {
        targetUrl: urlCheck.url.origin + urlCheck.url.pathname,
        format,
        status: response.status,
        statusText: response.statusText,
        latencyMs,
        responsePreview: responseText.slice(0, 600)
      }
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Transfer operation failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
