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

/** Length of one unit in centimeters (exact by definition). */
const CM: Record<string, number> = { in: 2.54, ft: 30.48, cm: 1, m: 100 };
const CU: Record<string, string> = { in: 'cu in', ft: 'cu ft', cm: 'cu cm', m: 'cu m' };
const SQ: Record<string, string> = { in: 'sq in', ft: 'sq ft', cm: 'sq cm', m: 'sq m' };
/** One US liquid gallon is exactly 231 cubic inches = 3,785.411784 cubic centimeters. */
const GALLON_CC = 3785.411784;

export const calc: CalcLogic = {
  fields: [
    {
      id: 'shape',
      label: 'Shape',
      type: 'select',
      default: 'box',
      options: [
        { value: 'box', label: 'Box (rectangular prism)' },
        { value: 'cylinder', label: 'Cylinder' },
        { value: 'sphere', label: 'Sphere' },
        { value: 'cone', label: 'Cone' },
        { value: 'pyramid', label: 'Pyramid (rectangular base)' },
      ],
    },
    {
      id: 'unit',
      label: 'Units',
      type: 'select',
      segmented: true,
      default: 'in',
      options: [
        { value: 'in', label: 'Inches' },
        { value: 'ft', label: 'Feet' },
        { value: 'cm', label: 'Centimeters' },
        { value: 'm', label: 'Meters' },
      ],
    },
    { id: 'bl', label: 'Length', type: 'number', default: 24, min: 0, half: true, showIf: { shape: 'box' } },
    { id: 'bw', label: 'Width', type: 'number', default: 12, min: 0, half: true, showIf: { shape: 'box' } },
    { id: 'bh', label: 'Height', type: 'number', default: 16, min: 0, showIf: { shape: 'box' } },
    { id: 'cr', label: 'Radius', type: 'number', default: 6, min: 0, half: true, showIf: { shape: 'cylinder' }, help: 'Half the diameter' },
    { id: 'ch', label: 'Height', type: 'number', default: 20, min: 0, half: true, showIf: { shape: 'cylinder' } },
    { id: 'sr', label: 'Radius', type: 'number', default: 6, min: 0, showIf: { shape: 'sphere' }, help: 'Half the diameter' },
    { id: 'nr', label: 'Base radius', type: 'number', default: 6, min: 0, half: true, showIf: { shape: 'cone' } },
    { id: 'nh', label: 'Height', type: 'number', default: 12, min: 0, half: true, showIf: { shape: 'cone' }, help: 'Straight up from the base to the tip' },
    { id: 'pl', label: 'Base length', type: 'number', default: 12, min: 0, half: true, showIf: { shape: 'pyramid' } },
    { id: 'pw', label: 'Base width', type: 'number', default: 12, min: 0, half: true, showIf: { shape: 'pyramid' } },
    { id: 'ph', label: 'Height', type: 'number', default: 10, min: 0, showIf: { shape: 'pyramid' }, help: 'Straight up from the base to the tip' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const u = CM[v.unit] ? (v.unit as string) : 'in';
    const cu = CU[u];
    const need = (...xs: number[]) => xs.every((x) => x > 0);
    const zero = { error: 'Enter a measurement greater than zero for every dimension.' };
    let vol: number;
    let name: string;
    let steps: string[];
    const extra: ResultItem[] = [];
    const PI = Math.PI;

    if (v.shape === 'cylinder') {
      if (!need(v.cr, v.ch)) return zero;
      const base = PI * v.cr ** 2;
      vol = base * v.ch;
      name = 'cylinder';
      steps = ['Volume of a cylinder = π × r² × height', `Square the radius: ${f(v.cr)}² = ${f(v.cr ** 2)}`, `Multiply by π to get the area of the base: ${f(v.cr ** 2)} × π = ${f(base)} ${SQ[u]}`, `Multiply by the height: ${f(base)} × ${f(v.ch)} = ${f(vol)} ${cu}`];
      extra.push({ label: 'Surface area', value: `${f(2 * base + 2 * PI * v.cr * v.ch)} ${SQ[u]}`, hint: 'Both ends plus the side' });
    } else if (v.shape === 'sphere') {
      if (!need(v.sr)) return zero;
      vol = (4 / 3) * PI * v.sr ** 3;
      name = 'sphere';
      steps = ['Volume of a sphere = 4/3 × π × r³', `Cube the radius: ${f(v.sr)}³ = ${f(v.sr ** 3)}`, `Multiply by π: ${f(v.sr ** 3)} × π = ${f(PI * v.sr ** 3)}`, `Multiply by 4/3: ${f(PI * v.sr ** 3)} × 4 ÷ 3 = ${f(vol)} ${cu}`];
      extra.push({ label: 'Surface area', value: `${f(4 * PI * v.sr ** 2)} ${SQ[u]}`, hint: '4 × π × r²' });
    } else if (v.shape === 'cone') {
      if (!need(v.nr, v.nh)) return zero;
      const base = PI * v.nr ** 2;
      vol = (base * v.nh) / 3;
      name = 'cone';
      steps = ['Volume of a cone = 1/3 × π × r² × height', `Area of the base: π × ${f(v.nr)}² = ${f(base)} ${SQ[u]}`, `Multiply by the height: ${f(base)} × ${f(v.nh)} = ${f(base * v.nh)}`, `Divide by 3: ${f(base * v.nh)} ÷ 3 = ${f(vol)} ${cu}`];
      const slant = Math.hypot(v.nr, v.nh);
      extra.push({ label: 'Slant height', value: `${f(slant)} ${u}` }, { label: 'Surface area', value: `${f(base + PI * v.nr * slant)} ${SQ[u]}`, hint: 'Base plus the sloped side' });
    } else if (v.shape === 'pyramid') {
      if (!need(v.pl, v.pw, v.ph)) return zero;
      const base = v.pl * v.pw;
      vol = (base * v.ph) / 3;
      name = 'pyramid';
      steps = ['Volume of a pyramid = 1/3 × base area × height', `Area of the base: ${f(v.pl)} × ${f(v.pw)} = ${f(base)} ${SQ[u]}`, `Multiply by the height: ${f(base)} × ${f(v.ph)} = ${f(base * v.ph)}`, `Divide by 3: ${f(base * v.ph)} ÷ 3 = ${f(vol)} ${cu}`];
    } else {
      if (!need(v.bl, v.bw, v.bh)) return zero;
      vol = v.bl * v.bw * v.bh;
      name = v.bl === v.bw && v.bw === v.bh ? 'cube' : 'box';
      steps = ['Volume of a box = length × width × height', `Multiply the length by the width: ${f(v.bl)} × ${f(v.bw)} = ${f(v.bl * v.bw)} ${SQ[u]}`, `Multiply by the height: ${f(v.bl * v.bw)} × ${f(v.bh)} = ${f(vol)} ${cu}`];
      extra.push({ label: 'Surface area', value: `${f(2 * (v.bl * v.bw + v.bl * v.bh + v.bw * v.bh))} ${SQ[u]}`, hint: 'All six faces' });
    }
    if (!Number.isFinite(vol)) return { error: 'Those measurements are too large. Use smaller values.' };

    const cc = vol * CM[u] ** 3;
    const gallons = cc / GALLON_CC;
    const liters = cc / 1000;
    const perUnit = CM[u] ** 3 / GALLON_CC;
    steps.push(
      u === 'in'
        ? `Convert to US gallons: 1 gallon = 231 cu in, so ${f(vol)} ÷ 231 = ${f(gallons, 6)} gallons`
        : `Convert to US gallons: 1 ${cu} = ${f(perUnit, 6)} gallons, so ${f(vol)} × ${f(perUnit, 6)} = ${f(gallons, 6)} gallons`,
    );
    steps.push(`Convert to liters: 1 US gallon = 3.785411784 liters, so ${f(gallons, 6)} × 3.785411784 = ${f(liters, 6)} liters`);
    const others = (['ft', 'in', 'm', 'cm'] as const).filter((k) => k !== u && !((u === 'in' || u === 'ft') && k === 'cm') && !((u === 'cm' || u === 'm') && k === 'in'));
    return {
      primary: { label: `Volume of the ${name}`, value: `${f(vol)} ${cu}`, sub: `${f(gallons, 5)} US gallons · ${f(liters, 5)} liters`, n: vol },
      summary: `The ${name} holds ${f(vol)} ${cu}, which is ${f(gallons, 5)} US gallons or ${f(liters, 5)} liters.`,
      items: [
        { label: 'US gallons', value: f(gallons, 6), hint: 'Liquid gallons of 231 cu in' },
        { label: 'Liters', value: f(liters, 6) },
        ...others.map((k) => ({ label: ({ in: 'Cubic inches', ft: 'Cubic feet', cm: 'Cubic centimeters', m: 'Cubic meters' } as Record<string, string>)[k], value: `${f(cc / CM[k] ** 3, 6)} ${CU[k]}` })),
        { label: 'Cubic yards', value: f(cc / 91.44 ** 3, 5), hint: 'Used for concrete, soil and mulch' },
        ...extra,
        { label: 'Weight if filled with water', value: `${f(parseFloat((liters * 2.20462).toPrecision(4)))} lb`, hint: `About ${f(parseFloat(liters.toPrecision(4)))} kg, at 1 kg per liter` },
      ],
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'volume-calculator',
  name: 'Volume Calculator',
  category: 'math',
  title: 'Volume Calculator: Box, Cylinder, Sphere, Cone, Pyramid',
  description:
    'Calculate the volume of a box, cylinder, sphere, cone or pyramid. Results in cubic units, US gallons and liters, with the formula worked step by step.',
  intro: 'Choose a shape and enter its dimensions to get the volume in cubic units, US gallons and liters. The working shows each line of the formula.',
  aliases: ['volume of a cylinder', 'volume of a sphere', 'volume of a cone', 'volume of a box', 'cubic feet calculator', 'cubic inches to gallons', 'tank volume', 'gallons calculator'],
  formula: 'Box        V = length × width × height\nCylinder   V = π × r² × height\nSphere     V = 4/3 × π × r³\nCone       V = 1/3 × π × r² × height\nPyramid    V = 1/3 × base length × base width × height',
  sections: [
    {
      heading: 'Volume formulas',
      html: `<table><thead><tr><th>Shape</th><th>Formula</th><th>Typical use</th></tr></thead><tbody>
<tr><td>Box</td><td>length × width × height</td><td>Aquariums, moving boxes, raised beds, rooms</td></tr>
<tr><td>Cylinder</td><td>π × r² × height</td><td>Tanks, pipes, round pools, cans</td></tr>
<tr><td>Sphere</td><td>4/3 × π × r³</td><td>Balls, round tanks</td></tr>
<tr><td>Cone</td><td>1/3 × π × r² × height</td><td>Funnels, piles of gravel or sand</td></tr>
<tr><td>Pyramid</td><td>1/3 × base area × height</td><td>Roof sections, hoppers</td></tr>
</tbody></table>
<p>A cone holds exactly one third of the cylinder it fits inside, and a pyramid holds one third of the box it fits inside.</p>`,
    },
    {
      heading: 'Worked example: an aquarium',
      html: `<p>A tank measures 24 inches long, 12 inches wide and 16 inches tall.</p>
<ul>
<li>24 × 12 = 288 square inches of floor</li>
<li>288 × 16 = <strong>4,608 cubic inches</strong></li>
<li>4,608 ÷ 231 = <strong>19.95 US gallons</strong>, which is why this size is sold as a 20-gallon tank</li>
<li>19.95 × 3.785 = 75.51 liters</li>
</ul>
<p>Filled to the top with fresh water, that is about 166 pounds before you add the glass, gravel and stand.</p>`,
    },
    {
      heading: 'Converting volume to gallons and liters',
      html: `<table><thead><tr><th>From</th><th>To US gallons</th><th>To liters</th></tr></thead><tbody>
<tr><td>1 cubic inch</td><td>0.004329</td><td>0.016387</td></tr>
<tr><td>1 cubic foot</td><td>7.4805</td><td>28.317</td></tr>
<tr><td>1 cubic meter</td><td>264.17</td><td>1,000</td></tr>
<tr><td>1,000 cubic centimeters</td><td>0.26417</td><td>1</td></tr>
</tbody></table>
<p>The US liquid gallon is defined as exactly 231 cubic inches. The imperial gallon used in the UK is larger, at about 4.546 liters, so do not mix the two.</p>`,
    },
    {
      heading: 'Tips for measuring',
      html: `<ul>
<li>Use inside dimensions for capacity. Wall thickness on a tank or cooler reduces what it holds.</li>
<li>Keep every measurement in the same unit before multiplying. Convert 6 inches to 0.5 feet if the rest is in feet.</li>
<li>For a round container, measure the diameter across the widest point and halve it to get the radius.</li>
<li>For a partly filled tank, use the depth of the liquid as the height.</li>
<li>For a round pool or stock tank, treat it as a cylinder: a pool 15 feet across and 4 feet deep has a radius of 7.5 feet and holds about 5,288 gallons.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How do you calculate volume?', a: 'For a box, multiply length by width by height. For other shapes, find the area of the base and multiply by the height, then divide by 3 if the shape comes to a point, as cones and pyramids do.' },
    { q: 'How many gallons are in a cubic foot?', a: 'One cubic foot holds 7.48 US gallons. A cubic foot is 1,728 cubic inches and a gallon is 231 cubic inches, and 1,728 ÷ 231 = 7.4805.' },
    { q: 'How do I calculate the gallons in a tank?', a: 'Measure the inside dimensions in inches, calculate the volume in cubic inches and divide by 231. A 24 × 12 × 16 inch tank is 4,608 cubic inches, or 19.95 gallons.' },
    { q: 'How do you find the volume of a cylinder?', a: 'Square the radius, multiply by π and multiply by the height. A cylinder with a 6-inch radius and 20-inch height holds π × 36 × 20 = 2,261.9 cubic inches, or 9.79 gallons.' },
    { q: 'How many cubic feet are in a cubic yard?', a: 'There are 27 cubic feet in a cubic yard, because a yard is 3 feet and 3 × 3 × 3 = 27. Concrete, mulch and topsoil are sold by the cubic yard.' },
    { q: 'How much does a gallon of water weigh?', a: 'A US gallon of fresh water weighs about 8.34 pounds at room temperature. A liter weighs 1 kilogram, or about 2.2 pounds.' },
  ],
  related: ['area-calculator', 'volume-converter', 'concrete-calculator', 'circle-calculator', 'mulch-calculator', 'square-footage-calculator'],
  updated: '2026-12-30',
};
