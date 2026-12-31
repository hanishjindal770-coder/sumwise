import type { CalcLogic, CalcPage, Tone } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';

const BANDS: { to: number; label: string; tone: Tone }[] = [
  { to: 36, label: 'Healthy', tone: 'good' },
  { to: 43, label: 'Manageable', tone: 'warn' },
  { to: 50, label: 'High', tone: 'warn' },
  { to: 70, label: 'Very high', tone: 'bad' },
];

function rating(dti: number) {
  if (dti <= 36) return { label: 'Healthy', tone: 'good' as Tone, text: 'within the 36% that lenders traditionally prefer' };
  if (dti <= 43) return { label: 'Manageable', tone: 'warn' as Tone, text: 'above the preferred 36% but within the 43% many mortgage programs accept' };
  if (dti <= 50) return { label: 'High', tone: 'warn' as Tone, text: 'above 43%, where approval usually needs strong credit or savings' };
  return { label: 'Very high', tone: 'bad' as Tone, text: 'above 50%, beyond what most mortgage programs allow' };
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'income', label: 'Gross monthly income', type: 'number', default: 7500, min: 1, max: 10000000, prefix: '$', help: 'Before taxes. Divide your annual salary by 12.' },
    { id: 'housing', label: 'Rent or mortgage payment', type: 'number', default: 1900, min: 0, prefix: '$', optional: true, help: 'For a mortgage, include property tax, insurance and HOA dues.' },
    { id: 'auto', label: 'Car loans or leases', type: 'number', default: 450, min: 0, prefix: '$', optional: true, half: true },
    { id: 'student', label: 'Student loans', type: 'number', default: 250, min: 0, prefix: '$', optional: true, half: true },
    { id: 'cards', label: 'Credit card minimums', type: 'number', default: 150, min: 0, prefix: '$', optional: true, half: true },
    { id: 'other', label: 'Other debts', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Personal loans, child support, alimony.' },
  ],
  compute(v) {
    const nonHousing = v.auto + v.student + v.cards + v.other;
    const total = v.housing + nonHousing;
    const front = (v.housing / v.income) * 100;
    const back = (total / v.income) * 100;
    const rate = rating(back);
    const room36 = v.income * 0.36 - total;
    const room43 = v.income * 0.43 - total;
    const maxHousing = Math.min(v.income * 0.28, v.income * 0.36 - nonHousing);

    return {
      primary: {
        label: 'Debt-to-income ratio',
        value: pct(back, 1),
        n: back,
        fmt: 'pct',
        tone: rate.tone,
        sub: `${rate.label}: ${usd0(total)} of debt payments on ${usd0(v.income)} of income`,
      },
      summary: `Your back-end DTI is ${pct(back, 1)}, ${rate.text}. Your front-end (housing) ratio is ${pct(front, 1)}.`,
      items: [
        { label: 'Back-end ratio (all debts)', value: pct(back, 1), tone: rate.tone, hint: 'Guideline: 36% or less' },
        { label: 'Front-end ratio (housing only)', value: pct(front, 1), tone: front <= 28 ? 'good' : front <= 31 ? 'warn' : 'bad', hint: 'Guideline: 28% or less' },
        { label: 'Total monthly debt payments', value: usd(total) },
        { label: 'Income left after debt payments', value: usd(v.income - total), hint: 'Before taxes' },
        room36 >= 0
          ? { label: 'Room before you reach 36%', value: usd0(room36) + ' / month', tone: 'good' }
          : { label: 'To get down to 36%', value: usd0(-room36) + ' / month less debt', hint: `Or ${usd0(total / 0.36 - v.income)} more monthly income`, tone: 'warn' },
        room43 >= 0
          ? { label: 'Room before you reach 43%', value: usd0(room43) + ' / month' }
          : { label: 'To get down to 43%', value: usd0(-room43) + ' / month less debt', tone: 'bad' },
        { label: 'Housing payment that fits 28/36', value: usd0(Math.max(maxHousing, 0)) + ' / month', hint: 'The most housing cost that keeps both ratios within the guideline' },
      ],
      chart: { type: 'gauge', min: 0, max: 70, value: Math.min(back, 70), bands: BANDS },
      chartTitle: 'Back-end DTI against lender thresholds',
      chart2: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Housing', value: v.housing },
          { label: 'Car', value: v.auto },
          { label: 'Student loans', value: v.student },
          { label: 'Credit cards', value: v.cards },
          { label: 'Other debts', value: v.other },
          { label: 'Income left', value: Math.max(v.income - total, 0) },
        ].filter((s) => s.value > 0),
      },
      chart2Title: 'Where your gross income goes',
      table: {
        title: 'Lender DTI guidelines',
        columns: ['Threshold', 'What it means', 'Your payments at this level'],
        rows: [
          ['28% front-end', 'Traditional limit for housing costs', usd0(v.income * 0.28)],
          ['31% front-end', 'FHA benchmark for housing costs', usd0(v.income * 0.31)],
          ['36% back-end', 'Traditional limit for all debts', usd0(v.income * 0.36)],
          ['43% back-end', 'FHA benchmark; common ceiling for many loans', usd0(v.income * 0.43)],
          ['50% back-end', 'Upper limit for conventional loans with strong compensating factors', usd0(v.income * 0.5)],
        ],
      },
      steps: [
        `Total monthly debts = ${[v.housing, v.auto, v.student, v.cards, v.other].filter((x) => x > 0).map((x) => usd0(x)).join(' + ') || usd0(0)} = ${usd0(total)}`,
        `Back-end DTI = ${usd0(total)} ÷ ${usd0(v.income)} × 100 = ${num(back, 1)}%`,
        `Front-end DTI = ${usd0(v.housing)} housing ÷ ${usd0(v.income)} × 100 = ${num(front, 1)}%`,
        `36% of ${usd0(v.income)} = ${usd0(v.income * 0.36)}   |   43% = ${usd0(v.income * 0.43)}`,
      ],
    };
  },
  whatIf: [
    { label: 'Pay off the credit cards', change: (v) => ({ ...v, cards: 0 }) },
    { label: 'Pay off the car', change: (v) => ({ ...v, auto: 0 }) },
    { label: '$500 more monthly income', change: (v) => ({ ...v, income: v.income + 500 }) },
    { label: '$300 higher housing payment', change: (v) => ({ ...v, housing: v.housing + 300 }) },
  ],
};

export const page: CalcPage = {
  slug: 'debt-to-income-calculator',
  name: 'Debt-to-Income Ratio Calculator',
  category: 'loans',
  title: 'Debt-to-Income Ratio Calculator: Front & Back-End DTI',
  description:
    'Calculate your debt-to-income ratio the way lenders do. Get front-end and back-end DTI, see where you stand against the 28/36 and 43% limits, and what to change.',
  intro: 'Work out your front-end and back-end debt-to-income ratios and see how they compare with the limits mortgage lenders use.',
  aliases: ['dti', 'dti calculator', 'debt to income', 'debt ratio', 'front end ratio', 'back end ratio'],
  formula: 'Back-end DTI = total monthly debt payments ÷ gross monthly income × 100\nFront-end DTI = monthly housing payment ÷ gross monthly income × 100',
  sections: [
    {
      heading: 'How to calculate your debt-to-income ratio',
      html: `<ol>
<li><strong>Add up your monthly debt payments.</strong> Use the required minimum for each, not what you choose to pay.</li>
<li><strong>Find your gross monthly income.</strong> This is pay before taxes and deductions. For a salary, divide by 12. Include regular bonuses, self-employment income, alimony or benefits that you can document.</li>
<li><strong>Divide debts by income</strong> and multiply by 100.</li>
</ol>
<p>Lenders look at two versions. The <strong>front-end ratio</strong> counts only housing. The <strong>back-end ratio</strong> counts housing plus every other debt, and it is the number people usually mean by DTI.</p>`,
    },
    {
      heading: 'What counts as debt',
      html: `<table>
<tr><th>Included</th><th>Not included</th></tr>
<tr><td>Rent or mortgage (principal, interest, tax, insurance, HOA)</td><td>Utilities, phone and internet</td></tr>
<tr><td>Car loans and leases</td><td>Groceries and gas</td></tr>
<tr><td>Student loans</td><td>Car and health insurance</td></tr>
<tr><td>Credit card minimum payments</td><td>Subscriptions and memberships</td></tr>
<tr><td>Personal loans, child support, alimony</td><td>Income and payroll taxes</td></tr>
</table>
<p>When you apply for a mortgage, the lender replaces your current rent with the proposed new house payment.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You earn <strong>$7,500</strong> a month before tax. You pay $1,900 for housing, $450 on a car loan, $250 on student loans and $150 in credit card minimums.</p>
<ul>
<li>Total debts: $1,900 + $450 + $250 + $150 = $2,750</li>
<li>Back-end DTI: $2,750 ÷ $7,500 = <strong>36.7%</strong></li>
<li>Front-end DTI: $1,900 ÷ $7,500 = <strong>25.3%</strong></li>
</ul>
<p>The housing ratio is comfortably under 28%. The total ratio is just over 36%, and cutting $50 of monthly payments would bring it to the guideline. Paying off the credit cards would lower it to 34.7%.</p>`,
    },
    {
      heading: 'What lenders look for',
      html: `<ul>
<li><strong>36% or less:</strong> the traditional target. Debt is manageable and most lenders are comfortable.</li>
<li><strong>37% to 43%:</strong> still acceptable for many mortgage programs. FHA uses 31% and 43% as its benchmark ratios.</li>
<li><strong>44% to 50%:</strong> conventional loans can be approved up to 50% when credit score, down payment or cash reserves are strong.</li>
<li><strong>Above 50%:</strong> most mortgage programs will not approve the loan.</li>
</ul>
<p>DTI is not part of your credit score. Credit reports do not include income. Lenders calculate DTI separately from your application.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is a good debt-to-income ratio?',
      a: 'A back-end DTI of 36% or less is generally considered good, with housing at or under 28% of gross income. Many mortgage programs accept up to 43%, and some go to 50% for strong applicants.',
    },
    {
      q: 'Is DTI based on gross or net income?',
      a: 'Gross income, before taxes and deductions. That makes the ratio look better than it feels, because taxes also come out of the same paycheck.',
    },
    {
      q: 'How can I lower my debt-to-income ratio?',
      a: 'Pay off or pay down debts with the largest monthly payments relative to their balance, avoid new loans before applying, and raise documented income. Extending a loan term lowers the payment and DTI but adds interest.',
    },
    {
      q: 'Does my DTI affect my credit score?',
      a: 'No. Credit scores do not use income. They do use credit utilization, which is your card balances divided by your card limits, and that often improves as you pay down debt.',
    },
    {
      q: 'What DTI do I need to buy a house?',
      a: 'Conventional loans generally look for 36% to 45% and can go to 50% with compensating factors. FHA benchmarks are 31% housing and 43% total. See what price fits with the <a href="/home-affordability-calculator/">home affordability calculator</a>.',
    },
  ],
  related: ['home-affordability-calculator', 'mortgage-calculator', 'debt-payoff-calculator', 'credit-card-payoff-calculator', 'paycheck-calculator', 'salary-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: What is a debt-to-income ratio?', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/' },
    { label: 'Fannie Mae Selling Guide B3-6-02: Debt-to-Income Ratios', url: 'https://selling-guide.fanniemae.com/sel/b3-6-02/debt-income-ratios' },
    { label: 'HUD Handbook 4000.1: FHA qualifying ratios', url: 'https://www.hud.gov/program_offices/housing/sfh/handbook_4000-1' },
  ],
};
