import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;

// MET values from the 2011 Compendium of Physical Activities (Ainsworth et al.).
const ACTIVITIES: [string, string, number][] = [
  ['walk25', 'Walking, 2.5 mph (slow)', 3.0],
  ['walk30', 'Walking, 3.0 mph (moderate)', 3.5],
  ['walk35', 'Walking, 3.5 mph (brisk)', 4.3],
  ['walk40', 'Walking, 4.0 mph (very brisk)', 5.0],
  ['hike', 'Hiking, cross country', 6.0],
  ['run5', 'Running, 5 mph (12 min/mile)', 8.3],
  ['run6', 'Running, 6 mph (10 min/mile)', 9.8],
  ['run7', 'Running, 7 mph (8.5 min/mile)', 11.0],
  ['run8', 'Running, 8 mph (7.5 min/mile)', 11.8],
  ['run10', 'Running, 10 mph (6 min/mile)', 14.5],
  ['bikeleisure', 'Bicycling, under 10 mph (leisure)', 4.0],
  ['bikemod', 'Bicycling, 12 to 13.9 mph (moderate)', 8.0],
  ['bikefast', 'Bicycling, 14 to 15.9 mph (vigorous)', 10.0],
  ['bikestat', 'Stationary bike, general', 7.0],
  ['swimmod', 'Swimming laps, freestyle, light to moderate', 5.8],
  ['swimfast', 'Swimming laps, freestyle, fast', 9.8],
  ['elliptical', 'Elliptical trainer, moderate', 5.0],
  ['rowing', 'Rowing machine, moderate', 4.8],
  ['stairs', 'Stair climbing, slow pace', 4.0],
  ['jumprope', 'Jumping rope, moderate pace', 11.8],
  ['weightslight', 'Weight training, light to moderate', 3.5],
  ['weightshard', 'Weight training, vigorous', 6.0],
  ['calisthenics', 'Calisthenics, vigorous (push-ups, pull-ups, jumping jacks)', 8.0],
  ['aerobics', 'Aerobics class, general', 7.3],
  ['yoga', 'Yoga, hatha', 2.5],
  ['pilates', 'Pilates', 3.0],
  ['basketball', 'Basketball, game', 8.0],
  ['soccer', 'Soccer, casual', 7.0],
  ['tennis', 'Tennis, singles', 8.0],
  ['tennisdbl', 'Tennis, doubles', 6.0],
  ['golf', 'Golf, walking and carrying clubs', 4.3],
  ['garden', 'Gardening, general', 3.8],
  ['mow', 'Mowing lawn, walking with power mower', 5.5],
  ['clean', 'House cleaning, sweeping and general tidying', 3.3],
  ['snow', 'Shoveling snow by hand, moderate', 5.3],
  ['sit', 'Sitting quietly, watching TV', 1.3],
];

export const calc: CalcLogic = {
  neutralWhatIf: true,
  fields: [
    { id: 'activity', label: 'Activity', type: 'select', default: 'walk35', options: ACTIVITIES.map(([value, label, met]) => ({ value, label: `${label} · ${met} MET` })) },
    { id: 'duration', label: 'Duration', type: 'number', default: 30, min: 1, max: 1440, suffix: 'minutes' },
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
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const kg = us ? v.pounds * LB : v.kg;
    const act = ACTIVITIES.find((a) => a[0] === v.activity) ?? ACTIVITIES[2];
    const [, label, met] = act;
    const hours = v.duration / 60;
    const kcal = met * kg * hours;
    const perHour = met * kg;
    const net = Math.max(0, (met - 1) * kg * hours);
    const name = label.charAt(0).toLowerCase() + label.slice(1);
    return {
      primary: { label: 'Calories burned', value: `${num(kcal, 0)} calories`, sub: `${num(v.duration)} minutes at ${met} MET`, n: Math.round(kcal), fmt: 'num' },
      summary: `A ${us ? `${num(v.pounds, 1)} lb` : `${num(v.kg, 1)} kg`} person burns about ${num(kcal, 0)} calories in ${num(v.duration)} minutes of ${name}.`,
      items: [
        { label: 'Per hour', value: `${num(perHour, 0)} cal` },
        { label: 'Per minute', value: `${num(perHour / 60, 1)} cal` },
        { label: 'Above resting', value: `${num(net, 0)} cal`, hint: 'Extra calories compared with sitting still for the same time' },
        { label: 'MET value', value: `${met}`, hint: met < 3 ? 'Light intensity (under 3 MET)' : met < 6 ? 'Moderate intensity (3 to 5.9 MET)' : 'Vigorous intensity (6 MET or more)' },
        { label: 'Sessions to burn 3,500 calories', value: `${num(3500 / kcal, 1)}`, hint: 'Roughly the energy in 1 lb of body fat' },
      ],
      table: {
        title: `Calories burned by duration: ${label}`,
        columns: ['Duration', 'Calories', 'Above resting'],
        rows: [10, 15, 20, 30, 45, 60, 90, 120].map((m) => [`${m} minutes`, num((met * kg * m) / 60, 0), num(Math.max(0, ((met - 1) * kg * m) / 60), 0)]),
      },
      steps: [
        us ? `Weight = ${num(v.pounds, 1)} lb × 0.4536 = ${num(kg, 1)} kg` : `Weight = ${num(kg, 1)} kg`,
        `Time = ${num(v.duration)} minutes ÷ 60 = ${num(hours, 3)} hours`,
        `Calories = MET × weight (kg) × hours = ${met} × ${num(kg, 1)} × ${num(hours, 3)} = ${num(kcal, 0)}`,
      ],
      notes: ['MET values are averages for adults. Your actual burn depends on fitness, age, body composition, effort, terrain and temperature, and can differ by 20% or more.'],
    };
  },
  whatIf: [
    { label: '60 minutes', change: (v) => ({ ...v, duration: 60 }) },
    { label: 'Running at 6 mph instead', change: (v) => ({ ...v, activity: 'run6' }) },
    { label: 'Bicycling at 12 to 13.9 mph instead', change: (v) => ({ ...v, activity: 'bikemod' }) },
  ],
};

export const page: CalcPage = {
  slug: 'calories-burned-calculator',
  name: 'Calories Burned Calculator',
  category: 'health',
  title: 'Calories Burned Calculator: Walking, Running & 30+ More',
  description:
    'Free calories burned calculator. Pick from 36 activities with MET values from the Compendium of Physical Activities, then enter your weight and duration.',
  intro: 'Estimate the calories you burn walking, running, cycling, swimming, lifting and doing everyday chores, based on your weight and time.',
  aliases: ['calories burned walking', 'calories burned running', 'exercise calorie calculator', 'met calculator', 'calorie burn calculator', 'how many calories did i burn', 'activity calculator'],
  formula: 'Calories burned = MET × body weight (kg) × time (hours)\n\n1 MET ≈ 1 calorie per kg of body weight per hour, the energy cost of sitting quietly',
  sections: [
    {
      heading: 'How calories burned are calculated',
      html: `<p>The calculator uses metabolic equivalents, or METs. One MET is the energy you use sitting quietly, defined as about 1 calorie per kilogram of body weight per hour. An activity rated at 4 MET uses about four times that.</p>
<p>The MET values come from the Compendium of Physical Activities, a research reference first published in 1993 and updated in 2000, 2011 and 2024. It assigns a MET value to hundreds of specific activities based on measured oxygen use. This page uses values from the 2011 edition. Multiply the MET value by your weight in kilograms and the time in hours to get calories.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 170 lb person walks briskly at 3.5 mph for 30 minutes. Brisk walking is rated at 4.3 MET.</p>
<ol>
<li>Weight: 170 lb × 0.4536 = 77.1 kg.</li>
<li>Time: 30 minutes = 0.5 hours.</li>
<li>Calories: 4.3 × 77.1 × 0.5 = <strong>166 calories</strong>.</li>
</ol>
<p>Of that, about 39 calories would have been burned sitting still for the same half hour, so the walk adds roughly 127 calories.</p>`,
    },
    {
      heading: 'MET values for common activities',
      html: `<table><thead><tr><th>Activity</th><th>MET</th><th>Calories in 30 min at 170 lb</th></tr></thead><tbody>
<tr><td>Yoga, hatha</td><td>2.5</td><td>96</td></tr>
<tr><td>Walking, 3.0 mph</td><td>3.5</td><td>135</td></tr>
<tr><td>Walking, 3.5 mph</td><td>4.3</td><td>166</td></tr>
<tr><td>Swimming laps, light to moderate</td><td>5.8</td><td>224</td></tr>
<tr><td>Bicycling, 12 to 13.9 mph</td><td>8.0</td><td>308</td></tr>
<tr><td>Running, 6 mph</td><td>9.8</td><td>378</td></tr>
<tr><td>Jumping rope, moderate</td><td>11.8</td><td>455</td></tr>
</tbody></table>
<p>Public health guidelines group activities by intensity: light is under 3 MET, moderate is 3 to 5.9 MET and vigorous is 6 MET or more.</p>`,
    },
    {
      heading: 'How accurate is the estimate',
      html: `<p>MET values describe an average adult. The standard 1 MET baseline is based on a resting metabolism that fits a 154 lb (70 kg) man reasonably well. People who are older, carry more body fat, or are smaller tend to burn somewhat less than the formula predicts, and very fit people can work harder than the listed MET at the same speed.</p>
<p>The figure is the total burned during the activity, including what you would have used at rest. The “above resting” line removes that resting share, which is the fairer number to use when you add exercise to a daily calorie budget from the <a href="/calorie-calculator/">calorie calculator</a>. Fitness watches and gym machines use similar formulas with heart rate added, and they are also estimates.</p>`,
    },
  ],
  faqs: [
    { q: 'How many calories does walking a mile burn?', a: 'Roughly 90 to 100 calories for a 170 lb person. At 3.5 mph a mile takes about 17 minutes, and 4.3 MET × 77 kg × 0.286 hours is about 95 calories. Heavier people burn more.' },
    { q: 'How many calories do I burn running for 30 minutes?', a: 'At 6 mph (a 10-minute mile), a 170 lb person burns about 378 calories in 30 minutes, and a 130 lb person about 289.' },
    { q: 'What is a MET?', a: 'A metabolic equivalent. One MET is the energy used sitting quietly, about 1 calorie per kilogram of body weight per hour. Brisk walking is about 4.3 MET and running at 6 mph is 9.8 MET.' },
    { q: 'Does body weight change how many calories I burn?', a: 'Yes. Calories burned scale directly with weight, because moving a heavier body takes more energy. A 200 lb person burns about a third more than a 150 lb person doing the same activity for the same time.' },
    { q: 'How many calories do I need to burn to lose a pound?', a: 'About 3,500 calories is the usual estimate for 1 lb of body fat. That is a rough rule, and weight loss slows over time as the body adapts.' },
    { q: 'Are the calories shown on gym machines accurate?', a: 'They are estimates from similar formulas and often run high, especially if the machine does not know your weight. Treat any single figure as approximate.' },
  ],
  related: ['calorie-calculator', 'pace-calculator', 'target-heart-rate-calculator', 'bmr-calculator', 'macro-calculator', 'water-intake-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Ainsworth BE, et al. 2011 Compendium of Physical Activities: a second update of codes and MET values. Med Sci Sports Exerc, 2011', url: 'https://pubmed.ncbi.nlm.nih.gov/21681120/' },
    { label: 'Compendium of Physical Activities (current reference site)', url: 'https://pacompendium.com/' },
    { label: 'Physical Activity Guidelines for Americans, 2nd edition', url: 'https://odphp.health.gov/our-work/nutrition-physical-activity/physical-activity-guidelines' },
  ],
};
