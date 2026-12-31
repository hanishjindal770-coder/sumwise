import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

const DOOR_SQFT = 20; // standard interior door, about 3 ft × 6 ft 8 in
const WINDOW_SQFT = 15; // average window, about 3 ft × 5 ft
const PRIMER_COVERAGE = 300; // sq ft per gallon, one coat

/** Smallest mix of gallons and quarts that covers `g` gallons. Four quarts are replaced with a gallon. */
function cans(g: number): { gallons: number; quarts: number; text: string } {
  let gallons = Math.floor(g + 1e-9);
  let quarts = Math.ceil((g - gallons) * 4 - 1e-9);
  if (quarts < 0) quarts = 0;
  if (quarts >= 3) {
    // Three quarts usually cost more than one gallon.
    gallons += 1;
    quarts = 0;
  }
  const parts = [gallons > 0 ? plural(gallons, 'gallon') : '', quarts > 0 ? plural(quarts, 'quart') : ''].filter(Boolean);
  return { gallons, quarts, text: parts.join(' + ') || '1 quart' };
}

export const calc: CalcLogic = {
  fields: [
    { id: 'length', label: 'Room length', type: 'number', default: 14, min: 1, max: 1000, suffix: 'ft', half: true },
    { id: 'width', label: 'Room width', type: 'number', default: 12, min: 1, max: 1000, suffix: 'ft', half: true },
    { id: 'height', label: 'Wall height', type: 'number', default: 8, min: 1, max: 60, suffix: 'ft', half: true },
    { id: 'coats', label: 'Coats', type: 'number', default: 2, min: 1, max: 5, half: true },
    { id: 'doors', label: 'Doors', type: 'number', default: 1, min: 0, max: 50, optional: true, half: true, help: '20 sq ft each' },
    { id: 'windows', label: 'Windows', type: 'number', default: 2, min: 0, max: 100, optional: true, half: true, help: '15 sq ft each' },
    {
      id: 'ceiling',
      label: 'Paint the ceiling?',
      type: 'select',
      segmented: true,
      default: 'yes',
      half: true,
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ],
    },
    {
      id: 'primer',
      label: 'Prime first?',
      type: 'select',
      segmented: true,
      default: 'no',
      half: true,
      options: [
        { value: 'no', label: 'No' },
        { value: 'yes', label: 'Yes' },
      ],
    },
    { id: 'coverage', label: 'Coverage per gallon', type: 'number', default: 350, min: 50, max: 1000, suffix: 'sq ft', half: true, help: 'Printed on the can. 350 to 400 is typical.' },
    { id: 'price', label: 'Price per gallon', type: 'number', default: 40, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter yours.' },
  ],
  compute(v) {
    const perimeter = 2 * (v.length + v.width);
    const gross = perimeter * v.height;
    const openings = v.doors * DOOR_SQFT + v.windows * WINDOW_SQFT;
    const wall = gross - openings;
    if (wall <= 0) return { error: 'The doors and windows cover more area than the walls. Reduce the number of openings or check the room size.' };
    const doCeiling = v.ceiling === 'yes';
    const doPrimer = v.primer === 'yes';
    const ceilingArea = doCeiling ? v.length * v.width : 0;
    const wallGal = (wall * v.coats) / v.coverage;
    const ceilGal = (ceilingArea * v.coats) / v.coverage;
    const primerGal = doPrimer ? (wall + ceilingArea) / PRIMER_COVERAGE : 0;
    const wallBuy = cans(wallGal);
    const ceilBuy = cans(ceilGal);
    const primerBuy = cans(primerGal);
    // Cost uses whole gallons so it stays simple: quarts are priced differently in every store.
    const gallonsToBuy = Math.ceil(wallGal - 1e-9) + (doCeiling ? Math.ceil(ceilGal - 1e-9) : 0);
    const cost = gallonsToBuy * v.price;
    return {
      primary: { label: 'Wall paint', value: `${num(wallGal, 2)} gallons`, n: wallGal, fmt: 'num', sub: `Buy ${wallBuy.text} for ${plural(v.coats, 'coat')}` },
      summary: `The walls measure ${num(wall, 0)} sq ft after openings, so ${plural(v.coats, 'coat')} ${v.coats === 1 ? 'takes' : 'take'} ${num(wallGal, 2)} gallons of wall paint${doCeiling ? ` and the ceiling takes another ${num(ceilGal, 2)} gallons` : ''}.`,
      items: [
        { label: 'Wall area to paint', value: `${num(wall, 0)} sq ft`, hint: `${num(gross, 0)} sq ft of wall minus ${num(openings, 0)} sq ft of doors and windows` },
        ...(doCeiling
          ? [
              { label: 'Ceiling paint', value: `${num(ceilGal, 2)} gallons`, hint: `Buy ${ceilBuy.text}` },
              { label: 'Ceiling area', value: `${num(ceilingArea, 0)} sq ft` },
            ]
          : []),
        ...(doPrimer ? [{ label: 'Primer (1 coat)', value: `${num(primerGal, 2)} gallons`, hint: `Buy ${primerBuy.text}. Based on 300 sq ft per gallon.` }] : []),
        ...(v.price > 0 ? [{ label: 'Paint cost', value: usd(cost), hint: `${plural(gallonsToBuy, 'gallon')} × ${usd(v.price)}, whole gallons, primer not included` }] : []),
      ],
      steps: [
        `Wall area = 2 × (${num(v.length, 2)} + ${num(v.width, 2)}) × ${num(v.height, 2)} = ${num(gross, 1)} sq ft`,
        `Openings = ${num(v.doors)} × 20 + ${num(v.windows)} × 15 = ${num(openings, 0)} sq ft`,
        `Paintable wall = ${num(gross, 1)} − ${num(openings, 0)} = ${num(wall, 1)} sq ft`,
        `Wall paint = ${num(wall, 1)} × ${num(v.coats)} coats ÷ ${num(v.coverage)} = ${num(wallGal, 2)} gallons`,
        ...(doCeiling ? [`Ceiling paint = ${num(v.length, 2)} × ${num(v.width, 2)} × ${num(v.coats)} coats ÷ ${num(v.coverage)} = ${num(ceilGal, 2)} gallons`] : []),
        ...(doPrimer ? [`Primer = (${num(wall, 1)} + ${num(ceilingArea, 1)}) ÷ 300 = ${num(primerGal, 2)} gallons`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'One coat only', change: (v) => ({ ...v, coats: 1 }) },
    { label: 'Three coats', change: (v) => ({ ...v, coats: 3 }) },
    { label: '9 ft walls', change: (v) => ({ ...v, height: 9 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'paint-calculator',
  name: 'Paint Calculator',
  category: 'home-diy',
  title: 'Paint Calculator: Gallons of Paint for a Room',
  description:
    'Free paint calculator. Enter room size, doors, windows and coats to see how many gallons of wall paint, ceiling paint and primer to buy, plus the cost.',
  intro: 'Enter the room size and the number of doors and windows. The calculator works out the gallons of wall paint, ceiling paint and primer for the coats you plan.',
  aliases: ['how much paint do i need', 'paint estimator', 'gallons of paint', 'room paint calculator', 'wall paint calculator', 'primer calculator'],
  formula: 'Wall area = 2 × (length + width) × height − doors × 20 − windows × 15\nGallons   = area × coats ÷ coverage per gallon',
  sections: [
    {
      heading: 'How the paint estimate works',
      html: `<p>Paint is sold by how much surface it covers. The calculator finds the wall area from the room perimeter and wall height, subtracts the doors and windows, multiplies by the number of coats and divides by the coverage per gallon.</p>
<p>It uses the standard painter's allowances of <strong>20 square feet per door</strong> and <strong>15 square feet per window</strong>. If your windows are much larger, such as a sliding patio door, count each one as two or three windows.</p>
<p>Coverage is printed on every can. Most interior wall paints list 350 to 400 square feet per gallon on smooth, primed surfaces. Textured walls, bare drywall and rough wood soak up more, so lower the coverage figure to 250 to 300 for those.</p>`,
    },
    {
      heading: 'Worked example: 14 × 12 ft bedroom',
      html: `<p>A bedroom 14 ft by 12 ft with 8 ft walls, one door and two windows, painted with two coats:</p>
<ul>
<li>Wall area = 2 × (14 + 12) × 8 = 416 sq ft</li>
<li>Openings = 1 × 20 + 2 × 15 = 50 sq ft</li>
<li>Paintable wall = 416 − 50 = 366 sq ft</li>
<li>Wall paint = 366 × 2 ÷ 350 = <strong>2.09 gallons</strong>, so buy 2 gallons and 1 quart</li>
<li>Ceiling = 14 × 12 = 168 sq ft, and 168 × 2 ÷ 350 = <strong>0.96 gallons</strong>, so buy 1 gallon</li>
</ul>`,
    },
    {
      heading: 'When you need primer',
      html: `<p>Primer seals the surface so the finish coats cover evenly. Use it on new drywall, bare wood, patched areas, stains, and when you go from a dark color to a light one or from glossy paint to flat. You can usually skip it when repainting a clean wall in a similar color.</p>
<p>Primer labels typically list 200 to 300 square feet per gallon. The calculator uses one coat at 300 square feet per gallon. Fresh drywall is thirsty, so buy toward the higher amount for new construction.</p>`,
    },
    {
      heading: 'Buying tips',
      html: `<ul>
<li><strong>Plan on two coats.</strong> One coat rarely hides the old color, even with paint sold as one-coat coverage.</li>
<li><strong>Buy all the paint for a room at once.</strong> Tinted colors vary slightly between batches. If you have several cans, mix them together in a 5-gallon bucket before you start.</li>
<li><strong>Compare 5-gallon buckets.</strong> Once you need four gallons or more of one color, a 5-gallon bucket usually costs less per gallon.</li>
<li><strong>Keep a little left over.</strong> A labeled quart makes touch-ups match later.</li>
<li><strong>Ceilings use flat ceiling paint.</strong> It hides surface flaws and is usually cheaper than wall paint, so buy it separately.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How much paint do I need for a 12x12 room?', a: 'A 12 ft by 12 ft room with 8 ft walls, one door and two windows has about 334 sq ft of wall. Two coats at 350 sq ft per gallon take 1.9 gallons, so buy 2 gallons for the walls.' },
    { q: 'How many square feet does a gallon of paint cover?', a: 'A gallon of interior paint covers about 350 to 400 square feet with one coat on a smooth, primed wall. A quart covers about 90 to 100 square feet.' },
    { q: 'Do I really need two coats of paint?', a: 'In most cases, yes. Two coats give even color and a more durable, washable finish. One coat can work when you repaint the same color over a wall in good condition.' },
    { q: 'How much paint do I need for a ceiling?', a: 'Multiply the room length by the width for the ceiling area, multiply by the number of coats and divide by 350. A 14 ft by 12 ft ceiling is 168 sq ft, so two coats take about 1 gallon.' },
    { q: 'Should I subtract doors and windows when estimating paint?', a: 'Yes, for an accurate figure. Subtract about 20 sq ft per door and 15 sq ft per window. Many painters skip this step on small rooms and treat the difference as their margin for touch-ups.' },
  ],
  related: ['square-footage-calculator', 'drywall-calculator', 'flooring-calculator', 'tile-calculator', 'area-calculator'],
  updated: '2026-12-30',
};
