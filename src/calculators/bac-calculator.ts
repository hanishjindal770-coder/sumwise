import type { CalcLogic, CalcPage, Tone, Values } from '../lib/types';
import { fixed, num } from '../lib/format';

const LB = 0.45359237;
const GRAMS_PER_DRINK = 14; // US standard drink (NIAAA)
const ELIMINATION = 0.015; // % BAC per hour, a commonly used average

function hm(hours: number): string {
  const total = Math.ceil(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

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
        { value: 'us', label: 'US (lb)' },
        { value: 'metric', label: 'Metric (kg)' },
      ],
    },
    { id: 'pounds', label: 'Body weight', type: 'number', default: 180, min: 70, max: 600, suffix: 'lb', showIf: { units: 'us' } },
    { id: 'kg', label: 'Body weight', type: 'number', default: 82, min: 32, max: 270, suffix: 'kg', showIf: { units: 'metric' } },
    { id: 'drinks', label: 'Standard drinks', type: 'number', default: 3, min: 0, max: 30, suffix: 'drinks', half: true, help: 'One drink = 12 oz beer (5%), 5 oz wine (12%) or 1.5 oz liquor (80 proof).' },
    { id: 'hours', label: 'Hours since first drink', type: 'number', default: 2, min: 0, max: 48, suffix: 'hours', half: true, optional: true },
  ],
  compute(v: Values) {
    const us = v.units === 'us';
    const male = v.sex === 'male';
    const kg = us ? v.pounds * LB : v.kg;
    const r = male ? 0.68 : 0.55;
    const grams = v.drinks * GRAMS_PER_DRINK;
    const peak = (grams / (kg * 1000 * r)) * 100;
    const bac = Math.max(0, peak - ELIMINATION * v.hours);
    const toZero = bac / ELIMINATION;
    const to08 = bac > 0.08 ? (bac - 0.08) / ELIMINATION : 0;
    const tone: Tone = bac >= 0.08 ? 'bad' : bac > 0 ? 'warn' : 'neutral';
    const level =
      bac >= 0.08
        ? 'At or above 0.08%, the legal limit for drivers 21 and older in most US states'
        : bac >= 0.05
          ? 'Below 0.08% but at a level where driving is measurably impaired'
          : bac > 0
            ? 'Below 0.08%, but impairment begins with the first drink'
            : 'Estimated at zero';
    const rows: string[][] = [];
    for (let h = 0; h <= 16; h++) {
      const b = Math.max(0, bac - ELIMINATION * h);
      rows.push([h === 0 ? 'Now' : `In ${h} ${h === 1 ? 'hour' : 'hours'}`, `${fixed(b, 3)}%`, b >= 0.08 ? 'At or over 0.08%' : b > 0 ? 'Alcohol still present' : 'Estimated zero']);
      if (b === 0) break;
    }
    return {
      primary: { label: 'Estimated blood alcohol content', value: `${fixed(bac, 3)}%`, sub: 'Estimate only. Never use it to decide whether to drive.', tone },
      summary: `${level}. This is a rough average and your real BAC may be higher.`,
      chart: {
        type: 'gauge',
        min: 0,
        max: 0.2,
        value: Math.min(bac, 0.2),
        bands: [
          { to: 0.05, label: 'Impairment begins', tone: 'neutral' },
          { to: 0.08, label: 'Impaired', tone: 'warn' },
          { to: 0.2, label: '0.08% and over', tone: 'bad' },
        ],
      },
      items: [
        { label: 'Alcohol consumed', value: `${num(grams, 0)} g`, hint: `${num(v.drinks, 1)} standard drinks × 14 g, or ${num(v.drinks * 0.6, 1)} fl oz of pure alcohol` },
        { label: 'BAC before elimination', value: `${fixed(peak, 3)}%`, hint: 'If all the alcohol were absorbed at once' },
        { label: 'Removed so far', value: `${fixed(Math.min(peak, ELIMINATION * v.hours), 3)}%`, hint: '0.015% per hour' },
        { label: 'Estimated time until 0.00%', value: bac > 0 ? hm(toZero) : 'Already at zero' },
        { label: 'Estimated time until below 0.08%', value: bac > 0.08 ? hm(to08) : 'Already below 0.08%', hint: 'Being below 0.08% does not mean it is safe or legal to drive' },
      ],
      table: {
        title: 'Estimated BAC over the coming hours',
        columns: ['Time', 'Estimated BAC', 'Status'],
        rows,
        note: 'Assumes no more drinks and an average elimination rate of 0.015% per hour. Individual rates range from about 0.010% to 0.020% per hour.',
      },
      steps: [
        `Alcohol = ${num(v.drinks, 1)} drinks × 14 g = ${num(grams, 0)} g`,
        `Body weight = ${us ? `${num(v.pounds, 1)} lb = ` : ''}${num(kg, 1)} kg = ${num(kg * 1000, 0)} g; Widmark factor r = ${r} (${male ? 'men' : 'women'})`,
        `BAC before elimination = ${num(grams, 0)} ÷ (${num(kg * 1000, 0)} × ${r}) × 100 = ${fixed(peak, 3)}%`,
        `Minus elimination: ${fixed(peak, 3)} − 0.015 × ${num(v.hours, 2)} hours = ${fixed(bac, 3)}%`,
      ],
      notes: [
        ...(bac >= 0.3 ? ['An estimate this high is in the range of life-threatening alcohol poisoning. If someone has drunk this much and is confused, vomiting, breathing slowly or cannot be woken, call 911.'] : []),
        'Never use this estimate to decide whether you can drive. If you have been drinking, do not drive. Use a designated driver, a taxi or a rideshare.',
        'Real BAC depends on food, drink strength, pour size, medicines, health and genetics, and can be well above this figure. Only a calibrated breath or blood test measures it.',
        'Driving at 0.08% or higher is illegal for drivers 21 and older in every state; Utah’s limit is 0.05%. Lower limits apply to commercial drivers (0.04%) and to drivers under 21. You can be arrested for impaired driving below these limits.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'bac-calculator',
  name: 'BAC Calculator',
  category: 'health',
  title: 'BAC Calculator: Estimate Blood Alcohol Content (Widmark)',
  description:
    'Free BAC calculator using the Widmark formula. Estimate blood alcohol content from drinks, weight, sex and time. An estimate only; never use it to decide to drive.',
  intro: 'Estimate blood alcohol content from the number of drinks, body weight, sex and time. This is an educational estimate and must never be used to decide whether to drive.',
  aliases: ['blood alcohol calculator', 'blood alcohol content', 'alcohol calculator', 'widmark formula', 'drunk calculator', 'bac estimate', 'how long until sober'],
  formula:
    'Widmark formula\n\nBAC % = alcohol (g) ÷ (body weight (g) × r) × 100 − 0.015 × hours\n\nr = 0.68 for men, 0.55 for women\nAlcohol (g) = standard drinks × 14',
  sections: [
    {
      heading: 'Read this first',
      html: `<p><strong>Do not use this calculator to decide whether you are fit to drive.</strong> It gives a population-average estimate, and your actual blood alcohol content can be much higher. Impairment starts well below the legal limit. If you have had anything to drink, the safe choice is not to drive.</p>
<p>In the United States it is illegal for drivers aged 21 and over to drive with a BAC of 0.08% or higher. Utah sets the limit at 0.05%. Commercial drivers are held to 0.04%, and every state has zero-tolerance laws for drivers under 21, with limits of 0.02% or lower. Police can also charge a driver who is impaired at a lower reading.</p>`,
    },
    {
      heading: 'How the Widmark formula works',
      html: `<p>Swedish chemist Erik Widmark published the method in the 1930s, and it is still the basis of most forensic BAC estimates. It divides the mass of alcohol consumed by the mass of body water available to dilute it. The factor <em>r</em> stands for the share of body weight that alcohol spreads through, on average 0.68 for men and 0.55 for women. The result is then reduced by the amount the liver has cleared, about 0.015 percentage points an hour.</p>
<p>A US standard drink contains 0.6 fluid ounces, or 14 grams, of pure alcohol. That is the amount in 12 oz of regular beer at 5%, 5 oz of wine at 12%, or 1.5 oz of 80-proof spirits. Many real drinks are larger or stronger: a pint of 7% craft beer is close to two standard drinks.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 180 lb man has 3 standard drinks over 2 hours.</p>
<ol>
<li>Alcohol: 3 × 14 = 42 g.</li>
<li>Body weight: 180 lb = 81.6 kg = 81,647 g.</li>
<li>Before elimination: 42 ÷ (81,647 × 0.68) × 100 = 0.076%.</li>
<li>After 2 hours: 0.076 − 0.015 × 2 = <strong>0.046%</strong>.</li>
</ol>
<p>A 140 lb woman with the same drinks and timing comes out at about 0.090%.</p>`,
    },
    {
      heading: 'Why your real BAC may differ',
      html: `<ul>
<li><strong>Absorption.</strong> The formula treats all the alcohol as absorbed at once. Drinking on an empty stomach produces a faster, higher peak than drinking with a meal.</li>
<li><strong>Body composition.</strong> The <em>r</em> factor varies with body fat and water. Two people of the same weight and sex can differ noticeably.</li>
<li><strong>Elimination rate.</strong> The 0.015% per hour figure is an average. Measured rates range from roughly 0.010% to 0.020% per hour or more.</li>
<li><strong>Drink size.</strong> Home pours, cocktails and strong beers often contain more than one standard drink each.</li>
<li><strong>Medicines and health.</strong> Many medicines interact with alcohol and increase impairment at the same BAC.</li>
</ul>
<p>Coffee, cold showers and food after drinking do not lower BAC. Only time does.</p>`,
    },
    {
      heading: 'Effects at different levels',
      html: `<table><thead><tr><th>BAC</th><th>Typical effects on driving (NHTSA)</th></tr></thead><tbody>
<tr><td>0.02%</td><td>Decline in visual function and in the ability to do two tasks at once</td></tr>
<tr><td>0.05%</td><td>Reduced coordination, harder to steer, slower response to emergencies</td></tr>
<tr><td>0.08%</td><td>Poor concentration and speed control, impaired perception and short-term memory</td></tr>
<tr><td>0.10%</td><td>Clear loss of reaction time and control, trouble staying in lane and braking</td></tr>
<tr><td>0.15%</td><td>Substantial impairment of vehicle control, attention and processing</td></tr>
</tbody></table>
<p>If someone is confused, vomiting, breathing slowly or cannot be woken after drinking, call 911. Those are signs of alcohol poisoning.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the legal BAC limit in the US?', a: 'It is 0.08% for drivers 21 and older in every state except Utah, where it is 0.05%. The limit is 0.04% for commercial drivers, and drivers under 21 face zero-tolerance limits of 0.02% or lower.' },
    { q: 'How many drinks does it take to reach 0.08%?', a: 'There is no safe number to rely on. By the Widmark average, 4 standard drinks in 2 hours puts a 180 lb man at about 0.07% and 5 drinks at about 0.10%, while 3 drinks puts a 140 lb woman at about 0.09%. Individual results vary widely.' },
    { q: 'How long does it take for alcohol to leave your system?', a: 'BAC falls by about 0.015 percentage points an hour on average. From 0.08% that is more than 5 hours to reach zero. Nothing speeds this up.' },
    { q: 'Can I use this calculator to see if I can drive?', a: 'No. It is an estimate with a wide margin of error, and impairment begins below the legal limit. If you have been drinking, arrange another way home.' },
    { q: 'What counts as one standard drink?', a: 'In the US, 14 grams of pure alcohol: 12 oz of 5% beer, 5 oz of 12% wine or 1.5 oz of 40% (80-proof) spirits.' },
    { q: 'Why is the estimate different for men and women?', a: 'Women have, on average, less body water per pound than men, so the same amount of alcohol is more concentrated. The Widmark factor is 0.55 for women and 0.68 for men.' },
  ],
  related: ['calorie-calculator', 'water-intake-calculator', 'bmi-calculator', 'calories-burned-calculator', 'sleep-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'NIAAA: What is a standard drink?', url: 'https://www.niaaa.nih.gov/alcohols-effects-health/what-standard-drink' },
    { label: 'NHTSA: Drunk driving (legal limits and effects of BAC)', url: 'https://www.nhtsa.gov/risky-driving/drunk-driving' },
    { label: 'CDC: Alcohol use and your health', url: 'https://www.cdc.gov/alcohol/about-alcohol-use/index.html' },
  ],
};
