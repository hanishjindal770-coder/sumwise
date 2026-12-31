import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { amortize, byYear } from '../lib/finance';
import { addMonths, monthYear, num, pct, today, usd, usd0 } from '../lib/format';

function loanOf(v: Values) {
  const down = v.downunit === 'pct' ? (v.price * v.down) / 100 : v.down;
  return { down, loan: v.price - down };
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'price', label: 'Home price', type: 'number', default: 425000, min: 1000, max: 100000000, prefix: '$' },
    { id: 'down', label: 'Down payment', type: 'number', default: 20, min: 0, half: true },
    {
      id: 'downunit',
      label: 'Down payment in',
      type: 'select',
      segmented: true,
      half: true,
      default: 'pct',
      options: [
        { value: 'pct', label: 'Percent' },
        { value: 'usd', label: 'Dollars' },
      ],
    },
    {
      id: 'term',
      label: 'Loan term',
      type: 'select',
      half: true,
      default: '30',
      options: [
        { value: '30', label: '30 years' },
        { value: '25', label: '25 years' },
        { value: '20', label: '20 years' },
        { value: '15', label: '15 years' },
        { value: '10', label: '10 years' },
      ],
    },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 7, min: 0, max: 30, suffix: '%', half: true },
    { id: 'tax', label: 'Property tax', type: 'number', default: 4700, min: 0, prefix: '$', suffix: '/ year', optional: true, half: true },
    { id: 'insurance', label: 'Home insurance', type: 'number', default: 2400, min: 0, prefix: '$', suffix: '/ year', optional: true, half: true },
    { id: 'hoa', label: 'HOA dues', type: 'number', default: 0, min: 0, prefix: '$', suffix: '/ month', optional: true, half: true },
    {
      id: 'pmi',
      label: 'PMI rate',
      type: 'number',
      default: 0.5,
      min: 0,
      max: 5,
      suffix: '% / year',
      optional: true,
      half: true,
      help: 'Charged only when the down payment is under 20%.',
    },
    { id: 'extra', label: 'Extra principal each month', type: 'number', default: 0, min: 0, prefix: '$', optional: true, help: 'Optional. Shows how much time and interest an extra payment saves.' },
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
    const { down, loan } = loanOf(v);
    if (loan <= 0) return { error: 'The down payment is as large as the home price, so there is no loan to calculate.' };
    const months = Number(v.term) * 12;
    const base = amortize(loan, v.rate, months);
    const plan = v.extra > 0 ? amortize(loan, v.rate, months, v.extra) : base;
    const downPct = (down / v.price) * 100;
    const pmi = downPct < 20 ? (loan * v.pmi) / 100 / 12 : 0;
    const tax = v.tax / 12;
    const ins = v.insurance / 12;
    const monthly = base.payment + tax + ins + pmi + v.hoa;
    const payoff = addMonths(today(), plan.months);
    const years = byYear(plan.rows);
    const r = v.rate / 100 / 12;

    const items = [
      { label: 'Principal & interest', value: usd(base.payment) },
      { label: 'Property tax', value: usd(tax) },
      { label: 'Home insurance', value: usd(ins) },
      ...(pmi > 0 ? [{ label: 'PMI', value: usd(pmi), hint: `Until you reach 20% equity` }] : []),
      ...(v.hoa > 0 ? [{ label: 'HOA dues', value: usd(v.hoa) }] : []),
      { label: 'Loan amount', value: usd0(loan), hint: `${pct(downPct, 1)} down (${usd0(down)})` },
      { label: 'Total interest', value: usd0(plan.totalInterest) },
      { label: 'Payoff date', value: monthYear(payoff) },
    ];
    if (v.extra > 0) {
      items.push({
        label: 'Saved by paying extra',
        value: usd0(base.totalInterest - plan.totalInterest),
        hint: `Paid off ${num(base.months - plan.months)} months sooner`,
        tone: 'good',
      } as (typeof items)[number]);
    }

    return {
      primary: {
        label: 'Monthly payment',
        value: usd(monthly + v.extra),
        n: monthly + v.extra,
        fmt: 'usd',
        sub: v.extra > 0 ? `Includes ${usd0(v.extra)} extra principal` : 'Principal, interest, taxes and insurance',
      },
      summary: `Over ${num(plan.months / 12, 1)} years you repay the ${usd0(loan)} loan plus ${usd0(plan.totalInterest)} in interest, ${usd0(loan + plan.totalInterest)} in total.`,
      items,
      chart: {
        type: 'donut',
        format: 'usd',
        segments: [
          { label: 'Principal & interest', value: base.payment },
          { label: 'Property tax', value: tax },
          { label: 'Insurance', value: ins },
          { label: 'PMI', value: pmi },
          { label: 'HOA', value: v.hoa },
        ].filter((s, i) => i === 0 || s.value > 0),
      },
      chartTitle: 'Where each monthly payment goes',
      chart2: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...years.map((y) => `Yr ${y.year}`)],
        series: [{ label: 'Loan balance', values: [loan, ...years.map((y) => y.balance)] }],
      },
      chart2Title: 'Loan balance over time',
      table:
        v.view === 'month'
          ? {
              title: 'Amortization schedule',
              columns: ['Month', 'Payment', 'Principal', 'Interest', 'Balance'],
              rows: plan.rows.map((x) => [String(x.month), usd(x.payment + x.extra), usd(x.principal + x.extra), usd(x.interest), usd(x.balance)]),
            }
          : {
              title: 'Amortization schedule',
              columns: ['Year', 'Principal paid', 'Interest paid', 'Balance'],
              rows: years.map((y) => [String(y.year), usd0(y.principal + y.extra), usd0(y.interest), usd0(y.balance)]),
            },
      steps: [
        `Loan amount = ${usd0(v.price)} − ${usd0(down)} down = ${usd0(loan)}`,
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${v.term} × 12 = ${months}`,
        `P&I = L × r ÷ (1 − (1 + r)^−n) = ${usd0(loan)} × ${num(r, 7)} ÷ (1 − ${num(1 + r, 7)}^−${months}) = ${usd(base.payment)}`,
        `Tax ${usd(tax)} + insurance ${usd(ins)}${pmi > 0 ? ` + PMI ${usd(pmi)}` : ''}${v.hoa > 0 ? ` + HOA ${usd(v.hoa)}` : ''} = ${usd(tax + ins + pmi + v.hoa)} a month`,
        `Monthly payment = ${usd(base.payment)} + ${usd(tax + ins + pmi + v.hoa)}${v.extra > 0 ? ` + ${usd(v.extra)} extra` : ''} = ${usd(monthly + v.extra)}`,
      ],
    };
  },
  whatIf: [
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: 'Rate 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: '15-year term', change: (v) => ({ ...v, term: '15' }) },
    { label: '$25,000 cheaper home', change: (v) => ({ ...v, price: v.price - 25000 }) },
  ],
};

export const page: CalcPage = {
  slug: 'mortgage-calculator',
  name: 'Mortgage Calculator',
  category: 'loans',
  title: 'Mortgage Calculator with Taxes, Insurance & PMI',
  description:
    'Free mortgage calculator: estimate your monthly payment with property tax, insurance, PMI and HOA. See the amortization schedule and what extra payments save.',
  intro:
    'Estimate your full monthly house payment, including property tax, insurance, PMI and HOA dues, and see how the loan is paid down year by year.',
  popular: true,
  aliases: ['home loan', 'house payment', 'piti', 'mortgage payment'],
  formula: 'M = L × r ÷ (1 − (1 + r)^−n)\n\nM = monthly principal and interest\nL = loan amount (price − down payment)\nr = annual rate ÷ 12\nn = number of monthly payments',
  sections: [
    {
      heading: 'How to use the mortgage calculator',
      html: `<ol>
<li><strong>Home price and down payment.</strong> Enter the purchase price and how much you will pay up front, as a percentage or a dollar amount.</li>
<li><strong>Term and rate.</strong> Pick the loan length and enter the interest rate from your lender quote. If you do not have a quote yet, use today’s average rate for your term.</li>
<li><strong>Taxes, insurance and dues.</strong> Add yearly property tax and homeowners insurance, plus monthly HOA dues. Lenders collect tax and insurance with your payment and hold them in escrow.</li>
<li><strong>Extra payments.</strong> Enter an extra monthly amount to see the interest saved and the new payoff date.</li>
</ol>
<p>The result updates as you type. Use <em>Save to compare</em> to put two or more loans side by side.</p>`,
    },
    {
      heading: 'What is in a monthly mortgage payment',
      html: `<p>Lenders call the full payment <strong>PITI</strong>: principal, interest, taxes and insurance.</p>
<ul>
<li><strong>Principal</strong> pays down what you borrowed.</li>
<li><strong>Interest</strong> is the lender’s charge. In the early years most of each payment is interest; the share shifts toward principal over time.</li>
<li><strong>Property tax</strong> is set by your county or city. Rates across the US commonly fall between about 0.3% and 2.3% of the home’s value per year.</li>
<li><strong>Homeowners insurance</strong> is required by lenders and varies widely by state and by the home.</li>
<li><strong>PMI</strong> (private mortgage insurance) applies to conventional loans with less than 20% down. It typically costs 0.3% to 1.5% of the loan per year and can be removed once you reach 20% equity.</li>
<li><strong>HOA dues</strong> are not paid to the lender, but lenders count them when deciding how much you can borrow.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A $425,000 home with 20% down leaves a $340,000 loan. At 7% for 30 years, the monthly rate is 0.5833% and there are 360 payments, so principal and interest come to <strong>$2,262.03</strong>. Adding $4,700 a year in property tax ($391.67 a month) and $2,400 a year in insurance ($200 a month) brings the full payment to <strong>$2,853.70</strong>.</p>
<p>Over 30 years that loan costs about $474,000 in interest, more than the amount borrowed. Paying an extra $200 a month would cut six and a half years and about $121,000 of interest.</p>`,
    },
    {
      heading: 'Ways to lower your payment',
      html: `<ul>
<li><strong>Put more down.</strong> A larger down payment shrinks the loan, and reaching 20% removes PMI.</li>
<li><strong>Improve your rate.</strong> A higher credit score, a shorter term or buying discount points can each lower the rate. One percentage point on a $340,000 loan changes the payment by about $225 a month.</li>
<li><strong>Choose a longer term</strong> for a lower payment, or a shorter one for far less total interest.</li>
<li><strong>Shop insurance and appeal your tax assessment.</strong> Both can be reduced without touching the loan.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much house can I afford?',
      a: 'A common lender guideline is the 28/36 rule: keep housing costs at or under 28% of gross monthly income and total debt payments at or under 36%. On a $100,000 salary that is about $2,333 a month for housing. Use our <a href="/home-affordability-calculator/">home affordability calculator</a> for a figure based on your own income and debts.',
    },
    {
      q: 'Is a 15-year or 30-year mortgage better?',
      a: 'A 15-year loan has a higher monthly payment but usually a lower rate and far less total interest. A 30-year loan keeps the payment lower and leaves more room in your budget. Run both in the calculator and save each scenario to compare them side by side.',
    },
    {
      q: 'When can I stop paying PMI?',
      a: 'On a conventional loan you can ask the lender to cancel PMI when your balance reaches 80% of the home’s original value, and it must end automatically at 78%. FHA loans have their own mortgage insurance rules that differ from PMI.',
    },
    {
      q: 'Does this calculator include closing costs?',
      a: 'No. Closing costs are paid once at purchase and typically run 2% to 5% of the loan amount. They do not change the monthly payment unless you roll them into the loan.',
    },
    {
      q: 'How do extra payments save interest?',
      a: 'Extra money goes straight to principal, so every later month’s interest is charged on a smaller balance. The saving compounds: on a 30-year loan, even one extra payment a year can remove several years from the term.',
    },
  ],
  related: ['amortization-calculator', 'home-affordability-calculator', 'mortgage-refinance-calculator', 'rent-vs-buy-calculator', 'down-payment-calculator', 'loan-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: What is PMI?', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-private-mortgage-insurance-en-122/' },
    { label: 'Freddie Mac Primary Mortgage Market Survey', url: 'https://www.freddiemac.com/pmms' },
  ],
};
