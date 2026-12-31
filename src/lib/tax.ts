// US federal tax helpers. All figures come from src/data/us-data.json (IRS revenue procedures).
import { federal, stateIncomeTax, stateSalesTax } from '../data/us-data.json';

export type Status = 'single' | 'mfj' | 'mfs' | 'hoh';
export type Year = '2026' | '2027';
interface Bracket { rate: number; from: number }

const FED = federal as unknown as Record<Year, {
  brackets: Record<Status, Bracket[]>;
  standardDeduction: Record<Status, number> & { additional65Single: number; additional65Married: number; seniorDeduction: number };
  ltcg: Record<Status, Bracket[]>;
  fica: { ssRate: number; ssWageBase: number; medicareRate: number; addlMedicareRate: number; addlMedicareThreshold: Record<Status, number> };
  childTaxCredit: number;
  childTaxCreditRefundableMax: number;
}>;

export const fed = (year: string) => FED[(year === '2026' ? '2026' : '2027') as Year];

export const STATUS_OPTIONS = [
  { value: 'single', label: 'Single' },
  { value: 'mfj', label: 'Married filing jointly' },
  { value: 'mfs', label: 'Married filing separately' },
  { value: 'hoh', label: 'Head of household' },
];
export const YEAR_OPTIONS = [
  { value: '2027', label: '2027' },
  { value: '2026', label: '2026' },
];
export const STATUS_LABEL: Record<string, string> = Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.label]));

export interface BracketRow { rate: number; from: number; to: number; amount: number; tax: number }

/** Tax on `amount` through a set of brackets, with the slice taxed in each bracket. */
export function bracketTax(amount: number, brackets: Bracket[]): { tax: number; rows: BracketRow[]; marginal: number } {
  const rows: BracketRow[] = [];
  let tax = 0;
  let marginal = brackets[0].rate;
  brackets.forEach((b, i) => {
    const to = brackets[i + 1]?.from ?? Infinity;
    const slice = Math.max(0, Math.min(amount, to) - b.from);
    if (slice > 0) marginal = b.rate;
    tax += slice * b.rate;
    rows.push({ rate: b.rate, from: b.from, to, amount: slice, tax: slice * b.rate });
  });
  return { tax, rows, marginal };
}

export function ordinaryTax(taxable: number, status: string, year: string) {
  return bracketTax(Math.max(0, taxable), fed(year).brackets[status as Status]);
}

/** Long-term gains are stacked on top of ordinary taxable income and taxed at 0/15/20%. */
export function ltcgTax(ordinaryTaxable: number, gain: number, status: string, year: string): { tax: number; rows: { rate: number; amount: number; tax: number }[] } {
  const b = fed(year).ltcg[status as Status];
  const start = Math.max(0, ordinaryTaxable);
  const end = start + Math.max(0, gain);
  const rows = b.map((br, i) => {
    const to = b[i + 1]?.from ?? Infinity;
    const amount = Math.max(0, Math.min(end, to) - Math.max(start, br.from));
    return { rate: br.rate, amount, tax: amount * br.rate };
  });
  return { tax: rows.reduce((a, r) => a + r.tax, 0), rows };
}

export function ficaTax(wages: number, status: string, year: string): { ss: number; medicare: number; addl: number } {
  const f = fed(year).fica;
  return {
    ss: Math.min(wages, f.ssWageBase) * f.ssRate,
    medicare: wages * f.medicareRate,
    addl: Math.max(0, wages - f.addlMedicareThreshold[status as Status]) * f.addlMedicareRate,
  };
}

/** Net investment income tax thresholds are set by statute and not indexed. */
export const NIIT_THRESHOLD: Record<Status, number> = { single: 200000, hoh: 200000, mfj: 250000, mfs: 125000 };

export interface StateIncome { state: string; abbr: string; type: 'none' | 'flat' | 'graduated'; rate: number | null; lowRate: number | null; topRate: number | null }
export const STATE_INCOME = stateIncomeTax as StateIncome[];
export interface StateSales { state: string; abbr: string; stateRate: number; avgLocalRate: number; combinedRate: number }
export const STATE_SALES = stateSalesTax as StateSales[];

/**
 * Rough effective state income tax rate (percent of taxable wages).
 * Exact for no-tax states, close for flat-tax states, and only an approximation for graduated states,
 * where it climbs from the lowest rate toward the top rate as income rises.
 */
export function estimateStateRate(abbr: string, wages: number): { rate: number; exact: boolean; info: StateIncome | undefined } {
  const info = STATE_INCOME.find((s) => s.abbr === abbr);
  if (!info || info.type === 'none') return { rate: 0, exact: true, info };
  if (info.type === 'flat') return { rate: info.rate ?? info.topRate ?? 0, exact: false, info };
  const low = info.lowRate ?? 0;
  const top = info.topRate ?? low;
  const climb = Math.sqrt(Math.min(1, Math.max(0, wages) / 400000)) * 0.5;
  return { rate: low + (top - low) * climb, exact: false, info };
}

export const slugifyState = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
