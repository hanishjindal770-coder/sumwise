import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, usd } from '../lib/format';

const SQFT_PER_ACRE = 43560;
const SQM_PER_SQFT = 0.09290304;

function areaOf(r: Values): number {
  if (r.shape === 'circle') return Math.PI * (r.a / 2) ** 2;
  if (r.shape === 'triangle') return (r.a * r.b) / 2;
  return r.a * r.b;
}

function working(r: Values): string {
  if (r.shape === 'circle') return `π × (${num(r.a, 2)} ÷ 2)²`;
  if (r.shape === 'triangle') return `${num(r.a, 2)} × ${num(r.b, 2)} ÷ 2`;
  return `${num(r.a, 2)} × ${num(r.b, 2)}`;
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'areas',
      label: 'Areas to measure',
      type: 'rows',
      addLabel: 'Add area',
      maxRows: 20,
      help: 'All sizes in feet. For inches type a sum such as 12+6/12 for 12 ft 6 in. A circle uses only the first size, as its diameter.',
      columns: [
        { id: 'name', label: 'Name (optional)', type: 'text', default: '', placeholder: 'Room or area' },
        {
          id: 'shape',
          label: 'Shape',
          type: 'select',
          default: 'rectangle',
          options: [
            { value: 'rectangle', label: 'Rectangle' },
            { value: 'triangle', label: 'Triangle' },
            { value: 'circle', label: 'Circle' },
          ],
        },
        { id: 'a', label: 'Length, base or diameter (ft)', type: 'number', default: 12, min: 0, max: 100000 },
        { id: 'b', label: 'Width or height (ft)', type: 'number', default: 10, min: 0, max: 100000, optional: true },
      ],
      default: [
        { name: 'Living room', shape: 'rectangle', a: 20, b: 15 },
        { name: 'Bedroom', shape: 'rectangle', a: 12, b: 11 },
        { name: 'Hallway', shape: 'rectangle', a: 12, b: 4 },
      ],
    },
    { id: 'waste', label: 'Extra for waste', type: 'number', default: 0, min: 0, max: 100, suffix: '%', optional: true, half: true, help: 'Optional. 5 to 15% is common for flooring and tile.' },
    { id: 'price', label: 'Price per sq ft', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional. Adds a cost estimate.' },
  ],
  compute(v) {
    const rows = (v.areas as Values[]).map((r): Values => ({ ...r, area: areaOf(r) })).filter((r) => r.area > 0);
    const total = rows.reduce((s, r) => s + r.area, 0);
    if (!total) return { error: 'Enter at least one area with sizes greater than zero. A rectangle or triangle needs both sizes.' };
    const withWaste = total * (1 + v.waste / 100);
    const hasWaste = v.waste > 0;
    const hasPrice = v.price > 0;
    const label = (r: Values, i: number) => r.name || `Area ${i + 1}`;
    return {
      primary: { label: 'Total area', value: `${num(total, 2)} sq ft`, n: total, fmt: 'num', sub: hasWaste ? `${num(withWaste, 2)} sq ft with ${num(v.waste, 1)}% waste` : `${num(rows.length)} ${rows.length === 1 ? 'area' : 'areas'} added together` },
      summary: `The ${rows.length === 1 ? 'area measures' : `${rows.length} areas add up to`} ${num(total, 2)} square feet, which is ${num(total / 9, 2)} square yards or ${num(total * SQM_PER_SQFT, 2)} square meters.`,
      items: [
        { label: 'Square yards', value: num(total / 9, 2), hint: 'sq ft ÷ 9' },
        { label: 'Square meters', value: num(total * SQM_PER_SQFT, 2), hint: 'sq ft × 0.0929' },
        { label: 'Acres', value: num(total / SQFT_PER_ACRE, 4), hint: 'sq ft ÷ 43,560' },
        { label: 'Square inches', value: num(total * 144, 0), hint: 'sq ft × 144' },
        ...(hasWaste ? [{ label: `With ${num(v.waste, 1)}% waste`, value: `${num(withWaste, 2)} sq ft`, hint: 'Amount of material to buy' }] : []),
        ...(hasPrice ? [{ label: 'Estimated cost', value: usd(withWaste * v.price), hint: `${num(withWaste, 2)} sq ft × ${usd(v.price)}` }] : []),
      ],
      ...(rows.length > 1
        ? {
            chart: { type: 'bars' as const, bars: rows.map((r, i) => ({ label: label(r, i), value: r.area, display: `${num(r.area, 1)} sq ft` })) },
            chartTitle: 'Square feet by area',
          }
        : {}),
      steps: [
        ...rows.map((r, i) => `${label(r, i)} (${r.shape}): ${working(r)} = ${num(r.area, 2)} sq ft`),
        ...(rows.length > 1 ? [`Total = ${rows.map((r) => num(r.area, 2)).join(' + ')} = ${num(total, 2)} sq ft`] : []),
        `Square yards = ${num(total, 2)} ÷ 9 = ${num(total / 9, 2)}`,
        ...(hasWaste ? [`With waste = ${num(total, 2)} × ${num(1 + v.waste / 100, 3)} = ${num(withWaste, 2)} sq ft`] : []),
        ...(hasPrice ? [`Cost = ${num(withWaste, 2)} × ${usd(v.price)} = ${usd(withWaste * v.price)}`] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'square-footage-calculator',
  name: 'Square Footage Calculator',
  category: 'home-diy',
  title: 'Square Footage Calculator: Sq Ft of Rooms & Any Shape',
  description:
    'Free square footage calculator. Add rectangles, triangles and circles to get total square feet, square yards, square meters and acres, plus a cost estimate.',
  intro: 'Add each room or section as a rectangle, triangle or circle. The calculator totals the square feet and converts to square yards, square meters and acres.',
  popular: true,
  aliases: ['sq ft calculator', 'square feet calculator', 'area of a room', 'square yards', 'how to calculate square footage'],
  formula: 'Rectangle:  area = length × width\nTriangle:   area = base × height ÷ 2\nCircle:     area = π × (diameter ÷ 2)²\nAll sizes in feet give square feet.',
  sections: [
    {
      heading: 'How to measure square footage',
      html: `<p>Measure the length and width of the space in feet and multiply them. A room that is 20 ft long and 15 ft wide is 20 × 15 = 300 square feet.</p>
<p>Most real spaces are not one clean rectangle. Split an L-shaped room, a yard with a curved bed, or a house floor plan into simple shapes, enter each one as its own row, and let the calculator add them.</p>
<ul>
<li><strong>Rectangle:</strong> length and width.</li>
<li><strong>Triangle:</strong> the base and the height measured at a right angle to the base. Use this for gable ends and angled corners.</li>
<li><strong>Circle:</strong> the diameter, which is the distance straight across the middle. For a half circle, enter the full circle and halve the result.</li>
</ul>
<p>If your tape reads feet and inches, divide the inches by 12. 12 ft 6 in is 12.5 ft. You can also type <strong>12+6/12</strong> in a size box and the calculator does the division.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>The starting example is new flooring for three spaces:</p>
<ul>
<li>Living room: 20 × 15 = 300 sq ft</li>
<li>Bedroom: 12 × 11 = 132 sq ft</li>
<li>Hallway: 12 × 4 = 48 sq ft</li>
</ul>
<p>The total is 300 + 132 + 48 = <strong>480 square feet</strong>. That equals 480 ÷ 9 = 53.33 square yards, or 44.59 square meters. Add 10% for waste and you would buy 528 sq ft of material.</p>`,
    },
    {
      heading: 'Square feet conversions',
      html: `<table><thead><tr><th>To get</th><th>Do this</th><th>480 sq ft equals</th></tr></thead><tbody>
<tr><td>Square yards</td><td>Divide by 9</td><td>53.33 sq yd</td></tr>
<tr><td>Square meters</td><td>Multiply by 0.0929</td><td>44.59 sq m</td></tr>
<tr><td>Square inches</td><td>Multiply by 144</td><td>69,120 sq in</td></tr>
<tr><td>Acres</td><td>Divide by 43,560</td><td>0.011 acres</td></tr>
</tbody></table>
<p>Carpet is often priced by the square yard, and land is sold by the acre. One acre is 43,560 square feet.</p>`,
    },
    {
      heading: 'Buying materials by the square foot',
      html: `<p>Stores sell flooring, tile, sod and roofing by area, but you cannot use every piece. Cuts at walls and around obstacles leave offcuts. A common allowance is 5 to 10% extra for straight layouts in simple rooms and 15% for diagonal patterns or rooms with many corners. Enter the allowance in the waste box and a price per square foot to see the amount to buy and what it costs.</p>
<p>For listing a home, note that appraisers measure finished living area from the exterior walls under the ANSI Z765 standard, and they leave out garages and unfinished space. Interior room measurements will add up to less than the listed figure.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate square footage?', a: 'Multiply the length in feet by the width in feet. A 12 ft by 10 ft room is 12 × 10 = 120 square feet. For odd shapes, split the space into rectangles and triangles and add the areas.' },
    { q: 'How do I calculate square feet from inches?', a: 'Multiply the length in inches by the width in inches, then divide by 144. A 30 in by 60 in countertop is 1,800 square inches, which is 1,800 ÷ 144 = 12.5 square feet.' },
    { q: 'How many square feet is a 12x12 room?', a: 'A 12 ft by 12 ft room is 144 square feet, which is 16 square yards.' },
    { q: 'How many square feet are in an acre?', a: 'One acre is 43,560 square feet. A quarter-acre lot is 10,890 square feet.' },
    { q: 'How do I convert square feet to square yards?', a: 'Divide by 9, because a square yard is 3 ft by 3 ft. 480 square feet is 53.33 square yards.' },
    { q: 'How much extra should I add for waste?', a: 'Add 5 to 10% for a simple rectangular room and about 15% for diagonal layouts or rooms with many cuts. The <a href="/flooring-calculator/">flooring calculator</a> and <a href="/tile-calculator/">tile calculator</a> turn the area into boxes to buy.' },
  ],
  related: ['flooring-calculator', 'tile-calculator', 'paint-calculator', 'area-calculator', 'area-converter', 'concrete-calculator'],
  updated: '2026-12-30',
};
