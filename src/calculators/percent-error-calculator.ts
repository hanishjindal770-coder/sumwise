import type { CalcLogic, CalcPage } from '../lib/types';

/** Up to `sig` significant digits with no floating-point noise. */
function f(n: number, sig = 10): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(sig - 1).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(sig)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/** Wrap negatives in parentheses for readable working. */
const p = (n: number): string => (n < 0 ? `(${f(n)})` : f(n));

export const calc: CalcLogic = {
  fields: [
    { id: 'measured', label: 'Measured (experimental) value', type: 'number', default: 9.6, help: 'What you observed, estimated or calculated' },
    { id: 'actual', label: 'True (accepted) value', type: 'number', default: 9.81, help: 'The known, theoretical or reference value' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const m = v.measured as number;
    const t = v.actual as number;
    if (t === 0) return { error: 'The true value cannot be zero, because percent error divides by it. Report the absolute error instead, which is the measured value minus the true value.' };
    const diff = m - t;
    const abs = Math.abs(diff);
    const rel = abs / Math.abs(t);
    const pe = rel * 100;
    const signed = (diff / Math.abs(t)) * 100;
    if (!Number.isFinite(pe)) return { error: 'Those values are too far apart to compare. Check the numbers and try again.' };
    const dir = diff > 0 ? 'above' : diff < 0 ? 'below' : 'equal to';
    return {
      primary: { label: 'Percent error', value: `${f(pe, 6)}%`, n: pe, fmt: 'pct', sub: diff === 0 ? 'The measurement matches the true value' : `Measured value is ${dir} the true value` },
      summary: diff === 0 ? `The measured value equals the true value, so the percent error is 0%.` : `A measurement of ${f(m)} against a true value of ${f(t)} is off by ${f(abs)}, a percent error of ${f(pe, 6)}%.`,
      items: [
        { label: 'Absolute error', value: f(abs), hint: '|measured − true|, in the original units' },
        { label: 'Relative error', value: f(rel, 6), hint: 'Absolute error ÷ |true value|' },
        { label: 'Signed percent error', value: `${signed > 0 ? '+' : ''}${f(signed, 6)}%`, hint: diff > 0 ? 'Positive: the measurement is too high' : diff < 0 ? 'Negative: the measurement is too low' : 'No error' },
        { label: 'Measured as a share of true', value: `${f((m / t) * 100, 6)}%` },
      ],
      chart: m > 0 && t > 0 ? { type: 'bars', bars: [{ label: 'Measured', value: m, display: f(m) }, { label: 'True', value: t, display: f(t) }] } : undefined,
      chartTitle: 'Measured vs. true value',
      steps: [
        `Subtract the true value from the measured value: ${f(m)} − ${p(t)} = ${f(diff)}`,
        `Take the absolute value: |${f(diff)}| = ${f(abs)}`,
        `Divide by the ${t < 0 ? 'absolute value of the true value' : 'true value'}: ${f(abs)} ÷ ${f(Math.abs(t))} = ${f(rel, 6)}`,
        `Multiply by 100: ${f(rel, 6)} × 100 = ${f(pe, 6)}%`,
        diff === 0 ? 'The values match, so there is no error.' : `The measured value is ${dir} the true value, so the signed error is ${signed > 0 ? '+' : ''}${f(signed, 6)}%.`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'percent-error-calculator',
  name: 'Percent Error Calculator',
  category: 'math',
  title: 'Percent Error Calculator: Formula & Step-by-Step',
  description:
    'Calculate percent error between a measured value and the true value. Shows absolute error, relative error and the signed error, with each step worked.',
  intro: 'Enter the value you measured and the accepted true value. The calculator returns the percent error, the absolute and relative error, and whether you were over or under.',
  aliases: ['percentage error', 'experimental error', 'percent error formula', 'relative error calculator', 'absolute error', 'error percentage', 'lab error calculator'],
  formula: 'Percent error = |measured − true| ÷ |true| × 100',
  sections: [
    {
      heading: 'How to calculate percent error',
      html: `<p>Percent error says how far a measurement is from the accepted value, as a percentage of that accepted value.</p>
<ol>
<li>Subtract the true value from the measured value.</li>
<li>Take the absolute value, which drops any minus sign.</li>
<li>Divide by the true value.</li>
<li>Multiply by 100.</li>
</ol>
<p>The true value always goes in the denominator. It is the reference the measurement is being judged against.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>In a physics lab you measure the acceleration due to gravity as 9.6 m/s². The accepted value is 9.81 m/s².</p>
<ul>
<li>Difference: 9.6 − 9.81 = −0.21</li>
<li>Absolute error: 0.21 m/s²</li>
<li>Relative error: 0.21 ÷ 9.81 = 0.0214067</li>
<li>Percent error: <strong>2.14067%</strong></li>
</ul>
<p>The measurement came in low, so the signed percent error is −2.14%.</p>`,
    },
    {
      heading: 'Absolute, relative and percent error',
      html: `<table><thead><tr><th>Measure</th><th>Formula</th><th>Units</th></tr></thead><tbody>
<tr><td>Absolute error</td><td>|measured − true|</td><td>Same as the measurement</td></tr>
<tr><td>Relative error</td><td>absolute error ÷ |true|</td><td>None (a decimal)</td></tr>
<tr><td>Percent error</td><td>relative error × 100</td><td>Percent</td></tr>
</tbody></table>
<p>Absolute error alone can mislead. Being off by 1 gram matters a great deal when weighing 5 grams (20% error) and hardly at all when weighing 5 kilograms (0.02% error). Percent error puts both on the same scale.</p>`,
    },
    {
      heading: 'Signed or unsigned',
      html: `<p>Most textbooks define percent error with an absolute value, so it is never negative. Some chemistry and physics courses keep the sign so the result also shows the direction: positive when the measurement is too high and negative when it is too low. The calculator reports both. Check which convention your instructor or lab manual uses.</p>
<p>Percent error is not the same as percent difference. Percent error compares a measurement with a known correct value. Percent difference compares two measurements when neither is known to be right, and divides by their average. For that, use the <a href="/percentage-change-calculator/">percentage change calculator</a> in percent difference mode.</p>
<p>What counts as acceptable depends on the field and the instrument. Always compare against the tolerance stated for your experiment or task rather than a general rule.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the formula for percent error?', a: 'Percent error = |measured value − true value| ÷ |true value| × 100. For a measurement of 9.6 and a true value of 9.81, that is 0.21 ÷ 9.81 × 100 = 2.14%.' },
    { q: 'Can percent error be negative?', a: 'With the standard absolute-value formula it cannot. If your course uses the signed version, a negative result means the measured value was below the true value.' },
    { q: 'Can percent error be greater than 100%?', a: 'Yes. If the measured value is more than double the true value, the error exceeds 100%. Measuring 25 when the true value is 10 gives a 150% error.' },
    { q: 'What is the difference between percent error and percent difference?', a: 'Percent error compares a measurement with an accepted true value and divides by that true value. Percent difference compares two measured values with no accepted reference and divides by their average.' },
    { q: 'Which value goes on the bottom of the percent error formula?', a: 'The true, accepted or theoretical value. Dividing by the measured value instead is a common mistake and gives a different answer.' },
    { q: 'What if the true value is zero?', a: 'Percent error cannot be calculated, because it would mean dividing by zero. Report the absolute error instead.' },
  ],
  related: ['percentage-change-calculator', 'percentage-calculator', 'standard-deviation-calculator', 'average-calculator', 'rounding-calculator', 'scientific-notation-calculator'],
  updated: '2026-12-30',
};
