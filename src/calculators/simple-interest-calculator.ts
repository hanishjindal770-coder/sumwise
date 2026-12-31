import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, plural, usd } from '../lib/format';

const UNIT: Record<string, { perYear: number; word: string }> = {
  years: { perYear: 1, word: 'year' },
  months: { perYear: 12, word: 'month' },
  days: { perYear: 365, word: 'day' },
};

export const calc: CalcLogic = {
  fields: [
    { id: 'principal', label: 'Principal', type: 'number', default: 10000, min: 0.01, max: 1000000000, prefix: '$' },
    { id: 'rate', label: 'Annual interest rate', type: 'number', default: 6, min: 0, max: 100, suffix: '%' },
    { id: 'time', label: 'Time', type: 'number', default: 3, min: 0, max: 36500, half: true },
    {
      id: 'unit',
      label: 'Time in',
      type: 'select',
      segmented: true,
      half: true,
      default: 'years',
      options: [
        { value: 'years', label: 'Years' },
        { value: 'months', label: 'Months' },
        { value: 'days', label: 'Days' },
      ],
    },
  ],
  compute(v) {
    const u = UNIT[v.unit] ?? UNIT.years;
    const t = v.time / u.perYear;
    if (t <= 0) return { error: 'Enter a length of time greater than zero.' };
    if (t > 100) return { error: 'Enter a time of 100 years or less.' };
    const r = v.rate / 100;
    const interest = v.principal * r * t;
    const total = v.principal + interest;
    const perYear = v.principal * r;
    const compounded = v.principal * Math.pow(1 + r, t);
    const wholeYears = Math.min(Math.ceil(t), 40);
    const steps = [`Rate as a decimal r = ${num(v.rate, 4)}% ÷ 100 = ${num(r, 6)}`];
    if (v.unit !== 'years') steps.push(`Time in years t = ${plural(v.time, u.word)} ÷ ${u.perYear} = ${num(t, 5)}`);
    steps.push(
      `Interest I = P × r × t = ${usd(v.principal)} × ${num(r, 6)} × ${num(t, 5)} = ${usd(interest)}`,
      `Total A = P + I = ${usd(v.principal)} + ${usd(interest)} = ${usd(total)}`,
    );
    return {
      primary: { label: 'Interest', value: usd(interest), n: interest, fmt: 'usd', sub: `On ${usd(v.principal)} at ${pct(v.rate, 4)} for ${plural(v.time, u.word)}` },
      summary: `${usd(v.principal)} at ${pct(v.rate, 4)} simple interest earns ${usd(perYear)} a year, so after ${plural(v.time, u.word)} the total is ${usd(total)}.`,
      items: [
        { label: 'Total (principal + interest)', value: usd(total) },
        { label: 'Interest per year', value: usd(perYear) },
        { label: 'Interest per month', value: usd(perYear / 12) },
        { label: 'Interest per day', value: usd(perYear / 365), hint: '365-day year' },
        { label: 'With annual compounding instead', value: usd(compounded), hint: `${usd(Math.abs(compounded - total))} ${compounded >= total ? 'more' : 'less'} than simple interest` },
      ],
      chart: {
        type: 'donut',
        format: 'usd',
        segments: [
          { label: 'Principal', value: v.principal },
          { label: 'Interest', value: interest },
        ],
      },
      chartTitle: 'Principal and interest',
      table:
        t >= 1
          ? {
              title: 'Simple interest by year',
              columns: ['Year', 'Interest that year', 'Interest to date', 'Total'],
              rows: Array.from({ length: wholeYears }, (_, i) => {
                const end = Math.min(i + 1, t);
                const part = end - i;
                return [num(end, 2), usd(perYear * part), usd(perYear * end), usd(v.principal + perYear * end)];
              }),
              note: 'Interest is the same every full year because it is always charged on the original principal.',
            }
          : undefined,
      steps,
    };
  },
  whatIf: [
    { label: 'Rate 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: 'Twice as long', change: (v) => ({ ...v, time: v.time * 2 }) },
  ],
};

export const page: CalcPage = {
  slug: 'simple-interest-calculator',
  name: 'Simple Interest Calculator',
  category: 'investing',
  title: 'Simple Interest Calculator: I = Prt in Years, Months, Days',
  description:
    'Calculate simple interest and the total amount for any principal, rate and time in years, months or days. Shows the I = Prt working and a yearly table.',
  intro: 'Find the interest and total amount on a loan or deposit that earns simple interest, with the time entered in years, months or days.',
  aliases: ['i = prt', 'simple interest formula', 'interest calculator', 'flat interest'],
  formula: 'I = P × r × t\nA = P + I = P × (1 + r × t)\n\nI = interest\nP = principal\nr = annual rate as a decimal\nt = time in years (months ÷ 12, or days ÷ 365)\nA = total amount',
  sections: [
    {
      heading: 'How simple interest works',
      html: `<p>Simple interest is charged only on the original principal. Interest never earns interest, so the dollar amount is the same in every period. The formula has three inputs:</p>
<ul>
<li><strong>Principal (P):</strong> the amount borrowed or deposited.</li>
<li><strong>Rate (r):</strong> the yearly rate, written as a decimal. 6% is 0.06.</li>
<li><strong>Time (t):</strong> the length of time in years. Six months is 0.5 and 90 days is 90 ÷ 365 = 0.2466.</li>
</ul>
<p>Multiply the three together to get the interest. Add the principal to get the total owed or earned.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You lend $10,000 at 6% simple interest for 3 years.</p>
<ul>
<li>I = 10,000 × 0.06 × 3 = <strong>$1,800</strong></li>
<li>A = 10,000 + 1,800 = <strong>$11,800</strong></li>
</ul>
<p>That is $600 a year, $50 a month, or about $1.64 a day. With annual compounding the same deposit would reach $11,910.16, which is $110.16 more. The gap widens the longer the money sits.</p>
<p>For a short period, enter the time in days. $10,000 at 6% for 90 days earns 10,000 × 0.06 × 90 ÷ 365 = $147.95.</p>`,
    },
    {
      heading: 'Where simple interest is used',
      html: `<ul>
<li><strong>Auto loans and most personal loans.</strong> Interest accrues daily on the outstanding principal. Because the balance falls with each payment, the interest portion falls too. Use the <a href="/loan-calculator/">loan calculator</a> for a payment schedule.</li>
<li><strong>Federal student loans.</strong> Interest accrues daily using a simple daily interest formula: balance × rate ÷ 365.</li>
<li><strong>Treasury bills, notes and bonds.</strong> Coupon bonds pay a fixed interest amount on face value and do not reinvest it for you.</li>
<li><strong>Short-term loans between people or businesses</strong>, where a flat rate for a set period is easy to agree on.</li>
</ul>
<p>Savings accounts, CDs and credit cards use compound interest instead.</p>`,
    },
    {
      heading: 'Simple vs. compound interest',
      html: `<p>The two give the same result after exactly one year with annual compounding. After that, compound interest pulls ahead because each year’s interest is added to the balance.</p>
<table>
<tr><th>$10,000 at 6%</th><th>Simple</th><th>Compounded annually</th></tr>
<tr><td>1 year</td><td>$10,600</td><td>$10,600</td></tr>
<tr><td>5 years</td><td>$13,000</td><td>$13,382</td></tr>
<tr><td>10 years</td><td>$16,000</td><td>$17,908</td></tr>
<tr><td>20 years</td><td>$22,000</td><td>$32,071</td></tr>
</table>
<p>If you are borrowing, simple interest costs less. If you are saving, compound interest earns more.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is the formula for simple interest?',
      a: 'I = P × r × t. Multiply the principal by the annual rate as a decimal and by the time in years. $2,000 at 5% for 4 years is 2,000 × 0.05 × 4 = $400 in interest.',
    },
    {
      q: 'How do I calculate simple interest for months or days?',
      a: 'Convert the time to years first. Divide months by 12 and days by 365. Nine months at 8% on $5,000 is 5,000 × 0.08 × 9 ÷ 12 = $300. Some lenders divide days by 360 instead, which gives slightly more interest.',
    },
    {
      q: 'How do I find the rate or the principal from the interest?',
      a: 'Rearrange the formula: r = I ÷ (P × t) and P = I ÷ (r × t). If $1,200 earned $180 over 3 years, the rate is 180 ÷ (1,200 × 3) = 0.05, or 5%.',
    },
    {
      q: 'Is simple interest better than compound interest?',
      a: 'For a borrower, yes, because the interest never grows on itself. For a saver, compound interest is better. Compare the two with the <a href="/compound-interest-calculator/">compound interest calculator</a>.',
    },
    {
      q: 'Are car loans simple interest?',
      a: 'Most US auto loans are simple interest loans. Interest accrues daily on the remaining principal, so paying early or paying extra reduces the total interest. See the <a href="/auto-loan-calculator/">auto loan calculator</a>.',
    },
  ],
  related: ['compound-interest-calculator', 'loan-calculator', 'apy-calculator', 'savings-calculator', 'future-value-calculator', 'percentage-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Federal Student Aid: How interest is calculated', url: 'https://studentaid.gov/understand-aid/types/loans/interest-rates' }],
};
