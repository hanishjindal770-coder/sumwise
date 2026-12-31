import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

const BAG_CUFT = 2;

export const calc: CalcLogic = {
  fields: [
    {
      id: 'shape',
      label: 'Bed shape',
      type: 'select',
      segmented: true,
      default: 'rectangle',
      options: [
        { value: 'rectangle', label: 'Rectangle' },
        { value: 'circle', label: 'Circle' },
        { value: 'area', label: 'I know the sq ft' },
      ],
    },
    { id: 'length', label: 'Length', type: 'number', default: 20, min: 0.1, max: 10000, suffix: 'ft', half: true, showIf: { shape: 'rectangle' } },
    { id: 'width', label: 'Width', type: 'number', default: 10, min: 0.1, max: 10000, suffix: 'ft', half: true, showIf: { shape: 'rectangle' } },
    { id: 'diameter', label: 'Diameter', type: 'number', default: 12, min: 0.1, max: 10000, suffix: 'ft', showIf: { shape: 'circle' } },
    { id: 'sqft', label: 'Area', type: 'number', default: 200, min: 0.1, max: 10000000, suffix: 'sq ft', showIf: { shape: 'area' } },
    { id: 'depth', label: 'Mulch depth', type: 'number', default: 3, min: 0.25, max: 24, suffix: 'in', help: '2 to 3 in for most beds. 3 to 4 in for coarse bark or weed control.' },
    { id: 'pricebulk', label: 'Bulk price per cubic yard', type: 'number', default: 35, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter your quote.' },
    { id: 'delivery', label: 'Bulk delivery fee', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional' },
    { id: 'pricebag', label: 'Price per 2 cu ft bag', type: 'number', default: 4, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter the store price.' },
  ],
  compute(v) {
    const area = v.shape === 'rectangle' ? v.length * v.width : v.shape === 'circle' ? Math.PI * (v.diameter / 2) ** 2 : v.sqft;
    const cuft = area * (v.depth / 12);
    const yards = cuft / 27;
    const bags = Math.ceil(cuft / BAG_CUFT - 1e-9);
    // Bulk suppliers commonly sell in half-yard steps.
    const orderYards = Math.max(0.5, Math.ceil(yards * 2 - 1e-9) / 2);
    const bulkCost = orderYards * v.pricebulk + v.delivery;
    const bagCost = bags * v.pricebag;
    const compare = v.pricebulk > 0 && v.pricebag > 0;
    const cheaper = bulkCost < bagCost ? 'bulk' : bulkCost > bagCost ? 'bagged' : 'same';
    const areaLine =
      v.shape === 'rectangle'
        ? `Area = ${num(v.length, 2)} × ${num(v.width, 2)} = ${num(area, 2)} sq ft`
        : v.shape === 'circle'
          ? `Area = π × (${num(v.diameter, 2)} ÷ 2)² = ${num(area, 2)} sq ft`
          : `Area = ${num(area, 2)} sq ft`;
    return {
      primary: { label: 'Mulch needed', value: `${num(yards, 2)} cubic yards`, n: yards, fmt: 'num', sub: `${num(cuft, 1)} cubic feet, or ${plural(bags, 'bag')} of 2 cu ft` },
      summary: `Covering ${num(area, 0)} sq ft at ${num(v.depth, 2)} in deep takes ${num(yards, 2)} cubic yards of mulch, which is ${plural(bags, 'bag')} of 2 cubic feet.${
        compare ? (cheaper === 'same' ? ' Bulk and bagged cost the same at these prices.' : ` At these prices ${cheaper} mulch is cheaper by ${usd(Math.abs(bulkCost - bagCost))}.`) : ''
      }`,
      items: [
        { label: '2 cu ft bags', value: num(bags), hint: `${num(cuft, 1)} cu ft ÷ 2, rounded up` },
        { label: 'Bulk order', value: `${num(orderYards, 1)} cubic yards`, hint: 'Rounded up to the next half yard' },
        { label: 'Area covered', value: `${num(area, 1)} sq ft` },
        ...(v.pricebulk > 0 ? [{ label: 'Bulk cost', value: usd(bulkCost), hint: `${num(orderYards, 1)} cu yd × ${usd(v.pricebulk)}${v.delivery > 0 ? ` + ${usd(v.delivery)} delivery` : ''}`, ...(compare && cheaper === 'bulk' ? { tone: 'good' as const } : {}) }] : []),
        ...(v.pricebag > 0 ? [{ label: 'Bagged cost', value: usd(bagCost), hint: `${num(bags)} bags × ${usd(v.pricebag)}`, ...(compare && cheaper === 'bagged' ? { tone: 'good' as const } : {}) }] : []),
      ],
      ...(compare
        ? {
            chart: {
              type: 'bars' as const,
              format: 'usd' as const,
              bars: [
                { label: 'Bulk', value: bulkCost, display: usd(bulkCost) },
                { label: 'Bagged', value: bagCost, display: usd(bagCost) },
              ],
            },
            chartTitle: 'Bulk vs. bagged cost',
          }
        : {}),
      steps: [
        areaLine,
        `Volume = ${num(area, 2)} sq ft × (${num(v.depth, 2)} in ÷ 12) = ${num(cuft, 2)} cu ft`,
        `Cubic yards = ${num(cuft, 2)} ÷ 27 = ${num(yards, 2)}`,
        `Bags = ${num(cuft, 2)} ÷ 2 = ${num(cuft / 2, 2)}, rounded up to ${num(bags)}`,
      ],
    };
  },
  whatIf: [
    { label: '2 in deep', change: (v) => ({ ...v, depth: 2 }) },
    { label: '4 in deep', change: (v) => ({ ...v, depth: 4 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'mulch-calculator',
  name: 'Mulch Calculator',
  category: 'home-diy',
  title: 'Mulch Calculator: Cubic Yards, Bags & Bulk vs Bagged',
  description:
    'Free mulch calculator. Enter the bed size and depth to get cubic yards and the number of 2 cu ft bags, then compare the cost of bulk and bagged mulch.',
  intro: 'Enter the size of your beds and how deep you want the mulch. The calculator gives cubic yards, 2 cubic foot bags and a bulk versus bagged cost comparison.',
  aliases: ['how much mulch do i need', 'mulch estimator', 'cubic yards of mulch', 'bags of mulch', 'bark calculator', 'wood chip calculator'],
  formula: 'Cubic feet  = area (sq ft) × depth (in) ÷ 12\nCubic yards = cubic feet ÷ 27\nBags        = cubic feet ÷ 2, rounded up',
  sections: [
    {
      heading: 'How to calculate mulch',
      html: `<p>Mulch is sold by volume. Multiply the bed area in square feet by the depth in feet to get cubic feet. Depth is measured in inches, so divide it by 12 first. Divide cubic feet by 27 for cubic yards, which is how landscape suppliers sell bulk mulch, or by 2 for the standard 2 cubic foot bag.</p>
<p>A quick check: <strong>one cubic yard covers 324 square feet at 1 inch deep</strong>. That is 162 sq ft at 2 in, 108 sq ft at 3 in and 81 sq ft at 4 in.</p>
<p>For several beds, work out each area and add them. The <a href="/square-footage-calculator/">square footage calculator</a> handles rectangles, triangles and circles in one list.</p>`,
    },
    {
      heading: 'Worked example: 20 × 10 ft bed',
      html: `<ul>
<li>Area = 20 × 10 = 200 sq ft</li>
<li>Volume = 200 × (3 ÷ 12) = 50 cubic feet</li>
<li>Cubic yards = 50 ÷ 27 = <strong>1.85 cubic yards</strong></li>
<li>Bags = 50 ÷ 2 = <strong>25 bags</strong></li>
</ul>
<p>At $4 per bag the bagged mulch costs $100. A bulk order rounds up to 2 cubic yards, which is $70 at $35 per yard before any delivery fee.</p>`,
    },
    {
      heading: 'Coverage chart',
      html: `<table><thead><tr><th>Depth</th><th>1 cubic yard covers</th><th>One 2 cu ft bag covers</th></tr></thead><tbody>
<tr><td>1 in</td><td>324 sq ft</td><td>24 sq ft</td></tr>
<tr><td>2 in</td><td>162 sq ft</td><td>12 sq ft</td></tr>
<tr><td>3 in</td><td>108 sq ft</td><td>8 sq ft</td></tr>
<tr><td>4 in</td><td>81 sq ft</td><td>6 sq ft</td></tr>
</tbody></table>
<p>One cubic yard equals 13.5 bags of 2 cubic feet.</p>`,
    },
    {
      heading: 'How deep, and bulk or bagged?',
      html: `<p>University extension services generally recommend 2 to 4 inches of organic mulch. Use about 2 inches of fine mulch such as shredded hardwood and 3 to 4 inches of coarse bark or wood chips. Deeper layers can keep water and air from reaching roots. Keep mulch a few inches away from tree trunks and plant stems, and do not pile it against siding.</p>
<p>When you top up an existing bed, measure what is left and enter only the depth you are adding. One inch is often enough to refresh the color.</p>
<p>Bulk mulch usually costs less per cubic yard, but delivery fees can erase the saving on small orders. Bags are easier to carry to a back yard and store if you have some left. A full-size pickup bed holds roughly 2 cubic yards of mulch. Enter a delivery fee above to see which option is cheaper for your job.</p>`,
    },
  ],
  faqs: [
    { q: 'How many bags of mulch are in a cubic yard?', a: 'A cubic yard is 27 cubic feet, so it takes 13.5 bags of 2 cubic feet or 9 bags of 3 cubic feet.' },
    { q: 'How much does a cubic yard of mulch cover?', a: 'One cubic yard covers 324 sq ft at 1 in deep, 162 sq ft at 2 in, 108 sq ft at 3 in and 81 sq ft at 4 in.' },
    { q: 'How deep should mulch be?', a: 'Spread 2 to 3 inches in most planting beds and up to 4 inches of coarse bark where weed control matters most. More than 4 inches can hold too much moisture against roots and stems.' },
    { q: 'How many square feet does a 2 cubic foot bag of mulch cover?', a: 'One 2 cu ft bag covers 12 sq ft at 2 in deep or 8 sq ft at 3 in deep.' },
    { q: 'Is it cheaper to buy mulch in bulk or in bags?', a: 'Bulk is usually cheaper per cubic yard once you need about 2 cubic yards or more. For small beds the delivery fee often makes bags the cheaper choice.' },
  ],
  related: ['gravel-calculator', 'square-footage-calculator', 'concrete-calculator', 'volume-calculator', 'area-calculator'],
  updated: '2026-12-30',
};
