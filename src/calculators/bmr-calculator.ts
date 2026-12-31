import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

function mifflin(kg: number, cm: number, age: number, male: boolean): number {
  return 10 * kg + 6.25 * cm - 5 * age + (male ? 5 : -161);
}
function harris(kg: number, cm: number, age: number, male: boolean): number {
  return male ? 88.362 + 13.397 * kg + 4.799 * cm - 5.677 * age : 447.593 + 9.247 * kg + 3.098 * cm - 4.33 * age;
}
function katch(kg: number, bodyFat: number): number {
  return 370 + 21.6 * kg * (1 - bodyFat / 100);
}

const ACTIVITY: [string, number][] = [
  ['Sedentary (little or no exercise)', 1.2],
  ['Light (exercise 1 to 3 days a week)', 1.375],
  ['Moderate (exercise 3 to 5 days a week)', 1.55],
  ['Very active (exercise 6 to 7 days a week)', 1.725],
  ['Extra active (hard daily exercise or physical job)', 1.9],
];

export const calc: CalcLogic = {
  neutralWhatIf: true,
  fields: [
    {
      id: 'formula',
      label: 'Formula',
      type: 'select',
      default: 'mifflin',
      options: [
        { value: 'mifflin', label: 'Mifflin-St Jeor (recommended)' },
        { value: 'harris', label: 'Harris-Benedict (revised 1984)' },
        { value: 'katch', label: 'Katch-McArdle (uses body fat %)' },
      ],
    },
    {
      id: 'sex',
      label: 'Sex',
      type: 'select',
      segmented: true,
      default: 'male',
      options: [
        { value: 'male', label: 'Male' },
        { value: 'female', label: 'Female' },
      ],
      half: true,
    },
    { id: 'age', label: 'Age', type: 'number', default: 35, min: 15, max: 100, suffix: 'years', half: true },
    {
      id: 'units',
      label: 'Units',
      type: 'select',
      segmented: true,
      default: 'us',
      options: [
        { value: 'us', label: 'US (ft, lb)' },
        { value: 'metric', label: 'Metric (cm, kg)' },
      ],
    },
    { id: 'feet', label: 'Height', type: 'number', default: 5, min: 3, max: 8, suffix: 'ft', half: true, showIf: { units: 'us' } },
    { id: 'inches', label: 'Inches', type: 'number', default: 9, min: 0, max: 11.99, suffix: 'in', half: true, optional: true, showIf: { units: 'us' } },
    { id: 'pounds', label: 'Weight', type: 'number', default: 170, min: 50, max: 1000, suffix: 'lb', showIf: { units: 'us' } },
    { id: 'cm', label: 'Height', type: 'number', default: 175, min: 100, max: 250, suffix: 'cm', showIf: { units: 'metric' } },
    { id: 'kg', label: 'Weight', type: 'number', default: 77, min: 25, max: 450, suffix: 'kg', showIf: { units: 'metric' } },
    { id: 'bodyfat', label: 'Body fat', type: 'number', default: 20, min: 3, max: 60, suffix: '%', showIf: { formula: 'katch' }, help: 'Katch-McArdle works from lean mass, so it needs a body fat estimate.' },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    const cm = us ? (v.feet * 12 + v.inches) * 2.54 : v.cm;
    const kg = us ? v.pounds * LB : v.kg;
    const age = v.age;
    const m = mifflin(kg, cm, age, male);
    const h = harris(kg, cm, age, male);
    const lean = kg * (1 - v.bodyfat / 100);
    const k = katch(kg, v.bodyfat);
    const bmr = v.formula === 'harris' ? h : v.formula === 'katch' ? k : m;
    if (bmr <= 0) return { error: 'Those numbers do not give a valid result. Check the height, weight and age.' };
    const name = v.formula === 'harris' ? 'revised Harris-Benedict' : v.formula === 'katch' ? 'Katch-McArdle' : 'Mifflin-St Jeor';
    const conv = us
      ? `Weight = ${num(v.pounds, 1)} lb × 0.4536 = ${num(kg, 1)} kg; height = ${num(v.feet * 12 + v.inches, 2)} in × 2.54 = ${num(cm, 1)} cm`
      : `Weight = ${num(kg, 1)} kg; height = ${num(cm, 1)} cm`;
    let steps: string[];
    if (v.formula === 'katch') {
      steps = [
        conv,
        `Lean body mass = ${num(kg, 1)} kg × (1 − ${num(v.bodyfat, 1)}%) = ${num(lean, 1)} kg`,
        `BMR = 370 + 21.6 × ${num(lean, 1)} = ${num(k, 0)} calories a day`,
      ];
    } else if (v.formula === 'harris') {
      steps = [
        conv,
        male ? 'BMR = 88.362 + 13.397 × kg + 4.799 × cm − 5.677 × age' : 'BMR = 447.593 + 9.247 × kg + 3.098 × cm − 4.330 × age',
        male
          ? `BMR = 88.362 + ${num(13.397 * kg, 1)} + ${num(4.799 * cm, 1)} − ${num(5.677 * age, 1)} = ${num(h, 0)} calories a day`
          : `BMR = 447.593 + ${num(9.247 * kg, 1)} + ${num(3.098 * cm, 1)} − ${num(4.33 * age, 1)} = ${num(h, 0)} calories a day`,
      ];
    } else {
      steps = [
        conv,
        `BMR = 10 × kg + 6.25 × cm − 5 × age ${male ? '+ 5' : '− 161'}`,
        `BMR = ${num(10 * kg, 1)} + ${num(6.25 * cm, 1)} − ${num(5 * age, 0)} ${male ? '+ 5' : '− 161'} = ${num(m, 0)} calories a day`,
      ];
    }
    return {
      primary: { label: 'Basal metabolic rate', value: `${num(bmr, 0)} calories/day`, sub: `${name} equation`, n: Math.round(bmr), fmt: 'num' },
      summary: `Your body uses about ${num(bmr, 0)} calories a day at complete rest, or roughly ${num(bmr / 24, 0)} calories an hour.`,
      items: [
        { label: 'Mifflin-St Jeor', value: `${num(m, 0)} cal/day` },
        { label: 'Harris-Benedict (revised)', value: `${num(h, 0)} cal/day` },
        ...(v.formula === 'katch' ? [{ label: 'Katch-McArdle', value: `${num(k, 0)} cal/day`, hint: `Lean mass ${us ? num(lean / LB, 0) + ' lb' : num(lean, 1) + ' kg'}` }] : []),
        { label: 'Per hour at rest', value: `${num(bmr / 24, 0)} cal` },
      ],
      table: {
        title: 'Daily calories by activity level',
        columns: ['Activity level', 'Multiplier', 'Calories a day'],
        rows: ACTIVITY.map(([label, f]) => [label, `× ${f}`, num(bmr * f, 0)]),
        note: 'BMR multiplied by a standard activity factor gives an estimate of total daily energy use (TDEE).',
      },
      steps,
      notes: ['Prediction equations describe the average person. A lab measurement of your own resting metabolism can differ by 10% or more.'],
    };
  },
  whatIf: [
    { label: '10 lb lighter', change: (v) => ({ ...v, pounds: v.pounds - 10, kg: v.kg - 4.5 }) },
    { label: '10 lb heavier', change: (v) => ({ ...v, pounds: v.pounds + 10, kg: v.kg + 4.5 }) },
    { label: '10 years older', change: (v) => ({ ...v, age: v.age + 10 }) },
  ],
};

export const page: CalcPage = {
  slug: 'bmr-calculator',
  name: 'BMR Calculator',
  category: 'health',
  title: 'BMR Calculator: Basal Metabolic Rate in Calories',
  description:
    'Free BMR calculator using the Mifflin-St Jeor, Harris-Benedict or Katch-McArdle equation. See the calories your body burns at rest and by activity level.',
  intro: 'Estimate your basal metabolic rate, the calories your body burns at rest, with three published equations and a table of daily needs by activity level.',
  aliases: ['basal metabolic rate', 'resting metabolic rate', 'rmr calculator', 'metabolism calculator', 'mifflin st jeor', 'harris benedict'],
  formula:
    'Mifflin-St Jeor (kg, cm, years)\n  Men:    BMR = 10 × weight + 6.25 × height − 5 × age + 5\n  Women:  BMR = 10 × weight + 6.25 × height − 5 × age − 161\n\nHarris-Benedict, revised 1984\n  Men:    BMR = 88.362 + 13.397 × weight + 4.799 × height − 5.677 × age\n  Women:  BMR = 447.593 + 9.247 × weight + 3.098 × height − 4.330 × age\n\nKatch-McArdle\n  BMR = 370 + 21.6 × lean body mass (kg)',
  sections: [
    {
      heading: 'What BMR means',
      html: `<p>Basal metabolic rate is the energy your body needs to stay alive while doing nothing: breathing, circulating blood, keeping warm and repairing cells. For most adults it makes up 60% to 70% of the calories burned in a day. The rest comes from movement and from digesting food.</p>
<p>BMR is measured in a lab after a night of sleep and a fast. The equations here predict that measurement from your size, age and sex. In everyday use the terms BMR and resting metabolic rate (RMR) are treated as the same number, although RMR is measured under looser conditions and runs slightly higher.</p>`,
    },
    {
      heading: 'Which equation to use',
      html: `<ul>
<li><strong>Mifflin-St Jeor (1990).</strong> The default. A 2005 review for the American Dietetic Association found it predicted resting metabolism within 10% of the measured value for more people than the other common equations, in both healthy-weight and obese adults.</li>
<li><strong>Harris-Benedict, revised (1984).</strong> Roza and Shizgal's update of the original 1918 equation. It tends to give a slightly higher number than Mifflin-St Jeor.</li>
<li><strong>Katch-McArdle.</strong> Uses lean body mass in place of sex, age and height. It is useful if you have a reliable body fat reading, for example from a DEXA scan, and are noticeably leaner or more muscular than average. You can estimate body fat with the <a href="/body-fat-calculator/">body fat calculator</a>.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 35-year-old man who is 5 ft 9 in and weighs 170 lb is 175.3 cm and 77.1 kg. With Mifflin-St Jeor:</p>
<p>BMR = 10 × 77.1 + 6.25 × 175.3 − 5 × 35 + 5 = 771.1 + 1,095.4 − 175 + 5 = <strong>1,696 calories a day</strong>.</p>
<p>The revised Harris-Benedict equation gives 1,764 calories for the same person. If he exercises three to five days a week, multiplying 1,696 by 1.55 puts his total daily energy use near 2,630 calories.</p>`,
    },
    {
      heading: 'From BMR to daily calories',
      html: `<p>BMR is not the number of calories to eat. To estimate what you burn in a full day, multiply BMR by an activity factor: 1.2 for a desk job with no exercise, up to 1.9 for hard daily training or heavy physical work. The table under the result does this for every level. The <a href="/calorie-calculator/">calorie calculator</a> goes one step further and shows targets for losing or gaining weight.</p>
<p>These are population estimates. Thyroid conditions, some medicines, pregnancy and large amounts of muscle all shift real metabolism away from the prediction. Ask a doctor or registered dietitian before making large changes to how much you eat.</p>`,
    },
  ],
  faqs: [
    { q: 'What is a normal BMR?', a: 'It depends on size, age and sex. Most adult women fall between about 1,200 and 1,600 calories a day and most adult men between about 1,500 and 2,000. Larger and younger people have higher values.' },
    { q: 'Is BMR the same as the calories I should eat?', a: 'No. BMR covers rest only. Your total daily need is BMR multiplied by an activity factor of 1.2 to 1.9, which the table under the result shows. Use the <a href="/calorie-calculator/">calorie calculator</a> for a daily target.' },
    { q: 'Which BMR formula is most accurate?', a: 'For most adults, Mifflin-St Jeor. A 2005 evidence review found it was the most likely to land within 10% of measured resting metabolism. Katch-McArdle can be better for lean, muscular people who know their body fat percentage.' },
    { q: 'Does BMR go down with age?', a: 'Yes. In the Mifflin-St Jeor equation, BMR falls by 5 calories a day for each year of age, or 50 calories per decade, mostly because people lose muscle as they get older.' },
    { q: 'What is the difference between BMR and TDEE?', a: 'BMR is the energy used at complete rest. TDEE, total daily energy expenditure, adds the calories burned through activity and digestion, and is usually 20% to 90% higher than BMR.' },
  ],
  related: ['calorie-calculator', 'macro-calculator', 'body-fat-calculator', 'lean-body-mass-calculator', 'bmi-calculator', 'calories-burned-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Mifflin MD, St Jeor ST, et al. A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr, 1990', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
    { label: 'Roza AM, Shizgal HM. The Harris Benedict equation reevaluated. Am J Clin Nutr, 1984', url: 'https://pubmed.ncbi.nlm.nih.gov/6741850/' },
    { label: 'Frankenfield D, et al. Comparison of predictive equations for resting metabolic rate. J Am Diet Assoc, 2005', url: 'https://pubmed.ncbi.nlm.nih.gov/15883556/' },
  ],
};
