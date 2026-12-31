import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

const DOOR_SQFT = 20;
const WINDOW_SQFT = 15;
const SHEETS: Record<string, { label: string; sqft: number }> = {
  '8': { label: '4 × 8 ft', sqft: 32 },
  '10': { label: '4 × 10 ft', sqft: 40 },
  '12': { label: '4 × 12 ft', sqft: 48 },
};
// USG published approximate coverage for 1,000 sq ft of gypsum board.
const COMPOUND_GAL_PER_1000 = 9.4; // ready-mixed all purpose joint compound
const TAPE_FT_PER_1000 = 370; // paper joint tape
const SCREWS_PER_SQFT = 1; // common rule of thumb
const BUCKET_GAL = 4.5;
const TAPE_ROLL_FT = 250;

export const calc: CalcLogic = {
  fields: [
    { id: 'length', label: 'Room length', type: 'number', default: 14, min: 1, max: 1000, suffix: 'ft', half: true },
    { id: 'width', label: 'Room width', type: 'number', default: 12, min: 1, max: 1000, suffix: 'ft', half: true },
    { id: 'height', label: 'Wall height', type: 'number', default: 8, min: 1, max: 40, suffix: 'ft', half: true },
    {
      id: 'ceiling',
      label: 'Include the ceiling?',
      type: 'select',
      segmented: true,
      default: 'yes',
      half: true,
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ],
    },
    { id: 'doors', label: 'Doors', type: 'number', default: 1, min: 0, max: 50, optional: true, half: true, help: '20 sq ft each' },
    { id: 'windows', label: 'Windows', type: 'number', default: 2, min: 0, max: 100, optional: true, half: true, help: '15 sq ft each' },
    {
      id: 'sheet',
      label: 'Sheet size',
      type: 'select',
      segmented: true,
      default: '8',
      options: Object.entries(SHEETS).map(([value, s]) => ({ value, label: s.label })),
    },
    { id: 'waste', label: 'Waste allowance', type: 'number', default: 10, min: 0, max: 50, suffix: '%', optional: true, half: true },
    { id: 'price', label: 'Price per sheet', type: 'number', default: 15, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter yours.' },
  ],
  compute(v) {
    const sheet = SHEETS[v.sheet] ?? SHEETS['8'];
    const walls = 2 * (v.length + v.width) * v.height;
    const ceiling = v.ceiling === 'yes' ? v.length * v.width : 0;
    const openings = v.doors * DOOR_SQFT + v.windows * WINDOW_SQFT;
    const net = walls + ceiling - openings;
    if (net <= 0) return { error: 'The doors and windows cover more area than the walls. Reduce the number of openings or check the room size.' };
    const need = net * (1 + v.waste / 100);
    const sheets = Math.ceil(need / sheet.sqft - 1e-9);
    const bought = sheets * sheet.sqft;
    const compound = (net * COMPOUND_GAL_PER_1000) / 1000;
    const buckets = Math.ceil(compound / BUCKET_GAL - 1e-9);
    const tape = (net * TAPE_FT_PER_1000) / 1000;
    const rolls = Math.ceil(tape / TAPE_ROLL_FT - 1e-9);
    const screws = Math.ceil((bought * SCREWS_PER_SQFT) / 50) * 50;
    const cost = sheets * v.price;
    return {
      primary: { label: 'Drywall sheets', value: plural(sheets, 'sheet'), n: sheets, fmt: 'num', sub: `${sheet.label} sheets, ${num(bought)} sq ft` },
      summary: `The room has ${num(net, 0)} sq ft to cover. With ${num(v.waste, 1)}% waste that takes ${plural(sheets, 'sheet')} of ${sheet.label} drywall, about ${num(compound, 1)} gallons of joint compound and ${num(tape, 0)} ft of tape.`,
      items: [
        { label: 'Area to cover', value: `${num(net, 0)} sq ft`, hint: `Walls ${num(walls, 0)}${ceiling ? ` + ceiling ${num(ceiling, 0)}` : ''} − openings ${num(openings, 0)}` },
        { label: 'Joint compound', value: `${num(compound, 1)} gallons`, hint: `${plural(buckets, 'bucket')} of 4.5 gallons, ready-mixed` },
        { label: 'Joint tape', value: `${num(tape, 0)} ft`, hint: `${plural(rolls, 'roll')} of 250 ft` },
        { label: 'Drywall screws', value: `About ${num(screws)}`, hint: 'Roughly 1 per square foot of board' },
        ...(v.price > 0 ? [{ label: 'Drywall cost', value: usd(cost), hint: `${num(sheets)} sheets × ${usd(v.price)}. Compound, tape and screws are extra.` }] : []),
      ],
      steps: [
        `Walls = 2 × (${num(v.length, 2)} + ${num(v.width, 2)}) × ${num(v.height, 2)} = ${num(walls, 1)} sq ft`,
        ...(ceiling ? [`Ceiling = ${num(v.length, 2)} × ${num(v.width, 2)} = ${num(ceiling, 1)} sq ft`] : []),
        `Net area = ${num(walls + ceiling, 1)} − ${num(openings, 0)} sq ft of openings = ${num(net, 1)} sq ft`,
        `Add ${num(v.waste, 1)}% waste: ${num(net, 1)} × ${num(1 + v.waste / 100, 3)} = ${num(need, 1)} sq ft`,
        `Sheets = ${num(need, 1)} ÷ ${num(sheet.sqft)} = ${num(need / sheet.sqft, 2)}, rounded up to ${num(sheets)}`,
        `Compound = ${num(net, 1)} × 9.4 ÷ 1,000 = ${num(compound, 1)} gal   |   Tape = ${num(net, 1)} × 370 ÷ 1,000 = ${num(tape, 0)} ft`,
      ],
      notes: ['Compound and tape use the approximate coverage USG publishes: 9.4 gallons of ready-mixed all purpose compound and 370 ft of tape per 1,000 sq ft of board.'],
    };
  },
  whatIf: [
    { label: '4 × 12 ft sheets', change: (v) => ({ ...v, sheet: '12' }) },
    { label: 'Walls only', change: (v) => ({ ...v, ceiling: 'no' }) },
    { label: '9 ft walls', change: (v) => ({ ...v, height: 9 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'drywall-calculator',
  name: 'Drywall Calculator',
  category: 'home-diy',
  title: 'Drywall Calculator: Sheets, Mud, Tape & Screws',
  description:
    'Free drywall calculator. Enter room size, doors and windows to get the number of 4x8 or 4x12 sheets plus joint compound, tape and screws to buy.',
  intro: 'Enter the room size and openings to see how many sheets of drywall to buy, along with estimates for joint compound, tape and screws.',
  aliases: ['sheetrock calculator', 'how many sheets of drywall do i need', 'drywall estimator', 'gypsum board calculator', 'drywall mud calculator', 'joint compound calculator'],
  formula: 'Area   = 2 × (length + width) × height + ceiling − doors × 20 − windows × 15\nSheets = area × (1 + waste %) ÷ sheet area (32, 40 or 48 sq ft), rounded up',
  sections: [
    {
      heading: 'How to estimate drywall',
      html: `<p>Drywall is estimated by surface area. The calculator adds the four walls and the ceiling, subtracts 20 square feet for each door and 15 square feet for each window, adds waste and divides by the area of one sheet.</p>
<table><thead><tr><th>Sheet</th><th>Area</th></tr></thead><tbody>
<tr><td>4 × 8 ft</td><td>32 sq ft</td></tr>
<tr><td>4 × 10 ft</td><td>40 sq ft</td></tr>
<tr><td>4 × 12 ft</td><td>48 sq ft</td></tr>
</tbody></table>
<p>Some professional hangers do not subtract doors and ordinary windows at all, because the cutouts are rarely reusable. To estimate that way, set doors and windows to 0 and lower the waste figure to 5%.</p>`,
    },
    {
      heading: 'Worked example: 14 × 12 ft room',
      html: `<p>A 14 ft by 12 ft room with 8 ft walls, one door and two windows, including the ceiling:</p>
<ul>
<li>Walls = 2 × (14 + 12) × 8 = 416 sq ft</li>
<li>Ceiling = 14 × 12 = 168 sq ft</li>
<li>Openings = 20 + 30 = 50 sq ft, so net area = 416 + 168 − 50 = 534 sq ft</li>
<li>With 10% waste = 587.4 sq ft</li>
<li>Sheets = 587.4 ÷ 32 = 18.36, so buy <strong>19 sheets</strong> of 4 × 8</li>
</ul>
<p>Finishing takes about 5.0 gallons of joint compound and 198 ft of tape. The same room needs 13 sheets of 4 × 12.</p>`,
    },
    {
      heading: 'Joint compound, tape and screws',
      html: `<p>The finishing estimates use the approximate coverage published by USG, the maker of Sheetrock brand products, per 1,000 square feet of board:</p>
<ul>
<li><strong>Ready-mixed all purpose joint compound:</strong> about 9.4 gallons. It is sold in 4.5 gallon buckets and smaller pails.</li>
<li><strong>Paper joint tape:</strong> about 370 feet.</li>
<li><strong>Screws:</strong> the calculator uses the common rule of thumb of one screw per square foot, which is about 32 screws per 4 × 8 sheet.</li>
</ul>
<p>Actual compound use depends on the finish level. A smooth Level 5 finish with a full skim coat takes more, and a garage that only needs taped joints takes less. Outside corners also need corner bead, which you measure by the linear foot.</p>`,
    },
    {
      heading: 'Choosing sheet size and thickness',
      html: `<ul>
<li><strong>Longer sheets mean fewer joints.</strong> A 4 × 12 sheet hung horizontally spans a 12 ft wall with no butt joints, which saves finishing time. It weighs about 50% more than a 4 × 8, so plan for two people and check that it fits through your stairs and doorways.</li>
<li><strong>1/2 in</strong> is the standard thickness for walls and for ceilings framed 16 in on center.</li>
<li><strong>5/8 in Type X</strong> is fire rated. Building codes commonly require it between an attached garage and the house, and it resists sagging on ceilings framed 24 in on center.</li>
<li><strong>Moisture-resistant board</strong> suits bathrooms and laundry rooms. Use cement board or another tile backer, not drywall, inside showers.</li>
</ul>
<p>Check local code requirements before you buy. Most suppliers deliver and will carry sheets into the room for a fee.</p>`,
    },
  ],
  faqs: [
    { q: 'How many sheets of drywall do I need for a 12x12 room?', a: 'A 12 ft by 12 ft room with 8 ft walls has 384 sq ft of wall and 144 sq ft of ceiling. After one door and two windows and 10% waste, that is 17 sheets of 4 × 8 with the ceiling or 12 sheets for the walls alone.' },
    { q: 'How many square feet does a sheet of drywall cover?', a: 'A 4 × 8 sheet covers 32 sq ft, a 4 × 10 covers 40 sq ft and a 4 × 12 covers 48 sq ft.' },
    { q: 'How much joint compound do I need per sheet of drywall?', a: 'Plan on about 0.3 gallons of ready-mixed compound per 4 × 8 sheet, based on 9.4 gallons per 1,000 sq ft. One 4.5 gallon bucket finishes roughly 15 sheets.' },
    { q: 'How many screws do I need per sheet of drywall?', a: 'About 32 screws for a 4 × 8 sheet and 48 for a 4 × 12, using the rule of thumb of one screw per square foot. Ceilings and closer framing use more.' },
    { q: 'Should I use 4x8 or 4x12 drywall sheets?', a: 'Use 4 × 12 sheets where you can handle them, since they leave fewer joints to tape. Use 4 × 8 sheets for small rooms, tight access and one-person jobs.' },
  ],
  related: ['paint-calculator', 'square-footage-calculator', 'flooring-calculator', 'tile-calculator', 'board-foot-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'USG: Gypsum Construction Handbook', url: 'https://www.usg.com/content/usgcom/en/resource-center/gypsum-construction-handbook.html' }],
};
