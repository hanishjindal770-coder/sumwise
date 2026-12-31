import type { CalcLogic, CalcPage } from '../lib/types';

/** Up to 10 significant digits with no floating-point noise. */
function f(n: number): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(9).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/** Percent with at most 4 decimals. */
const pc = (n: number): string => `${parseFloat(n.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 })}%`;

const gcd = (a: number, b: number): number => {
  while (b) [a, b] = [b, a % b];
  return a;
};

/** Reduce a:b to whole numbers in lowest terms. Decimals are cleared by multiplying both sides by a power of 10. */
function simplify(a: number, b: number): { a: number; b: number; scale: number; g: number } | null {
  let scale = 1;
  let x = a;
  let y = b;
  for (let i = 0; i < 9 && (!Number.isInteger(x) || !Number.isInteger(y)); i++) {
    scale *= 10;
    x = Math.round(a * scale * 1e6) / 1e6;
    y = Math.round(b * scale * 1e6) / 1e6;
  }
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return null;
  const g = gcd(x, y) || 1;
  return { a: x / g, b: y / g, scale, g };
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'What do you want to do?',
      type: 'select',
      default: 'simplify',
      options: [
        { value: 'simplify', label: 'Simplify a ratio A : B' },
        { value: 'solve', label: 'Solve a proportion A : B = C : X' },
        { value: 'scale', label: 'Scale a ratio up or down' },
      ],
    },
    { id: 'a', label: 'A', type: 'number', default: 12, min: 0, half: true },
    { id: 'b', label: 'B', type: 'number', default: 18, min: 0, half: true },
    { id: 'c', label: 'C', type: 'number', default: 30, min: 0, showIf: { mode: 'solve' }, help: 'The calculator finds X so that A : B = C : X' },
    { id: 'k', label: 'Scale factor', type: 'number', default: 2.5, min: 0, showIf: { mode: 'scale' }, help: 'Above 1 scales up, below 1 scales down. Use 0.5 to halve.' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const a = v.a as number;
    const b = v.b as number;
    if (a === 0 && b === 0) return { error: 'Both sides of the ratio are zero. Enter a value greater than zero for A or B.' };
    const s = simplify(a, b);
    const simple = s ? `${f(s.a)} : ${f(s.b)}` : `${f(a)} : ${f(b)}`;
    const total = a + b;

    if (v.mode === 'solve') {
      const c = v.c as number;
      if (a === 0) return { error: 'A cannot be zero when solving a proportion, because the calculation divides by A.' };
      const x = (b * c) / a;
      return {
        primary: { label: `X in ${f(a)} : ${f(b)} = ${f(c)} : X`, value: f(x), n: x },
        summary: `${f(a)} is to ${f(b)} as ${f(c)} is to ${f(x)}.`,
        items: [
          { label: 'Completed proportion', value: `${f(a)} : ${f(b)} = ${f(c)} : ${f(x)}` },
          { label: 'Both ratios simplify to', value: simple },
          { label: 'Scale factor from A to C', value: `× ${f(c / a)}` },
          { label: 'B for each 1 of A', value: f(b / a) },
        ],
        steps: [
          `Write the proportion as fractions: ${f(a)}/${f(b)} = ${f(c)}/X`,
          `Cross-multiply: ${f(a)} × X = ${f(b)} × ${f(c)} = ${f(b * c)}`,
          `Divide both sides by ${f(a)}: X = ${f(b * c)} ÷ ${f(a)} = ${f(x)}`,
          `Check: ${f(a)} ÷ ${f(b)} ${b ? `= ${f(a / b)}` : ''} and ${f(c)} ÷ ${f(x)} ${x ? `= ${f(c / x)}` : ''}`.replace(/\s+/g, ' ').trim(),
        ],
      };
    }

    if (v.mode === 'scale') {
      const k = v.k as number;
      if (k === 0) return { error: 'The scale factor cannot be zero. Enter a number such as 2 to double the ratio or 0.5 to halve it.' };
      const na = a * k;
      const nb = b * k;
      return {
        primary: { label: `${f(a)} : ${f(b)} scaled by ${f(k)}`, value: `${f(na)} : ${f(nb)}`, n: na },
        summary: `Multiplying both sides of ${f(a)} : ${f(b)} by ${f(k)} gives ${f(na)} : ${f(nb)}, which is the same ratio.`,
        items: [
          { label: 'New A', value: f(na) },
          { label: 'New B', value: f(nb) },
          { label: 'New total', value: f(na + nb), hint: `Was ${f(total)}` },
          { label: 'Simplest form', value: simple },
        ],
        steps: [
          `Multiply A by the scale factor: ${f(a)} × ${f(k)} = ${f(na)}`,
          `Multiply B by the scale factor: ${f(b)} × ${f(k)} = ${f(nb)}`,
          `The scaled ratio is ${f(na)} : ${f(nb)}`,
          `Both sides were multiplied by the same number, so the ratio still simplifies to ${simple}`,
        ],
      };
    }

    if (!s) return { error: 'Those values have too many decimal places to simplify exactly. Round them to 6 decimal places or fewer.' };
    const steps: string[] = [];
    if (s.scale > 1) steps.push(`Clear the decimals by multiplying both sides by ${f(s.scale)}: ${f(a * s.scale)} : ${f(b * s.scale)}`);
    const wa = s.a * s.g;
    const wb = s.b * s.g;
    steps.push(`Find the greatest common factor of ${f(wa)} and ${f(wb)}: ${f(s.g)}`);
    if (s.g > 1) steps.push(`Divide both sides by ${f(s.g)}: ${f(wa)} ÷ ${f(s.g)} = ${f(s.a)}, and ${f(wb)} ÷ ${f(s.g)} = ${f(s.b)}`);
    else steps.push('The greatest common factor is 1, so the ratio is already in simplest form.');
    steps.push(`Simplest form: ${simple}`);
    steps.push(`Shares of the whole: ${f(a)} ÷ ${f(total)} = ${pc((a / total) * 100)} and ${f(b)} ÷ ${f(total)} = ${pc((b / total) * 100)}`);
    return {
      primary: { label: `${f(a)} : ${f(b)} simplified`, value: simple, n: b ? a / b : undefined },
      summary: `${f(a)} : ${f(b)} reduces to ${simple}${s.g > 1 ? ` after dividing both sides by ${f(s.g)}` : ''}.`,
      items: [
        ...(a > 0 ? [{ label: 'As 1 : n', value: `1 : ${f(b / a)}` }] : []),
        ...(b > 0 ? [{ label: 'As n : 1', value: `${f(a / b)} : 1` }] : []),
        ...(b > 0 ? [{ label: 'As a fraction', value: s.b === 1 ? f(s.a) : `${f(s.a)}/${f(s.b)}`, hint: `Decimal ${f(a / b)}` }] : []),
        { label: 'A as a share of the total', value: pc((a / total) * 100) },
        { label: 'B as a share of the total', value: pc((b / total) * 100) },
      ],
      chart: { type: 'donut', segments: [{ label: 'A', value: a }, { label: 'B', value: b }] },
      chartTitle: 'Parts of the whole',
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'ratio-calculator',
  name: 'Ratio Calculator',
  category: 'math',
  title: 'Ratio Calculator: Simplify, Solve Proportions & Scale',
  description:
    'Simplify a ratio, solve a proportion for the missing value, or scale a ratio up or down. Each answer comes with the cross-multiplication steps shown.',
  intro: 'Reduce a ratio to simplest form, find the missing number in a proportion, or scale both sides by the same factor. The working is shown for each.',
  aliases: ['proportion calculator', 'simplify ratio', 'ratio solver', 'cross multiply', 'aspect ratio', 'ratio simplifier', 'scale ratio'],
  formula: 'Simplify:    A : B = (A ÷ GCF) : (B ÷ GCF)\nProportion:  A : B = C : X   →   X = B × C ÷ A\nScale:       A : B = (A × k) : (B × k)',
  sections: [
    {
      heading: 'How to simplify a ratio',
      html: `<p>A ratio compares two quantities. To write it in simplest form, divide both sides by their greatest common factor (GCF).</p>
<p><strong>Example: 12 : 18.</strong> The largest number that divides both 12 and 18 is 6. 12 ÷ 6 = 2 and 18 ÷ 6 = 3, so the ratio simplifies to <strong>2 : 3</strong>. For every 2 of the first quantity there are 3 of the second. As shares of the whole, that is 40% and 60%.</p>
<p>If the ratio contains decimals, multiply both sides by 10, 100 or 1,000 first to clear them. 1.5 : 2 becomes 15 : 20, which simplifies to 3 : 4.</p>`,
    },
    {
      heading: 'How to solve a proportion',
      html: `<p>A proportion says two ratios are equal: A : B = C : X. Cross-multiplying gives A × X = B × C, so <strong>X = B × C ÷ A</strong>.</p>
<p><strong>Example:</strong> a recipe uses 12 ounces of flour for 18 cookies. How many cookies does 30 ounces make? Set up 12 : 18 = 30 : X. Then X = 18 × 30 ÷ 12 = <strong>45</strong> cookies.</p>
<p>Keep the same kind of quantity in the same position on both sides. Flour goes first in both ratios and cookies second. Mixing the order is the most common reason a proportion gives a wrong answer.</p>`,
    },
    {
      heading: 'Scaling a ratio',
      html: `<p>Multiplying both sides of a ratio by the same number changes the amounts but not the relationship. Scaling 12 : 18 by 2.5 gives 30 : 45, which still simplifies to 2 : 3. Use a factor above 1 to scale up and a factor between 0 and 1 to scale down.</p>
<p>This is how you resize a recipe, mix a larger batch of concrete or paint, or convert a map distance to a real one.</p>`,
    },
    {
      heading: 'Common ratios',
      html: `<table><thead><tr><th>Use</th><th>Ratio</th><th>Meaning</th></tr></thead><tbody>
<tr><td>Widescreen video</td><td>16 : 9</td><td>Width to height</td></tr>
<tr><td>Standard photo print</td><td>3 : 2</td><td>A 6 × 4 inch print</td></tr>
<tr><td>Two-stroke fuel mix</td><td>50 : 1</td><td>Gasoline to oil</td></tr>
<tr><td>Basic vinaigrette</td><td>3 : 1</td><td>Oil to vinegar</td></tr>
<tr><td>White rice on the stove</td><td>2 : 1</td><td>Water to rice by volume</td></tr>
</tbody></table>
<p>Mix ratios vary by product, so follow the label on engines, concrete and cleaning concentrates.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you simplify a ratio?', a: 'Divide both numbers by their greatest common factor. For 12 : 18 the GCF is 6, so the ratio simplifies to 2 : 3.' },
    { q: 'How do you solve a proportion?', a: 'Cross-multiply and divide. In A : B = C : X, multiply B by C and divide by A. For 12 : 18 = 30 : X, X = 18 × 30 ÷ 12 = 45.' },
    { q: 'How do I turn a ratio into a percentage?', a: 'Add the parts to get the total, then divide each part by the total and multiply by 100. For 2 : 3 the total is 5, so the parts are 40% and 60%.' },
    { q: 'Is a ratio the same as a fraction?', a: 'They are closely related. The ratio 2 : 3 compares one part with another part. The fraction 2/5 compares one part with the whole. A ratio of 2 : 3 can also be written as the fraction 2/3 when you mean “A divided by B”.' },
    { q: 'What is a 16 : 9 ratio?', a: '16 : 9 is the widescreen aspect ratio used for HD and 4K video. The width is 16 units for every 9 units of height, so 1920 × 1080 and 3840 × 2160 both simplify to 16 : 9.' },
    { q: 'What does a 50 : 1 fuel mix mean?', a: 'It means 50 parts gasoline to 1 part two-stroke oil. One US gallon is 128 fluid ounces, so a 50 : 1 mix needs 128 ÷ 50 = 2.56 fluid ounces of oil per gallon.' },
  ],
  related: ['fraction-calculator', 'percentage-calculator', 'lcm-gcf-calculator', 'cooking-converter', 'decimal-to-fraction-calculator', 'unit-price-calculator'],
  updated: '2026-12-30',
};
