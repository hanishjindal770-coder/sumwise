import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const ZONES: [number, number, string][] = [
  [50, 60, 'Very light: warm-up, recovery'],
  [60, 70, 'Light: easy aerobic work'],
  [70, 80, 'Moderate to hard: aerobic fitness'],
  [80, 90, 'Hard: tempo and threshold efforts'],
  [90, 100, 'Maximum: short intervals'],
];

export const calc: CalcLogic = {
  fields: [
    { id: 'age', label: 'Age', type: 'number', default: 35, min: 10, max: 100, suffix: 'years', half: true },
    { id: 'resting', label: 'Resting heart rate', type: 'number', default: 65, min: 30, max: 120, suffix: 'bpm', half: true, help: 'Count your pulse for 60 seconds after waking, before getting up.' },
    {
      id: 'maxformula',
      label: 'Maximum heart rate formula',
      type: 'select',
      default: 'fox',
      options: [
        { value: 'fox', label: '220 − age (traditional)' },
        { value: 'tanaka', label: 'Tanaka: 208 − 0.7 × age' },
      ],
    },
    {
      id: 'method',
      label: 'Target zone method',
      type: 'select',
      segmented: true,
      default: 'karvonen',
      options: [
        { value: 'karvonen', label: 'Karvonen (uses resting HR)' },
        { value: 'percent', label: 'Percent of maximum' },
      ],
    },
  ],
  compute(v: Values) {
    const fox = 220 - v.age;
    const tanaka = 208 - 0.7 * v.age;
    const max = v.maxformula === 'tanaka' ? tanaka : fox;
    const rest = v.resting;
    const reserve = max - rest;
    if (reserve <= 0) return { error: 'The resting heart rate is at or above the estimated maximum for that age. Check both numbers.' };
    const karv = (p: number) => rest + (p / 100) * reserve;
    const pmax = (p: number) => (p / 100) * max;
    const useK = v.method === 'karvonen';
    const f = useK ? karv : pmax;
    const r = (fn: (p: number) => number, a: number, b: number) => `${num(fn(a), 0)} to ${num(fn(b), 0)} bpm`;
    const maxText = v.maxformula === 'tanaka' ? `208 − 0.7 × ${num(v.age)} = ${num(max, 1)}` : `220 − ${num(v.age)} = ${num(max, 0)}`;
    return {
      primary: {
        label: 'Target heart rate zone (50% to 85%)',
        value: r(f, 50, 85),
        sub: useK ? 'Karvonen method (heart rate reserve)' : 'Percent of maximum heart rate',
        n: Math.round(f(85)),
        fmt: 'num',
      },
      summary: `With an estimated maximum of ${num(max, 0)} bpm, moderate exercise is about ${r(f, 50, 70).replace(' bpm', '')} beats per minute and vigorous exercise about ${r(f, 70, 85).replace(' bpm', '')}.`,
      items: [
        { label: 'Moderate intensity (50% to 70%)', value: r(f, 50, 70) },
        { label: 'Vigorous intensity (70% to 85%)', value: r(f, 70, 85) },
        { label: 'Maximum heart rate, 220 − age', value: `${num(fox, 0)} bpm` },
        { label: 'Maximum heart rate, Tanaka', value: `${num(tanaka, 0)} bpm`, hint: '208 − 0.7 × age' },
        { label: 'Heart rate reserve', value: `${num(reserve, 0)} bpm`, hint: 'Maximum minus resting heart rate' },
        { label: '10-second pulse count at 70%', value: `${num(f(70) / 6, 0)} beats` },
      ],
      table: {
        title: 'Heart rate training zones',
        columns: ['Intensity', 'Karvonen (bpm)', 'Percent of max (bpm)', 'Typical use'],
        rows: ZONES.map(([a, b, use]) => [`${a}% to ${b}%`, `${num(karv(a), 0)} to ${num(karv(b), 0)}`, `${num(pmax(a), 0)} to ${num(pmax(b), 0)}`, use]),
        note: 'Karvonen zones are percentages of heart rate reserve added to resting heart rate, so they run higher than straight percentages of maximum.',
      },
      steps: useK
        ? [
            `Maximum heart rate = ${maxText} bpm`,
            `Heart rate reserve = maximum − resting = ${num(max, 1)} − ${num(rest)} = ${num(reserve, 1)} bpm`,
            `50% target = ${num(rest)} + 0.50 × ${num(reserve, 1)} = ${num(karv(50), 0)} bpm`,
            `85% target = ${num(rest)} + 0.85 × ${num(reserve, 1)} = ${num(karv(85), 0)} bpm`,
          ]
        : [`Maximum heart rate = ${maxText} bpm`, `50% target = 0.50 × ${num(max, 1)} = ${num(pmax(50), 0)} bpm`, `85% target = 0.85 × ${num(max, 1)} = ${num(pmax(85), 0)} bpm`],
      notes: [
        'Age-based formulas estimate the average. An individual’s true maximum heart rate can be 10 to 12 beats a minute higher or lower.',
        'Beta blockers and some other medicines lower heart rate. If you take them or have a heart condition, ask your doctor what target to use.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'target-heart-rate-calculator',
  name: 'Target Heart Rate Calculator',
  category: 'health',
  title: 'Target Heart Rate Calculator: Training Zones by Age',
  description:
    'Free target heart rate calculator. Get your maximum heart rate and training zones by the Karvonen method or percent of max, from your age and resting pulse.',
  intro: 'Find your estimated maximum heart rate and the heart rate zones for moderate and vigorous exercise.',
  aliases: ['heart rate zone calculator', 'max heart rate calculator', 'karvonen formula', 'zone 2 heart rate', 'fat burning heart rate', 'heart rate reserve', 'training zones'],
  formula:
    'Maximum heart rate\n  Traditional:  HRmax = 220 − age\n  Tanaka:       HRmax = 208 − 0.7 × age\n\nKarvonen method\n  Target = resting HR + intensity % × (HRmax − resting HR)\n\nPercent of maximum\n  Target = intensity % × HRmax',
  sections: [
    {
      heading: 'How the calculator works',
      html: `<p>The calculator first estimates your maximum heart rate from your age, then works out target ranges in one of two ways.</p>
<ul>
<li><strong>Percent of maximum.</strong> The target is a straight percentage of maximum heart rate. This is the approach in the American Heart Association’s chart: 50% to 70% of maximum for moderate activity and 70% to 85% for vigorous activity.</li>
<li><strong>Karvonen method.</strong> Published by Martti Karvonen in 1957. It applies the percentage to your heart rate reserve, the gap between resting and maximum heart rate, and then adds resting heart rate back. Because it uses your resting pulse, it adjusts for fitness: two people of the same age with different resting rates get different targets.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 35-year-old with a resting heart rate of 65 bpm, using 220 − age:</p>
<ol>
<li>Maximum heart rate = 220 − 35 = 185 bpm.</li>
<li>Heart rate reserve = 185 − 65 = 120 bpm.</li>
<li>Karvonen 50% = 65 + 0.50 × 120 = <strong>125 bpm</strong>.</li>
<li>Karvonen 85% = 65 + 0.85 × 120 = <strong>167 bpm</strong>.</li>
</ol>
<p>By straight percent of maximum, the same range is 93 to 157 bpm. The Tanaka formula puts this person’s maximum at 208 − 0.7 × 35 = 183.5 bpm.</p>`,
    },
    {
      heading: 'Two formulas for maximum heart rate',
      html: `<p>The familiar <strong>220 − age</strong> rule dates from around 1970 and was drawn from a loose collection of earlier data, not a dedicated study. In 2001 Hirofumi Tanaka and colleagues pooled 351 studies covering more than 18,000 people and proposed <strong>208 − 0.7 × age</strong>. The two agree at age 40. Below 40 the Tanaka formula gives a lower maximum, and above 40 a higher one, which matters most for older adults: at 70 it gives 159 bpm against 150.</p>
<p>Both are averages. The only way to know your own maximum is a supervised exercise test.</p>`,
    },
    {
      heading: 'Using your zones',
      html: `<p>US physical activity guidelines recommend at least 150 minutes of moderate-intensity or 75 minutes of vigorous-intensity aerobic activity a week for adults. Heart rate is one way to judge intensity. A simple cross-check is the talk test: at moderate intensity you can talk but not sing, and at vigorous intensity you can say only a few words before pausing for breath.</p>
<p>To check your pulse without a monitor, count the beats at your wrist for 10 seconds and multiply by 6. If you are new to exercise, start near the bottom of the range and build up. Chest pain, dizziness or unusual shortness of breath are reasons to stop and seek medical attention.</p>`,
    },
  ],
  faqs: [
    { q: 'What is my target heart rate?', a: 'The American Heart Association gives 50% to 70% of maximum heart rate for moderate exercise and 70% to 85% for vigorous exercise. For a 40-year-old with a maximum of 180 bpm, that is 90 to 126 and 126 to 153 bpm.' },
    { q: 'How do I calculate my maximum heart rate?', a: 'Subtract your age from 220 for the traditional estimate, or use the Tanaka formula, 208 − 0.7 × age. A 50-year-old gets 170 bpm from the first and 173 bpm from the second.' },
    { q: 'What is the Karvonen formula?', a: 'Target heart rate = resting heart rate + intensity × (maximum heart rate − resting heart rate). It bases the target on heart rate reserve, so it accounts for your resting pulse.' },
    { q: 'What is a normal resting heart rate?', a: 'For adults, 60 to 100 beats per minute is considered normal. Well-trained endurance athletes can have resting rates closer to 40.' },
    { q: 'What heart rate is zone 2?', a: 'In the common five-zone model, zone 2 is 60% to 70% of maximum heart rate. The zones table shows that range in beats per minute for your age.' },
    { q: 'Is it dangerous to exceed my maximum heart rate?', a: 'The formula result is an estimate, so healthy people often see higher readings during hard efforts. Anyone with heart disease or symptoms such as chest pain should follow limits set by their doctor.' },
  ],
  related: ['calories-burned-calculator', 'pace-calculator', 'bmr-calculator', 'calorie-calculator', 'bmi-calculator', 'one-rep-max-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'American Heart Association: Target Heart Rates Chart', url: 'https://www.heart.org/en/healthy-living/fitness/fitness-basics/target-heart-rates' },
    { label: 'Tanaka H, Monahan KD, Seals DR. Age-predicted maximal heart rate revisited. J Am Coll Cardiol, 2001', url: 'https://pubmed.ncbi.nlm.nih.gov/11153730/' },
    { label: 'CDC: Measuring physical activity intensity', url: 'https://www.cdc.gov/physical-activity-basics/measuring/index.html' },
    { label: 'Physical Activity Guidelines for Americans, 2nd edition', url: 'https://odphp.health.gov/our-work/nutrition-physical-activity/physical-activity-guidelines' },
  ],
};
