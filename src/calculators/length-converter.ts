import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('length');
export const page = converterPage('length', {
  slug: 'length-converter',
  name: 'Length Converter',
  title: 'Length Converter: Inches, Feet, Meters, Miles & More',
  description: 'Free length converter for inches, feet, yards, miles, millimeters, centimeters, meters and kilometers, with exact factors and the working shown.',
  intro: 'Convert between US and metric length units. Enter a value, pick the units, and see the result in every other unit at the same time.',
  aliases: ['distance converter', 'inches to cm', 'feet to meters', 'cm to inches', 'miles to km', 'height converter'],
  popular: true,
  about: [
    {
      heading: 'How length conversion works',
      html: `<p>Since 1959 the inch has been defined as exactly <strong>2.54 centimeters</strong>. Every other US length follows from it: a foot is 12 inches (30.48 cm), a yard is 3 feet (0.9144 m) and a mile is 5,280 feet (1,609.344 m). Because these are definitions, conversions between US and metric lengths are exact, with no rounding in the factor itself.</p>
<p>To convert, multiply by the factor for the pair of units. For example, 12 inches × 2.54 = 30.48 cm, and 100 meters × 3.28084 = 328.084 feet.</p>`,
    },
    {
      heading: 'Quick estimates',
      html: `<ul>
<li>An inch is about the width of an adult thumb; a centimeter is a little under half an inch.</li>
<li>A meter is about 3 inches longer than a yard.</li>
<li>A kilometer is about six-tenths of a mile, so a 5K run is 3.1 miles and a 10K is 6.2 miles.</li>
<li>To turn kilometers into miles in your head, multiply by 0.6. To turn miles into kilometers, multiply by 1.6.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How many centimeters are in an inch?', a: 'Exactly 2.54. To convert inches to centimeters multiply by 2.54; to go from centimeters to inches divide by 2.54.' },
    { q: 'How many feet are in a meter?', a: 'One meter is about 3.28084 feet, or 3 feet 3.37 inches. One foot is exactly 0.3048 meters.' },
    { q: 'How many feet are in a mile?', a: 'There are 5,280 feet in a mile, which is also 1,760 yards or about 1.609 kilometers.' },
    { q: 'How do I convert height from feet and inches to centimeters?', a: 'Multiply the feet by 12, add the inches, and multiply the total by 2.54. For 5 ft 9 in: 5 × 12 + 9 = 69 inches, and 69 × 2.54 = 175.26 cm.' },
    { q: 'What is a nautical mile?', a: 'A nautical mile is exactly 1,852 meters, about 1.15 regular miles. It is used at sea and in aviation because it matches one minute of latitude.' },
  ],
  related: ['area-converter', 'square-footage-calculator', 'weight-converter', 'speed-converter', 'volume-converter'],
});
