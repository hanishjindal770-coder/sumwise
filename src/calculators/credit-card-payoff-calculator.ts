import type { CalcLogic, CalcPage } from '../lib/types';
import { payment } from '../lib/finance';
import { addMonths, monthYear, num, pct, plural, today, usd, usd0 } from '../lib/format';

interface Sim {
  months: number;
  interest: number;
  paid: number;
  last: number;
  balances: number[]; // balance after each month, starting with the opening balance
  rows: string[][];
}

/** Pay `pay` a month until the balance is gone. Returns null if the payment never covers the interest. */
function simulate(balance: number, aprPct: number, pay: number): Sim | null {
  const r = aprPct / 100 / 12;
  if (pay <= balance * r + 0.000001) return null;
  let bal = balance;
  let interest = 0;
  let paid = 0;
  let last = 0;
  const balances = [bal];
  const rows: string[][] = [];
  let m = 0;
  while (bal > 0.005 && m < 1200) {
    m++;
    const i = bal * r;
    const p = Math.min(pay, bal + i);
    bal = bal + i - p;
    if (bal < 0.005) bal = 0;
    interest += i;
    paid += p;
    last = p;
    balances.push(bal);
    rows.push([String(m), usd(p), usd(i), usd(p - i), usd(bal)]);
  }
  return { months: m, interest, paid, last, balances, rows };
}

function span(months: number): string {
  if (months < 12) return plural(months, 'month');
  const y = Math.floor(months / 12);
  const m = months % 12;
  return plural(y, 'year') + (m ? ` ${plural(m, 'month')}` : '');
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'balance', label: 'Card balance', type: 'number', default: 6500, min: 1, max: 1000000, prefix: '$' },
    { id: 'apr', label: 'APR', type: 'number', default: 21, min: 0, max: 100, suffix: '%' },
    {
      id: 'mode',
      label: 'I want to',
      type: 'select',
      segmented: true,
      default: 'payment',
      options: [
        { value: 'payment', label: 'Pay a fixed amount' },
        { value: 'months', label: 'Be debt-free by a date' },
      ],
    },
    { id: 'pay', label: 'Monthly payment', type: 'number', default: 250, min: 1, max: 1000000, prefix: '$', showIf: { mode: 'payment' } },
    { id: 'target', label: 'Months to pay off', type: 'number', default: 24, min: 1, max: 600, suffix: 'months', showIf: { mode: 'months' } },
  ],
  compute(v) {
    const r = v.apr / 100 / 12;
    const firstInterest = v.balance * r;
    const byTarget = v.mode === 'months';
    const target = Math.round(v.target);
    if (byTarget && target < 1) return { error: 'Enter at least 1 month.' };
    const pay = byTarget ? Math.ceil(payment(v.balance, v.apr, target) * 100) / 100 : v.pay;
    const sim = simulate(v.balance, v.apr, pay);
    if (!sim || sim.months >= 1200) {
      return {
        error: `A payment of ${usd(pay)} does not cover the ${usd(firstInterest)} of interest charged each month, so the balance would never go down. Pay more than ${usd(Math.floor(firstInterest) + 1, 0)} a month.`,
      };
    }
    const date = monthYear(addMonths(today(), sim.months));
    const more = simulate(v.balance, v.apr, pay + 50);
    const double = simulate(v.balance, v.apr, pay * 2);
    const step = Math.max(1, Math.ceil(sim.months / 24));
    const idx = Array.from({ length: Math.floor(sim.months / step) + 1 }, (_, i) => i * step);
    if (idx[idx.length - 1] !== sim.months) idx.push(sim.months);

    return {
      primary: byTarget
        ? { label: 'Monthly payment needed', value: usd(pay), n: pay, fmt: 'usd', sub: `Debt-free in ${span(sim.months)}, by ${date}` }
        : { label: 'Time to pay off', value: span(sim.months), n: sim.months, fmt: 'num', sub: `Debt-free by ${date}` },
      summary: `Paying ${usd(pay)} a month clears the ${usd0(v.balance)} balance in ${span(sim.months)} and costs ${usd0(sim.interest)} in interest, ${usd0(sim.paid)} in total.`,
      items: [
        ...(byTarget ? [] : [{ label: 'Number of payments', value: num(sim.months), hint: sim.last < pay - 0.005 ? `The final payment is ${usd(sim.last)}` : undefined }]),
        { label: 'Total interest', value: usd(sim.interest), hint: `${pct((sim.interest / v.balance) * 100, 1)} on top of the balance` },
        { label: 'Total paid', value: usd(sim.paid) },
        { label: 'Debt-free date', value: date },
        { label: 'Interest in month 1', value: usd(firstInterest), hint: `Only ${usd(pay - firstInterest)} of the first payment reduces the balance` },
        ...(more
          ? [
              {
                label: 'If you paid $50 more',
                value: span(more.months),
                hint: `${plural(sim.months - more.months, 'month')} sooner, ${usd0(sim.interest - more.interest)} less interest`,
                tone: 'good' as const,
              },
            ]
          : []),
        ...(double
          ? [
              {
                label: 'If you doubled the payment',
                value: span(double.months),
                hint: `${usd0(sim.interest - double.interest)} less interest`,
                tone: 'good' as const,
              },
            ]
          : []),
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: idx.map((i) => (i === 0 ? 'Now' : `Mo ${i}`)),
        series: [{ label: 'Balance', values: idx.map((i) => sim.balances[i]) }],
      },
      chartTitle: 'Balance as you pay it down',
      chart2: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Balance repaid', value: v.balance },
          { label: 'Interest', value: sim.interest },
        ].filter((s) => s.value > 0),
      },
      chart2Title: 'What you pay in total',
      table: {
        title: 'Payoff schedule',
        columns: ['Month', 'Payment', 'Interest', 'Principal', 'Balance'],
        rows: sim.rows,
      },
      steps: [
        `Monthly rate = ${num(v.apr, 3)}% ÷ 12 = ${num(r * 100, 4)}%`,
        `Month 1 interest = ${usd(v.balance)} × ${num(r * 100, 4)}% = ${usd(firstInterest)}`,
        ...(byTarget
          ? r === 0
            ? [`Payment for ${target} months = ${usd(v.balance)} ÷ ${target} = ${usd(pay)} (rounded up to the cent)`]
            : [`Payment for ${target} months = B × r ÷ (1 − (1 + r)^−n) = ${usd(v.balance)} × ${num(r, 6)} ÷ (1 − ${num(1 + r, 6)}^−${target}) = ${usd(pay)} (rounded up to the cent)`]
          : [
              r === 0
                ? `Months = ${usd(v.balance)} ÷ ${usd(pay)} = ${num(v.balance / pay, 2)}, so ${plural(sim.months, 'payment')}`
                : `Months = −ln(1 − B × r ÷ P) ÷ ln(1 + r) = −ln(1 − ${usd(v.balance)} × ${num(r, 6)} ÷ ${usd(pay)}) ÷ ln(${num(1 + r, 6)}) = ${num(-Math.log(1 - (v.balance * r) / pay) / Math.log(1 + r), 2)}, so ${plural(sim.months, 'payment')}`,
            ]),
        `Total paid = ${usd(sim.paid)}   |   Total interest = ${usd(sim.paid)} − ${usd(v.balance)} = ${usd(sim.interest)}`,
      ],
      notes: ['Assumes no new purchases on the card and a constant APR. Card issuers compound interest daily, so actual figures can differ by a few dollars.'],
    };
  },
  whatIf: [
    { label: '0% balance transfer APR', change: (v) => ({ ...v, apr: 0 }) },
    { label: 'APR 5 points lower', change: (v) => ({ ...v, apr: Math.max(v.apr - 5, 0) }) },
    { label: 'APR 5 points higher', change: (v) => ({ ...v, apr: v.apr + 5 }) },
  ],
};

export const page: CalcPage = {
  slug: 'credit-card-payoff-calculator',
  name: 'Credit Card Payoff Calculator',
  category: 'loans',
  title: 'Credit Card Payoff Calculator: Months & Interest',
  description:
    'Find how long it takes to pay off a credit card and how much interest you will pay, or get the monthly payment needed to be debt-free by a set date.',
  intro: 'See how long your balance will take to clear at a fixed payment, or find the payment that gets you debt-free by the month you choose.',
  popular: true,
  aliases: ['credit card interest', 'credit card payment', 'pay off credit card', 'credit card debt', 'card payoff', 'balance payoff'],
  formula:
    'Months to pay off:  n = −ln(1 − B × r ÷ P) ÷ ln(1 + r)\nPayment for a target:  P = B × r ÷ (1 − (1 + r)^−n)\n\nB = balance\nr = APR ÷ 12\nP = monthly payment\nn = number of months',
  sections: [
    {
      heading: 'How to use the credit card payoff calculator',
      html: `<ol>
<li><strong>Balance and APR.</strong> Both are on your statement. Use the purchase APR, not a promotional rate that is about to end.</li>
<li><strong>Pick a goal.</strong> Choose <em>Pay a fixed amount</em> to see how long a payment you can afford will take. Choose <em>Be debt-free by a date</em> to find the payment needed for a deadline.</li>
</ol>
<p>The results show the payoff date, the total interest and a month-by-month schedule. The calculator assumes you stop using the card for new purchases while you pay it down.</p>`,
    },
    {
      heading: 'How credit card interest works',
      html: `<p>Each month the issuer charges interest on the balance you carry. Your payment covers that interest first, and only what is left reduces the balance. If the payment is equal to or less than the interest, the balance never falls. The calculator tells you when that is the case.</p>
<p>This is why small payments take so long. On $6,500 at 21%, the first month’s interest is $113.75. A $150 payment would reduce the balance by only $36.25.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You owe <strong>$6,500 at 21% APR</strong> and pay <strong>$250 a month</strong>. The monthly rate is 1.75%.</p>
<p>n = −ln(1 − 6,500 × 0.0175 ÷ 250) ÷ ln(1.0175) = 34.99, so it takes <strong>35 payments</strong>, or 2 years 11 months. Total interest is about <strong>$2,247</strong>.</p>
<p>To be done in exactly 24 months instead, the payment needs to be <strong>$334.01</strong>, and total interest falls to about $1,516.</p>`,
    },
    {
      heading: 'Ways to pay off a card faster',
      html: `<ul>
<li><strong>Pay more than the minimum.</strong> Minimum payments are typically a small percentage of the balance plus interest, which is designed to keep the payment low, not to clear the debt quickly.</li>
<li><strong>Pay as soon as you can in the cycle.</strong> Interest is figured on the average daily balance, so an earlier payment lowers the charge.</li>
<li><strong>Consider a 0% balance transfer.</strong> Transfers usually carry a fee of 3% to 5%, and the 0% rate ends after the promotional period. Use the what-if comparison to see the effect.</li>
<li><strong>Several cards?</strong> Use the <a href="/debt-payoff-calculator/">debt payoff calculator</a> to plan a snowball or avalanche order.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How long will it take to pay off my credit card?',
      a: 'It depends on the balance, APR and payment. $6,500 at 21% takes 35 months at $250 a month and 20 months at $400 a month.',
    },
    {
      q: 'How is credit card interest calculated?',
      a: 'Issuers divide the APR by 365 to get a daily rate and apply it to your average daily balance. Over a month that is close to balance × APR ÷ 12. At 21% APR, a $6,500 balance costs about $113.75 a month.',
    },
    {
      q: 'What happens if I only make the minimum payment?',
      a: 'Because the minimum shrinks as the balance shrinks, payoff can take many years and cost more in interest than the original balance. Your statement shows the exact time and cost for your card.',
    },
    {
      q: 'Is a balance transfer worth it?',
      a: 'It can be if the fee is less than the interest you would otherwise pay and you can clear the balance during the 0% period. A 3% fee on $6,500 is $195.',
    },
    {
      q: 'Should I pay off the highest balance or the highest APR first?',
      a: 'Paying the highest APR first (the avalanche method) costs the least interest. Paying the smallest balance first (the snowball method) gives faster wins. Both work if you stick with them.',
    },
  ],
  related: ['debt-payoff-calculator', 'personal-loan-calculator', 'debt-to-income-calculator', 'apr-calculator', 'loan-calculator', 'compound-interest-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: How credit card interest is calculated', url: 'https://www.consumerfinance.gov/ask-cfpb/how-is-my-credit-card-interest-calculated-en-51/' },
    { label: 'Federal Reserve G.19 Consumer Credit release', url: 'https://www.federalreserve.gov/releases/g19/current/' },
  ],
};
