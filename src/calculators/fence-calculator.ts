import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

// Mixed volume per bag in cubic feet.
const BAGS: Record<string, { label: string; yield: number }> = {
  '50': { label: '50 lb fast-setting', yield: 0.375 },
  '60': { label: '60 lb', yield: 0.45 },
  '80': { label: '80 lb', yield: 0.6 },
};
const POST_IN = 3.5; // actual size of a 4x4 post
const STOCK_POSTS = [6, 8, 10, 12, 14, 16];

export const calc: CalcLogic = {
  fields: [
    { id: 'length', label: 'Fence length', type: 'number', default: 100, min: 1, max: 100000, suffix: 'ft', half: true },
    { id: 'height', label: 'Fence height', type: 'number', default: 6, min: 1, max: 12, suffix: 'ft', half: true },
    { id: 'spacing', label: 'Post spacing', type: 'number', default: 8, min: 2, max: 12, suffix: 'ft', half: true, help: '8 ft is standard for wood. Use 6 ft in high wind.' },
    {
      id: 'rails',
      label: 'Rails per section',
      type: 'select',
      segmented: true,
      default: '3',
      half: true,
      options: [
        { value: '2', label: '2' },
        { value: '3', label: '3' },
        { value: '4', label: '4' },
      ],
    },
    { id: 'picket', label: 'Picket width', type: 'number', default: 5.5, min: 0.5, max: 24, suffix: 'in', half: true, help: 'A 1×6 picket is 5.5 in wide. A 1×4 is 3.5 in.' },
    { id: 'gap', label: 'Gap between pickets', type: 'number', default: 0, min: 0, max: 24, suffix: 'in', optional: true, half: true, help: '0 for a privacy fence' },
    { id: 'hole', label: 'Post hole diameter', type: 'number', default: 10, min: 4, max: 36, suffix: 'in', half: true, help: 'About 3 times the post width' },
    {
      id: 'bag',
      label: 'Concrete bag size',
      type: 'select',
      default: '50',
      half: true,
      options: Object.entries(BAGS).map(([value, b]) => ({ value, label: b.label })),
    },
    { id: 'waste', label: 'Extra pickets for waste', type: 'number', default: 5, min: 0, max: 50, suffix: '%', optional: true },
    { id: 'pricepicket', label: 'Price per picket', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional' },
    { id: 'pricepost', label: 'Price per post', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional' },
    { id: 'pricerail', label: 'Price per rail', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional' },
    { id: 'pricebag', label: 'Price per bag of concrete', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true, help: 'Optional' },
  ],
  compute(v) {
    const sections = Math.ceil(v.length / v.spacing - 1e-9);
    const posts = sections + 1;
    const railsPer = Number(v.rails) || 3;
    const rails = sections * railsPer;
    const exactPickets = (v.length * 12) / (v.picket + v.gap);
    const pickets = Math.ceil(exactPickets * (1 + v.waste / 100) - 1e-9);
    // Rule of thumb: bury one third of the above-ground height, and never less than 24 in.
    const depth = Math.max(24, (v.height * 12) / 3);
    if (v.hole <= POST_IN * Math.SQRT2) return { error: 'The post hole is too narrow for a 4x4 post. Enter a diameter of at least 6 inches. About 10 to 12 inches is typical.' };
    const perHole = (Math.PI * (v.hole / 2) ** 2 * depth - POST_IN * POST_IN * depth) / 1728;
    const concrete = perHole * posts;
    const bag = BAGS[v.bag] ?? BAGS['50'];
    const bags = Math.ceil(concrete / bag.yield - 1e-9);
    const postLen = v.height + depth / 12;
    const stock = STOCK_POSTS.find((s) => s >= postLen - 1e-9);
    const cost = pickets * v.pricepicket + posts * v.pricepost + rails * v.pricerail + bags * v.pricebag;
    return {
      primary: { label: 'Pickets', value: plural(pickets, 'picket'), n: pickets, fmt: 'num', sub: `${plural(posts, 'post')}, ${plural(rails, 'rail')}, ${plural(bags, 'bag')} of concrete` },
      summary: `A ${num(v.length, 1)} ft fence with posts every ${num(v.spacing, 1)} ft has ${plural(sections, 'section')}. Buy ${plural(posts, 'post')}, ${plural(rails, 'rail')}, ${plural(pickets, 'picket')} and ${plural(bags, 'bag')} of ${bag.label} concrete.`,
      items: [
        { label: 'Posts', value: num(posts), hint: `${num(sections)} sections + 1. Add one for each gate.` },
        { label: 'Post length', value: stock ? `${num(stock)} ft` : `${num(postLen, 1)} ft`, hint: `${num(v.height, 1)} ft above ground + ${num(depth, 0)} in in the ground` },
        { label: 'Rails', value: num(rails), hint: `${num(sections)} sections × ${railsPer}, each ${num(v.spacing, 1)} ft long` },
        { label: 'Pickets', value: num(pickets), hint: `${num(exactPickets, 1)} before ${num(v.waste, 1)}% waste` },
        { label: 'Concrete', value: `${plural(bags, 'bag')} (${bag.label})`, hint: `${num(perHole, 2)} cu ft per hole, ${num(concrete, 1)} cu ft in total` },
        { label: 'Post hole size', value: `${num(v.hole, 1)} in wide × ${num(depth, 0)} in deep`, hint: 'Go deeper where the frost line or local code requires it' },
        ...(cost > 0 ? [{ label: 'Material cost', value: usd(cost), hint: 'From the prices you entered. Gates, fasteners and stain are extra.' }] : []),
      ],
      steps: [
        `Sections = ${num(v.length, 2)} ft ÷ ${num(v.spacing, 2)} ft = ${num(v.length / v.spacing, 2)}, rounded up to ${num(sections)}`,
        `Posts = ${num(sections)} + 1 = ${num(posts)}   |   Rails = ${num(sections)} × ${railsPer} = ${num(rails)}`,
        `Pickets = ${num(v.length, 2)} ft × 12 ÷ (${num(v.picket, 3)} + ${num(v.gap, 3)}) in = ${num(exactPickets, 1)}; with ${num(v.waste, 1)}% waste, ${num(pickets)}`,
        `Hole depth = the larger of 24 in and ${num(v.height, 1)} ft × 12 ÷ 3 = ${num(depth, 0)} in`,
        `Concrete per hole = (π × ${num(v.hole / 2, 2)}² − 3.5²) × ${num(depth, 0)} ÷ 1,728 = ${num(perHole, 2)} cu ft`,
        `Bags = ${num(perHole, 2)} × ${num(posts)} posts ÷ ${num(bag.yield, 3)} cu ft per bag = ${num(concrete / bag.yield, 1)}, rounded up to ${num(bags)}`,
      ],
      notes: ['Assumes a straight run with 4x4 posts. Add a post for each corner that does not fall on the spacing, and for each gate.'],
    };
  },
  whatIf: [
    { label: 'Posts every 6 ft', change: (v) => ({ ...v, spacing: 6 }) },
    { label: '1×4 pickets (3.5 in)', change: (v) => ({ ...v, picket: 3.5 }) },
    { label: '1 in gap between pickets', change: (v) => ({ ...v, gap: 1 }) },
  ],
};

export const page: CalcPage = {
  slug: 'fence-calculator',
  name: 'Fence Calculator',
  category: 'home-diy',
  title: 'Fence Calculator: Posts, Rails, Pickets & Concrete',
  description:
    'Free fence calculator for wood fences. Enter length, height and post spacing to get the posts, rails, pickets and bags of concrete to buy, plus cost.',
  intro: 'Enter the fence length, height and post spacing to get a materials list for a wood fence: posts, rails, pickets and concrete for the post holes.',
  aliases: ['fence material calculator', 'picket calculator', 'fence post calculator', 'privacy fence calculator', 'wood fence calculator', 'how many fence posts do i need', 'fence estimator'],
  formula: 'Sections = fence length ÷ post spacing, rounded up\nPosts    = sections + 1\nRails    = sections × rails per section\nPickets  = fence length (in) ÷ (picket width + gap), rounded up',
  sections: [
    {
      heading: 'How the fence materials are calculated',
      html: `<ul>
<li><strong>Posts:</strong> divide the length by the post spacing and round up to get the number of sections, then add one post to close the last section.</li>
<li><strong>Rails:</strong> the horizontal boards between posts. Each section gets two, three or four. Use two rails for fences up to 4 ft high and three for 6 ft. Fences 8 ft high usually get four.</li>
<li><strong>Pickets:</strong> divide the fence length in inches by the picket width plus the gap. Use the actual width. A 1×6 picket measures 5.5 in and a 1×4 measures 3.5 in.</li>
<li><strong>Concrete:</strong> the volume of each round hole minus the post, multiplied by the number of posts.</li>
</ul>
<p>The calculator assumes one straight run. For a yard with several sides, enter the total length, then add one post for each corner that does not land on the spacing and one for each gate.</p>`,
    },
    {
      heading: 'Worked example: 100 ft privacy fence',
      html: `<p>A 100 ft fence, 6 ft high, with posts 8 ft apart, three rails and 1×6 pickets set tight:</p>
<ul>
<li>Sections = 100 ÷ 8 = 12.5, rounded up to 13</li>
<li>Posts = 13 + 1 = <strong>14 posts</strong>, each 8 ft long</li>
<li>Rails = 13 × 3 = <strong>39 rails</strong></li>
<li>Pickets = 1,200 in ÷ 5.5 in = 218.2. With 5% waste, <strong>230 pickets</strong></li>
<li>Each hole is 10 in wide and 24 in deep and takes 0.92 cubic feet of concrete around a 4x4 post</li>
<li>Concrete = 0.92 × 14 = 12.9 cubic feet, which is <strong>35 bags</strong> of 50 lb fast-setting mix</li>
</ul>`,
    },
    {
      heading: 'Post depth and hole size',
      html: `<p>Two rules of thumb set the post hole:</p>
<ul>
<li><strong>Depth:</strong> bury a length equal to at least one third of the fence height, with a 24 in minimum. A 6 ft fence uses 8 ft posts set 2 ft deep. The calculator applies this rule.</li>
<li><strong>Diameter:</strong> about three times the post width, which is 10 to 12 in for a 4x4 post.</li>
</ul>
<p>In cold climates, set posts below the local frost line so that frost heave does not lift them. That can mean holes 36 to 48 in deep and longer posts. Your building department can give you the frost depth and any limits on fence height. Many places cap back yard fences at 6 ft and front yard fences at 4 ft or lower.</p>
<p>A 50 lb bag of fast-setting concrete yields about 0.375 cubic feet, a 60 lb bag of standard mix 0.45 and an 80 lb bag 0.60.</p>`,
    },
    {
      heading: 'Before you buy',
      html: `<ul>
<li><strong>Call 811</strong> a few days before you dig. The free service marks buried utility lines.</li>
<li><strong>Confirm the property line</strong> and check for homeowner association rules and permit requirements.</li>
<li><strong>Use ground-contact rated lumber for posts.</strong> Pressure-treated posts carry a use category on the end tag. Look for UC4A or higher.</li>
<li><strong>Space posts evenly.</strong> If the last section comes out short, reduce the spacing a little along the whole run so that every section matches.</li>
<li><strong>Buy fasteners rated for treated lumber.</strong> Use hot-dip galvanized or stainless steel nails and screws.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How many fence posts do I need for 100 feet?', a: 'With posts 8 ft apart, 100 ft takes 13 sections and 14 posts. At 6 ft spacing it takes 17 sections and 18 posts.' },
    { q: 'How many pickets do I need for 100 feet of fence?', a: 'For a privacy fence with 5.5 in wide pickets and no gap, 100 ft takes 219 pickets, or 230 with 5% extra. With 3.5 in pickets it takes 343 before waste.' },
    { q: 'How deep should a fence post be?', a: 'Bury at least one third of the fence height and never less than 24 in. A 6 ft fence needs holes about 2 ft deep with 8 ft posts. Go below the frost line in cold climates.' },
    { q: 'How many bags of concrete do I need per fence post?', a: 'A 10 in wide, 24 in deep hole around a 4x4 post takes about 0.92 cubic feet, which is three 50 lb bags of fast-setting mix or two 80 lb bags.' },
    { q: 'How far apart should fence posts be?', a: 'Space wood fence posts 6 to 8 ft apart. Eight feet is standard because rails are sold in 8 ft lengths. Use closer spacing for tall fences and windy sites.' },
  ],
  related: ['concrete-calculator', 'board-foot-calculator', 'square-footage-calculator', 'gravel-calculator', 'paint-calculator'],
  updated: '2026-12-30',
};
