import type { CalcLogic, CalcPage } from '../lib/types';
import { amortize, byYear } from '../lib/finance';
import { addMonths, monthYear, num, pct, plural, today, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'balance', label: 'Loan balance', type: 'number', default: 35000, min: 1, max: 10000000, prefix: '$' },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 6.5, min: 0, max: 30, suffix: '%', half: true, help: 'Use the weighted average if you have several loans.' },
    {
      id: 'term',
      label: 'Repayment term',
      type: 'select',
      half: true,
      default: '10',
      options: [
        { value: '5', label: '5 years' },
        { value: '7', label: '7 years' },
        { value: '10', label: '10 years (standard)' },
        { value: '15', label: '15 years' },
        { value: '20', label: '20 years' },
        { value: '25', label: '25 years' },
      ],
    },
    { id: 'extra', label: 'Extra payment each month', type: 'number', default: 50, min: 0, prefix: '$', optional: true, help: 'Optional. Shows the time and interest you save.' },
  ],
  compute(v) {
    const months = Number(v.term) * 12;
    const base = amortize(v.balance, v.rate, months);
    const plan = v.extra > 0 ? amortize(v.balance, v.rate, months, v.extra) : base;
    const r = v.rate / 100 / 12;
    const dailyInterest = (v.balance * v.rate) / 100 / 365;
    const saved = base.totalInterest - plan.totalInterest;
    const baseYears = byYear(base.rows);
    const planYears = byYear(plan.rows);
    const balAt = (ys: typeof baseYears, i: number) => (i < ys.length ? ys[i].balance : 0);

    return {
      primary: {
        label: 'Monthly payment',
        value: usd(base.payment + v.extra),
        n: base.payment + v.extra,
        fmt: 'usd',
        sub: v.extra > 0 ? `${usd(base.payment)} required + ${usd0(v.extra)} extra` : `Standard ${v.term}-year repayment`,
      },
      summary:
        v.extra > 0
          ? `Paying ${usd0(v.extra)} extra each month clears the loan in ${plural(plan.months, 'month')} instead of ${months} and saves ${usd0(saved)} in interest.`
          : `Over ${v.term} years you repay ${usd0(v.balance)} plus ${usd0(base.totalInterest)} in interest, ${usd0(base.totalPaid)} in total.`,
      items: [
        { label: 'Required payment', value: usd(base.payment) },
        { label: 'Total interest', value: usd(plan.totalInterest), hint: v.extra > 0 ? `${usd(base.totalInterest)} without the extra payment` : undefined },
        { label: 'Total repaid', value: usd(plan.totalPaid) },
        { label: 'Paid off', value: monthYear(addMonths(today(), plan.months)), hint: `${plural(plan.months, 'payment')} (${num(plan.months / 12, 1)} years)` },
        ...(v.extra > 0
          ? [
              { label: 'Interest saved', value: usd(saved), tone: 'good' as const },
              { label: 'Time saved', value: plural(base.months - plan.months, 'month'), tone: 'good' as const },
            ]
          : []),
        { label: 'Interest per day right now', value: usd(dailyInterest), hint: 'Balance × rate ÷ 365' },
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...baseYears.map((y) => `Yr ${y.year}`)],
        series:
          v.extra > 0
            ? [
                { label: 'Required payment only', values: [v.balance, ...baseYears.map((y) => y.balance)] },
                { label: `With ${usd0(v.extra)} extra`, values: [v.balance, ...baseYears.map((_, i) => balAt(planYears, i))] },
              ]
            : [{ label: 'Loan balance', values: [v.balance, ...baseYears.map((y) => y.balance)] }],
      },
      chartTitle: 'Balance over time',
      table: {
        title: 'Repayment by year',
        columns: ['Year', 'Principal paid', 'Interest paid', 'Balance'],
        rows: planYears.map((y) => [String(y.year), usd(y.principal + y.extra), usd(y.interest), usd(y.balance)]),
      },
      steps: [
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${v.term} × 12 = ${months}`,
        r === 0
          ? `Payment = ${usd(v.balance)} ÷ ${months} = ${usd(base.payment)}`
          : `Payment = B × r ÷ (1 − (1 + r)^−n) = ${usd(v.balance)} × ${num(r, 7)} ÷ (1 − ${num(1 + r, 7)}^−${months}) = ${usd(base.payment)}`,
        `Total interest = ${usd(base.payment)} × ${months} − ${usd(v.balance)} = ${usd(base.totalInterest)}`,
        ...(v.extra > 0
          ? [
              `Paying ${usd(base.payment + v.extra)} a month instead brings the balance to zero after ${plural(plan.months, 'payment')}, with ${usd(plan.totalInterest)} of interest`,
              `Interest saved = ${usd(base.totalInterest)} − ${usd(plan.totalInterest)} = ${usd(saved)}`,
            ]
          : []),
      ],
      notes: ['Federal student loans accrue simple daily interest. This calculator uses monthly periods, which gives the same payment and a total within a few dollars.'],
    };
  },
  whatIf: [
    { label: 'No extra payment', change: (v) => ({ ...v, extra: 0 }) },
    { label: '$100 more each month', change: (v) => ({ ...v, extra: v.extra + 100 }) },
    { label: 'Refinance 1.5 points lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1.5, 0) }) },
    { label: 'Stretch to 20 years', change: (v) => ({ ...v, term: '20' }) },
  ],
};

export const page: CalcPage = {
  slug: 'student-loan-calculator',
  name: 'Student Loan Calculator',
  category: 'loans',
  title: 'Student Loan Calculator: Payment, Interest & Payoff',
  description:
    'Estimate your student loan payment and total interest, then see how an extra monthly payment shortens the payoff and how much interest it saves.',
  intro: 'Estimate your monthly student loan payment and total interest, and see how much faster you finish by paying a little extra.',
  aliases: ['student loan payment', 'student loan repayment', 'student loan payoff', 'college loan', 'student debt'],
  formula: 'M = B × r ÷ (1 − (1 + r)^−n)\n\nM = monthly payment\nB = loan balance\nr = annual rate ÷ 12\nn = number of monthly payments',
  sections: [
    {
      heading: 'How to use the student loan calculator',
      html: `<ol>
<li><strong>Balance.</strong> Enter the total you owe when repayment starts, including any interest that built up during school.</li>
<li><strong>Interest rate.</strong> For a single loan use its rate. For several loans use the weighted average: multiply each balance by its rate, add the results and divide by the total balance.</li>
<li><strong>Term.</strong> The federal Standard Repayment Plan is 10 years. Consolidation and extended plans run up to 25 or 30 years, and private loans commonly offer 5 to 20 years.</li>
<li><strong>Extra payment.</strong> Enter any amount you can add each month.</li>
</ol>
<p>The calculator models fixed, level payments. Income-driven federal plans set the payment from your income instead and are not covered here.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A <strong>$35,000</strong> balance at <strong>6.5%</strong> on the standard 10-year plan has a monthly rate of 0.54167% and 120 payments. The required payment is <strong>$397.42</strong> and total interest is $12,690.15.</p>
<p>Add <strong>$50 a month</strong> and the loan is gone in 103 months instead of 120. That is 17 months sooner, with about $2,040 less interest.</p>
<p>At this balance and rate, interest accrues at about $6.23 a day.</p>`,
    },
    {
      heading: 'Term length and total cost',
      html: `<p>For $35,000 at 6.5%:</p>
<table>
<tr><th>Term</th><th>Monthly payment</th><th>Total interest</th></tr>
<tr><td>10 years</td><td>$397.42</td><td>$12,690</td></tr>
<tr><td>15 years</td><td>$304.89</td><td>$19,880</td></tr>
<tr><td>20 years</td><td>$260.95</td><td>$27,628</td></tr>
<tr><td>25 years</td><td>$236.32</td><td>$35,897</td></tr>
</table>
<p>A longer term can make the payment manageable, but at 25 years the interest is more than the amount borrowed.</p>`,
    },
    {
      heading: 'Paying student loans off faster',
      html: `<ul>
<li><strong>Target the highest rate first.</strong> If you have several loans, tell the servicer to apply extra money to the one with the highest rate.</li>
<li><strong>Ask that extra payments go to principal</strong> and that your due date is not advanced, or the servicer may hold the money against future bills.</li>
<li><strong>Use autopay.</strong> Federal servicers and many private lenders reduce the rate by 0.25 percentage points when payments are drafted automatically.</li>
<li><strong>Be careful refinancing federal loans.</strong> A private refinance can lower the rate, but it permanently gives up federal protections such as income-driven repayment, deferment and forgiveness programs.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'What is the monthly payment on $30,000 in student loans?',
      a: 'On the standard 10-year plan at 6.5%, the payment is $340.64 and total interest is about $10,877.',
    },
    {
      q: 'How is student loan interest calculated?',
      a: 'Federal loans use simple daily interest: balance × annual rate ÷ 365 for each day. A $35,000 balance at 6.5% accrues about $6.23 a day. Each payment covers the accrued interest first and the rest reduces principal.',
    },
    {
      q: 'Is there a penalty for paying off student loans early?',
      a: 'No. Federal law bars prepayment penalties on both federal and private student loans, so extra payments only save you interest.',
    },
    {
      q: 'Should I pay extra on student loans or invest?',
      a: 'Paying extra earns a guaranteed return equal to the loan’s interest rate. A common approach is to capture any employer retirement match first, then pay down loans with rates above what you expect to earn elsewhere.',
    },
    {
      q: 'Can I deduct student loan interest?',
      a: 'You can deduct up to $2,500 of student loan interest a year on a federal return without itemizing, subject to income limits that phase the deduction out at higher incomes.',
    },
  ],
  related: ['loan-calculator', 'debt-payoff-calculator', 'amortization-calculator', 'debt-to-income-calculator', 'personal-loan-calculator', 'income-tax-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Federal Student Aid: repayment plans', url: 'https://studentaid.gov/manage-loans/repayment/plans' },
    { label: 'Federal Student Aid: interest rates and fees', url: 'https://studentaid.gov/understand-aid/types/loans/interest-rates' },
    { label: 'IRS Topic 456: student loan interest deduction', url: 'https://www.irs.gov/taxtopics/tc456' },
  ],
};
