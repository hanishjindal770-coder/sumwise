import type { CalcLogic, CalcPage } from '../lib/types';
import { amortize } from '../lib/finance';
import { addMonths, monthYear, num, parseDate, plural, today, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'amount', label: 'Loan amount', type: 'number', default: 300000, min: 1, max: 100000000, prefix: '$' },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 7, min: 0, max: 100, suffix: '%', half: true },
    { id: 'years', label: 'Loan term', type: 'number', default: 30, min: 1, max: 50, suffix: 'years', half: true },
    { id: 'start', label: 'First payment date', type: 'date', default: 'today+30', help: 'Used to label each row and find the payoff date.' },
    { id: 'extra', label: 'Extra principal each month', type: 'number', default: 0, min: 0, prefix: '$', optional: true },
    {
      id: 'view',
      label: 'Show schedule',
      type: 'select',
      segmented: true,
      default: 'year',
      options: [
        { value: 'year', label: 'Yearly' },
        { value: 'month', label: 'Monthly' },
      ],
    },
  ],
  compute(v) {
    const months = Math.round(v.years * 12);
    if (months < 1) return { error: 'Enter a loan term of at least one month.' };
    const start = parseDate(v.start) ?? addMonths(today(), 1);
    const base = amortize(v.amount, v.rate, months);
    const plan = v.extra > 0 ? amortize(v.amount, v.rate, months, v.extra) : base;
    const r = v.rate / 100 / 12;
    const first = plan.rows[0];
    const last = addMonths(start, plan.months - 1);

    // Group by calendar year so the yearly view matches tax-year interest totals.
    const yearly: { year: number; principal: number; interest: number; balance: number }[] = [];
    plan.rows.forEach((row, i) => {
      const y = addMonths(start, i).getUTCFullYear();
      let cur = yearly[yearly.length - 1];
      if (!cur || cur.year !== y) {
        cur = { year: y, principal: 0, interest: 0, balance: 0 };
        yearly.push(cur);
      }
      cur.principal += row.principal + row.extra;
      cur.interest += row.interest;
      cur.balance = row.balance;
    });

    // First month in which more of the payment goes to principal than to interest.
    const tipIndex = plan.rows.findIndex((x) => x.principal + x.extra > x.interest);
    const halfIndex = plan.rows.findIndex((x) => x.balance <= v.amount / 2);

    return {
      primary: {
        label: 'Monthly payment',
        value: usd(base.payment + v.extra),
        n: base.payment + v.extra,
        fmt: 'usd',
        sub: v.extra > 0 ? `${usd(base.payment)} required + ${usd0(v.extra)} extra` : 'Principal and interest',
      },
      summary: `The loan is paid off in ${monthYear(last)} after ${plural(plan.months, 'payment')}, with ${usd0(plan.totalInterest)} of interest on top of the ${usd0(v.amount)} borrowed.`,
      items: [
        { label: 'Total interest', value: usd(plan.totalInterest) },
        { label: 'Total of all payments', value: usd(plan.totalPaid) },
        { label: 'Payoff date', value: monthYear(last), hint: `${plural(plan.months, 'payment')} (${num(plan.months / 12, 1)} years)` },
        { label: 'First payment split', value: `${usd(first.interest)} interest`, hint: `${usd(first.principal + first.extra)} goes to principal` },
        ...(tipIndex > 0
          ? [{ label: 'Principal overtakes interest', value: monthYear(addMonths(start, tipIndex)), hint: `Payment ${tipIndex + 1}: more goes to principal than to interest` }]
          : []),
        ...(halfIndex >= 0 ? [{ label: 'Half the loan repaid', value: monthYear(addMonths(start, halfIndex)), hint: `After payment ${halfIndex + 1}` }] : []),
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
        type: 'line',
        format: 'usd0',
        stacked: true,
        xLabels: yearly.map((y) => String(y.year)),
        series: [
          { label: 'Principal paid', values: yearly.map((y) => y.principal) },
          { label: 'Interest paid', values: yearly.map((y) => y.interest) },
        ],
      },
      chartTitle: 'Principal and interest paid each calendar year',
      chart2: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Start', ...yearly.map((y) => String(y.year))],
        series: [{ label: 'Loan balance', values: [v.amount, ...yearly.map((y) => y.balance)] }],
      },
      chart2Title: 'Remaining balance',
      table:
        v.view === 'month'
          ? {
              title: 'Monthly amortization schedule',
              columns: ['#', 'Date', 'Payment', 'Principal', 'Interest', 'Balance'],
              rows: plan.rows.map((x, i) => [String(x.month), monthYear(addMonths(start, i)), usd(x.payment + x.extra), usd(x.principal + x.extra), usd(x.interest), usd(x.balance)]),
            }
          : {
              title: 'Yearly amortization schedule',
              columns: ['Year', 'Principal paid', 'Interest paid', 'Year-end balance'],
              rows: yearly.map((y) => [String(y.year), usd(y.principal), usd(y.interest), usd(y.balance)]),
              note: 'Years are calendar years, so the first and last rows may cover fewer than 12 payments.',
            },
      steps: [
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${num(v.years, 2)} × 12 = ${months}`,
        r === 0
          ? `Payment = ${usd(v.amount)} ÷ ${months} = ${usd(base.payment)}`
          : `Payment = L × r ÷ (1 − (1 + r)^−n) = ${usd(v.amount)} × ${num(r, 7)} ÷ (1 − ${num(1 + r, 7)}^−${months}) = ${usd(base.payment)}`,
        `Payment 1 interest = ${usd(v.amount)} × ${num(r * 100, 5)}% = ${usd(first.interest)}`,
        `Payment 1 principal = ${usd(base.payment)} − ${usd(first.interest)}${v.extra > 0 ? ` + ${usd(first.extra)} extra` : ''} = ${usd(first.principal + first.extra)}`,
        `Balance after payment 1 = ${usd(v.amount)} − ${usd(first.principal + first.extra)} = ${usd(first.balance)}. Repeat with the new balance each month.`,
      ],
    };
  },
  whatIf: [
    { label: 'Add $100 a month', change: (v) => ({ ...v, extra: v.extra + 100 }) },
    { label: 'Add $500 a month', change: (v) => ({ ...v, extra: v.extra + 500 }) },
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: '15-year term', change: (v) => ({ ...v, years: 15 }) },
  ],
};

export const page: CalcPage = {
  slug: 'amortization-calculator',
  name: 'Amortization Calculator',
  category: 'loans',
  title: 'Amortization Calculator: Full Loan Payment Schedule',
  description:
    'Build a month-by-month or yearly amortization schedule for any loan. See the principal and interest in every payment, your payoff date and extra-payment savings.',
  intro: 'See exactly how each payment splits between principal and interest, with dated rows from the first payment to the last.',
  aliases: ['amortization schedule', 'amortization table', 'loan schedule', 'payment schedule', 'mortgage amortization'],
  formula:
    'Payment = L × r ÷ (1 − (1 + r)^−n)\n\nEach month:\nInterest = balance × r\nPrincipal = payment − interest\nNew balance = balance − principal − any extra payment\n\nr = annual rate ÷ 12, n = number of payments',
  sections: [
    {
      heading: 'What an amortization schedule shows',
      html: `<p>An amortization schedule lists every payment on a loan and splits it into the part that pays interest and the part that reduces the balance. The payment stays the same, but the split shifts every month. Early payments are mostly interest because the balance is large. Later payments are mostly principal.</p>
<p>Reading the schedule answers practical questions: how much you will still owe when you plan to sell, how much interest you pay in a given year, and when you will reach a target such as 20% equity.</p>
<p>Choose <strong>Yearly</strong> for a summary by calendar year, which matches the interest total on your year-end lender statement. Choose <strong>Monthly</strong> for a dated row for every payment.</p>`,
    },
    {
      heading: 'How to build the schedule by hand',
      html: `<ol>
<li>Find the fixed payment with the formula above.</li>
<li>Multiply the current balance by the monthly rate. That is this month’s interest.</li>
<li>Subtract the interest from the payment. The remainder is principal.</li>
<li>Subtract the principal, and any extra payment, from the balance.</li>
<li>Repeat with the new balance until it reaches zero.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>For a <strong>$300,000 loan at 7% for 30 years</strong>, the monthly rate is 0.58333% and the payment is <strong>$1,995.91</strong>.</p>
<table>
<tr><th>Payment</th><th>Interest</th><th>Principal</th><th>Balance</th></tr>
<tr><td>1</td><td>$1,750.00</td><td>$245.91</td><td>$299,754.09</td></tr>
<tr><td>2</td><td>$1,748.57</td><td>$247.34</td><td>$299,506.75</td></tr>
<tr><td>12</td><td>$1,733.75</td><td>$262.15</td><td>$296,952.57</td></tr>
</table>
<p>After a full year of payments, about $23,951 has been paid and only $3,047 of it reduced the balance. Over 30 years the interest totals <strong>$418,526.69</strong>. Principal does not overtake interest until payment 242, in year 21.</p>`,
    },
    {
      heading: 'What extra payments do to the schedule',
      html: `<p>An extra payment skips the interest step and comes straight off the balance. Every later row then has less interest and more principal, so the effect grows over time.</p>
<p>On the example loan, adding <strong>$200 a month</strong> ends the loan after 275 payments instead of 360 and saves about $116,640 in interest. Tell your servicer to apply extra money to principal, and check that the loan has no prepayment penalty.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What does amortization mean?',
      a: 'Amortization is paying off a loan through equal scheduled payments. Each payment covers the interest due for the period, and the rest reduces the principal until the balance reaches zero.',
    },
    {
      q: 'Why is so much of my early payment interest?',
      a: 'Interest is charged on the outstanding balance, which is highest at the start. On a $300,000 loan at 7%, the first month’s interest is $1,750 of a $1,995.91 payment. The share falls as the balance falls.',
    },
    {
      q: 'Does an amortization schedule work for car and personal loans?',
      a: 'Yes. Any fixed-rate loan with equal monthly payments follows the same math. Enter the loan amount, rate and term in years; for a 60-month car loan enter 5 years.',
    },
    {
      q: 'How do I find how much interest I will pay this year?',
      a: 'Switch to the yearly view. Each row adds up the interest for the payments that fall in that calendar year, based on your first payment date.',
    },
    {
      q: 'What is negative amortization?',
      a: 'It happens when a payment is smaller than the interest due, so the unpaid interest is added to the balance and the loan grows. Standard fixed-rate loans, which this calculator models, never amortize negatively.',
    },
  ],
  related: ['mortgage-calculator', 'loan-calculator', 'mortgage-payoff-calculator', 'mortgage-refinance-calculator', 'auto-loan-calculator', 'student-loan-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Consumer Financial Protection Bureau: What is amortization?', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-amortization-and-how-could-it-affect-my-auto-loan-en-2051/' }],
};
