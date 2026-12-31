import type { CalcLogic, CalcPage } from '../lib/types';
import { futureValue } from '../lib/finance';
import { num, pct, plural, usd, usd0 } from '../lib/format';

const FREQ: Record<string, { n: number; adverb: string; period: string }> = {
  '1': { n: 1, adverb: 'annually', period: 'year' },
  '2': { n: 2, adverb: 'semiannually', period: 'half-year' },
  '4': { n: 4, adverb: 'quarterly', period: 'quarter' },
  '12': { n: 12, adverb: 'monthly', period: 'month' },
  '365': { n: 365, adverb: 'daily', period: 'day' },
};

export const calc: CalcLogic = {
  fields: [
    { id: 'pv', label: 'Present value', type: 'number', default: 10000, min: 0, max: 1000000000000, prefix: '$', optional: true, half: true, help: 'The amount you have now.' },
    { id: 'pmt', label: 'Deposit each period', type: 'number', default: 100, min: 0, max: 1000000000, prefix: '$', optional: true, half: true, help: 'Optional. One deposit per compounding period.' },
    { id: 'rate', label: 'Annual interest rate', type: 'number', default: 6, min: -50, max: 100, suffix: '%', half: true },
    { id: 'years', label: 'Number of years', type: 'number', default: 10, min: 0.1, max: 100, suffix: 'years', half: true },
    {
      id: 'compound',
      label: 'Periods (compounding and deposits)',
      type: 'select',
      default: '12',
      half: true,
      options: [
        { value: '1', label: 'Annual' },
        { value: '2', label: 'Semiannual' },
        { value: '4', label: 'Quarterly' },
        { value: '12', label: 'Monthly' },
        { value: '365', label: 'Daily' },
      ],
    },
    {
      id: 'timing',
      label: 'Deposits made at',
      type: 'select',
      segmented: true,
      default: 'end',
      half: true,
      options: [
        { value: 'end', label: 'End of period' },
        { value: 'start', label: 'Start of period' },
      ],
    },
  ],
  compute(v) {
    if (v.pv <= 0 && v.pmt <= 0) return { error: 'Enter a present value or a deposit greater than zero.' };
    const f = FREQ[v.compound] ?? FREQ['12'];
    const atStart = v.timing === 'start';
    const n = Math.round(v.years * f.n);
    if (n < 1) return { error: `Enter a time of at least one ${f.period}.` };
    const i = v.rate / 100 / f.n;
    if (i <= -1) return { error: 'The rate per period cannot be −100% or lower. Enter a higher rate.' };
    const fv = futureValue(v.pv, v.pmt, v.rate, n / f.n, f.n, atStart);
    const growth = Math.pow(1 + i, n);
    if (!(fv < 1e15)) return { error: 'The result is too large to display. Enter a lower rate, a smaller amount or fewer years.' };
    const fvLump = v.pv * growth;
    const fvDeposits = fv - fvLump;
    const paidIn = v.pv + v.pmt * n;
    const interest = fv - paidIn;
    const eff = (Math.pow(1 + i, f.n) - 1) * 100;

    // Yearly milestones (plus the final point when the term is not a whole number of years).
    const totalYears = n / f.n;
    const marks: number[] = [];
    const yStep = totalYears <= 40 ? 1 : totalYears <= 80 ? 2 : 5;
    for (let y = yStep; y < totalYears - 1e-9; y += yStep) marks.push(y);
    marks.push(totalYears);
    const at = (y: number) => {
      const k = Math.round(y * f.n);
      return { fv: futureValue(v.pv, v.pmt, v.rate, k / f.n, f.n, atStart), paid: v.pv + v.pmt * k };
    };
    const points = marks.map((y) => ({ y, ...at(y) }));

    const steps = [
      `Rate per period i = ${pct(v.rate, 4)} ÷ ${f.n} = ${num(i * 100, 6)}%   |   Periods n = ${num(v.years, 3)} × ${f.n} = ${num(n)}${Math.abs(v.years * f.n - n) > 1e-9 ? ' (rounded to whole periods)' : ''}`,
      `Growth factor (1 + i)^n = ${num(1 + i, 8)}^${n} = ${num(growth, 6)}`,
      `Present value grows to ${usd(v.pv)} × ${num(growth, 6)} = ${usd(fvLump)}`,
    ];
    if (v.pmt > 0) {
      steps.push(
        i !== 0
          ? `Deposits grow to ${usd(v.pmt)} × ((1 + i)^n − 1) ÷ i${atStart ? ' × (1 + i)' : ''} = ${usd(v.pmt)} × ${num((fvDeposits / v.pmt) as number, 5)} = ${usd(fvDeposits)}`
          : `Deposits add ${usd(v.pmt)} × ${num(n)} = ${usd(fvDeposits)}`,
      );
    }
    steps.push(`Future value = ${usd(fvLump)} + ${usd(fvDeposits)} = ${usd(fv)}`);

    return {
      primary: { label: 'Future value', value: usd(fv), n: fv, fmt: 'usd', sub: `After ${plural(num2(totalYears), 'year')} at ${pct(v.rate, 3)} compounded ${f.adverb}` },
      summary: `${usd(v.pv)} today${v.pmt > 0 ? ` plus ${usd(v.pmt)} each ${f.period}` : ''} grows to ${usd(fv)} in ${plural(num2(totalYears), 'year')} at ${pct(v.rate, 3)}.`,
      items: [
        { label: 'Total paid in', value: usd(paidIn), hint: v.pmt > 0 ? `${usd0(v.pv)} now + ${num(n)} deposits of ${usd(v.pmt)}` : 'Present value only' },
        { label: interest >= 0 ? 'Interest earned' : 'Value lost', value: usd(Math.abs(interest)), tone: interest >= 0 ? 'good' : 'bad' },
        { label: 'Growth factor', value: `${num(growth, 4)}×`, hint: 'What $1 of present value becomes' },
        { label: 'Effective annual rate', value: pct(eff, 3) },
        { label: 'Number of periods', value: num(n), hint: `${num(f.n)} per year` },
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...points.map((p) => `Yr ${num(p.y, 1)}`)],
        series: [
          { label: 'Future value', values: [v.pv, ...points.map((p) => p.fv)] },
          { label: 'Paid in', values: [v.pv, ...points.map((p) => p.paid)] },
        ],
      },
      chartTitle: 'Value over time',
      table: {
        title: 'Future value by year',
        columns: ['Year', 'Paid in', 'Interest to date', 'Future value'],
        rows: points.map((p) => [num(p.y, 2), usd(p.paid), usd(p.fv - p.paid), usd(p.fv)]),
      },
      steps,
    };
  },
  whatIf: [
    { label: 'Rate 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: v.rate - 1 }) },
    { label: '5 more years', change: (v) => ({ ...v, years: Math.min(v.years + 5, 100) }) },
    { label: 'No periodic deposits', change: (v) => ({ ...v, pmt: 0 }) },
  ],
};

function num2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const page: CalcPage = {
  slug: 'future-value-calculator',
  name: 'Future Value Calculator',
  category: 'investing',
  title: 'Future Value Calculator: FV of a Lump Sum or Annuity',
  description:
    'Calculate the future value of a lump sum, a series of regular deposits, or both. Choose the rate, years and compounding and see the full working and a yearly table.',
  intro: 'Find what money you have today, with or without regular deposits, will be worth at a future date for a given interest rate and compounding schedule.',
  aliases: ['fv calculator', 'future value of annuity', 'future value formula', 'time value of money', 'tvm calculator', 'fv of lump sum'],
  formula:
    'FV = PV × (1 + i)^n + PMT × ((1 + i)^n − 1) ÷ i\n\nFor deposits at the start of each period, multiply the PMT term by (1 + i).\n\nPV = present value\nPMT = deposit each period\ni = annual rate ÷ periods per year\nn = years × periods per year',
  sections: [
    {
      heading: 'What future value means',
      html: `<p>Future value (FV) is what a sum of money will grow to at a given interest rate over a given time. It is one half of the time value of money: a dollar today is worth more than a dollar later, because today’s dollar can earn interest in between.</p>
<p>The formula has two parts. The first grows the money you already have. The second adds up a series of equal deposits, each of which earns interest for a different length of time. A series of equal payments is called an <strong>annuity</strong>. Payments at the end of each period make an ordinary annuity. Payments at the start make an annuity due, which is worth slightly more because every deposit earns one extra period of interest.</p>`,
    },
    {
      heading: 'How to use the future value calculator',
      html: `<ol>
<li><strong>Present value.</strong> The lump sum you start with. Enter 0 if there is none.</li>
<li><strong>Deposit each period.</strong> An equal amount added every period. Leave at 0 for a lump sum only.</li>
<li><strong>Annual interest rate and years.</strong> The nominal yearly rate and the length of time.</li>
<li><strong>Periods.</strong> How often interest compounds. Deposits follow the same schedule, so choosing monthly means monthly compounding and one deposit a month.</li>
<li><strong>Timing.</strong> Whether deposits happen at the end or the start of each period.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You have $10,000 and add $100 at the end of each month for 10 years at 6% compounded monthly.</p>
<ul>
<li>i = 6% ÷ 12 = 0.5% per month. n = 10 × 12 = 120 periods.</li>
<li>Growth factor = 1.005^120 = 1.819397</li>
<li>Lump sum: 10,000 × 1.819397 = <strong>$18,193.97</strong></li>
<li>Deposits: 100 × (1.819397 − 1) ÷ 0.005 = 100 × 163.8793 = <strong>$16,387.93</strong></li>
<li>Future value = <strong>$34,581.90</strong></li>
</ul>
<p>You paid in $22,000 in total, so $12,581.90 is interest. With deposits at the start of each month instead, the deposit portion is multiplied by 1.005 and the future value rises to $34,663.84.</p>`,
    },
    {
      heading: 'Future value of $1',
      html: `<p>Growth factors for a single sum with annual compounding. Multiply by your present value.</p>
<table>
<tr><th>Years</th><th>3%</th><th>5%</th><th>7%</th><th>10%</th></tr>
<tr><td>5</td><td>1.1593</td><td>1.2763</td><td>1.4026</td><td>1.6105</td></tr>
<tr><td>10</td><td>1.3439</td><td>1.6289</td><td>1.9672</td><td>2.5937</td></tr>
<tr><td>20</td><td>1.8061</td><td>2.6533</td><td>3.8697</td><td>6.7275</td></tr>
<tr><td>30</td><td>2.4273</td><td>4.3219</td><td>7.6123</td><td>17.4494</td></tr>
</table>
<p>To go the other way and find what a future amount is worth today, use the <a href="/present-value-calculator/">present value calculator</a>.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is the future value formula?',
      a: 'For a single sum, FV = PV × (1 + i)^n, where i is the rate per period and n the number of periods. $1,000 at 5% a year for 10 years is 1,000 × 1.05^10 = $1,628.89.',
    },
    {
      q: 'How do I calculate the future value of an annuity?',
      a: 'FV = PMT × ((1 + i)^n − 1) ÷ i for payments at the end of each period. $200 a month for 5 years at 6% compounded monthly is 200 × (1.005^60 − 1) ÷ 0.005 = $13,954.01.',
    },
    {
      q: 'What is the difference between future value and present value?',
      a: 'Future value moves money forward in time by adding interest. Present value moves it backward by removing interest. At 5%, $1,000 today has a future value of $1,628.89 in 10 years, and $1,628.89 due in 10 years has a present value of $1,000.',
    },
    {
      q: 'What is an annuity due?',
      a: 'A series of equal payments made at the start of each period, such as rent. Its future value equals the ordinary annuity value multiplied by (1 + i), because each payment earns interest for one more period.',
    },
    {
      q: 'Does compounding frequency change future value?',
      a: 'Yes, slightly. $10,000 at 6% for 10 years grows to $17,908.48 with annual compounding and $18,193.97 with monthly compounding. The <a href="/apy-calculator/">APY calculator</a> shows the effective rate for each schedule.',
    },
  ],
  related: ['present-value-calculator', 'compound-interest-calculator', 'investment-calculator', 'savings-calculator', 'apy-calculator', 'rule-of-72-calculator'],
  updated: '2026-12-30',
};
