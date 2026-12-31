import type { CalcLogic, CalcPage } from '../lib/types';

/** Up to 10 significant digits with no floating-point noise. */
function f(n: number): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(9).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/** Split on commas, spaces, semicolons or new lines. Returns the numbers and anything that could not be read. */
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

/** Join a list for display, shortening long lists in the middle. */
function show(list: number[], limit = 14): string {
  if (list.length <= limit) return list.map(f).join(', ');
  return `${list.slice(0, limit - 3).map(f).join(', ')}, … , ${list.slice(-2).map(f).join(', ')}`;
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'data',
      label: 'Numbers',
      type: 'text',
      multiline: true,
      default: '82, 91, 76, 88, 91, 69, 85',
      placeholder: 'e.g. 82, 91, 76, 88',
      help: 'Separate numbers with commas, spaces or new lines. Do not use commas inside a number.',
    },
  ],
  compute(v) {
    const { nums, bad } = parseList(v.data);
    if (!nums.length) return { error: 'Enter at least one number. Separate numbers with commas, spaces or new lines, for example 82, 91, 76.' };
    if (nums.length > 5000) return { error: 'Enter 5,000 numbers or fewer.' };
    const n = nums.length;
    const sum = nums.reduce((a, b) => a + b, 0);
    if (!Number.isFinite(sum)) return { error: 'Those numbers are too large to add. Use smaller values.' };
    const mean = sum / n;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(n / 2);
    const median = n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const counts = new Map<number, number>();
    for (const x of sorted) counts.set(x, (counts.get(x) ?? 0) + 1);
    const top = Math.max(...counts.values());
    const modes = top > 1 ? [...counts].filter(([, c]) => c === top).map(([x]) => x) : [];
    const allTied = modes.length === counts.size;
    const modeText = !modes.length || allTied ? 'No mode' : show(modes, 8);
    const min = sorted[0];
    const max = sorted[n - 1];
    const range = max - min;

    const steps = [
      `Add the numbers: ${nums.length <= 14 ? nums.map((x) => (x < 0 ? `(${f(x)})` : f(x))).join(' + ') : `the ${f(n)} values`} = ${f(sum)}`,
      `Count the numbers: ${f(n)}`,
      `Mean = sum ÷ count = ${f(sum)} ÷ ${f(n)} = ${f(mean)}`,
      `Sort from smallest to largest: ${show(sorted)}`,
      n % 2
        ? `Median: with ${f(n)} values the middle one is position ${f(mid + 1)}, which is ${f(median)}`
        : `Median: with ${f(n)} values there are two middle numbers, ${f(sorted[mid - 1])} and ${f(sorted[mid])}. Their average is (${f(sorted[mid - 1])} + ${f(sorted[mid])}) ÷ 2 = ${f(median)}`,
      !modes.length
        ? 'Mode: every value appears once, so there is no mode'
        : allTied
          ? `Mode: every value appears ${f(top)} times, so there is no mode`
          : `Mode: ${show(modes, 8)} ${modes.length > 1 ? 'each appear' : 'appears'} ${f(top)} times, more than any other value`,
      `Range = largest - smallest = ${f(max)} - ${f(min)} = ${f(range)}`,
    ];

    const freq = [...counts].sort((a, b) => a[0] - b[0]);
    return {
      primary: { label: 'Mean (average)', value: f(mean), n: mean, sub: `${f(n)} ${n === 1 ? 'number' : 'numbers'}, sum ${f(sum)}` },
      summary: `The mean of your ${f(n)} ${n === 1 ? 'number' : 'numbers'} is ${f(mean)}, the median is ${f(median)} and the range is ${f(range)}.`,
      items: [
        { label: 'Median', value: f(median), hint: 'Middle value when sorted' },
        { label: 'Mode', value: modeText, hint: modes.length && !allTied ? `Appears ${f(top)} times` : 'No value repeats more than the others' },
        { label: 'Range', value: f(range), hint: `${f(min)} to ${f(max)}` },
        { label: 'Sum', value: f(sum) },
        { label: 'Count', value: f(n) },
        { label: 'Smallest', value: f(min) },
        { label: 'Largest', value: f(max) },
      ],
      table:
        counts.size <= 60 && counts.size < n
          ? { title: 'Frequency table', columns: ['Value', 'Times it appears', 'Share of the list'], rows: freq.map(([x, c]) => [f(x), f(c), `${f(parseFloat(((c / n) * 100).toFixed(2)))}%`]) }
          : undefined,
      steps,
      notes: bad.length ? [`Skipped ${bad.length === 1 ? 'one entry' : `${bad.length} entries`} that could not be read as numbers: ${bad.slice(0, 5).join(', ')}${bad.length > 5 ? ', …' : ''}`] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'average-calculator',
  name: 'Average Calculator',
  category: 'math',
  title: 'Average Calculator: Mean, Median, Mode & Range',
  description:
    'Paste a list of numbers to get the mean, median, mode, range, sum and count. Each result comes with step-by-step working and a frequency table.',
  intro: 'Type or paste a list of numbers to get the mean, median, mode and range at once, with the working shown for each.',
  aliases: ['mean', 'median', 'mode', 'mean median mode', 'range', 'mean calculator', 'median calculator', 'mode calculator', 'arithmetic mean'],
  formula: 'Mean   = sum of the values ÷ number of values\nMedian = middle value of the sorted list\nMode   = value that appears most often\nRange  = largest value − smallest value',
  sections: [
    {
      heading: 'How to find the mean, median, mode and range',
      html: `<ul>
<li><strong>Mean:</strong> add every number and divide by how many there are. This is what most people mean by “average”.</li>
<li><strong>Median:</strong> sort the numbers and take the middle one. With an even count, average the two middle numbers.</li>
<li><strong>Mode:</strong> the number that appears most often. A list can have one mode, several modes or none.</li>
<li><strong>Range:</strong> subtract the smallest number from the largest.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Seven test scores: 82, 91, 76, 88, 91, 69, 85.</p>
<ul>
<li><strong>Mean:</strong> the sum is 582, and 582 ÷ 7 = <strong>83.14</strong> (rounded).</li>
<li><strong>Median:</strong> sorted, the list is 69, 76, 82, 85, 88, 91, 91. The fourth of seven values is <strong>85</strong>.</li>
<li><strong>Mode:</strong> 91 appears twice and everything else once, so the mode is <strong>91</strong>.</li>
<li><strong>Range:</strong> 91 − 69 = <strong>22</strong>.</li>
</ul>`,
    },
    {
      heading: 'Mean or median: which one to use',
      html: `<p>The mean uses every value, so one extreme number can pull it a long way. The median only looks at the middle, so it barely moves.</p>
<p>Take five salaries: $42,000, $45,000, $48,000, $51,000 and $250,000. The mean is $87,200, which is higher than four of the five. The median is $48,000, which describes the typical person far better. This is why home prices and household incomes are usually reported as medians.</p>
<p>When the data is roughly symmetric, such as test scores or heights, the mean and median land close together and the mean is the usual choice. A large gap between the two is a sign that the data is skewed or contains outliers.</p>`,
    },
    {
      heading: 'When the mode is useful',
      html: `<p>The mode is the only one of the three that works for categories as well as numbers: the most common shoe size sold, the most frequent answer on a survey, the busiest hour of the day. For measurements with many decimal places it is rarely helpful, because values seldom repeat exactly.</p>
<p>If your values carry different weights, such as courses with different credit hours, a plain mean is the wrong tool. Use the <a href="/gpa-calculator/">GPA calculator</a> or the <a href="/grade-calculator/">grade calculator</a> for a weighted average.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you calculate an average?', a: 'Add the numbers together and divide by how many numbers there are. For 4, 8 and 9 the sum is 21, and 21 ÷ 3 = 7.' },
    { q: 'How do you find the median of an even number of values?', a: 'Sort the list and average the two middle numbers. For 3, 5, 8 and 10 the middle pair is 5 and 8, so the median is 6.5.' },
    { q: 'What if there is no mode?', a: 'If every value appears the same number of times, the list has no mode. If two or more values tie for most frequent, all of them are modes and the list is called bimodal or multimodal.' },
    { q: 'What is the difference between mean and average?', a: 'In everyday use they are the same thing. Strictly, “average” can refer to the mean, median or mode, while “mean” is the sum divided by the count.' },
    { q: 'Does a zero count when averaging?', a: 'Yes. A zero is a real value, so it adds nothing to the sum but still counts in the divisor. The mean of 10, 20 and 0 is 30 ÷ 3 = 10. Leave a number out only if it is missing data.' },
    { q: 'How do I measure how spread out my numbers are?', a: 'The range gives a quick answer. For a measure that uses every value, use the <a href="/standard-deviation-calculator/">standard deviation calculator</a>.' },
  ],
  related: ['standard-deviation-calculator', 'percentage-calculator', 'gpa-calculator', 'grade-calculator', 'percentage-change-calculator', 'ratio-calculator'],
  updated: '2026-12-30',
};
