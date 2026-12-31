import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd } from '../lib/format';

const MARKUPS = [10, 20, 25, 30, 40, 50, 60, 75, 100, 150, 200, 300];

export const calc: CalcLogic = {
  fields: [
    { id: 'cost', label: 'Cost', type: 'number', default: 50, min: 0.01, max: 1000000000, prefix: '$', half: true, help: 'What you pay for one unit.' },
    { id: 'markup', label: 'Markup', type: 'number', default: 60, min: 0, max: 100000, suffix: '%', half: true, help: 'Percent added on top of cost.' },
    { id: 'units', label: 'Units sold', type: 'number', default: 1, min: 0, max: 1000000000, optional: true, help: 'Optional. Multiplies revenue and profit.' },
  ],
  compute(v) {
    const profit = (v.cost * v.markup) / 100;
    const price = v.cost + profit;
    const margin = (profit / price) * 100;
    const units = v.units > 0 ? v.units : 1;
    const many = units !== 1;
    return {
      primary: { label: 'Selling price', value: usd(price), n: price, fmt: 'usd', sub: `${usd(profit)} profit per unit` },
      summary: `A ${pct(v.markup)} markup on a ${usd(v.cost)} cost gives a price of ${usd(price)}. The ${usd(profit)} profit is a ${pct(margin, 2)} gross margin.`,
      items: [
        { label: 'Profit per unit', value: usd(profit), tone: 'good' },
        { label: 'Gross margin', value: pct(margin, 2), hint: 'Profit ÷ selling price' },
        { label: 'Price as a multiple of cost', value: `${num(1 + v.markup / 100, 4)}×` },
        ...(many
          ? [
              { label: 'Total revenue', value: usd(price * units), hint: `${num(units)} units` },
              { label: 'Total cost', value: usd(v.cost * units) },
              { label: 'Total profit', value: usd(profit * units), tone: 'good' as const },
            ]
          : []),
      ],
      chart: profit > 0 ? { type: 'donut', format: 'usd', segments: [{ label: 'Cost', value: v.cost }, { label: 'Markup (profit)', value: profit }] } : undefined,
      chartTitle: 'What the selling price is made of',
      table: {
        title: `Markup, margin and price for a ${usd(v.cost)} cost`,
        columns: ['Markup', 'Gross margin', 'Selling price', 'Profit'],
        rows: MARKUPS.map((m) => [pct(m, 2), pct((m / (100 + m)) * 100, 1), usd(v.cost * (1 + m / 100)), usd((v.cost * m) / 100)]),
        note: 'Margin = markup ÷ (1 + markup), with both as decimals.',
      },
      steps: [
        `Profit = ${usd(v.cost)} × ${num(v.markup)} ÷ 100 = ${usd(profit)}`,
        `Selling price = ${usd(v.cost)} + ${usd(profit)} = ${usd(price)}`,
        `Gross margin = ${usd(profit)} ÷ ${usd(price)} × 100 = ${pct(margin, 2)}`,
        ...(many ? [`Total profit = ${usd(profit)} × ${num(units)} units = ${usd(profit * units)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Markup 10 points higher', change: (v) => ({ ...v, markup: v.markup + 10 }) },
    { label: '100% markup (double the cost)', change: (v) => ({ ...v, markup: 100 }) },
    { label: 'Cost 10% higher, same markup', change: (v) => ({ ...v, cost: v.cost * 1.1 }) },
  ],
};

export const page: CalcPage = {
  slug: 'markup-calculator',
  name: 'Markup Calculator',
  category: 'everyday',
  title: 'Markup Calculator: Selling Price, Profit & Margin',
  description:
    'Free markup calculator. Enter cost and markup percent to get the selling price, profit and gross margin, with a table that converts markup to margin.',
  intro: 'Enter what an item costs and the markup you add. You get the selling price, the profit per unit and the gross margin that markup produces.',
  aliases: ['markup percentage calculator', 'selling price calculator', 'cost plus pricing', 'markup to margin', 'retail markup', 'keystone pricing'],
  formula: 'Selling price = cost × (1 + markup % ÷ 100)\nMarkup % = (price − cost) ÷ cost × 100\nMargin % = markup ÷ (100 + markup) × 100',
  sections: [
    {
      heading: 'How markup works',
      html: `<p>Markup is the amount added to cost to reach the selling price, written as a percentage of the <strong>cost</strong>. Pricing this way is called cost-plus pricing.</p>
<p><strong>Worked example:</strong> an item costs $50.00 and you add a 60% markup. Profit = $50.00 × 0.60 = <strong>$30.00</strong>. Selling price = $50.00 + $30.00 = <strong>$80.00</strong>. That $30.00 is 37.5% of the $80.00 price, so the gross margin is <strong>37.5%</strong>.</p>
<p>Enter a number of units to see total revenue, cost and profit for a batch or an order.</p>`,
    },
    {
      heading: 'Margin vs. markup',
      html: `<p>Markup and margin measure the same dollars of profit against different bases. Markup uses cost. Margin uses the selling price. Since the price is larger than the cost, the margin figure is always the smaller of the two.</p>
<table><thead><tr><th>Markup on cost</th><th>Gross margin</th><th>Price of a $50 item</th><th>Profit</th></tr></thead><tbody>
<tr><td>25%</td><td>20%</td><td>$62.50</td><td>$12.50</td></tr>
<tr><td>50%</td><td>33.3%</td><td>$75.00</td><td>$25.00</td></tr>
<tr><td>60%</td><td>37.5%</td><td>$80.00</td><td>$30.00</td></tr>
<tr><td>100%</td><td>50%</td><td>$100.00</td><td>$50.00</td></tr>
<tr><td>200%</td><td>66.7%</td><td>$150.00</td><td>$100.00</td></tr>
<tr><td>300%</td><td>75%</td><td>$200.00</td><td>$150.00</td></tr>
</tbody></table>
<p>The difference matters when someone quotes a target. A supplier who says “we work on 50%” could mean a 50% markup (price $75.00) or a 50% margin (price $100.00). Ask which one. If your target is a margin, the <a href="/margin-calculator/">margin calculator</a> prices from it directly.</p>`,
    },
    {
      heading: 'Converting between the two',
      html: `<p>Use decimals in both formulas.</p>
<ul>
<li><strong>Markup to margin:</strong> margin = markup ÷ (1 + markup). A 60% markup is 0.60 ÷ 1.60 = 37.5% margin.</li>
<li><strong>Margin to markup:</strong> markup = margin ÷ (1 − margin). A 40% margin is 0.40 ÷ 0.60 = 66.7% markup.</li>
</ul>
<p>A 100% markup, often called keystone pricing in retail, doubles the cost and gives a 50% margin.</p>`,
    },
    {
      heading: 'Choosing a markup',
      html: `<p>There is no single correct markup. It has to be large enough that the profit on what you sell pays for everything the item cost does not include: rent, wages, shipping to the customer, payment processing, returns and your own pay. Products that sell slowly or spoil need a higher markup than products that turn over quickly. Competitors’ prices set the ceiling.</p>
<p>A useful check is to work backward. Add up monthly overhead, estimate unit sales, and use the <a href="/break-even-calculator/">break-even calculator</a> to see whether the profit per unit covers it.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate markup?', a: 'Subtract cost from the selling price, divide by cost and multiply by 100. An item bought for $50 and sold for $80 has a markup of 30 ÷ 50 = 60%.' },
    { q: 'How do I add a 30% markup to a price?', a: 'Multiply the cost by 1.30. A $40 cost becomes a $52 selling price.' },
    { q: 'Is a 50% markup the same as a 50% margin?', a: 'No. A 50% markup on a $50 cost gives a $75 price and a 33.3% margin. A 50% margin needs a $100 price, which is a 100% markup.' },
    { q: 'What is a 100% markup?', a: 'It means the selling price is twice the cost. The profit equals the cost, and the gross margin is 50%.' },
    { q: 'What markup gives a 40% margin?', a: 'A 66.7% markup. Divide the margin by one minus the margin: 0.40 ÷ 0.60 = 0.667.' },
  ],
  related: ['margin-calculator', 'break-even-calculator', 'discount-calculator', 'percentage-calculator', 'commission-calculator', 'roi-calculator'],
  updated: '2026-12-30',
};
