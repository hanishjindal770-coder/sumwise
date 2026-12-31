import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, plural, usd } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    {
      id: 'rooms',
      label: 'Rooms',
      type: 'rows',
      addLabel: 'Add room',
      maxRows: 20,
      help: 'Sizes in feet. For inches type a sum such as 12+6/12 for 12 ft 6 in. Split L-shaped rooms into two rows.',
      columns: [
        { id: 'name', label: 'Room (optional)', type: 'text', default: '', placeholder: 'Room' },
        { id: 'length', label: 'Length (ft)', type: 'number', default: 12, min: 0, max: 10000 },
        { id: 'width', label: 'Width (ft)', type: 'number', default: 10, min: 0, max: 10000 },
      ],
      default: [
        { name: 'Living room', length: 20, width: 15 },
        { name: 'Bedroom', length: 12, width: 11 },
        { name: 'Hallway', length: 12, width: 4 },
      ],
    },
    { id: 'waste', label: 'Waste allowance', type: 'number', default: 10, min: 0, max: 50, suffix: '%', optional: true, half: true, help: '5 to 10% straight, 15% diagonal or herringbone' },
    { id: 'box', label: 'Coverage per box', type: 'number', default: 22, min: 0, max: 1000, suffix: 'sq ft', optional: true, half: true, help: 'Printed on the carton. Enter 0 for carpet or sheet goods.' },
    { id: 'price', label: 'Price per sq ft', type: 'number', default: 3.5, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter yours.' },
    { id: 'install', label: 'Installation per sq ft', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional labor quote' },
  ],
  compute(v) {
    const rows = (v.rooms as Values[]).map((r): Values => ({ ...r, area: r.length * r.width })).filter((r) => r.area > 0);
    const area = rows.reduce((s, r) => s + r.area, 0);
    if (!area) return { error: 'Enter at least one room with a length and width greater than zero.' };
    const need = area * (1 + v.waste / 100);
    const hasBox = v.box > 0;
    const boxes = hasBox ? Math.ceil(need / v.box - 1e-9) : 0;
    const buy = hasBox ? boxes * v.box : need;
    const material = buy * v.price;
    const labor = area * v.install;
    const total = material + labor;
    const hasCost = total > 0;
    const label = (r: Values, i: number) => r.name || `Room ${i + 1}`;
    return {
      primary: hasBox
        ? { label: 'Flooring to buy', value: plural(boxes, 'box', 'boxes'), n: boxes, fmt: 'num', sub: `${num(buy, 1)} sq ft at ${num(v.box, 2)} sq ft per box` }
        : { label: 'Flooring to buy', value: `${num(need, 1)} sq ft`, n: need, fmt: 'num', sub: `${num(need / 9, 1)} square yards` },
      summary: `The floor area is ${num(area, 1)} sq ft. With ${num(v.waste, 1)}% waste you need ${num(need, 1)} sq ft${hasBox ? `, which rounds up to ${plural(boxes, 'box', 'boxes')}` : ''}${hasCost ? ` for about ${usd(total)}` : ''}.`,
      items: [
        { label: 'Floor area', value: `${num(area, 1)} sq ft`, hint: `${num(area / 9, 1)} square yards` },
        { label: `With ${num(v.waste, 1)}% waste`, value: `${num(need, 1)} sq ft`, hint: `${num(need / 9, 1)} square yards` },
        ...(hasBox ? [{ label: 'Left over after waste', value: `${num(buy - need, 1)} sq ft`, hint: 'From rounding up to full boxes' }] : []),
        ...(v.price > 0 ? [{ label: 'Material cost', value: usd(material), hint: `${num(buy, 1)} sq ft × ${usd(v.price)}` }] : []),
        ...(v.install > 0 ? [{ label: 'Installation', value: usd(labor), hint: `${num(area, 1)} sq ft × ${usd(v.install)}` }] : []),
        ...(v.price > 0 && v.install > 0 ? [{ label: 'Total cost', value: usd(total) }] : []),
      ],
      ...(rows.length > 1
        ? {
            chart: { type: 'bars' as const, bars: rows.map((r, i) => ({ label: label(r, i), value: r.area, display: `${num(r.area, 1)} sq ft` })) },
            chartTitle: 'Square feet by room',
          }
        : {}),
      steps: [
        ...rows.map((r, i) => `${label(r, i)}: ${num(r.length, 2)} × ${num(r.width, 2)} = ${num(r.area, 2)} sq ft`),
        ...(rows.length > 1 ? [`Total area = ${num(area, 2)} sq ft`] : []),
        `Add ${num(v.waste, 1)}% waste: ${num(area, 2)} × ${num(1 + v.waste / 100, 3)} = ${num(need, 2)} sq ft`,
        ...(hasBox ? [`Boxes = ${num(need, 2)} ÷ ${num(v.box, 2)} = ${num(need / v.box, 2)}, rounded up to ${num(boxes)}`] : []),
        ...(v.price > 0 ? [`Material = ${num(buy, 2)} sq ft × ${usd(v.price)} = ${usd(material)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: '5% waste', change: (v) => ({ ...v, waste: 5 }) },
    { label: '15% waste (diagonal layout)', change: (v) => ({ ...v, waste: 15 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'flooring-calculator',
  name: 'Flooring Calculator',
  category: 'home-diy',
  title: 'Flooring Calculator: Boxes, Square Feet & Total Cost',
  description:
    'Free flooring calculator for hardwood, laminate, vinyl plank and carpet. Add your rooms to get square feet with waste, boxes to buy and the total cost.',
  intro: 'Add each room, set a waste allowance and enter the coverage printed on the carton. The calculator gives the square feet, the boxes to buy and the cost.',
  aliases: ['hardwood flooring calculator', 'laminate flooring calculator', 'vinyl plank calculator', 'lvp calculator', 'carpet calculator', 'flooring cost calculator', 'how much flooring do i need'],
  formula: 'Area to buy = (sum of length × width for each room) × (1 + waste %)\nBoxes       = area to buy ÷ coverage per box, rounded up\nCost        = boxes × coverage per box × price per sq ft',
  sections: [
    {
      heading: 'How to estimate flooring',
      html: `<ol>
<li><strong>Measure each room</strong> at its longest and widest points, in feet. Include closets and the floor under appliances if the flooring runs there. Split an L-shaped room into two rectangles and enter each on its own row.</li>
<li><strong>Add waste.</strong> Boards are cut at every wall, and the offcut is often too short to reuse.</li>
<li><strong>Divide by the box coverage.</strong> Hardwood, laminate and vinyl plank are sold in full cartons. The square feet per carton is printed on the label and varies by product, commonly between 18 and 30.</li>
</ol>
<p>Carpet and sheet vinyl are cut from rolls, usually 12 ft wide, and priced by the square foot or square yard. Enter 0 for coverage per box to get the area in both units. Because the roll width is fixed, a carpet installer may need more than the simple area for seams and pattern matching.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Vinyl plank for a living room, a bedroom and a hallway, sold in 22 sq ft cartons at $3.50 per square foot:</p>
<ul>
<li>Living room 20 × 15 = 300 sq ft, bedroom 12 × 11 = 132 sq ft, hallway 12 × 4 = 48 sq ft</li>
<li>Total area = 480 sq ft</li>
<li>With 10% waste = 480 × 1.10 = 528 sq ft</li>
<li>Boxes = 528 ÷ 22 = <strong>24 boxes</strong></li>
<li>Material cost = 528 × $3.50 = <strong>$1,848</strong></li>
</ul>`,
    },
    {
      heading: 'How much waste to add',
      html: `<table><thead><tr><th>Situation</th><th>Waste allowance</th></tr></thead><tbody>
<tr><td>Straight lay in simple rectangular rooms</td><td>5 to 10%</td></tr>
<tr><td>Several small rooms, closets, many doorways</td><td>10%</td></tr>
<tr><td>Diagonal layout</td><td>15%</td></tr>
<tr><td>Herringbone or chevron</td><td>15 to 20%</td></tr>
</tbody></table>
<p>Natural hardwood also has boards you will set aside for color or defects, so stay at 10% or more for solid wood.</p>`,
    },
    {
      heading: 'Buying tips',
      html: `<ul>
<li><strong>Buy from one lot.</strong> Color and locking profiles can vary between production runs. Check that the lot numbers on the cartons match.</li>
<li><strong>Keep one unopened box.</strong> It covers future repairs, and discontinued products are hard to match.</li>
<li><strong>Let it acclimate.</strong> Hardwood and laminate should sit in the room for the time the manufacturer states, often 48 to 72 hours, before installation.</li>
<li><strong>Count the extras.</strong> Underlayment, transition strips, quarter round or baseboard, and floor prep are not in the per-square-foot price. Ask installers whether their quote includes moving furniture and removing the old floor.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate how much flooring I need?', a: 'Multiply each room length by its width in feet, add the rooms together and add 10% for waste. A 480 sq ft area needs 528 sq ft of flooring.' },
    { q: 'How many boxes of flooring do I need for 500 square feet?', a: 'With 10% waste you need 550 sq ft. Divide by the carton coverage and round up: at 22 sq ft per box that is 25 boxes, and at 20 sq ft per box it is 28 boxes.' },
    { q: 'How much waste should I allow for vinyl plank or laminate?', a: 'Allow 5 to 10% for a straight layout in rectangular rooms and 15% for a diagonal layout. Herringbone patterns can need up to 20%.' },
    { q: 'How do I convert square feet to square yards for carpet?', a: 'Divide by 9. A 12 ft by 15 ft room is 180 sq ft, which is 20 square yards.' },
    { q: 'Should I install flooring under kitchen cabinets and appliances?', a: 'Flooring normally runs under the refrigerator, range and dishwasher, so include that area. Floating floors such as laminate and click vinyl should not go under fixed cabinets, because the cabinets pin the floor and stop it from expanding.' },
  ],
  related: ['square-footage-calculator', 'tile-calculator', 'paint-calculator', 'drywall-calculator', 'area-converter'],
  updated: '2026-12-30',
};
