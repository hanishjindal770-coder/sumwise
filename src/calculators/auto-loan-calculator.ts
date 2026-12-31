import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { amortize, byYear } from '../lib/finance';
import { num, pct, usd, usd0 } from '../lib/format';

function financed(v: Values) {
  const taxable = Math.max(v.price - (v.taxtrade === 'yes' ? v.trade : 0), 0);
  const tax = (taxable * v.taxrate) / 100;
  const loan = v.price + tax + v.fees - v.down - v.trade;
  return { taxable, tax, loan };
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'price', label: 'Vehicle price', type: 'number', default: 42000, min: 1, max: 10000000, prefix: '$', help: 'The negotiated price before tax and fees.' },
    { id: 'down', label: 'Down payment', type: 'number', default: 5000, min: 0, prefix: '$', optional: true, half: true },
    { id: 'trade', label: 'Trade-in value', type: 'number', default: 4000, min: 0, prefix: '$', optional: true, half: true, help: 'Net of anything you still owe on it.' },
    { id: 'taxrate', label: 'Sales tax', type: 'number', default: 6.5, min: 0, max: 20, suffix: '%', optional: true, half: true },
    { id: 'fees', label: 'Title, registration and dealer fees', type: 'number', default: 900, min: 0, prefix: '$', optional: true, half: true },
    {
      id: 'taxtrade',
      label: 'Trade-in lowers the taxable price',
      type: 'select',
      segmented: true,
      default: 'yes',
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ],
      help: 'Most states tax the price after the trade-in. California, Hawaii and Virginia are among those that tax the full price.',
    },
    { id: 'rate', label: 'APR', type: 'number', default: 7, min: 0, max: 40, suffix: '%', half: true },
    {
      id: 'term',
      label: 'Loan term',
      type: 'select',
      half: true,
      default: '60',
      options: [
        { value: '36', label: '36 months' },
        { value: '48', label: '48 months' },
        { value: '60', label: '60 months' },
        { value: '72', label: '72 months' },
        { value: '84', label: '84 months' },
      ],
    },
  ],
  compute(v) {
    const { taxable, tax, loan } = financed(v);
    if (loan <= 0) return { error: 'Your down payment and trade-in cover the full cost, so there is nothing to finance. Lower them or raise the price.' };
    const months = Number(v.term);
    const a = amortize(loan, v.rate, months);
    const r = v.rate / 100 / 12;
    const years = byYear(a.rows);
    const outTheDoor = v.price + tax + v.fees;
    const totalCost = v.down + v.trade + a.totalPaid;

    return {
      primary: { label: 'Monthly payment', value: usd(a.payment), n: a.payment, fmt: 'usd', sub: `${months} payments at ${pct(v.rate, 2)} APR` },
      summary: `You finance ${usd0(loan)} and pay ${usd0(a.totalInterest)} in interest, so the vehicle costs ${usd0(totalCost)} in total including your down payment and trade-in.`,
      items: [
        { label: 'Amount financed', value: usd(loan) },
        { label: 'Sales tax', value: usd(tax), hint: `${pct(v.taxrate, 3)} of ${usd0(taxable)}` },
        { label: 'Out-the-door price', value: usd(outTheDoor), hint: 'Price + tax + fees' },
        { label: 'Total interest', value: usd(a.totalInterest) },
        { label: 'Total of loan payments', value: usd(a.totalPaid) },
        { label: 'Total cost of the vehicle', value: usd(totalCost), hint: 'Down payment + trade-in + all payments' },
      ],
      chart: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Vehicle price', value: v.price },
          { label: 'Sales tax', value: tax },
          { label: 'Fees', value: v.fees },
          { label: 'Interest', value: a.totalInterest },
        ].filter((s) => s.value > 0),
      },
      chartTitle: 'What you pay for in total',
      table: {
        title: 'Loan balance by year',
        columns: ['Year', 'Principal paid', 'Interest paid', 'Balance'],
        rows: years.map((y) => [String(y.year), usd(y.principal), usd(y.interest), usd(y.balance)]),
        note: 'Compare the balance with the car’s likely resale value. Owing more than the car is worth is called being upside down.',
      },
      steps: [
        `Sales tax = ${usd0(taxable)} × ${num(v.taxrate, 3)}% = ${usd(tax)}`,
        `Amount financed = ${usd0(v.price)} + ${usd(tax)} tax + ${usd0(v.fees)} fees − ${usd0(v.down)} down − ${usd0(v.trade)} trade-in = ${usd(loan)}`,
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${months}`,
        r === 0
          ? `Payment = ${usd(loan)} ÷ ${months} = ${usd(a.payment)}`
          : `Payment = L × r ÷ (1 − (1 + r)^−n) = ${usd(loan)} × ${num(r, 7)} ÷ (1 − ${num(1 + r, 7)}^−${months}) = ${usd(a.payment)}`,
        `Total interest = ${usd(a.payment)} × ${months} − ${usd(loan)} = ${usd(a.totalInterest)}`,
      ],
    };
  },
  whatIf: [
    { label: '48-month term', change: (v) => ({ ...v, term: '48' }) },
    { label: '72-month term', change: (v) => ({ ...v, term: '72' }) },
    { label: 'APR 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: '$2,000 more down', change: (v) => ({ ...v, down: v.down + 2000 }) },
  ],
};

export const page: CalcPage = {
  slug: 'auto-loan-calculator',
  name: 'Auto Loan Calculator',
  category: 'loans',
  title: 'Auto Loan Calculator: Monthly Car Payment & Interest',
  description:
    'Estimate your monthly car payment with sales tax, fees, down payment and trade-in included. See total interest and the full cost of the vehicle.',
  intro: 'Find your monthly car payment with sales tax, fees, down payment and trade-in included, and see what the loan really costs.',
  popular: true,
  aliases: ['car loan', 'car payment', 'vehicle loan', 'auto payment', 'truck loan', 'car finance'],
  formula:
    'Amount financed = price + sales tax + fees − down payment − trade-in\nM = L × r ÷ (1 − (1 + r)^−n)\n\nL = amount financed\nr = APR ÷ 12\nn = number of monthly payments',
  sections: [
    {
      heading: 'How to use the auto loan calculator',
      html: `<ol>
<li><strong>Vehicle price.</strong> Enter the price you negotiated, not the monthly payment the dealer quoted.</li>
<li><strong>Down payment and trade-in.</strong> Both reduce what you borrow. If you still owe money on the trade-in, enter its value minus the payoff.</li>
<li><strong>Sales tax and fees.</strong> Enter your state and local sales tax rate and the title, registration and documentation fees from the buyer’s order.</li>
<li><strong>APR and term.</strong> Use the rate from your lender’s preapproval or the dealer’s offer.</li>
</ol>
<p>The calculator assumes tax and fees are rolled into the loan, which is what most buyers do. If you pay them in cash, add that amount to the down payment.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A <strong>$42,000</strong> vehicle with a $4,000 trade-in is taxed on $38,000 in most states. At 6.5% the sales tax is $2,470. Add $900 in fees and subtract the $5,000 down payment and the trade-in:</p>
<p>$42,000 + $2,470 + $900 − $5,000 − $4,000 = <strong>$36,370 financed</strong>.</p>
<p>At 7% APR for 60 months the payment is <strong>$720.17</strong> and total interest is $6,840.18. Stretching to 72 months lowers the payment to $620.07 but raises the interest to $8,275.21.</p>`,
    },
    {
      heading: 'How the term changes the cost',
      html: `<p>Longer loans have smaller payments, but you pay interest for more months and the car loses value faster than the balance falls. That raises the chance of owing more than the car is worth if you sell or the car is totaled.</p>
<ul>
<li><strong>36 to 48 months:</strong> highest payment, least interest, equity builds quickly.</li>
<li><strong>60 months:</strong> a common middle ground for new cars.</li>
<li><strong>72 to 84 months:</strong> lowest payment, most interest. Lenders often charge a higher rate for these terms.</li>
</ul>`,
    },
    {
      heading: 'Ways to pay less for a car loan',
      html: `<ul>
<li><strong>Get preapproved first.</strong> A quote from a bank or credit union gives you a rate to compare with dealer financing.</li>
<li><strong>Negotiate the price, not the payment.</strong> A low payment can hide a long term or a high rate.</li>
<li><strong>Put more down.</strong> Every $1,000 down on a 60-month loan at 7% lowers the payment by about $19.80.</li>
<li><strong>Check add-ons.</strong> Extended warranties and protection packages rolled into the loan also earn interest for the lender.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much is the payment on a $40,000 car loan?',
      a: 'At 7% APR, $40,000 financed costs $792.05 a month for 60 months or $681.96 a month for 72 months. Tax, fees, down payment and trade-in change the amount you actually finance.',
    },
    {
      q: 'Is sales tax charged before or after the trade-in?',
      a: 'Most states charge tax on the price after subtracting the trade-in. A few, including California, Hawaii and Virginia, tax the full price. Switch the option in the calculator to match your state.',
    },
    {
      q: 'How much should I put down on a car?',
      a: 'A common guideline is 20% on a new car and 10% on a used one. A larger down payment lowers the payment and helps keep the balance below the car’s value.',
    },
    {
      q: 'What is a good APR for a car loan?',
      a: 'It depends mainly on your credit score, whether the car is new or used, and the term. New-car rates are lower than used-car rates, and borrowers with top-tier credit can qualify for much less than the average. Compare at least two lenders.',
    },
    {
      q: 'Should I lease or buy?',
      a: 'Leasing has a lower payment but you own nothing at the end. Buying costs more per month and less over many years if you keep the car. Compare the numbers with our <a href="/car-lease-calculator/">car lease calculator</a>.',
    },
  ],
  related: ['car-lease-calculator', 'loan-calculator', 'amortization-calculator', 'sales-tax-calculator', 'apr-calculator', 'fuel-cost-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: auto loans', url: 'https://www.consumerfinance.gov/consumer-tools/auto-loans/' },
    { label: 'Federal Reserve G.19 Consumer Credit release', url: 'https://www.federalreserve.gov/releases/g19/current/' },
  ],
};
