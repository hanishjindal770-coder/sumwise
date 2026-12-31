import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, plural, usd0 } from '../lib/format';

const TABLE_RATES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 18, 20, 24];
const exactYears = (ratePct: number) => Math.log(2) / Math.log(1 + ratePct / 100);

function ym(years: number): string {
  const totalMonths = Math.round(years * 12);
  const y = Math.floor(totalMonths / 12);
  const m = totalMonths % 12;
  if (y === 0) return plural(m, 'month');
  return m === 0 ? plural(y, 'year') : `${plural(y, 'year')}, ${plural(m, 'month')}`;
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Find',
      type: 'select',
      segmented: true,
      default: 'years',
      options: [
        { value: 'years', label: 'Years to double' },
        { value: 'rate', label: 'Rate needed to double' },
      ],
    },
    { id: 'rate', label: 'Annual rate of return', type: 'number', default: 7, min: 0.01, max: 100, suffix: '%', showIf: { mode: 'years' }, help: 'Compounded once a year.' },
    { id: 'years', label: 'Years to double', type: 'number', default: 10, min: 0.5, max: 200, suffix: 'years', showIf: { mode: 'rate' } },
    { id: 'amount', label: 'Starting amount', type: 'number', default: 10000, min: 0, max: 1000000000000, prefix: '$', optional: true, help: 'Optional. Shows the doubling schedule in dollars.' },
  ],
  compute(v) {
    const table = {
      title: 'Doubling time by rate',
      columns: ['Annual rate', 'Rule of 72', 'Exact years', 'Difference'],
      rows: TABLE_RATES.map((r) => {
        const est = 72 / r;
        const ex = exactYears(r);
        return [pct(r), `${num(est, 2)} years`, `${num(ex, 2)} years`, `${est - ex >= 0 ? '+' : '−'}${num(Math.abs(est - ex), 2)}`];
      }),
      note: 'Exact years use annual compounding: ln(2) ÷ ln(1 + rate). The rule of 72 is closest between about 6% and 10%.',
    };

    if (v.mode === 'rate') {
      const est = 72 / v.years;
      const exact = (Math.pow(2, 1 / v.years) - 1) * 100;
      return {
        primary: { label: 'Rate needed to double', value: pct(exact, 2), n: exact, fmt: 'pct', sub: `Exact, for ${plural(v.years, 'year')}. Rule of 72 estimate: ${pct(est, 2)}` },
        summary: `To double your money in ${plural(v.years, 'year')} you need about ${pct(exact, 2)} a year compounded annually. The rule of 72 estimates ${pct(est, 2)}.`,
        items: [
          { label: 'Rule of 72 estimate', value: pct(est, 2), hint: `72 ÷ ${num(v.years, 2)}` },
          { label: 'Exact rate', value: pct(exact, 3), hint: '2^(1 ÷ years) − 1' },
          { label: 'Rate to triple in the same time', value: pct((Math.pow(3, 1 / v.years) - 1) * 100, 2) },
          ...(v.amount > 0 ? [{ label: `${usd0(v.amount)} becomes`, value: usd0(v.amount * 2), hint: `After ${plural(v.years, 'year')} at ${pct(exact, 2)}` }] : []),
        ],
        table,
        steps: [
          `Rule of 72: rate ≈ 72 ÷ years = 72 ÷ ${num(v.years, 2)} = ${pct(est, 2)}`,
          `Exact: rate = 2^(1 ÷ years) − 1 = 2^(1 ÷ ${num(v.years, 2)}) − 1 = ${num(Math.pow(2, 1 / v.years), 6)} − 1 = ${pct(exact, 3)}`,
          `Check: (1 + ${num(exact / 100, 6)})^${num(v.years, 2)} = ${num(Math.pow(1 + exact / 100, v.years), 4)}`,
        ],
      };
    }

    const est = 72 / v.rate;
    const exact = exactYears(v.rate);
    const cont = (Math.log(2) / (v.rate / 100));
    const triple = Math.log(3) / Math.log(1 + v.rate / 100);
    const quad = exact * 2;
    const diff = est - exact;
    const doublings = [1, 2, 3, 4, 5].filter((k) => exact * k <= 150);
    return {
      primary: { label: 'Years to double', value: `${num(exact, 2)} years`, n: exact, sub: `Exact. Rule of 72 estimate: ${num(est, 2)} years` },
      summary: `At ${pct(v.rate)} a year, money doubles in about ${ym(exact)}. The rule of 72 estimates ${num(est, 2)} years, ${Math.abs(diff) < 0.005 ? 'which matches the exact figure' : `${num(Math.abs(diff), 2)} years ${diff > 0 ? 'longer' : 'shorter'} than the exact figure`}.`,
      items: [
        { label: 'Rule of 72 estimate', value: `${num(est, 2)} years`, hint: `72 ÷ ${num(v.rate, 2)}` },
        { label: 'Exact doubling time', value: ym(exact), hint: 'ln(2) ÷ ln(1 + rate), annual compounding' },
        { label: 'Years to triple', value: `${num(triple, 2)} years`, hint: `Rule of 114 estimate: ${num(114 / v.rate, 2)}` },
        { label: 'Years to quadruple', value: `${num(quad, 2)} years`, hint: `Two doublings. Rule of 144 estimate: ${num(144 / v.rate, 2)}` },
        { label: 'With continuous compounding', value: `${num(cont, 2)} years`, hint: `69.3 ÷ ${num(v.rate, 2)}` },
      ],
      chart:
        v.amount > 0 && doublings.length >= 2
          ? {
              type: 'bars',
              format: 'usd0',
              bars: [{ label: 'Today', value: v.amount }, ...doublings.map((k) => ({ label: `${num(exact * k, 1)} yrs`, value: v.amount * Math.pow(2, k) }))],
            }
          : undefined,
      chartTitle: `${usd0(v.amount)} doubling at ${pct(v.rate)}`,
      table,
      steps: [
        `Rule of 72: years ≈ 72 ÷ rate = 72 ÷ ${num(v.rate, 2)} = ${num(est, 2)}`,
        `Exact: years = ln(2) ÷ ln(1 + r) = 0.693147 ÷ ln(${num(1 + v.rate / 100, 4)}) = 0.693147 ÷ ${num(Math.log(1 + v.rate / 100), 6)} = ${num(exact, 2)}`,
        `Difference = ${num(est, 3)} − ${num(exact, 3)} = ${diff < 0 ? '−' : ''}${num(Math.abs(diff), 3)} years`,
        ...(v.amount > 0 ? [`${usd0(v.amount)} → ${usd0(v.amount * 2)} after ${num(exact, 1)} years → ${usd0(v.amount * 4)} after ${num(exact * 2, 1)} years`] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'rule-of-72-calculator',
  name: 'Rule of 72 Calculator',
  category: 'investing',
  title: 'Rule of 72 Calculator: How Long to Double Your Money',
  description:
    'Use the rule of 72 to estimate how many years it takes to double your money at any rate, compare it with the exact answer, or find the rate needed to double.',
  intro: 'Estimate how long money takes to double at a given rate of return, see the exact answer next to the shortcut, or find the rate needed to double in a set time.',
  aliases: ['doubling time calculator', 'how long to double money', 'rule of 70', 'rule of 69', 'double your money', 'rule of 114'],
  formula: 'Rule of 72:  years ≈ 72 ÷ rate\nExact:       years = ln(2) ÷ ln(1 + rate ÷ 100)\n\nRate needed: rate ≈ 72 ÷ years\nExact:       rate = (2^(1 ÷ years) − 1) × 100',
  sections: [
    {
      heading: 'What the rule of 72 is',
      html: `<p>The rule of 72 is a mental shortcut for compound growth. Divide 72 by the yearly rate of return, as a whole number, and the answer is roughly the number of years it takes for money to double.</p>
<ul>
<li>At 6%, 72 ÷ 6 = 12 years.</li>
<li>At 9%, 72 ÷ 9 = 8 years.</li>
<li>At 3%, 72 ÷ 3 = 24 years.</li>
</ul>
<p>It works in reverse as well. To double your money in 10 years you need about 72 ÷ 10 = 7.2% a year.</p>
<p>The rule assumes a fixed rate, compounding once a year, and no money added or withdrawn.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>An investment grows 7% a year.</p>
<ul>
<li>Rule of 72: 72 ÷ 7 = <strong>10.29 years</strong></li>
<li>Exact: ln(2) ÷ ln(1.07) = 0.693147 ÷ 0.067659 = <strong>10.24 years</strong></li>
</ul>
<p>The shortcut is off by 0.04 years, about two weeks. Starting with $10,000, you would have $20,000 after about 10.2 years, $40,000 after 20.5 years and $80,000 after 30.7 years. Each doubling takes the same time, which is why the later years of a long investment add the most dollars.</p>`,
    },
    {
      heading: 'Why 72, and how accurate it is',
      html: `<p>The exact doubling time is ln(2) ÷ ln(1 + r). Because ln(2) is 0.693, the mathematically natural number is 69.3, and that is the right figure for continuous compounding. For annual compounding at ordinary rates the correct numerator is a little higher. 72 is used because it is close and divides evenly by 2, 3, 4, 6, 8, 9 and 12.</p>
<table>
<tr><th>Rate</th><th>Rule of 72</th><th>Exact</th></tr>
<tr><td>2%</td><td>36.00 years</td><td>35.00 years</td></tr>
<tr><td>4%</td><td>18.00 years</td><td>17.67 years</td></tr>
<tr><td>8%</td><td>9.00 years</td><td>9.01 years</td></tr>
<tr><td>12%</td><td>6.00 years</td><td>6.12 years</td></tr>
<tr><td>20%</td><td>3.60 years</td><td>3.80 years</td></tr>
</table>
<p>The rule is almost exact near 8%. It slightly overstates the time at low rates and understates it at high rates. Some people use 70 for low rates and for daily or continuous compounding.</p>`,
    },
    {
      heading: 'Other uses of the rule',
      html: `<ul>
<li><strong>Inflation.</strong> At 3% inflation, prices double in about 24 years, so the buying power of cash halves. See the <a href="/inflation-calculator/">inflation calculator</a>.</li>
<li><strong>Debt.</strong> A credit card balance at 24% APR with no payments doubles in about 3 years.</li>
<li><strong>Economic growth.</strong> An economy or a salary growing 2% a year doubles in about 36 years.</li>
<li><strong>Tripling and quadrupling.</strong> Use 114 to estimate the time to triple and 144 to quadruple.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'What is the rule of 72 formula?',
      a: 'Years to double ≈ 72 ÷ annual rate of return. At 8% a year, money doubles in about 72 ÷ 8 = 9 years.',
    },
    {
      q: 'How long does it take to double money at 7%?',
      a: 'About 10.2 years with annual compounding. The rule of 72 gives 10.3 years and the exact formula gives 10.24 years.',
    },
    {
      q: 'What interest rate do I need to double my money in 5 years?',
      a: 'The rule of 72 says 72 ÷ 5 = 14.4% a year. The exact rate is 2^(1/5) − 1 = 14.87% a year.',
    },
    {
      q: 'Is the rule of 72 accurate?',
      a: 'It is within about 0.2 years for rates between 5% and 20%, and nearly exact around 8%. Outside that range the error grows, so use the exact figure shown by the calculator.',
    },
    {
      q: 'What is the difference between the rule of 72, 70 and 69?',
      a: 'They are the same shortcut with different numerators. 69.3 is exact for continuous compounding, 70 suits low rates and daily compounding, and 72 suits annual compounding at typical investment rates.',
    },
    {
      q: 'Does the rule of 72 work with monthly contributions?',
      a: 'No. It only describes a single amount left to grow. For regular deposits use the <a href="/compound-interest-calculator/">compound interest calculator</a>.',
    },
  ],
  related: ['compound-interest-calculator', 'investment-calculator', 'future-value-calculator', 'apy-calculator', 'inflation-calculator', 'log-calculator'],
  updated: '2026-12-30',
};
