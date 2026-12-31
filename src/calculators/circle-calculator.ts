import type { CalcLogic, CalcPage } from '../lib/types';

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

const NAMES: Record<string, string> = { radius: 'radius', diameter: 'diameter', circumference: 'circumference', area: 'area' };

export const calc: CalcLogic = {
  fields: [
    {
      id: 'known',
      label: 'I know the',
      type: 'select',
      segmented: true,
      default: 'radius',
      options: [
        { value: 'radius', label: 'Radius' },
        { value: 'diameter', label: 'Diameter' },
        { value: 'circumference', label: 'Circumference' },
        { value: 'area', label: 'Area' },
      ],
    },
    { id: 'value', label: 'Value', type: 'number', default: 7, min: 0, help: 'Any unit. Lengths come back in the same unit and the area in that unit squared.' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const x = v.value as number;
    const known = NAMES[v.known] ? (v.known as string) : 'radius';
    if (!(x > 0)) return { error: `Enter a ${known} greater than zero.` };
    const PI = Math.PI;
    let r: number;
    const steps: string[] = [];
    if (known === 'diameter') {
      r = x / 2;
      steps.push(`Radius = diameter ÷ 2 = ${f(x)} ÷ 2 = ${f(r)}`);
    } else if (known === 'circumference') {
      r = x / (2 * PI);
      steps.push(`Radius = circumference ÷ (2 × π) = ${f(x)} ÷ ${f(2 * PI)} = ${f(r)}`);
    } else if (known === 'area') {
      r = Math.sqrt(x / PI);
      steps.push(`Divide the area by π: ${f(x)} ÷ π = ${f(x / PI)}`);
      steps.push(`Radius = square root of that: √${f(x / PI)} = ${f(r)}`);
    } else {
      r = x;
      steps.push(`Radius = ${f(r)}`);
    }
    const d = known === 'diameter' ? x : 2 * r;
    const c = known === 'circumference' ? x : 2 * PI * r;
    const area = known === 'area' ? x : PI * r * r;
    if (![r, d, c, area].every(Number.isFinite)) return { error: 'That value is too large. Use a smaller number.' };
    if (known !== 'diameter') steps.push(`Diameter = 2 × radius = 2 × ${f(r)} = ${f(d)}`);
    if (known !== 'circumference') steps.push(`Circumference = 2 × π × radius = 2 × π × ${f(r)} = ${f(c)}`);
    if (known !== 'area') steps.push(`Area = π × radius² = π × ${f(r)}² = π × ${f(r * r)} = ${f(area)}`);
    steps.push(`Check: circumference ÷ diameter = ${f(c)} ÷ ${f(d)} = ${f(c / d)}, which is π`);

    const all = [
      { key: 'radius', label: 'Radius (r)', value: f(r) },
      { key: 'diameter', label: 'Diameter (d)', value: f(d) },
      { key: 'circumference', label: 'Circumference (C)', value: f(c) },
      { key: 'area', label: 'Area (A)', value: f(area), hint: 'In square units' },
    ];
    // Lead with the area unless the area was the input, then lead with the radius.
    const lead = known === 'area' ? all[0] : all[3];
    return {
      primary: { label: lead.label, value: lead.value, n: known === 'area' ? r : area, sub: `From ${known === 'area' ? 'an' : 'a'} ${known} of ${f(x)}` },
      summary: `A circle with ${known === 'area' ? 'an' : 'a'} ${known} of ${f(x)} has ${[['radius', `a radius of ${f(r)}`], ['diameter', `a diameter of ${f(d)}`], ['circumference', `a circumference of ${f(c)}`], ['area', `an area of ${f(area)}`]].filter(([k]) => k !== known).map(([, t]) => t).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`,
      items: [
        ...all.filter((i) => i !== lead).map(({ label, value, hint }) => ({ label, value, hint })),
        { label: 'Area in terms of π', value: `${f(r * r)}π` },
        { label: 'Circumference in terms of π', value: `${f(d)}π` },
        { label: 'Side of a square with the same area', value: f(Math.sqrt(area)) },
      ],
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'circle-calculator',
  name: 'Circle Calculator',
  category: 'math',
  title: 'Circle Calculator: Radius, Diameter, Circumference, Area',
  description:
    'Enter the radius, diameter, circumference or area of a circle to find the other three. Formulas and step-by-step working are shown with your numbers.',
  intro: 'Enter any one measurement of a circle and get the other three. The steps show which formula was used and how.',
  aliases: ['circumference calculator', 'area of a circle', 'diameter calculator', 'radius calculator', 'circle area', 'pi calculator', 'diameter to circumference'],
  formula: 'd = 2r\nC = 2πr = πd\nA = πr²\nr = C ÷ 2π = √(A ÷ π)',
  sections: [
    {
      heading: 'Circle formulas',
      html: `<table><thead><tr><th>To find</th><th>From the radius</th><th>From the diameter</th></tr></thead><tbody>
<tr><td>Diameter</td><td>2 × r</td><td></td></tr>
<tr><td>Circumference</td><td>2 × π × r</td><td>π × d</td></tr>
<tr><td>Area</td><td>π × r²</td><td>π × d² ÷ 4</td></tr>
</tbody></table>
<p>Working backward: the radius is the circumference divided by 2π, or the square root of the area divided by π. The calculator finds the radius first and derives everything else from it.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A circle has a radius of 7.</p>
<ul>
<li>Diameter: 2 × 7 = <strong>14</strong></li>
<li>Circumference: 2 × π × 7 = <strong>43.9823</strong></li>
<li>Area: π × 7² = π × 49 = <strong>153.94</strong></li>
</ul>
<p>Left in terms of π, the circumference is 14π and the area is 49π. Teachers often ask for this exact form, so the calculator shows both.</p>
<p>Going the other way, a circle with a circumference of 43.98 has a diameter of 43.98 ÷ π = 14 and a radius of 7.</p>`,
    },
    {
      heading: 'What π is',
      html: `<p>π (pi) is the ratio of any circle’s circumference to its diameter. It is the same for every circle, whatever the size, and equals approximately 3.14159265. It is irrational, so its digits never end or repeat.</p>
<p>For rough work 3.14 is fine: the error is about 0.05%. The fraction 22/7 is slightly closer for mental math. This calculator uses full double precision and rounds only the final display.</p>`,
    },
    {
      heading: 'Everyday uses',
      html: `<ul>
<li><strong>Pizza value.</strong> Area grows with the square of the diameter. A 16-inch pizza has 201 square inches and a 12-inch has 113, so the 16-inch is 78% more pizza, not 33% more.</li>
<li><strong>Fencing or edging.</strong> The circumference is the length of material needed to go around a round bed, pool or fire pit.</li>
<li><strong>Wheels.</strong> One turn of a wheel covers a distance equal to its circumference. A 26-inch bike wheel travels about 81.7 inches per revolution.</li>
<li><strong>Measuring a tree or pipe.</strong> Wrap a tape around it to get the circumference, then divide by π for the diameter.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How do you find the circumference of a circle?', a: 'Multiply the diameter by π, or multiply the radius by 2π. A circle with a diameter of 14 has a circumference of 14 × 3.14159 = 43.98.' },
    { q: 'How do you find the area of a circle?', a: 'Square the radius and multiply by π. With a radius of 7, the area is π × 49 = 153.94 square units.' },
    { q: 'How do you find the diameter from the circumference?', a: 'Divide the circumference by π. A circumference of 43.98 gives 43.98 ÷ 3.14159 = 14.' },
    { q: 'How do you find the radius from the area?', a: 'Divide the area by π and take the square root. An area of 153.94 gives √(153.94 ÷ π) = √49 = 7.' },
    { q: 'What is the difference between radius and diameter?', a: 'The radius runs from the center of the circle to its edge. The diameter runs from edge to edge through the center, so it is exactly twice the radius.' },
    { q: 'If I double the radius, what happens to the area?', a: 'The area becomes four times as large, because the radius is squared in the formula. The circumference only doubles.' },
  ],
  related: ['area-calculator', 'volume-calculator', 'pythagorean-theorem-calculator', 'triangle-calculator', 'square-root-calculator', 'square-footage-calculator'],
  updated: '2026-12-30',
};
