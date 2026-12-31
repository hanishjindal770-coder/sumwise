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

const deg = (rad: number): number => (rad * 180) / Math.PI;
const d2 = (n: number): string => `${f(parseFloat(n.toFixed(4)))}°`;

export const calc: CalcLogic = {
  fields: [
    { id: 'a', label: 'Side a', type: 'number', default: 7, min: 0 },
    { id: 'b', label: 'Side b', type: 'number', default: 8, min: 0, half: true },
    { id: 'c', label: 'Side c', type: 'number', default: 9, min: 0, half: true },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const a = v.a as number;
    const b = v.b as number;
    const c = v.c as number;
    if (a <= 0 || b <= 0 || c <= 0) return { error: 'Every side must be longer than zero.' };
    const [lo, midSide, hi] = [a, b, c].sort((x, y) => x - y);
    if (lo + midSide <= hi) {
      return {
        error:
          lo + midSide === hi
            ? `Those sides make a flat line, not a triangle: ${f(lo)} + ${f(midSide)} equals ${f(hi)} exactly. The two shorter sides must add up to more than the longest side.`
            : `Those sides cannot form a triangle. The two shorter sides add up to ${f(lo + midSide)}, which is less than the longest side, ${f(hi)}. Shorten the longest side or lengthen the others.`,
      };
    }
    const perimeter = a + b + c;
    const s = perimeter / 2;
    const prod = s * (s - a) * (s - b) * (s - c);
    const area = Math.sqrt(prod);
    if (!Number.isFinite(area) || area === 0) return { error: 'Those sides are too extreme to calculate reliably. Use lengths that are closer in size.' };
    const clamp = (x: number) => Math.max(-1, Math.min(1, x));
    const cosA = clamp((b * b + c * c - a * a) / (2 * b * c));
    const cosB = clamp((a * a + c * c - b * b) / (2 * a * c));
    const A = deg(Math.acos(cosA));
    const B = deg(Math.acos(cosB));
    const C = 180 - A - B;

    const eq = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(x, y);
    const bySides = eq(a, b) && eq(b, c) ? 'Equilateral' : eq(a, b) || eq(b, c) || eq(a, c) ? 'Isosceles' : 'Scalene';
    const gap = lo * lo + midSide * midSide - hi * hi;
    const byAngles = Math.abs(gap) <= 1e-9 * hi * hi ? 'Right' : gap > 0 ? 'Acute' : 'Obtuse';
    const type = bySides === 'Equilateral' ? 'Equilateral' : `${byAngles} ${bySides.toLowerCase()}`;

    return {
      primary: { label: 'Area', value: f(area, 6), sub: `${type} triangle · perimeter ${f(perimeter)}`, n: area },
      summary: `A triangle with sides ${f(a)}, ${f(b)} and ${f(c)} is ${/^[AEIO]/.test(type) ? 'an' : 'a'} ${type.toLowerCase()} triangle with an area of ${f(area, 6)} square units and angles of ${d2(A)}, ${d2(B)} and ${d2(C)}.`,
      items: [
        { label: 'Perimeter', value: f(perimeter) },
        { label: 'Angle A', value: d2(A), hint: 'Opposite side a' },
        { label: 'Angle B', value: d2(B), hint: 'Opposite side b' },
        { label: 'Angle C', value: d2(C), hint: 'Opposite side c' },
        { label: 'Type by sides', value: bySides, hint: bySides === 'Equilateral' ? 'All three sides equal' : bySides === 'Isosceles' ? 'Two sides equal' : 'No sides equal' },
        { label: 'Type by angles', value: byAngles, hint: byAngles === 'Right' ? 'One angle is exactly 90°' : byAngles === 'Acute' ? 'Every angle is under 90°' : 'One angle is over 90°' },
        { label: 'Semi-perimeter (s)', value: f(s) },
        { label: 'Height to side a', value: f((2 * area) / a, 6) },
        { label: 'Height to side b', value: f((2 * area) / b, 6) },
        { label: 'Height to side c', value: f((2 * area) / c, 6) },
        { label: 'Inradius', value: f(area / s, 6), hint: 'Radius of the largest circle that fits inside' },
        { label: 'Circumradius', value: f((a * b * c) / (4 * area), 6), hint: 'Radius of the circle through all three corners' },
      ],
      chart: { type: 'bars', bars: [{ label: 'Angle A', value: A, display: d2(A) }, { label: 'Angle B', value: B, display: d2(B) }, { label: 'Angle C', value: C, display: d2(C) }] },
      chartTitle: 'Angles (they always total 180°)',
      steps: [
        `Check the triangle inequality: the two shorter sides, ${f(lo)} + ${f(midSide)} = ${f(lo + midSide)}, must exceed the longest side, ${f(hi)}. They do.`,
        `Perimeter: ${f(a)} + ${f(b)} + ${f(c)} = ${f(perimeter)}`,
        `Semi-perimeter: s = ${f(perimeter)} ÷ 2 = ${f(s)}`,
        `Heron’s formula: area = √(s(s − a)(s − b)(s − c)) = √(${f(s)} × ${f(s - a)} × ${f(s - b)} × ${f(s - c)}) = √${f(prod, 6)} = ${f(area, 6)}`,
        `Angle A by the law of cosines: cos A = (b² + c² − a²) ÷ 2bc = (${f(b * b)} + ${f(c * c)} − ${f(a * a)}) ÷ ${f(2 * b * c)} = ${f(cosA, 6)}, so A = ${d2(A)}`,
        `Angle B: cos B = (a² + c² − b²) ÷ 2ac = (${f(a * a)} + ${f(c * c)} − ${f(b * b)}) ÷ ${f(2 * a * c)} = ${f(cosB, 6)}, so B = ${d2(B)}`,
        `Angle C: 180° − ${d2(A)} − ${d2(B)} = ${d2(C)}`,
        `Type: compare the squares of the two shorter sides with the square of the longest: ${f(lo * lo)} + ${f(midSide * midSide)} = ${f(lo * lo + midSide * midSide)} against ${f(hi * hi)}. ${byAngles === 'Right' ? 'They are equal, so the triangle is right.' : byAngles === 'Acute' ? 'The sum is larger, so the triangle is acute.' : 'The sum is smaller, so the triangle is obtuse.'}`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'triangle-calculator',
  name: 'Triangle Calculator',
  category: 'math',
  title: 'Triangle Calculator: Area, Angles & Type from 3 Sides',
  description:
    'Enter three side lengths to get the area by Heron’s formula, all three angles by the law of cosines, the perimeter and the triangle type, with steps.',
  intro: 'Enter the three sides of any triangle. You get the area without needing a height, all three angles, the perimeter and whether the triangle is acute, right or obtuse.',
  aliases: ['herons formula calculator', 'triangle area calculator', 'sss triangle', 'triangle angle calculator', 'law of cosines calculator', 'triangle solver', 'area of a triangle with 3 sides'],
  formula: 's = (a + b + c) ÷ 2\nArea = √( s(s − a)(s − b)(s − c) )        Heron’s formula\ncos A = (b² + c² − a²) ÷ 2bc              law of cosines',
  sections: [
    {
      heading: 'Area from three sides: Heron’s formula',
      html: `<p>The usual area formula, half base times height, needs a height that is often hard to measure. Heron’s formula uses only the three sides.</p>
<ol>
<li>Add the sides and halve the total. This is the semi-perimeter, s.</li>
<li>Subtract each side from s.</li>
<li>Multiply s by those three differences.</li>
<li>Take the square root.</li>
</ol>
<p><strong>Example:</strong> sides 7, 8 and 9. The perimeter is 24, so s = 12. Then 12 × (12 − 7) × (12 − 8) × (12 − 9) = 12 × 5 × 4 × 3 = 720, and √720 = <strong>26.8328</strong> square units.</p>`,
    },
    {
      heading: 'Angles from three sides: the law of cosines',
      html: `<p>Each angle sits opposite the side with the same letter. To find angle A, use cos A = (b² + c² − a²) ÷ 2bc, then take the inverse cosine.</p>
<p>For the 7-8-9 triangle: cos A = (64 + 81 − 49) ÷ 144 = 0.6667, so A = 48.19°. In the same way B = 58.41°, and C = 180° − 48.19° − 58.41° = 73.40°. The largest angle is always opposite the longest side.</p>`,
    },
    {
      heading: 'The triangle inequality',
      html: `<p>Three lengths only form a triangle if the two shorter ones add up to more than the longest. Sides of 3, 4 and 8 cannot work: 3 + 4 = 7, which falls short of 8, so the two short sides could never meet. If the sum equals the longest side exactly, the result is a flat line with no area. The calculator checks this first and tells you which side is the problem.</p>`,
    },
    {
      heading: 'Types of triangle',
      html: `<table><thead><tr><th>By sides</th><th>Meaning</th><th>By angles</th><th>Test (c is the longest side)</th></tr></thead><tbody>
<tr><td>Equilateral</td><td>Three equal sides, three 60° angles</td><td>Acute</td><td>a² + b² &gt; c²</td></tr>
<tr><td>Isosceles</td><td>Two equal sides, two equal angles</td><td>Right</td><td>a² + b² = c²</td></tr>
<tr><td>Scalene</td><td>No equal sides</td><td>Obtuse</td><td>a² + b² &lt; c²</td></tr>
</tbody></table>
<p>The angle test is the Pythagorean theorem turned into a comparison. For a right triangle where you know two sides, the <a href="/pythagorean-theorem-calculator/">Pythagorean theorem calculator</a> is quicker.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you find the area of a triangle with three sides?', a: 'Use Heron’s formula. Find the semi-perimeter s = (a + b + c) ÷ 2, then area = √(s(s − a)(s − b)(s − c)). For sides 7, 8 and 9, s = 12 and the area is √720 = 26.83.' },
    { q: 'How do you find the angles of a triangle from its sides?', a: 'Apply the law of cosines: cos A = (b² + c² − a²) ÷ 2bc. Take the inverse cosine to get the angle, repeat for a second angle, and subtract both from 180° for the third.' },
    { q: 'Can any three lengths make a triangle?', a: 'No. The sum of the two shorter sides must be greater than the longest side. Lengths of 2, 3 and 6 cannot form a triangle because 2 + 3 is less than 6.' },
    { q: 'How do I know if a triangle is a right triangle?', a: 'Square all three sides. If the two smaller squares add up to the largest square, it is a right triangle. Sides 5, 12 and 13 qualify: 25 + 144 = 169.' },
    { q: 'What do the angles of a triangle add up to?', a: 'Always 180 degrees. If you know two angles, subtract their sum from 180 to get the third.' },
    { q: 'What is the area of an equilateral triangle?', a: 'Area = (√3 ÷ 4) × side², or about 0.433 × side². An equilateral triangle with sides of 10 has an area of 43.30 square units.' },
  ],
  related: ['pythagorean-theorem-calculator', 'area-calculator', 'circle-calculator', 'slope-calculator', 'square-root-calculator', 'square-footage-calculator'],
  updated: '2026-12-30',
};
