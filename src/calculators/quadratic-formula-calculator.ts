import type { CalcLogic, CalcPage } from '../lib/types';

/** Up to 8 significant digits with no floating-point noise. */
function f(n: number): string {
  if (n === 0 || Math.abs(n) < 1e-12) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(7).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/** Wrap negatives in parentheses for readable working. */
const p = (n: number): string => (n < 0 ? `(${f(n)})` : f(n));

/** "2x² - 4x - 6" */
function poly(a: number, b: number, c: number): string {
  let s = `${a === 1 ? '' : a === -1 ? '-' : f(a)}x²`;
  if (b !== 0) s += ` ${b < 0 ? '-' : '+'} ${Math.abs(b) === 1 ? '' : f(Math.abs(b))}x`;
  if (c !== 0) s += ` ${c < 0 ? '-' : '+'} ${f(Math.abs(c))}`;
  return s;
}

/** "(x - 3)" for a root of 3, "(x + 1)" for a root of -1. */
const factor = (r: number): string => (Math.abs(r) < 1e-12 ? 'x' : `(x ${r < 0 ? '+' : '-'} ${f(Math.abs(r))})`);

export const calc: CalcLogic = {
  fields: [
    { id: 'a', label: 'a (coefficient of x²)', type: 'number', default: 2, noGroup: true },
    { id: 'b', label: 'b (coefficient of x)', type: 'number', default: -4, noGroup: true, half: true },
    { id: 'c', label: 'c (constant)', type: 'number', default: -6, noGroup: true, half: true },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const a = v.a as number;
    const b = v.b as number;
    const c = v.c as number;
    if (a === 0) {
      return { error: b === 0 ? 'Both a and b are zero, so there is no equation to solve. Enter a value for a.' : `With a = 0 the equation is linear, not quadratic. Its solution is x = −c ÷ b = ${f(-c / b)}. Enter a non-zero value for a to use the quadratic formula.` };
    }
    const d = b * b - 4 * a * c;
    if (!Number.isFinite(d)) return { error: 'Those coefficients are too large. Use smaller values.' };
    const h = -b / (2 * a);
    const k = c - (b * b) / (4 * a);
    const eq = `${poly(a, b, c)} = 0`;
    const vertexItems = [
      { label: 'Discriminant (b² − 4ac)', value: f(d), hint: d > 0 ? 'Positive: two real roots' : d === 0 ? 'Zero: one repeated real root' : 'Negative: two complex roots' },
      { label: 'Vertex', value: `(${f(h)}, ${f(k)})`, hint: a > 0 ? 'Lowest point; the parabola opens upward' : 'Highest point; the parabola opens downward' },
      { label: 'Axis of symmetry', value: `x = ${f(h)}` },
      { label: 'y-intercept', value: `(0, ${f(c)})` },
      { label: 'Sum of the roots (−b ÷ a)', value: f(-b / a) },
      { label: 'Product of the roots (c ÷ a)', value: f(c / a) },
    ];
    const head = [
      `Identify the coefficients in ${eq}: a = ${f(a)}, b = ${f(b)}, c = ${f(c)}`,
      `Find the discriminant: b² − 4ac = ${p(b)}² − 4 × ${p(a)} × ${p(c)} = ${f(b * b)} − ${p(4 * a * c)} = ${f(d)}`,
    ];
    const vertexStep = `Vertex: x = −b ÷ 2a = ${f(-b)} ÷ ${p(2 * a)} = ${f(h)}, and y at that point is ${f(k)}`;

    if (d < 0) {
      const re = h;
      const im = Math.sqrt(-d) / (2 * Math.abs(a));
      const r1 = `${re === 0 ? '' : f(re) + ' + '}${f(im)}i`;
      const r2 = `${re === 0 ? '-' : f(re) + ' - '}${f(im)}i`;
      return {
        primary: { label: 'Roots (complex)', value: `x = ${re === 0 ? '±' : f(re) + ' ± '}${f(im)}i`, sub: 'No real solutions', n: undefined },
        summary: `${eq} has no real solutions because the discriminant is negative. Its two complex roots are ${r1} and ${r2}.`,
        items: [{ label: 'x₁', value: r1 }, { label: 'x₂', value: r2 }, ...vertexItems],
        steps: [
          ...head,
          `The discriminant is negative, so the square root is imaginary: √${p(d)} = √${f(-d)} × i = ${f(Math.sqrt(-d))}i`,
          `Apply the formula: x = (−b ± √D) ÷ 2a = (${f(-b)} ± ${f(Math.sqrt(-d))}i) ÷ ${p(2 * a)}`,
          `Split into real and imaginary parts: x = ${re === 0 ? '' : f(re) + ' '}±${re === 0 ? '' : ' '}${f(im)}i`,
          vertexStep,
        ],
        notes: ['The graph never crosses the x-axis, which is why there are no real roots.'],
      };
    }

    const sq = Math.sqrt(d);
    // Numerically stable form: avoids subtracting two nearly equal numbers.
    const q = -0.5 * (b + (b >= 0 ? 1 : -1) * sq);
    let x1 = d === 0 ? h : q / a;
    let x2 = d === 0 ? h : q === 0 ? 0 : c / q;
    if (x1 < x2) [x1, x2] = [x2, x1];
    const lead = a === 1 ? '' : a === -1 ? '-' : f(a);
    const factored = d === 0 ? `${lead}${factor(x1)}²` : `${lead}${factor(x1)}${factor(x2)}`;
    const perfect = Number.isInteger(sq);
    return {
      primary: { label: d === 0 ? 'Root (repeated)' : 'Roots', value: d === 0 ? `x = ${f(x1)}` : `x = ${f(x1)} or x = ${f(x2)}`, n: x1 },
      summary: d === 0 ? `${eq} has one repeated real solution, x = ${f(x1)}. The parabola touches the x-axis at its vertex.` : `${eq} has two real solutions: x = ${f(x1)} and x = ${f(x2)}.`,
      items: [...(d === 0 ? [{ label: 'x', value: f(x1) }] : [{ label: 'x₁', value: f(x1) }, { label: 'x₂', value: f(x2) }]), { label: 'Factored form', value: `${factored} = 0` }, ...vertexItems],
      steps: [
        ...head,
        `Take the square root of the discriminant: √${f(d)} = ${f(sq)}${perfect ? '' : ' (not a perfect square, so the roots are irrational)'}`,
        `Apply the formula: x = (−b ± √D) ÷ 2a = (${f(-b)} ± ${f(sq)}) ÷ ${p(2 * a)}`,
        ...(d === 0
          ? [`The ± adds zero, so there is one root: x = ${f(-b)} ÷ ${p(2 * a)} = ${f(x1)}`]
          : [`With the plus sign: x = (${f(-b)} + ${f(sq)}) ÷ ${p(2 * a)} = ${f((-b + sq) / (2 * a))}`, `With the minus sign: x = (${f(-b)} − ${f(sq)}) ÷ ${p(2 * a)} = ${f((-b - sq) / (2 * a))}`]),
        vertexStep,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'quadratic-formula-calculator',
  name: 'Quadratic Formula Calculator',
  category: 'math',
  title: 'Quadratic Formula Calculator: Solve ax² + bx + c = 0',
  description:
    'Solve any quadratic equation with the quadratic formula. Get real or complex roots, the discriminant, vertex and factored form, with each step shown.',
  intro: 'Enter the coefficients a, b and c of ax² + bx + c = 0. You get both roots, real or complex, along with the discriminant, the vertex and the full working.',
  aliases: ['quadratic equation solver', 'quadratic solver', 'solve quadratic', 'discriminant calculator', 'roots of quadratic', 'parabola vertex', 'ax2+bx+c'],
  formula: 'x = ( −b ± √(b² − 4ac) ) ÷ 2a\n\nDiscriminant D = b² − 4ac\nVertex = ( −b ÷ 2a ,  c − b² ÷ 4a )',
  sections: [
    {
      heading: 'How to use the quadratic formula',
      html: `<p>Any quadratic equation can be written as ax² + bx + c = 0, where a is not zero. The quadratic formula gives its solutions directly:</p>
<p><strong>x = (−b ± √(b² − 4ac)) ÷ 2a</strong></p>
<ol>
<li>Move every term to one side so the equation equals zero.</li>
<li>Read off a, b and c, keeping their signs.</li>
<li>Work out the discriminant, b² − 4ac.</li>
<li>Take its square root, then compute the formula once with plus and once with minus.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Solve 2x² − 4x − 6 = 0. Here a = 2, b = −4 and c = −6.</p>
<ul>
<li>Discriminant: (−4)² − 4 × 2 × (−6) = 16 + 48 = 64</li>
<li>Square root: √64 = 8</li>
<li>x = (4 + 8) ÷ 4 = <strong>3</strong></li>
<li>x = (4 − 8) ÷ 4 = <strong>−1</strong></li>
</ul>
<p>Check by substituting: 2(3)² − 4(3) − 6 = 18 − 12 − 6 = 0. The factored form is 2(x − 3)(x + 1), and the vertex of the parabola is at (1, −8).</p>`,
    },
    {
      heading: 'What the discriminant tells you',
      html: `<table><thead><tr><th>Discriminant</th><th>Roots</th><th>Graph</th></tr></thead><tbody>
<tr><td>Positive</td><td>Two different real roots</td><td>Crosses the x-axis twice</td></tr>
<tr><td>Zero</td><td>One repeated real root</td><td>Touches the x-axis at the vertex</td></tr>
<tr><td>Negative</td><td>Two complex roots</td><td>Never reaches the x-axis</td></tr>
</tbody></table>
<p>When the discriminant is a perfect square and the coefficients are whole numbers, the roots are rational and the quadratic factors neatly. Otherwise the roots contain a square root that does not simplify to a whole number.</p>`,
    },
    {
      heading: 'Complex roots',
      html: `<p>A negative discriminant means taking the square root of a negative number. Using i for √−1, the roots come out as a pair of the form p ± qi. For x² + 2x + 5 = 0 the discriminant is 4 − 20 = −16, so x = (−2 ± 4i) ÷ 2 = −1 ± 2i. Complex roots of a quadratic with real coefficients always come as such a conjugate pair.</p>`,
    },
    {
      heading: 'Vertex and axis of symmetry',
      html: `<p>The graph of a quadratic is a parabola. Its turning point, the vertex, sits at x = −b ÷ 2a, exactly halfway between the two roots. If a is positive the parabola opens upward and the vertex is the minimum. If a is negative it opens downward and the vertex is the maximum. This is the value to look for in problems that ask for a maximum height, maximum revenue or minimum cost.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the quadratic formula?', a: 'x = (−b ± √(b² − 4ac)) ÷ 2a. It solves any equation of the form ax² + bx + c = 0 where a is not zero.' },
    { q: 'What does the discriminant tell you?', a: 'The discriminant b² − 4ac tells you how many real solutions there are: two if it is positive, one if it is zero and none if it is negative. In the last case the two solutions are complex numbers.' },
    { q: 'Can a quadratic equation have no solution?', a: 'It can have no real solution, which happens when the discriminant is negative. It always has two solutions among the complex numbers, counting a repeated root twice.' },
    { q: 'What if a is zero?', a: 'Then the x² term disappears and the equation is linear: bx + c = 0, with the single solution x = −c ÷ b. The quadratic formula does not apply because it would divide by zero.' },
    { q: 'How do I find the vertex of a parabola?', a: 'The x-coordinate is −b ÷ 2a. Substitute that back into the equation to get the y-coordinate. For y = 2x² − 4x − 6 the vertex is at x = 1 and y = −8.' },
    { q: 'When should I factor instead of using the formula?', a: 'Factoring is faster when the roots are small whole numbers, such as x² − 5x + 6 = (x − 2)(x − 3). The formula always works, including when the roots are irrational or complex.' },
  ],
  related: ['square-root-calculator', 'exponent-calculator', 'slope-calculator', 'pythagorean-theorem-calculator', 'scientific-calculator', 'fraction-calculator'],
  updated: '2026-12-30',
};
