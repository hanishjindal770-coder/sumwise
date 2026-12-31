import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { amortize } from '../lib/finance';
import { num, pct, plural, usd, usd0 } from '../lib/format';

const HORIZON = 30; // years modeled for the break-even search

interface YearPoint {
  rent: number; // cumulative net cost of renting
  buy: number; // cumulative net cost of buying if sold at this point
  rentPaid: number;
  paid: number; // mortgage payments + owner costs so far
  opportunity: number;
  equity: number; // sale proceeds after selling costs and loan payoff
  value: number;
  balance: number;
}

function model(v: Values) {
  const down = (v.price * v.downpct) / 100;
  const loan = v.price - down;
  const closing = (v.price * v.buycost) / 100;
  const upfront = down + closing;
  const a = amortize(loan, v.rate, 360);
  const gHome = Math.pow(1 + v.appreciation / 100, 1 / 12);
  const gInv = Math.pow(1 + v.invest / 100, 1 / 12);
  const points: YearPoint[] = [];
  let paid = 0;
  let rentPaid = 0;
  let value = v.price;
  let rent = v.rent;
  let invested = upfront;
  let balance = loan;
  // Year 0: buying and selling straight away loses the closing and selling costs.
  points.push({ rent: 0, buy: closing + (v.price * v.sellcost) / 100, rentPaid: 0, paid: 0, opportunity: 0, equity: v.price * (1 - v.sellcost / 100) - loan, value, balance });
  for (let m = 1; m <= HORIZON * 12; m++) {
    const row = a.rows[m - 1];
    const pi = row ? row.payment : 0;
    // Tax, insurance and upkeep follow the home's value.
    paid += pi + (value * (v.taxrate + v.upkeep)) / 100 / 12;
    rentPaid += rent;
    balance = row ? row.balance : 0;
    value *= gHome;
    invested *= gInv;
    if (m % 12 === 0) {
      rent *= 1 + v.rentgrowth / 100;
      const equity = value * (1 - v.sellcost / 100) - balance;
      const opportunity = invested - upfront;
      points.push({ rent: rentPaid, buy: upfront + paid + opportunity - equity, rentPaid, paid, opportunity, equity, value, balance });
    }
  }
  return { down, loan, closing, upfront, pi: a.payment, points };
}

export const calc: CalcLogic = {
  fields: [
    { id: 'price', label: 'Home price', type: 'number', default: 425000, min: 10000, max: 100000000, prefix: '$', half: true },
    { id: 'rent', label: 'Monthly rent', type: 'number', default: 2400, min: 1, max: 1000000, prefix: '$', half: true, help: 'For a comparable home.' },
    { id: 'years', label: 'Years you plan to stay', type: 'number', default: 7, min: 1, max: 30, suffix: 'years', half: true },
    { id: 'downpct', label: 'Down payment', type: 'number', default: 20, min: 0, max: 100, suffix: '%', half: true },
    { id: 'rate', label: 'Mortgage rate (30-year fixed)', type: 'number', default: 7, min: 0, max: 30, suffix: '%', half: true },
    { id: 'appreciation', label: 'Home value growth', type: 'number', default: 3.5, min: -10, max: 20, suffix: '% / year', half: true },
    { id: 'rentgrowth', label: 'Rent increase', type: 'number', default: 3.5, min: -10, max: 20, suffix: '% / year', half: true },
    { id: 'invest', label: 'Investment return', type: 'number', default: 5, min: 0, max: 20, suffix: '% / year', optional: true, half: true, help: 'What the down payment could earn if you rent.' },
    { id: 'taxrate', label: 'Property tax', type: 'number', default: 1.1, min: 0, max: 10, suffix: '% / year', optional: true, half: true },
    { id: 'upkeep', label: 'Insurance, maintenance and HOA', type: 'number', default: 1.5, min: 0, max: 10, suffix: '% / year', optional: true, half: true, help: 'Percent of the home’s value.' },
    { id: 'buycost', label: 'Closing costs when buying', type: 'number', default: 3, min: 0, max: 15, suffix: '%', optional: true, half: true },
    { id: 'sellcost', label: 'Costs when selling', type: 'number', default: 6, min: 0, max: 15, suffix: '%', optional: true, half: true },
  ],
  compute(v) {
    const years = Math.round(v.years);
    if (years < 1 || years > HORIZON) return { error: `Enter a stay of 1 to ${HORIZON} years.` };
    const m = model(v);
    const at = m.points[years];
    const diff = at.rent - at.buy; // positive when buying is cheaper
    const buyWins = diff > 0;
    const breakIndex = m.points.findIndex((p, i) => i > 0 && p.buy <= p.rent);
    const firstYearOwner = m.pi * 12 + (v.price * (v.taxrate + v.upkeep)) / 100;
    const shown = m.points.slice(0, years + 1);

    return {
      primary: {
        label: `Cheaper over ${plural(years, 'year')}`,
        value: `${buyWins ? 'Buying' : 'Renting'}, by ${usd0(Math.abs(diff))}`,
        tone: 'neutral',
        sub: 'Net cost compared after selling the home',
      },
      summary: `After ${plural(years, 'year')}, renting has a net cost of ${usd0(at.rent)} and buying has a net cost of ${usd0(at.buy)}${at.buy < 0 ? ' (a net gain)' : ''}, so ${buyWins ? 'buying' : 'renting'} is cheaper by ${usd0(Math.abs(diff))}.`,
      items: [
        { label: 'Net cost of renting', value: usd0(at.rent), hint: `Rent paid over ${plural(years, 'year')}` },
        { label: 'Net cost of buying', value: usd0(at.buy), hint: 'Cash paid + lost investment growth − sale proceeds' },
        {
          label: 'Break-even year',
          value: breakIndex > 0 ? `Year ${breakIndex}` : `Not within ${HORIZON} years`,
          hint: breakIndex > 0 ? 'First year in which buying costs no more than renting' : 'Renting stays cheaper for the whole period modeled',
          tone: breakIndex > 0 && breakIndex <= years ? 'good' : 'neutral',
        },
        { label: 'Mortgage payment', value: usd(m.pi), hint: `Principal and interest on ${usd0(m.loan)}` },
        { label: 'Owner costs in year 1', value: usd0(firstYearOwner / 12) + ' / month', hint: 'Mortgage, tax, insurance and upkeep' },
        { label: 'Cash needed to buy', value: usd0(m.upfront), hint: `${usd0(m.down)} down + ${usd0(m.closing)} closing costs` },
        { label: `Home value in year ${years}`, value: usd0(at.value) },
        { label: 'Proceeds if you sell then', value: usd0(at.equity), hint: `After ${pct(v.sellcost, 1)} selling costs and the ${usd0(at.balance)} loan payoff` },
        { label: 'Investment growth given up', value: usd0(at.opportunity), hint: `${usd0(m.upfront)} at ${pct(v.invest, 2)} a year` },
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: shown.map((_, i) => (i === 0 ? 'Now' : `Yr ${i}`)),
        series: [
          { label: 'Rent', values: shown.map((p) => p.rent) },
          { label: 'Buy', values: shown.map((p) => p.buy) },
        ],
      },
      chartTitle: 'Cumulative net cost if you leave in each year',
      table: {
        title: 'Year-by-year comparison',
        columns: ['Year', 'Net cost of renting', 'Net cost of buying', 'Cheaper'],
        rows: shown.slice(1).map((p, i) => [String(i + 1), usd0(p.rent), usd0(p.buy), p.buy <= p.rent ? 'Buy' : 'Rent']),
        note: 'Each row assumes you sell the home at the end of that year.',
      },
      steps: [
        `Cash to buy = ${usd0(m.down)} down + ${usd0(m.closing)} closing costs = ${usd0(m.upfront)}`,
        `Paid while owning for ${plural(years, 'year')} (mortgage, tax, insurance, upkeep) = ${usd0(at.paid)}`,
        `Investment growth given up on ${usd0(m.upfront)} at ${num(v.invest, 2)}% = ${usd0(at.opportunity)}`,
        `Sale proceeds = ${usd0(at.value)} × (1 − ${num(v.sellcost, 2)}%) − ${usd0(at.balance)} loan = ${usd0(at.equity)}`,
        `Net cost of buying = ${usd0(m.upfront)} + ${usd0(at.paid)} + ${usd0(at.opportunity)} − ${usd0(at.equity)} = ${usd0(at.buy)}`,
        `Net cost of renting = rent for ${plural(years, 'year')}, rising ${num(v.rentgrowth, 2)}% a year = ${usd0(at.rent)}`,
      ],
      notes: [
        'Income tax effects, such as the mortgage interest deduction, are not modeled. Renters insurance and moving costs are left out on both sides.',
      ],
    };
  },
  whatIf: [
    { label: 'Stay 3 years', change: (v) => ({ ...v, years: 3 }) },
    { label: 'Stay 10 years', change: (v) => ({ ...v, years: 10 }) },
    { label: 'Mortgage rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: 'Home values flat', change: (v) => ({ ...v, appreciation: 0 }) },
  ],
};

export const page: CalcPage = {
  slug: 'rent-vs-buy-calculator',
  name: 'Rent vs. Buy Calculator',
  category: 'loans',
  title: 'Rent vs. Buy Calculator: Which Costs Less Over Time',
  description:
    'Compare the true cost of renting and buying a home over any number of years, with appreciation, rent increases, selling costs and opportunity cost included.',
  intro: 'Compare the full cost of renting with the full cost of owning, year by year, and find the point where buying starts to win.',
  aliases: ['rent or buy', 'buy vs rent', 'should i buy a house', 'renting vs owning', 'rent versus buy'],
  formula:
    'Net cost of renting = total rent paid\n\nNet cost of buying = down payment + closing costs\n  + mortgage payments + property tax + insurance and upkeep\n  + investment growth given up on the upfront cash\n  − (sale price − selling costs − remaining loan balance)',
  sections: [
    {
      heading: 'How the comparison works',
      html: `<p>A rent check and a mortgage payment are not directly comparable. Rent is all cost. A mortgage payment is part cost (interest, tax, insurance, upkeep) and part saving (principal), and the home itself changes in value. The fair way to compare is to ask: <strong>if I leave after N years, how much poorer has each choice made me?</strong></p>
<ul>
<li><strong>Renting:</strong> the total rent paid, with the rent rising each year.</li>
<li><strong>Buying:</strong> everything you paid in, plus the investment growth you gave up by tying cash up in the down payment, minus what you walk away with after selling.</li>
</ul>
<p>The line chart plots both totals for every year so you can see where they cross.</p>`,
    },
    {
      heading: 'What the inputs mean',
      html: `<ul>
<li><strong>Monthly rent</strong> should be for a home similar to the one you would buy.</li>
<li><strong>Home value growth and rent increase</strong> are yearly averages you expect over your stay. Both swing widely from year to year and place to place, so test a low and a high figure.</li>
<li><strong>Investment return</strong> is what the down payment and closing costs could earn if you kept renting and invested the money.</li>
<li><strong>Insurance, maintenance and HOA</strong> is entered as a share of the home’s value. A common planning figure for maintenance alone is 1% a year.</li>
<li><strong>Selling costs</strong> cover agent commissions, transfer taxes and seller-paid fees.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Compare a <strong>$425,000</strong> home with 20% down at 7% against renting a similar place for <strong>$2,400</strong> a month, staying 7 years.</p>
<p>Buying takes $97,750 up front ($85,000 down plus $12,750 in closing costs). The mortgage payment is $2,262.03, and tax, insurance and upkeep add about $921 a month in the first year. Over 7 years the owner pays about $277,300 in mortgage and running costs and gives up about $39,800 of investment growth, then sells for $540,719 and keeps $198,374 after selling costs and the loan payoff.</p>
<p>Net cost of buying: <strong>$216,513</strong>. Net cost of renting: <strong>$224,047</strong>. Buying wins by about $7,500, and year 7 is the first year in which it does. Leave after 3 years and renting is cheaper by about $25,900.</p>
<p>The result is sensitive to how long you stay. Closing and selling costs are paid once, so each extra year spreads them thinner while equity keeps building. Use the what-if buttons to test a shorter or longer stay.</p>`,
    },
    {
      heading: 'What usually tips the decision',
      html: `<ul>
<li><strong>Time.</strong> Short stays favor renting because transaction costs are not recovered.</li>
<li><strong>Price-to-rent ratio.</strong> Divide the home price by a year of rent. The higher the ratio, the more renting is favored. In the example it is $425,000 ÷ $28,800 = 14.8.</li>
<li><strong>Mortgage rate.</strong> A higher rate raises the interest cost of owning without changing rent.</li>
<li><strong>Things the math leaves out.</strong> Stability, freedom to renovate, flexibility to move and the effort of upkeep all matter and have no dollar figure here.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'Is it cheaper to rent or buy?',
      a: 'It depends on how long you stay and on local prices. Renting usually wins for stays of a few years because buying and selling costs total roughly 8% to 10% of the price. Buying tends to win over longer periods as equity builds.',
    },
    {
      q: 'How long do I need to stay for buying to make sense?',
      a: 'A common rule of thumb is at least five years, but the real answer depends on rates, prices and rents in your market. The break-even year in the results gives the figure for your numbers.',
    },
    {
      q: 'What is the opportunity cost of a down payment?',
      a: 'It is the return the money would have earned if invested instead. $97,750 invested at 5% a year grows by about $39,800 in 7 years. That forgone growth is a real cost of owning.',
    },
    {
      q: 'Is renting throwing money away?',
      a: 'No. Rent buys a place to live, just as mortgage interest, property tax, insurance and maintenance do for an owner. Only the principal part of a mortgage payment and any appreciation build wealth.',
    },
    {
      q: 'What is the price-to-rent ratio?',
      a: 'Home price divided by annual rent for a similar home. A common reading is that under about 15 favors buying, over about 20 favors renting, and the range between is a judgment call.',
    },
  ],
  related: ['mortgage-calculator', 'home-affordability-calculator', 'down-payment-calculator', 'investment-calculator', 'compound-interest-calculator', 'mortgage-refinance-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Consumer Financial Protection Bureau: buying a house', url: 'https://www.consumerfinance.gov/owning-a-home/' }],
};
