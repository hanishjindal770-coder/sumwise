import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('volume');
export const page = converterPage('volume', {
  slug: 'volume-converter',
  name: 'Volume Converter',
  title: 'Volume Converter: Gallons, Liters, Cups, Ounces & mL',
  description: 'Free volume converter for US gallons, quarts, pints, cups, fluid ounces, tablespoons, teaspoons, liters, milliliters and cubic feet, with exact factors.',
  intro: 'Convert between US liquid measures and metric volumes, from teaspoons to cubic yards.',
  aliases: ['liquid converter', 'gallons to liters', 'cups to ml', 'oz to ml', 'liters to gallons', 'fluid ounces', 'capacity'],
  about: [
    {
      heading: 'US liquid measures',
      html: `<p>US liquid units stack in simple steps: 3 teaspoons make a tablespoon, 2 tablespoons make a fluid ounce, 8 fluid ounces make a cup, 2 cups make a pint, 2 pints make a quart and 4 quarts make a gallon. A US gallon is defined as exactly 231 cubic inches, which is <strong>3.785411784 liters</strong>.</p>
<p>A liter is slightly more than a US quart (1.057 quarts), and a US cup is about 237 mL. Nutrition labels in the US round the cup to 240 mL.</p>`,
    },
    {
      heading: 'US and imperial units are different',
      html: `<p>The UK, Canada and other countries that used imperial units have a larger gallon: 4.546 liters against 3.785 for the US gallon. An imperial pint is 20 imperial fluid ounces (568 mL), while a US pint is 16 US fluid ounces (473 mL). This converter uses US units. If you are following a British recipe or comparing fuel economy figures from the UK, the numbers will not match US measures.</p>`,
    },
  ],
  faqs: [
    { q: 'How many liters are in a gallon?', a: 'A US gallon is 3.785 liters. An imperial (UK) gallon is 4.546 liters.' },
    { q: 'How many cups are in a gallon?', a: 'There are 16 US cups in a US gallon: 4 quarts × 2 pints × 2 cups.' },
    { q: 'How many milliliters are in a cup?', a: 'A US cup is 236.6 mL. US nutrition labels use 240 mL, and a metric cup used in Australia and elsewhere is 250 mL.' },
    { q: 'How many ounces are in a liter?', a: 'A liter is about 33.8 US fluid ounces.' },
    { q: 'How many gallons are in a cubic foot?', a: 'One cubic foot holds about 7.48 US gallons. This is the figure used to size aquariums, pools and water tanks.' },
  ],
  related: ['cooking-converter', 'volume-calculator', 'weight-converter', 'length-converter', 'concrete-calculator'],
});
