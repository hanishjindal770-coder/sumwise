import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, pct, usd } from '../lib/format';

// What-ifs only make sense when the visitor is working out a sale price.
// In the other mode they return an impossible price, so the engine skips them.
const inPriceMode = (v: Values, change: Values): Values => (v.mode === 'price' ? { ...v, ...change } : { ...v, price: 0 });

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    {
      id: 'mode',
      label: 'What do you want to find?',
      type: 'select',
      segmented: true,
      default: 'price',
      options: [
        { value: 'price', label: 'Sale price' },
        { value: 'pct', label: 'Percent off' },
      ],
    },
    { id: 'price', label: 'Original price', type: 'number', default: 120, min: 0, max: 100000000, prefix: '$' },
    { id: 'off', label: 'Discount', type: 'number', default: 25, min: 0, max: 100, suffix: '% off', half: true, showIf: { mode: 'price' } },
    { id: 'off2', label: 'Extra discount', type: 'number', default: 0, min: 0, max: 100, suffix: '% off', optional: true, half: true, showIf: { mode: 'price' }, help: 'Optional. A coupon applied after the first discount.' },
    { id: 'sale', label: 'Sale price', type: 'number', default: 84, min: 0, prefix: '$', showIf: { mode: 'pct' } },
    { id: 'tax', label: 'Sales tax', type: 'number', default: 0, min: 0, max: 30, suffix: '%', optional: true, help: 'Optional. Added after the discount.' },
  ],
  compute(v) {
    if (!(v.price > 0)) return { error: 'Enter an original price greater than zero.' };

    if (v.mode === 'pct') {
      if (v.sale > v.price) return { error: 'The sale price is higher than the original price, so there is no discount. Swap the two numbers if they are reversed.' };
      const saved = v.price - v.sale;
      const off = (saved / v.price) * 100;
      const taxAmt = (v.sale * v.tax) / 100;
      return {
        primary: { label: 'Percent off', value: pct(off, 2), n: off, fmt: 'pct', sub: `You save ${usd(saved)}` },
        summary: `Paying ${usd(v.sale)} for something priced at ${usd(v.price)} is ${pct(off, 2)} off.`,
        items: [
          { label: 'You save', value: usd(saved), tone: 'good' },
          { label: 'You pay', value: pct(100 - off, 2), hint: 'Share of the original price' },
          ...(v.tax > 0 ? [{ label: 'Price with tax', value: usd(v.sale + taxAmt), hint: `${usd(taxAmt)} sales tax` }] : []),
        ],
        steps: [
          `Savings = ${usd(v.price)} − ${usd(v.sale)} = ${usd(saved)}`,
          `Percent off = ${usd(saved)} ÷ ${usd(v.price)} × 100 = ${pct(off, 2)}`,
        ],
      };
    }

    const first = (v.price * v.off) / 100;
    const after1 = v.price - first;
    const second = (after1 * v.off2) / 100;
    const sale = after1 - second;
    const saved = v.price - sale;
    const combined = (saved / v.price) * 100;
    const taxAmt = (sale * v.tax) / 100;
    const final = sale + taxAmt;
    const stacked = v.off2 > 0;
    return {
      primary: {
        label: v.tax > 0 ? 'Final price with tax' : 'Sale price',
        value: usd(final),
        n: final,
        fmt: 'usd',
        sub: `You save ${usd(saved)} (${pct(combined, 2)} off)`,
      },
      summary: stacked
        ? `${pct(v.off)} off and then another ${pct(v.off2)} off takes ${usd(v.price)} down to ${usd(sale)}. That is ${pct(combined, 2)} off in total, not ${pct(v.off + v.off2)}.`
        : `${pct(v.off)} off ${usd(v.price)} saves ${usd(saved)}, so you pay ${usd(sale)}${v.tax > 0 ? ` plus ${usd(taxAmt)} tax` : ''}.`,
      items: [
        { label: 'You save', value: usd(saved), tone: 'good' },
        ...(stacked
          ? [
              { label: 'Price after first discount', value: usd(after1), hint: `${pct(v.off)} off` },
              { label: 'Combined discount', value: pct(combined, 2), hint: `Less than ${pct(v.off)} + ${pct(v.off2)}` },
            ]
          : []),
        ...(v.tax > 0
          ? [
              { label: 'Price before tax', value: usd(sale) },
              { label: 'Sales tax', value: usd(taxAmt), hint: `${pct(v.tax, 3)} of ${usd(sale)}` },
            ]
          : []),
      ],
      table: {
        title: `Common discounts on ${usd(v.price)}`,
        columns: ['Discount', 'You save', 'Sale price'],
        rows: [10, 15, 20, 25, 30, 40, 50, 60, 70, 75].map((d) => [`${d}% off`, usd((v.price * d) / 100), usd(v.price * (1 - d / 100))]),
        note: 'Before sales tax.',
      },
      steps: [
        `Discount = ${usd(v.price)} × ${num(v.off)} ÷ 100 = ${usd(first)}`,
        `Price after discount = ${usd(v.price)} − ${usd(first)} = ${usd(after1)}`,
        ...(stacked ? [`Extra discount = ${usd(after1)} × ${num(v.off2)} ÷ 100 = ${usd(second)}, leaving ${usd(sale)}`] : []),
        ...(v.tax > 0 ? [`Sales tax = ${usd(sale)} × ${num(v.tax, 3)} ÷ 100 = ${usd(taxAmt)}`, `Final price = ${usd(sale)} + ${usd(taxAmt)} = ${usd(final)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Extra 10% off coupon', change: (v) => inPriceMode(v, { off2: 10 }) },
    { label: 'Extra 20% off coupon', change: (v) => inPriceMode(v, { off2: 20 }) },
    { label: '50% off', change: (v) => inPriceMode(v, { off: 50 }) },
  ],
};

export const page: CalcPage = {
  slug: 'discount-calculator',
  name: 'Discount Calculator',
  category: 'everyday',
  title: 'Discount Calculator: Sale Price & Percent Off',
  description:
    'Free discount calculator. Find the sale price and savings for any percent off, stack a second discount, add sales tax, or work out what percent off a deal is.',
  intro: 'Enter the original price and the percent off to get the sale price and how much you save. Add a second discount or sales tax if you need them.',
  aliases: ['percent off calculator', 'sale price calculator', 'markdown calculator', 'coupon calculator', 'double discount'],
  formula: 'Sale price = original price × (1 − discount % ÷ 100)\nSavings = original price − sale price\nPercent off = savings ÷ original price × 100',
  sections: [
    {
      heading: 'How to calculate a discount',
      html: `<p>Turn the percent into a decimal, multiply by the original price to get the savings, and subtract.</p>
<p><strong>Example:</strong> a $120.00 jacket is 25% off. The savings are $120.00 × 0.25 = <strong>$30.00</strong>, so the sale price is $120.00 − $30.00 = <strong>$90.00</strong>.</p>
<p>A shortcut is to multiply by what you still pay. At 25% off you pay 75%, and $120.00 × 0.75 = $90.00.</p>
<p>The table under the result lists the savings and sale price for the same item at every common discount from 10% to 75%, which helps when a store runs a tiered sale.</p>`,
    },
    {
      heading: 'Stacked discounts are not added together',
      html: `<p>When a store takes 25% off and then an extra 20% off at the register, the second discount applies to the already reduced price. On a $120.00 item the first discount leaves $90.00, and 20% off $90.00 is $18.00. You pay $72.00, which is 40% off in total, not 45%.</p>
<p>The order does not matter: 20% then 25% gives the same $72.00. The combined rate is 1 − (1 − 0.25) × (1 − 0.20) = 0.40.</p>
<table><thead><tr><th>First discount</th><th>Extra discount</th><th>Combined</th></tr></thead><tbody>
<tr><td>20%</td><td>10%</td><td>28%</td></tr>
<tr><td>25%</td><td>20%</td><td>40%</td></tr>
<tr><td>30%</td><td>20%</td><td>44%</td></tr>
<tr><td>40%</td><td>20%</td><td>52%</td></tr>
<tr><td>50%</td><td>50%</td><td>75%</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Finding the percent off',
      html: `<p>Switch to <em>Percent off</em> when you know both prices. Subtract the sale price from the original price and divide by the original price. An item marked down from $120.00 to $84.00 saves $36.00, and $36.00 ÷ $120.00 = 0.30, so it is <strong>30% off</strong>.</p>
<p>Always divide by the original price. Dividing by the sale price gives the markup needed to get back to the old price, which is a larger number.</p>`,
    },
    {
      heading: 'Discounts and sales tax',
      html: `<p>In most US states sales tax is charged on the price after a store discount or store coupon, so the calculator applies tax last. Manufacturer coupons are treated differently in some states, where tax is due on the price before the coupon. Enter your combined state and local rate, or look it up with the <a href="/sales-tax-calculator/">sales tax calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate 20% off a price?', a: 'Multiply the price by 0.80. For a $50 item, $50 × 0.80 = $40, so you save $10.' },
    { q: 'What is 30% off $80?', a: '30% of $80 is $24, so the sale price is $56.' },
    { q: 'Is 50% off plus 20% off the same as 70% off?', a: 'No. The second discount applies to the reduced price, so 50% off and then 20% off equals 60% off. A $100 item costs $40, not $30.' },
    { q: 'How do I find the original price from the sale price?', a: 'Divide the sale price by 1 minus the discount as a decimal. An item that costs $60 after 25% off was $60 ÷ 0.75 = $80. The <a href="/percentage-calculator/">percentage calculator</a> has a mode for this.' },
    { q: 'Is sales tax charged before or after a discount?', a: 'After, for store discounts and store coupons in most states. Tax on a $90 sale price at 7% is $6.30, for a total of $96.30.' },
  ],
  related: ['percentage-calculator', 'sales-tax-calculator', 'tip-calculator', 'unit-price-calculator', 'percentage-change-calculator', 'markup-calculator'],
  updated: '2026-12-30',
};
