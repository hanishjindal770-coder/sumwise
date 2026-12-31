import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct } from '../lib/format';

/** Up to 10 significant digits with no floating-point noise. */
function f(n: number): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(9).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'What do you want to find?',
      type: 'select',
      segmented: true,
      default: 'change',
      options: [
        { value: 'change', label: 'Percent change' },
        { value: 'difference', label: 'Percent difference' },
      ],
      help: 'Change compares a new value with an old one. Difference compares two values with no starting point.',
    },
    { id: 'from', label: 'Starting value', type: 'number', default: 1850, half: true, showIf: { mode: 'change' } },
    { id: 'to', label: 'New value', type: 'number', default: 1995, half: true, showIf: { mode: 'change' } },
    { id: 'a', label: 'First value', type: 'number', default: 64, half: true, showIf: { mode: 'difference' } },
    { id: 'b', label: 'Second value', type: 'number', default: 80, half: true, showIf: { mode: 'difference' } },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    if (v.mode === 'difference') {
      const a = v.a as number;
      const b = v.b as number;
      const avg = (Math.abs(a) + Math.abs(b)) / 2;
      if (avg === 0) return { error: 'Both values are zero, so there is nothing to compare. Enter at least one non-zero value.' };
      const gap = Math.abs(a - b);
      const r = (gap / avg) * 100;
      return {
        primary: { label: 'Percent difference', value: pct(r, 4), n: r, fmt: 'pct' },
        summary: `${f(a)} and ${f(b)} differ by ${pct(r, 4)} of their average.`,
        items: [
          { label: 'Absolute difference', value: f(gap) },
          { label: 'Average of the two values', value: f(avg) },
          ...(a !== 0 ? [{ label: `Change from ${f(a)} to ${f(b)}`, value: (b > a ? '+' : '') + pct(((b - a) / Math.abs(a)) * 100, 4) }] : []),
          ...(b !== 0 ? [{ label: `Change from ${f(b)} to ${f(a)}`, value: (a > b ? '+' : '') + pct(((a - b) / Math.abs(b)) * 100, 4) }] : []),
        ],
        steps: [
          `Find the absolute difference: |${f(a)} - ${b < 0 ? `(${f(b)})` : f(b)}| = ${f(gap)}`,
          `Find the average of the two values: (${f(Math.abs(a))} + ${f(Math.abs(b))}) ÷ 2 = ${f(avg)}`,
          `Divide the difference by the average: ${f(gap)} ÷ ${f(avg)} = ${f(gap / avg)}`,
          `Multiply by 100: ${f(gap / avg)} × 100 = ${pct(r, 4)}`,
        ],
        notes: ['Percent difference gives the same answer whichever value you enter first.'],
      };
    }
    const from = v.from as number;
    const to = v.to as number;
    if (from === 0) return { error: 'The starting value cannot be zero, because dividing by zero has no answer. Use percent difference to compare the two values instead.' };
    const diff = to - from;
    const ratio = diff / Math.abs(from);
    const r = ratio * 100;
    const word = r > 0 ? 'increase' : r < 0 ? 'decrease' : 'change';
    return {
      primary: { label: `Percent ${word}`, value: (r > 0 ? '+' : '') + pct(r, 4), n: r, fmt: 'pct', tone: 'neutral' },
      summary:
        r === 0
          ? `${f(from)} and ${f(to)} are the same, so there is no change.`
          : `Going from ${f(from)} to ${f(to)} is a ${pct(Math.abs(r), 4)} ${word}.`,
      items: [
        { label: 'Difference', value: (diff > 0 ? '+' : '') + f(diff) },
        ...(from > 0 ? [{ label: 'New value as a multiple of the old', value: `${num(to / from, 4)}×` }] : []),
        ...(to !== 0 && diff !== 0
          ? [{ label: 'Change needed to get back', value: (from > to ? '+' : '') + pct(((from - to) / Math.abs(to)) * 100, 4), hint: `From ${f(to)} back to ${f(from)}` }]
          : []),
        ...(Math.abs(from) + Math.abs(to) > 0
          ? [{ label: 'Percent difference', value: pct((Math.abs(diff) / ((Math.abs(from) + Math.abs(to)) / 2)) * 100, 4), hint: 'Relative to the average of both values' }]
          : []),
      ],
      chart: from > 0 && to > 0 ? { type: 'bars', bars: [{ label: 'Starting value', value: from, display: f(from) }, { label: 'New value', value: to, display: f(to) }] } : undefined,
      chartTitle: 'Before and after',
      steps: [
        `Subtract the starting value from the new value: ${f(to)} - ${from < 0 ? `(${f(from)})` : f(from)} = ${f(diff)}`,
        `Divide by the ${from < 0 ? 'absolute value of the starting value' : 'starting value'}: ${f(diff)} ÷ ${f(Math.abs(from))} = ${f(ratio)}`,
        `Multiply by 100 to get a percent: ${f(ratio)} × 100 = ${pct(r, 4)}`,
        r > 0 ? 'The result is positive, so it is an increase.' : r < 0 ? 'The result is negative, so it is a decrease.' : 'The result is zero, so nothing changed.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'percentage-change-calculator',
  name: 'Percentage Change Calculator',
  category: 'math',
  title: 'Percentage Change Calculator: Increase or Decrease',
  description:
    'Find the percent increase or decrease between two numbers, or the percent difference between them. Shows the formula and every step with your values.',
  intro: 'Enter a starting value and a new value to get the percent increase or decrease. Switch to percent difference when neither number is the starting point.',
  aliases: ['percent change', 'percent increase', 'percent decrease', 'percent difference', 'percentage increase', 'percentage difference', 'growth rate'],
  formula: 'Percent change      = (new − old) ÷ |old| × 100\nPercent difference  = |a − b| ÷ ((a + b) ÷ 2) × 100',
  sections: [
    {
      heading: 'How to calculate percent change',
      html: `<p>Percent change measures how far a number moved relative to where it started.</p>
<ol>
<li>Subtract the starting value from the new value.</li>
<li>Divide the result by the starting value.</li>
<li>Multiply by 100.</li>
</ol>
<p>A positive answer is a percent increase. A negative answer is a percent decrease. The starting value goes in the denominator because it is the reference point: a $10 rise matters more on a $50 item than on a $500 one.</p>`,
    },
    {
      heading: 'Worked example: a rent increase',
      html: `<p>Your rent goes from $1,850 to $1,995 a month.</p>
<ul>
<li>Difference: 1,995 − 1,850 = 145</li>
<li>Divide by the starting value: 145 ÷ 1,850 = 0.078378</li>
<li>Multiply by 100: <strong>7.8378% increase</strong></li>
</ul>
<p>To get back from $1,995 to $1,850 the rent would need to fall by 7.2682%, not 7.8378%. The base changed, so the percentage changed.</p>`,
    },
    {
      heading: 'Percent change vs. percent difference',
      html: `<p>Use <strong>percent change</strong> when there is a clear before and after: last year’s sales and this year’s, an old price and a new price, your weight in January and in June.</p>
<p>Use <strong>percent difference</strong> when the two numbers are peers and neither is the starting point: the prices at two stores, the heights of two people, two lab measurements of the same sample. It divides the gap by the average of the two values, so the answer is the same in either order. For 64 and 80 the gap is 16, the average is 72, and the percent difference is 22.2222%.</p>`,
    },
    {
      heading: 'Common mistakes',
      html: `<ul>
<li><strong>Dividing by the new value.</strong> The starting value is always the denominator for percent change.</li>
<li><strong>Adding percentages.</strong> A 10% rise followed by a 10% fall leaves you 1% below where you started, because the second 10% is taken from a larger number.</li>
<li><strong>Confusing percent with percentage points.</strong> A rate that moves from 4% to 5% rose by one percentage point, which is a 25% increase.</li>
<li><strong>Starting from zero.</strong> Percent change from zero has no answer, because you cannot divide by zero.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'What is the formula for percent change?', a: 'Percent change = (new value − old value) ÷ old value × 100. From 1,850 to 1,995 that is 145 ÷ 1,850 × 100 = 7.84%.' },
    { q: 'How do I calculate percent decrease?', a: 'Use the same formula. When the new value is smaller, the answer comes out negative, which means a decrease. From 80 to 60: (60 − 80) ÷ 80 × 100 = −25%, a 25% decrease.' },
    { q: 'Can percent change be more than 100%?', a: 'Yes. Anything that more than doubles has increased by more than 100%. Going from 50 to 150 is a 200% increase. A decrease cannot exceed 100% for positive numbers, because a 100% decrease reaches zero.' },
    { q: 'What is the difference between percent change and percent difference?', a: 'Percent change divides by the starting value and has a direction. Percent difference divides by the average of the two values and has no direction, so it is used when neither number came first.' },
    { q: 'How do I calculate percent change with negative numbers?', a: 'Divide by the absolute value of the starting number. From −20 to −10: (−10 − (−20)) ÷ 20 × 100 = +50%. Results that cross zero are hard to interpret, so state the raw difference as well.' },
    { q: 'How do I find the new value after a percent change?', a: 'Multiply the starting value by 1 plus the change as a decimal. 1,850 increased by 7.84% is 1,850 × 1.0784 = 1,995. The <a href="/percentage-calculator/">percentage calculator</a> has a mode for this.' },
  ],
  related: ['percentage-calculator', 'percent-error-calculator', 'discount-calculator', 'pay-raise-calculator', 'inflation-calculator', 'roi-calculator'],
  updated: '2026-12-30',
};
