import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const LB = 0.45359237;
const OZ_ML = 29.5735;

const CLIMATE: Record<string, { add: number; name: string }> = {
  temperate: { add: 0, name: 'a temperate climate' },
  hot: { add: 16, name: 'hot or humid weather' },
  cold: { add: 0, name: 'a cold climate' },
  altitude: { add: 16, name: 'high altitude' },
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
        { value: 'us', label: 'US (lb, oz)' },
        { value: 'metric', label: 'Metric (kg, liters)' },
      ],
    },
    { id: 'pounds', label: 'Weight', type: 'number', default: 170, min: 50, max: 700, suffix: 'lb', showIf: { units: 'us' } },
    { id: 'kg', label: 'Weight', type: 'number', default: 77, min: 25, max: 320, suffix: 'kg', showIf: { units: 'metric' } },
    { id: 'exercise', label: 'Exercise per day', type: 'number', default: 30, min: 0, max: 600, suffix: 'minutes', optional: true, help: 'Time spent on activity that makes you sweat.' },
    {
      id: 'climate',
      label: 'Climate',
      type: 'select',
      default: 'temperate',
      options: [
        { value: 'temperate', label: 'Temperate or indoors' },
        { value: 'hot', label: 'Hot or humid' },
        { value: 'cold', label: 'Cold' },
        { value: 'altitude', label: 'High altitude (above 8,000 ft)' },
      ],
    },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const lb = us ? v.pounds : v.kg / LB;
    const base = lb * 0.5;
    const ex = (v.exercise / 30) * 12;
    const cl = CLIMATE[v.climate] ?? CLIMATE.temperate;
    const oz = base + ex + cl.add;
    const liters = (oz * OZ_ML) / 1000;
    const cups = oz / 8;
    const bottles = oz / 16.9;
    const vol = (o: number) => (us ? `${num(o, 0)} oz` : `${num((o * OZ_ML) / 1000, 2)} L`);
    return {
      primary: {
        label: 'Estimated daily water intake',
        value: us ? `${num(oz, 0)} oz` : `${num(liters, 1)} liters`,
        sub: us ? `${num(liters, 1)} liters, or about ${num(cups, 0)} cups` : `${num(oz, 0)} US fl oz, or about ${num(cups, 0)} cups`,
        n: us ? Math.round(oz) : Math.round(liters * 10) / 10,
        fmt: 'num',
      },
      summary: `A rule-of-thumb estimate for your weight, ${num(v.exercise)} minutes of exercise and ${cl.name} is about ${num(oz, 0)} oz (${num(liters, 1)} liters) of fluid a day from all drinks.`,
      items: [
        { label: 'In cups (8 oz)', value: `${num(cups, 1)} cups` },
        { label: 'In 16.9 oz (500 mL) bottles', value: `${num(bottles, 1)} bottles` },
        { label: 'Base amount from weight', value: vol(base), hint: 'Half an ounce per pound of body weight' },
        { label: 'Added for exercise', value: vol(ex), hint: '12 oz per 30 minutes' },
        { label: 'Added for climate', value: vol(cl.add), hint: v.climate === 'hot' || v.climate === 'altitude' ? 'An allowance of 16 oz for extra fluid loss' : 'No adjustment' },
        { label: 'National Academies adequate intake', value: 'Men 125 oz (3.7 L), women 91 oz (2.7 L)', hint: 'Total water a day from all drinks and food' },
      ],
      chart: {
        type: 'bars',
        bars: [
          { label: 'Your estimate', value: Math.round(oz), display: `${num(oz, 0)} oz` },
          { label: 'Men, drinks only', value: 101, display: '101 oz (3.0 L)' },
          { label: 'Women, drinks only', value: 74, display: '74 oz (2.2 L)' },
        ],
      },
      chartTitle: 'Your estimate next to the National Academies figures for beverages',
      steps: [
        us ? `Base = ${num(lb, 1)} lb × 0.5 oz = ${num(base, 1)} oz` : `Weight = ${num(v.kg, 1)} kg = ${num(lb, 1)} lb; base = ${num(lb, 1)} × 0.5 oz = ${num(base, 1)} oz`,
        `Exercise = ${num(v.exercise)} min ÷ 30 × 12 oz = ${num(ex, 1)} oz`,
        `Climate allowance = ${num(cl.add)} oz`,
        `Total = ${num(base, 1)} + ${num(ex, 1)} + ${num(cl.add)} = ${num(oz, 0)} oz = ${num(liters, 2)} liters`,
      ],
      notes: [
        'This is a rule of thumb, not a medical requirement. There is no official daily water target based on body weight.',
        'Food supplies roughly 20% of the water most people take in, and all beverages count, not only plain water.',
        'People with heart, kidney or liver conditions, and anyone told to limit fluids, should follow their doctor’s guidance instead.',
      ],
    };
  },
  whatIf: [
    { label: 'No exercise', change: (v) => ({ ...v, exercise: 0 }) },
    { label: '60 minutes of exercise', change: (v) => ({ ...v, exercise: 60 }) },
    { label: 'Hot or humid weather', change: (v) => ({ ...v, climate: 'hot' }) },
  ],
};

export const page: CalcPage = {
  slug: 'water-intake-calculator',
  name: 'Water Intake Calculator',
  category: 'health',
  title: 'Water Intake Calculator: How Much Water to Drink a Day',
  description:
    'Free water intake calculator. Estimate daily water in ounces, liters and cups from your weight, exercise and climate, with the National Academies figures.',
  intro: 'Get a rule-of-thumb estimate of how much fluid to drink each day, based on your weight, exercise and climate.',
  aliases: ['how much water should i drink', 'daily water intake', 'hydration calculator', 'water per day', 'ounces of water a day'],
  formula:
    'Daily fluid (oz) = body weight (lb) × 0.5\n                  + 12 oz for every 30 minutes of exercise\n                  + 16 oz in hot or humid weather or at high altitude\n\n1 US fl oz = 29.57 mL · 1 cup = 8 oz',
  sections: [
    {
      heading: 'What this estimate is, and is not',
      html: `<p>There is no official formula that turns body weight into a daily water requirement. This calculator uses a widely repeated rule of thumb: half an ounce of fluid per pound of body weight, plus extra for exercise and heat. It gives a sensible starting figure, and that is all it claims to do.</p>
<p>The closest thing to an official number comes from the National Academies of Sciences, Engineering, and Medicine. In 2004 the panel set an <strong>adequate intake of total water</strong> at about 3.7 liters (125 oz) a day for men and 2.7 liters (91 oz) for women aged 19 and over. That total includes water from food and from every beverage. The panel estimated that drinks supply about 3.0 liters (13 cups) for men and 2.2 liters (9 cups) for women. It also concluded that most healthy people meet their needs by letting thirst guide them.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 170 lb person who exercises 30 minutes a day in a temperate climate:</p>
<ul>
<li>Base: 170 × 0.5 = 85 oz</li>
<li>Exercise: 30 ÷ 30 × 12 = 12 oz</li>
<li>Climate: 0 oz</li>
</ul>
<p>Total: <strong>97 oz</strong>, which is about 2.9 liters or 12 cups. That sits close to the National Academies beverage figure for men of 101 oz.</p>`,
    },
    {
      heading: 'What changes how much you need',
      html: `<ul>
<li><strong>Exercise and sweat.</strong> Sweat rates vary widely between people. Weighing yourself before and after a long workout shows your own loss: each pound lost is about 16 oz of fluid.</li>
<li><strong>Heat, humidity and altitude.</strong> All increase water loss through sweat and breathing.</li>
<li><strong>Pregnancy and breastfeeding.</strong> The National Academies adequate intake rises to 3.0 liters a day in pregnancy and 3.8 liters while breastfeeding, counting all sources.</li>
<li><strong>Illness.</strong> Fever, vomiting and diarrhea raise fluid needs.</li>
<li><strong>Diet.</strong> Fruit, vegetables and soups contribute water. Coffee and tea count toward the total as well.</li>
</ul>`,
    },
    {
      heading: 'Checking your hydration',
      html: `<p>Thirst and urine color are practical guides. Pale yellow urine generally means you are drinking enough. Dark yellow urine and going many hours without urinating suggest you need more.</p>
<p>It is possible to drink too much. Taking in far more water than you lose, especially during long endurance events, can dilute sodium in the blood, a dangerous condition called hyponatremia. More is not always better.</p>`,
    },
  ],
  faqs: [
    { q: 'How much water should I drink a day?', a: 'The National Academies set an adequate intake of total water at about 3.7 liters (125 oz) a day for men and 2.7 liters (91 oz) for women, counting food and all drinks. Individual needs vary with size, activity and climate.' },
    { q: 'Is the 8 glasses a day rule true?', a: 'Eight 8-ounce glasses, 64 oz, is a reasonable round number but has no specific scientific basis. Many people need more and some need less, and food and other drinks count toward the total.' },
    { q: 'How many ounces of water should I drink based on my weight?', a: 'A common rule of thumb is half your body weight in pounds, in ounces. At 160 lb that is 80 oz. It is an informal estimate, not an official guideline.' },
    { q: 'Does coffee count toward water intake?', a: 'Yes. The National Academies report found that caffeinated drinks contribute to daily total water intake much as non-caffeinated drinks do.' },
    { q: 'How much extra water do I need when I exercise?', a: 'This calculator adds 12 oz for every 30 minutes. For long or intense sessions, replacing about 16 oz for each pound of body weight lost during the workout is a more personal measure.' },
    { q: 'Can you drink too much water?', a: 'Yes. Drinking far more than you lose can lower blood sodium to dangerous levels (hyponatremia). It is rare and mostly seen in endurance events.' },
  ],
  related: ['calorie-calculator', 'calories-burned-calculator', 'bmi-calculator', 'protein-calculator', 'macro-calculator', 'pace-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'National Academies: Dietary Reference Intakes for Water, Potassium, Sodium, Chloride, and Sulfate (2005)', url: 'https://nap.nationalacademies.org/catalog/10925/dietary-reference-intakes-for-water-potassium-sodium-chloride-and-sulfate' },
    { label: 'CDC: About water and healthier drinks', url: 'https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html' },
  ],
};
