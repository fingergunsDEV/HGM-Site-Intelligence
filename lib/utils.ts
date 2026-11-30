import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export interface SafeJsonResult<T = Record<string, any>> {
  ok: boolean;
  status: number;
  data: T | null;
  isHtml: boolean;
  error?: string;
}

export async function safeParseJsonResponse<T = Record<string, any>>(
  response: Response
): Promise<SafeJsonResult<T>> {
  let rawText = '';
  try {
    rawText = await response.text();
  } catch (err: unknown) {
    return {
      ok: false,
      status: response.status,
      data: null,
      isHtml: false,
      error: err instanceof Error ? err.message : 'Failed to read server response'
    };
  }

  const trimmed = rawText.trim();
  const looksHtml =
    /^<!doctype\s+html/i.test(trimmed) ||
    /^<html[\s>]/i.test(trimmed) ||
    (response.headers.get('content-type') || '').toLowerCase().includes('text/html');

  if (!trimmed) {
    return {
      ok: false,
      status: response.status,
      data: null,
      isHtml: false,
      error: `Empty response (HTTP ${response.status})`
    };
  }

  if (looksHtml) {
    return {
      ok: false,
      status: response.status,
      data: null,
      isHtml: true,
      error: `Server returned an HTML page (HTTP ${response.status}) instead of JSON — API route may be warming up or unavailable in static preview.`
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    return {
      ok: response.ok,
      status: response.status,
      data: parsed,
      isHtml: false,
      error: !response.ok && parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as Record<string, unknown>).error)
        : undefined
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: response.status,
      data: null,
      isHtml: false,
      error: err instanceof Error ? err.message : `Invalid JSON response (HTTP ${response.status})`
    };
  }
}

