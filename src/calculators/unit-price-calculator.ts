import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, pct, usd } from '../lib/format';

// Each unit belongs to a family and has a size in that family's base unit (oz, fl oz, or 1 item).
const UNITS: Record<string, { label: string; many: string; family: 'weight' | 'volume' | 'count'; size: number }> = {
  oz: { label: 'oz', many: 'oz', family: 'weight', size: 1 },
  lb: { label: 'lb', many: 'lb', family: 'weight', size: 16 },
  g: { label: 'g', many: 'g', family: 'weight', size: 1 / 28.349523125 },
  kg: { label: 'kg', many: 'kg', family: 'weight', size: 1000 / 28.349523125 },
  floz: { label: 'fl oz', many: 'fl oz', family: 'volume', size: 1 },
  pt: { label: 'pint', many: 'pints', family: 'volume', size: 16 },
  qt: { label: 'quart', many: 'quarts', family: 'volume', size: 32 },
  gal: { label: 'gallon', many: 'gallons', family: 'volume', size: 128 },
  ml: { label: 'mL', many: 'mL', family: 'volume', size: 1 / 29.5735295625 },
  l: { label: 'liter', many: 'liters', family: 'volume', size: 1000 / 29.5735295625 },
  each: { label: 'item', many: 'items', family: 'count', size: 1 },
  dozen: { label: 'dozen', many: 'dozen', family: 'count', size: 12 },
};
/** "12 oz", "1 liter", "2.5 liters" */
const amount = (q: number, u: { label: string; many: string }, d = 3) => `${num(q, d)} ${q === 1 ? u.label : u.many}`;
const FAMILY = { weight: 'weight', volume: 'liquid volume', count: 'count' };
const money = (x: number) => (x < 1 ? usd(x, 3) : usd(x));

export const calc: CalcLogic = {
  fields: [
    {
      id: 'products',
      label: 'Products to compare',
      type: 'rows',
      addLabel: 'Add product',
      maxRows: 12,
      columns: [
        { id: 'name', label: 'Product (optional)', type: 'text', default: '', placeholder: 'Product' },
        { id: 'price', label: 'Price', type: 'number', default: 0, min: 0, max: 10000000, prefix: '$' },
        { id: 'qty', label: 'Quantity', type: 'number', default: 0, min: 0, max: 10000000 },
        { id: 'unit', label: 'Unit', type: 'select', default: 'oz', options: Object.entries(UNITS).map(([value, u]) => ({ value, label: u.label })) },
      ],
      default: [
        { name: 'Regular box', price: 3.99, qty: 12, unit: 'oz' },
        { name: 'Family size', price: 5.49, qty: 18, unit: 'oz' },
        { name: 'Bulk bag', price: 7.99, qty: 2, unit: 'lb' },
      ],
    },
  ],
  compute(v) {
    const rows = (v.products as Values[]).filter((r) => r.qty > 0 && r.price > 0);
    if (!rows.length) return { error: 'Enter a price and a quantity greater than zero for at least one product.' };
    const families = [...new Set(rows.map((r) => UNITS[r.unit]?.family ?? 'count'))];
    if (families.length > 1)
      return { error: `These products use different kinds of units (${families.map((f) => FAMILY[f]).join(' and ')}), so they cannot be compared directly. Pick units of the same kind for every row, for example all weights or all fluid volumes.` };

    // Report prices in the unit of the first row.
    const shown = UNITS[rows[0].unit] ?? UNITS.each;
    const list = rows
      .map((r, i) => {
        const u = UNITS[r.unit] ?? UNITS.each;
        const inShown = (r.qty * u.size) / shown.size;
        return { name: r.name || `Product ${i + 1}`, price: r.price, qty: r.qty, unit: u, inShown, per: r.price / inShown };
      })
      .sort((a, b) => a.per - b.per);
    const best = list[0];
    const worst = list[list.length - 1];
    const many = list.length > 1;
    const largest = list.reduce((m, p) => (p.inShown > m.inShown ? p : m), list[0]);
    const tie = many && Math.abs(list[1].per - best.per) < 1e-9;
    const more = (x: number) => (x / best.per - 1) * 100;
    return {
      primary: {
        label: many ? 'Best value' : 'Unit price',
        value: many ? (tie ? 'It is a tie' : best.name) : `${money(best.per)} / ${shown.label}`,
        n: best.per,
        sub: many ? `${money(best.per)} per ${shown.label}` : `${usd(best.price)} for ${amount(best.qty, best.unit)}`,
      },
      summary: many
        ? tie
          ? `${best.name} and ${list[1].name} cost the same per ${shown.label}: ${money(best.per)}.`
          : `${best.name} is the cheapest at ${money(best.per)} per ${shown.label}. ${worst.name} costs ${pct(more(worst.per), 1)} more for the same amount.`
        : `${best.name} costs ${money(best.per)} per ${shown.label}.`,
      items: list.map((p, i) => ({
        label: p.name,
        value: `${money(p.per)} / ${shown.label}`,
        hint: i === 0 || Math.abs(p.per - best.per) < 1e-9 ? (many ? 'Lowest unit price' : `${usd(p.price)} ÷ ${num(p.inShown, 3)}`) : `${pct(more(p.per), 1)} more than the cheapest`,
        tone: many && Math.abs(p.per - best.per) < 1e-9 ? ('good' as const) : undefined,
      })),
      chart: many
        ? {
            type: 'bars',
            bars: list.map((p) => ({
              label: p.name,
              value: p.per,
              display: `${money(p.per)} / ${shown.label}${Math.abs(p.per - best.per) < 1e-9 ? ' · cheapest' : ''}`,
            })),
          }
        : undefined,
      chartTitle: many ? `Price per ${shown.label} (shorter bar is the better deal)` : undefined,
      table: many
        ? {
            title: `What ${amount(largest.inShown, shown, 2)} would cost at each unit price`,
            columns: ['Product', 'Package', `Per ${shown.label}`, 'Cost for the same amount'],
            rows: list.map((p) => [p.name, `${usd(p.price)} for ${amount(p.qty, p.unit)}`, money(p.per), usd(p.per * largest.inShown)]),
            note: `Uses the size of the largest package (${largest.name}) so the totals can be compared like for like.`,
          }
        : undefined,
      steps: [
        ...list.map((p) =>
          p.unit === shown
            ? `${p.name}: ${usd(p.price)} ÷ ${amount(p.qty, shown)} = ${money(p.per)} per ${shown.label}`
            : `${p.name}: ${amount(p.qty, p.unit)} = ${amount(p.inShown, shown)}, so ${usd(p.price)} ÷ ${num(p.inShown, 3)} = ${money(p.per)} per ${shown.label}`,
        ),
        ...(many && !tie ? [`Lowest unit price: ${best.name} at ${money(best.per)} per ${shown.label}`] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'unit-price-calculator',
  name: 'Unit Price Calculator',
  category: 'everyday',
  title: 'Unit Price Calculator: Compare Price Per Ounce',
  description:
    'Free unit price calculator. Enter the price and size of each product to compare cost per ounce, pound, fluid ounce or item and see which is the better buy.',
  intro: 'Enter the price and package size of each product. The calculator converts the sizes to one unit and shows which costs the least per unit.',
  aliases: ['price per ounce calculator', 'price per unit', 'cost per ounce', 'best buy calculator', 'price comparison calculator', 'price per pound'],
  formula: 'Unit price = package price ÷ quantity',
  sections: [
    {
      heading: 'How to use the unit price calculator',
      html: `<ol>
<li>Add a row for each package you are comparing. A name is optional but makes the result easier to read.</li>
<li>Enter the shelf price and the size printed on the package, then pick the unit.</li>
<li>Units can differ between rows as long as they measure the same thing. Ounces and pounds can be mixed, and so can fluid ounces, quarts, gallons, milliliters and liters. The answer is given in the unit of the first row.</li>
</ol>
<p>For multipacks, enter the total. Six 12 fl oz cans are 72 fl oz, and you can type <em>6*12</em> in the quantity box. For paper goods, compare by sheet count or square feet instead of rolls, because roll sizes differ.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Three sizes of the same cereal:</p>
<table><thead><tr><th>Package</th><th>Price</th><th>Size</th><th>Price per ounce</th></tr></thead><tbody>
<tr><td>Regular box</td><td>$3.99</td><td>12 oz</td><td>$0.333</td></tr>
<tr><td>Family size</td><td>$5.49</td><td>18 oz</td><td>$0.305</td></tr>
<tr><td>Bulk bag</td><td>$7.99</td><td>2 lb (32 oz)</td><td>$0.250</td></tr>
</tbody></table>
<p>The bulk bag is the cheapest per ounce. The regular box costs 33.2% more for the same amount of cereal. Buying 32 ounces at the regular box’s unit price would cost $10.64 instead of $7.99.</p>`,
    },
    {
      heading: 'When the lowest unit price is not the best buy',
      html: `<ul>
<li><strong>Waste.</strong> A larger package only saves money if you use it before it spoils. Throwing away a third of the bulk bag wipes out its advantage.</li>
<li><strong>Bigger is not always cheaper.</strong> Stores sometimes price the mid-size package lowest per unit, especially during sales. Check each time.</li>
<li><strong>Concentration.</strong> Detergent and cleaning products vary in strength. Compare cost per load or per use when the label gives it.</li>
<li><strong>Coupons and loyalty prices.</strong> Enter the price you will pay after the discount, not the shelf price.</li>
<li><strong>Quality.</strong> Unit price compares quantity only. It says nothing about whether two brands are equally good.</li>
</ul>`,
    },
    {
      heading: 'Reading shelf tags',
      html: `<p>Many US stores print a unit price on the shelf label, usually in small type beside the item price. Some states require it and others leave it to the retailer, so the units are not always consistent. One tag may show price per ounce and the next price per pound or per 100 count. When the tags do not match, divide the price by the quantity yourself or enter both products here.</p>
<p>Useful conversions: 1 pound is 16 ounces, 1 gallon is 128 fluid ounces, 1 quart is 32 fluid ounces, and 1 liter is 33.8 fluid ounces.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate unit price?', a: 'Divide the price by the quantity. A $5.49 box that holds 18 ounces costs 5.49 ÷ 18 = $0.305 per ounce.' },
    { q: 'How do I compare prices when the units are different?', a: 'Convert both sizes to the same unit first. A 2 lb bag is 32 oz, so $7.99 ÷ 32 = $0.250 per ounce, which you can compare with a box priced per ounce. The calculator does this conversion for you.' },
    { q: 'Is buying in bulk always cheaper?', a: 'No. Larger packages usually have a lower unit price, but sales, store brands and mid-size packages often beat them. Comparing unit prices is the only way to know.' },
    { q: 'Can I compare ounces with fluid ounces?', a: 'No. Ounces measure weight and fluid ounces measure volume, so they are not interchangeable. Compare products sold by weight with each other, and products sold by volume with each other.' },
    { q: 'How do I work out the price per item in a multipack?', a: 'Choose the item unit and enter the number of pieces. A 24-pack for $8.88 is $0.37 per item.' },
  ],
  related: ['discount-calculator', 'percentage-calculator', 'tip-calculator', 'weight-converter', 'volume-converter', 'cooking-converter'],
  updated: '2026-12-30',
  sources: [{ label: 'NIST: Unit pricing guide (SP 1181)', url: 'https://www.nist.gov/publications/unit-pricing-guide' }],
};
