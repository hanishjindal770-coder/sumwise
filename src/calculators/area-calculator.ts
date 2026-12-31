import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';

/** Rounded for display with no floating-point noise. */
function f(n: number, _sig?: number): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(5).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  // Two decimals for large values, four for mid-sized ones, six significant digits below 1.
  const r = a >= 100 ? parseFloat(n.toFixed(2)) : a >= 1 ? parseFloat(n.toFixed(4)) : parseFloat(n.toPrecision(6));
  return r.toLocaleString('en-US', { maximumFractionDigits: 12 });
}

/** Length of one unit in meters (exact by definition). */
const METERS: Record<string, number> = { in: 0.0254, ft: 0.3048, yd: 0.9144, cm: 0.01, m: 1 };
const SQ: Record<string, string> = { in: 'sq in', ft: 'sq ft', yd: 'sq yd', cm: 'sq cm', m: 'sq m' };
const LONG: Record<string, string> = { in: 'Square inches', ft: 'Square feet', yd: 'Square yards', cm: 'Square centimeters', m: 'Square meters' };

export const calc: CalcLogic = {
  fields: [
    {
      id: 'shape',
      label: 'Shape',
      type: 'select',
      default: 'rectangle',
      options: [
        { value: 'rectangle', label: 'Rectangle or square' },
        { value: 'triangle', label: 'Triangle' },
        { value: 'circle', label: 'Circle' },
        { value: 'trapezoid', label: 'Trapezoid' },
        { value: 'ellipse', label: 'Ellipse (oval)' },
        { value: 'parallelogram', label: 'Parallelogram' },
      ],
    },
    {
      id: 'unit',
      label: 'Units',
      type: 'select',
      default: 'ft',
      options: [
        { value: 'in', label: 'Inches' },
        { value: 'ft', label: 'Feet' },
        { value: 'yd', label: 'Yards' },
        { value: 'cm', label: 'Centimeters' },
        { value: 'm', label: 'Meters' },
      ],
    },
    { id: 'rl', label: 'Length', type: 'number', default: 14, min: 0, half: true, showIf: { shape: 'rectangle' } },
    { id: 'rw', label: 'Width', type: 'number', default: 12, min: 0, half: true, showIf: { shape: 'rectangle' } },
    { id: 'tb', label: 'Base', type: 'number', default: 10, min: 0, half: true, showIf: { shape: 'triangle' } },
    { id: 'th', label: 'Height', type: 'number', default: 6, min: 0, half: true, showIf: { shape: 'triangle' }, help: 'Measured at a right angle to the base' },
    { id: 'cr', label: 'Radius', type: 'number', default: 5, min: 0, showIf: { shape: 'circle' }, help: 'Half the diameter' },
    { id: 'za', label: 'Base a', type: 'number', default: 8, min: 0, half: true, showIf: { shape: 'trapezoid' } },
    { id: 'zb', label: 'Base b', type: 'number', default: 12, min: 0, half: true, showIf: { shape: 'trapezoid' } },
    { id: 'zh', label: 'Height', type: 'number', default: 5, min: 0, showIf: { shape: 'trapezoid' }, help: 'Distance between the two parallel sides' },
    { id: 'ea', label: 'Semi-major axis (a)', type: 'number', default: 6, min: 0, half: true, showIf: { shape: 'ellipse' }, help: 'Half the longest width' },
    { id: 'eb', label: 'Semi-minor axis (b)', type: 'number', default: 4, min: 0, half: true, showIf: { shape: 'ellipse' }, help: 'Half the shortest width' },
    { id: 'pb', label: 'Base', type: 'number', default: 9, min: 0, half: true, showIf: { shape: 'parallelogram' } },
    { id: 'ph', label: 'Height', type: 'number', default: 5, min: 0, half: true, showIf: { shape: 'parallelogram' }, help: 'Perpendicular height, not the slanted side' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const u = METERS[v.unit] ? (v.unit as string) : 'ft';
    const sq = SQ[u];
    let area: number;
    let name: string;
    let steps: string[];
    const extra: ResultItem[] = [];
    const need = (...xs: number[]) => xs.every((x) => x > 0);
    const zero = { error: 'Enter a measurement greater than zero for every side.' };

    if (v.shape === 'triangle') {
      if (!need(v.tb, v.th)) return zero;
      area = (v.tb * v.th) / 2;
      name = 'triangle';
      steps = ['Area of a triangle = ½ × base × height', `Multiply the base by the height: ${f(v.tb)} × ${f(v.th)} = ${f(v.tb * v.th)}`, `Take half: ${f(v.tb * v.th)} ÷ 2 = ${f(area)} ${sq}`];
    } else if (v.shape === 'circle') {
      if (!need(v.cr)) return zero;
      area = Math.PI * v.cr * v.cr;
      name = 'circle';
      steps = ['Area of a circle = π × r²', `Square the radius: ${f(v.cr)}² = ${f(v.cr * v.cr)}`, `Multiply by π (3.14159265): ${f(v.cr * v.cr)} × π = ${f(area)} ${sq}`];
      extra.push({ label: 'Circumference', value: `${f(2 * Math.PI * v.cr)} ${u}`, hint: '2 × π × r' }, { label: 'Diameter', value: `${f(2 * v.cr)} ${u}` });
    } else if (v.shape === 'trapezoid') {
      if (!need(v.za, v.zb, v.zh)) return zero;
      area = ((v.za + v.zb) / 2) * v.zh;
      name = 'trapezoid';
      steps = [
        'Area of a trapezoid = ½ × (a + b) × height',
        `Add the two parallel sides: ${f(v.za)} + ${f(v.zb)} = ${f(v.za + v.zb)}`,
        `Take half to get the average width: ${f(v.za + v.zb)} ÷ 2 = ${f((v.za + v.zb) / 2)}`,
        `Multiply by the height: ${f((v.za + v.zb) / 2)} × ${f(v.zh)} = ${f(area)} ${sq}`,
      ];
    } else if (v.shape === 'ellipse') {
      if (!need(v.ea, v.eb)) return zero;
      area = Math.PI * v.ea * v.eb;
      name = 'ellipse';
      steps = ['Area of an ellipse = π × a × b', `Multiply the two semi-axes: ${f(v.ea)} × ${f(v.eb)} = ${f(v.ea * v.eb)}`, `Multiply by π (3.14159265): ${f(v.ea * v.eb)} × π = ${f(area)} ${sq}`];
      const h = ((v.ea - v.eb) / (v.ea + v.eb)) ** 2;
      extra.push({ label: 'Perimeter (approximate)', value: `${f(Math.PI * (v.ea + v.eb) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h))))} ${u}`, hint: 'Ramanujan’s approximation' });
    } else if (v.shape === 'parallelogram') {
      if (!need(v.pb, v.ph)) return zero;
      area = v.pb * v.ph;
      name = 'parallelogram';
      steps = ['Area of a parallelogram = base × height', `Multiply: ${f(v.pb)} × ${f(v.ph)} = ${f(area)} ${sq}`, 'Use the perpendicular height. Multiplying by the slanted side gives an answer that is too large.'];
    } else {
      if (!need(v.rl, v.rw)) return zero;
      area = v.rl * v.rw;
      name = v.rl === v.rw ? 'square' : 'rectangle';
      steps = ['Area of a rectangle = length × width', `Multiply: ${f(v.rl)} × ${f(v.rw)} = ${f(area)} ${sq}`];
      extra.push({ label: 'Perimeter', value: `${f(2 * (v.rl + v.rw))} ${u}`, hint: '2 × (length + width)' }, { label: 'Diagonal', value: `${f(Math.hypot(v.rl, v.rw))} ${u}` });
    }
    if (!Number.isFinite(area)) return { error: 'Those measurements are too large. Use smaller values.' };

    const m2 = area * METERS[u] ** 2;
    const conv = (['ft', 'in', 'yd', 'm', 'cm'] as const).filter((k) => k !== u).map((k) => ({ label: LONG[k], value: `${f(m2 / METERS[k] ** 2)} ${SQ[k]}` }));
    const convTo = u === 'm' || u === 'cm' ? 'ft' : 'm';
    steps.push(`Convert to ${SQ[convTo]}: 1 ${u} = ${f(METERS[u] / METERS[convTo])} ${convTo}, so multiply by ${f(METERS[u] / METERS[convTo])}² = ${f((METERS[u] / METERS[convTo]) ** 2)}: ${f(m2 / METERS[convTo] ** 2)} ${SQ[convTo]}`);
    return {
      primary: { label: `Area of the ${name}`, value: `${f(area)} ${sq}`, n: area },
      summary: `The ${name} covers ${f(area)} ${sq}, which is ${f(m2 / METERS[convTo] ** 2)} ${SQ[convTo]}.`,
      items: [...extra, ...conv, { label: 'Acres', value: f(m2 / 4046.8564224), hint: '1 acre = 43,560 sq ft' }],
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'area-calculator',
  name: 'Area Calculator',
  category: 'math',
  title: 'Area Calculator: Rectangle, Triangle, Circle & More',
  description:
    'Calculate the area of a rectangle, triangle, circle, trapezoid, ellipse or parallelogram. Shows the formula, each step and conversions to other units.',
  intro: 'Pick a shape, enter its measurements and get the area with the formula worked through. Results convert to square feet, square inches, square yards and square meters.',
  aliases: ['area of a rectangle', 'area of a triangle', 'area of a circle', 'area of a trapezoid', 'area formula', 'surface area', 'square units'],
  formula: 'Rectangle       A = length × width\nTriangle        A = ½ × base × height\nCircle          A = π × r²\nTrapezoid       A = ½ × (a + b) × height\nEllipse         A = π × a × b\nParallelogram   A = base × height',
  sections: [
    {
      heading: 'Area formulas by shape',
      html: `<table><thead><tr><th>Shape</th><th>Formula</th><th>What to measure</th></tr></thead><tbody>
<tr><td>Rectangle</td><td>length × width</td><td>Two sides that meet at a corner</td></tr>
<tr><td>Triangle</td><td>½ × base × height</td><td>Any side, and the height at a right angle to it</td></tr>
<tr><td>Circle</td><td>π × r²</td><td>Radius, which is half the diameter</td></tr>
<tr><td>Trapezoid</td><td>½ × (a + b) × height</td><td>Both parallel sides and the gap between them</td></tr>
<tr><td>Ellipse</td><td>π × a × b</td><td>Half the long width and half the short width</td></tr>
<tr><td>Parallelogram</td><td>base × height</td><td>One side and the perpendicular height</td></tr>
</tbody></table>
<p>Area is always in square units. If you measure in feet, the answer is in square feet.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A bedroom measures 14 feet by 12 feet. The area is 14 × 12 = <strong>168 square feet</strong>. That is 18.67 square yards, which is the unit carpet is often priced in, or 15.61 square meters.</p>
<p>For a circle with a 5-foot radius, such as a round patio, the area is π × 5² = π × 25 = 78.54 square feet. A triangle with a 10-foot base and a 6-foot height covers half of 10 × 6, which is 30 square feet.</p>`,
    },
    {
      heading: 'Height means perpendicular height',
      html: `<p>For triangles, trapezoids and parallelograms, the height is the straight-line distance measured at a right angle to the base. It is not the length of a slanted side. Using the slanted side overstates the area.</p>
<p>If you only know the three sides of a triangle, use the <a href="/triangle-calculator/">triangle calculator</a>, which finds the area with Heron’s formula and needs no height.</p>`,
    },
    {
      heading: 'Measuring irregular spaces',
      html: `<p>Most rooms and yards are not a single clean shape. Split the space into rectangles, triangles and partial circles, calculate each area and add them together. For an L-shaped room, measure it as two rectangles. For a bay window, add a trapezoid.</p>
<p>When buying flooring, tile or sod, add 5% to 10% to the measured area for cuts and waste. The <a href="/square-footage-calculator/">square footage calculator</a> handles multi-room totals and material cost.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you calculate the area of a rectangle?', a: 'Multiply the length by the width. A room that is 14 feet by 12 feet has an area of 168 square feet.' },
    { q: 'How do you find the area of a circle from the diameter?', a: 'Halve the diameter to get the radius, square it and multiply by π. A 10-foot diameter gives a 5-foot radius and an area of π × 25 = 78.54 square feet.' },
    { q: 'How do you find the area of a triangle?', a: 'Multiply the base by the perpendicular height and divide by 2. A base of 10 and a height of 6 give an area of 30 square units.' },
    { q: 'How many square feet are in a square yard?', a: 'Nine. A yard is 3 feet, so a square yard is 3 × 3 = 9 square feet. Divide square feet by 9 to get square yards.' },
    { q: 'How many square feet are in an acre?', a: 'One acre is 43,560 square feet. A square acre would measure about 208.7 feet on each side.' },
    { q: 'What is the difference between area and perimeter?', a: 'Area is the surface inside a shape, measured in square units. Perimeter is the distance around the edge, measured in plain length units. A 14 by 12 foot room has an area of 168 square feet and a perimeter of 52 feet.' },
  ],
  related: ['square-footage-calculator', 'volume-calculator', 'circle-calculator', 'triangle-calculator', 'area-converter', 'pythagorean-theorem-calculator'],
  updated: '2026-12-30',
};
