import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

const PITCHES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
const BUNDLES_PER_SQUARE = 3;
// Net coverage per roll, in squares (100 sq ft), after laps.
const UNDERLAYMENT: Record<string, { label: string; squares: number }> = {
  synthetic: { label: 'Synthetic (10 square roll)', squares: 10 },
  felt15: { label: 'No. 15 felt (4 square roll)', squares: 4 },
  felt30: { label: 'No. 30 felt (2 square roll)', squares: 2 },
};

const factor = (pitch: number) => Math.sqrt(1 + (pitch / 12) ** 2);

export const calc: CalcLogic = {
  fields: [
    { id: 'length', label: 'Building length', type: 'number', default: 50, min: 1, max: 10000, suffix: 'ft', half: true, help: 'Include roof overhangs' },
    { id: 'width', label: 'Building width', type: 'number', default: 30, min: 1, max: 10000, suffix: 'ft', half: true, help: 'Include roof overhangs' },
    {
      id: 'pitch',
      label: 'Roof pitch',
      type: 'select',
      default: '6',
      options: PITCHES.map((p) => ({ value: String(p), label: `${p}/12 (${num((Math.atan(p / 12) * 180) / Math.PI, 1)}°)` })),
      help: 'Inches of rise for every 12 inches of horizontal run',
    },
    { id: 'waste', label: 'Waste allowance', type: 'number', default: 10, min: 0, max: 50, suffix: '%', optional: true, half: true, help: '10% for a simple gable, 15% for hips and valleys' },
    {
      id: 'underlayment',
      label: 'Underlayment',
      type: 'select',
      default: 'synthetic',
      half: true,
      options: Object.entries(UNDERLAYMENT).map(([value, u]) => ({ value, label: u.label })),
    },
    { id: 'price', label: 'Price per bundle', type: 'number', default: 38, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter yours.' },
  ],
  compute(v) {
    const pitch = Number(v.pitch) || 6;
    const f = factor(pitch);
    const footprint = v.length * v.width;
    const roof = footprint * f;
    const withWaste = roof * (1 + v.waste / 100);
    const squares = withWaste / 100;
    const bundles = Math.ceil(squares * BUNDLES_PER_SQUARE - 1e-9);
    const u = UNDERLAYMENT[v.underlayment] ?? UNDERLAYMENT.synthetic;
    const rolls = Math.ceil(squares / u.squares - 1e-9);
    const cost = bundles * v.price;
    return {
      primary: { label: 'Shingles to buy', value: plural(bundles, 'bundle'), n: bundles, fmt: 'num', sub: `${num(squares, 2)} squares including ${num(v.waste, 1)}% waste` },
      summary: `A ${num(v.length, 1)} × ${num(v.width, 1)} ft footprint at a ${pitch}/12 pitch has ${num(roof, 0)} sq ft of roof. With waste that is ${num(squares, 2)} squares, or ${plural(bundles, 'bundle')} of shingles.`,
      items: [
        { label: 'Roof area', value: `${num(roof, 0)} sq ft`, hint: `Footprint ${num(footprint, 0)} sq ft × ${num(f, 3)} pitch factor` },
        { label: 'Roofing squares', value: num(roof / 100, 2), hint: `${num(squares, 2)} with waste. 1 square = 100 sq ft.` },
        { label: 'Underlayment', value: plural(rolls, 'roll'), hint: u.label },
        { label: 'Roof angle', value: `${num((Math.atan(pitch / 12) * 180) / Math.PI, 1)}°`, hint: pitch >= 8 ? 'Steep. Many roofers charge more above 7/12.' : pitch < 4 ? 'Low slope. Shingle makers require special underlayment from 2/12 up to 4/12.' : 'Walkable for most roofers' },
        ...(v.price > 0 ? [{ label: 'Shingle cost', value: usd(cost), hint: `${num(bundles)} bundles × ${usd(v.price)}. Ridge caps, starter strip, flashing and nails are extra.` }] : []),
      ],
      steps: [
        `Footprint = ${num(v.length, 2)} × ${num(v.width, 2)} = ${num(footprint, 1)} sq ft`,
        `Pitch factor = √(1 + (${pitch} ÷ 12)²) = ${num(f, 4)}`,
        `Roof area = ${num(footprint, 1)} × ${num(f, 4)} = ${num(roof, 1)} sq ft`,
        `Add ${num(v.waste, 1)}% waste: ${num(roof, 1)} × ${num(1 + v.waste / 100, 3)} = ${num(withWaste, 1)} sq ft = ${num(squares, 2)} squares`,
        `Bundles = ${num(squares, 2)} × 3 = ${num(squares * 3, 2)}, rounded up to ${num(bundles)}`,
        `Underlayment = ${num(squares, 2)} ÷ ${num(u.squares)} squares per roll = ${num(squares / u.squares, 2)}, rounded up to ${num(rolls)}`,
      ],
    };
  },
  whatIf: [
    { label: '4/12 pitch', change: (v) => ({ ...v, pitch: '4' }) },
    { label: '9/12 pitch', change: (v) => ({ ...v, pitch: '9' }) },
    { label: '15% waste (hips and valleys)', change: (v) => ({ ...v, waste: 15 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'roofing-calculator',
  name: 'Roofing Calculator',
  category: 'home-diy',
  title: 'Roofing Calculator: Roof Area, Squares & Shingle Bundles',
  description:
    'Free roofing calculator. Enter the building footprint and roof pitch to get roof area, roofing squares, bundles of shingles and rolls of underlayment.',
  intro: 'Enter the footprint of the building and the roof pitch. The calculator converts it to true roof area, roofing squares, bundles of shingles and underlayment rolls.',
  aliases: ['shingle calculator', 'roof area calculator', 'roofing squares calculator', 'how many bundles of shingles', 'roof pitch calculator', 'roof square footage'],
  formula: 'Roof area = footprint length × width × √(1 + (pitch ÷ 12)²)\nSquares   = roof area × (1 + waste %) ÷ 100\nBundles   = squares × 3, rounded up',
  sections: [
    {
      heading: 'How to calculate roof area from the ground',
      html: `<p>A sloped roof has more surface than the floor area under it. You can find the roof area without climbing on it by measuring the footprint and multiplying by a pitch factor.</p>
<ol>
<li><strong>Measure the footprint.</strong> Take the outside length and width of the building and add the overhang at each eave and rake. A 48 ft by 28 ft house with 1 ft overhangs has a 50 ft by 30 ft roof footprint.</li>
<li><strong>Find the pitch.</strong> Pitch is the rise in inches over 12 inches of run. Hold a level against a rafter in the attic, mark 12 in along it, and measure straight up from that mark to the rafter.</li>
<li><strong>Multiply by the pitch factor</strong> from the table below.</li>
</ol>
<p>The factor applies to gable and hip roofs alike, as long as every roof plane has the same pitch. For a roof with sections at different pitches, calculate each section separately and add the results.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 50 ft by 30 ft footprint with a 6/12 pitch:</p>
<ul>
<li>Footprint = 50 × 30 = 1,500 sq ft</li>
<li>Pitch factor for 6/12 = 1.118</li>
<li>Roof area = 1,500 × 1.118 = <strong>1,677 sq ft</strong></li>
<li>With 10% waste = 1,844.8 sq ft = 18.45 squares</li>
<li>Bundles = 18.45 × 3 = 55.3, so buy <strong>56 bundles</strong></li>
<li>Synthetic underlayment = 18.45 ÷ 10 = 1.84, so buy 2 rolls</li>
</ul>`,
    },
    {
      heading: 'Roof pitch factors',
      html: `<table><thead><tr><th>Pitch</th><th>Angle</th><th>Multiply footprint by</th></tr></thead><tbody>
<tr><td>3/12</td><td>14.0°</td><td>1.031</td></tr>
<tr><td>4/12</td><td>18.4°</td><td>1.054</td></tr>
<tr><td>5/12</td><td>22.6°</td><td>1.083</td></tr>
<tr><td>6/12</td><td>26.6°</td><td>1.118</td></tr>
<tr><td>8/12</td><td>33.7°</td><td>1.202</td></tr>
<tr><td>10/12</td><td>39.8°</td><td>1.302</td></tr>
<tr><td>12/12</td><td>45.0°</td><td>1.414</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Squares, bundles and what else to buy',
      html: `<p>Roofers measure in <strong>squares</strong>. One square is 100 square feet of roof. Standard three-tab and most architectural asphalt shingles are packed <strong>three bundles to the square</strong>, so each bundle covers about 33.3 square feet. Some heavy designer shingles need four or more bundles per square. Check the wrapper for the coverage.</p>
<p>Allow 10% waste on a simple gable roof and 15% on a roof with hips, valleys and dormers, where many shingles are cut at an angle.</p>
<p>The bundle count covers the field of the roof. You also need:</p>
<ul>
<li>Starter strip along the eaves and rakes.</li>
<li>Hip and ridge cap shingles, bought by the linear foot of ridge and hip.</li>
<li>Drip edge, flashing, roofing nails and vents.</li>
<li>Ice and water barrier along the eaves in cold climates, where building codes commonly require it.</li>
</ul>
<p>Asphalt shingles are intended for slopes of 2/12 and steeper, and manufacturers require extra underlayment between 2/12 and 4/12.</p>`,
    },
  ],
  faqs: [
    { q: 'How many bundles of shingles do I need for 1,000 square feet?', a: 'A 1,000 sq ft roof is 10 squares, which takes 30 bundles at three per square. With 10% waste, buy 33 bundles.' },
    { q: 'How many square feet does a bundle of shingles cover?', a: 'A standard bundle covers about 33.3 square feet, so three bundles cover one roofing square of 100 square feet.' },
    { q: 'What is a roofing square?', a: 'A roofing square is 100 square feet of roof surface. A 1,700 sq ft roof is 17 squares.' },
    { q: 'How do I calculate roof area from house square footage?', a: 'Multiply the footprint, including overhangs, by the pitch factor. For a 1,500 sq ft footprint with a 6/12 pitch, 1,500 × 1.118 = 1,677 sq ft of roof. For a two-story house use the footprint, not the total living area.' },
    { q: 'How many bundles of shingles are in a square?', a: 'Three bundles make one square for standard three-tab and most architectural shingles. Heavier premium shingles can take four or five bundles per square.' },
    { q: 'How much underlayment do I need?', a: 'Divide the roof squares, including waste, by the roll coverage. A typical synthetic roll covers 10 squares, a roll of No. 15 felt covers about 4 squares and a roll of No. 30 felt covers about 2.' },
  ],
  related: ['square-footage-calculator', 'drywall-calculator', 'board-foot-calculator', 'pythagorean-theorem-calculator', 'slope-calculator', 'paint-calculator'],
  updated: '2026-12-30',
};
