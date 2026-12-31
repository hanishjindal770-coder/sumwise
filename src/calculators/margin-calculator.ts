import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd } from '../lib/format';

const PAIRS = [10, 20, 25, 30, 40, 50, 60, 75];

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'What do you want to find?',
      type: 'select',
      segmented: true,
      default: 'margin',
      options: [
        { value: 'margin', label: 'Find margin' },
        { value: 'price', label: 'Find price' },
      ],
    },
    { id: 'cost', label: 'Cost', type: 'number', default: 60, min: 0, max: 1000000000, prefix: '$', half: true, help: 'What the item costs you.' },
    { id: 'price', label: 'Selling price', type: 'number', default: 100, min: 0, max: 1000000000, prefix: '$', half: true, showIf: { mode: 'margin' } },
    { id: 'target', label: 'Target gross margin', type: 'number', default: 40, min: 0, max: 99.99, suffix: '%', half: true, showIf: { mode: 'price' } },
  ],
  compute(v) {
    if (!(v.cost > 0)) return { error: 'Enter a cost greater than zero.' };
    const find = v.mode === 'price';
    if (!find && !(v.price > 0)) return { error: 'Enter a selling price greater than zero. Margin is a share of the price, so it cannot be worked out from a price of zero.' };
    const price = find ? v.cost / (1 - v.target / 100) : v.price;
    const profit = price - v.cost;
    const margin = (profit / price) * 100;
    const markup = (profit / v.cost) * 100;
    const loss = profit < 0;
    const table = {
      title: 'Margin and markup equivalents',
      columns: ['Gross margin', 'Markup on cost', `Price for a ${usd(v.cost)} cost`],
      rows: PAIRS.map((m) => [`${m}%`, pct((m / (100 - m)) * 100, 1), usd(v.cost / (1 - m / 100))]),
      note: 'Markup = margin ÷ (1 − margin), with both as decimals.',
    };
    const chart =
      profit > 0
        ? {
            type: 'donut' as const,
            format: 'usd' as const,
            segments: [
              { label: 'Cost', value: v.cost },
              { label: 'Gross profit', value: profit },
            ],
          }
        : undefined;
    if (find) {
      return {
        primary: { label: 'Selling price', value: usd(price), n: price, fmt: 'usd', sub: `For a ${pct(v.target)} gross margin` },
        summary: `To earn a ${pct(v.target)} margin on an item that costs ${usd(v.cost)}, charge ${usd(price)}. That is a ${pct(markup, 2)} markup on cost.`,
        items: [
          { label: 'Gross profit', value: usd(profit), tone: loss ? 'bad' : 'good' },
          { label: 'Markup on cost', value: pct(markup, 2) },
          { label: 'Gross margin', value: pct(margin, 2) },
        ],
        chart,
        chartTitle: 'Where each sales dollar goes',
        table,
        steps: [
          `Cost share of the price = 1 − ${num(v.target)} ÷ 100 = ${num(1 - v.target / 100, 4)}`,
          `Price = ${usd(v.cost)} ÷ ${num(1 - v.target / 100, 4)} = ${usd(price)}`,
          `Profit = ${usd(price)} − ${usd(v.cost)} = ${usd(profit)}`,
          `Markup = ${usd(profit)} ÷ ${usd(v.cost)} × 100 = ${pct(markup, 2)}`,
        ],
      };
    }
    return {
      primary: { label: 'Gross margin', value: pct(margin, 2), n: margin, fmt: 'pct', tone: loss ? 'bad' : undefined, sub: `${usd(Math.abs(profit))} ${loss ? 'loss' : 'profit'} per sale` },
      summary: loss
        ? `Selling for ${usd(price)} something that costs ${usd(v.cost)} loses ${usd(-profit)} per sale.`
        : `You keep ${usd(profit)} of every ${usd(price)} sale, a ${pct(margin, 2)} margin. The same profit is a ${pct(markup, 2)} markup on cost.`,
      items: [
        { label: loss ? 'Gross loss' : 'Gross profit', value: usd(Math.abs(profit)), tone: loss ? 'bad' : 'good' },
        { label: 'Markup on cost', value: pct(markup, 2), hint: 'Profit ÷ cost' },
        { label: 'Cost as a share of price', value: pct(100 - margin, 2) },
      ],
      chart,
      chartTitle: 'Where each sales dollar goes',
      table,
      steps: [
        `Profit = ${usd(price)} − ${usd(v.cost)} = ${usd(profit)}`,
        `Margin = ${usd(profit)} ÷ ${usd(price)} × 100 = ${pct(margin, 2)}`,
        `Markup = ${usd(profit)} ÷ ${usd(v.cost)} × 100 = ${pct(markup, 2)}`,
      ],
    };
  },
  whatIf: [
    { label: 'Cost 10% lower', change: (v) => ({ ...v, cost: v.cost * 0.9 }) },
    { label: 'Cost 10% higher', change: (v) => ({ ...v, cost: v.cost * 1.1 }) },
    // Only meaningful when a price was entered; a zero cost makes the engine skip it otherwise.
    { label: 'Price 10% higher', change: (v) => (v.mode === 'margin' ? { ...v, price: v.price * 1.1 } : { ...v, cost: 0 }) },
    { label: '10% off the price', change: (v) => (v.mode === 'margin' ? { ...v, price: v.price * 0.9 } : { ...v, cost: 0 }) },
  ],
};

export const page: CalcPage = {
  slug: 'margin-calculator',
  name: 'Margin Calculator',
  category: 'everyday',
  title: 'Margin Calculator: Gross Profit Margin & Markup',
  description:
    'Free margin calculator. Enter cost and selling price to get gross margin, markup and profit, or enter cost and a target margin to find the price to charge.',
  intro: 'Enter what an item costs and what it sells for to get the gross margin, markup and profit. Or set a target margin and get the price.',
  aliases: ['profit margin calculator', 'gross margin calculator', 'gross profit calculator', 'selling price calculator', 'margin vs markup'],
  formula: 'Gross margin % = (price − cost) ÷ price × 100\nMarkup % = (price − cost) ÷ cost × 100\nPrice for a target margin = cost ÷ (1 − margin % ÷ 100)',
  sections: [
    {
      heading: 'How gross margin is calculated',
      html: `<p>Gross profit is the selling price minus the cost of the item. Gross margin is that profit as a percentage of the <strong>selling price</strong>. It tells you how many cents of each sales dollar are left after paying for the goods.</p>
<p><strong>Worked example:</strong> an item costs $60.00 and sells for $100.00. Profit = $100.00 − $60.00 = $40.00. Margin = $40.00 ÷ $100.00 = <strong>40%</strong>. The same $40.00 measured against cost is a markup of $40.00 ÷ $60.00 = <strong>66.67%</strong>.</p>`,
    },
    {
      heading: 'Margin vs. markup',
      html: `<p>Both describe the same profit. Margin divides it by the price and markup divides it by the cost. Because the price is the larger number, margin is always smaller than markup, and margin can never reach 100% while markup has no upper limit.</p>
<table><thead><tr><th>Gross margin</th><th>Markup on cost</th><th>Price of a $60 item</th></tr></thead><tbody>
<tr><td>20%</td><td>25%</td><td>$75.00</td></tr>
<tr><td>25%</td><td>33.3%</td><td>$80.00</td></tr>
<tr><td>33.3%</td><td>50%</td><td>$90.00</td></tr>
<tr><td>40%</td><td>66.7%</td><td>$100.00</td></tr>
<tr><td>50%</td><td>100%</td><td>$120.00</td></tr>
</tbody></table>
<p>Confusing the two is a common pricing mistake. Adding 40% to a $60.00 cost gives $84.00, which is only a 28.6% margin. To price from a markup percentage, use the <a href="/markup-calculator/">markup calculator</a>.</p>`,
    },
    {
      heading: 'Setting a price from a target margin',
      html: `<p>Switch to <em>Find price</em>. The formula divides the cost by the share of the price that cost is allowed to take up. For a 40% margin, cost may be 60% of the price, so price = $60.00 ÷ 0.60 = $100.00.</p>
<p>The price climbs steeply as the target rises. A 50% margin doubles the cost, 75% quadruples it and 90% multiplies it by ten.</p>`,
    },
    {
      heading: 'Gross margin is not net profit',
      html: `<p>Gross margin covers only the direct cost of what you sell: the wholesale price, materials, inbound freight and direct labor. Rent, wages, marketing, card processing fees and taxes all come out of gross profit afterward. A business can have a healthy gross margin and still lose money. To see how many sales are needed to cover fixed costs, use the <a href="/break-even-calculator/">break-even calculator</a>.</p>
<p>Discounts cut margin faster than they appear to. Taking 10% off a $100.00 item that costs $60.00 reduces the profit from $40.00 to $30.00, a 25% drop in profit.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate profit margin?', a: 'Subtract cost from price, divide by price and multiply by 100. An item that costs $60 and sells for $100 has a margin of (100 − 60) ÷ 100 = 40%.' },
    { q: 'What is the difference between margin and markup?', a: 'Margin is profit divided by the selling price. Markup is profit divided by cost. A $40 profit on a $60 cost is a 40% margin and a 66.7% markup.' },
    { q: 'How do I price a product for a 30% margin?', a: 'Divide the cost by 0.70. A product that costs $35 needs a price of $50, since $15 profit ÷ $50 = 30%.' },
    { q: 'How do I convert markup to margin?', a: 'Margin = markup ÷ (1 + markup), using decimals. A 50% markup is 0.50 ÷ 1.50 = 33.3% margin. In reverse, markup = margin ÷ (1 − margin).' },
    { q: 'Can a margin be more than 100%?', a: 'No. Profit cannot exceed the selling price unless the cost is negative, so gross margin stays below 100%. Markup can be any size.' },
  ],
  related: ['markup-calculator', 'break-even-calculator', 'discount-calculator', 'percentage-calculator', 'roi-calculator', 'commission-calculator'],
  updated: '2026-12-30',
};
