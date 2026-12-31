import type { CalcLogic, CalcPage, Tone } from '../lib/types';
import { num, pct, plural } from '../lib/format';

const TARGETS: [string, number][] = [
  ['A (90%)', 90],
  ['B (80%)', 80],
  ['C (70%)', 70],
  ['D (60%)', 60],
];

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'current', label: 'Current grade', type: 'number', default: 86, min: 0, max: 200, suffix: '%', help: 'Your grade in the course before the final exam.' },
    { id: 'weight', label: 'Final exam weight', type: 'number', default: 20, min: 0.1, max: 100, suffix: '%', half: true },
    { id: 'target', label: 'Grade you want in the course', type: 'number', default: 85, min: 0, max: 200, suffix: '%', half: true },
  ],
  compute(v) {
    const w = v.weight / 100;
    const banked = v.current * (1 - w);
    const need = (t: number) => (t - banked) / w;
    const needed = need(v.target);
    const best = banked + 100 * w;
    const describe = (n: number) => (n <= 0 ? 'Any score (already secured)' : n > 100 ? `${pct(n, 1)} (needs extra credit)` : pct(n, 1));
    const tone: Tone = needed <= 0 ? 'good' : needed > 100 ? 'bad' : needed > 90 ? 'warn' : 'neutral';
    const shown = Math.max(needed, 0);
    return {
      primary: {
        label: 'Score needed on the final',
        value: pct(shown, 1),
        n: shown,
        fmt: 'pct',
        tone,
        sub: needed <= 0 ? 'You already have this grade locked in' : needed > 100 ? 'Not reachable without extra credit' : `To finish the course with ${pct(v.target)}`,
      },
      summary:
        needed <= 0
          ? `Even a zero on the final leaves you at ${pct(banked, 1)}, which is at or above your ${pct(v.target)} goal.`
          : needed > 100
            ? `You would need ${pct(needed, 1)} on the final. A perfect 100% gets you to ${pct(best, 1)} in the course.`
            : `You need ${pct(needed, 1)} on the final exam to finish the course with ${pct(v.target)}.`,
      items: [
        { label: 'Points already banked', value: pct(banked, 2), hint: `${pct(v.current)} × ${pct(100 - v.weight)} of the course` },
        { label: 'Course grade with 100% on the final', value: pct(best, 2) },
        { label: 'Course grade with 0% on the final', value: pct(banked, 2) },
        { label: 'Each point on the final is worth', value: plural(w, 'course point') },
      ],
      table: {
        title: 'Final exam score needed for each letter grade',
        columns: ['Course grade', 'Score needed on the final'],
        rows: TARGETS.map(([label, t]) => [label, describe(need(t))]),
        note: 'Letter cutoffs of 90, 80, 70 and 60 are the most common. Check your syllabus.',
      },
      steps: [
        `Weight of everything before the final = 100% − ${num(v.weight)}% = ${num(100 - v.weight)}%`,
        `Points banked = ${num(v.current)} × ${num(1 - w, 4)} = ${num(banked, 2)}`,
        `Points still needed = ${num(v.target)} − ${num(banked, 2)} = ${num(v.target - banked, 2)}`,
        `Score needed = ${num(v.target - banked, 2)} ÷ ${num(w, 4)} = ${pct(needed, 1)}`,
        ...(needed <= 0 ? ['A result of zero or less means you reach the target whatever you score on the final.'] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Aim 5 points higher', change: (v) => ({ ...v, target: v.target + 5 }) },
    { label: 'Aim 5 points lower', change: (v) => ({ ...v, target: Math.max(v.target - 5, 0) }) },
    { label: 'Final worth 10 points more', change: (v) => ({ ...v, weight: Math.min(v.weight + 10, 100) }) },
  ],
};

export const page: CalcPage = {
  slug: 'final-grade-calculator',
  name: 'Final Grade Calculator',
  category: 'everyday',
  title: 'Final Grade Calculator: What Do I Need on My Final?',
  description:
    'Free final grade calculator. Enter your current grade, the final exam weight and the grade you want to see the exact score you need on the final exam.',
  intro: 'Enter your current grade, how much the final exam counts and the course grade you want. The calculator shows the score you need on the final.',
  aliases: ['final exam calculator', 'what do i need on my final', 'final exam grade needed', 'finals calculator'],
  formula: 'Needed = (target − current × (1 − w)) ÷ w\n\ntarget = course grade you want\ncurrent = grade before the final\nw = final exam weight as a decimal',
  sections: [
    {
      heading: 'How to use the final grade calculator',
      html: `<ol>
<li><strong>Current grade.</strong> Enter your course percentage before the final. Your school’s gradebook usually shows it. If it does not, work it out with the <a href="/grade-calculator/">grade calculator</a>.</li>
<li><strong>Final exam weight.</strong> Enter the share of the course grade that comes from the final, as listed in the syllabus.</li>
<li><strong>Grade you want.</strong> Enter the course percentage you are aiming for, such as 90 for an A at most schools.</li>
</ol>
<p>The table under the answer shows the score needed for an A, B, C and D at the same time.</p>`,
    },
    {
      heading: 'How the math works',
      html: `<p>Your course grade is a weighted average of two parts: everything before the final, and the final itself. If the final is worth 20%, the rest of the course is worth 80%.</p>
<p><strong>Worked example:</strong> your current grade is 86%, the final is worth 20% and you want 85% in the course.</p>
<p>You have already banked 86 × 0.80 = 68.8 course points. You need 85 − 68.8 = 16.2 more. The final can supply up to 20 points, so you need 16.2 ÷ 0.20 = <strong>81%</strong> on the exam.</p>
<p>With the same numbers, an A at 90% would take 106% on the final, which is out of reach without extra credit. A B at 80% takes 56%.</p>`,
    },
    {
      heading: 'How much the final can move your grade',
      html: `<p>The weight of the exam sets the limit. Each point on the final changes your course grade by the weight as a decimal. This table shows how far a course grade can move from where it stands.</p>
<table><thead><tr><th>Final exam weight</th><th>10 points on the final moves the course grade by</th><th>Largest possible drop from an 86% current grade</th></tr></thead><tbody>
<tr><td>10%</td><td>1 point</td><td>8.6 points</td></tr>
<tr><td>20%</td><td>2 points</td><td>17.2 points</td></tr>
<tr><td>30%</td><td>3 points</td><td>25.8 points</td></tr>
<tr><td>40%</td><td>4 points</td><td>34.4 points</td></tr>
</tbody></table>
<p>A heavily weighted final gives you more room to raise a low grade and more room to lose a high one.</p>`,
    },
    {
      heading: 'Things that change the answer',
      html: `<ul>
<li><strong>Ungraded work.</strong> If assignments other than the final are still outstanding, your current grade will shift before the exam. Recalculate when they are posted.</li>
<li><strong>Dropped scores and curves.</strong> Some instructors drop the lowest quiz or curve the final. The calculator cannot know that, so treat the result as the uncurved requirement.</li>
<li><strong>Replacement policies.</strong> In some courses the final replaces a lower midterm score. That makes the final worth more than its listed weight.</li>
<li><strong>Rounding.</strong> An instructor who rounds 89.5% up to an A lowers the score you need. Ask before you count on it.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate what I need on my final?', a: 'Multiply your current grade by the weight of everything except the final, subtract that from your target, and divide by the final’s weight. With an 86% current grade, a 20% final and an 85% goal, you need (85 − 68.8) ÷ 0.20 = 81%.' },
    { q: 'What if I need more than 100% on the final?', a: 'Then the target is not reachable through the exam alone. Look at the best possible course grade shown in the results, and ask your instructor about extra credit or rounding.' },
    { q: 'How much will a final exam worth 20% affect my grade?', a: 'Every 10 points on the exam moves your course grade by 2 points. Scoring 60% instead of 90% on a 20% final lowers your course grade by 6 points.' },
    { q: 'Can I fail the final and still pass the class?', a: 'It depends on your current grade and the weight. With 86% before a 20% final, a zero on the exam still leaves you at 68.8%, a passing D+ on the common scale. Some courses also require a minimum exam score to pass.' },
    { q: 'What grade do I need to keep my GPA?', a: 'Work out the course letter grades you expect, then enter them in the <a href="/gpa-calculator/">GPA calculator</a> to see the effect on your semester and cumulative GPA.' },
  ],
  related: ['grade-calculator', 'gpa-calculator', 'percentage-calculator', 'average-calculator'],
  updated: '2026-12-30',
};
