import type { CalcLogic, CalcPage } from '../lib/types';
import { num, usd } from '../lib/format';

// Typical loose bulk densities in pounds per cubic yard. Actual weight varies with moisture and the quarry.
const MATERIALS: Record<string, { label: string; lb: number }> = {
  crushed: { label: 'Crushed stone', lb: 2700 },
  pea: { label: 'Pea gravel', lb: 2800 },
  river: { label: 'River rock', lb: 2700 },
  sand: { label: 'Sand', lb: 2700 },
  topsoil: { label: 'Topsoil', lb: 2200 },
};

export const calc: CalcLogic = {
  fields: [
    {
      id: 'material',
      label: 'Material',
      type: 'select',
      default: 'crushed',
      options: Object.entries(MATERIALS).map(([value, m]) => ({ value, label: `${m.label} (about ${num(m.lb / 2000, 2)} tons per cu yd)` })),
    },
    {
      id: 'shape',
      label: 'Area shape',
      type: 'select',
      segmented: true,
      default: 'rectangle',
      options: [
        { value: 'rectangle', label: 'Rectangle' },
        { value: 'circle', label: 'Circle' },
        { value: 'area', label: 'I know the sq ft' },
      ],
    },
    { id: 'length', label: 'Length', type: 'number', default: 40, min: 0.1, max: 100000, suffix: 'ft', half: true, showIf: { shape: 'rectangle' } },
    { id: 'width', label: 'Width', type: 'number', default: 10, min: 0.1, max: 100000, suffix: 'ft', half: true, showIf: { shape: 'rectangle' } },
    { id: 'diameter', label: 'Diameter', type: 'number', default: 12, min: 0.1, max: 100000, suffix: 'ft', showIf: { shape: 'circle' } },
    { id: 'sqft', label: 'Area', type: 'number', default: 400, min: 0.1, max: 100000000, suffix: 'sq ft', showIf: { shape: 'area' } },
    { id: 'depth', label: 'Depth', type: 'number', default: 4, min: 0.25, max: 120, suffix: 'in', half: true },
    { id: 'waste', label: 'Extra for compaction and waste', type: 'number', default: 10, min: 0, max: 50, suffix: '%', optional: true, half: true },
    { id: 'price', label: 'Price per ton', type: 'number', default: 45, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter your quote.' },
    { id: 'delivery', label: 'Delivery fee', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional' },
  ],
  compute(v) {
    const m = MATERIALS[v.material] ?? MATERIALS.crushed;
    const area = v.shape === 'rectangle' ? v.length * v.width : v.shape === 'circle' ? Math.PI * (v.diameter / 2) ** 2 : v.sqft;
    const net = area * (v.depth / 12);
    const cuft = net * (1 + v.waste / 100);
    const yards = cuft / 27;
    const pounds = yards * m.lb;
    const tons = pounds / 2000;
    const cost = tons * v.price + v.delivery;
    const name = m.label.toLowerCase();
    const areaLine =
      v.shape === 'rectangle'
        ? `Area = ${num(v.length, 2)} × ${num(v.width, 2)} = ${num(area, 2)} sq ft`
        : v.shape === 'circle'
          ? `Area = π × (${num(v.diameter, 2)} ÷ 2)² = ${num(area, 2)} sq ft`
          : `Area = ${num(area, 2)} sq ft`;
    return {
      primary: { label: `${m.label} needed`, value: `${num(tons, 2)} tons`, n: tons, fmt: 'num', sub: `${num(yards, 2)} cubic yards` },
      summary: `Covering ${num(area, 0)} sq ft at ${num(v.depth, 2)} in deep takes ${num(yards, 2)} cubic yards of ${name}, which weighs about ${num(tons, 2)} tons.`,
      items: [
        { label: 'Cubic yards', value: num(yards, 2), ...(v.waste > 0 ? { hint: `Includes ${num(v.waste, 1)}% extra` } : {}) },
        { label: 'Cubic feet', value: num(cuft, 1) },
        { label: 'Weight', value: `${num(pounds, 0)} lb`, hint: `At about ${num(m.lb)} lb per cubic yard` },
        { label: '0.5 cu ft bags', value: num(Math.ceil(cuft / 0.5 - 1e-9)), hint: 'The usual bag size at home centers' },
        ...(v.price > 0 ? [{ label: 'Estimated cost', value: usd(cost), hint: `${num(tons, 2)} tons × ${usd(v.price)}${v.delivery > 0 ? ` + ${usd(v.delivery)} delivery` : ''}` }] : []),
      ],
      steps: [
        areaLine,
        `Volume = ${num(area, 2)} sq ft × (${num(v.depth, 2)} in ÷ 12) = ${num(net, 2)} cu ft`,
        ...(v.waste > 0 ? [`Add ${num(v.waste, 1)}%: ${num(net, 2)} × ${num(1 + v.waste / 100, 3)} = ${num(cuft, 2)} cu ft`] : []),
        `Cubic yards = ${num(cuft, 2)} ÷ 27 = ${num(yards, 2)}`,
        `Tons = ${num(yards, 2)} cu yd × ${num(m.lb)} lb ÷ 2,000 = ${num(tons, 2)}`,
      ],
      notes: ['Densities are typical values for loose, dry to damp material. Wet material weighs more. Ask your supplier for their tons-per-yard figure if you are ordering by weight.'],
    };
  },
  whatIf: [
    { label: '2 in deep', change: (v) => ({ ...v, depth: 2 }) },
    { label: '6 in deep', change: (v) => ({ ...v, depth: 6 }) },
    { label: 'No extra for compaction', change: (v) => ({ ...v, waste: 0 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'gravel-calculator',
  name: 'Gravel Calculator',
  category: 'home-diy',
  title: 'Gravel Calculator: Cubic Yards & Tons of Stone or Sand',
  description:
    'Free gravel calculator. Enter area and depth to get cubic yards and tons of crushed stone, pea gravel, river rock, sand or topsoil, with a cost estimate.',
  intro: 'Enter the area, the depth and the material. The calculator gives cubic yards and tons, the two units suppliers sell by, plus a cost estimate.',
  aliases: ['how much gravel do i need', 'crushed stone calculator', 'pea gravel calculator', 'sand calculator', 'topsoil calculator', 'driveway gravel calculator', 'tons of gravel', 'rock calculator'],
  formula: 'Cubic yards = area (sq ft) × depth (in) ÷ 12 ÷ 27\nTons        = cubic yards × density (lb per cu yd) ÷ 2,000',
  sections: [
    {
      heading: 'How to calculate gravel',
      html: `<p>Find the volume first. Multiply the area in square feet by the depth in inches and divide by 12 to get cubic feet. Divide by 27 for cubic yards.</p>
<p>Quarries and landscape yards often sell by the ton, so the calculator converts volume to weight with a typical density for the material you choose. A US ton is 2,000 pounds.</p>
<p>The 10% extra covers compaction and loss. Crushed stone settles when you compact it, and some material ends up pressed into the soil or spread past the edges. Leave it at 10% for driveways and bases. You can lower it for decorative rock laid over landscape fabric.</p>`,
    },
    {
      heading: 'Worked example: gravel driveway',
      html: `<p>A driveway 40 ft long and 10 ft wide with 4 in of crushed stone:</p>
<ul>
<li>Area = 40 × 10 = 400 sq ft</li>
<li>Volume = 400 × (4 ÷ 12) = 133.33 cubic feet</li>
<li>With 10% extra = 146.67 cubic feet</li>
<li>Cubic yards = 146.67 ÷ 27 = <strong>5.43 cubic yards</strong></li>
<li>Tons = 5.43 × 2,700 ÷ 2,000 = <strong>7.33 tons</strong></li>
</ul>
<p>At $45 per ton the stone costs about $330 before delivery.</p>`,
    },
    {
      heading: 'Material weights used',
      html: `<table><thead><tr><th>Material</th><th>Pounds per cubic yard</th><th>Tons per cubic yard</th></tr></thead><tbody>
<tr><td>Crushed stone</td><td>2,700</td><td>1.35</td></tr>
<tr><td>Pea gravel</td><td>2,800</td><td>1.40</td></tr>
<tr><td>River rock</td><td>2,700</td><td>1.35</td></tr>
<tr><td>Sand</td><td>2,700</td><td>1.35</td></tr>
<tr><td>Topsoil</td><td>2,200</td><td>1.10</td></tr>
</tbody></table>
<p>These are typical figures. Real loads vary by roughly 10 to 15% with moisture, stone type and grading. Wet sand and wet topsoil are much heavier than dry. Your supplier knows the conversion for their own product.</p>`,
    },
    {
      heading: 'Common depths and ordering tips',
      html: `<ul>
<li><strong>Decorative gravel and pea gravel paths:</strong> 2 to 3 in.</li>
<li><strong>Paver or patio base:</strong> 4 to 6 in of compacted crushed stone, plus about 1 in of bedding sand.</li>
<li><strong>Gravel driveway:</strong> 4 to 6 in for a top-up over an existing base. A new driveway is built in layers and often totals 8 to 12 in.</li>
<li><strong>Topsoil for a new lawn:</strong> 4 to 6 in.</li>
</ul>
<p>One cubic yard covers 81 sq ft at 4 in deep. Bulk delivery is far cheaper than bags for anything over about half a yard. A cubic yard is 54 bags of 0.5 cubic feet. A half-ton pickup can carry the volume of a cubic yard of gravel but not the weight, so check your payload rating before you haul it yourself.</p>`,
    },
  ],
  faqs: [
    { q: 'How many tons of gravel are in a cubic yard?', a: 'A cubic yard of gravel weighs about 1.35 to 1.4 tons, or 2,700 to 2,800 pounds. The exact figure depends on the stone and how wet it is.' },
    { q: 'How much area does a ton of gravel cover?', a: 'One ton of crushed stone is about 0.74 cubic yards. It covers roughly 120 sq ft at 2 in deep, 80 sq ft at 3 in or 60 sq ft at 4 in.' },
    { q: 'How deep should gravel be for a driveway?', a: 'Use at least 4 in of compacted crushed stone to resurface an existing driveway. A new driveway built on bare soil usually needs 8 to 12 in in total, laid in layers from large stone up to finer stone.' },
    { q: 'How much does a cubic yard of gravel cover?', a: 'One cubic yard covers 162 sq ft at 2 in deep, 108 sq ft at 3 in and 81 sq ft at 4 in.' },
    { q: 'How many bags of gravel make a cubic yard?', a: 'It takes 54 bags of 0.5 cubic feet to make one cubic yard, since a cubic yard is 27 cubic feet.' },
  ],
  related: ['mulch-calculator', 'concrete-calculator', 'square-footage-calculator', 'volume-calculator', 'weight-converter'],
  updated: '2026-12-30',
};
