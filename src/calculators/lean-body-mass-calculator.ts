import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

function boer(kg: number, cm: number, male: boolean): number {
  return male ? 0.407 * kg + 0.267 * cm - 19.2 : 0.252 * kg + 0.473 * cm - 48.3;
}
function james(kg: number, cm: number, male: boolean): number {
  const ratio = kg / cm;
  return male ? 1.1 * kg - 128 * ratio * ratio : 1.07 * kg - 148 * ratio * ratio;
}
function hume(kg: number, cm: number, male: boolean): number {
  return male ? 0.3281 * kg + 0.33929 * cm - 29.5336 : 0.29569 * kg + 0.41813 * cm - 43.2933;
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
        { value: 'us', label: 'US (ft, lb)' },
        { value: 'metric', label: 'Metric (cm, kg)' },
      ],
    },
    { id: 'feet', label: 'Height', type: 'number', default: 5, min: 3, max: 8, suffix: 'ft', half: true, showIf: { units: 'us' } },
    { id: 'inches', label: 'Inches', type: 'number', default: 9, min: 0, max: 11.99, suffix: 'in', half: true, optional: true, showIf: { units: 'us' } },
    { id: 'pounds', label: 'Weight', type: 'number', default: 170, min: 50, max: 700, suffix: 'lb', showIf: { units: 'us' } },
    { id: 'cm', label: 'Height', type: 'number', default: 175, min: 100, max: 250, suffix: 'cm', showIf: { units: 'metric' } },
    { id: 'kg', label: 'Weight', type: 'number', default: 77, min: 25, max: 320, suffix: 'kg', showIf: { units: 'metric' } },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    const cm = us ? (v.feet * 12 + v.inches) * 2.54 : v.cm;
    const kg = us ? v.pounds * LB : v.kg;
    const b = boer(kg, cm, male);
    const j = james(kg, cm, male);
    const h = hume(kg, cm, male);
    const bmi = kg / (cm / 100) ** 2;
    const valid = (x: number) => x > 0 && x < kg;
    if (!valid(b)) return { error: 'Those measurements are outside the range these formulas can handle. Check the height and weight.' };
    const jOk = valid(j) && bmi < (male ? 43 : 36);
    const hOk = valid(h);
    const w = (k: number) => (us ? `${num(k / LB, 1)} lb` : `${num(k, 1)} kg`);
    const pctOf = (k: number) => `${num((k / kg) * 100, 0)}%`;
    const list = [
      { name: 'Boer (1984)', kg: b, ok: true },
      { name: 'James (1976)', kg: j, ok: jOk },
      { name: 'Hume (1966)', kg: h, ok: hOk },
    ];
    const good = list.filter((x) => x.ok);
    const notes = ['These formulas predict the average lean mass for a person of your height, weight and sex. They cannot tell whether you carry more muscle or more fat than average.'];
    if (!jOk) notes.push('The James formula is left out because it gives unreliable results at high body mass index: beyond a certain weight its estimate falls as weight rises.');
    return {
      primary: { label: 'Lean body mass (Boer formula)', value: w(b), sub: `${pctOf(b)} of body weight; estimated body fat ${num(100 - (b / kg) * 100, 0)}%`, n: Math.round((us ? b / LB : b) * 10) / 10, fmt: 'num' },
      summary: `Of your ${w(kg)}, an estimated ${w(b)} is lean mass and ${w(kg - b)} is fat, by the Boer formula.`,
      items: [
        ...list.map((x) => ({ label: x.name, value: x.ok ? w(x.kg) : 'Not reliable at this height and weight', hint: x.ok ? `${pctOf(x.kg)} lean, ${num(100 - (x.kg / kg) * 100, 0)}% fat` : undefined })),
        { label: 'Average of the formulas shown', value: w(good.reduce((s, x) => s + x.kg, 0) / good.length) },
        { label: 'Fat mass (Boer)', value: w(kg - b) },
      ],
      chart: { type: 'bars', bars: good.map((x) => ({ label: x.name.split(' ')[0], value: Math.round((us ? x.kg / LB : x.kg) * 10) / 10, display: w(x.kg) })) },
      chartTitle: 'Lean body mass by formula',
      table: {
        title: 'Formula comparison',
        columns: ['Formula', 'Lean body mass', 'Lean share of weight', 'Implied body fat'],
        rows: good.map((x) => [x.name, w(x.kg), pctOf(x.kg), `${num(100 - (x.kg / kg) * 100, 1)}%`]),
      },
      steps: [
        us ? `Weight = ${num(v.pounds, 1)} lb = ${num(kg, 1)} kg; height = ${num(v.feet * 12 + v.inches, 2)} in = ${num(cm, 1)} cm` : `Weight = ${num(kg, 1)} kg; height = ${num(cm, 1)} cm`,
        male
          ? `Boer: 0.407 × ${num(kg, 1)} + 0.267 × ${num(cm, 1)} − 19.2 = ${num(b, 1)} kg`
          : `Boer: 0.252 × ${num(kg, 1)} + 0.473 × ${num(cm, 1)} − 48.3 = ${num(b, 1)} kg`,
        ...(jOk
          ? [male ? `James: 1.1 × ${num(kg, 1)} − 128 × (${num(kg, 1)} ÷ ${num(cm, 1)})² = ${num(j, 1)} kg` : `James: 1.07 × ${num(kg, 1)} − 148 × (${num(kg, 1)} ÷ ${num(cm, 1)})² = ${num(j, 1)} kg`]
          : []),
        ...(hOk
          ? [male ? `Hume: 0.32810 × ${num(kg, 1)} + 0.33929 × ${num(cm, 1)} − 29.5336 = ${num(h, 1)} kg` : `Hume: 0.29569 × ${num(kg, 1)} + 0.41813 × ${num(cm, 1)} − 43.2933 = ${num(h, 1)} kg`]
          : []),
        ...(us ? [`Boer result in pounds: ${num(b, 1)} kg ÷ 0.4536 = ${num(b / LB, 1)} lb`] : []),
      ],
      notes,
    };
  },
  whatIf: [
    { label: '10 lb heavier', change: (v) => ({ ...v, pounds: v.pounds + 10, kg: v.kg + 4.5 }) },
    { label: '10 lb lighter', change: (v) => ({ ...v, pounds: v.pounds - 10, kg: v.kg - 4.5 }) },
  ],
};

export const page: CalcPage = {
  slug: 'lean-body-mass-calculator',
  name: 'Lean Body Mass Calculator',
  category: 'health',
  title: 'Lean Body Mass Calculator: Boer, James & Hume Formulas',
  description:
    'Free lean body mass calculator. Estimate your LBM in pounds or kilograms with the Boer, James and Hume formulas, plus fat mass and implied body fat percentage.',
  intro: 'Estimate your lean body mass, the weight of everything in your body except fat, from height, weight and sex.',
  aliases: ['lbm calculator', 'lean mass calculator', 'fat free mass calculator', 'lean weight', 'boer formula', 'muscle mass calculator'],
  formula:
    'Weight in kg, height in cm\n\nBoer    Men:    0.407 × W + 0.267 × H − 19.2\n        Women:  0.252 × W + 0.473 × H − 48.3\n\nJames   Men:    1.10 × W − 128 × (W ÷ H)²\n        Women:  1.07 × W − 148 × (W ÷ H)²\n\nHume    Men:    0.32810 × W + 0.33929 × H − 29.5336\n        Women:  0.29569 × W + 0.41813 × H − 43.2933',
  sections: [
    {
      heading: 'What lean body mass is',
      html: `<p>Lean body mass (LBM) is your total weight minus the weight of your body fat. It includes muscle, bone, organs, skin and body water. It is not the same as muscle mass, which is only one part of it. In adults, LBM typically makes up about 60% to 90% of body weight, and it is higher on average in men than in women.</p>
<p>Clinicians use LBM to dose certain medicines and anesthetics, because some drugs distribute mainly through lean tissue. It also drives resting metabolism: the Katch-McArdle equation in the <a href="/bmr-calculator/">BMR calculator</a> predicts calorie needs from lean mass alone.</p>`,
    },
    {
      heading: 'The three formulas',
      html: `<ul>
<li><strong>Boer (1984).</strong> Derived from measurements of body water and widely used in medicine. The calculator uses it for the headline result.</li>
<li><strong>James (1976).</strong> Long used in pharmacology. It has a known flaw: because it subtracts a term that grows with the square of weight, its estimate peaks and then falls at high body mass index. The calculator hides it when that happens.</li>
<li><strong>Hume (1966).</strong> Based on body water measured in adults of varied size.</li>
</ul>
<p>For people of average build the three agree within a few pounds.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A man who is 5 ft 9 in (175.3 cm) and weighs 170 lb (77.1 kg):</p>
<ul>
<li>Boer: 0.407 × 77.1 + 0.267 × 175.3 − 19.2 = 59.0 kg = <strong>130 lb</strong></li>
<li>James: 1.1 × 77.1 − 128 × (77.1 ÷ 175.3)² = 60.0 kg = 132.4 lb</li>
<li>Hume: 0.3281 × 77.1 + 0.33929 × 175.3 − 29.5336 = 55.2 kg = 121.8 lb</li>
</ul>
<p>By the Boer formula, lean mass is about 76% of his weight, which implies about 24% body fat.</p>`,
    },
    {
      heading: 'Limits, and a better method if you know your body fat',
      html: `<p>These equations use only height, weight and sex. They return the lean mass of an average person with your measurements, so they understate LBM for a muscular person and overstate it for someone with little muscle. Treat the implied body fat percentage as a rough figure.</p>
<p>If you have a body fat measurement from a DEXA scan, skinfold test or the tape method in the <a href="/body-fat-calculator/">body fat calculator</a>, a direct calculation is more personal: lean body mass = weight × (1 − body fat % ÷ 100). At 170 lb and 20% body fat, that is 136 lb.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate lean body mass?', a: 'If you know your body fat percentage, multiply your weight by (1 − body fat ÷ 100). Without it, the Boer formula estimates LBM from height and weight: for men, 0.407 × kg + 0.267 × cm − 19.2.' },
    { q: 'What is a normal lean body mass percentage?', a: 'Lean mass is usually about 75% to 90% of body weight in men and 65% to 85% in women, the reverse of typical body fat ranges.' },
    { q: 'Is lean body mass the same as muscle mass?', a: 'No. Lean body mass counts everything except fat, including bone, organs and water. Skeletal muscle is typically less than half of body weight.' },
    { q: 'Which lean body mass formula is best?', a: 'Boer is the most commonly used in clinical practice and behaves sensibly across body sizes. James becomes unreliable at high BMI, which is why it is hidden for those inputs.' },
    { q: 'Why does lean body mass matter?', a: 'It is used to dose some medicines, to estimate resting calorie needs, and to track whether weight change is coming from fat or from lean tissue.' },
  ],
  related: ['body-fat-calculator', 'bmr-calculator', 'bmi-calculator', 'ideal-weight-calculator', 'protein-calculator', 'calorie-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Boer P. Estimated lean body mass as an index for normalization of body fluid volumes in humans. Am J Physiol, 1984', url: 'https://pubmed.ncbi.nlm.nih.gov/6496691/' },
    { label: 'Hume R. Prediction of lean body mass from height and weight. J Clin Pathol, 1966', url: 'https://pubmed.ncbi.nlm.nih.gov/5929341/' },
    { label: 'Janmahasatian S, et al. Quantification of lean bodyweight. Clin Pharmacokinet, 2005 (reviews the limits of the James formula)', url: 'https://pubmed.ncbi.nlm.nih.gov/16176118/' },
  ],
};
