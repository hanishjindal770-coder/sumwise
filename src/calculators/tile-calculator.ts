import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Area to tile',
      type: 'select',
      segmented: true,
      default: 'dims',
      options: [
        { value: 'dims', label: 'Length × width' },
        { value: 'area', label: 'I know the sq ft' },
      ],
    },
    { id: 'length', label: 'Length', type: 'number', default: 12, min: 0.1, max: 10000, suffix: 'ft', half: true, showIf: { mode: 'dims' } },
    { id: 'width', label: 'Width', type: 'number', default: 10, min: 0.1, max: 10000, suffix: 'ft', half: true, showIf: { mode: 'dims' } },
    { id: 'sqft', label: 'Area', type: 'number', default: 120, min: 0.1, max: 1000000, suffix: 'sq ft', showIf: { mode: 'area' } },
    { id: 'tilelength', label: 'Tile length', type: 'number', default: 24, min: 0.5, max: 120, suffix: 'in', half: true },
    { id: 'tilewidth', label: 'Tile width', type: 'number', default: 12, min: 0.5, max: 120, suffix: 'in', half: true },
    { id: 'gap', label: 'Grout gap', type: 'number', default: 0.125, min: 0, max: 2, suffix: 'in', optional: true, half: true, help: '1/8 in = 0.125, 3/16 in = 0.1875, 1/4 in = 0.25' },
    { id: 'waste', label: 'Waste allowance', type: 'number', default: 10, min: 0, max: 50, suffix: '%', optional: true, half: true, help: '10% straight lay, 15% diagonal' },
    { id: 'perbox', label: 'Tiles per box', type: 'number', default: 8, min: 0, max: 1000, optional: true, half: true, help: 'Optional. Printed on the carton.' },
    { id: 'price', label: 'Price per sq ft', type: 'number', default: 3.5, min: 0, prefix: '$', optional: true, half: true, help: 'Example price. Enter yours.' },
  ],
  compute(v) {
    const area = v.mode === 'dims' ? v.length * v.width : v.sqft;
    const tileSqft = (v.tilelength * v.tilewidth) / 144;
    const moduleSqft = ((v.tilelength + v.gap) * (v.tilewidth + v.gap)) / 144;
    const exact = area / moduleSqft;
    const tiles = Math.ceil(exact * (1 + v.waste / 100) - 1e-9);
    const perBox = Math.floor(v.perbox);
    const hasBox = perBox > 0;
    const boxes = hasBox ? Math.ceil(tiles / perBox) : 0;
    const bought = hasBox ? boxes * perBox : tiles;
    const boughtSqft = bought * tileSqft;
    const cost = boughtSqft * v.price;
    return {
      primary: {
        label: 'Tiles needed',
        value: `${num(tiles)} tiles`,
        n: tiles,
        fmt: 'num',
        sub: hasBox ? `${plural(boxes, 'box', 'boxes')} of ${num(perBox)}` : `${num(tiles * tileSqft, 1)} sq ft of tile`,
      },
      summary: `Covering ${num(area, 1)} sq ft with ${num(v.tilelength, 2)} × ${num(v.tilewidth, 2)} in tile takes ${num(tiles)} tiles including ${num(v.waste, 1)}% waste${hasBox ? `, which is ${plural(boxes, 'box', 'boxes')}` : ''}.`,
      items: [
        { label: 'Area to cover', value: `${num(area, 1)} sq ft` },
        { label: 'Tiles before waste', value: num(exact, 1), hint: `Each tile with its grout joint covers ${num(moduleSqft, 3)} sq ft` },
        ...(hasBox
          ? [
              { label: 'Boxes to buy', value: num(boxes), hint: `${num(bought)} tiles, ${num(boughtSqft, 1)} sq ft` },
              { label: 'Spare tiles after waste', value: num(bought - tiles), hint: 'From rounding up to full boxes' },
            ]
          : []),
        ...(v.price > 0 ? [{ label: 'Tile cost', value: usd(cost), hint: `${num(boughtSqft, 1)} sq ft × ${usd(v.price)}. Thinset, grout and backer board are extra.` }] : []),
      ],
      steps: [
        ...(v.mode === 'dims' ? [`Area = ${num(v.length, 2)} × ${num(v.width, 2)} = ${num(area, 2)} sq ft`] : []),
        `Tile plus grout joint = (${num(v.tilelength, 3)} + ${num(v.gap, 4)}) × (${num(v.tilewidth, 3)} + ${num(v.gap, 4)}) ÷ 144 = ${num(moduleSqft, 4)} sq ft`,
        `Tiles = ${num(area, 2)} ÷ ${num(moduleSqft, 4)} = ${num(exact, 1)}`,
        `Add ${num(v.waste, 1)}% waste: ${num(exact, 1)} × ${num(1 + v.waste / 100, 3)} = ${num(exact * (1 + v.waste / 100), 2)}, rounded up to ${num(tiles)}`,
        ...(hasBox ? [`Boxes = ${num(tiles)} ÷ ${num(perBox)} = ${num(tiles / perBox, 2)}, rounded up to ${num(boxes)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: '15% waste (diagonal layout)', change: (v) => ({ ...v, waste: 15 }) },
    { label: '12 × 12 in tile', change: (v) => ({ ...v, tilelength: 12, tilewidth: 12 }) },
    { label: '3 × 6 in subway tile', change: (v) => ({ ...v, tilelength: 6, tilewidth: 3 }) },
  ],
};

export const page: CalcPage = {
  slug: 'tile-calculator',
  name: 'Tile Calculator',
  category: 'home-diy',
  title: 'Tile Calculator: Tiles, Boxes & Cost for Floor or Wall',
  description:
    'Free tile calculator for floors, walls and backsplashes. Enter the area, tile size, grout gap and waste to get the tiles and boxes to buy and the cost.',
  intro: 'Enter the area, the tile size in inches and the grout gap. The calculator gives the number of tiles and full boxes to buy, with a waste allowance.',
  aliases: ['how many tiles do i need', 'floor tile calculator', 'backsplash calculator', 'wall tile calculator', 'tile estimator', 'subway tile calculator'],
  formula: 'Tiles = area (sq ft) × 144 ÷ [(tile length + gap) × (tile width + gap)] × (1 + waste %)\nBoxes = tiles ÷ tiles per box, rounded up',
  sections: [
    {
      heading: 'How to work out how many tiles you need',
      html: `<p>Find the area in square feet, then divide by the area one tile covers. A tile covers its own face plus half the grout joint on every side, which is the same as adding one grout gap to its length and one to its width.</p>
<ol>
<li>Measure the floor or wall in feet and multiply length by width. For a backsplash, measure each section and add them with the <a href="/square-footage-calculator/">square footage calculator</a>.</li>
<li>Enter the tile size in inches. Use the actual size on the carton. A tile sold as 12 × 24 is often a little smaller, about 11.75 × 23.75 in.</li>
<li>Enter the grout gap. A gap of 1/8 in is common for rectified porcelain and 3/16 in for standard ceramic.</li>
<li>Add waste, then round up to full boxes.</li>
</ol>`,
    },
    {
      heading: 'Worked example: 12 × 10 ft floor',
      html: `<p>A 12 ft by 10 ft bathroom floor with 12 × 24 in tile and a 1/8 in grout joint:</p>
<ul>
<li>Area = 12 × 10 = 120 sq ft</li>
<li>Tile plus joint = 24.125 × 12.125 ÷ 144 = 2.0313 sq ft</li>
<li>Tiles = 120 ÷ 2.0313 = 59.1</li>
<li>With 10% waste = 59.1 × 1.10 = 64.98, rounded up to <strong>65 tiles</strong></li>
<li>At 8 tiles per box = 65 ÷ 8 = 8.13, so buy <strong>9 boxes</strong></li>
</ul>
<p>Nine boxes hold 72 tiles, or 144 sq ft. At $3.50 per square foot the tile costs $504.</p>`,
    },
    {
      heading: 'How much waste to allow',
      html: `<table><thead><tr><th>Layout</th><th>Typical waste</th></tr></thead><tbody>
<tr><td>Straight grid or brick pattern, simple room</td><td>10%</td></tr>
<tr><td>Diagonal layout</td><td>15%</td></tr>
<tr><td>Herringbone, many corners, or large-format tile in a small room</td><td>15 to 20%</td></tr>
</tbody></table>
<p>Waste covers the cut pieces at walls, tiles that break while cutting and a few that arrive chipped. Large tiles in a small room waste more, because each cut throws away a bigger offcut.</p>`,
    },
    {
      heading: 'Buying tips',
      html: `<ul>
<li><strong>Buy everything at once.</strong> Tile is made in lots, and shade and size vary slightly between them. Check that the lot and shade numbers on the cartons match.</li>
<li><strong>Keep a few spares.</strong> A matching tile is hard to find years later when one cracks.</li>
<li><strong>Ask about returns.</strong> Many stores take back unopened boxes, which makes rounding up low risk.</li>
<li><strong>Budget for setting materials.</strong> Thinset mortar, grout, spacers, sealer and, on floors, backer board or an uncoupling membrane are not part of the tile price.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How many 12x12 tiles do I need for 100 square feet?', a: 'A 12 × 12 in tile covers one square foot, so 100 sq ft takes about 100 tiles before waste. With a 1/8 in grout joint and 10% waste, buy 108 tiles.' },
    { q: 'How much extra tile should I buy?', a: 'Buy 10% extra for a straight layout and 15% for diagonal or herringbone patterns. Small rooms with large tiles and rooms with many corners need the higher figure.' },
    { q: 'How many subway tiles are in a square foot?', a: 'A 3 × 6 in subway tile is 18 square inches, so 8 tiles make one square foot. With a 1/8 in grout joint it works out to about 7.5 tiles per square foot.' },
    { q: 'Does the grout gap change how many tiles I need?', a: 'Slightly. A 1/8 in joint on 12 × 12 in tile reduces the count by about 2%. On small mosaics and subway tile the joint matters more, about 6% for 3 × 6 in tile.' },
    { q: 'How do I calculate tile for a wall or backsplash?', a: 'Multiply the width by the height of each section in feet, subtract windows and large openings, and enter the total as the area. A backsplash 18 in high and 10 ft long is 1.5 × 10 = 15 sq ft.' },
  ],
  related: ['square-footage-calculator', 'flooring-calculator', 'paint-calculator', 'drywall-calculator', 'area-calculator'],
  updated: '2026-12-30',
};
