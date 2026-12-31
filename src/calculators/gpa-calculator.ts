import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { fixed, num } from '../lib/format';

const POINTS: Record<string, number> = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': 0.7, F: 0 };
const BONUS: Record<string, number> = { regular: 0, honors: 0.5, ap: 1 };

export const calc: CalcLogic = {
  fields: [
    {
      id: 'courses',
      label: 'Your courses',
      type: 'rows',
      addLabel: 'Add course',
      maxRows: 20,
      columns: [
        { id: 'name', label: 'Course (optional)', type: 'text', default: '', placeholder: 'Course' },
        { id: 'grade', label: 'Grade', type: 'select', default: 'A', options: Object.keys(POINTS).map((g) => ({ value: g, label: g })) },
        { id: 'credits', label: 'Credits', type: 'number', default: 3, min: 0, max: 30 },
        {
          id: 'level',
          label: 'Level',
          type: 'select',
          default: 'regular',
          options: [
            { value: 'regular', label: 'Regular' },
            { value: 'honors', label: 'Honors' },
            { value: 'ap', label: 'AP / IB' },
          ],
        },
      ],
      default: [
        { name: 'English', grade: 'A-', credits: 3, level: 'regular' },
        { name: 'Calculus', grade: 'B+', credits: 4, level: 'regular' },
        { name: 'Chemistry', grade: 'B', credits: 4, level: 'regular' },
        { name: 'History', grade: 'A', credits: 3, level: 'regular' },
      ],
    },
    { id: 'priorgpa', label: 'Current cumulative GPA', type: 'number', default: 0, min: 0, max: 5, optional: true, half: true, help: 'Optional' },
    { id: 'priorcredits', label: 'Credits completed so far', type: 'number', default: 0, min: 0, optional: true, half: true, help: 'Optional' },
  ],
  compute(v) {
    const rows = (v.courses as Values[]).filter((r) => r.credits > 0);
    const credits = rows.reduce((a, r) => a + r.credits, 0);
    if (!credits) return { error: 'Add at least one course with credits greater than zero.' };
    const pts = (r: Values, weighted: boolean) => (POINTS[r.grade] ?? 0) + (weighted && r.grade !== 'F' ? BONUS[r.level] ?? 0 : 0);
    const quality = rows.reduce((a, r) => a + pts(r, false) * r.credits, 0);
    const qualityW = rows.reduce((a, r) => a + pts(r, true) * r.credits, 0);
    const gpa = quality / credits;
    const gpaW = qualityW / credits;
    const hasWeighted = rows.some((r) => r.level !== 'regular');
    const hasPrior = v.priorgpa > 0 && v.priorcredits > 0;
    const cumulative = hasPrior ? (v.priorgpa * v.priorcredits + quality) / (v.priorcredits + credits) : gpa;
    return {
      primary: { label: 'Semester GPA', value: fixed(gpa, 2), n: gpa, sub: `${num(credits, 1)} credits, ${fixed(quality, 1)} quality points` },
      summary: hasPrior
        ? `This semester moves your cumulative GPA from ${fixed(v.priorgpa, 2)} to ${fixed(cumulative, 2)}.`
        : `Your grades average ${fixed(gpa, 2)} on the 4.0 scale across ${num(credits, 1)} credits.`,
      items: [
        ...(hasWeighted ? [{ label: 'Weighted GPA', value: fixed(gpaW, 2), hint: 'Honors +0.5, AP/IB +1.0' }] : []),
        ...(hasPrior ? [{ label: 'New cumulative GPA', value: fixed(cumulative, 2), hint: `${num(v.priorcredits + credits, 1)} total credits` }] : []),
        { label: 'Total credits', value: num(credits, 1) },
        { label: 'Quality points', value: fixed(quality, 1) },
      ],
      chart: {
        type: 'bars',
        bars: rows.map((r, i) => ({ label: r.name || `Course ${i + 1}`, value: pts(r, false), display: `${r.grade} · ${fixed(pts(r, false), 1)}` })),
      },
      chartTitle: 'Grade points by course',
      steps: [
        ...rows.map((r, i) => `${r.name || `Course ${i + 1}`}: ${r.grade} = ${fixed(pts(r, false), 1)} × ${num(r.credits, 1)} credits = ${fixed(pts(r, false) * r.credits, 1)} quality points`),
        `Total quality points = ${fixed(quality, 1)}   |   Total credits = ${num(credits, 1)}`,
        `GPA = ${fixed(quality, 1)} ÷ ${num(credits, 1)} = ${fixed(gpa, 2)}`,
        ...(hasPrior ? [`Cumulative = (${fixed(v.priorgpa, 2)} × ${num(v.priorcredits, 1)} + ${fixed(quality, 1)}) ÷ ${num(v.priorcredits + credits, 1)} = ${fixed(cumulative, 2)}`] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'gpa-calculator',
  name: 'GPA Calculator',
  category: 'everyday',
  title: 'GPA Calculator: College & High School, Weighted',
  description:
    'Free GPA calculator for college and high school. Enter grades and credits to get your semester, cumulative and weighted GPA on the 4.0 scale.',
  intro: 'Enter each course’s letter grade and credit hours to get your semester GPA. Add your current GPA to see the new cumulative figure.',
  popular: true,
  aliases: ['grade point average', 'college gpa', 'high school gpa', 'weighted gpa', 'cumulative gpa'],
  formula: 'GPA = Σ (grade points × credits) ÷ Σ credits',
  sections: [
    {
      heading: 'How GPA is calculated',
      html: `<p>Each letter grade is worth a number of grade points. Multiply the points by the course’s credit hours to get <strong>quality points</strong>, add them up, and divide by total credits. A four-credit course therefore counts twice as much as a two-credit course.</p>
<table><thead><tr><th>Grade</th><th>Points</th><th>Grade</th><th>Points</th></tr></thead><tbody>
<tr><td>A+ / A</td><td>4.0</td><td>C+</td><td>2.3</td></tr>
<tr><td>A−</td><td>3.7</td><td>C</td><td>2.0</td></tr>
<tr><td>B+</td><td>3.3</td><td>C−</td><td>1.7</td></tr>
<tr><td>B</td><td>3.0</td><td>D+</td><td>1.3</td></tr>
<tr><td>B−</td><td>2.7</td><td>D</td><td>1.0</td></tr>
<tr><td></td><td></td><td>F</td><td>0.0</td></tr>
</tbody></table>
<p>This is the most common US scale. Some schools award 4.3 for an A+ or do not use plus and minus grades, so check your school’s handbook.</p>`,
    },
    {
      heading: 'Weighted vs. unweighted GPA',
      html: `<p>An unweighted GPA treats every class the same and tops out at 4.0. A weighted GPA adds a bonus for harder classes: usually <strong>+0.5 for honors</strong> and <strong>+1.0 for AP or IB</strong>, so an A in an AP class is worth 5.0. Set the level on each row and the calculator reports both figures. Colleges often recalculate GPAs their own way, so report whichever number your school prints on the transcript.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>English A− (3 credits), Calculus B+ (4), Chemistry B (4) and History A (3):</p>
<p>3.7 × 3 + 3.3 × 4 + 3.0 × 4 + 4.0 × 3 = 11.1 + 13.2 + 12.0 + 12.0 = 48.3 quality points. Divide by 14 credits and the GPA is <strong>3.45</strong>.</p>`,
    },
    {
      heading: 'Raising your GPA',
      html: `<p>The more credits you have completed, the slower your GPA moves. With 30 credits at 3.0, a 15-credit semester of straight A’s lifts you to 3.33. With 90 credits at 3.0, the same semester only gets you to 3.14. Early semesters carry the most leverage, and retaking a failed course usually helps more than any single new A if your school replaces the old grade.</p>`,
    },
  ],
  faqs: [
    { q: 'What is a good GPA?', a: 'A 3.0 is a B average and is the minimum for many scholarships and graduate programs. A 3.5 or higher is generally considered strong, and 3.7 or above is competitive for selective programs. What counts as good depends on the school and the major.' },
    { q: 'How do I calculate my cumulative GPA?', a: 'Enter your current GPA and completed credits in the two optional boxes. The calculator multiplies them to recover your past quality points, adds this semester’s, and divides by your total credits.' },
    { q: 'Do pass/fail classes affect GPA?', a: 'Usually not. A pass earns credit without grade points, so leave those classes out. A fail in a pass/fail course counts as an F at some schools, so check your school’s policy.' },
    { q: 'Is an A+ worth more than an A?', a: 'At most US schools both are worth 4.0. A minority of schools award 4.3 for an A+.' },
    { q: 'What GPA do I need to keep a scholarship?', a: 'Each scholarship sets its own floor, commonly between 2.5 and 3.5. Enter your expected grades here to see where the semester would leave your cumulative GPA.' },
  ],
  related: ['grade-calculator', 'final-grade-calculator', 'percentage-calculator', 'average-calculator'],
  updated: '2026-12-30',
};
