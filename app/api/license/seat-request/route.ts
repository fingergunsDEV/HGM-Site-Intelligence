import { NextRequest, NextResponse } from 'next/server';
import { SeatPackageRequest } from '@/types/auth';

const ANNUAL_BASE_PRICE = 240;
const EXTRA_SEAT_PRICE = 90;

const globalForSeatStore = globalThis as unknown as {
  __siteIntelSeatRequests?: SeatPackageRequest[];
};

function getSeatStore(): SeatPackageRequest[] {
  if (!globalForSeatStore.__siteIntelSeatRequests) {
    globalForSeatStore.__siteIntelSeatRequests = [];
  }
  return globalForSeatStore.__siteIntelSeatRequests;
}

export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get('email')?.trim().toLowerCase();
  const store = getSeatStore();
  const requests = email
    ? store.filter((r) => r.requestedByEmail.toLowerCase() === email)
    : store;
  return NextResponse.json({
    success: true,
    pricing: {
      baseLicenseTerm: '1 Year (365 Days) · Non-Exclusive · 1 Seat Included',
      baseAnnualPrice: ANNUAL_BASE_PRICE,
      perSeatAnnualPrice: EXTRA_SEAT_PRICE
    },
    requests
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const requestedByEmail = String(body.requestedByEmail || '').trim().toLowerCase();
    const organizationName = String(body.organizationName || 'License Holder').trim().slice(0, 120);
    const extraSeatsRequested = Math.min(50, Math.max(1, Math.floor(Number(body.extraSeatsRequested) || 1)));
    const assigneeEmails: string[] = Array.isArray(body.assigneeEmails)
      ? body.assigneeEmails
          .map((e: unknown) => String(e || '').trim().toLowerCase())
          .filter((e: string) => e.includes('@'))
          .slice(0, extraSeatsRequested)
      : [];
    const notes = String(body.notes || '').trim().slice(0, 500);
    const autoFold = Boolean(body.autoFold);

    if (!requestedByEmail || !requestedByEmail.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'A valid license holder email address is required.' },
        { status: 400 }
      );
    }

    const foldedTotalAnnualPrice = ANNUAL_BASE_PRICE + extraSeatsRequested * EXTRA_SEAT_PRICE;

    const record: SeatPackageRequest = {
      id: `SEAT-PKG-${Date.now().toString(36).toUpperCase()}`,
      requestedByEmail,
      organizationName,
      baseLicenseTerm: '1 Year (365 Days) Non-Exclusive · 1 Base Seat',
      baseAnnualPrice: ANNUAL_BASE_PRICE,
      extraSeatsRequested,
      perSeatAnnualPrice: EXTRA_SEAT_PRICE,
      foldedTotalAnnualPrice,
      assigneeEmails,
      notes,
      status: autoFold ? 'approved_folded' : 'pending_fold_in',
      createdAt: new Date().toISOString()
    };

    const store = getSeatStore();
    store.unshift(record);
    if (store.length > 100) store.pop();

    return NextResponse.json({
      success: true,
      request: record,
      message: autoFold
        ? `Folded ${extraSeatsRequested} extra seat(s) into your 1-Year Annual License package ($${foldedTotalAnnualPrice}/year total).`
        : `Seat fold-in request ${record.id} logged for ${extraSeatsRequested} extra seat(s) ($${foldedTotalAnnualPrice}/year package total).`
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Invalid seat request payload' },
      { status: 400 }
    );
  }
}
