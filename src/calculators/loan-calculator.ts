import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { amortize, byYear } from '../lib/finance';
import { addMonths, monthYear, num, pct, plural, today, usd, usd0 } from '../lib/format';

function monthsOf(v: Values): number {
  return Math.round(v.termunit === 'months' ? v.term : v.term * 12);
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'amount', label: 'Loan amount', type: 'number', default: 25000, min: 1, max: 100000000, prefix: '$' },
    { id: 'rate', label: 'Interest rate (APR)', type: 'number', default: 9, min: 0, max: 100, suffix: '%' },
    { id: 'term', label: 'Loan term', type: 'number', default: 5, min: 1, max: 600, half: true },
    {
      id: 'termunit',
      label: 'Term in',
      type: 'select',
      segmented: true,
      half: true,
      default: 'years',
      options: [
        { value: 'years', label: 'Years' },
        { value: 'months', label: 'Months' },
      ],
    },
    { id: 'extra', label: 'Extra payment each month', type: 'number', default: 0, min: 0, prefix: '$', optional: true, help: 'Optional. Goes straight to principal.' },
    {
      id: 'view',
      label: 'Schedule',
      type: 'select',
      segmented: true,
      default: 'year',
      options: [
        { value: 'year', label: 'By year' },
        { value: 'month', label: 'By month' },
      ],
    },
  ],
  compute(v) {
    const months = monthsOf(v);
    if (months < 1) return { error: 'Enter a loan term of at least one month.' };
    if (months > 600) return { error: 'Enter a loan term of 50 years (600 months) or less.' };
    const base = amortize(v.amount, v.rate, months);
    const plan = v.extra > 0 ? amortize(v.amount, v.rate, months, v.extra) : base;
    const r = v.rate / 100 / 12;
    const years = byYear(plan.rows);
    const payoff = addMonths(today(), plan.months);
    const monthly = base.payment + v.extra;

    return {
      primary: {
        label: 'Monthly payment',
        value: usd(monthly),
        n: monthly,
        fmt: 'usd',
        sub: v.extra > 0 ? `${usd(base.payment)} required + ${usd0(v.extra)} extra` : `${plural(months, 'payment')} of principal and interest`,
      },
      summary: `You repay ${usd0(v.amount)} plus ${usd0(plan.totalInterest)} in interest, ${usd0(plan.totalPaid)} in total over ${plural(plan.months, 'month')}.`,
      items: [
        { label: 'Total interest', value: usd(plan.totalInterest) },
        { label: 'Total of all payments', value: usd(plan.totalPaid) },
        { label: 'Interest as a share of the loan', value: pct((plan.totalInterest / v.amount) * 100, 1), hint: 'Total interest ÷ amount borrowed' },
        { label: 'Payoff date', value: monthYear(payoff), hint: 'If the first payment is due next month' },
        ...(v.extra > 0
          ? [
              {
                label: 'Saved by paying extra',
                value: usd0(base.totalInterest - plan.totalInterest),
                hint: `Paid off ${plural(base.months - plan.months, 'month')} sooner`,
                tone: 'good' as const,
              },
            ]
          : []),
      ],
      chart: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Principal', value: v.amount },
          { label: 'Interest', value: plan.totalInterest },
        ],
      },
      chartTitle: 'Total cost of the loan',
      chart2: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...years.map((y) => `Yr ${y.year}`)],
        series: [{ label: 'Loan balance', values: [v.amount, ...years.map((y) => y.balance)] }],
      },
      chart2Title: 'Balance over time',
      table:
        v.view === 'month'
          ? {
              title: 'Payment schedule',
              columns: ['Month', 'Payment', 'Principal', 'Interest', 'Balance'],
              rows: plan.rows.map((x) => [String(x.month), usd(x.payment + x.extra), usd(x.principal + x.extra), usd(x.interest), usd(x.balance)]),
            }
          : {
              title: 'Payment schedule',
              columns: ['Year', 'Principal paid', 'Interest paid', 'Balance'],
              rows: years.map((y) => [String(y.year), usd(y.principal + y.extra), usd(y.interest), usd(y.balance)]),
            },
      steps: [
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${months}`,
        r === 0
          ? `With no interest, payment = ${usd(v.amount)} ÷ ${months} = ${usd(base.payment)}`
          : `Payment = L × r ÷ (1 − (1 + r)^−n) = ${usd(v.amount)} × ${num(r, 7)} ÷ (1 − ${num(1 + r, 7)}^−${months}) = ${usd(base.payment)}`,
        `Total paid = ${usd(base.payment)} × ${months} = ${usd(base.totalPaid)}`,
        `Total interest = ${usd(base.totalPaid)} − ${usd(v.amount)} = ${usd(base.totalInterest)}`,
        ...(v.extra > 0 ? [`With ${usd0(v.extra)} extra each month the loan ends after ${plural(plan.months, 'payment')} and interest falls to ${usd(plan.totalInterest)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Rate 2 points lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 2, 0) }) },
    { label: 'Rate 2 points higher', change: (v) => ({ ...v, rate: v.rate + 2 }) },
    { label: 'One year shorter', change: (v) => ({ ...v, termunit: 'months', term: Math.max(monthsOf(v) - 12, 1) }) },
    { label: 'One year longer', change: (v) => ({ ...v, termunit: 'months', term: monthsOf(v) + 12 }) },
  ],
};

export const page: CalcPage = {
  slug: 'loan-calculator',
  name: 'Loan Calculator',
  category: 'loans',
  title: 'Loan Calculator: Monthly Payment, Interest & Schedule',
  description:
    'Free loan calculator for any fixed-rate loan. Enter the amount, rate and term to get the monthly payment, total interest and a full payment schedule.',
  intro: 'Work out the monthly payment and total interest on any fixed-rate loan, then see the balance fall month by month.',
  popular: true,
  aliases: ['loan payment', 'monthly payment calculator', 'installment loan', 'loan interest calculator', 'emi calculator'],
  formula: 'M = L × r ÷ (1 − (1 + r)^−n)\n\nM = monthly payment\nL = amount borrowed\nr = annual rate ÷ 12\nn = number of monthly payments',
  sections: [
    {
      heading: 'How to use the loan calculator',
      html: `<ol>
<li><strong>Loan amount.</strong> Enter what you are borrowing, after any down payment.</li>
<li><strong>Interest rate.</strong> Use the annual rate from your loan offer. If the lender quotes both an interest rate and an APR, the interest rate is the one that sets the payment.</li>
<li><strong>Term.</strong> Enter the length in years or months.</li>
<li><strong>Extra payment.</strong> Add an optional amount on top of each payment to see how much sooner the loan ends.</li>
</ol>
<p>This works for any loan with a fixed rate and equal monthly payments: personal loans, car loans, student loans, boat and RV loans, and mortgages without taxes and insurance.</p>`,
    },
    {
      heading: 'How loan payments are calculated',
      html: `<p>A fixed-rate installment loan is <strong>amortized</strong>. Every payment is the same size, but the split changes. Each month the lender charges interest on the balance you still owe. The rest of the payment reduces the balance, so next month’s interest is slightly smaller and the principal share is slightly larger.</p>
<p>The formula above finds the one payment amount that brings the balance to exactly zero on the final payment. Three things move it: a larger amount or a higher rate raises the payment, and a longer term lowers the payment while raising the total interest.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Borrow <strong>$25,000 at 9% for 5 years</strong>. The monthly rate is 9% ÷ 12 = 0.75% and there are 60 payments. The formula gives a payment of <strong>$518.96</strong>.</p>
<p>In the first month, interest is $25,000 × 0.75% = $187.50, so $331.46 goes to principal. Across all 60 payments you pay $31,137.53, of which <strong>$6,137.53</strong> is interest.</p>
<p>Shortening the same loan to 3 years raises the payment to $794.99 but cuts the interest to $3,619.76.</p>`,
    },
    {
      heading: 'Term length: payment versus total cost',
      html: `<p>For $25,000 at 9%:</p>
<table>
<tr><th>Term</th><th>Monthly payment</th><th>Total interest</th></tr>
<tr><td>3 years</td><td>$794.99</td><td>$3,619.76</td></tr>
<tr><td>5 years</td><td>$518.96</td><td>$6,137.53</td></tr>
<tr><td>7 years</td><td>$402.23</td><td>$8,787.06</td></tr>
</table>
<p>Pick the shortest term whose payment fits comfortably in your budget. If you want flexibility, take the longer term and pay extra when you can, as long as the loan has no prepayment penalty.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is the monthly payment on a $25,000 loan?',
      a: 'It depends on the rate and term. At 9% for 5 years the payment is $518.96. At 9% for 3 years it is $794.99.',
    },
    {
      q: 'What is the difference between interest rate and APR?',
      a: 'The interest rate is the cost of borrowing the principal. APR also counts lender fees, spread over the term, so it is equal to or higher than the interest rate. Use our <a href="/apr-calculator/">APR calculator</a> to convert fees into an APR.',
    },
    {
      q: 'Does paying extra reduce the monthly payment?',
      a: 'No. On a standard fixed loan the required payment stays the same. Extra payments reduce the balance, so the loan ends sooner and you pay less interest in total.',
    },
    {
      q: 'How is interest calculated each month?',
      a: 'Multiply the remaining balance by the annual rate divided by 12. On a $25,000 balance at 9% that is $25,000 × 0.0075 = $187.50 for the month.',
    },
    {
      q: 'Is a longer loan term cheaper?',
      a: 'The monthly payment is lower, but you pay interest for more months, so the total cost is higher. Stretching $25,000 at 9% from 5 to 7 years saves about $117 a month and adds about $2,650 in interest.',
    },
  ],
  related: ['personal-loan-calculator', 'auto-loan-calculator', 'amortization-calculator', 'apr-calculator', 'mortgage-calculator', 'student-loan-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Consumer Financial Protection Bureau: interest rate vs. APR', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-the-difference-between-a-loan-interest-rate-and-the-apr-en-733/' }],
};
