import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

const FACTORS: Record<string, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, extra: 1.9 };

const GOALS: Record<string, { delta: number; name: string }> = {
  lose: { delta: -500, name: 'lose about 1 lb a week' },
  maintain: { delta: 0, name: 'maintain weight' },
  gain: { delta: 250, name: 'gain about 0.5 lb a week' },
};

// Percent of calories: [carbohydrate, protein, fat]
const SPLITS: Record<string, { name: string; pct: [number, number, number] }> = {
  balanced: { name: 'Balanced', pct: [50, 20, 30] },
  highprotein: { name: 'Higher protein', pct: [40, 30, 30] },
  lowcarb: { name: 'Lower carb', pct: [25, 35, 40] },
  highcarb: { name: 'Higher carb', pct: [60, 15, 25] },
};

const BODY = { mode: 'estimate' };

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Daily calories',
      type: 'select',
      segmented: true,
      default: 'estimate',
      options: [
        { value: 'estimate', label: 'Estimate for me' },
        { value: 'direct', label: 'I know my calories' },
      ],
    },
    { id: 'calories', label: 'Calories to maintain weight', type: 'number', default: 2400, min: 800, max: 10000, suffix: 'cal/day', showIf: { mode: 'direct' }, help: 'Your maintenance calories. The goal below adds or subtracts from this.' },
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
      showIf: BODY,
    },
    { id: 'age', label: 'Age', type: 'number', default: 35, min: 15, max: 100, suffix: 'years', half: true, showIf: BODY },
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
      showIf: BODY,
    },
    { id: 'feet', label: 'Height', type: 'number', default: 5, min: 3, max: 8, suffix: 'ft', half: true, showIf: { ...BODY, units: 'us' } },
    { id: 'inches', label: 'Inches', type: 'number', default: 9, min: 0, max: 11.99, suffix: 'in', half: true, optional: true, showIf: { ...BODY, units: 'us' } },
    { id: 'pounds', label: 'Weight', type: 'number', default: 170, min: 50, max: 1000, suffix: 'lb', showIf: { ...BODY, units: 'us' } },
    { id: 'cm', label: 'Height', type: 'number', default: 175, min: 100, max: 250, suffix: 'cm', showIf: { ...BODY, units: 'metric' } },
    { id: 'kg', label: 'Weight', type: 'number', default: 77, min: 25, max: 450, suffix: 'kg', showIf: { ...BODY, units: 'metric' } },
    {
      id: 'activity',
      label: 'Activity level',
      type: 'select',
      default: 'moderate',
      options: [
        { value: 'sedentary', label: 'Sedentary: desk job, little exercise' },
        { value: 'light', label: 'Light: exercise 1 to 3 days a week' },
        { value: 'moderate', label: 'Moderate: exercise 3 to 5 days a week' },
        { value: 'very', label: 'Very active: exercise 6 to 7 days a week' },
        { value: 'extra', label: 'Extra active: hard daily training or physical job' },
      ],
      showIf: BODY,
    },
    {
      id: 'goal',
      label: 'Goal',
      type: 'select',
      segmented: true,
      default: 'maintain',
      options: [
        { value: 'lose', label: 'Lose weight' },
        { value: 'maintain', label: 'Maintain' },
        { value: 'gain', label: 'Gain muscle' },
      ],
    },
    {
      id: 'split',
      label: 'Macro split',
      type: 'select',
      default: 'balanced',
      options: [
        { value: 'balanced', label: 'Balanced: 50% carbs, 20% protein, 30% fat' },
        { value: 'highprotein', label: 'Higher protein: 40% carbs, 30% protein, 30% fat' },
        { value: 'lowcarb', label: 'Lower carb: 25% carbs, 35% protein, 40% fat' },
        { value: 'highcarb', label: 'Higher carb: 60% carbs, 15% protein, 25% fat' },
      ],
    },
  ],
  compute(v: Values) {
    const steps: string[] = [];
    let maintain: number;
    let kg = 0;
    if (v.mode === 'direct') {
      maintain = v.calories;
      steps.push(`Maintenance calories entered = ${num(maintain, 0)}`);
    } else {
      const us = v.units === 'us';
      const male = v.sex === 'male';
      const cm = us ? (v.feet * 12 + v.inches) * 2.54 : v.cm;
      kg = us ? v.pounds * LB : v.kg;
      const bmr = 10 * kg + 6.25 * cm - 5 * v.age + (male ? 5 : -161);
      if (bmr <= 0) return { error: 'Those numbers do not give a valid result. Check the height, weight and age.' };
      const f = FACTORS[v.activity] ?? 1.55;
      maintain = bmr * f;
      steps.push(`BMR (Mifflin-St Jeor) = 10 × ${num(kg, 1)} kg + 6.25 × ${num(cm, 1)} cm − 5 × ${num(v.age)} ${male ? '+ 5' : '− 161'} = ${num(bmr, 0)}`);
      steps.push(`Maintenance = ${num(bmr, 0)} × ${f} = ${num(maintain, 0)} calories a day`);
    }
    const goal = GOALS[v.goal] ?? GOALS.maintain;
    const target = Math.round(maintain + goal.delta);
    if (target < 800) return { error: 'The calorie target comes out under 800 a day. Enter a higher maintenance figure or pick a different goal.' };
    const split = SPLITS[v.split] ?? SPLITS.balanced;
    const [cp, pp, fp] = split.pct;
    const carbs = (target * cp) / 100 / 4;
    const protein = (target * pp) / 100 / 4;
    const fat = (target * fp) / 100 / 9;
    if (goal.delta !== 0) steps.push(`Target = ${num(maintain, 0)} ${goal.delta > 0 ? '+' : '−'} ${Math.abs(goal.delta)} = ${num(target)} calories a day`);
    steps.push(`Carbs = ${num(target)} × ${cp}% ÷ 4 cal/g = ${num(carbs, 0)} g`);
    steps.push(`Protein = ${num(target)} × ${pp}% ÷ 4 cal/g = ${num(protein, 0)} g`);
    steps.push(`Fat = ${num(target)} × ${fp}% ÷ 9 cal/g = ${num(fat, 0)} g`);
    const notes: string[] = [];
    if (v.split === 'lowcarb') notes.push('The lower carb split is below the 45% to 65% carbohydrate range and above the 20% to 35% fat range set by the National Academies.');
    const floor = v.mode === 'direct' ? 1200 : v.sex === 'male' ? 1500 : 1200;
    if (target < floor) notes.push(`A target of ${num(target)} calories is below the usual ${num(floor)} calorie floor. Diets that low should only be followed under medical supervision.`);
    notes.push('These are general estimates for healthy adults, not a diet prescription. People with kidney disease, diabetes or other conditions should follow their own clinician’s targets.');
    return {
      primary: { label: 'Daily calorie target', value: `${num(target)} calories`, sub: `${num(carbs, 0)} g carbs · ${num(protein, 0)} g protein · ${num(fat, 0)} g fat`, n: target, fmt: 'num' },
      summary: `To ${goal.name} on a ${split.name.toLowerCase()} split, aim for about ${num(carbs, 0)} g of carbohydrate, ${num(protein, 0)} g of protein and ${num(fat, 0)} g of fat a day.`,
      items: [
        { label: 'Carbohydrate', value: `${num(carbs, 0)} g`, hint: `${cp}% of calories, ${num((target * cp) / 100, 0)} cal` },
        { label: 'Protein', value: `${num(protein, 0)} g`, hint: kg > 0 ? `${pp}% of calories, ${num(protein / kg, 1)} g per kg of body weight` : `${pp}% of calories, ${num((target * pp) / 100, 0)} cal` },
        { label: 'Fat', value: `${num(fat, 0)} g`, hint: `${fp}% of calories, ${num((target * fp) / 100, 0)} cal` },
        { label: 'Per meal, 3 meals a day', value: `${num(carbs / 3, 0)} g carbs, ${num(protein / 3, 0)} g protein, ${num(fat / 3, 0)} g fat` },
        { label: 'Fiber guide', value: `${num((target / 1000) * 14, 0)} g`, hint: '14 g per 1,000 calories (Dietary Guidelines)' },
      ],
      chart: {
        type: 'donut',
        segments: [
          { label: 'Carbs', value: Math.round((target * cp) / 100) },
          { label: 'Protein', value: Math.round((target * pp) / 100) },
          { label: 'Fat', value: Math.round((target * fp) / 100) },
        ],
      },
      chartTitle: 'Calories by macronutrient',
      steps,
      notes,
    };
  },
};

export const page: CalcPage = {
  slug: 'macro-calculator',
  name: 'Macro Calculator',
  category: 'health',
  title: 'Macro Calculator: Daily Protein, Carbs & Fat in Grams',
  description:
    'Free macro calculator. Turn your daily calories into grams of protein, carbs and fat for weight loss, maintenance or muscle gain, with four macro splits.',
  intro: 'Convert a daily calorie target into grams of protein, carbohydrate and fat for your goal.',
  aliases: ['macronutrient calculator', 'macros for weight loss', 'iifym calculator', 'carb calculator', 'fat intake calculator', 'count macros'],
  formula:
    'Calories for each macro = daily calories × percent of calories\n\nProtein (g) = protein calories ÷ 4\nCarbs (g)   = carbohydrate calories ÷ 4\nFat (g)     = fat calories ÷ 9',
  sections: [
    {
      heading: 'How the macro calculator works',
      html: `<p>Macronutrients are the three nutrients that supply calories: carbohydrate and protein at 4 calories per gram, and fat at 9 calories per gram. The calculator takes a daily calorie target, splits it by percentage, and divides by those values to give grams.</p>
<p>You can type in maintenance calories you already know, or let the calculator estimate them from your height, weight, age and activity using the Mifflin-St Jeor equation, the same method as the <a href="/calorie-calculator/">calorie calculator</a>. The goal setting then subtracts 500 calories a day for weight loss (about 1 lb a week) or adds 250 for gradual gain.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 35-year-old man, 5 ft 9 in and 170 lb, moderately active, has an estimated maintenance level of 2,630 calories a day. On the balanced split:</p>
<ul>
<li>Carbs: 2,630 × 50% = 1,315 calories ÷ 4 = <strong>329 g</strong></li>
<li>Protein: 2,630 × 20% = 526 calories ÷ 4 = <strong>132 g</strong> (131.5 before rounding)</li>
<li>Fat: 2,630 × 30% = 789 calories ÷ 9 = <strong>88 g</strong></li>
</ul>`,
    },
    {
      heading: 'The four splits',
      html: `<table><thead><tr><th>Split</th><th>Carbs</th><th>Protein</th><th>Fat</th></tr></thead><tbody>
<tr><td>Balanced</td><td>50%</td><td>20%</td><td>30%</td></tr>
<tr><td>Higher protein</td><td>40%</td><td>30%</td><td>30%</td></tr>
<tr><td>Lower carb</td><td>25%</td><td>35%</td><td>40%</td></tr>
<tr><td>Higher carb</td><td>60%</td><td>15%</td><td>25%</td></tr>
</tbody></table>
<p>The National Academies set Acceptable Macronutrient Distribution Ranges for adults: 45% to 65% of calories from carbohydrate, 10% to 35% from protein and 20% to 35% from fat. The balanced, higher protein and higher carb splits sit inside or close to those ranges. The lower carb split is outside them on carbohydrate and fat and is included because many people ask for it.</p>`,
    },
    {
      heading: 'Using your numbers',
      html: `<p>Total calories decide whether weight goes up or down. The split affects how full you feel, how well you train and how much muscle you keep. Higher protein intakes help preserve muscle during weight loss, and endurance athletes generally do better with more carbohydrate.</p>
<p>Grams do not need to be exact each day. Landing within 5 to 10 grams of each target, and close to the calorie total across a week, is precise enough. Check your protein figure against the <a href="/protein-calculator/">protein calculator</a>, which works from body weight instead of percentages.</p>`,
    },
  ],
  faqs: [
    { q: 'What are macros?', a: 'Macros, short for macronutrients, are protein, carbohydrate and fat. Protein and carbohydrate have 4 calories per gram and fat has 9. Alcohol also supplies calories, 7 per gram, but is not counted as a macronutrient target.' },
    { q: 'What is a good macro split for weight loss?', a: 'A calorie deficit matters most. Within it, a split near 40% carbs, 30% protein and 30% fat is a common choice because the extra protein helps protect muscle and keeps you fuller.' },
    { q: 'How many grams of protein do I need?', a: 'The Recommended Dietary Allowance is 0.8 g per kilogram of body weight, about 0.36 g per pound. People who train regularly often eat 1.2 to 2.0 g per kilogram. See the <a href="/protein-calculator/">protein calculator</a>.' },
    { q: 'How do I calculate macros from calories?', a: 'Multiply your calories by each macro percentage, then divide protein and carb calories by 4 and fat calories by 9. For 2,000 calories at 50/20/30, that is 250 g carbs, 100 g protein and 67 g fat.' },
    { q: 'Do I have to hit my macros exactly?', a: 'No. Food labels are allowed a margin of error and calorie estimates are approximate, so being within 5 to 10 grams of each target is close enough.' },
  ],
  related: ['calorie-calculator', 'protein-calculator', 'bmr-calculator', 'calories-burned-calculator', 'body-fat-calculator', 'bmi-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'National Academies: Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids (AMDR)', url: 'https://nap.nationalacademies.org/catalog/10490/dietary-reference-intakes-for-energy-carbohydrate-fiber-fat-fatty-acids-cholesterol-protein-and-amino-acids' },
    { label: 'Dietary Guidelines for Americans, 2020 to 2025', url: 'https://www.dietaryguidelines.gov/' },
    { label: 'Mifflin MD, St Jeor ST, et al. A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr, 1990', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
  ],
};
