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

export const calc: CalcLogic = {
  fields: [
    {
      id: 'solve',
      label: 'Solve for',
      type: 'select',
      segmented: true,
      default: 'c',
      options: [
        { value: 'c', label: 'Hypotenuse (c)' },
        { value: 'a', label: 'A leg (a or b)' },
      ],
    },
    { id: 'a', label: 'Leg a', type: 'number', default: 9, min: 0, half: true, showIf: { solve: 'c' } },
    { id: 'b', label: 'Leg b', type: 'number', default: 12, min: 0, half: true, showIf: { solve: 'c' } },
    { id: 'leg', label: 'Known leg', type: 'number', default: 9, min: 0, half: true, showIf: { solve: 'a' } },
    { id: 'hyp', label: 'Hypotenuse (c)', type: 'number', default: 15, min: 0, half: true, showIf: { solve: 'a' }, help: 'The longest side, opposite the right angle' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    let a: number;
    let b: number;
    let c: number;
    let steps: string[];
    let label: string;
    let answer: number;
    if (v.solve === 'a') {
      a = v.leg as number;
      c = v.hyp as number;
      if (a <= 0 || c <= 0) return { error: 'Enter lengths greater than zero for the known leg and the hypotenuse.' };
      if (a >= c) return { error: 'The hypotenuse must be longer than the leg. It is always the longest side of a right triangle.' };
      b = Math.sqrt(c * c - a * a);
      answer = b;
      label = 'Missing leg';
      steps = [
        'Start with a² + b² = c² and rearrange for the missing leg: b² = c² − a²',
        `Square the hypotenuse: ${f(c)}² = ${f(c * c)}`,
        `Square the known leg: ${f(a)}² = ${f(a * a)}`,
        `Subtract: ${f(c * c)} − ${f(a * a)} = ${f(c * c - a * a)}`,
        `Take the square root: b = √${f(c * c - a * a)} = ${f(b)}`,
      ];
    } else {
      a = v.a as number;
      b = v.b as number;
      if (a <= 0 || b <= 0) return { error: 'Enter lengths greater than zero for both legs.' };
      c = Math.hypot(a, b);
      answer = c;
      label = 'Hypotenuse (c)';
      steps = [
        'Start with a² + b² = c²',
        `Square leg a: ${f(a)}² = ${f(a * a)}`,
        `Square leg b: ${f(b)}² = ${f(b * b)}`,
        `Add the squares: ${f(a * a)} + ${f(b * b)} = ${f(a * a + b * b)}`,
        `Take the square root: c = √${f(a * a + b * b)} = ${f(c)}`,
      ];
    }
    if (!Number.isFinite(answer)) return { error: 'Those lengths are too large. Use smaller values.' };
    const area = (a * b) / 2;
    const angA = (Math.atan2(a, b) * 180) / Math.PI;
    const triple = [a, b, c].every((x) => Math.abs(x - Math.round(x)) < 1e-9);
    return {
      primary: { label, value: f(answer), n: answer },
      summary: `A right triangle with legs ${f(a)} and ${f(b)} has a hypotenuse of ${f(c)}.`,
      items: [
        { label: 'Leg a', value: f(a) },
        { label: 'Leg b', value: f(b) },
        { label: 'Hypotenuse c', value: f(c) },
        { label: 'Area', value: f(area), hint: '½ × a × b, in square units' },
        { label: 'Perimeter', value: f(a + b + c) },
        { label: 'Angle opposite leg a', value: `${f(parseFloat(angA.toFixed(4)))}°` },
        { label: 'Angle opposite leg b', value: `${f(parseFloat((90 - angA).toFixed(4)))}°` },
        { label: 'Height to the hypotenuse', value: f((a * b) / c), hint: 'a × b ÷ c' },
      ],
      steps,
      notes: triple ? [`${f(Math.min(a, b))}, ${f(Math.max(a, b))}, ${f(c)} is a Pythagorean triple: all three sides are whole numbers.`] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'pythagorean-theorem-calculator',
  name: 'Pythagorean Theorem Calculator',
  category: 'math',
  title: 'Pythagorean Theorem Calculator: Find Any Side',
  description:
    'Find the hypotenuse or a missing leg of a right triangle with a² + b² = c². Also gives the area, perimeter and angles, with step-by-step working.',
  intro: 'Enter two sides of a right triangle to find the third. The calculator also returns the area, perimeter and both acute angles.',
  aliases: ['hypotenuse calculator', 'right triangle calculator', 'a2 + b2 = c2', 'pythagoras', 'find the hypotenuse', 'missing side of a right triangle'],
  formula: 'a² + b² = c²\n\nc = √(a² + b²)      hypotenuse\na = √(c² − b²)      missing leg',
  sections: [
    {
      heading: 'What the Pythagorean theorem says',
      html: `<p>In a right triangle, the square of the hypotenuse equals the sum of the squares of the other two sides: <strong>a² + b² = c²</strong>. The legs, a and b, are the two sides that meet at the right angle. The hypotenuse, c, is the side opposite the right angle and is always the longest.</p>
<p>The theorem only works for right triangles. For any other triangle use the <a href="/triangle-calculator/">triangle calculator</a>, which applies the law of cosines.</p>`,
    },
    {
      heading: 'Finding the hypotenuse',
      html: `<p>Square both legs, add the squares and take the square root.</p>
<p><strong>Example:</strong> legs of 9 and 12. 9² = 81 and 12² = 144. The sum is 225, and √225 = <strong>15</strong>. This is the 3-4-5 triangle scaled up by 3.</p>`,
    },
    {
      heading: 'Finding a missing leg',
      html: `<p>Rearrange the formula to a² = c² − b². Square the hypotenuse, subtract the square of the known leg and take the square root.</p>
<p><strong>Example:</strong> a 15-foot ladder with its base 9 feet from a wall. 15² − 9² = 225 − 81 = 144, and √144 = <strong>12</strong> feet up the wall.</p>
<p>If the subtraction gives a negative number, the sides are entered the wrong way round. The hypotenuse must be the larger value.</p>
<p>Most answers are not whole numbers. Legs of 1 and 1 give a hypotenuse of √2, about 1.4142, which is why the diagonal of a square is always about 41% longer than its side.</p>`,
    },
    {
      heading: 'Common Pythagorean triples',
      html: `<p>A Pythagorean triple is a set of three whole numbers that satisfy the theorem. Any multiple of a triple is also a triple.</p>
<table><thead><tr><th>a</th><th>b</th><th>c</th></tr></thead><tbody>
<tr><td>3</td><td>4</td><td>5</td></tr>
<tr><td>5</td><td>12</td><td>13</td></tr>
<tr><td>8</td><td>15</td><td>17</td></tr>
<tr><td>7</td><td>24</td><td>25</td></tr>
<tr><td>20</td><td>21</td><td>29</td></tr>
</tbody></table>
<p>Carpenters use the 3-4-5 rule to square a corner: measure 3 feet along one edge and 4 feet along the other. If the diagonal between the marks is exactly 5 feet, the corner is 90 degrees. Larger layouts use 6-8-10 or 9-12-15 for better accuracy.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you find the hypotenuse of a right triangle?', a: 'Square each leg, add the two squares and take the square root of the total. For legs 9 and 12: 81 + 144 = 225, and √225 = 15.' },
    { q: 'Does the Pythagorean theorem work for all triangles?', a: 'No. It applies only to right triangles, which have one 90-degree angle. For other triangles use the law of cosines, c² = a² + b² − 2ab cos(C).' },
    { q: 'What is the 3-4-5 rule?', a: 'A triangle with sides 3, 4 and 5 is always a right triangle because 9 + 16 = 25. Builders use it, or a multiple such as 6-8-10, to check that a corner is square.' },
    { q: 'How do I find the diagonal of a rectangle?', a: 'The diagonal is the hypotenuse of a right triangle formed by the length and width. A 16 by 9 inch screen has a diagonal of √(256 + 81) = √337 = 18.36 inches.' },
    { q: 'How can I tell whether a triangle is a right triangle?', a: 'Square the two shorter sides and add them. If the total equals the square of the longest side, the triangle has a right angle. Sides 8, 15 and 17 pass: 64 + 225 = 289 = 17².' },
  ],
  related: ['triangle-calculator', 'square-root-calculator', 'area-calculator', 'slope-calculator', 'circle-calculator', 'square-footage-calculator'],
  updated: '2026-12-30',
};
