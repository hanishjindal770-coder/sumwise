// Runs a calculator: default values, validation, compute and what-if comparisons.
import type { CalcLogic, Field, NumberField, Result, Values } from './types';
import { addDays, byFmt, num, toISO, today } from './format';
import type { WhatIfRow } from './render';

/** Resolve 'today', 'today+30', 'today-365' or pass an ISO date through. */
export function resolveDate(spec: string): string {
  const m = /^today(?:([+-])(\d+))?$/.exec(spec.trim());
  if (!m) return spec;
  const offset = m[1] ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : 0;
  return toISO(addDays(today(), offset));
}

export function defaultValues(fields: Field[]): Values {
  const v: Values = {};
  for (const f of fields) {
    if (f.type === 'date') v[f.id] = resolveDate(f.default);
    else if (f.type === 'rows') v[f.id] = f.default.map((r) => ({ ...r }));
    else v[f.id] = f.default;
  }
  return v;
}

/** Accepts 350000, 350,000, $350k, 1.2m, 6.5%, and simple arithmetic such as 1200*12 or (400+250)/2. */
export function parseNumber(input: unknown): number {
  if (typeof input === 'number') return input;
  let t = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/[$,\s%]/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');
  if (!t) return NaN;
  t = t.replace(/(\d*\.?\d+)([kmb])(?![a-z])/g, (_, n: string, u: string) => String(parseFloat(n) * ({ k: 1e3, m: 1e6, b: 1e9 } as Record<string, number>)[u]));
  if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/.test(t)) return parseFloat(t);
  if (!/^[\d+\-*/().e]+$/.test(t)) return NaN;
  // Tiny recursive-descent parser: + - * / and parentheses.
  let i = 0;
  const peek = () => t[i];
  function factor(): number {
    if (peek() === '+') { i++; return factor(); }
    if (peek() === '-') { i++; return -factor(); }
    if (peek() === '(') {
      i++;
      const v = expr();
      if (peek() !== ')') return NaN;
      i++;
      return v;
    }
    const m = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/.exec(t.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function term(): number {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const op = t[i++];
      const r = factor();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = t[i++];
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const out = expr();
  return i === t.length && Number.isFinite(out) ? out : NaN;
}

export function isVisible(f: Field, v: Values): boolean {
  if (!f.showIf) return true;
  return Object.entries(f.showIf).every(([key, want]) => (Array.isArray(want) ? want.includes(String(v[key])) : String(v[key]) === want));
}

function checkNumber(f: NumberField, raw: unknown): string | null {
  const n = raw as number;
  if (!Number.isFinite(n)) return 'Enter a number';
  if (f.min !== undefined && n < f.min) return `Enter ${num(f.min, 6)} or more`;
  if (f.max !== undefined && n > f.max) return `Enter ${num(f.max, 6)} or less`;
  return null;
}

/** Returns a map of field id -> message for every visible field with a problem. */
export function validate(fields: Field[], v: Values): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (!isVisible(f, v)) continue;
    if (f.type === 'number') {
      const e = checkNumber(f, v[f.id]);
      if (e) errors[f.id] = e;
    } else if (f.type === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v[f.id] ?? ''))) errors[f.id] = 'Pick a date';
    } else if (f.type === 'time') {
      if (!/^\d{2}:\d{2}/.test(String(v[f.id] ?? ''))) errors[f.id] = 'Enter a time';
    } else if (f.type === 'rows') {
      const rows = (v[f.id] as Values[]) ?? [];
      for (const row of rows) {
        for (const c of f.columns) {
          if (c.type === 'number') {
            const e = checkNumber(c, row[c.id]);
            if (e) errors[f.id] = `${c.label}: ${e.toLowerCase()} in every row`;
          }
        }
      }
    }
  }
  return errors;
}

export interface Evaluation {
  result: Result;
  whatIf: WhatIfRow[];
}

export function evaluate(calc: CalcLogic, v: Values): Evaluation {
  let result: Result;
  try {
    result = calc.compute(v);
  } catch {
    result = { error: 'Those inputs do not produce a valid answer. Adjust the values and try again.' };
  }
  const whatIf: WhatIfRow[] = [];
  if (!('error' in result) && calc.whatIf?.length) {
    for (const w of calc.whatIf) {
      try {
        const alt = calc.compute(w.change({ ...v }));
        if ('error' in alt) continue;
        const row: WhatIfRow = { label: w.label, value: alt.primary.value };
        const a = result.primary.n;
        const b = alt.primary.n;
        if (a !== undefined && b !== undefined && Number.isFinite(a) && Number.isFinite(b)) {
          const d = b - a;
          if (Math.abs(d) > 1e-9) {
            row.delta = (d > 0 ? '+' : '−') + byFmt(Math.abs(d), result.primary.fmt ?? 'num');
            const better = calc.lowerIsBetter ? d < 0 : d > 0;
            row.tone = calc.neutralWhatIf ? 'neutral' : better ? 'good' : 'bad';
          } else {
            row.delta = 'no change';
            row.tone = 'neutral';
          }
        }
        whatIf.push(row);
      } catch {
        /* skip a what-if that cannot be computed */
      }
    }
  }
  return { result, whatIf };
}
