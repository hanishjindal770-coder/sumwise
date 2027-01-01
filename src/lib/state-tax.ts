// State income tax on wages, computed from each state's own brackets, standard deduction and personal exemption.
// Data: src/data/state-income-tax.json, trimmed from docs/research/state-income-tax-full.json
// (Tax Foundation 2026 table, corrected against state revenue departments; the full file has notes and sources).
import data from '../data/state-income-tax.json';
import { bracketTax, type BracketRow } from './tax';

interface Bracket { rate: number; from: number }
interface Rule {
  type: 'none' | 'flat' | 'graduated';
  brackets: { single: Bracket[]; married: Bracket[] };
  standardDeduction: { single: number | null; married: number | null };
  personalExemption: { kind: 'deduction' | 'credit' | 'none'; single: number | null; married: number | null; dependent: number | null };
}
export interface StateRule extends Rule {
  state: string;
  abbr: string;
  /** Complete 2027 rules where the state has published them. */
  y2027?: Rule;
}

export const STATE_TAX_YEAR: number = (data as { taxYear: number }).taxYear;
export const STATE_RULES = (data as unknown as { states: StateRule[] }).states;
const BY_ABBR: Record<string, StateRule> = Object.fromEntries(STATE_RULES.map((s) => [s.abbr, s]));
export const stateRule = (abbr: string): StateRule | undefined => BY_ABBR[abbr];

/** What the model leaves out for a state, shown next to the result. */
export const STATE_CAVEATS: Record<string, string> = {
  AL: 'Alabama’s deduction for federal income tax paid and its income-based standard deduction are not modeled. Some cities add an occupational tax.',
  AR: 'Incomes just above $94,700 use a smoothing table that is approximated here.',
  CA: 'State disability insurance (SDI) is a separate payroll deduction and is not included.',
  CO: 'Uses the 2026 flat rate. A change to graduated rates from 2027 has been reported; check the Colorado Department of Revenue.',
  CT: 'The personal exemption phase-out is applied. The 2% bracket add-back and high-income recapture are not, so tax is understated above about $56,500 (single) or $100,500 (joint).',
  DE: 'Wilmington’s city wage tax is not included.',
  ID: 'Uses the 2025 zero-bracket amount because Idaho’s 2026 figure was not yet published.',
  IN: 'County income taxes, which every Indiana county charges, are not included.',
  KY: 'Local occupational taxes are not included.',
  MD: 'County income tax (roughly 2.25% to 3.3%) is not included and is a large part of Maryland withholding.',
  MI: 'City income taxes (Detroit and others) are not included.',
  MO: 'The Kansas City and St. Louis earnings taxes are not included.',
  NY: 'New York City and Yonkers income taxes are not included. The high-income recapture of lower brackets (above $107,650) is not modeled.',
  OH: 'Municipal and school district income taxes are not included and are often as large as the state tax.',
  OR: 'Local transit and Portland-area taxes are not included.',
  PA: 'Local earned income tax (usually 1% to 3.9%) is not included.',
  WI: 'Wisconsin’s sliding standard deduction, which shrinks as income rises, is applied.',
  SC: 'South Carolina’s income-adjusted deduction, which phases out with income, is applied.',
  UT: 'Utah’s taxpayer credit and its phase-out are applied.',
  WA: 'Washington has no income tax, but WA Cares and paid leave premiums are withheld from paychecks and are not included.',
};

export interface StateTaxResult {
  rule: StateRule | undefined;
  /** Tax year of the state rules used. */
  year: number;
  tax: number;
  taxable: number;
  /** Standard deduction plus any personal exemptions taken as a deduction. */
  deduction: number;
  /** Personal exemption credits subtracted from the tax. */
  credit: number;
  rows: BracketRow[];
  marginal: number;
}

/**
 * State income tax on `wages` (after pre-tax deductions) for a resident wage earner.
 * Married filing jointly uses the married schedule; every other status uses the single schedule.
 * Local income taxes and most state-specific credits are not modeled (see STATE_CAVEATS).
 */
export function stateIncomeTaxOn(abbr: string, wages: number, status: string, dependents = 0, year: string | number = STATE_TAX_YEAR): StateTaxResult {
  const base = BY_ABBR[abbr];
  const use2027 = String(year) === '2027' && !!base?.y2027;
  const rule: Rule | undefined = use2027 ? base!.y2027 : base;
  const empty: StateTaxResult = { rule: base, year: use2027 ? 2027 : STATE_TAX_YEAR, tax: 0, taxable: 0, deduction: 0, credit: 0, rows: [], marginal: 0 };
  if (!base || !rule || rule.type === 'none' || wages <= 0) return empty;
  const married = status === 'mfj';
  const key = married ? 'married' : 'single';
  const brackets = rule.brackets[key]?.length ? rule.brackets[key] : rule.brackets.single;
  if (!brackets?.length) return empty;
  const pe = rule.personalExemption;
  const deps = Math.max(0, dependents);
  let exemption = (pe[key] ?? 0) + deps * (pe.dependent ?? 0);
  let standard = rule.standardDeduction[key] ?? 0;

  // ---- State-specific rules that change the answer materially ----
  if (abbr === 'WI') {
    // Sliding-scale standard deduction.
    standard = married ? Math.max(0, 25840 - 0.19778 * Math.max(0, wages - 29040)) : Math.max(0, 13960 - 0.12 * Math.max(0, wages - 20120));
  }
  if (abbr === 'SC') {
    // Income-adjusted deduction phases out with income.
    standard = married ? Math.max(0, 30000 - (30000 * Math.max(0, wages - 80000)) / 110000) : Math.max(0, 15000 - (15000 * Math.max(0, wages - 40000)) / 55000);
  }
  if (abbr === 'CT') {
    // Personal exemption falls $1,000 for each $1,000 of income above the threshold.
    exemption = Math.max(0, exemption - Math.ceil(Math.max(0, wages - (married ? 48000 : 30000)) / 1000) * 1000);
  }
  if (abbr === 'OH') {
    // Exemption amount depends on income.
    const each = wages <= 40000 ? 2400 : wages <= 80000 ? 2150 : wages < 500000 ? 1900 : 0;
    exemption = each * ((married ? 2 : 1) + deps);
  }

  const deduction = standard + (pe.kind === 'deduction' ? exemption : 0);
  const taxable = Math.max(0, wages - deduction);
  const calc = bracketTax(taxable, brackets);
  let tax = calc.tax;

  if (abbr === 'OH' && taxable > 26050) tax += 332; // Ohio charges a flat $332 once income passes the threshold
  if (abbr === 'AR' && taxable > 94700) {
    // Upper table: no 0% band. Blend in over $94,701 to $97,600 the way the state's adjustment table does.
    const upper = 0.02 * 4700 + 0.037 * (taxable - 4700);
    tax = taxable >= 97600 ? upper : tax + ((upper - tax) * (taxable - 94700)) / 2900;
  }

  let credit = 0;
  if (pe.kind === 'credit') {
    let available = exemption;
    if (abbr === 'UT') available = Math.max(0, exemption - 0.013 * Math.max(0, taxable - (married ? 37392 : 18696)));
    credit = Math.min(tax, available);
  }
  return { rule: base, year: use2027 ? 2027 : STATE_TAX_YEAR, tax: tax - credit, taxable, deduction, credit, rows: calc.rows, marginal: calc.marginal };
}
