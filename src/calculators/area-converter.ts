import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('area');
export const page = converterPage('area', {
  slug: 'area-converter',
  name: 'Area Converter',
  title: 'Area Converter: Square Feet, Acres, Square Meters',
  description: 'Free area converter for square feet, square yards, acres, square miles, square meters and hectares, with exact factors and the working shown.',
  intro: 'Convert between square feet, square yards, acres, square meters, hectares and more.',
  aliases: ['square feet to square meters', 'acres to square feet', 'hectares to acres', 'sq ft', 'land area'],
  about: [
    {
      heading: 'How area conversion works',
      html: `<p>Area units are length units squared, so the conversion factor is squared too. A foot is 0.3048 meters, so a square foot is 0.3048² = <strong>0.09290304 square meters</strong>. A yard is 3 feet, so a square yard is 9 square feet, not 3.</p>
<p>That squaring is the most common source of mistakes. A room that is 10 feet by 12 feet is 120 square feet, which is 13.3 square yards (divide by 9) and 11.15 square meters.</p>`,
    },
    {
      heading: 'Acres and hectares',
      html: `<p>An <strong>acre</strong> is 43,560 square feet. A square acre would be about 208.7 feet on each side, and an American football field without the end zones is about 1.1 acres. There are 640 acres in a square mile.</p>
<p>A <strong>hectare</strong> is 10,000 square meters, a square 100 meters on each side, and equals about 2.471 acres. Land outside the US is usually measured in hectares.</p>`,
    },
  ],
  faqs: [
    { q: 'How many square feet are in an acre?', a: 'There are 43,560 square feet in an acre.' },
    { q: 'How many square feet are in a square meter?', a: 'One square meter is about 10.764 square feet. One square foot is 0.0929 square meters.' },
    { q: 'How many acres are in a hectare?', a: 'One hectare is about 2.471 acres. One acre is about 0.4047 hectares.' },
    { q: 'How do I convert square feet to square yards?', a: 'Divide by 9. Carpet is often priced per square yard, so a 180 square foot room needs 20 square yards.' },
    { q: 'How many acres are in a square mile?', a: 'There are 640 acres in a square mile.' },
  ],
  related: ['square-footage-calculator', 'length-converter', 'area-calculator', 'flooring-calculator', 'volume-converter'],
});
