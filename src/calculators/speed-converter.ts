import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('speed');
export const page = converterPage('speed', {
  slug: 'speed-converter',
  name: 'Speed Converter',
  title: 'Speed Converter: mph, km/h, Knots, m/s & ft/s',
  description: 'Free speed converter for miles per hour, kilometers per hour, knots, meters per second and feet per second, with exact factors and the working shown.',
  intro: 'Convert between miles per hour, kilometers per hour, knots, meters per second and feet per second.',
  aliases: ['mph to kmh', 'kmh to mph', 'knots to mph', 'velocity converter', 'kph'],
  about: [
    {
      heading: 'How speed conversion works',
      html: `<p>A mile is exactly 1.609344 kilometers, so <strong>1 mph = 1.609344 km/h</strong> and 1 km/h = 0.621371 mph. A quick estimate: multiply mph by 1.6 to get km/h, or multiply km/h by 0.6 to get mph. A highway limit of 65 mph is about 105 km/h, and 100 km/h is about 62 mph.</p>
<p>Meters per second is the scientific unit. Multiply m/s by 3.6 to get km/h, or by 2.237 to get mph.</p>`,
    },
    {
      heading: 'Knots and feet per second',
      html: `<p>A <strong>knot</strong> is one nautical mile per hour, exactly 1.852 km/h or about 1.151 mph. Ships, aircraft and weather services use knots, which is why hurricane wind speeds are often reported in both knots and mph.</p>
<p><strong>Feet per second</strong> appears in engineering and ballistics. One mph is exactly 22/15 ft/s, about 1.467, so 60 mph is 88 feet per second. That figure is useful for judging stopping distance: at 60 mph a car covers 88 feet for every second of reaction time.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I convert mph to km/h?', a: 'Multiply by 1.609344. For example, 60 mph × 1.609344 = 96.56 km/h.' },
    { q: 'How do I convert km/h to mph?', a: 'Multiply by 0.621371, or divide by 1.609344. For example, 100 km/h is 62.14 mph.' },
    { q: 'How fast is a knot in mph?', a: 'One knot is about 1.151 mph, so 20 knots is roughly 23 mph.' },
    { q: 'How fast is 100 mph in feet per second?', a: '100 mph is about 146.7 feet per second.' },
    { q: 'What is the speed of sound?', a: 'In dry air at 68 °F (20 °C) sound travels at about 343 meters per second, which is 767 mph or 1,235 km/h. It changes with temperature.' },
  ],
  related: ['length-converter', 'pace-calculator', 'fuel-cost-calculator', 'gas-mileage-calculator', 'temperature-converter'],
});
