import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

// Standard yields printed on bagged concrete mix (cubic feet of mixed concrete per bag).
const BAGS = [
  { lb: 40, yield: 0.3 },
  { lb: 60, yield: 0.45 },
  { lb: 80, yield: 0.6 },
];

export const calc: CalcLogic = {
  fields: [
    {
      id: 'shape',
      label: 'What are you pouring?',
      type: 'select',
      default: 'slab',
      options: [
        { value: 'slab', label: 'Slab, patio or driveway' },
        { value: 'footing', label: 'Footing or wall' },
        { value: 'column', label: 'Round column or post hole' },
        { value: 'steps', label: 'Steps' },
      ],
    },
    { id: 'length', label: 'Length', type: 'number', default: 10, min: 0.1, max: 10000, suffix: 'ft', half: true, showIf: { shape: 'slab' } },
    { id: 'width', label: 'Width', type: 'number', default: 10, min: 0.1, max: 10000, suffix: 'ft', half: true, showIf: { shape: 'slab' } },
    { id: 'thick', label: 'Thickness', type: 'number', default: 4, min: 0.5, max: 120, suffix: 'in', showIf: { shape: 'slab' }, help: '4 in is standard for patios and walks. Driveways are often 5 to 6 in.' },
    { id: 'flength', label: 'Length', type: 'number', default: 40, min: 0.1, max: 10000, suffix: 'ft', showIf: { shape: 'footing' } },
    { id: 'fwidth', label: 'Width', type: 'number', default: 16, min: 1, max: 240, suffix: 'in', half: true, showIf: { shape: 'footing' } },
    { id: 'fdepth', label: 'Depth or height', type: 'number', default: 8, min: 1, max: 480, suffix: 'in', half: true, showIf: { shape: 'footing' } },
    { id: 'diameter', label: 'Diameter', type: 'number', default: 12, min: 1, max: 240, suffix: 'in', half: true, showIf: { shape: 'column' } },
    { id: 'height', label: 'Height or depth', type: 'number', default: 4, min: 0.1, max: 200, suffix: 'ft', half: true, showIf: { shape: 'column' } },
    { id: 'stepcount', label: 'Number of steps', type: 'number', default: 3, min: 1, max: 30, half: true, showIf: { shape: 'steps' } },
    { id: 'stepwidth', label: 'Stair width', type: 'number', default: 4, min: 0.5, max: 100, suffix: 'ft', half: true, showIf: { shape: 'steps' } },
    { id: 'rise', label: 'Rise per step', type: 'number', default: 7, min: 1, max: 24, suffix: 'in', half: true, showIf: { shape: 'steps' } },
    { id: 'run', label: 'Run (tread depth)', type: 'number', default: 11, min: 1, max: 60, suffix: 'in', half: true, showIf: { shape: 'steps' } },
    { id: 'qty', label: 'Quantity', type: 'number', default: 1, min: 1, max: 1000, half: true, help: 'Identical pours' },
    { id: 'waste', label: 'Waste allowance', type: 'number', default: 10, min: 0, max: 50, suffix: '%', optional: true, half: true },
    { id: 'priceyard', label: 'Ready-mix price per cubic yard', type: 'number', default: 175, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter your local quote.' },
    { id: 'pricebag', label: 'Price per 80 lb bag', type: 'number', default: 6.5, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter the store price.' },
  ],
  compute(v) {
    let each: number; // cubic feet per pour
    let line: string;
    if (v.shape === 'slab') {
      each = v.length * v.width * (v.thick / 12);
      line = `Volume = ${num(v.length, 2)} ft × ${num(v.width, 2)} ft × (${num(v.thick, 2)} in ÷ 12) = ${num(each, 2)} cu ft`;
    } else if (v.shape === 'footing') {
      each = v.flength * (v.fwidth / 12) * (v.fdepth / 12);
      line = `Volume = ${num(v.flength, 2)} ft × (${num(v.fwidth, 2)} in ÷ 12) × (${num(v.fdepth, 2)} in ÷ 12) = ${num(each, 2)} cu ft`;
    } else if (v.shape === 'column') {
      const r = v.diameter / 2 / 12;
      each = Math.PI * r * r * v.height;
      line = `Volume = π × (${num(v.diameter, 2)} in ÷ 2 ÷ 12)² × ${num(v.height, 2)} ft = ${num(each, 2)} cu ft`;
    } else {
      const n = Math.round(v.stepcount);
      const blocks = (n * (n + 1)) / 2;
      each = blocks * (v.rise / 12) * (v.run / 12) * v.stepwidth;
      line = `Steps are stacked blocks: 1 + 2 + ... + ${n} = ${blocks} blocks of ${num(v.rise, 2)} in × ${num(v.run, 2)} in × ${num(v.stepwidth, 2)} ft = ${num(each, 2)} cu ft`;
    }
    const net = each * v.qty;
    const cuft = net * (1 + v.waste / 100);
    const yards = cuft / 27;
    const bags = BAGS.map((b) => ({ ...b, count: Math.ceil(cuft / b.yield - 1e-9) }));
    const bags80 = bags[2].count;
    const costYard = yards * v.priceyard;
    const costBags = bags80 * v.pricebag;
    return {
      primary: { label: 'Concrete needed', value: `${num(yards, 2)} cubic yards`, n: yards, fmt: 'num', sub: `${num(cuft, 2)} cubic feet${v.waste > 0 ? `, including ${num(v.waste, 1)}% waste` : ''}` },
      summary: `You need ${num(yards, 2)} cubic yards of concrete, which is ${plural(bags80, 'bag')} of premixed concrete at 80 lb, or ${num(bags[1].count)} at 60 lb.`,
      items: [
        { label: '80 lb bags', value: num(bags80), hint: '0.60 cu ft each' },
        { label: '60 lb bags', value: num(bags[1].count), hint: '0.45 cu ft each' },
        { label: '40 lb bags', value: num(bags[0].count), hint: '0.30 cu ft each' },
        { label: 'Volume before waste', value: `${num(net, 2)} cu ft`, hint: `${num(net / 27, 2)} cubic yards` },
        ...(v.priceyard > 0 ? [{ label: 'Ready-mix cost', value: usd(costYard), hint: `${num(yards, 2)} cu yd × ${usd(v.priceyard)}. Delivery and short-load fees are extra.` }] : []),
        ...(v.pricebag > 0 ? [{ label: 'Bagged cost (80 lb)', value: usd(costBags), hint: `${num(bags80)} bags × ${usd(v.pricebag)}` }] : []),
      ],
      steps: [
        line,
        ...(v.qty > 1 ? [`× ${num(v.qty)} pours = ${num(net, 2)} cu ft`] : []),
        ...(v.waste > 0 ? [`Add ${num(v.waste, 1)}% waste: ${num(net, 2)} × ${num(1 + v.waste / 100, 3)} = ${num(cuft, 2)} cu ft`] : []),
        `Cubic yards = ${num(cuft, 2)} ÷ 27 = ${num(yards, 2)}`,
        `80 lb bags = ${num(cuft, 2)} ÷ 0.60 = ${num(cuft / 0.6, 2)}, rounded up to ${num(bags80)}`,
      ],
      notes: ['Bag yields are the standard figures printed on premixed concrete: 0.30 cu ft for 40 lb, 0.45 cu ft for 60 lb and 0.60 cu ft for 80 lb.'],
    };
  },
  whatIf: [
    { label: 'Slab 6 in thick', change: (v) => ({ ...v, shape: 'slab', thick: 6 }) },
    { label: 'No waste allowance', change: (v) => ({ ...v, waste: 0 }) },
    { label: 'Two identical pours', change: (v) => ({ ...v, qty: v.qty * 2 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'concrete-calculator',
  name: 'Concrete Calculator',
  category: 'home-diy',
  title: 'Concrete Calculator: Cubic Yards & Bags for Slabs',
  description:
    'Free concrete calculator for slabs, footings, columns and steps. Get cubic yards, cubic feet and the number of 40, 60 and 80 lb bags, with waste and cost.',
  intro: 'Enter the size of your slab, footing, post hole or steps to see how many cubic yards of ready-mix or how many bags of concrete to buy.',
  aliases: ['cement calculator', 'concrete slab calculator', 'concrete bag calculator', 'cubic yards of concrete', 'quikrete calculator', 'how much concrete do i need'],
  formula: 'Slab:      cu ft = length (ft) × width (ft) × thickness (in) ÷ 12\nColumn:    cu ft = π × radius (ft)² × height (ft)\nCubic yards = cu ft ÷ 27\nBags        = cu ft ÷ yield per bag (0.30, 0.45 or 0.60 cu ft)',
  sections: [
    {
      heading: 'How to calculate concrete',
      html: `<p>Concrete is ordered by volume. Work out the volume in cubic feet, then divide by 27 to get cubic yards, because a cubic yard is 3 ft × 3 ft × 3 ft.</p>
<ol>
<li>Pick the shape you are pouring.</li>
<li>Enter the dimensions. Length and width are in feet. Thickness is in inches because that is how slabs are specified.</li>
<li>Leave the waste allowance at 10% unless you have a reason to change it. Uneven subgrade, forms that bow and spillage all use up concrete.</li>
</ol>
<p>Steps are calculated as stacked blocks. The bottom step runs the full depth of the stair, so three steps hold 1 + 2 + 3 = 6 blocks of rise × run × width.</p>`,
    },
    {
      heading: 'Worked example: 10 × 10 ft slab',
      html: `<p>A patio slab 10 ft by 10 ft and 4 in thick:</p>
<ul>
<li>Volume = 10 × 10 × (4 ÷ 12) = 33.33 cubic feet</li>
<li>With 10% waste = 33.33 × 1.10 = 36.67 cubic feet</li>
<li>Cubic yards = 36.67 ÷ 27 = <strong>1.36 cubic yards</strong></li>
<li>80 lb bags = 36.67 ÷ 0.60 = 61.1, so buy <strong>62 bags</strong></li>
</ul>
<p>The same slab takes 82 bags at 60 lb or 123 bags at 40 lb.</p>`,
    },
    {
      heading: 'Bag yields and coverage',
      html: `<table><thead><tr><th>Bag size</th><th>Yield</th><th>Bags per cubic yard</th><th>Covers at 4 in thick</th></tr></thead><tbody>
<tr><td>40 lb</td><td>0.30 cu ft</td><td>90</td><td>0.9 sq ft</td></tr>
<tr><td>60 lb</td><td>0.45 cu ft</td><td>60</td><td>1.35 sq ft</td></tr>
<tr><td>80 lb</td><td>0.60 cu ft</td><td>45</td><td>1.8 sq ft</td></tr>
</tbody></table>
<p>These are the yields bag manufacturers print for standard concrete mix. Fast-setting and specialty mixes can differ slightly, so check the bag.</p>`,
    },
    {
      heading: 'Bags or a ready-mix truck?',
      html: `<p>Bags suit small jobs: post holes, a landing, a short walkway. Mixing is slow, and every 80 lb bag has to be carried, opened, mixed and placed before the previous batch sets.</p>
<p>Many contractors switch to ready-mix at about one cubic yard, which is 45 bags at 80 lb. Ready-mix suppliers usually charge a short-load fee on small orders and may have a minimum, so ask for the delivered price before you compare. Order in quarter-yard steps and round up. Running short in the middle of a pour leaves a cold joint that weakens the slab.</p>
<p>Use a 4 in slab for patios and walkways and 5 to 6 in for driveways that carry vehicles. Local code sets footing sizes and depth below the frost line, so check with your building department before you dig.</p>`,
    },
  ],
  faqs: [
    { q: 'How many 80 lb bags of concrete make a cubic yard?', a: 'It takes 45 bags. One 80 lb bag yields 0.60 cubic feet and a cubic yard is 27 cubic feet, so 27 ÷ 0.60 = 45. You need 60 bags at 60 lb or 90 bags at 40 lb.' },
    { q: 'How much concrete do I need for a 10x10 slab?', a: 'A 10 ft by 10 ft slab 4 in thick needs 33.3 cubic feet, or 1.23 cubic yards. With 10% waste that is 1.36 cubic yards, or 62 bags at 80 lb.' },
    { q: 'How many bags of concrete do I need for a fence post?', a: 'A 10 in wide, 24 in deep hole around a 4x4 post takes about 0.9 cubic feet, which is two 80 lb bags or three 50 lb bags of fast-setting mix. The <a href="/fence-calculator/">fence calculator</a> totals bags for a whole fence line.' },
    { q: 'How thick should a concrete slab be?', a: 'Four inches is standard for patios, walkways and shed floors. Driveways are usually 5 to 6 inches, and anything carrying heavy trucks needs an engineered design.' },
    { q: 'How do I convert cubic feet to cubic yards?', a: 'Divide by 27. For example, 54 cubic feet ÷ 27 = 2 cubic yards.' },
    { q: 'How much extra concrete should I order?', a: 'Order 5 to 10% more than the measured volume. Uneven ground and form movement use up the margin, and a second small delivery costs far more than a little extra on the first.' },
  ],
  related: ['square-footage-calculator', 'gravel-calculator', 'fence-calculator', 'volume-calculator', 'mulch-calculator', 'volume-converter'],
  updated: '2026-12-30',
};
