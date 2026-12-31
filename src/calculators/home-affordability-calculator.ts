import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { payment } from '../lib/finance';
import { num, pct, usd, usd0 } from '../lib/format';

const LIMITS: Record<string, { front: number; back: number; name: string }> = {
  conservative: { front: 25, back: 33, name: 'Conservative' },
  standard: { front: 28, back: 36, name: 'Standard' },
  aggressive: { front: 31, back: 43, name: 'Aggressive' },
};

/** Largest price whose full housing payment fits `budget` a month. */
function solve(v: Values, budget: number) {
  const months = Number(v.term) * 12;
  const k = payment(1, v.rate, months); // P&I per dollar borrowed
  const t = v.taxrate / 100 / 12; // property tax per dollar of price
  const p = v.pmi / 100 / 12; // PMI per dollar borrowed
  const fixed = v.insurance / 12 + v.hoa;
  const room = budget - fixed;
  const noPmi = (room + v.down * k) / (k + t);
  let price: number;
  if (v.down >= 0.2 * noPmi) price = noPmi;
  else {
    const withPmi = (room + v.down * (k + p)) / (k + t + p);
    // Between the two solutions the best price is the one that makes the down payment exactly 20%.
    price = v.down < 0.2 * withPmi ? withPmi : v.down * 5;
  }
  const loan = Math.max(price - v.down, 0);
  const hasPmi = price > 0 && v.down < 0.2 * price - 0.005;
  return {
    price,
    loan,
    pi: loan * k,
    tax: price * t,
    ins: v.insurance / 12,
    pmi: hasPmi ? loan * p : 0,
    k,
  };
}

export const calc: CalcLogic = {
  fields: [
    { id: 'income', label: 'Annual household income', type: 'number', default: 110000, min: 1, max: 100000000, prefix: '$', help: 'Before taxes.' },
    { id: 'debts', label: 'Monthly debt payments', type: 'number', default: 600, min: 0, prefix: '$', optional: true, help: 'Car loans, student loans, credit card minimums. Leave out rent.' },
    { id: 'down', label: 'Down payment', type: 'number', default: 60000, min: 0, prefix: '$', optional: true },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 7, min: 0, max: 30, suffix: '%', half: true },
    {
      id: 'term',
      label: 'Loan term',
      type: 'select',
      half: true,
      default: '30',
      options: [
        { value: '30', label: '30 years' },
        { value: '20', label: '20 years' },
        { value: '15', label: '15 years' },
      ],
    },
    { id: 'taxrate', label: 'Property tax rate', type: 'number', default: 1.1, min: 0, max: 10, suffix: '% / year', optional: true, half: true, help: 'Percent of the home price.' },
    { id: 'insurance', label: 'Home insurance', type: 'number', default: 2400, min: 0, prefix: '$', suffix: '/ year', optional: true, half: true },
    { id: 'hoa', label: 'HOA dues', type: 'number', default: 0, min: 0, prefix: '$', suffix: '/ month', optional: true, half: true },
    { id: 'pmi', label: 'PMI rate', type: 'number', default: 0.5, min: 0, max: 5, suffix: '% / year', optional: true, half: true, help: 'Applied when the down payment is under 20%.' },
    {
      id: 'dti',
      label: 'Lending guideline',
      type: 'select',
      segmented: true,
      default: 'standard',
      options: [
        { value: 'conservative', label: 'Conservative 25/33' },
        { value: 'standard', label: 'Standard 28/36' },
        { value: 'aggressive', label: 'Aggressive 31/43' },
      ],
      help: 'Housing costs / total debts as a share of gross income.',
    },
  ],
  compute(v) {
    const lim = LIMITS[v.dti] ?? LIMITS.standard;
    const monthlyIncome = v.income / 12;
    const frontCap = (monthlyIncome * lim.front) / 100;
    const backCap = (monthlyIncome * lim.back) / 100 - v.debts;
    const budget = Math.min(frontCap, backCap);
    const bound = backCap < frontCap ? 'back' : 'front';
    const fixed = v.insurance / 12 + v.hoa;
    if (backCap <= 0)
      return { error: `Your monthly debts already use more than ${lim.back}% of your income, so this guideline leaves no room for a housing payment. Lower the debts or try a looser guideline.` };
    if (budget <= fixed) return { error: 'Insurance and HOA dues alone use up the housing budget. Raise the income or lower those costs.' };

    const s = solve(v, budget);
    if (s.price <= 0) return { error: 'These inputs leave no room for a home loan. Check the income and cost figures.' };
    const total = s.pi + s.tax + s.ins + s.pmi + v.hoa;
    const downPct = (v.down / s.price) * 100;
    const frontRatio = (total / monthlyIncome) * 100;
    const backRatio = ((total + v.debts) / monthlyIncome) * 100;

    const table = Object.entries(LIMITS).map(([key, l]) => {
      const b = Math.min((monthlyIncome * l.front) / 100, (monthlyIncome * l.back) / 100 - v.debts);
      if (b <= fixed) return [`${l.name} (${l.front}/${l.back})`, 'Not affordable', usd0(0)];
      const x = solve({ ...v, dti: key }, b);
      return [`${l.name} (${l.front}/${l.back})`, usd0(x.price), usd0(b)];
    });

    return {
      primary: {
        label: 'Home price you can afford',
        value: usd0(s.price),
        n: s.price,
        fmt: 'usd0',
        sub: `${usd0(total)} a month, all housing costs included`,
      },
      summary: `On ${usd0(v.income)} a year with ${usd0(v.debts)} in monthly debts, the ${lim.front}/${lim.back} guideline supports a ${usd0(s.loan)} loan and a home price of about ${usd0(s.price)}.`,
      items: [
        { label: 'Loan amount', value: usd0(s.loan), hint: `${pct(downPct, 1)} down` },
        { label: 'Principal & interest', value: usd(s.pi) },
        { label: 'Property tax', value: usd(s.tax), hint: `${pct(v.taxrate, 2)} of the price per year` },
        { label: 'Home insurance', value: usd(s.ins) },
        ...(s.pmi > 0 ? [{ label: 'PMI', value: usd(s.pmi), hint: 'Down payment is under 20%' }] : []),
        ...(v.hoa > 0 ? [{ label: 'HOA dues', value: usd(v.hoa) }] : []),
        { label: 'Housing ratio (front-end)', value: pct(frontRatio, 1), hint: `Limit ${lim.front}%` },
        { label: 'Total debt ratio (back-end)', value: pct(backRatio, 1), hint: `Limit ${lim.back}%` },
        {
          label: 'What limits you',
          value: bound === 'back' ? 'Existing debts' : 'Income',
          hint: bound === 'back' ? `Your debts make the ${lim.back}% total-debt limit the binding one` : `The ${lim.front}% housing limit is the binding one`,
        },
      ],
      chart: {
        type: 'donut',
        format: 'usd',
        segments: [
          { label: 'Principal & interest', value: s.pi },
          { label: 'Property tax', value: s.tax },
          { label: 'Insurance', value: s.ins },
          { label: 'PMI', value: s.pmi },
          { label: 'HOA', value: v.hoa },
        ].filter((x, i) => i === 0 || x.value > 0),
      },
      chartTitle: 'Monthly housing payment at this price',
      table: {
        title: 'Affordable price under each guideline',
        columns: ['Guideline', 'Home price', 'Monthly housing budget'],
        rows: table,
      },
      steps: [
        `Gross monthly income = ${usd0(v.income)} ÷ 12 = ${usd(monthlyIncome)}`,
        `Housing limit = ${lim.front}% × ${usd(monthlyIncome)} = ${usd(frontCap)}`,
        `Total-debt limit = ${lim.back}% × ${usd(monthlyIncome)} − ${usd0(v.debts)} debts = ${usd(backCap)}`,
        `Housing budget = the smaller of the two = ${usd(budget)}`,
        `Each $1,000 borrowed at ${num(v.rate, 3)}% for ${v.term} years costs ${usd(s.k * 1000)} a month`,
        `Largest price where P&I ${usd(s.pi)} + tax ${usd(s.tax)} + insurance ${usd(s.ins)}${s.pmi > 0 ? ` + PMI ${usd(s.pmi)}` : ''}${v.hoa > 0 ? ` + HOA ${usd(v.hoa)}` : ''} = ${usd(total)} is ${usd0(s.price)}`,
      ],
      notes: ['This is an estimate based on common lender ratios. Lenders also weigh credit score, savings, employment history and the loan program.'],
    };
  },
  whatIf: [
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: 'Rate 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: 'Pay off $300 of monthly debt', change: (v) => ({ ...v, debts: Math.max(v.debts - 300, 0) }) },
    { label: '$20,000 more down', change: (v) => ({ ...v, down: v.down + 20000 }) },
  ],
};

export const page: CalcPage = {
  slug: 'home-affordability-calculator',
  name: 'Home Affordability Calculator',
  category: 'loans',
  title: 'Home Affordability Calculator: How Much House Can I Afford',
  description:
    'Find how much house you can afford from your income, debts and down payment. Uses the 28/36 rule with tax, insurance and PMI built into the payment.',
  intro: 'Enter your income, debts and down payment to see the home price and monthly payment that fit standard lender guidelines.',
  aliases: ['how much house can i afford', 'house affordability', 'mortgage affordability', '28/36 rule', 'home buying budget', 'mortgage prequalification'],
  formula:
    'Housing budget = smaller of:\n  front % × gross monthly income\n  back % × gross monthly income − monthly debts\n\nHome price = largest price where\n  principal & interest + property tax + insurance + PMI + HOA = housing budget',
  sections: [
    {
      heading: 'How the calculator decides what you can afford',
      html: `<p>Lenders measure affordability with two <strong>debt-to-income ratios</strong>, both based on gross (pre-tax) monthly income:</p>
<ul>
<li><strong>Front-end ratio:</strong> your full housing payment divided by income. Housing payment means principal, interest, property tax, homeowners insurance, mortgage insurance and HOA dues.</li>
<li><strong>Back-end ratio:</strong> the housing payment plus all other monthly debt payments, divided by income.</li>
</ul>
<p>The calculator finds the housing payment that satisfies both limits, then works backward to the home price whose loan, tax and insurance add up to that payment at your rate and term.</p>`,
    },
    {
      heading: 'The 28/36 rule and the other guidelines',
      html: `<table>
<tr><th>Guideline</th><th>Housing</th><th>Total debt</th><th>Notes</th></tr>
<tr><td>Conservative</td><td>25%</td><td>33%</td><td>Leaves more room for saving and repairs</td></tr>
<tr><td>Standard</td><td>28%</td><td>36%</td><td>The traditional rule for conventional loans</td></tr>
<tr><td>Aggressive</td><td>31%</td><td>43%</td><td>Matches the FHA benchmark ratios</td></tr>
</table>
<p>Lenders can approve higher ratios for borrowers with strong credit or large savings, but approval is not the same as comfort. A budget built on gross income ignores income tax, retirement saving and child care.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A household earns <strong>$110,000</strong> a year, or $9,166.67 a month, and pays $600 a month on other debts.</p>
<ul>
<li>Housing limit: 28% × $9,166.67 = $2,566.67</li>
<li>Total-debt limit: 36% × $9,166.67 − $600 = $2,700.00</li>
</ul>
<p>The smaller figure, $2,566.67, is the housing budget. With $60,000 down, a 7% rate over 30 years, property tax of 1.1% and $2,400 a year for insurance, the calculator finds a home price of about <strong>$349,000</strong>. Because $60,000 is less than 20% of that price, PMI of about $121 a month is part of the payment.</p>`,
    },
    {
      heading: 'How to afford more house',
      html: `<ul>
<li><strong>Pay down monthly debts.</strong> When the back-end limit is the binding one, every dollar of debt payment you remove becomes a dollar of housing budget.</li>
<li><strong>Raise the down payment.</strong> It adds to the price directly and can remove PMI at 20%.</li>
<li><strong>Improve the rate.</strong> In the example above, a rate of 6% instead of 7% raises the affordable price from about $349,000 to about $375,000.</li>
<li><strong>Look at tax and insurance.</strong> Two homes at the same price can have very different payments in different counties.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'What is the 28/36 rule?',
      a: 'It says to spend no more than 28% of gross monthly income on housing costs and no more than 36% on all debt payments combined. On $9,000 a month that is $2,520 for housing and $3,240 for all debts.',
    },
    {
      q: 'How much house can I afford on a $100,000 salary?',
      a: 'With the 28% rule the housing budget is $2,333 a month. At a 7% rate with typical taxes and insurance that supports a home of roughly $285,000 with $20,000 down or $343,000 with $70,000 down, assuming 1.1% property tax and few other debts.',
    },
    {
      q: 'Do lenders use gross or net income?',
      a: 'Gross income, before taxes and deductions. That is why a payment a lender approves can still feel tight. Check the result against your take-home pay with our <a href="/paycheck-calculator/">paycheck calculator</a>.',
    },
    {
      q: 'What debts count toward the debt-to-income ratio?',
      a: 'Monthly payments on car loans, student loans, personal loans, credit card minimums, child support and alimony. Utilities, groceries, phone bills and insurance premiums do not count. See the <a href="/debt-to-income-calculator/">debt-to-income calculator</a>.',
    },
    {
      q: 'How much do I need for a down payment?',
      a: 'Conventional loans allow as little as 3% down and FHA loans 3.5%. Putting 20% down avoids private mortgage insurance. Plan with the <a href="/down-payment-calculator/">down payment calculator</a>.',
    },
  ],
  related: ['mortgage-calculator', 'debt-to-income-calculator', 'down-payment-calculator', 'rent-vs-buy-calculator', 'paycheck-calculator', 'mortgage-refinance-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: debt-to-income ratio', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/' },
    { label: 'HUD Handbook 4000.1: FHA qualifying ratios', url: 'https://www.hud.gov/program_offices/housing/sfh/handbook_4000-1' },
  ],
};
