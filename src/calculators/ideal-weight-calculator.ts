import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

// [name, year, men base kg, men kg per inch over 5 ft, women base kg, women kg per inch]
const FORMULAS: [string, number, number, number, number, number][] = [
  ['Devine', 1974, 50, 2.3, 45.5, 2.3],
  ['Robinson', 1983, 52, 1.9, 49, 1.7],
  ['Miller', 1983, 56.2, 1.41, 53.1, 1.36],
  ['Hamwi', 1964, 48, 2.7, 45.5, 2.2],
];

export const calc: CalcLogic = {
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
        { value: 'us', label: 'US (ft, lb)' },
        { value: 'metric', label: 'Metric (cm, kg)' },
      ],
    },
    { id: 'feet', label: 'Height', type: 'number', default: 5, min: 4, max: 8, suffix: 'ft', half: true, showIf: { units: 'us' } },
    { id: 'inches', label: 'Inches', type: 'number', default: 9, min: 0, max: 11.99, suffix: 'in', half: true, optional: true, showIf: { units: 'us' } },
    { id: 'cm', label: 'Height', type: 'number', default: 175, min: 122, max: 250, suffix: 'cm', showIf: { units: 'metric' } },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    const inches = us ? v.feet * 12 + v.inches : v.cm / 2.54;
    const over = inches - 60;
    const meters = inches * 0.0254;
    const w = (kg: number) => (us ? `${num(kg / LB, 0)} lb` : `${num(kg, 1)} kg`);
    const results = FORMULAS.map(([name, year, mb, mi, fb, fi]) => {
      const base = male ? mb : fb;
      const per = male ? mi : fi;
      return { name, year, base, per, kg: base + per * over };
    });
    if (results.some((r) => r.kg <= 0)) return { error: 'That height is too short for these formulas. They were written for adults around 5 ft and taller.' };
    const lo = Math.min(...results.map((r) => r.kg));
    const hi = Math.max(...results.map((r) => r.kg));
    const bmiLo = 18.5 * meters * meters;
    const bmiHi = 24.9 * meters * meters;
    const devine = results[0];
    const heightText = us ? `${num(v.feet)} ft ${num(v.inches, 1)} in = ${num(inches, 1)} in` : `${num(v.cm, 1)} cm = ${num(inches, 1)} in`;
    const notes = ['These formulas use height and sex only. They ignore age, frame size and muscle, so treat the result as a rough reference and not a personal target.'];
    if (over < 0) notes.push('The formulas were written for people 5 ft and taller. Below that height the calculator subtracts the per-inch amount, which is an extrapolation.');
    return {
      primary: { label: 'Ideal weight range (four formulas)', value: `${us ? num(lo / LB, 0) : num(lo, 1)} to ${w(hi)}`, sub: `Devine formula: ${w(devine.kg)}`, n: Math.round(us ? devine.kg / LB : devine.kg), fmt: 'num' },
      summary: `For a ${male ? 'man' : 'woman'} of this height the four formulas give ${w(lo)} to ${w(hi)}. The healthy BMI range for the same height is ${w(bmiLo)} to ${w(bmiHi)}.`,
      items: [
        ...results.map((r) => ({ label: `${r.name} (${r.year})`, value: w(r.kg), hint: `${num(r.base, 1)} kg + ${num(r.per, 2)} kg per inch over 5 ft` })),
        { label: 'Healthy BMI range', value: `${w(bmiLo)} to ${w(bmiHi)}`, hint: 'BMI 18.5 to 24.9' },
      ],
      chart: {
        type: 'bars',
        bars: [
          ...results.map((r) => ({ label: r.name, value: Math.round(us ? r.kg / LB : r.kg), display: w(r.kg) })),
          { label: 'BMI 18.5', value: Math.round(us ? bmiLo / LB : bmiLo), display: w(bmiLo) },
          { label: 'BMI 24.9', value: Math.round(us ? bmiHi / LB : bmiHi), display: w(bmiHi) },
        ],
      },
      chartTitle: 'Ideal weight by formula, with the healthy BMI limits',
      steps: [
        `Height = ${heightText}, which is ${num(Math.abs(over), 1)} in ${over < 0 ? 'under' : 'over'} 5 ft`,
        `Devine: ${num(devine.base, 1)} kg ${over < 0 ? '−' : '+'} ${num(devine.per, 2)} kg × ${num(Math.abs(over), 1)} = ${num(devine.kg, 1)} kg${us ? ` = ${num(devine.kg / LB, 0)} lb` : ''}`,
        ...results.slice(1).map((r) => `${r.name}: ${num(r.base, 1)} kg ${over < 0 ? '−' : '+'} ${num(r.per, 2)} kg × ${num(Math.abs(over), 1)} = ${num(r.kg, 1)} kg${us ? ` = ${num(r.kg / LB, 0)} lb` : ''}`),
        `Healthy BMI range: 18.5 × ${num(meters, 3)}² to 24.9 × ${num(meters, 3)}² = ${num(bmiLo, 1)} to ${num(bmiHi, 1)} kg`,
      ],
      notes,
    };
  },
};

export const page: CalcPage = {
  slug: 'ideal-weight-calculator',
  name: 'Ideal Weight Calculator',
  category: 'health',
  title: 'Ideal Weight Calculator: Devine, Robinson, Miller & Hamwi',
  description:
    'Free ideal weight calculator. Compare the Devine, Robinson, Miller and Hamwi formulas side by side with the healthy BMI weight range for your height.',
  intro: 'See what four published ideal body weight formulas give for your height, next to the healthy BMI weight range.',
  aliases: ['ideal body weight', 'ibw calculator', 'healthy weight for height', 'how much should i weigh', 'devine formula'],
  formula:
    'Ideal body weight in kg = base + rate × (inches of height over 5 ft)\n\n             Men              Women\nDevine       50.0 + 2.30      45.5 + 2.30\nRobinson     52.0 + 1.90      49.0 + 1.70\nMiller       56.2 + 1.41      53.1 + 1.36\nHamwi        48.0 + 2.70      45.5 + 2.20',
  sections: [
    {
      heading: 'Where the formulas come from',
      html: `<p>None of these formulas was designed to tell people what they should weigh. They were written as quick rules for clinical work, mainly for working out drug doses.</p>
<ul>
<li><strong>Hamwi (1964).</strong> A rule of thumb from a diabetes handbook: 106 lb for a 5 ft man plus 6 lb per inch, and 100 lb for a 5 ft woman plus 5 lb per inch.</li>
<li><strong>Devine (1974).</strong> Published for calculating doses of medicines such as gentamicin. It is still the most widely used ideal body weight formula in hospitals.</li>
<li><strong>Robinson (1983)</strong> and <strong>Miller (1983).</strong> Both adjusted Devine’s numbers using height and weight data from life insurance tables.</li>
</ul>
<p>Because they rise in a straight line with height, the formulas disagree most for very short and very tall people.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>For a man who is 5 ft 9 in, height over 5 ft is 9 inches.</p>
<ul>
<li>Devine: 50 + 2.3 × 9 = 70.7 kg = <strong>156 lb</strong></li>
<li>Robinson: 52 + 1.9 × 9 = 69.1 kg = <strong>152 lb</strong></li>
<li>Miller: 56.2 + 1.41 × 9 = 68.9 kg = <strong>152 lb</strong></li>
<li>Hamwi: 48 + 2.7 × 9 = 72.3 kg = <strong>159 lb</strong></li>
</ul>
<p>The healthy BMI range at that height is about 125 to 169 lb, so all four formulas land in the upper middle of it.</p>`,
    },
    {
      heading: 'Ideal weight versus healthy weight',
      html: `<p>A single “ideal” number is narrower than the evidence supports. The CDC and the World Health Organization define a healthy weight for adults as a body mass index from 18.5 to 24.9, which spans 40 lb or more at most heights. The calculator shows that range so you can see the formula results in context. You can check where your current weight falls with the <a href="/bmi-calculator/">BMI calculator</a>.</p>`,
    },
    {
      heading: 'Limits',
      html: `<p>Height and sex are the only inputs. The formulas take no account of age, bone structure, muscle mass or where fat is carried, and they were based on limited data from decades ago. A muscular person can be well above the formula weight and healthy. For a fuller picture, look at <a href="/body-fat-calculator/">body fat percentage</a> and <a href="/waist-to-hip-ratio-calculator/">waist-to-hip ratio</a>, and ask your doctor what weight range makes sense for you.</p>`,
    },
  ],
  faqs: [
    { q: 'What is my ideal weight for my height?', a: 'By the Devine formula, start with 110 lb (50 kg) for a man or 100 lb (45.5 kg) for a woman at 5 ft, then add about 5 lb (2.3 kg) for each extra inch. A 5 ft 9 in man comes out at about 156 lb.' },
    { q: 'Which ideal weight formula is the most accurate?', a: 'None is clearly best. Devine is the most used in medicine, mainly for drug dosing. The healthy BMI range of 18.5 to 24.9 is the standard public health reference.' },
    { q: 'Does ideal weight change with age?', a: 'These formulas do not include age. Body composition does change with age, so many clinicians look at BMI together with waist size for older adults.' },
    { q: 'Do the formulas work for people under 5 feet?', a: 'They were written for heights of 5 ft and above. Below that, this calculator subtracts the per-inch amount, which is a common extension but not part of the original publications.' },
    { q: 'How is ideal weight different from BMI?', a: 'Ideal weight formulas give one number from height and sex. BMI gives a range of weights for a height and is the same for men and women.' },
  ],
  related: ['bmi-calculator', 'body-fat-calculator', 'calorie-calculator', 'lean-body-mass-calculator', 'waist-to-hip-ratio-calculator', 'bmr-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Pai MP, Paloucek FP. The origin of the “ideal” body weight equations. Ann Pharmacother, 2000', url: 'https://pubmed.ncbi.nlm.nih.gov/10981254/' },
    { label: 'Robinson JD, et al. Determination of ideal body weight for drug dosage calculations. Am J Hosp Pharm, 1983', url: 'https://pubmed.ncbi.nlm.nih.gov/6869387/' },
    { label: 'CDC: Adult BMI categories', url: 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html' },
  ],
};
