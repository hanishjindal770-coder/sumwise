import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'fixed', label: 'Fixed costs', type: 'number', default: 12000, min: 0, max: 1000000000000, prefix: '$', help: 'Costs that do not change with sales, such as rent, salaries and insurance, for one period (a month, for example).' },
    { id: 'price', label: 'Price per unit', type: 'number', default: 40, min: 0.01, max: 1000000000, prefix: '$', half: true },
    { id: 'variable', label: 'Variable cost per unit', type: 'number', default: 16, min: 0, max: 1000000000, prefix: '$', half: true, help: 'Materials, packaging, shipping and fees for one unit.' },
    { id: 'volume', label: 'Expected sales volume', type: 'number', default: 650, min: 0, max: 1000000000000, suffix: 'units', optional: true, help: 'Optional. Shows the profit or loss at this volume for the same period.' },
  ],
  compute(v) {
    const cm = v.price - v.variable;
    if (cm <= 0) return { error: `The price (${usd(v.price)}) must be higher than the variable cost per unit (${usd(v.variable)}). Otherwise every sale loses money and there is no break-even point.` };
    const exact = v.fixed / cm;
    const units = Math.ceil(exact - 1e-9);
    const revenue = exact * v.price;
    const ratio = (cm / v.price) * 100;
    const hasVol = v.volume > 0;
    const profit = v.volume * cm - v.fixed;
    const safety = hasVol && v.volume > exact ? ((v.volume - exact) / v.volume) * 100 : 0;

    // Chart from zero to twice break-even (or a little past the expected volume, if that is further).
    const top = Math.max(exact * 2, v.volume * 1.2, 10);
    const xs = Array.from({ length: 11 }, (_, i) => (top * i) / 10);
    const tableUnits = [0.5, 0.75, 1, 1.25, 1.5, 2].map((m) => Math.round(exact * m));

    return {
      primary: { label: 'Break-even point', value: `${num(units)} units`, n: units, sub: `${usd0(revenue)} in sales` },
      summary: `Each unit contributes ${usd(cm)} after its own costs, so it takes ${num(units)} units (${usd0(revenue)} of sales) to cover ${usd0(v.fixed)} of fixed costs.`,
      items: [
        { label: 'Break-even revenue', value: usd0(revenue) },
        { label: 'Contribution margin per unit', value: usd(cm), hint: `${usd(v.price)} − ${usd(v.variable)}` },
        { label: 'Contribution margin ratio', value: pct(ratio, 1), hint: 'Share of each sales dollar left to cover fixed costs' },
        ...(hasVol
          ? [
              { label: `${profit < 0 ? 'Loss' : 'Profit'} at ${num(v.volume)} units`, value: usd0(profit), tone: profit < 0 ? ('bad' as const) : ('good' as const) },
              ...(safety > 0 ? [{ label: 'Margin of safety', value: pct(safety, 1), hint: 'How far sales can fall before you reach break-even' }] : []),
            ]
          : []),
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: xs.map((x) => num(Math.round(x))),
        series: [
          { label: 'Revenue', values: xs.map((x) => Math.round(x) * v.price) },
          { label: 'Total cost', values: xs.map((x) => v.fixed + Math.round(x) * v.variable) },
        ],
      },
      chartTitle: 'Revenue and total cost by units sold (the lines cross at break-even)',
      table: {
        title: 'Profit or loss at different volumes',
        columns: ['Units sold', 'Revenue', 'Total cost', 'Profit or loss'],
        rows: [...new Set(tableUnits)].map((u) => {
          const p = u * cm - v.fixed;
          return [num(u), usd0(u * v.price), usd0(v.fixed + u * v.variable), Math.abs(p) < 0.5 ? '$0 (break-even)' : usd0(p)];
        }),
      },
      steps: [
        `Contribution margin per unit = ${usd(v.price)} − ${usd(v.variable)} = ${usd(cm)}`,
        `Break-even units = ${usd0(v.fixed)} ÷ ${usd(cm)} = ${num(exact, 2)}${units !== exact ? `, rounded up to ${num(units)}` : ''}`,
        `Break-even revenue = ${num(exact, 2)} × ${usd(v.price)} = ${usd0(revenue)}`,
        ...(hasVol ? [`Profit at ${num(v.volume)} units = ${num(v.volume)} × ${usd(cm)} − ${usd0(v.fixed)} = ${usd0(profit)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Raise the price 10%', change: (v) => ({ ...v, price: v.price * 1.1 }) },
    { label: 'Cut the price 10%', change: (v) => ({ ...v, price: v.price * 0.9 }) },
    { label: 'Variable cost 10% lower', change: (v) => ({ ...v, variable: v.variable * 0.9 }) },
    { label: 'Fixed costs 10% lower', change: (v) => ({ ...v, fixed: v.fixed * 0.9 }) },
  ],
};

export const page: CalcPage = {
  slug: 'break-even-calculator',
  name: 'Break-Even Calculator',
  category: 'everyday',
  title: 'Break-Even Calculator: Units & Sales to Break Even',
  description:
    'Free break-even calculator. Enter fixed costs, price and variable cost per unit to find break-even units and revenue, plus profit at any sales volume.',
  intro: 'Enter your fixed costs, the price per unit and the variable cost per unit. You get the number of units and the sales revenue needed to break even.',
  aliases: ['break even point calculator', 'breakeven calculator', 'break even analysis', 'bep calculator', 'cost volume profit'],
  formula: 'Break-even units = fixed costs ÷ (price − variable cost per unit)\nBreak-even revenue = break-even units × price\nProfit = units × (price − variable cost) − fixed costs',
  sections: [
    {
      heading: 'How to use the break-even calculator',
      html: `<ol>
<li><strong>Fixed costs.</strong> Add up what you pay in a period whether you sell anything or not: rent, salaries, insurance, software, loan payments. Use one period throughout, such as a month.</li>
<li><strong>Price per unit.</strong> Enter the average amount you collect for one unit, after discounts.</li>
<li><strong>Variable cost per unit.</strong> Enter what one more unit costs you: materials or wholesale cost, packaging, shipping, sales commission and card processing fees.</li>
<li><strong>Expected volume.</strong> Enter the units you expect to sell in the same period to see the profit or loss and the margin of safety.</li>
</ol>`,
    },
    {
      heading: 'How the break-even point is calculated',
      html: `<p>Each sale first has to pay for its own variable cost. What is left is the <strong>contribution margin</strong>, the amount that unit contributes toward fixed costs. Divide fixed costs by the contribution margin and you have the number of units at which total revenue equals total cost.</p>
<p><strong>Worked example:</strong> fixed costs are $12,000 a month, the price is $40.00 and the variable cost is $16.00 a unit.</p>
<p>Contribution margin = $40.00 − $16.00 = $24.00. Break-even units = $12,000 ÷ $24.00 = <strong>500 units</strong>, which is 500 × $40.00 = <strong>$20,000</strong> in sales. Selling 650 units earns 650 × $24.00 − $12,000 = <strong>$3,600</strong> profit, and the margin of safety is (650 − 500) ÷ 650 = 23.1%.</p>`,
    },
    {
      heading: 'What moves the break-even point',
      html: `<p>Using the example above, here is the effect of changing one input at a time.</p>
<table><thead><tr><th>Change</th><th>Contribution margin</th><th>Break-even units</th></tr></thead><tbody>
<tr><td>Starting point</td><td>$24.00</td><td>500</td></tr>
<tr><td>Price up 10% to $44.00</td><td>$28.00</td><td>429</td></tr>
<tr><td>Price down 10% to $36.00</td><td>$20.00</td><td>600</td></tr>
<tr><td>Variable cost down 10% to $14.40</td><td>$25.60</td><td>469</td></tr>
<tr><td>Fixed costs down 10% to $10,800</td><td>$24.00</td><td>450</td></tr>
</tbody></table>
<p>Price has the strongest effect because the whole change lands on the contribution margin. A 10% price cut here requires 20% more unit sales just to stay even.</p>`,
    },
    {
      heading: 'Limits of break-even analysis',
      html: `<ul>
<li>It assumes the price and the variable cost per unit stay the same at every volume. Bulk discounts and overtime pay break that assumption.</li>
<li>Fixed costs are only fixed within a range. Past a certain volume you need more space, staff or equipment.</li>
<li>For several products, use a weighted average price and variable cost based on your sales mix, or work in revenue terms: break-even revenue = fixed costs ÷ contribution margin ratio.</li>
<li>Service businesses can treat a billable hour or a client as the unit.</li>
</ul>
<p>To set a price from a cost and a target profit percentage, see the <a href="/margin-calculator/">margin calculator</a> and the <a href="/markup-calculator/">markup calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the break-even formula?', a: 'Break-even units = fixed costs ÷ (price per unit − variable cost per unit). With $12,000 of fixed costs, a $40 price and a $16 variable cost, that is 12,000 ÷ 24 = 500 units.' },
    { q: 'How do I calculate break-even in dollars instead of units?', a: 'Divide fixed costs by the contribution margin ratio, which is (price − variable cost) ÷ price. In the example the ratio is 60%, so break-even revenue is $12,000 ÷ 0.60 = $20,000.' },
    { q: 'What is contribution margin?', a: 'It is the selling price minus the variable cost of one unit. It is the amount each sale contributes toward fixed costs and, after break-even, toward profit.' },
    { q: 'How many units do I need to sell to make a target profit?', a: 'Add the target profit to fixed costs and divide by the contribution margin. To earn $6,000 in the example you need (12,000 + 6,000) ÷ 24 = 750 units.' },
    { q: 'What is the margin of safety?', a: 'It is how far expected sales sit above break-even, as a percentage of expected sales. At 650 units against a 500-unit break-even it is 23.1%, so sales could fall by that much before you start losing money.' },
  ],
  related: ['margin-calculator', 'markup-calculator', 'roi-calculator', 'commission-calculator', 'percentage-calculator', 'loan-calculator'],
  updated: '2026-12-30',
};
