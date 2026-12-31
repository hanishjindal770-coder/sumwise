import type { CalcLogic, CalcPage, Tone } from '../lib/types';
import { num } from '../lib/format';

const BANDS: { to: number; label: string; tone: Tone }[] = [
  { to: 18.5, label: 'Underweight', tone: 'neutral' },
  { to: 25, label: 'Healthy', tone: 'good' },
  { to: 30, label: 'Overweight', tone: 'warn' },
  { to: 40, label: 'Obesity', tone: 'bad' },
];

function category(bmi: number): { name: string; tone: Tone } {
  if (bmi < 18.5) return { name: 'Underweight', tone: 'neutral' };
  if (bmi < 25) return { name: 'Healthy weight', tone: 'good' };
  if (bmi < 30) return { name: 'Overweight', tone: 'warn' };
  if (bmi < 35) return { name: 'Obesity (class 1)', tone: 'bad' };
  if (bmi < 40) return { name: 'Obesity (class 2)', tone: 'bad' };
  return { name: 'Obesity (class 3)', tone: 'bad' };
}

export const calc: CalcLogic = {
  fields: [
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
    { id: 'feet', label: 'Height', type: 'number', default: 5, min: 1, max: 8, suffix: 'ft', half: true, showIf: { units: 'us' } },
    { id: 'inches', label: 'Inches', type: 'number', default: 9, min: 0, max: 11.99, suffix: 'in', half: true, optional: true, showIf: { units: 'us' } },
    { id: 'pounds', label: 'Weight', type: 'number', default: 165, min: 20, max: 1000, suffix: 'lb', showIf: { units: 'us' } },
    { id: 'cm', label: 'Height', type: 'number', default: 175, min: 50, max: 260, suffix: 'cm', showIf: { units: 'metric' } },
    { id: 'kg', label: 'Weight', type: 'number', default: 75, min: 10, max: 450, suffix: 'kg', showIf: { units: 'metric' } },
  ],
  compute(v) {
    const us = v.units === 'us';
    const meters = us ? (v.feet * 12 + v.inches) * 0.0254 : v.cm / 100;
    const kg = us ? v.pounds * 0.45359237 : v.kg;
    const bmi = kg / (meters * meters);
    const cat = category(bmi);
    const lowKg = 18.5 * meters * meters;
    const highKg = 24.9 * meters * meters;
    const w = (k: number) => (us ? `${num(k / 0.45359237, 0)} lb` : `${num(k, 1)} kg`);
    let toHealthy = 'You are in the healthy range';
    if (bmi < 18.5) toHealthy = `Gain ${w(lowKg - kg)} to reach BMI 18.5`;
    else if (bmi >= 25) toHealthy = `Lose ${w(kg - highKg)} to reach BMI 24.9`;
    const totalIn = v.feet * 12 + v.inches;
    return {
      primary: { label: 'Your BMI', value: num(bmi, 1), sub: cat.name, n: bmi, fmt: 'num', tone: cat.tone },
      summary: `A BMI of ${num(bmi, 1)} falls in the ${cat.name.toLowerCase()} range for adults.`,
      chart: { type: 'gauge', min: 13, max: 40, value: bmi, bands: BANDS },
      items: [
        { label: 'Healthy weight for your height', value: `${w(lowKg)} to ${w(highKg)}`, hint: 'BMI 18.5 to 24.9' },
        { label: 'Distance from healthy range', value: toHealthy },
        { label: 'BMI Prime', value: num(bmi / 25, 2), hint: 'Your BMI ÷ 25; 1.00 is the upper healthy limit' },
      ],
      steps: us
        ? [
            `Height = ${v.feet} ft ${v.inches} in = ${num(totalIn, 2)} in`,
            `BMI = 703 × weight (lb) ÷ height (in)²`,
            `BMI = 703 × ${num(v.pounds, 1)} ÷ ${num(totalIn, 2)}² = ${num(bmi, 1)}`,
          ]
        : [`Height = ${num(v.cm, 1)} cm = ${num(meters, 3)} m`, `BMI = weight (kg) ÷ height (m)²`, `BMI = ${num(v.kg, 1)} ÷ ${num(meters, 3)}² = ${num(bmi, 1)}`],
      notes: ['BMI is a screening measure for adults 20 and older. It does not tell muscle from fat.'],
    };
  },
};

export const page: CalcPage = {
  slug: 'bmi-calculator',
  name: 'BMI Calculator',
  category: 'health',
  title: 'BMI Calculator: Body Mass Index for Adults',
  description:
    'Free BMI calculator for adults in US or metric units. See your body mass index, weight category and the healthy weight range for your height.',
  intro: 'Find your body mass index, the category it falls in, and the healthy weight range for your height.',
  popular: true,
  aliases: ['body mass index', 'healthy weight', 'bmi chart'],
  formula: 'US units:      BMI = 703 × weight (lb) ÷ height (in)²\nMetric units:  BMI = weight (kg) ÷ height (m)²',
  sections: [
    {
      heading: 'What BMI measures',
      html: `<p>Body mass index compares your weight with your height. Doctors and public health agencies use it as a quick screen for weight categories that are linked with health risks. It is easy to measure and works well across large groups of people, which is why it appears on most medical charts.</p>
<p>BMI is a starting point for a conversation with your doctor and does not diagnose anything on its own.</p>`,
    },
    {
      heading: 'Adult BMI categories',
      html: `<table><thead><tr><th>BMI</th><th>Category</th></tr></thead><tbody>
<tr><td>Below 18.5</td><td>Underweight</td></tr>
<tr><td>18.5 to 24.9</td><td>Healthy weight</td></tr>
<tr><td>25.0 to 29.9</td><td>Overweight</td></tr>
<tr><td>30.0 to 34.9</td><td>Obesity, class 1</td></tr>
<tr><td>35.0 to 39.9</td><td>Obesity, class 2</td></tr>
<tr><td>40.0 and above</td><td>Obesity, class 3</td></tr>
</tbody></table>
<p>These are the categories the CDC and the World Health Organization use for adults aged 20 and over. Children and teens are assessed with age- and sex-specific percentiles instead.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Someone who is 5 ft 9 in (69 inches) and weighs 165 lb has a BMI of 703 × 165 ÷ 69² = 703 × 165 ÷ 4,761 = <strong>24.4</strong>, which is in the healthy range. For that height, the healthy range runs from about 125 lb to 169 lb.</p>`,
    },
    {
      heading: 'Limits of BMI',
      html: `<ul>
<li><strong>Muscle.</strong> Athletes and people who lift weights can have a high BMI with low body fat.</li>
<li><strong>Age.</strong> Older adults tend to carry more fat at the same BMI than younger adults.</li>
<li><strong>Fat distribution.</strong> Fat around the waist carries more risk than fat elsewhere, and BMI cannot see where it sits. Waist size is a useful second check.</li>
<li><strong>Ethnicity.</strong> Health risks begin at lower BMI values in some groups; several Asian health bodies use 23 as the overweight threshold.</li>
<li><strong>Pregnancy.</strong> BMI is not meaningful during pregnancy.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'What is a healthy BMI?', a: 'For adults, a BMI from 18.5 to 24.9 is classed as a healthy weight. Below 18.5 is underweight, 25 to 29.9 is overweight and 30 or above is obesity.' },
    { q: 'Is BMI different for men and women?', a: 'The formula and the adult categories are the same for men and women. Women generally carry more body fat than men at the same BMI, which is one reason BMI is treated as a screen and not a diagnosis.' },
    { q: 'Is BMI accurate for muscular people?', a: 'Not very. Muscle is denser than fat, so a muscular person can land in the overweight range with a healthy body fat level. A <a href="/body-fat-calculator/">body fat estimate</a> or waist measurement gives a better picture.' },
    { q: 'Can I use this BMI calculator for a child?', a: 'No. For ages 2 to 19, BMI is compared with other children of the same age and sex using CDC growth charts, and the result is given as a percentile. Ask a pediatrician for that reading.' },
    { q: 'How much should I weigh for my height?', a: 'The calculator shows the weight range that gives a BMI of 18.5 to 24.9 at your height. For someone 5 ft 9 in, that is roughly 125 to 169 lb.' },
  ],
  related: ['body-fat-calculator', 'calorie-calculator', 'ideal-weight-calculator', 'bmr-calculator', 'macro-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'CDC: Adult BMI categories', url: 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html' },
    { label: 'World Health Organization: Body mass index', url: 'https://www.who.int/data/gho/data/themes/topics/topic-details/GHO/body-mass-index' },
  ],
};
