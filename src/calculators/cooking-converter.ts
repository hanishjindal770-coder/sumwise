import type { CalcLogic, CalcPage } from '../lib/types';
import { fmtUnit } from '../lib/units';

// Grams per US cup. Approximate: the weight of a cup of a dry ingredient depends on how it is filled.
const INGREDIENTS: Record<string, { name: string; gPerCup: number }> = {
  water: { name: 'Water', gPerCup: 237 },
  milk: { name: 'Milk', gPerCup: 245 },
  flour: { name: 'All-purpose flour', gPerCup: 120 },
  breadflour: { name: 'Bread flour', gPerCup: 120 },
  wholewheat: { name: 'Whole wheat flour', gPerCup: 113 },
  sugar: { name: 'Granulated sugar', gPerCup: 200 },
  brownsugar: { name: 'Brown sugar (packed)', gPerCup: 213 },
  powdered: { name: 'Powdered sugar', gPerCup: 113 },
  butter: { name: 'Butter', gPerCup: 227 },
  oil: { name: 'Vegetable oil', gPerCup: 218 },
  honey: { name: 'Honey', gPerCup: 340 },
  oats: { name: 'Rolled oats', gPerCup: 90 },
  cocoa: { name: 'Cocoa powder (unsweetened)', gPerCup: 85 },
};
// Volume units in milliliters; weight units in grams.
const VOL: Record<string, { name: string; ml: number }> = {
  tsp: { name: 'teaspoons', ml: 4.92892159375 },
  tbsp: { name: 'tablespoons', ml: 14.78676478125 },
  floz: { name: 'fluid ounces', ml: 29.5735295625 },
  cup: { name: 'cups', ml: 236.5882365 },
  ml: { name: 'milliliters', ml: 1 },
  l: { name: 'liters', ml: 1000 },
};
const WT: Record<string, { name: string; g: number }> = {
  g: { name: 'grams', g: 1 },
  oz: { name: 'ounces (weight)', g: 28.349523125 },
  lb: { name: 'pounds', g: 453.59237 },
  kg: { name: 'kilograms', g: 1000 },
};
const UNIT_OPTIONS = [...Object.entries(VOL).map(([value, x]) => ({ value, label: x.name[0].toUpperCase() + x.name.slice(1) })), ...Object.entries(WT).map(([value, x]) => ({ value, label: x.name[0].toUpperCase() + x.name.slice(1) }))];

export const calc: CalcLogic = {
  fields: [
    { id: 'amount', label: 'Amount', type: 'number', default: 2, min: 0, max: 1000000 },
    { id: 'from', label: 'From', type: 'select', default: 'cup', half: true, options: UNIT_OPTIONS },
    { id: 'to', label: 'To', type: 'select', default: 'g', half: true, options: UNIT_OPTIONS },
    { id: 'ingredient', label: 'Ingredient', type: 'select', default: 'flour', options: Object.entries(INGREDIENTS).map(([value, x]) => ({ value, label: x.name })), help: 'Needed only when converting between volume (cups, spoons) and weight (grams, ounces).' },
    { id: 'scale', label: 'Scale the recipe by', type: 'number', default: 1, min: 0.01, max: 100, suffix: '×', help: 'Use 0.5 to halve or 2 to double.' },
  ],
  compute(v) {
    const ing = INGREDIENTS[v.ingredient];
    const gPerMl = ing.gPerCup / VOL.cup.ml;
    const amount = v.amount * v.scale;
    const ml = VOL[v.from] ? amount * VOL[v.from].ml : (amount * WT[v.from].g) / gPerMl;
    const grams = ml * gPerMl;
    const outOf = (id: string) => (VOL[id] ? ml / VOL[id].ml : grams / WT[id].g);
    const name = (id: string) => (VOL[id] ?? WT[id]).name;
    const out = outOf(v.to);
    const crosses = !!VOL[v.from] !== !!VOL[v.to];
    const scaled = v.scale !== 1 ? ` (${fmtUnit(v.amount)} × ${fmtUnit(v.scale)})` : '';
    return {
      primary: { label: `${fmtUnit(amount)} ${name(v.from)}${crosses ? ` of ${ing.name.toLowerCase()}` : ''}`, value: `${fmtUnit(Number(out.toPrecision(4)))} ${name(v.to)}`, n: out },
      summary: crosses
        ? `${fmtUnit(amount)} ${name(v.from)} of ${ing.name.toLowerCase()} is about ${fmtUnit(Number(out.toPrecision(3)))} ${name(v.to)}. Weights of dry ingredients vary with how the cup is filled.`
        : `${fmtUnit(amount)} ${name(v.from)} equals ${fmtUnit(Number(out.toPrecision(4)))} ${name(v.to)}.`,
      items: [...Object.keys(VOL), ...Object.keys(WT)]
        .filter((id) => id !== v.to && id !== v.from)
        .map((id) => ({ label: name(id)[0].toUpperCase() + name(id).slice(1), value: fmtUnit(Number(outOf(id).toPrecision(4))), hint: !!VOL[id] !== !!VOL[v.from] ? `for ${ing.name.toLowerCase()}` : undefined })),
      steps: [
        ...(v.scale !== 1 ? [`Scaled amount = ${fmtUnit(v.amount)} × ${fmtUnit(v.scale)} = ${fmtUnit(amount)} ${name(v.from)}`] : []),
        ...(crosses ? [`1 cup of ${ing.name.toLowerCase()} weighs about ${ing.gPerCup} g`] : []),
        VOL[v.from] ? `${fmtUnit(amount)} ${name(v.from)} = ${fmtUnit(Number(ml.toPrecision(5)))} mL` : `${fmtUnit(amount)} ${name(v.from)} = ${fmtUnit(Number(grams.toPrecision(5)))} g`,
        `Result${scaled} = ${fmtUnit(Number(out.toPrecision(4)))} ${name(v.to)}`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'cooking-converter',
  name: 'Cooking Converter',
  category: 'conversions',
  title: 'Cooking Converter: Cups to Grams, Tbsp, Oz & mL',
  description: 'Free cooking measurement converter. Convert cups to grams for flour, sugar and butter, and switch between teaspoons, tablespoons, ounces and milliliters.',
  intro: 'Convert recipe measurements between cups, spoons, fluid ounces, milliliters, grams and ounces, with ingredient weights for baking. Scale a recipe up or down at the same time.',
  aliases: ['cups to grams', 'grams to cups', 'tablespoons to cups', 'recipe converter', 'baking conversion', 'kitchen converter', 'tsp to tbsp', 'recipe scaler'],
  popular: true,
  sections: [
    {
      heading: 'US kitchen measures',
      html: `<table><thead><tr><th>Measure</th><th>Equals</th><th>Metric</th></tr></thead><tbody>
<tr><td>1 tablespoon</td><td>3 teaspoons</td><td>14.8 mL</td></tr>
<tr><td>1 fluid ounce</td><td>2 tablespoons</td><td>29.6 mL</td></tr>
<tr><td>1/4 cup</td><td>4 tablespoons</td><td>59 mL</td></tr>
<tr><td>1/3 cup</td><td>5 tablespoons + 1 teaspoon</td><td>79 mL</td></tr>
<tr><td>1/2 cup</td><td>8 tablespoons</td><td>118 mL</td></tr>
<tr><td>1 cup</td><td>16 tablespoons, 8 fluid ounces</td><td>237 mL</td></tr>
<tr><td>1 pint</td><td>2 cups</td><td>473 mL</td></tr>
<tr><td>1 quart</td><td>4 cups</td><td>946 mL</td></tr>
<tr><td>1 gallon</td><td>16 cups</td><td>3.79 L</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Cups to grams for common ingredients',
      html: `<p>A cup measures volume and a gram measures weight, so the conversion depends on the ingredient. A cup of honey weighs almost three times as much as a cup of flour.</p>
<table><thead><tr><th>Ingredient</th><th>1 cup</th><th>1 tablespoon</th></tr></thead><tbody>${Object.values(INGREDIENTS)
        .map((i) => `<tr><td>${i.name}</td><td>${i.gPerCup} g</td><td>${fmtUnit(Number((i.gPerCup / 16).toPrecision(2)))} g</td></tr>`)
        .join('')}</tbody></table>
<p>Flour weights assume the spoon-and-level method: spoon flour into the cup and level it off. Scooping straight from the bag packs in up to 25% more, which is the most common reason baked goods turn out dry.</p>`,
    },
    {
      heading: 'Why bakers weigh ingredients',
      html: `<p>Weighing is faster and more repeatable than measuring by volume. Two people measuring “1 cup of flour” can differ by 30 grams, but 120 grams is always 120 grams. A digital kitchen scale also means fewer cups and spoons to wash: put the bowl on the scale, press tare, and add each ingredient in turn.</p>
<p>Liquids are more forgiving. Water, milk and broth all weigh close to 1 gram per milliliter, so 1 cup is about 240 grams.</p>`,
    },
    {
      heading: 'Scaling a recipe',
      html: `<p>Enter a scale factor to resize a recipe: 0.5 for half, 2 for double, 1.5 for one and a half. Ingredient amounts scale directly. Cooking time and pan size do not. A doubled cake needs two pans or a larger one, and thicker batters take longer to cook through. Seasonings such as salt and spices are best scaled a little under and adjusted to taste.</p>`,
    },
  ],
  faqs: [
    { q: 'How many grams are in a cup of flour?', a: 'A cup of all-purpose flour weighs about 120 grams when spooned into the cup and leveled. Scooped flour can weigh 140 grams or more.' },
    { q: 'How many grams are in a cup of sugar?', a: 'A cup of granulated sugar weighs about 200 grams. Packed brown sugar is about 213 grams and powdered sugar about 113 grams.' },
    { q: 'How many tablespoons are in a cup?', a: 'There are 16 tablespoons in a US cup, so 1/4 cup is 4 tablespoons and 1/3 cup is 5 tablespoons plus 1 teaspoon.' },
    { q: 'How many teaspoons are in a tablespoon?', a: 'There are 3 teaspoons in a tablespoon.' },
    { q: 'How much does a stick of butter weigh?', a: 'One US stick of butter is 1/2 cup, 8 tablespoons, 4 ounces or 113 grams.' },
    { q: 'Is a fluid ounce the same as an ounce?', a: 'No. A fluid ounce measures volume and an ounce measures weight. They are close for water (1 fl oz weighs about 1.04 oz) but not for most ingredients: a cup of flour is 8 fluid ounces by volume and only about 4.25 ounces by weight.' },
  ],
  related: ['volume-converter', 'weight-converter', 'temperature-converter', 'ratio-calculator', 'fraction-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'King Arthur Baking: Ingredient weight chart', url: 'https://www.kingarthurbaking.com/learn/ingredient-weight-chart' },
    { label: 'NIST: Metric cooking resources', url: 'https://www.nist.gov/pml/owm/metric-si/metric-cooking-resources' },
  ],
};
