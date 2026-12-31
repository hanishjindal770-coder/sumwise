import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { fixed, num, pct } from '../lib/format';

const SCALE: [number, string][] = [
  [93, 'A'],
  [90, 'A−'],
  [87, 'B+'],
  [83, 'B'],
  [80, 'B−'],
  [77, 'C+'],
  [73, 'C'],
  [70, 'C−'],
  [67, 'D+'],
  [63, 'D'],
  [60, 'D−'],
];
const letter = (g: number) => SCALE.find(([min]) => g >= min)?.[1] ?? 'F';
const TARGETS: [string, number][] = [
  ['A (90%)', 90],
  ['B (80%)', 80],
  ['C (70%)', 70],
  ['D (60%)', 60],
];

export const calc: CalcLogic = {
  fields: [
    {
      id: 'items',
      label: 'Graded work so far',
      type: 'rows',
      addLabel: 'Add row',
      maxRows: 30,
      help: 'Leave out anything that has not been graded yet.',
      columns: [
        { id: 'name', label: 'Category or assignment', type: 'text', default: '', placeholder: 'Homework' },
        { id: 'score', label: 'Score', type: 'number', default: 90, min: 0, max: 1000, suffix: '%' },
        { id: 'weight', label: 'Weight', type: 'number', default: 10, min: 0, max: 1000, suffix: '%' },
      ],
      default: [
        { name: 'Homework', score: 92, weight: 20 },
        { name: 'Quizzes', score: 85, weight: 15 },
        { name: 'Midterm exam', score: 78, weight: 25 },
        { name: 'Project', score: 88, weight: 10 },
      ],
    },
  ],
  compute(v) {
    const rows = (v.items as Values[]).filter((r) => r.weight > 0);
    const totalW = rows.reduce((a, r) => a + r.weight, 0);
    if (!totalW) return { error: 'Add at least one row with a weight greater than zero.' };
    const points = rows.reduce((a, r) => a + (r.score * r.weight) / 100, 0);
    const grade = (points / totalW) * 100;
    const name = (r: Values, i: number) => r.name || `Row ${i + 1}`;
    const off = Math.abs(totalW - 100) > 1e-9;
    const remaining = 100 - totalW;
    const need = (target: number) => ((target - points) / remaining) * 100;
    const needText = (target: number) => {
      const n = need(target);
      if (n <= 0) return 'Already secured';
      if (n > 100) return `${pct(n, 1)} (needs extra credit)`;
      return pct(n, 1);
    };
    const notes: string[] = [];
    if (totalW < 100 - 1e-9)
      notes.push(`Your weights add up to ${pct(totalW)}, not 100%. The grade is normalized: it is divided by ${num(totalW)} so it reflects only the work graded so far. The other ${pct(remaining)} of the course is still open.`);
    if (totalW > 100 + 1e-9)
      notes.push(`Your weights add up to ${pct(totalW)}, which is more than 100%. The grade is normalized by dividing by ${num(totalW)}, so each row counts in proportion to its weight. Check the weights against your syllabus.`);
    return {
      primary: {
        label: totalW < 100 - 1e-9 ? 'Current grade' : 'Course grade',
        value: pct(grade, 2),
        n: grade,
        fmt: 'pct',
        sub: `Letter grade: ${letter(grade)}`,
        tone: grade >= 80 ? 'good' : grade >= 70 ? 'neutral' : grade >= 60 ? 'warn' : 'bad',
      },
      summary: `Your weighted average is ${pct(grade, 2)}, a ${letter(grade)}, based on ${pct(totalW)} of the course weight.`,
      items: [
        { label: 'Letter grade', value: letter(grade) },
        { label: 'Weight graded so far', value: pct(totalW), hint: off ? 'Normalized to 100%' : 'Adds up to 100%' },
        { label: 'Weighted points earned', value: `${fixed(points, 2)} of ${num(totalW)}` },
        ...(remaining > 1e-9
          ? [
              { label: 'If you score 100% on the rest', value: pct(points + remaining, 2), hint: `Best possible: ${letter(points + remaining)}` },
              { label: 'If you score 0% on the rest', value: pct(points, 2), hint: `Lowest possible: ${letter(points)}` },
            ]
          : []),
      ],
      chart: {
        type: 'bars',
        format: 'pct',
        bars: rows.map((r, i) => ({ label: name(r, i), value: r.score, display: `${pct(r.score, 1)} · weight ${pct(r.weight)}` })),
      },
      chartTitle: 'Score by category',
      table:
        remaining > 1e-9
          ? {
              title: `Average needed on the remaining ${pct(remaining)}`,
              columns: ['Course grade you want', 'Average needed on remaining work'],
              rows: TARGETS.map(([label, t]) => [label, needText(t)]),
              note: 'Assumes the remaining work makes up the rest of the 100%.',
            }
          : undefined,
      steps: [
        ...rows.slice(0, 8).map((r, i) => `${name(r, i)}: ${num(r.score, 2)} × ${num(r.weight, 2)} ÷ 100 = ${fixed((r.score * r.weight) / 100, 2)} points`),
        ...(rows.length > 8 ? [`(${rows.length - 8} more rows calculated the same way)`] : []),
        `Weighted points = ${fixed(points, 2)}   |   Total weight = ${num(totalW, 2)}`,
        `Grade = ${fixed(points, 2)} ÷ ${num(totalW, 2)} × 100 = ${pct(grade, 2)}`,
      ],
      notes,
    };
  },
};

export const page: CalcPage = {
  slug: 'grade-calculator',
  name: 'Grade Calculator',
  category: 'everyday',
  title: 'Grade Calculator: Weighted Course Grade & Letter',
  description:
    'Free weighted grade calculator. Enter each category’s score and weight to get your current course grade, letter grade and the average you need on what is left.',
  intro: 'Enter the score and weight of each graded category to see your current course grade and what you need on the remaining work.',
  aliases: ['weighted grade calculator', 'class grade calculator', 'course grade', 'weighted average grade', 'what is my grade'],
  formula: 'Grade = Σ (score × weight) ÷ Σ weights',
  sections: [
    {
      heading: 'How to use the grade calculator',
      html: `<ol>
<li>Find the grading breakdown in your syllabus, for example homework 20%, quizzes 15%, midterm 25%, project 10%, final exam 30%.</li>
<li>Add one row for each category that has been graded. Enter your average score in that category as a percentage and the category’s weight.</li>
<li>Leave out anything that has no grade yet. The calculator divides by the weight you entered, so the result is your grade on the work completed so far.</li>
</ol>
<p>If your scores are in points, convert them first: 46 out of 50 is 46 ÷ 50 × 100 = 92%. You can also type <em>46/50*100</em> straight into the score box.</p>`,
    },
    {
      heading: 'How a weighted grade is calculated',
      html: `<p>Multiply each score by its weight, add the results, and divide by the total of the weights. A category worth 25% of the course moves your grade two and a half times as much as one worth 10%.</p>
<p><strong>Worked example:</strong> homework 92% (weight 20), quizzes 85% (15), midterm 78% (25) and project 88% (10).</p>
<p>92 × 20 + 85 × 15 + 78 × 25 + 88 × 10 = 1,840 + 1,275 + 1,950 + 880 = 5,945. The weights add up to 70, so the grade is 5,945 ÷ 70 = <strong>84.93%</strong>, a B.</p>`,
    },
    {
      heading: 'When the weights do not add up to 100',
      html: `<p>Partway through a term the weights of graded work add up to less than 100. The calculator normalizes them, which means it divides by the weight entered instead of by 100, and it tells you when it has done so. In the example, 70% of the course is graded and 30% is still open.</p>
<p>The table under the result shows the average you need on the remaining work to finish with an A, B, C or D. With 59.45 weighted points banked out of 70, reaching 80% overall takes (80 − 59.45) ÷ 30 = 68.5% on the final 30%. If only one exam is left, the <a href="/final-grade-calculator/">final grade calculator</a> answers the same question directly.</p>`,
    },
    {
      heading: 'Letter grade scale',
      html: `<p>The letter shown uses the most common US percentage scale. Schools and instructors set their own cutoffs, and some round up, so your syllabus has the final word.</p>
<table><thead><tr><th>Letter</th><th>Percent</th><th>Letter</th><th>Percent</th></tr></thead><tbody>
<tr><td>A</td><td>93 to 100</td><td>C</td><td>73 to 76</td></tr>
<tr><td>A−</td><td>90 to 92</td><td>C−</td><td>70 to 72</td></tr>
<tr><td>B+</td><td>87 to 89</td><td>D+</td><td>67 to 69</td></tr>
<tr><td>B</td><td>83 to 86</td><td>D</td><td>63 to 66</td></tr>
<tr><td>B−</td><td>80 to 82</td><td>D−</td><td>60 to 62</td></tr>
<tr><td>C+</td><td>77 to 79</td><td>F</td><td>Below 60</td></tr>
</tbody></table>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate my grade with weighted categories?', a: 'Multiply each category score by its weight, add the products, and divide by the sum of the weights. Scores of 90 and 80 with weights of 60 and 40 give (90 × 60 + 80 × 40) ÷ 100 = 86%.' },
    { q: 'What if my weights do not add up to 100%?', a: 'The calculator divides by the total weight you entered, so you get your grade on the work graded so far. It shows a note with the total and how much of the course is still ungraded.' },
    { q: 'How do I calculate a grade from points instead of percentages?', a: 'If the class uses total points with no weights, divide points earned by points possible. For weighted classes, convert each category to a percentage first, then enter it here.' },
    { q: 'What percentage is a B?', a: 'On the common US scale a B is 83% to 86%, a B− is 80% to 82% and a B+ is 87% to 89%. Your school may use different cutoffs.' },
    { q: 'How do I turn my course grades into a GPA?', a: 'Each letter grade maps to grade points, such as 4.0 for an A and 3.0 for a B, weighted by credit hours. Use the <a href="/gpa-calculator/">GPA calculator</a> for that step.' },
  ],
  related: ['final-grade-calculator', 'gpa-calculator', 'percentage-calculator', 'average-calculator'],
  updated: '2026-12-30',
};
