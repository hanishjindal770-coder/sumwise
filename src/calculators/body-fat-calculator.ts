import type { CalcLogic, CalcPage, Tone, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

type Band = { to: number; label: string; tone: Tone };

// American Council on Exercise body fat categories.
const BANDS_M: Band[] = [
  { to: 6, label: 'Essential', tone: 'neutral' },
  { to: 14, label: 'Athletes', tone: 'good' },
  { to: 18, label: 'Fitness', tone: 'good' },
  { to: 25, label: 'Average', tone: 'warn' },
  { to: 45, label: 'Obese', tone: 'bad' },
];
const BANDS_F: Band[] = [
  { to: 14, label: 'Essential', tone: 'neutral' },
  { to: 21, label: 'Athletes', tone: 'good' },
  { to: 25, label: 'Fitness', tone: 'good' },
  { to: 32, label: 'Average', tone: 'warn' },
  { to: 50, label: 'Obese', tone: 'bad' },
];

function category(bf: number, male: boolean): { name: string; tone: Tone } {
  const bands = male ? BANDS_M : BANDS_F;
  const low = male ? 2 : 10;
  if (bf < low) return { name: 'Below essential fat', tone: 'warn' };
  for (const b of bands) if (bf < b.to) return { name: b.label === 'Essential' ? 'Essential fat' : b.label, tone: b.tone };
  return { name: 'Obese', tone: 'bad' };
}

export const calc: CalcLogic = {
  neutralWhatIf: true,
  fields: [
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
    },
    {
      id: 'units',
      label: 'Units',
      type: 'select',
      segmented: true,
      default: 'us',
      options: [
        { value: 'us', label: 'US (in, lb)' },
        { value: 'metric', label: 'Metric (cm, kg)' },
      ],
    },
    { id: 'feet', label: 'Height', type: 'number', default: 5, min: 3, max: 8, suffix: 'ft', half: true, showIf: { units: 'us' } },
    { id: 'inches', label: 'Inches', type: 'number', default: 10, min: 0, max: 11.99, suffix: 'in', half: true, optional: true, showIf: { units: 'us' } },
    { id: 'pounds', label: 'Weight', type: 'number', default: 180, min: 50, max: 1000, suffix: 'lb', showIf: { units: 'us' }, help: 'Used only to split your weight into fat and lean mass.' },
    { id: 'neck', label: 'Neck', type: 'number', default: 15, min: 8, max: 30, suffix: 'in', half: true, showIf: { units: 'us' }, help: 'Just below the Adam’s apple.' },
    { id: 'waist', label: 'Waist', type: 'number', default: 34, min: 18, max: 80, suffix: 'in', half: true, showIf: { units: 'us' }, help: 'Men: at the navel. Women: at the narrowest point.' },
    { id: 'hip', label: 'Hips', type: 'number', default: 40, min: 20, max: 90, suffix: 'in', showIf: { units: 'us', sex: 'female' }, help: 'Around the widest part of the buttocks.' },
    { id: 'cm', label: 'Height', type: 'number', default: 178, min: 100, max: 250, suffix: 'cm', showIf: { units: 'metric' } },
    { id: 'kg', label: 'Weight', type: 'number', default: 82, min: 25, max: 450, suffix: 'kg', showIf: { units: 'metric' }, help: 'Used only to split your weight into fat and lean mass.' },
    { id: 'neckcm', label: 'Neck', type: 'number', default: 38, min: 20, max: 76, suffix: 'cm', half: true, showIf: { units: 'metric' }, help: 'Just below the Adam’s apple.' },
    { id: 'waistcm', label: 'Waist', type: 'number', default: 86, min: 45, max: 200, suffix: 'cm', half: true, showIf: { units: 'metric' }, help: 'Men: at the navel. Women: at the narrowest point.' },
    { id: 'hipcm', label: 'Hips', type: 'number', default: 102, min: 50, max: 230, suffix: 'cm', showIf: { units: 'metric', sex: 'female' }, help: 'Around the widest part of the buttocks.' },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    // The published equations use inches.
    const height = us ? v.feet * 12 + v.inches : v.cm / 2.54;
    const neck = us ? v.neck : v.neckcm / 2.54;
    const waist = us ? v.waist : v.waistcm / 2.54;
    const hip = us ? v.hip : v.hipcm / 2.54;
    const kg = us ? v.pounds * LB : v.kg;
    const girth = male ? waist - neck : waist + hip - neck;
    if (girth <= 0) return { error: 'The waist measurement must be larger than the neck measurement. Check both numbers.' };
    const bf = male
      ? 86.01 * Math.log10(girth) - 70.041 * Math.log10(height) + 36.76
      : 163.205 * Math.log10(girth) - 97.684 * Math.log10(height) - 78.387;
    if (!(bf > 0) || bf >= 70) return { error: 'Those measurements give a body fat figure outside the range the Navy equation can estimate. Check each measurement and the units.' };
    const cat = category(bf, male);
    const fatKg = (kg * bf) / 100;
    const leanKg = kg - fatKg;
    const w = (k: number) => (us ? `${num(k / LB, 1)} lb` : `${num(k, 1)} kg`);
    const bands = male ? BANDS_M : BANDS_F;
    const u = (inches: number) => (us ? `${num(inches, 2)} in` : `${num(inches * 2.54, 1)} cm = ${num(inches, 2)} in`);
    return {
      primary: { label: 'Body fat', value: `${num(bf, 1)}%`, sub: `${cat.name} (ACE category)`, n: Math.round(bf * 10) / 10, fmt: 'pct', tone: cat.tone },
      summary: `The US Navy method estimates your body fat at ${num(bf, 1)}%, which is in the ${cat.name.toLowerCase()} range for ${male ? 'men' : 'women'}.`,
      chart: { type: 'gauge', min: male ? 2 : 10, max: male ? 40 : 45, value: bf, bands },
      items: [
        { label: 'Fat mass', value: w(fatKg) },
        { label: 'Lean body mass', value: w(leanKg), hint: 'Everything that is not fat: muscle, bone, organs, water' },
        { label: 'Category', value: cat.name, hint: male ? 'ACE ranges for men: fitness 14% to 17%, average 18% to 24%' : 'ACE ranges for women: fitness 21% to 24%, average 25% to 31%' },
      ],
      steps: male
        ? [
            `Height = ${u(height)}; waist − neck = ${num(waist, 2)} − ${num(neck, 2)} = ${num(girth, 2)} in`,
            'Body fat % = 86.010 × log10(waist − neck) − 70.041 × log10(height) + 36.76',
            `= 86.010 × ${num(Math.log10(girth), 4)} − 70.041 × ${num(Math.log10(height), 4)} + 36.76 = ${num(bf, 1)}%`,
            `Fat mass = ${w(kg)} × ${num(bf, 1)}% = ${w(fatKg)}`,
          ]
        : [
            `Height = ${u(height)}; waist + hips − neck = ${num(waist, 2)} + ${num(hip, 2)} − ${num(neck, 2)} = ${num(girth, 2)} in`,
            'Body fat % = 163.205 × log10(waist + hips − neck) − 97.684 × log10(height) − 78.387',
            `= 163.205 × ${num(Math.log10(girth), 4)} − 97.684 × ${num(Math.log10(height), 4)} − 78.387 = ${num(bf, 1)}%`,
            `Fat mass = ${w(kg)} × ${num(bf, 1)}% = ${w(fatKg)}`,
          ],
      notes: ['A tape-measure estimate is typically within 3 to 4 percentage points of a lab method such as DEXA or underwater weighing. Use it to track change over time more than as an exact figure.'],
    };
  },
  whatIf: [
    { label: 'Waist 1 inch smaller', change: (v) => ({ ...v, waist: v.waist - 1, waistcm: v.waistcm - 2.54 }) },
    { label: 'Waist 2 inches smaller', change: (v) => ({ ...v, waist: v.waist - 2, waistcm: v.waistcm - 5.08 }) },
    { label: 'Waist 1 inch larger', change: (v) => ({ ...v, waist: v.waist + 1, waistcm: v.waistcm + 2.54 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'body-fat-calculator',
  name: 'Body Fat Calculator',
  category: 'health',
  title: 'Body Fat Calculator: US Navy Method Body Fat Percentage',
  description:
    'Free body fat calculator using the US Navy tape-measure method. Enter height, neck and waist (plus hips for women) to get body fat %, fat mass and lean mass.',
  intro: 'Estimate your body fat percentage from a few tape measurements using the US Navy circumference method.',
  aliases: ['body fat percentage', 'navy body fat calculator', 'body composition', 'army body fat', 'fat percentage calculator'],
  formula:
    'US Navy method (Hodgdon and Beckett, 1984), measurements in inches\n\nMen:    %BF = 86.010 × log10(waist − neck) − 70.041 × log10(height) + 36.76\nWomen:  %BF = 163.205 × log10(waist + hips − neck) − 97.684 × log10(height) − 78.387',
  sections: [
    {
      heading: 'How to measure',
      html: `<p>Use a flexible tape, keep it level and snug without pressing into the skin, and measure against bare skin. Take each measurement twice and use the average.</p>
<ul>
<li><strong>Height.</strong> Without shoes.</li>
<li><strong>Neck.</strong> Just below the larynx (Adam’s apple), tape sloping slightly down toward the front.</li>
<li><strong>Waist, men.</strong> Around the abdomen at the level of the navel, at the end of a normal breath out.</li>
<li><strong>Waist, women.</strong> At the narrowest point of the abdomen, usually about halfway between the navel and the bottom of the breastbone.</li>
<li><strong>Hips, women only.</strong> Around the widest part of the buttocks, seen from the side.</li>
</ul>`,
    },
    {
      heading: 'How the Navy method works',
      html: `<p>The equations were developed by James Hodgdon and Marcia Beckett at the Naval Health Research Center in 1984 by comparing tape measurements with underwater weighing in Navy personnel. A larger waist relative to the neck and height predicts more body fat. Women’s hip size is included because women carry more fat in the hips.</p>
<p>The calculator converts metric input to inches, because the published constants are for inches, then multiplies your weight by the result to split it into fat mass and lean mass.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A man who is 5 ft 10 in (70 in) with a 15 in neck and a 34 in waist:</p>
<p>%BF = 86.010 × log10(34 − 15) − 70.041 × log10(70) + 36.76 = 86.010 × 1.2788 − 70.041 × 1.8451 + 36.76 = <strong>17.5%</strong>.</p>
<p>At 180 lb, that is about 31.5 lb of fat and 148.5 lb of lean mass. The result falls in the fitness range for men.</p>`,
    },
    {
      heading: 'Body fat categories',
      html: `<table><thead><tr><th>Category</th><th>Women</th><th>Men</th></tr></thead><tbody>
<tr><td>Essential fat</td><td>10% to 13%</td><td>2% to 5%</td></tr>
<tr><td>Athletes</td><td>14% to 20%</td><td>6% to 13%</td></tr>
<tr><td>Fitness</td><td>21% to 24%</td><td>14% to 17%</td></tr>
<tr><td>Average</td><td>25% to 31%</td><td>18% to 24%</td></tr>
<tr><td>Obese</td><td>32% and above</td><td>25% and above</td></tr>
</tbody></table>
<p>These ranges are published by the American Council on Exercise. They are descriptive groupings, not a diagnosis. Essential fat is the minimum the body needs to function, and dropping below it is unsafe.</p>
<p>The tape method is less reliable for very muscular people, for people who carry fat mainly outside the waist, and during pregnancy. A DEXA scan is the usual choice when an accurate reading matters.</p>`,
    },
  ],
  faqs: [
    { q: 'What is a healthy body fat percentage?', a: 'The American Council on Exercise lists 14% to 24% for men and 21% to 31% for women as the fitness and average ranges. Men at 25% or more and women at 32% or more are classed as obese.' },
    { q: 'How accurate is the Navy body fat method?', a: 'It is usually within about 3 to 4 percentage points of a lab measurement. Accuracy depends heavily on measuring at the right spots with consistent tape tension.' },
    { q: 'Why do women need a hip measurement?', a: 'Women store a larger share of fat around the hips and thighs, so the women’s equation uses waist plus hips minus neck. The men’s equation uses waist minus neck only.' },
    { q: 'Is body fat percentage better than BMI?', a: 'They answer different questions. <a href="/bmi-calculator/">BMI</a> compares weight with height and cannot tell muscle from fat. Body fat percentage estimates how much of your weight is fat, which is more useful for muscular or older adults.' },
    { q: 'How often should I measure?', a: 'Every two to four weeks is enough. Measure at the same time of day, ideally in the morning before eating, because the waist changes through the day.' },
  ],
  related: ['bmi-calculator', 'lean-body-mass-calculator', 'waist-to-hip-ratio-calculator', 'ideal-weight-calculator', 'calorie-calculator', 'bmr-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Hodgdon JA, Beckett MB. Prediction of percent body fat for U.S. Navy men from body circumferences and height. Naval Health Research Center Report 84-11, 1984', url: 'https://apps.dtic.mil/sti/citations/ADA143890' },
    { label: 'Hodgdon JA, Beckett MB. Prediction of percent body fat for U.S. Navy women from body circumferences and height. Naval Health Research Center Report 84-29, 1984', url: 'https://apps.dtic.mil/sti/citations/ADA146456' },
    { label: 'American Council on Exercise: Percent body fat norms for men and women', url: 'https://www.acefitness.org/resources/everyone/tools-calculators/percent-body-fat-calculator/' },
  ],
};
