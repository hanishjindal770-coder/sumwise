import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    { id: 'thickness', label: 'Thickness', type: 'number', default: 1, min: 0.125, max: 48, suffix: 'in', half: true, help: '4/4 = 1, 5/4 = 1.25, 6/4 = 1.5, 8/4 = 2' },
    { id: 'width', label: 'Width', type: 'number', default: 6, min: 0.25, max: 120, suffix: 'in', half: true },
    { id: 'length', label: 'Length', type: 'number', default: 8, min: 0.1, max: 200, suffix: 'ft', half: true },
    { id: 'qty', label: 'Number of boards', type: 'number', default: 10, min: 1, max: 100000, half: true },
    { id: 'waste', label: 'Waste allowance', type: 'number', default: 0, min: 0, max: 100, suffix: '%', optional: true, half: true, help: 'Optional. 15 to 30% is common for furniture projects.' },
    { id: 'price', label: 'Price per board foot', type: 'number', default: 6.5, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter your lumberyard price.' },
  ],
  compute(v) {
    const each = (v.thickness * v.width * v.length) / 12;
    const net = each * v.qty;
    const total = net * (1 + v.waste / 100);
    const cost = total * v.price;
    const linear = v.length * v.qty;
    const sqft = (v.width / 12) * v.length * v.qty;
    return {
      primary: { label: 'Total board feet', value: `${num(total, 2)} BF`, n: total, fmt: 'num', sub: `${num(each, 2)} board feet per board${v.waste > 0 ? `, plus ${num(v.waste, 1)}% waste` : ''}` },
      summary: `${plural(v.qty, 'board')} measuring ${num(v.thickness, 3)} in × ${num(v.width, 3)} in × ${num(v.length, 2)} ft ${v.qty === 1 ? 'contains' : 'contain'} ${num(net, 2)} board feet${v.price > 0 ? `, which costs ${usd(cost)} at ${usd(v.price)} per board foot${v.waste > 0 ? ' with waste' : ''}` : ''}.`,
      items: [
        { label: 'Board feet per board', value: num(each, 3) },
        ...(v.waste > 0 ? [{ label: 'Before waste', value: `${num(net, 2)} BF` }] : []),
        ...(v.price > 0
          ? [
              { label: 'Total cost', value: usd(cost), hint: `${num(total, 2)} BF × ${usd(v.price)}` },
              { label: 'Cost per board', value: usd(each * v.price) },
              { label: 'Equivalent price per linear foot', value: usd((each * v.price) / v.length), hint: 'For comparing with lumber priced by the foot' },
            ]
          : []),
        { label: 'Linear feet', value: num(linear, 2) },
        { label: 'Surface coverage', value: `${num(sqft, 2)} sq ft`, hint: 'Face area of the boards' },
        { label: 'Volume', value: `${num(net / 12, 3)} cu ft`, hint: '12 board feet = 1 cubic foot' },
      ],
      steps: [
        `Board feet per board = ${num(v.thickness, 3)} in × ${num(v.width, 3)} in × ${num(v.length, 2)} ft ÷ 12 = ${num(each, 3)}`,
        `× ${plural(v.qty, 'board')} = ${num(net, 2)} board feet`,
        ...(v.waste > 0 ? [`Add ${num(v.waste, 1)}% waste: ${num(net, 2)} × ${num(1 + v.waste / 100, 3)} = ${num(total, 2)} board feet`] : []),
        ...(v.price > 0 ? [`Cost = ${num(total, 2)} × ${usd(v.price)} = ${usd(cost)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: '8/4 stock (2 in thick)', change: (v) => ({ ...v, thickness: 2 }) },
    { label: '20% waste allowance', change: (v) => ({ ...v, waste: 20 }) },
    { label: '10 ft boards', change: (v) => ({ ...v, length: 10 }) },
  ],
};

export const page: CalcPage = {
  slug: 'board-foot-calculator',
  name: 'Board Foot Calculator',
  category: 'home-diy',
  title: 'Board Foot Calculator: Lumber Volume and Cost',
  description:
    'Free board foot calculator. Enter thickness, width, length and number of boards to get total board feet and lumber cost at your price per board foot.',
  intro: 'Enter the thickness and width in inches, the length in feet and the number of boards to get total board feet and the cost of the lumber.',
  aliases: ['board feet calculator', 'lumber calculator', 'bf calculator', 'hardwood lumber cost', 'bdft', 'board footage'],
  formula: 'Board feet = thickness (in) × width (in) × length (ft) ÷ 12\n           = thickness (in) × width (in) × length (in) ÷ 144',
  sections: [
    {
      heading: 'What a board foot is',
      html: `<p>A board foot is a unit of lumber volume equal to a piece 1 inch thick, 12 inches wide and 12 inches long, which is 144 cubic inches. Hardwood dealers and sawmills price rough lumber by the board foot because boards come in random widths and lengths.</p>
<p>To calculate it, multiply thickness in inches by width in inches by length in feet and divide by 12. If you measured the length in inches, divide by 144 instead.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Ten boards, each 1 in thick, 6 in wide and 8 ft long, at $6.50 per board foot:</p>
<ul>
<li>Board feet per board = 1 × 6 × 8 ÷ 12 = 4</li>
<li>Total = 4 × 10 boards = <strong>40 board feet</strong></li>
<li>Cost = 40 × $6.50 = <strong>$260</strong></li>
</ul>
<p>Each board costs $26, which is the same as $3.25 per linear foot.</p>`,
    },
    {
      heading: 'Quarter sizes and nominal thickness',
      html: `<p>Hardwood thickness is quoted in quarters of an inch, measured when the board is rough sawn.</p>
<table><thead><tr><th>Quarter size</th><th>Rough thickness</th><th>Typical thickness after surfacing</th></tr></thead><tbody>
<tr><td>4/4</td><td>1 in</td><td>13/16 in</td></tr>
<tr><td>5/4</td><td>1.25 in</td><td>1 1/16 in</td></tr>
<tr><td>6/4</td><td>1.5 in</td><td>1 5/16 in</td></tr>
<tr><td>8/4</td><td>2 in</td><td>1 3/4 in</td></tr>
</tbody></table>
<p>You pay for the rough size. A 4/4 board that has been planed to 13/16 in is still billed as 1 in thick, so enter 1 for thickness. Softwood construction lumber works the same way. A 2×4 is counted as 2 in by 4 in for board footage even though it measures 1.5 in by 3.5 in.</p>`,
    },
    {
      heading: 'Buying lumber by the board foot',
      html: `<ul>
<li><strong>Add waste.</strong> You lose wood to end checks, knots, sapwood, saw kerfs and planing. An allowance of 15 to 30% over the finished parts list is common for furniture, and more for lower grades.</li>
<li><strong>Thicker stock costs more per board foot.</strong> 8/4 lumber is usually priced higher than 4/4 of the same species because it takes longer to dry.</li>
<li><strong>Yards round measurements.</strong> Many dealers tally width to the nearest inch or half inch and length to the nearest foot. Ask how your yard measures so your tally matches theirs.</li>
<li><strong>Compare with home center prices.</strong> Big-box stores sell boards by the piece or linear foot. Convert with the price per linear foot figure above to compare.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate board feet?', a: 'Multiply thickness in inches by width in inches by length in feet, then divide by 12. A board 2 in × 8 in × 10 ft is 2 × 8 × 10 ÷ 12 = 13.33 board feet.' },
    { q: 'How many board feet are in a 2x4x8?', a: 'A 2×4 that is 8 ft long contains 2 × 4 × 8 ÷ 12 = 5.33 board feet, using nominal dimensions.' },
    { q: 'What is the difference between a board foot and a linear foot?', a: 'A linear foot measures length only. A board foot measures volume, so it also depends on thickness and width. A 1 × 6 board has 0.5 board feet in each linear foot, and a 1 × 12 has 1.' },
    { q: 'How many board feet are in a cubic foot?', a: 'There are 12 board feet in a cubic foot, because a board foot is 144 cubic inches and a cubic foot is 1,728 cubic inches.' },
    { q: 'Do I use nominal or actual thickness for board feet?', a: 'Use the nominal rough-sawn thickness. Surfaced 4/4 hardwood measures about 13/16 in but is sold as 1 in thick. Boards thinner than 1 in are normally counted as 1 in.' },
  ],
  related: ['square-footage-calculator', 'fence-calculator', 'flooring-calculator', 'volume-calculator', 'unit-price-calculator', 'length-converter'],
  updated: '2026-12-30',
};
