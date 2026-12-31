import type { CalcLogic, CalcPage, Tone, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

const ACTIVITY: Record<string, { factor: number; name: string }> = {
  sedentary: { factor: 1.2, name: 'sedentary' },
  light: { factor: 1.375, name: 'lightly active' },
  moderate: { factor: 1.55, name: 'moderately active' },
  very: { factor: 1.725, name: 'very active' },
  extra: { factor: 1.9, name: 'extra active' },
};

const GOALS: { label: string; delta: number }[] = [
  { label: 'Lose 2 lb a week', delta: -1000 },
  { label: 'Lose 1 lb a week', delta: -500 },
  { label: 'Lose 0.5 lb a week', delta: -250 },
  { label: 'Maintain weight', delta: 0 },
  { label: 'Gain 0.5 lb a week', delta: 250 },
  { label: 'Gain 1 lb a week', delta: 500 },
];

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
      help: 'Most people overestimate. If unsure, pick the lower level.',
    },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    const cm = us ? (v.feet * 12 + v.inches) * 2.54 : v.cm;
    const kg = us ? v.pounds * LB : v.kg;
    const bmr = 10 * kg + 6.25 * cm - 5 * v.age + (male ? 5 : -161);
    if (bmr <= 0) return { error: 'Those numbers do not give a valid result. Check the height, weight and age.' };
    const act = ACTIVITY[v.activity] ?? ACTIVITY.moderate;
    const tdee = bmr * act.factor;
    const floor = male ? 1500 : 1200;
    const rows = GOALS.map((g) => {
      const cal = tdee + g.delta;
      const low = cal < floor;
      return { ...g, cal, low };
    });
    const item = (label: string) => {
      const r = rows.find((x) => x.label === label)!;
      const tone: Tone | undefined = r.low ? 'warn' : undefined;
      return {
        label,
        value: r.cal < 800 ? 'Not recommended' : `${num(r.cal, 0)} cal/day`,
        hint: r.low ? `Below the ${num(floor)} calorie floor; not advised without medical supervision` : `${r.delta > 0 ? '+' : '−'}${num(Math.abs(r.delta))} calories a day`,
        tone,
      };
    };
    const anyLow = rows.some((r) => r.low);
    return {
      primary: { label: 'Calories to maintain your weight', value: `${num(tdee, 0)} calories/day`, sub: `BMR ${num(bmr, 0)} × ${act.factor} (${act.name})`, n: Math.round(tdee), fmt: 'num' },
      summary:
        tdee - 500 < floor
          ? `You burn about ${num(tdee, 0)} calories a day. A 500-calorie daily cut would take you below the ${num(floor)} calorie floor, so a slower rate of loss or more activity is the safer route.`
          : `You burn about ${num(tdee, 0)} calories a day. Eating about 500 fewer, ${num(tdee - 500, 0)} a day, corresponds to losing roughly 1 lb a week.`,
      items: [
        item('Lose 0.5 lb a week'),
        item('Lose 1 lb a week'),
        item('Lose 2 lb a week'),
        item('Gain 0.5 lb a week'),
        item('Gain 1 lb a week'),
        { label: 'Basal metabolic rate', value: `${num(bmr, 0)} cal/day`, hint: 'Calories burned at complete rest' },
      ],
      chart: {
        type: 'bars',
        bars: rows.filter((r) => r.cal >= 800).map((r) => ({ label: r.label.replace(' a week', '/wk').replace(' weight', ''), value: Math.max(0, Math.round(r.cal)), display: r.cal < 800 ? 'Too low' : num(r.cal, 0) })),
      },
      chartTitle: 'Daily calories by goal',
      table: {
        title: 'Daily calorie targets',
        columns: ['Goal', 'Calories a day', 'Change from maintenance', 'Weekly total'],
        rows: rows.map((r) => [
          r.label + (r.low ? ' (below floor)' : ''),
          r.cal < 800 ? 'Not recommended' : num(r.cal, 0),
          r.delta === 0 ? 'None' : `${r.delta > 0 ? '+' : '−'}${num(Math.abs(r.delta))}`,
          r.cal < 800 ? 'Not recommended' : num(r.cal * 7, 0),
        ]),
        note: `Targets under ${num(floor)} calories a day for ${male ? 'men' : 'women'} are flagged because very low intakes make it hard to get enough nutrients.`,
      },
      steps: [
        us
          ? `Weight = ${num(v.pounds, 1)} lb = ${num(kg, 1)} kg; height = ${num(v.feet * 12 + v.inches, 2)} in = ${num(cm, 1)} cm`
          : `Weight = ${num(kg, 1)} kg; height = ${num(cm, 1)} cm`,
        `BMR (Mifflin-St Jeor) = 10 × ${num(kg, 1)} + 6.25 × ${num(cm, 1)} − 5 × ${num(v.age)} ${male ? '+ 5' : '− 161'} = ${num(bmr, 0)}`,
        `Maintenance = BMR × activity factor = ${num(bmr, 0)} × ${act.factor} = ${num(tdee, 0)} calories a day`,
        `To lose 1 lb a week: ${num(tdee, 0)} − 500 = ${num(tdee - 500, 0)} calories a day (3,500 calories ≈ 1 lb)`,
      ],
      notes: [
        'This is an estimate for healthy adults. Real needs vary by 10% or more between people of the same size.',
        ...(anyLow ? [`One or more targets fall below ${num(floor)} calories a day. Diets that low should only be followed under medical supervision.`] : []),
        'Not for use during pregnancy or breastfeeding, or for anyone under 18. Talk to a doctor before starting a weight-loss diet.',
      ],
    };
  },
  whatIf: [
    { label: 'Sedentary', change: (v) => ({ ...v, activity: 'sedentary' }) },
    { label: 'Very active', change: (v) => ({ ...v, activity: 'very' }) },
    { label: '10 lb lighter', change: (v) => ({ ...v, pounds: v.pounds - 10, kg: v.kg - 4.5 }) },
  ],
};

export const page: CalcPage = {
  slug: 'calorie-calculator',
  name: 'Calorie Calculator',
  category: 'health',
  title: 'Calorie Calculator: Daily Calories to Lose or Gain Weight',
  description:
    'Free calorie calculator. Estimate the calories you burn each day (TDEE) and the daily targets to maintain, lose 0.5 to 2 lb a week or gain weight.',
  intro: 'Estimate how many calories you burn in a day and how many to eat to maintain, lose or gain weight.',
  popular: true,
  aliases: ['tdee calculator', 'daily calorie needs', 'maintenance calories', 'calorie deficit calculator', 'weight loss calculator', 'how many calories should i eat'],
  formula:
    'BMR (Mifflin-St Jeor; kg, cm, years)\n  Men:    10 × weight + 6.25 × height − 5 × age + 5\n  Women:  10 × weight + 6.25 × height − 5 × age − 161\n\nMaintenance calories (TDEE) = BMR × activity factor\n  1.2 sedentary · 1.375 light · 1.55 moderate · 1.725 very active · 1.9 extra active\n\nTarget = TDEE − 500 per day for each 1 lb a week of loss',
  sections: [
    {
      heading: 'How the calculator works',
      html: `<p>The calculator first estimates your basal metabolic rate (BMR), the calories your body uses at rest, with the Mifflin-St Jeor equation. It then multiplies BMR by an activity factor to get your total daily energy expenditure (TDEE). Eating that amount should hold your weight steady.</p>
<p>Weight-change targets use the common rule that one pound of body fat stores about 3,500 calories. A daily gap of 500 calories adds up to 3,500 a week, or about 1 lb.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 35-year-old man, 5 ft 9 in and 170 lb, who exercises three to five days a week:</p>
<ol>
<li>BMR = 10 × 77.1 kg + 6.25 × 175.3 cm − 5 × 35 + 5 = 1,696 calories.</li>
<li>Maintenance = 1,696 × 1.55 = <strong>2,630 calories a day</strong>.</li>
<li>To lose 1 lb a week: 2,630 − 500 = 2,130 calories a day.</li>
<li>To lose 2 lb a week: 2,630 − 1,000 = 1,630 calories a day.</li>
</ol>`,
    },
    {
      heading: 'Choosing an activity level',
      html: `<table><thead><tr><th>Level</th><th>Factor</th><th>Typical week</th></tr></thead><tbody>
<tr><td>Sedentary</td><td>1.2</td><td>Desk job, little planned exercise</td></tr>
<tr><td>Light</td><td>1.375</td><td>Light exercise or sports 1 to 3 days</td></tr>
<tr><td>Moderate</td><td>1.55</td><td>Moderate exercise 3 to 5 days</td></tr>
<tr><td>Very active</td><td>1.725</td><td>Hard exercise 6 to 7 days</td></tr>
<tr><td>Extra active</td><td>1.9</td><td>Hard daily training or a physical job</td></tr>
</tbody></table>
<p>The activity factor is the least precise part of the estimate. Treat the result as a starting point, track your weight for two to three weeks, and adjust by 100 to 200 calories if the scale is not moving as expected.</p>`,
    },
    {
      heading: 'Safe limits and what the estimate leaves out',
      html: `<p>The calculator flags any target below 1,200 calories a day for women or 1,500 for men. Below those levels it is hard to get enough protein, vitamins and minerals from food, and such diets are normally followed only with medical supervision. A loss of 1 to 2 lb a week is the pace the CDC describes as gradual and steady.</p>
<p>The 3,500-calorie rule works reasonably well over the first weeks. Over months it overstates weight loss, because a lighter body burns fewer calories. The NIH Body Weight Planner models that slowdown if you want a long-range projection.</p>
<p>This tool is for healthy adults. It does not apply to children, teens, or anyone who is pregnant or breastfeeding, and it is not medical advice.</p>`,
    },
  ],
  faqs: [
    { q: 'How many calories should I eat a day?', a: 'It depends on your size, age, sex and activity. The Dietary Guidelines for Americans estimate 1,600 to 2,400 calories a day for adult women and 2,000 to 3,000 for adult men. Enter your details above for a personal estimate.' },
    { q: 'How many calories should I eat to lose 1 pound a week?', a: 'About 500 fewer than you burn each day. If your maintenance level is 2,400 calories, that is roughly 1,900 calories a day.' },
    { q: 'What is TDEE?', a: 'Total daily energy expenditure is every calorie you burn in a day: resting metabolism, digestion and all movement. This calculator estimates it as <a href="/bmr-calculator/">BMR</a> multiplied by an activity factor of 1.2 to 1.9.' },
    { q: 'Is 1,200 calories a day safe?', a: 'It is the usual lower limit for women, and 1,500 is the usual lower limit for men. Eating less than that makes it difficult to meet nutrient needs and should only be done under a doctor’s supervision.' },
    { q: 'Why did my weight loss slow down?', a: 'As you lose weight your body burns fewer calories, so the same intake produces a smaller deficit. Recalculate with your new weight every 10 lb or so.' },
    { q: 'How should I split my calories into protein, carbs and fat?', a: 'The federal acceptable ranges are 10% to 35% of calories from protein, 45% to 65% from carbohydrate and 20% to 35% from fat. The <a href="/macro-calculator/">macro calculator</a> turns a calorie target into grams.' },
  ],
  related: ['bmr-calculator', 'macro-calculator', 'calories-burned-calculator', 'bmi-calculator', 'protein-calculator', 'ideal-weight-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Mifflin MD, St Jeor ST, et al. A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr, 1990', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
    { label: 'Dietary Guidelines for Americans, 2020 to 2025 (estimated calorie needs, Appendix 2)', url: 'https://www.dietaryguidelines.gov/' },
    { label: 'CDC: Steps for losing weight', url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html' },
    { label: 'NIH NIDDK: Body Weight Planner', url: 'https://www.niddk.nih.gov/bwp' },
  ],
};
