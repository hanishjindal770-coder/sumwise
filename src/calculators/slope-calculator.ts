import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';

/** Rounded for display with no floating-point noise. */
function f(n: number): string {
  if (n === 0 || Math.abs(n) < 1e-13) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(5).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  // Two decimals for large values, four for mid-sized ones, six significant digits below 1.
  const r = a >= 100 ? parseFloat(n.toFixed(2)) : a >= 1 ? parseFloat(n.toFixed(4)) : parseFloat(n.toPrecision(6));
  return r.toLocaleString('en-US', { maximumFractionDigits: 12 });
}

/** Wrap negatives in parentheses for readable working. */
const p = (n: number): string => (n < 0 ? `(${f(n)})` : f(n));

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

/** "y = 2x - 1", "y = -x + 4", "y = 3" */
function slopeIntercept(m: number, b: number): string {
  if (Math.abs(m) < 1e-13) return `y = ${f(b)}`;
  const mx = m === 1 ? 'x' : m === -1 ? '-x' : `${f(m)}x`;
  if (Math.abs(b) < 1e-13) return `y = ${mx}`;
  return `y = ${mx} ${b < 0 ? '-' : '+'} ${f(Math.abs(b))}`;
}

export const calc: CalcLogic = {
  fields: [
    { id: 'x1', label: 'x₁', type: 'number', default: 2, half: true },
    { id: 'y1', label: 'y₁', type: 'number', default: 3, half: true },
    { id: 'x2', label: 'x₂', type: 'number', default: 6, half: true },
    { id: 'y2', label: 'y₂', type: 'number', default: 11, half: true },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const x1 = v.x1 as number;
    const y1 = v.y1 as number;
    const x2 = v.x2 as number;
    const y2 = v.y2 as number;
    if (x1 === x2 && y1 === y2) return { error: 'The two points are the same. A line needs two different points, so change one of the coordinates.' };
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (!Number.isFinite(dist)) return { error: 'Those coordinates are too large. Use smaller values.' };
    const mid = `(${f((x1 + x2) / 2)}, ${f((y1 + y2) / 2)})`;
    const pts = `(${f(x1)}, ${f(y1)}) and (${f(x2)}, ${f(y2)})`;
    const common: ResultItem[] = [
      { label: 'Distance between the points', value: f(dist), hint: '√(Δx² + Δy²)' },
      { label: 'Midpoint', value: mid },
      { label: 'Rise (Δy)', value: f(dy) },
      { label: 'Run (Δx)', value: f(dx) },
    ];
    const distStep = `Distance: √(${p(dx)}² + ${p(dy)}²) = √(${f(dx * dx)} + ${f(dy * dy)}) = √${f(dx * dx + dy * dy)} = ${f(dist)}`;
    const midStep = `Midpoint: ((${f(x1)} + ${p(x2)}) ÷ 2, (${f(y1)} + ${p(y2)}) ÷ 2) = ${mid}`;

    if (dx === 0) {
      return {
        primary: { label: 'Slope', value: 'Vertical line', sub: `Equation: x = ${f(x1)}` },
        summary: `The points ${pts} share the same x-value, so the line is vertical. A vertical line has no defined slope because the run is zero.`,
        items: [{ label: 'Equation of the line', value: `x = ${f(x1)}` }, { label: 'Angle from the x-axis', value: '90°' }, { label: 'x-intercept', value: `(${f(x1)}, 0)` }, { label: 'Perpendicular slope', value: '0', hint: 'A horizontal line' }, ...common],
        steps: [
          `Rise: y₂ − y₁ = ${f(y2)} − ${p(y1)} = ${f(dy)}`,
          `Run: x₂ − x₁ = ${f(x2)} − ${p(x1)} = 0`,
          'Slope = rise ÷ run, and division by zero has no answer, so the slope is not defined.',
          `Every point on the line has the same x-value, so its equation is x = ${f(x1)}`,
          distStep,
          midStep,
        ],
      };
    }

    const m = dy / dx;
    const b = y1 - m * x1;
    const angle = (Math.atan(m) * 180) / Math.PI;
    const allInt = [x1, y1, x2, y2].every(Number.isInteger);
    let frac: string | null = null;
    let standard: string | null = null;
    let eqFrac: string | null = null;
    let mText = f(m);
    if (allInt) {
      const g = gcd(dy, dx) || 1;
      let n = dy / g;
      let d = dx / g;
      if (d < 0) {
        n = -n;
        d = -d;
      }
      if (d !== 1) {
        frac = `${n}/${d}`;
        mText = `${n < 0 ? '-' : ''}(${Math.abs(n)}/${d})`;
        // Exact intercept as a fraction: b = (y1 × d − n × x1) / d.
        const bn = y1 * d - n * x1;
        const bg = gcd(bn, d) || 1;
        const bTop = Math.abs(bn) / bg;
        const bBot = d / bg;
        const bText = bBot === 1 ? String(bTop) : `${bTop}/${bBot}`;
        eqFrac = `y = ${mText}x${bn === 0 ? '' : ` ${bn < 0 ? '-' : '+'} ${bText}`}`;
      }
      // Standard form Ax + By = C with whole numbers and A positive (or B positive when A is 0).
      let A = n;
      let B = -d;
      let C = n * x1 - d * y1;
      if (A < 0 || (A === 0 && B < 0)) {
        A = -A;
        B = -B;
        C = -C;
      }
      const ax = A === 0 ? '' : `${A === 1 ? '' : f(A)}x`;
      const by = B === 0 ? '' : `${ax ? (B < 0 ? ' - ' : ' + ') : B < 0 ? '-' : ''}${Math.abs(B) === 1 ? '' : f(Math.abs(B))}y`;
      standard = `${ax}${by} = ${f(C)}`;
    }
    const eqDec = slopeIntercept(m, b);
    const eq = eqFrac ?? eqDec;
    const minus = (name: string, val: number): string => (val === 0 ? name : `${name} ${val < 0 ? '+' : '−'} ${f(Math.abs(val))}`);
    const direction = m > 0 ? 'rises from left to right' : m < 0 ? 'falls from left to right' : 'is horizontal';
    return {
      primary: { label: 'Slope (m)', value: f(m), sub: frac ? `As a fraction: ${frac}` : undefined, n: m },
      summary: `The line through ${pts} has a slope of ${frac ?? f(m)} and ${direction}. Its equation is ${eq}.`,
      items: [
        { label: 'Equation (slope-intercept form)', value: eq, hint: eqFrac ? `In decimals: ${eqDec}` : undefined },
        { label: 'y-intercept (b)', value: f(b), hint: `The line crosses the y-axis at (0, ${f(b)})` },
        ...(m !== 0 ? [{ label: 'x-intercept', value: `(${f(-b / m)}, 0)` }] : []),
        { label: 'Point-slope form', value: `${minus('y', y1)} = ${mText}${x1 === 0 ? 'x' : `(${minus('x', x1)})`}` },
        ...(standard ? [{ label: 'Standard form', value: standard }] : []),
        { label: 'Angle from the x-axis', value: `${f(parseFloat(angle.toFixed(4)))}°`, hint: 'arctan of the slope' },
        { label: 'Grade', value: `${f(parseFloat((m * 100).toPrecision(8)))}%`, hint: 'Slope × 100, as used for roads and ramps' },
        ...(m !== 0 ? [{ label: 'Perpendicular slope', value: f(-1 / m), hint: 'Negative reciprocal' }] : [{ label: 'Perpendicular line', value: 'Vertical' }]),
        ...common,
      ],
      steps: [
        `Rise: y₂ − y₁ = ${f(y2)} − ${p(y1)} = ${f(dy)}`,
        `Run: x₂ − x₁ = ${f(x2)} − ${p(x1)} = ${f(dx)}`,
        `Slope: m = rise ÷ run = ${f(dy)} ÷ ${p(dx)} = ${f(m)}${frac ? ` (${frac} as a fraction)` : ''}`,
        `y-intercept: b = y₁ − m × x₁ = ${f(y1)} − ${p(m)} × ${p(x1)} = ${f(b)}`,
        `Equation: ${eq}`,
        distStep,
        midStep,
        `Angle: arctan(${f(m)}) = ${f(parseFloat(angle.toFixed(4)))}°`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'slope-calculator',
  name: 'Slope Calculator',
  category: 'math',
  title: 'Slope Calculator: Slope, Equation, Distance & Midpoint',
  description:
    'Enter two points to find the slope, y-intercept and equation of the line, plus the distance, midpoint and angle. Every step is shown with your numbers.',
  intro: 'Enter the coordinates of two points. You get the slope, the equation of the line through them, the distance between them, the midpoint and the angle of the line.',
  aliases: ['slope of a line', 'rise over run', 'slope intercept form', 'equation of a line', 'distance formula', 'midpoint calculator', 'gradient calculator', 'y = mx + b', 'two point form'],
  formula: 'Slope       m = (y₂ − y₁) ÷ (x₂ − x₁)\nIntercept   b = y₁ − m × x₁\nLine        y = mx + b\nDistance    d = √( (x₂ − x₁)² + (y₂ − y₁)² )\nMidpoint    ( (x₁ + x₂) ÷ 2 , (y₁ + y₂) ÷ 2 )',
  sections: [
    {
      heading: 'How to find the slope between two points',
      html: `<p>Slope measures how steep a line is. It is the change in y (the rise) divided by the change in x (the run).</p>
<ol>
<li>Subtract the y-values: y₂ − y₁.</li>
<li>Subtract the x-values in the same order: x₂ − x₁.</li>
<li>Divide the first result by the second.</li>
</ol>
<p>It does not matter which point you call the first, as long as you use the same order on the top and the bottom.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Take the points (2, 3) and (6, 11).</p>
<ul>
<li>Rise: 11 − 3 = 8</li>
<li>Run: 6 − 2 = 4</li>
<li>Slope: 8 ÷ 4 = <strong>2</strong></li>
<li>y-intercept: b = 3 − 2 × 2 = <strong>−1</strong></li>
<li>Equation: <strong>y = 2x − 1</strong></li>
<li>Distance: √(4² + 8²) = √80 = 8.9443</li>
<li>Midpoint: ((2 + 6) ÷ 2, (3 + 11) ÷ 2) = (4, 7)</li>
</ul>
<p>Check the equation with the second point: 2 × 6 − 1 = 11.</p>`,
    },
    {
      heading: 'Reading the slope',
      html: `<table><thead><tr><th>Slope</th><th>Line</th></tr></thead><tbody>
<tr><td>Positive</td><td>Rises from left to right</td></tr>
<tr><td>Negative</td><td>Falls from left to right</td></tr>
<tr><td>Zero</td><td>Horizontal, with the equation y = b</td></tr>
<tr><td>Not defined</td><td>Vertical, with the equation x = a</td></tr>
</tbody></table>
<p>Parallel lines have equal slopes. Perpendicular lines have slopes that are negative reciprocals of each other, so a line with slope 2 is perpendicular to one with slope −1/2.</p>`,
    },
    {
      heading: 'Slope, grade and angle',
      html: `<p>Outside the classroom, slope is usually quoted as a percent grade or a ratio. Multiply the slope by 100 to get the grade: a slope of 0.06 is a 6% grade, meaning 6 feet of climb for every 100 feet of horizontal distance. The angle is the arctangent of the slope, so a 100% grade is 45°, not 90°.</p>
<p>The 2010 ADA Standards for Accessible Design limit ramp runs to a slope of 1:12, which is 8.33% or about 4.76°. Roof pitch uses the same idea, written as inches of rise per 12 inches of run: a 6/12 roof has a slope of 0.5.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the slope formula?', a: 'm = (y₂ − y₁) ÷ (x₂ − x₁). It is the change in y divided by the change in x between any two points on the line.' },
    { q: 'What is the slope of a vertical line?', a: 'It is not defined. Both points have the same x-value, so the run is zero and the formula would divide by zero. The equation of the line is x = a constant.' },
    { q: 'What is the slope of a horizontal line?', a: 'Zero. The y-values are equal, so the rise is 0 and 0 divided by any run is 0. The equation is y = a constant.' },
    { q: 'How do I find the equation of a line from two points?', a: 'Find the slope m, then substitute one point into b = y − mx to get the y-intercept. For (2, 3) and (6, 11): m = 2 and b = 3 − 4 = −1, so y = 2x − 1.' },
    { q: 'How do I convert slope to degrees?', a: 'Take the arctangent of the slope. A slope of 1 is 45°, a slope of 2 is 63.43° and a slope of 0.0833 (a 1:12 ramp) is 4.76°.' },
    { q: 'What is the slope of a perpendicular line?', a: 'The negative reciprocal. Flip the fraction and change the sign: a line with slope 2 has perpendiculars with slope −1/2, and their slopes multiply to −1.' },
  ],
  sources: [{ label: '2010 ADA Standards for Accessible Design, section 405 (Ramps)', url: 'https://www.ada.gov/law-and-regs/design-standards/2010-stds/' }],
  related: ['pythagorean-theorem-calculator', 'quadratic-formula-calculator', 'triangle-calculator', 'percentage-calculator', 'ratio-calculator', 'roofing-calculator'],
  updated: '2026-12-30',
};
