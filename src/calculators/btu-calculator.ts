import type { CalcLogic, CalcPage } from '../lib/types';
import { num } from '../lib/format';

// ENERGY STAR room air conditioner sizing chart: [area up to (sq ft), BTU per hour].
const CHART: [number, number][] = [
  [150, 5000],
  [250, 6000],
  [300, 7000],
  [350, 8000],
  [400, 9000],
  [450, 10000],
  [550, 12000],
  [700, 14000],
  [1000, 18000],
  [1200, 21000],
  [1400, 23000],
  [1500, 24000],
  [2000, 30000],
  [2500, 34000],
];
const MAX_AREA = 2500;

const SUN: Record<string, { pct: number; text: string }> = {
  shaded: { pct: -10, text: 'heavily shaded' },
  average: { pct: 0, text: 'average sun' },
  sunny: { pct: 10, text: 'very sunny' },
};
// Not part of the ENERGY STAR chart: rough allowances for the building envelope.
const INSULATION: Record<string, { pct: number; text: string }> = {
  good: { pct: -10, text: 'well insulated' },
  average: { pct: 0, text: 'average insulation' },
  poor: { pct: 10, text: 'poorly insulated' },
};

function base(area: number): { btu: number; row: string } {
  let lo = 100;
  for (const [to, btu] of CHART) {
    if (area <= to) return { btu, row: area < 100 ? 'up to 150 sq ft' : `${num(lo)} to ${num(to)} sq ft` };
    lo = to;
  }
  return { btu: 34000, row: '2,000 to 2,500 sq ft' };
}

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${num(Math.abs(n), 0)}`;

export const calc: CalcLogic = {
  fields: [
    { id: 'length', label: 'Room length', type: 'number', default: 20, min: 1, max: 500, suffix: 'ft', half: true },
    { id: 'width', label: 'Room width', type: 'number', default: 16, min: 1, max: 500, suffix: 'ft', half: true },
    { id: 'height', label: 'Ceiling height', type: 'number', default: 8, min: 6, max: 30, suffix: 'ft', half: true },
    { id: 'people', label: 'People usually in the room', type: 'number', default: 2, min: 1, max: 100, half: true },
    {
      id: 'sun',
      label: 'Sun exposure',
      type: 'select',
      segmented: true,
      default: 'average',
      options: [
        { value: 'shaded', label: 'Heavily shaded' },
        { value: 'average', label: 'Average' },
        { value: 'sunny', label: 'Very sunny' },
      ],
    },
    {
      id: 'insulation',
      label: 'Insulation',
      type: 'select',
      segmented: true,
      default: 'average',
      options: [
        { value: 'good', label: 'Good' },
        { value: 'average', label: 'Average' },
        { value: 'poor', label: 'Poor' },
      ],
      help: 'Poor: older home, single-pane windows, drafts. Good: newer, tight construction.',
    },
    {
      id: 'kitchen',
      label: 'Is the room a kitchen?',
      type: 'select',
      segmented: true,
      default: 'no',
      options: [
        { value: 'no', label: 'No' },
        { value: 'yes', label: 'Yes' },
      ],
    },
  ],
  compute(v) {
    const area = v.length * v.width;
    if (area > MAX_AREA) return { error: 'The ENERGY STAR sizing chart stops at 2,500 sq ft. Size each room or zone separately, or ask an HVAC contractor for a Manual J load calculation for a whole house.' };
    const b = base(area);
    const heightFactor = v.height > 8 ? v.height / 8 : 1;
    const afterHeight = b.btu * heightFactor;
    const sun = SUN[v.sun] ?? SUN.average;
    const ins = INSULATION[v.insulation] ?? INSULATION.average;
    const sunAdj = (afterHeight * sun.pct) / 100;
    const insAdj = (afterHeight * ins.pct) / 100;
    const extraPeople = Math.max(0, Math.round(v.people) - 2);
    const peopleAdj = extraPeople * 600;
    const kitchenAdj = v.kitchen === 'yes' ? 4000 : 0;
    const total = afterHeight + sunAdj + insAdj + peopleAdj + kitchenAdj;
    const rounded = Math.round(total / 500) * 500;
    const tons = total / 12000;
    const watts = total / 3.412;
    return {
      primary: { label: 'Recommended cooling capacity', value: `${num(rounded)} BTU/h`, n: rounded, fmt: 'num', sub: `${num(tons, 2)} tons of cooling` },
      summary: `A ${num(area, 0)} sq ft room with ${sun.text} and ${ins.text} needs about ${num(rounded)} BTU per hour of cooling. Choose the closest unit size and do not go far above it.`,
      items: [
        { label: 'Room area', value: `${num(area, 0)} sq ft` },
        { label: 'ENERGY STAR base size', value: `${num(b.btu)} BTU/h`, hint: `Chart row: ${b.row}` },
        ...(heightFactor > 1 ? [{ label: 'Ceiling height', value: `${signed(afterHeight - b.btu)} BTU/h`, hint: `${num(v.height, 1)} ft ÷ 8 ft` }] : []),
        ...(sunAdj ? [{ label: 'Sun exposure', value: `${signed(sunAdj)} BTU/h`, hint: `${signed(sun.pct)}%` }] : []),
        ...(insAdj ? [{ label: 'Insulation', value: `${signed(insAdj)} BTU/h`, hint: `${signed(ins.pct)}%, an approximation` }] : []),
        ...(peopleAdj ? [{ label: 'Extra occupants', value: `${signed(peopleAdj)} BTU/h`, hint: `${num(extraPeople)} beyond two × 600` }] : []),
        ...(kitchenAdj ? [{ label: 'Kitchen', value: '+4,000 BTU/h' }] : []),
        { label: 'Tons of cooling', value: num(tons, 2), hint: 'BTU/h ÷ 12,000' },
        { label: 'Cooling output in kilowatts', value: `${num(watts / 1000, 2)} kW`, hint: 'Heat removed, not electricity used' },
      ],
      steps: [
        `Area = ${num(v.length, 1)} × ${num(v.width, 1)} = ${num(area, 1)} sq ft`,
        `ENERGY STAR chart, ${b.row}: ${num(b.btu)} BTU/h`,
        ...(heightFactor > 1 ? [`Ceiling above 8 ft: ${num(b.btu)} × ${num(v.height, 1)} ÷ 8 = ${num(afterHeight, 0)} BTU/h`] : []),
        `Adjustments: sun ${signed(sunAdj)}, insulation ${signed(insAdj)}, occupants ${signed(peopleAdj)}, kitchen ${signed(kitchenAdj)}`,
        `Total = ${num(total, 0)} BTU/h, rounded to ${num(rounded)}`,
        `Tons = ${num(total, 0)} ÷ 12,000 = ${num(tons, 2)}`,
      ],
      notes: [
        'Area, sun, occupant and kitchen adjustments follow the ENERGY STAR room air conditioner sizing guidance. The ceiling height and insulation adjustments are approximations added by this calculator.',
        'This sizes a room or window air conditioner. Central systems should be sized with an ACCA Manual J load calculation.',
      ],
    };
  },
  whatIf: [
    { label: 'Very sunny room', change: (v) => ({ ...v, sun: 'sunny' }) },
    { label: 'Four people', change: (v) => ({ ...v, people: 4 }) },
    { label: '10 ft ceiling', change: (v) => ({ ...v, height: 10 }) },
  ],
};

export const page: CalcPage = {
  slug: 'btu-calculator',
  name: 'BTU Calculator',
  category: 'home-diy',
  title: 'BTU Calculator: What Size Air Conditioner for a Room',
  description:
    'Free BTU calculator based on the ENERGY STAR sizing chart. Enter room size, sun, occupants and kitchen use to find the right air conditioner size in BTU.',
  intro: 'Enter the room size and conditions to find the air conditioner capacity you need in BTU per hour and in tons, using the ENERGY STAR room sizing chart.',
  aliases: ['air conditioner size calculator', 'ac btu calculator', 'what size ac do i need', 'ac tonnage calculator', 'window ac size', 'mini split size calculator', 'cooling load'],
  formula: 'BTU/h = ENERGY STAR chart value for the room area\n        − 10% if heavily shaded, + 10% if very sunny\n        + 600 for each person beyond two\n        + 4,000 if the room is a kitchen\nTons  = BTU/h ÷ 12,000',
  sections: [
    {
      heading: 'How the BTU calculator sizes an air conditioner',
      html: `<p>A BTU (British thermal unit) per hour measures how much heat an air conditioner removes. The calculator starts from the ENERGY STAR sizing chart, which gives a capacity for the floor area, then applies the adjustments ENERGY STAR publishes:</p>
<ul>
<li><strong>Heavily shaded room:</strong> reduce capacity by 10%.</li>
<li><strong>Very sunny room:</strong> increase capacity by 10%.</li>
<li><strong>More than two people:</strong> add 600 BTU for each additional person.</li>
<li><strong>Kitchen:</strong> add 4,000 BTU.</li>
</ul>
<p>The chart assumes a standard 8 ft ceiling. For taller rooms the calculator scales the base figure by ceiling height ÷ 8, because there is more air to cool. The insulation setting adds or removes 10%. Those two adjustments are approximations and are not part of the ENERGY STAR chart.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 20 ft by 16 ft living room with an 8 ft ceiling, average sun and two people:</p>
<ul>
<li>Area = 20 × 16 = 320 sq ft</li>
<li>Chart row for 300 to 350 sq ft = <strong>8,000 BTU per hour</strong></li>
<li>No adjustments apply</li>
<li>Tons = 8,000 ÷ 12,000 = 0.67</li>
</ul>
<p>If the same room were very sunny with four people, the figure would be 8,000 + 800 + 1,200 = 10,000 BTU per hour.</p>`,
    },
    {
      heading: 'ENERGY STAR room air conditioner sizing chart',
      html: `<table><thead><tr><th>Area to cool (sq ft)</th><th>Capacity (BTU per hour)</th></tr></thead><tbody>
<tr><td>100 to 150</td><td>5,000</td></tr>
<tr><td>150 to 250</td><td>6,000</td></tr>
<tr><td>250 to 300</td><td>7,000</td></tr>
<tr><td>300 to 350</td><td>8,000</td></tr>
<tr><td>350 to 400</td><td>9,000</td></tr>
<tr><td>400 to 450</td><td>10,000</td></tr>
<tr><td>450 to 550</td><td>12,000</td></tr>
<tr><td>550 to 700</td><td>14,000</td></tr>
<tr><td>700 to 1,000</td><td>18,000</td></tr>
<tr><td>1,000 to 1,200</td><td>21,000</td></tr>
<tr><td>1,200 to 1,400</td><td>23,000</td></tr>
<tr><td>1,400 to 1,500</td><td>24,000</td></tr>
<tr><td>1,500 to 2,000</td><td>30,000</td></tr>
<tr><td>2,000 to 2,500</td><td>34,000</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Why bigger is not better',
      html: `<p>An oversized air conditioner cools the air quickly and shuts off before it has removed much moisture. The room ends up cold and clammy, and the frequent starts waste energy and wear the compressor. An undersized unit runs constantly and still falls behind on hot afternoons. Pick the unit size closest to the result.</p>
<p>One ton of cooling equals 12,000 BTU per hour. Window units and portable units are sold by BTU. Mini splits and central systems are sold by the ton, commonly in half-ton steps.</p>
<p>This method suits a single room. For a whole house, the industry standard is an ACCA Manual J load calculation, which accounts for climate, windows, insulation levels, duct losses and air leakage. Ask a contractor for one before replacing a central system.</p>`,
    },
  ],
  faqs: [
    { q: 'How many BTU do I need per square foot?', a: 'A common rule of thumb is about 20 BTU per square foot of living space. The ENERGY STAR chart is more precise: for example, 8,000 BTU for 300 to 350 sq ft and 12,000 BTU for 450 to 550 sq ft.' },
    { q: 'What size air conditioner do I need for a 12x12 room?', a: 'A 12 ft by 12 ft room is 144 sq ft, which calls for a 5,000 BTU unit under the ENERGY STAR chart. Step up if the room is very sunny or regularly holds more than two people.' },
    { q: 'How many square feet does a 12,000 BTU air conditioner cool?', a: 'A 12,000 BTU (1 ton) unit suits about 450 to 550 square feet with 8 ft ceilings and average sun exposure.' },
    { q: 'How many BTU are in a ton of air conditioning?', a: 'One ton of cooling is 12,000 BTU per hour. A 3 ton central air conditioner removes 36,000 BTU per hour.' },
    { q: 'What happens if my air conditioner is too big?', a: 'It short cycles. The unit reaches the set temperature fast and switches off before it dehumidifies the air, which leaves the room clammy and raises wear and energy use.' },
    { q: 'How much does it cost to run an air conditioner?', a: 'Divide the BTU rating by the efficiency rating (CEER or EER) to get watts, then use the <a href="/electricity-cost-calculator/">electricity cost calculator</a>. An 8,000 BTU unit with an efficiency rating of 11 draws about 727 watts.' },
  ],
  related: ['electricity-cost-calculator', 'square-footage-calculator', 'area-calculator', 'temperature-converter', 'paint-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'ENERGY STAR: Room air conditioner sizing guidance', url: 'https://www.energystar.gov/products/room_air_conditioners' }],
};
