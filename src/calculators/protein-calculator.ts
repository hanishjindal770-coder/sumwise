import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;
const RDA = 0.8;

// Grams of protein per kg of body weight per day: [low, high]
const GOALS: Record<string, { name: string; low: number; high: number; basis: string }> = {
  sedentary: { name: 'a mostly sedentary adult', low: 0.8, high: 1.0, basis: 'RDA of 0.8 g/kg as the minimum' },
  active: { name: 'regular endurance or general exercise', low: 1.2, high: 1.6, basis: 'Lower half of the 1.2 to 2.0 g/kg range for active people (ACSM, Academy of Nutrition and Dietetics, Dietitians of Canada)' },
  muscle: { name: 'building muscle with strength training', low: 1.4, high: 2.0, basis: '1.4 to 2.0 g/kg (International Society of Sports Nutrition)' },
  fatloss: { name: 'losing fat while keeping muscle', low: 1.6, high: 2.0, basis: 'Upper part of the 1.2 to 2.0 g/kg range, as advised during calorie restriction' },
  older: { name: 'an adult aged 65 or older', low: 1.0, high: 1.2, basis: '1.0 to 1.2 g/kg (PROT-AGE Study Group)' },
};

export const calc: CalcLogic = {
  neutralWhatIf: true,
  fields: [
    {
      id: 'units',
      label: 'Units',
      type: 'select',
      segmented: true,
      default: 'us',
      options: [
        { value: 'us', label: 'US (lb)' },
        { value: 'metric', label: 'Metric (kg)' },
      ],
    },
    { id: 'pounds', label: 'Body weight', type: 'number', default: 170, min: 50, max: 700, suffix: 'lb', showIf: { units: 'us' } },
    { id: 'kg', label: 'Body weight', type: 'number', default: 77, min: 25, max: 320, suffix: 'kg', showIf: { units: 'metric' } },
    {
      id: 'goal',
      label: 'Activity and goal',
      type: 'select',
      default: 'active',
      options: [
        { value: 'sedentary', label: 'Little exercise, general health' },
        { value: 'active', label: 'Regular exercise or endurance training' },
        { value: 'muscle', label: 'Strength training to build muscle' },
        { value: 'fatloss', label: 'Losing fat while keeping muscle' },
        { value: 'older', label: 'Age 65 or older' },
      ],
    },
    { id: 'meals', label: 'Meals per day', type: 'number', default: 3, min: 1, max: 8, suffix: 'meals', help: 'Used to show protein per meal.' },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const kg = us ? v.pounds * LB : v.kg;
    const g = GOALS[v.goal] ?? GOALS.active;
    const low = kg * g.low;
    const high = kg * g.high;
    const mid = (low + high) / 2;
    const rda = kg * RDA;
    const meals = Math.max(1, Math.round(v.meals));
    const perLb = (x: number) => num(x * LB, 2);
    return {
      primary: { label: 'Daily protein target', value: `${num(low, 0)} to ${num(high, 0)} g`, sub: `${g.low} to ${g.high} g per kg of body weight`, n: Math.round(mid), fmt: 'num' },
      summary: `For ${g.name} at ${us ? `${num(v.pounds, 1)} lb` : `${num(v.kg, 1)} kg`}, a reasonable range is ${num(low, 0)} to ${num(high, 0)} grams of protein a day. The RDA minimum is ${num(rda, 0)} g.`,
      items: [
        { label: 'RDA minimum', value: `${num(rda, 0)} g`, hint: '0.8 g per kg (0.36 g per lb), the floor for healthy adults' },
        { label: 'Midpoint of your range', value: `${num(mid, 0)} g` },
        { label: `Per meal, ${meals} ${meals === 1 ? 'meal' : 'meals'} a day`, value: `${num(low / meals, 0)} to ${num(high / meals, 0)} g` },
        { label: 'In grams per pound', value: `${perLb(g.low)} to ${perLb(g.high)} g/lb` },
        { label: 'Calories from protein', value: `${num(low * 4, 0)} to ${num(high * 4, 0)} cal`, hint: '4 calories per gram' },
        { label: 'Basis', value: g.basis },
      ],
      chart: {
        type: 'bars',
        bars: [
          { label: 'RDA minimum', value: Math.round(rda), display: `${num(rda, 0)} g` },
          { label: 'Low end', value: Math.round(low), display: `${num(low, 0)} g` },
          { label: 'High end', value: Math.round(high), display: `${num(high, 0)} g` },
        ],
      },
      chartTitle: 'Your range next to the RDA minimum',
      steps: [
        us ? `Weight = ${num(v.pounds, 1)} lb × 0.4536 = ${num(kg, 1)} kg` : `Weight = ${num(kg, 1)} kg`,
        `RDA minimum = ${num(kg, 1)} kg × 0.8 g = ${num(rda, 0)} g`,
        `Low end = ${num(kg, 1)} kg × ${g.low} g = ${num(low, 0)} g`,
        `High end = ${num(kg, 1)} kg × ${g.high} g = ${num(high, 0)} g`,
      ],
      notes: [
        'These ranges are for healthy adults. People with kidney disease are often advised to limit protein and should follow their clinician’s guidance.',
        'Protein needs are higher during pregnancy and breastfeeding; the RDA rises to 1.1 g per kg.',
        'If you have a lot of weight to lose, basing the calculation on a goal weight gives a more realistic figure than current weight.',
      ],
    };
  },
  whatIf: [
    { label: 'Little exercise', change: (v) => ({ ...v, goal: 'sedentary' }) },
    { label: 'Building muscle', change: (v) => ({ ...v, goal: 'muscle' }) },
    { label: '20 lb lighter', change: (v) => ({ ...v, pounds: v.pounds - 20, kg: v.kg - 9 }) },
  ],
};

export const page: CalcPage = {
  slug: 'protein-calculator',
  name: 'Protein Calculator',
  category: 'health',
  title: 'Protein Calculator: How Much Protein You Need per Day',
  description:
    'Free protein calculator. Get a daily protein range in grams from your weight and goal, based on published g/kg guidelines, plus the RDA minimum and grams per meal.',
  intro: 'Find a daily protein range in grams for your body weight and goal, with the RDA shown as the minimum.',
  aliases: ['protein intake calculator', 'how much protein do i need', 'daily protein', 'protein per day', 'protein for muscle gain', 'grams of protein per pound'],
  formula: 'Daily protein (g) = body weight (kg) × grams per kg\n\nRDA minimum:        0.8 g/kg\nRegular exercise:   1.2 to 1.6 g/kg\nBuilding muscle:    1.4 to 2.0 g/kg\nFat loss:           1.6 to 2.0 g/kg\nAge 65 and older:   1.0 to 1.2 g/kg\n\nWeight (kg) = weight (lb) × 0.4536',
  sections: [
    {
      heading: 'How the protein calculator works',
      html: `<p>Protein recommendations are written in grams per kilogram of body weight. The calculator converts your weight to kilograms and multiplies it by a published range for your situation. It always shows the Recommended Dietary Allowance (RDA) next to your range as the floor.</p>
<p>The RDA of 0.8 g per kg, set by the National Academies, is the amount that meets the basic needs of nearly all healthy adults. It is a minimum to prevent deficiency, not a target tuned for training or for keeping muscle while dieting or aging.</p>`,
    },
    {
      heading: 'Where the ranges come from',
      html: `<table><thead><tr><th>Situation</th><th>g per kg</th><th>Source</th></tr></thead><tbody>
<tr><td>Little exercise</td><td>0.8 to 1.0</td><td>National Academies RDA (0.8)</td></tr>
<tr><td>Regular exercise</td><td>1.2 to 1.6</td><td>ACSM joint position stand: 1.2 to 2.0 for active people</td></tr>
<tr><td>Building muscle</td><td>1.4 to 2.0</td><td>International Society of Sports Nutrition</td></tr>
<tr><td>Losing fat, keeping muscle</td><td>1.6 to 2.0</td><td>Upper end of the ACSM range, advised during calorie restriction</td></tr>
<tr><td>Age 65 and older</td><td>1.0 to 1.2</td><td>PROT-AGE Study Group</td></tr>
</tbody></table>
<p>The National Academies also give an acceptable range of 10% to 35% of daily calories from protein. On 2,000 calories that is 50 to 175 grams, so every range above fits inside it for most people.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 170 lb person who exercises regularly:</p>
<ol>
<li>Weight: 170 × 0.4536 = 77.1 kg.</li>
<li>RDA minimum: 77.1 × 0.8 = 62 g.</li>
<li>Low end: 77.1 × 1.2 = <strong>93 g</strong>.</li>
<li>High end: 77.1 × 1.6 = <strong>123 g</strong>.</li>
</ol>
<p>Spread over three meals, that is about 31 to 41 grams per meal.</p>`,
    },
    {
      heading: 'Meeting your target with food',
      html: `<p>Approximate protein in common foods, from USDA data: 3 oz of cooked chicken breast has about 26 g, 3 oz of canned tuna about 20 g, a cup of cooked lentils about 18 g, a cup of milk 8 g, a large egg 6 g, and half a cup of firm tofu about 10 g. Check labels, since brands differ.</p>
<p>Research on muscle building suggests spreading protein across meals, roughly 0.25 to 0.40 g per kg at each, works better than eating most of it at dinner. Total daily intake still matters most. Very high intakes offer no added benefit for most people, and the calories count toward your daily total like any others. To set protein alongside carbohydrate and fat, use the <a href="/macro-calculator/">macro calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'How much protein do I need a day?', a: 'The RDA for healthy adults is 0.8 g per kilogram of body weight, or 0.36 g per pound. That is about 54 g for a 150 lb person. Active people often benefit from 1.2 to 2.0 g per kilogram.' },
    { q: 'How much protein do I need to build muscle?', a: 'The International Society of Sports Nutrition recommends 1.4 to 2.0 g per kilogram a day for people doing resistance training, which is about 0.64 to 0.91 g per pound.' },
    { q: 'Do I need 1 gram of protein per pound of body weight?', a: 'That popular rule equals 2.2 g per kilogram, slightly above the top of most published ranges. It is not harmful for healthy people, but 0.6 to 0.9 g per pound covers what the research supports.' },
    { q: 'Is too much protein bad for you?', a: 'For healthy adults, intakes up to 2.0 g per kilogram a day are generally considered safe. People with kidney disease are a clear exception and should follow medical advice.' },
    { q: 'Do older adults need more protein?', a: 'Expert groups such as the PROT-AGE Study Group suggest 1.0 to 1.2 g per kilogram a day for healthy adults over 65, above the RDA, to help maintain muscle.' },
    { q: 'How much protein should I eat per meal?', a: 'A common guideline is 0.25 to 0.40 g per kilogram per meal, about 20 to 40 grams for most adults, spread over three or four meals.' },
  ],
  related: ['macro-calculator', 'calorie-calculator', 'lean-body-mass-calculator', 'bmr-calculator', 'one-rep-max-calculator', 'body-fat-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'National Academies: Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids', url: 'https://nap.nationalacademies.org/catalog/10490/dietary-reference-intakes-for-energy-carbohydrate-fiber-fat-fatty-acids-cholesterol-protein-and-amino-acids' },
    { label: 'Thomas DT, Erdman KA, Burke LM. American College of Sports Medicine Joint Position Statement: Nutrition and Athletic Performance. Med Sci Sports Exerc, 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/26891166/' },
    { label: 'Jäger R, et al. International Society of Sports Nutrition Position Stand: protein and exercise. J Int Soc Sports Nutr, 2017', url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/' },
    { label: 'Bauer J, et al. Evidence-based recommendations for optimal dietary protein intake in older people (PROT-AGE Study Group). J Am Med Dir Assoc, 2013', url: 'https://pubmed.ncbi.nlm.nih.gov/23867520/' },
    { label: 'USDA FoodData Central', url: 'https://fdc.nal.usda.gov/' },
  ],
};
