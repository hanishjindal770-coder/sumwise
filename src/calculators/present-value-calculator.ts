import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { num, pct, plural, usd } from '../lib/format';

const FREQ: Record<string, { n: number; adverb: string; period: string }> = {
  '1': { n: 1, adverb: 'annually', period: 'year' },
  '2': { n: 2, adverb: 'semiannually', period: 'half-year' },
  '4': { n: 4, adverb: 'quarterly', period: 'quarter' },
  '12': { n: 12, adverb: 'monthly', period: 'month' },
  '365': { n: 365, adverb: 'daily', period: 'day' },
};

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Present value of',
      type: 'select',
      segmented: true,
      default: 'lump',
      options: [
        { value: 'lump', label: 'A single future amount' },
        { value: 'annuity', label: 'A series of payments' },
        { value: 'both', label: 'Both' },
      ],
    },
    { id: 'fv', label: 'Future amount', type: 'number', default: 10000, min: 0, max: 1000000000000, prefix: '$', half: true, showIf: { mode: ['lump', 'both'] }, help: 'Received at the end of the term.' },
    { id: 'pmt', label: 'Payment each period', type: 'number', default: 500, min: 0, max: 1000000000, prefix: '$', half: true, showIf: { mode: ['annuity', 'both'] } },
    { id: 'rate', label: 'Discount rate', type: 'number', default: 5, min: 0, max: 100, suffix: '% / year', half: true, help: 'The yearly return you could earn elsewhere.' },
    { id: 'years', label: 'Number of years', type: 'number', default: 10, min: 0.1, max: 100, suffix: 'years', half: true },
    {
      id: 'compound',
      label: 'Periods (compounding and payments)',
      type: 'select',
      default: '1',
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
      label: 'Payments made at',
      type: 'select',
      segmented: true,
      default: 'end',
      half: true,
      showIf: { mode: ['annuity', 'both'] },
      options: [
        { value: 'end', label: 'End of period' },
        { value: 'start', label: 'Start of period' },
      ],
    },
  ],
  compute(v) {
    const f = FREQ[v.compound] ?? FREQ['1'];
    const useLump = v.mode !== 'annuity';
    const useAnn = v.mode !== 'lump';
    const fvAmt = useLump ? v.fv : 0;
    const pmt = useAnn ? v.pmt : 0;
    if (fvAmt <= 0 && pmt <= 0) return { error: useAnn && !useLump ? 'Enter a payment greater than zero.' : 'Enter a future amount greater than zero.' };
    const n = Math.round(v.years * f.n);
    if (n < 1) return { error: `Enter a time of at least one ${f.period}.` };
    const i = v.rate / 100 / f.n;
    const atStart = v.timing === 'start';
    const disc = Math.pow(1 + i, -n);
    const pvLump = fvAmt * disc;
    const annFactor = (i === 0 ? n : (1 - disc) / i) * (atStart ? 1 + i : 1);
    const pvAnn = pmt * annFactor;
    const pv = pvLump + pvAnn;
    const nominal = fvAmt + pmt * n;
    const discount = nominal - pv;
    const totalYears = n / f.n;
    const yrs = plural(Math.round(totalYears * 100) / 100, 'year');

    const items: ResultItem[] = [];
    if (useLump && useAnn) {
      items.push({ label: 'PV of the future amount', value: usd(pvLump) }, { label: 'PV of the payments', value: usd(pvAnn), hint: `${num(n)} payments of ${usd(pmt)}` });
    }
    items.push(
      { label: 'Total to be received', value: usd(nominal), hint: 'Not discounted' },
      { label: 'Discount for time', value: usd(discount), hint: `${pct(nominal > 0 ? (discount / nominal) * 100 : 0, 1)} of the total` },
    );
    if (useLump) items.push({ label: 'Discount factor', value: num(disc, 6), hint: `PV of $1 due in ${yrs}` });
    if (useAnn) items.push({ label: 'Annuity factor', value: num(annFactor, 5), hint: `PV of $1 per ${f.period} for ${num(n)} periods` });
    items.push({ label: 'Rate per period', value: `${num(i * 100, 5)}%`, hint: `${num(n)} periods` });

    const steps = [`Rate per period i = ${pct(v.rate, 4)} ÷ ${f.n} = ${num(i * 100, 6)}%   |   Periods n = ${num(v.years, 3)} × ${f.n} = ${num(n)}${Math.abs(v.years * f.n - n) > 1e-9 ? ' (rounded to whole periods)' : ''}`];
    if (useLump) steps.push(`PV of future amount = FV ÷ (1 + i)^n = ${usd(fvAmt)} ÷ ${num(1 + i, 8)}^${n} = ${usd(fvAmt)} × ${num(disc, 6)} = ${usd(pvLump)}`);
    if (useAnn) {
      steps.push(
        i === 0
          ? `PV of payments = ${usd(pmt)} × ${num(n)} = ${usd(pvAnn)} (no discounting at 0%)`
          : `PV of payments = PMT × (1 − (1 + i)^−n) ÷ i${atStart ? ' × (1 + i)' : ''} = ${usd(pmt)} × ${num(annFactor, 5)} = ${usd(pvAnn)}`,
      );
    }
    if (useLump && useAnn) steps.push(`Present value = ${usd(pvLump)} + ${usd(pvAnn)} = ${usd(pv)}`);
    steps.push(`Check: ${usd(pv)} invested today at ${pct(v.rate, 3)} compounded ${f.adverb} ${useAnn ? 'funds every payment' + (useLump ? ' and the final amount' : '') : `grows to ${usd(fvAmt)}`} over ${yrs}`);

    // How the present value changes with the discount rate.
    const pvAt = (ratePct: number) => {
      const j = ratePct / 100 / f.n;
      const d = Math.pow(1 + j, -n);
      return fvAmt * d + pmt * (j === 0 ? n : (1 - d) / j) * (atStart ? 1 + j : 1);
    };
    const rates = Array.from(new Set([0, 2, 4, 6, 8, 10, 12, v.rate])).sort((a, b) => a - b);

    return {
      primary: { label: 'Present value', value: usd(pv), n: pv, fmt: 'usd', sub: `Discounted at ${pct(v.rate, 3)} for ${yrs}` },
      summary:
        useAnn && !useLump
          ? `${num(n)} payments of ${usd(pmt)} are worth ${usd(pv)} today at a ${pct(v.rate, 3)} discount rate.`
          : useAnn
            ? `${usd(fvAmt)} in ${yrs} plus ${num(n)} payments of ${usd(pmt)} are together worth ${usd(pv)} today at a ${pct(v.rate, 3)} discount rate.`
            : `${usd(fvAmt)} received in ${yrs} is worth ${usd(pv)} today at a ${pct(v.rate, 3)} discount rate.`,
      items,
      chart: {
        type: 'bars',
        format: 'usd',
        bars: [
          { label: 'Present value', value: pv },
          { label: 'Discount for time', value: discount },
          { label: 'Total to be received', value: nominal },
        ],
      },
      chartTitle: 'Present value vs. the amount received later',
      table: {
        title: 'Present value at other discount rates',
        columns: ['Discount rate', 'Present value', 'Discount for time'],
        rows: rates.map((r) => [pct(r, 3) + (r === v.rate ? ' (yours)' : ''), usd(pvAt(r)), usd(nominal - pvAt(r))]),
        note: 'A higher discount rate lowers the present value.',
      },
      steps,
    };
  },
  whatIf: [
    { label: 'Discount rate 2 points higher', change: (v) => ({ ...v, rate: v.rate + 2 }) },
    { label: 'Discount rate 2 points lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 2, 0) }) },
    { label: '5 years longer', change: (v) => ({ ...v, years: Math.min(v.years + 5, 100) }) },
  ],
};

export const page: CalcPage = {
  slug: 'present-value-calculator',
  name: 'Present Value Calculator',
  category: 'investing',
  title: 'Present Value Calculator: PV of a Lump Sum or Annuity',
  description:
    'Calculate the present value of a future lump sum, a series of payments, or both. Enter the discount rate and years to see what future money is worth today.',
  intro: 'Find what a future payment or a stream of regular payments is worth in today’s dollars at a given discount rate.',
  aliases: ['pv calculator', 'present value of annuity', 'discounted value', 'time value of money', 'present value formula', 'discount factor'],
  formula:
    'Lump sum:  PV = FV ÷ (1 + i)^n\nAnnuity:   PV = PMT × (1 − (1 + i)^−n) ÷ i\n\nFor payments at the start of each period, multiply the annuity result by (1 + i).\n\nFV = future amount, PMT = payment each period\ni = annual discount rate ÷ periods per year\nn = years × periods per year',
  sections: [
    {
      heading: 'What present value means',
      html: `<p>Present value (PV) is the amount you would need today to end up with a given amount later, if today’s money earns a given rate in the meantime. It answers questions such as "is $10,000 in ten years better than $6,500 now?" by putting both on the same footing.</p>
<p>The rate used is called the <strong>discount rate</strong>. It stands for what you could earn on the money elsewhere at similar risk: a savings APY for a safe, short-term comparison, or an expected investment return for a long-term one. The choice is a judgment, and the answer is sensitive to it, so the calculator also shows the result at several other rates.</p>`,
    },
    {
      heading: 'How to use the present value calculator',
      html: `<ol>
<li><strong>Choose what you are valuing.</strong> A single future amount, a series of equal payments (an annuity), or both together, such as a bond that pays coupons and then its face value.</li>
<li><strong>Enter the future amount or the payment.</strong></li>
<li><strong>Enter the discount rate and the number of years.</strong></li>
<li><strong>Pick the period.</strong> Compounding and payments share the same schedule: monthly means monthly discounting and one payment a month.</li>
<li><strong>Payment timing.</strong> End of period is an ordinary annuity. Start of period is an annuity due, as with rent or lease payments.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You are promised $10,000 ten years from now. You could earn 5% a year elsewhere.</p>
<ul>
<li>Discount factor = 1 ÷ 1.05^10 = 0.613913</li>
<li>PV = 10,000 × 0.613913 = <strong>$6,139.13</strong></li>
</ul>
<p>So $6,139.13 invested today at 5% would grow to exactly $10,000 in ten years. An offer of more than that today is the better deal at this rate; an offer of less is worse.</p>
<p>For a series: $500 at the end of each year for 10 years at 5% has an annuity factor of (1 − 0.613913) ÷ 0.05 = 7.72173, so it is worth 500 × 7.72173 = <strong>$3,860.87</strong> today, compared with $5,000 in total payments.</p>`,
    },
    {
      heading: 'Present value of $1',
      html: `<p>Discount factors for a single amount with annual compounding. Multiply by the future amount.</p>
<table>
<tr><th>Years</th><th>3%</th><th>5%</th><th>7%</th><th>10%</th></tr>
<tr><td>5</td><td>0.8626</td><td>0.7835</td><td>0.7130</td><td>0.6209</td></tr>
<tr><td>10</td><td>0.7441</td><td>0.6139</td><td>0.5083</td><td>0.3855</td></tr>
<tr><td>20</td><td>0.5537</td><td>0.3769</td><td>0.2584</td><td>0.1486</td></tr>
<tr><td>30</td><td>0.4120</td><td>0.2314</td><td>0.1314</td><td>0.0573</td></tr>
</table>
<p>Present value is used to compare a pension lump sum with monthly payments, to price bonds, to value a lawsuit settlement paid over time, and to judge whether a business investment is worth its cost. To move money forward in time instead, use the <a href="/future-value-calculator/">future value calculator</a>.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is the present value formula?',
      a: 'PV = FV ÷ (1 + i)^n, where FV is the future amount, i the discount rate per period and n the number of periods. $5,000 due in 3 years at 4% is 5,000 ÷ 1.04^3 = $4,444.98.',
    },
    {
      q: 'What discount rate should I use?',
      a: 'Use the return you could realistically earn on the money at similar risk. For a guaranteed payment, a Treasury or insured savings yield is a reasonable match. For riskier cash flows a higher rate applies. Check the result at two or three rates.',
    },
    {
      q: 'How do I calculate the present value of an annuity?',
      a: 'PV = PMT × (1 − (1 + i)^−n) ÷ i for payments at the end of each period. $1,000 a year for 20 years at 6% is 1,000 × 11.4699 = $11,469.92.',
    },
    {
      q: 'Why is present value less than future value?',
      a: 'Because money available now can earn a return. With any discount rate above zero, a dollar received later is worth less than a dollar today. At a 0% rate the two are equal.',
    },
    {
      q: 'What is the difference between present value and net present value?',
      a: 'Present value is today’s worth of future cash. Net present value (NPV) subtracts the upfront cost from it. If an investment costs $3,500 and its future payments have a present value of $3,860.87, the NPV is $360.87.',
    },
    {
      q: 'Is inflation the same as the discount rate?',
      a: 'No, but you can use the inflation rate as the discount rate to find the buying power of a future amount in today’s dollars. The <a href="/inflation-calculator/">inflation calculator</a> does exactly that.',
    },
  ],
  related: ['future-value-calculator', 'compound-interest-calculator', 'inflation-calculator', 'investment-calculator', 'retirement-calculator', 'loan-calculator'],
  updated: '2026-12-30',
};
