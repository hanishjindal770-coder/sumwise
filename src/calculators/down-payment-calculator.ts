import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { payment } from '../lib/finance';
import { addMonths, monthYear, num, pct, plural, today, usd, usd0 } from '../lib/format';

const MAX_MONTHS = 1200;

/** Months of saving needed to grow `have` to `goal`, with interest compounded monthly. -1 if never. */
function monthsToSave(goal: number, have: number, monthly: number, apyPct: number): number {
  if (have >= goal) return 0;
  const g = Math.pow(1 + apyPct / 100, 1 / 12);
  let bal = have;
  for (let m = 1; m <= MAX_MONTHS; m++) {
    bal = bal * g + monthly;
    if (bal >= goal) return m;
  }
  return -1;
}

function needs(v: Values, downPct: number) {
  const down = (v.price * downPct) / 100;
  const loan = v.price - down;
  const closing = (v.price * v.closing) / 100;
  return { down, loan, closing, cash: down + closing };
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'price', label: 'Home price', type: 'number', default: 425000, min: 1000, max: 100000000, prefix: '$' },
    { id: 'downpct', label: 'Down payment', type: 'number', default: 20, min: 0, max: 100, suffix: '%', half: true },
    { id: 'closing', label: 'Closing costs', type: 'number', default: 3, min: 0, max: 15, suffix: '% of price', optional: true, half: true },
    { id: 'saved', label: 'Saved so far', type: 'number', default: 20000, min: 0, prefix: '$', optional: true, half: true },
    { id: 'monthly', label: 'Saving each month', type: 'number', default: 1500, min: 0, prefix: '$', optional: true, half: true },
    { id: 'apy', label: 'Savings account APY', type: 'number', default: 4, min: 0, max: 20, suffix: '%', optional: true, half: true },
    { id: 'rate', label: 'Mortgage rate', type: 'number', default: 7, min: 0, max: 30, suffix: '%', half: true, help: 'For the payment estimate (30-year fixed).' },
  ],
  compute(v) {
    const n = needs(v, v.downpct);
    const gap = Math.max(n.cash - v.saved, 0);
    const months = monthsToSave(n.cash, v.saved, v.monthly, v.apy);
    const plain = v.monthly > 0 ? Math.ceil(gap / v.monthly) : -1;
    const pi = payment(n.loan, v.rate, 360);
    const ready = months === 0;
    const never = months < 0;
    const timeText = ready ? 'Ready now' : never ? 'Not reachable' : months < 12 ? plural(months, 'month') : `${plural(Math.floor(months / 12), 'year')}${months % 12 ? ` ${plural(months % 12, 'month')}` : ''}`;

    const levels = [3, 3.5, 5, 10, 15, 20, 25].includes(v.downpct) ? [3, 3.5, 5, 10, 15, 20, 25] : [3, 3.5, 5, 10, 15, 20, 25, v.downpct].sort((a, b) => a - b);
    const rows = levels.map((p) => {
      const x = needs(v, p);
      const t = monthsToSave(x.cash, v.saved, v.monthly, v.apy);
      return [
        pct(p, 2) + (p === v.downpct ? ' (yours)' : ''),
        usd0(x.down),
        usd0(x.cash),
        usd0(x.loan),
        usd0(payment(x.loan, v.rate, 360)),
        p < 20 ? 'Yes' : 'No',
        t === 0 ? 'Now' : t < 0 ? 'Never' : plural(t, 'month'),
      ];
    });

    return {
      primary: {
        label: 'Cash needed at closing',
        value: usd0(n.cash),
        n: n.cash,
        fmt: 'usd0',
        sub: `${usd0(n.down)} down payment + ${usd0(n.closing)} closing costs`,
      },
      summary: ready
        ? `You already have the ${usd0(n.cash)} needed for ${pct(v.downpct, 2)} down plus closing costs on a ${usd0(v.price)} home.`
        : never
          ? `You need ${usd0(gap)} more for ${pct(v.downpct, 2)} down plus closing costs. Enter a monthly saving amount to see how long it takes.`
          : `You need ${usd0(gap)} more. Saving ${usd0(v.monthly)} a month at ${pct(v.apy, 2)} APY, you get there in ${timeText}, around ${monthYear(addMonths(today(), months))}.`,
      items: [
        { label: 'Down payment', value: usd0(n.down), hint: `${pct(v.downpct, 2)} of ${usd0(v.price)}` },
        { label: 'Closing costs', value: usd0(n.closing), hint: `${pct(v.closing, 2)} of the price` },
        { label: 'Still to save', value: usd0(gap), tone: ready ? 'good' : 'neutral' },
        { label: 'Time to save', value: timeText, hint: ready || never ? undefined : `Target date ${monthYear(addMonths(today(), months))}`, tone: ready ? 'good' : never ? 'warn' : 'neutral' },
        { label: 'Loan amount', value: usd0(n.loan) },
        { label: 'Estimated principal & interest', value: usd(pi), hint: `30 years at ${pct(v.rate, 3)}` },
        {
          label: 'Mortgage insurance',
          value: v.downpct < 20 ? 'Likely required' : 'Not required',
          hint: v.downpct < 20 ? `${usd0(v.price * 0.2 - n.down)} more would reach 20% down` : 'Down payment is 20% or more',
          tone: v.downpct < 20 ? 'warn' : 'good',
        },
      ],
      chart: {
        type: 'bars',
        format: 'usd0',
        bars: [
          { label: 'Saved so far', value: Math.min(v.saved, n.cash) },
          { label: 'Still to save', value: gap },
          { label: 'Cash needed', value: n.cash },
        ],
      },
      chartTitle: 'Progress toward closing',
      table: {
        title: `Down payment options on a ${usd0(v.price)} home`,
        columns: ['Down', 'Down payment', 'Cash with closing', 'Loan', 'P&I / month', 'PMI', 'Time to save'],
        rows,
        note: 'PMI applies to conventional loans with less than 20% down. FHA loans (3.5% minimum) charge their own mortgage insurance.',
      },
      steps: [
        `Down payment = ${usd0(v.price)} × ${num(v.downpct, 2)}% = ${usd0(n.down)}`,
        `Closing costs = ${usd0(v.price)} × ${num(v.closing, 2)}% = ${usd0(n.closing)}`,
        `Cash needed = ${usd0(n.down)} + ${usd0(n.closing)} = ${usd0(n.cash)}`,
        `Still to save = ${usd0(n.cash)} − ${usd0(v.saved)} = ${usd0(gap)}`,
        ...(ready || never
          ? []
          : [
              `Without interest: ${usd0(gap)} ÷ ${usd0(v.monthly)} = ${plural(plain, 'month')}. With ${num(v.apy, 2)}% APY on the balance: ${plural(months, 'month')}.`,
            ]),
      ],
    };
  },
  whatIf: [
    { label: '10% down', change: (v) => ({ ...v, downpct: 10 }) },
    { label: '5% down', change: (v) => ({ ...v, downpct: 5 }) },
    { label: '3.5% down (FHA minimum)', change: (v) => ({ ...v, downpct: 3.5 }) },
    { label: '$25,000 cheaper home', change: (v) => ({ ...v, price: Math.max(v.price - 25000, 1000) }) },
  ],
};

export const page: CalcPage = {
  slug: 'down-payment-calculator',
  name: 'Down Payment Calculator',
  category: 'loans',
  title: 'Down Payment Calculator: Cash to Close & Time to Save',
  description:
    'Calculate the down payment and closing costs for a home, compare 3% to 25% down side by side, and see how long it takes to save at your monthly rate.',
  intro: 'Find the cash you need to buy a home, compare down payment levels side by side and see when your savings will get you there.',
  aliases: ['house down payment', 'cash to close', 'how much down payment', 'home deposit', 'save for a house'],
  formula: 'Down payment = home price × down %\nClosing costs = home price × closing %\nCash needed = down payment + closing costs\nLoan amount = home price − down payment',
  sections: [
    {
      heading: 'How to use the down payment calculator',
      html: `<ol>
<li><strong>Home price and down payment percent.</strong> The table below the result shows the common levels from 3% to 25% so you can compare them at once.</li>
<li><strong>Closing costs.</strong> Buyers typically pay 2% to 5% of the price for lender fees, appraisal, title insurance and prepaid tax and insurance. Use the lender’s Loan Estimate once you have one.</li>
<li><strong>Savings.</strong> Enter what you have, what you add each month and the APY on the account. The calculator compounds interest monthly and gives a target date.</li>
</ol>
<p>Keep an emergency fund separate. Lenders also like to see a few months of payments left in reserve after closing.</p>`,
    },
    {
      heading: 'Minimum down payments by loan type',
      html: `<table>
<tr><th>Loan type</th><th>Minimum down</th><th>Mortgage insurance</th></tr>
<tr><td>Conventional</td><td>3% to 5%</td><td>PMI until you reach 20% equity</td></tr>
<tr><td>FHA</td><td>3.5% with a credit score of 580 or higher</td><td>Upfront and annual premiums</td></tr>
<tr><td>VA</td><td>0% for eligible veterans and service members</td><td>None; a funding fee applies</td></tr>
<tr><td>USDA</td><td>0% in eligible rural areas</td><td>Upfront and annual guarantee fees</td></tr>
</table>`,
    },
    {
      heading: 'Worked example',
      html: `<p>For a <strong>$425,000</strong> home with <strong>20% down</strong>:</p>
<ul>
<li>Down payment: $425,000 × 20% = $85,000</li>
<li>Closing costs at 3%: $12,750</li>
<li>Cash needed: <strong>$97,750</strong></li>
<li>Loan: $340,000, with a principal and interest payment of $2,262.03 at 7% for 30 years</li>
</ul>
<p>With $20,000 saved and $1,500 added each month, the gap is $77,750. That is 52 months of saving without interest, and 47 months in an account paying 4% APY.</p>
<p>Putting 10% down instead needs $55,250 in cash, which you would reach about two years sooner, but the loan grows to $382,500 and PMI is added to the payment.</p>`,
    },
    {
      heading: 'Is 20% down worth waiting for?',
      html: `<p>Twenty percent is not a requirement. It is the point at which conventional loans stop charging private mortgage insurance, and it gives you a smaller loan and payment.</p>
<p>Buying sooner with less down means paying PMI and more interest, but you start building equity earlier and stop paying rent. PMI on a conventional loan can be cancelled once the balance falls to 80% of the home’s original value. Compare both paths with the <a href="/mortgage-calculator/">mortgage calculator</a>, which adds PMI to the payment automatically.</p>`,
    },
  ],
  faqs: [
    {
      q: 'How much is a 20% down payment on a $400,000 house?',
      a: '$80,000. With typical closing costs of 3% ($12,000) you would need about $92,000 in cash.',
    },
    {
      q: 'Can I buy a house with less than 20% down?',
      a: 'Yes. Conventional loans allow as little as 3% down, FHA loans 3.5%, and VA and USDA loans 0% for eligible buyers. With less than 20% down on a conventional loan you pay private mortgage insurance.',
    },
    {
      q: 'Are closing costs part of the down payment?',
      a: 'No. They are separate and paid on top of it. Budget 2% to 5% of the purchase price. In some deals the seller or lender covers part of them.',
    },
    {
      q: 'Where should I keep my down payment savings?',
      a: 'For a purchase within a few years, most people use a high-yield savings account, money market account or certificates of deposit, where the balance cannot fall. See the <a href="/savings-goal-calculator/">savings goal calculator</a> to plan the monthly amount.',
    },
    {
      q: 'Can gift money be used for a down payment?',
      a: 'Usually yes. Most loan programs accept gifts from family members when you provide a signed gift letter stating the money does not have to be repaid.',
    },
  ],
  related: ['mortgage-calculator', 'home-affordability-calculator', 'savings-goal-calculator', 'rent-vs-buy-calculator', 'savings-calculator', 'debt-to-income-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: How to decide how much to spend on your down payment', url: 'https://www.consumerfinance.gov/about-us/blog/how-decide-how-much-spend-your-down-payment/' },
    { label: 'HUD: FHA loan requirements', url: 'https://www.hud.gov/buying/loans' },
  ],
};
