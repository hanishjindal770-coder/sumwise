import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('weight');
export const page = converterPage('weight', {
  slug: 'weight-converter',
  name: 'Weight Converter',
  title: 'Weight Converter: Pounds, Kilograms, Ounces & Grams',
  description: 'Free weight converter for pounds, ounces, kilograms, grams, stone and tons. Exact conversion factors with the working shown for every result.',
  intro: 'Convert between pounds, ounces, kilograms, grams, stone and tons. The result appears in every unit at once.',
  aliases: ['mass converter', 'lbs to kg', 'kg to lbs', 'oz to grams', 'grams to ounces', 'stone to pounds'],
  popular: true,
  about: [
    {
      heading: 'How weight conversion works',
      html: `<p>The pound is defined as exactly <strong>0.45359237 kilograms</strong>, and an ounce is one sixteenth of a pound, 28.349523125 grams. Going the other way, one kilogram is about 2.20462 pounds.</p>
<p>For a quick estimate, double the kilograms and add 10% to get pounds: 70 kg is roughly 140 + 14 = 154 lb (the exact figure is 154.32 lb). To go from pounds to kilograms, halve the pounds and take off 10%.</p>`,
    },
    {
      heading: 'Tons, stone and other units',
      html: `<ul>
<li>A <strong>US ton</strong> (short ton) is 2,000 pounds. A <strong>metric ton</strong> (tonne) is 1,000 kilograms, about 2,204.6 pounds. The British long ton is 2,240 pounds.</li>
<li>A <strong>stone</strong> is 14 pounds and is used for body weight in the UK and Ireland.</li>
<li>These are avoirdupois ounces. Gold and silver are weighed in troy ounces, which are heavier at 31.1035 grams.</li>
<li>Fluid ounces measure volume, not weight. Use the <a href="/volume-converter/">volume converter</a> for those.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How many pounds are in a kilogram?', a: 'One kilogram is about 2.20462 pounds. To convert kilograms to pounds, multiply by 2.20462.' },
    { q: 'How many grams are in an ounce?', a: 'One ounce is about 28.35 grams. One pound, 16 ounces, is about 453.59 grams.' },
    { q: 'How many ounces are in a pound?', a: 'There are 16 ounces in a pound.' },
    { q: 'How many pounds are in a ton?', a: 'A US ton is 2,000 pounds. A metric ton is 1,000 kilograms, which is about 2,204.6 pounds.' },
    { q: 'What is the difference between mass and weight?', a: 'Mass is the amount of matter in an object and does not change with location. Weight is the force of gravity on that mass. In everyday use on Earth the two are treated as the same, and that is how this converter works.' },
  ],
  related: ['length-converter', 'cooking-converter', 'volume-converter', 'bmi-calculator', 'temperature-converter'],
});
