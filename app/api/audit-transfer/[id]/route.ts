import { NextRequest, NextResponse } from 'next/server';
import {
  getStagedTransfer,
  verifyTransferSecret,
  deleteStagedTransfer,
  buildAuditCsv,
  buildVirtualFilesMap,
  buildTransferZipBuffer
} from '@/lib/audit-transfer-store';

function extractHeaderSecret(req: NextRequest): string | null {
  const auth = req.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  const headerSecret = req.headers.get('x-audit-secret');
  if (headerSecret) {
    return headerSecret.trim();
  }
  return null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const record = getStagedTransfer(id);

    if (!record) {
      return NextResponse.json(
        { success: false, error: 'Audit transfer package not found or expired.' },
        { status: 404 }
      );
    }

    const providedSecret = extractHeaderSecret(req);
    if (!verifyTransferSecret(record, providedSecret)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Unauthorized. Provide a valid transfer secret via Authorization: Bearer <secret> or X-Audit-Secret header.'
        },
        { status: 401 }
      );
    }

    const format = (req.nextUrl.searchParams.get('format') || 'json').toLowerCase();

    if (format === 'csv') {
      const csv = buildAuditCsv(record.payload.pages);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="audit-report-${record.id}.csv"`,
          'Cache-Control': 'no-store'
        }
      });
    }

    if (format === 'llms') {
      return new NextResponse(record.payload.llmsTxt, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="llms.txt"`,
          'Cache-Control': 'no-store'
        }
      });
    }

    if (format === 'zip') {
      const zipBuffer = await buildTransferZipBuffer(record.payload);
      return new NextResponse(new Uint8Array(zipBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="site-intelligence-${record.id}.zip"`,
          'Cache-Control': 'no-store'
        }
      });
    }

    if (format === 'files') {
      const files = buildVirtualFilesMap(record.payload);
      return NextResponse.json(
        {
          success: true,
          transferId: record.id,
          baseUrl: record.baseUrl,
          exportedAt: record.payload.exportedAt,
          fileCount: Object.keys(files).length,
          files
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store' }
        }
      );
    }

    // Default: normalized JSON payload
    return NextResponse.json(
      {
        success: true,
        transferId: record.id,
        expiresAt: record.expiresAt,
        ...record.payload
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' }
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to retrieve audit transfer';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const record = getStagedTransfer(id);
    if (!record) {
      return NextResponse.json({ success: false, error: 'Transfer package not found.' }, { status: 404 });
    }

    // Allow either valid secret OR same-origin UI request
    const secFetchSite = req.headers.get('sec-fetch-site');
    const providedSecret = extractHeaderSecret(req);
    const isSameOriginUi = secFetchSite === 'same-origin';

    if (!isSameOriginUi && !verifyTransferSecret(record, providedSecret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 401 });
    }

    deleteStagedTransfer(id);
    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete transfer';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
