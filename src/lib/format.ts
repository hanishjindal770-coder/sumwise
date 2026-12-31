// Number, money and date formatting helpers used by calculators.
import type { Fmt } from './types';

const DASH = '—';

/** $1,234.56 */
export function usd(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return DASH;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** $1,235 (rounded to whole dollars) */
export function usd0(n: number): string {
  return usd(Math.round(n), 0);
}

/** 1,234.57 with up to `maxDecimals` decimals (trailing zeros dropped). */
export function num(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return DASH;
  return n.toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
}

/** 1,234.50 with exactly `decimals` decimals. */
export function fixed(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return DASH;
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** 12.5% (the input is already a percentage, not a fraction). */
export function pct(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return DASH;
  return num(n, maxDecimals) + '%';
}

export function byFmt(n: number, fmt: Fmt = 'num'): string {
  if (fmt === 'usd') return usd(n);
  if (fmt === 'usd0') return usd0(n);
  if (fmt === 'pct') return pct(n);
  return num(n);
}

/** $1.2M, $350K, 4.5K. For chart axes. */
export function compact(n: number, fmt: Fmt = 'num'): string {
  if (!Number.isFinite(n)) return DASH;
  const abs = Math.abs(n);
  let s: string;
  if (abs >= 1e15) s = n.toExponential(1).replace('e+', 'e');
  else if (abs >= 1e12) s = +(n / 1e12).toFixed(1) + 'T';
  else if (abs >= 1e9) s = +(n / 1e9).toFixed(1) + 'B';
  else if (abs >= 1e6) s = +(n / 1e6).toFixed(1) + 'M';
  else if (abs >= 1e4) s = +(n / 1e3).toFixed(0) + 'K';
  else if (abs >= 1e3) s = +(n / 1e3).toFixed(1) + 'K';
  else s = String(+n.toFixed(abs < 10 ? 1 : 0));
  if (fmt === 'usd' || fmt === 'usd0') return (n < 0 ? '-$' : '$') + s.replace('-', '');
  if (fmt === 'pct') return s + '%';
  return s;
}

/** "1 year", "3 years" */
export function plural(n: number, word: string, pluralWord?: string): string {
  return `${num(n)} ${n === 1 ? word : pluralWord ?? word + 's'}`;
}

// ---- Dates (all calendar math is done in UTC to avoid daylight-saving surprises) ----

export function parseDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1) return null;
  return d;
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's date in the visitor's local calendar, as a UTC-midnight Date. */
export function today(): Date {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86400000);
}

export function addMonths(d: Date, months: number): Date {
  const day = d.getUTCDate();
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** "Wednesday, December 30, 2026" */
export function longDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** "Dec 30, 2026" */
export function shortDate(d: Date): string {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "Dec 2026" */
export function monthYear(d: Date): string {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Whole years, months and days from a to b (b >= a). Month ends are clamped, so Jan 31 + 1 month = Feb 28/29. */
export function diffYMD(a: Date, b: Date): { years: number; months: number; days: number } {
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  let anchor = addMonths(a, months);
  if (anchor > b) {
    months -= 1;
    anchor = addMonths(a, months);
  }
  return { years: Math.floor(months / 12), months: months % 12, days: daysBetween(anchor, b) };
}
