import type { CalcLogic, CalcPage } from '../lib/types';

/** Up to `sig` significant digits with no floating-point noise. */
function f(n: number, sig = 8): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(sig - 1).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(sig)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

function parseList(text: unknown): { nums: number[]; bad: string[] } {
  const nums: number[] = [];
  const bad: string[] = [];
  for (const part of String(text ?? '').replace(/−/g, '-').split(/[\s,;]+/)) {
    if (!part) continue;
    const n = Number(part.replace(/[$%]/g, ''));
    if (Number.isFinite(n) && /\d/.test(part)) nums.push(n);
    else bad.push(part);
  }
  return { nums, bad };
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'data',
      label: 'Data set',
      type: 'text',
      multiline: true,
      default: '4, 8, 15, 16, 23, 42',
      placeholder: 'e.g. 4, 8, 15, 16, 23, 42',
      help: 'Separate numbers with commas, spaces or new lines. Do not use commas inside a number.',
    },
    {
      id: 'kind',
      label: 'The data is',
      type: 'select',
      segmented: true,
      default: 'sample',
      options: [
        { value: 'sample', label: 'A sample' },
        { value: 'population', label: 'The whole population' },
      ],
      help: 'Choose sample when your numbers are part of a larger group. This divides by n − 1.',
    },
  ],
  compute(v) {
    const { nums, bad } = parseList(v.data);
    if (!nums.length) return { error: 'Enter at least two numbers. Separate them with commas, spaces or new lines, for example 4, 8, 15, 16.' };
    if (nums.length > 5000) return { error: 'Enter 5,000 numbers or fewer.' };
    const sample = v.kind !== 'population';
    const n = nums.length;
    if (sample && n < 2) return { error: 'A sample standard deviation needs at least two numbers, because it divides by n − 1. Add another value or switch to population.' };
    const sum = nums.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const ss = nums.reduce((a, x) => a + (x - mean) ** 2, 0);
    if (!Number.isFinite(ss)) return { error: 'Those numbers are too large to square. Use smaller values.' };
    const varP = ss / n;
    const varS = n > 1 ? ss / (n - 1) : 0;
    const variance = sample ? varS : varP;
    const sd = Math.sqrt(variance);
    const se = sd / Math.sqrt(n);
    const divisor = sample ? n - 1 : n;
    const sym = sample ? 's' : 'σ';
    const short = n <= 12;

    return {
      primary: { label: `${sample ? 'Sample' : 'Population'} standard deviation (${sym})`, value: f(sd, 6), n: sd, sub: `Mean ${f(mean, 6)}, n = ${f(n)}` },
      summary: `Your ${f(n)} values have a mean of ${f(mean, 6)} and a ${sample ? 'sample' : 'population'} standard deviation of ${f(sd, 6)}.`,
      items: [
        { label: `Variance (${sample ? 's²' : 'σ²'})`, value: f(variance, 6) },
        { label: 'Mean', value: f(mean, 6) },
        { label: 'Count (n)', value: f(n) },
        { label: 'Sum', value: f(sum) },
        { label: 'Sum of squared deviations', value: f(ss, 6) },
        { label: 'Standard error of the mean', value: f(se, 6), hint: `${sym} ÷ √n` },
        ...(n > 1
          ? [sample ? { label: 'Population standard deviation (σ)', value: f(Math.sqrt(varP), 6), hint: 'If this were the whole population' } : { label: 'Sample standard deviation (s)', value: f(Math.sqrt(varS), 6), hint: 'If this were a sample' }]
          : []),
        ...(mean !== 0 ? [{ label: 'Coefficient of variation', value: `${f((sd / Math.abs(mean)) * 100, 4)}%`, hint: 'Standard deviation as a share of the mean' }] : []),
      ],
      table: {
        title: 'Deviations from the mean',
        columns: ['Value (x)', 'Deviation (x − mean)', 'Squared deviation'],
        rows: [...nums.slice(0, 200).map((x) => [f(x), f(x - mean, 6), f((x - mean) ** 2, 6)]), ['Total', '0', f(ss, 6)]],
        note: n > 200 ? `Showing the first 200 of ${f(n)} values. The total covers all of them.` : 'Deviations always add up to zero. The squared deviations add up to the sum of squares.',
      },
      steps: [
        `Find the mean: ${short ? nums.map((x) => (x < 0 ? `(${f(x)})` : f(x))).join(' + ') + ' = ' : 'sum = '}${f(sum)}, and ${f(sum)} ÷ ${f(n)} = ${f(mean, 6)}`,
        `Subtract the mean from each value to get the deviations${short ? `: ${nums.map((x) => f(x - mean, 5)).join(', ')}` : ' (see the table below)'}`,
        `Square each deviation${short ? `: ${nums.map((x) => f((x - mean) ** 2, 5)).join(', ')}` : ''}`,
        `Add the squared deviations: ${f(ss, 6)}`,
        `Divide by ${sample ? `n − 1 = ${f(n)} − 1 = ${f(divisor)}` : `n = ${f(n)}`} to get the variance: ${f(ss, 6)} ÷ ${f(divisor)} = ${f(variance, 6)}`,
        `Take the square root: √${f(variance, 6)} = ${f(sd, 6)}`,
        `Standard error = ${sym} ÷ √n = ${f(sd, 6)} ÷ √${f(n)} = ${f(se, 6)}`,
      ],
      notes: bad.length ? [`Skipped ${bad.length === 1 ? 'one entry' : `${bad.length} entries`} that could not be read as numbers: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? ', …' : ''}`] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'standard-deviation-calculator',
  name: 'Standard Deviation Calculator',
  category: 'math',
  title: 'Standard Deviation Calculator: Sample & Population',
  description:
    'Calculate sample or population standard deviation, variance, mean and standard error from a list of numbers. Shows each step and a table of deviations.',
  intro: 'Paste your data to get the standard deviation, variance, mean and standard error. The table shows every deviation and squared deviation so you can follow the working.',
  aliases: ['std dev', 'variance calculator', 'sample standard deviation', 'population standard deviation', 'sigma', 'standard error', 'stdev'],
  formula: 'Sample:      s = √( Σ(x − x̄)² ÷ (n − 1) )\nPopulation:  σ = √( Σ(x − μ)² ÷ n )\nStandard error = s ÷ √n',
  sections: [
    {
      heading: 'What standard deviation tells you',
      html: `<p>Standard deviation measures how spread out a set of numbers is around its mean. A small value means the numbers sit close to the average. A large value means they are scattered. It is expressed in the same units as the data, which makes it easier to interpret than the variance.</p>
<p>Two classes can both average 80 on a test. If one has a standard deviation of 3, nearly everyone scored in the high 70s or low 80s. If the other has a standard deviation of 15, the scores run from failing to perfect.</p>`,
    },
    {
      heading: 'How to calculate standard deviation by hand',
      html: `<ol>
<li>Find the mean of the data.</li>
<li>Subtract the mean from each value. These are the deviations.</li>
<li>Square each deviation so negatives do not cancel positives.</li>
<li>Add the squared deviations.</li>
<li>Divide by n − 1 for a sample, or by n for a population. This is the variance.</li>
<li>Take the square root of the variance.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Data: 4, 8, 15, 16, 23, 42. The sum is 108, so the mean is 108 ÷ 6 = 18.</p>
<table><thead><tr><th>Value</th><th>Deviation</th><th>Squared</th></tr></thead><tbody>
<tr><td>4</td><td>−14</td><td>196</td></tr>
<tr><td>8</td><td>−10</td><td>100</td></tr>
<tr><td>15</td><td>−3</td><td>9</td></tr>
<tr><td>16</td><td>−2</td><td>4</td></tr>
<tr><td>23</td><td>5</td><td>25</td></tr>
<tr><td>42</td><td>24</td><td>576</td></tr>
</tbody></table>
<p>The squared deviations add up to 910. As a sample, the variance is 910 ÷ 5 = 182 and the standard deviation is √182 = <strong>13.4907</strong>. As a population, the variance is 910 ÷ 6 = 151.667 and the standard deviation is <strong>12.3153</strong>.</p>`,
    },
    {
      heading: 'Sample or population',
      html: `<p>Use the <strong>population</strong> formula only when your data includes every member of the group you care about, such as the final grades of every student in one class.</p>
<p>Use the <strong>sample</strong> formula when your data is a subset used to estimate a larger group, such as 200 survey responses standing in for a whole city. A sample tends to understate the true spread, and dividing by n − 1 instead of n corrects for that. This is called Bessel’s correction. If you are unsure, sample is the usual choice, and it is what the STDEV function returns in Excel and Google Sheets.</p>
<p>For data that follows a normal distribution, about 68% of values fall within one standard deviation of the mean, 95% within two and 99.7% within three.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the difference between sample and population standard deviation?', a: 'The sample formula divides the sum of squared deviations by n − 1 and the population formula divides by n. The sample value is always slightly larger. Use sample when your data is part of a bigger group.' },
    { q: 'What is the relationship between variance and standard deviation?', a: 'Standard deviation is the square root of the variance. A variance of 182 gives a standard deviation of 13.49. Variance is in squared units, while standard deviation is in the same units as the data.' },
    { q: 'What is standard error?', a: 'The standard error of the mean is the standard deviation divided by the square root of the sample size. It estimates how far your sample mean is likely to be from the true population mean, and it shrinks as the sample grows.' },
    { q: 'Can standard deviation be negative?', a: 'No. It is a square root of a sum of squares, so the smallest possible value is 0, which happens only when every number in the data set is the same.' },
    { q: 'What is a good standard deviation?', a: 'There is no universal threshold. It depends on the units and the mean. To compare spread across data sets, use the coefficient of variation, which is the standard deviation divided by the mean.' },
    { q: 'Which Excel function matches this calculator?', a: 'STDEV.S (or STDEV) matches the sample setting and STDEV.P matches the population setting. VAR.S and VAR.P give the matching variances.' },
  ],
  related: ['average-calculator', 'percent-error-calculator', 'percentage-calculator', 'square-root-calculator', 'random-number-generator', 'scientific-calculator'],
  updated: '2026-12-30',
};
