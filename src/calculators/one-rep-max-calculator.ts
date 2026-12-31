import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const epley = (w: number, r: number) => (r === 1 ? w : w * (1 + r / 30));
const brzycki = (w: number, r: number) => (r === 1 ? w : (w * 36) / (37 - r));

export const calc: CalcLogic = {
  neutralWhatIf: true,
  fields: [
    { id: 'weight', label: 'Weight lifted', type: 'number', default: 185, min: 1, max: 2000, half: true },
    {
      id: 'unit',
      label: 'Unit',
      type: 'select',
      segmented: true,
      default: 'lb',
      options: [
        { value: 'lb', label: 'lb' },
        { value: 'kg', label: 'kg' },
      ],
      half: true,
    },
    { id: 'reps', label: 'Repetitions completed', type: 'number', default: 5, min: 1, max: 15, suffix: 'reps', help: 'Estimates are most reliable from sets of 10 reps or fewer.' },
    {
      id: 'formula',
      label: 'Formula',
      type: 'select',
      segmented: true,
      default: 'epley',
      options: [
        { value: 'epley', label: 'Epley' },
        { value: 'brzycki', label: 'Brzycki' },
        { value: 'average', label: 'Average' },
      ],
    },
  ],
  compute(v: Values) {
    const reps = Math.round(v.reps);
    const w = v.weight;
    const u = v.unit === 'kg' ? 'kg' : 'lb';
    const e = epley(w, reps);
    const b = brzycki(w, reps);
    const avg = (e + b) / 2;
    const max = v.formula === 'brzycki' ? b : v.formula === 'average' ? avg : e;
    const name = v.formula === 'brzycki' ? 'Brzycki formula' : v.formula === 'average' ? 'Average of Epley and Brzycki' : 'Epley formula';
    const plate = u === 'kg' ? 2.5 : 5;
    const rows: string[][] = [];
    for (let p = 95; p >= 50; p -= 5) {
      const load = (max * p) / 100;
      const r = Math.max(1, Math.round(30 * (100 / p - 1)));
      rows.push([`${p}%`, `${num(load, 0)} ${u}`, `${num(Math.round(load / plate) * plate, 1)} ${u}`, `${r}`]);
    }
    const steps =
      reps === 1
        ? [`A single rep at ${num(w, 1)} ${u} is already a one-rep max, so no formula is applied.`]
        : [
            `Epley: 1RM = weight × (1 + reps ÷ 30) = ${num(w, 1)} × (1 + ${reps} ÷ 30) = ${num(e, 1)} ${u}`,
            `Brzycki: 1RM = weight × 36 ÷ (37 − reps) = ${num(w, 1)} × 36 ÷ ${37 - reps} = ${num(b, 1)} ${u}`,
            `Average of the two = (${num(e, 1)} + ${num(b, 1)}) ÷ 2 = ${num(avg, 1)} ${u}`,
          ];
    return {
      primary: { label: 'Estimated one-rep max', value: `${num(max, 0)} ${u}`, sub: name, n: Math.round(max), fmt: 'num' },
      summary: `Lifting ${num(w, 1)} ${u} for ${reps} ${reps === 1 ? 'rep' : 'reps'} predicts a one-rep max of about ${num(max, 0)} ${u}.`,
      items: [
        { label: 'Epley', value: `${num(e, 1)} ${u}` },
        { label: 'Brzycki', value: `${num(b, 1)} ${u}` },
        { label: 'Average', value: `${num(avg, 1)} ${u}` },
        { label: '90% of 1RM', value: `${num(max * 0.9, 0)} ${u}`, hint: 'Heavy sets of about 3' },
        { label: '80% of 1RM', value: `${num(max * 0.8, 0)} ${u}`, hint: 'Sets of about 8' },
        { label: '70% of 1RM', value: `${num(max * 0.7, 0)} ${u}`, hint: 'Sets of about 12 to 13' },
      ],
      table: {
        title: 'Training loads by percentage of 1RM',
        columns: ['Percent of 1RM', 'Load', `Nearest ${plate} ${u}`, 'Estimated reps'],
        rows,
        note: 'Estimated reps come from the Epley formula run in reverse. Actual reps at a given percentage vary by lift and by person.',
      },
      steps,
      notes: [
        ...(reps > 10 ? ['Sets above 10 reps give less reliable estimates. Retest with a heavier weight for 3 to 8 reps if you can.'] : []),
        'This is an estimate. Attempt a true maximum lift only when warmed up, with good technique and a spotter or safety bars.',
      ],
    };
  },
  whatIf: [
    { label: 'One more rep', change: (v) => ({ ...v, reps: Math.min(15, v.reps + 1) }) },
    { label: '10 more on the bar', change: (v) => ({ ...v, weight: v.weight + 10 }) },
    { label: 'Brzycki formula', change: (v) => ({ ...v, formula: 'brzycki' }) },
  ],
};

export const page: CalcPage = {
  slug: 'one-rep-max-calculator',
  name: 'One Rep Max Calculator',
  category: 'health',
  title: 'One Rep Max Calculator: 1RM by Epley & Brzycki Formulas',
  description:
    'Free one rep max calculator. Estimate your 1RM for bench press, squat or deadlift from weight and reps, with a training load table from 50% to 95%.',
  intro: 'Estimate the most weight you could lift for a single rep from a set you have already done, and get training loads from 50% to 95%.',
  aliases: ['1rm calculator', 'max bench calculator', 'bench press calculator', 'squat max calculator', 'deadlift max', 'one rep max', 'rep max calculator'],
  formula: 'Epley:    1RM = weight × (1 + reps ÷ 30)\nBrzycki:  1RM = weight × 36 ÷ (37 − reps)',
  sections: [
    {
      heading: 'What a one-rep max is',
      html: `<p>Your one-rep max (1RM) is the heaviest weight you can lift once with correct form. Strength programs often set training loads as a percentage of it, such as five sets of five at 80%.</p>
<p>Testing a true maximum is tiring and carries more injury risk than normal training. The formulas here predict it from a lighter set taken to the point where you could not complete another rep. Enter the weight and the number of full reps you completed.</p>`,
    },
    {
      heading: 'The two formulas',
      html: `<ul>
<li><strong>Epley (1985).</strong> Adds one-thirtieth of the weight for each rep performed. It is the formula most strength software uses by default.</li>
<li><strong>Brzycki (1993).</strong> Published by Matt Brzycki in the Journal of Physical Education, Recreation and Dance. It gives slightly lower numbers than Epley below 10 reps.</li>
</ul>
<p>The two formulas agree exactly at 10 reps and differ by 1% to 4% between 2 and 9 reps. Neither applies to a single rep, where the weight lifted is the max by definition. Predictions are most trustworthy from sets of 10 reps or fewer; with higher reps, muscular endurance affects the result more than maximal strength does.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You bench press 185 lb for 5 reps.</p>
<ul>
<li>Epley: 185 × (1 + 5 ÷ 30) = 185 × 1.1667 = <strong>215.8 lb</strong></li>
<li>Brzycki: 185 × 36 ÷ (37 − 5) = 185 × 1.125 = <strong>208.1 lb</strong></li>
</ul>
<p>The average is 212 lb. Using the Epley figure of 216 lb, a working set at 80% would be about 173 lb, which rounds to 175 lb on the bar.</p>`,
    },
    {
      heading: 'Using the percentage table',
      html: `<p>The table under the result lists loads from 95% down to 50% of your estimated max, each rounded to the nearest 5 lb or 2.5 kg so you can load a barbell. General guidance from strength and conditioning practice is that loads of 85% and above, for 6 reps or fewer, build maximal strength, moderate loads for 6 to 12 reps suit muscle growth, and lighter loads for higher reps build endurance.</p>
<p>Estimates vary by exercise and by lifter. People often get more reps at a given percentage on lower-body lifts than on upper-body lifts. Treat the number as a starting point and adjust to how the weight moves. Lifters new to training should learn technique with lighter loads before working near a maximum.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate my one rep max?', a: 'With the Epley formula, multiply the weight by (1 + reps ÷ 30). For 200 lb lifted 6 times: 200 × 1.2 = 240 lb.' },
    { q: 'Which 1RM formula is more accurate, Epley or Brzycki?', a: 'They give the same answer at 10 reps and stay within about 4% of each other below that. Both are most accurate for sets of 10 reps or fewer.' },
    { q: 'How many reps can I do at 80% of my 1RM?', a: 'About 7 to 8 by the Epley relationship. The real number depends on the lift and your training background.' },
    { q: 'Does the calculator work for squat and deadlift?', a: 'Yes. The formulas are not specific to one lift and are commonly used for bench press, squat, deadlift and overhead press.' },
    { q: 'What weight should I use for 5 sets of 5?', a: 'A common starting point is about 80% to 85% of your one-rep max. If your estimated max is 225 lb, that is roughly 180 to 190 lb.' },
    { q: 'Is it safe to test a true one-rep max?', a: 'It carries more risk than submaximal training. Warm up thoroughly, use a spotter or safety bars, and stop a rep if your form breaks down. An estimate from a 3 to 5 rep set avoids the need.' },
  ],
  related: ['calories-burned-calculator', 'protein-calculator', 'lean-body-mass-calculator', 'macro-calculator', 'body-fat-calculator', 'weight-converter'],
  updated: '2026-12-30',
  sources: [
    { label: 'Brzycki M. Strength testing: predicting a one-rep max from reps-to-fatigue. J Phys Educ Recreat Dance, 1993', url: 'https://doi.org/10.1080/07303084.1993.10606684' },
  ],
};
