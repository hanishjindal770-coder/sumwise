import type { CalcLogic, CalcPage, Tone, Values } from '../lib/types';
import { num } from '../lib/format';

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
        { value: 'us', label: 'Inches' },
        { value: 'metric', label: 'Centimeters' },
      ],
    },
    { id: 'waist', label: 'Waist', type: 'number', default: 34, min: 15, max: 90, suffix: 'in', half: true, showIf: { units: 'us' }, help: 'Midway between the lowest rib and the top of the hip bone.' },
    { id: 'hip', label: 'Hips', type: 'number', default: 40, min: 20, max: 100, suffix: 'in', half: true, showIf: { units: 'us' }, help: 'Around the widest part of the buttocks.' },
    { id: 'waistcm', label: 'Waist', type: 'number', default: 86, min: 40, max: 230, suffix: 'cm', half: true, showIf: { units: 'metric' }, help: 'Midway between the lowest rib and the top of the hip bone.' },
    { id: 'hipcm', label: 'Hips', type: 'number', default: 102, min: 50, max: 250, suffix: 'cm', half: true, showIf: { units: 'metric' }, help: 'Around the widest part of the buttocks.' },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    const waist = us ? v.waist : v.waistcm;
    const hip = us ? v.hip : v.hipcm;
    const ratio = waist / hip;
    if (ratio < 0.4 || ratio > 2) return { error: 'That waist and hip combination is not realistic. Check both measurements and that they use the same unit.' };
    const limit = male ? 0.9 : 0.85;
    // Compare at two decimals, the precision the result is shown at.
    const shown = Math.round(ratio * 100) / 100;
    const high = shown >= limit;
    const tone: Tone = high ? 'bad' : 'good';
    const waistCm = us ? waist * 2.54 : waist;
    const [wc1, wc2] = male ? [94, 102] : [80, 88];
    const wcText = waistCm > wc2 ? 'Substantially increased risk' : waistCm > wc1 ? 'Increased risk' : 'Below the increased-risk threshold';
    const wcTone: Tone = waistCm > wc2 ? 'bad' : waistCm > wc1 ? 'warn' : 'good';
    const u = us ? 'in' : 'cm';
    const target = limit * hip;
    const len = (cm: number) => (us ? `${num(cm / 2.54, 1)} in` : `${num(cm, 0)} cm`);
    return {
      primary: {
        label: 'Waist-to-hip ratio',
        value: shown.toFixed(2),
        sub: high ? `At or above the WHO threshold of ${limit.toFixed(2)} for ${male ? 'men' : 'women'}` : `Below the WHO threshold of ${limit.toFixed(2)} for ${male ? 'men' : 'women'}`,
        n: shown,
        fmt: 'num',
        tone,
      },
      summary: high
        ? `A ratio of ${num(shown, 2)} meets the World Health Organization definition of abdominal obesity for ${male ? 'men' : 'women'}, which is linked with a substantially increased risk of metabolic complications.`
        : `A ratio of ${num(shown, 2)} is below the World Health Organization cut-off of ${limit.toFixed(2)} for ${male ? 'men' : 'women'}.`,
      chart: {
        type: 'gauge',
        min: 0.6,
        max: 1.2,
        value: ratio,
        bands: [
          { to: limit, label: `Below ${limit.toFixed(2)}`, tone: 'good' },
          { to: 1.2, label: `${limit.toFixed(2)} and above: substantially increased risk`, tone: 'bad' },
        ],
      },
      items: [
        { label: 'WHO threshold', value: `${limit.toFixed(2)} for ${male ? 'men' : 'women'}`, hint: 'At or above this, risk of metabolic complications is substantially increased' },
        {
          label: 'Waist circumference',
          value: `${num(waist, 1)} ${u}: ${wcText.toLowerCase()}`,
          hint: `WHO: increased above ${len(wc1)}, substantially increased above ${len(wc2)} for ${male ? 'men' : 'women'}`,
          tone: wcTone,
        },
        high
          ? { label: `Waist for a ratio under ${limit.toFixed(2)}`, value: `Under ${num(target, 1)} ${u}`, hint: `With hips at ${num(hip, 1)} ${u}` }
          : { label: 'Room below the threshold', value: `${num(target - waist, 1)} ${u}`, hint: `Waist of ${num(target, 1)} ${u} would reach ${limit.toFixed(2)}` },
      ],
      steps: [`Waist-to-hip ratio = waist ÷ hips`, `= ${num(waist, 1)} ${u} ÷ ${num(hip, 1)} ${u} = ${num(ratio, 3)}`, `Rounded to two decimals: ${num(shown, 2)}; WHO threshold for ${male ? 'men' : 'women'}: ${limit.toFixed(2)}`],
      notes: ['Waist-to-hip ratio is a screening measure for adults. It is not a diagnosis and does not apply during pregnancy. Discuss your result with a doctor if it concerns you.'],
    };
  },
  whatIf: [
    { label: 'Waist 1 inch smaller', change: (v) => ({ ...v, waist: v.waist - 1, waistcm: v.waistcm - 2.5 }) },
    { label: 'Waist 2 inches smaller', change: (v) => ({ ...v, waist: v.waist - 2, waistcm: v.waistcm - 5 }) },
    { label: 'Waist 2 inches larger', change: (v) => ({ ...v, waist: v.waist + 2, waistcm: v.waistcm + 5 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'waist-to-hip-ratio-calculator',
  name: 'Waist-to-Hip Ratio Calculator',
  category: 'health',
  title: 'Waist-to-Hip Ratio Calculator: WHR & WHO Risk Thresholds',
  description:
    'Free waist-to-hip ratio calculator. Enter waist and hip measurements to get your WHR and see how it compares with World Health Organization risk thresholds.',
  intro: 'Divide your waist by your hip measurement and compare the result with the World Health Organization thresholds for men and women.',
  aliases: ['whr calculator', 'waist hip ratio', 'waist to hip', 'apple or pear shape', 'abdominal obesity', 'waist circumference'],
  formula: 'Waist-to-hip ratio = waist circumference ÷ hip circumference\n\nWHO threshold for substantially increased risk:\n  Men:    0.90 or higher\n  Women:  0.85 or higher',
  sections: [
    {
      heading: 'How to measure',
      html: `<p>Use a tape that does not stretch. Stand with feet together, arms at your sides, and breathe normally. Keep the tape level and snug without compressing the skin, and measure over bare skin or light clothing.</p>
<ul>
<li><strong>Waist.</strong> The WHO protocol measures at the midpoint between the bottom of the lowest rib you can feel and the top of the hip bone (iliac crest), at the end of a normal breath out. This is usually just above the navel.</li>
<li><strong>Hips.</strong> Around the widest part of the buttocks.</li>
</ul>
<p>Take each measurement twice. If the two differ by more than about half an inch (1 cm), measure again and average. Both numbers must be in the same unit; the ratio itself has no unit.</p>`,
    },
    {
      heading: 'What the result means',
      html: `<p>Waist-to-hip ratio (WHR) describes where body fat is carried. Fat stored around the abdomen, an “apple” shape, is more strongly linked with heart disease, type 2 diabetes and stroke than fat stored on the hips and thighs, a “pear” shape.</p>
<table><thead><tr><th>Measure</th><th>Men</th><th>Women</th><th>Risk of metabolic complications</th></tr></thead><tbody>
<tr><td>Waist-to-hip ratio</td><td>0.90 or more</td><td>0.85 or more</td><td>Substantially increased</td></tr>
<tr><td>Waist circumference</td><td>Over 94 cm (37 in)</td><td>Over 80 cm (31.5 in)</td><td>Increased</td></tr>
<tr><td>Waist circumference</td><td>Over 102 cm (40 in)</td><td>Over 88 cm (34.6 in)</td><td>Substantially increased</td></tr>
</tbody></table>
<p>These cut-off points are from the World Health Organization’s 2008 expert consultation on waist circumference and waist-hip ratio. The calculator reports both your ratio and how your waist measurement alone compares.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A man with a 34 in waist and 40 in hips has a ratio of 34 ÷ 40 = <strong>0.85</strong>. That is below the 0.90 threshold for men. His waist would need to reach 36 in, with the same hips, to hit 0.90.</p>
<p>A woman with the same measurements also has a ratio of 0.85, which is at the threshold for women.</p>`,
    },
    {
      heading: 'Limits',
      html: `<p>The WHO report notes that the best cut-off points may differ between ethnic groups, and that the listed thresholds came mostly from studies of European populations. Some health bodies use lower waist thresholds for people of Asian descent.</p>
<p>WHR can stay the same when waist and hips shrink together, so it is not a good way to track weight loss; waist circumference alone is better for that. The ratio is not meaningful during pregnancy or for children. Use it alongside <a href="/bmi-calculator/">BMI</a> and <a href="/body-fat-calculator/">body fat percentage</a> for a fuller picture, and see a doctor for an assessment of your personal risk.</p>`,
    },
  ],
  faqs: [
    { q: 'What is a healthy waist-to-hip ratio?', a: 'The World Health Organization places the threshold for substantially increased health risk at 0.90 for men and 0.85 for women. Ratios below those values are considered lower risk.' },
    { q: 'How do I calculate waist-to-hip ratio?', a: 'Divide your waist measurement by your hip measurement, using the same unit for both. A 32 in waist and 40 in hips gives 32 ÷ 40 = 0.80.' },
    { q: 'Where exactly do I measure my waist?', a: 'Halfway between the bottom of your ribs and the top of your hip bones, at the end of a normal breath out. For most people that is slightly above the navel.' },
    { q: 'Is waist-to-hip ratio better than BMI?', a: 'They measure different things. BMI reflects overall weight for height, while WHR reflects fat around the abdomen, which carries more health risk. Using both gives more information than either alone.' },
    { q: 'What waist size is considered a health risk?', a: 'According to the WHO, risk is increased above 94 cm (37 in) for men and 80 cm (31.5 in) for women, and substantially increased above 102 cm (40 in) for men and 88 cm (34.6 in) for women.' },
  ],
  related: ['bmi-calculator', 'body-fat-calculator', 'ideal-weight-calculator', 'lean-body-mass-calculator', 'calorie-calculator', 'bmr-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'World Health Organization: Waist circumference and waist-hip ratio. Report of a WHO expert consultation, Geneva, 8 to 11 December 2008', url: 'https://www.who.int/publications/i/item/9789241501491' },
    { label: 'CDC: Healthy weight and waist circumference', url: 'https://www.cdc.gov/healthy-weight-growth/about/index.html' },
  ],
};
