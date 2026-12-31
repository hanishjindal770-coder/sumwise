import type { CalcLogic, CalcPage } from '../lib/types';

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

/** "3/4", "-7/2", "5" */
const fr = (n: number, d: number): string => (d === 1 ? String(n) : `${n}/${d}`);

/** Mixed number text such as "2 1/4" or "-1 2/3"; n/d must already be in lowest terms with d > 0. */
function mixed(n: number, d: number): string {
  if (d === 1) return String(n);
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  const whole = Math.floor(a / d);
  const rem = a % d;
  return whole === 0 ? `${sign}${rem}/${d}` : `${sign}${whole} ${rem}/${d}`;
}

function dec(n: number): string {
  if (n === 0) return '0';
  return parseFloat(n.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

const SYMBOL: Record<string, string> = { add: '+', sub: '-', mul: '×', div: '÷' };

export const calc: CalcLogic = {
  fields: [
    { id: 'w1', label: 'First fraction: whole number', type: 'number', default: 1, optional: true, noGroup: true, help: 'Leave empty or 0 for a simple fraction' },
    { id: 'n1', label: 'Numerator (top)', type: 'number', default: 1, noGroup: true, half: true },
    { id: 'd1', label: 'Denominator (bottom)', type: 'number', default: 2, noGroup: true, half: true },
    {
      id: 'op',
      label: 'Operation',
      type: 'select',
      segmented: true,
      default: 'add',
      options: [
        { value: 'add', label: '+ Add' },
        { value: 'sub', label: '− Subtract' },
        { value: 'mul', label: '× Multiply' },
        { value: 'div', label: '÷ Divide' },
      ],
    },
    { id: 'w2', label: 'Second fraction: whole number', type: 'number', default: 0, optional: true, noGroup: true, help: 'Leave empty or 0 for a simple fraction' },
    { id: 'n2', label: 'Numerator (top)', type: 'number', default: 3, noGroup: true, half: true },
    { id: 'd2', label: 'Denominator (bottom)', type: 'number', default: 4, noGroup: true, half: true },
  ],
  compute(v) {
    const raw = [v.w1, v.n1, v.d1, v.w2, v.n2, v.d2] as number[];
    if (raw.some((x) => !Number.isInteger(x))) return { error: 'Use whole numbers for every part of a fraction. To convert a decimal, use the decimal to fraction calculator.' };
    if (raw.some((x) => Math.abs(x) > 1e7)) return { error: 'Keep each part of the fraction under 10,000,000.' };
    if (v.d1 === 0 || v.d2 === 0) return { error: 'A denominator cannot be zero. Enter a number other than 0 on the bottom of each fraction.' };

    // Convert each entry to an improper fraction with a positive denominator.
    const improper = (w: number, n: number, d: number): [number, number] => {
      if (d < 0) {
        n = -n;
        d = -d;
      }
      if (w === 0) return [n, d];
      const top = Math.abs(w) * d + Math.abs(n);
      return [w < 0 || n < 0 ? -top : top, d];
    };
    const [a, b] = improper(v.w1, v.n1, v.d1);
    const [c, d] = improper(v.w2, v.n2, v.d2);
    const op = v.op as string;
    if (op === 'div' && c === 0) return { error: 'You cannot divide by zero. Change the second fraction to something other than 0.' };

    const steps: string[] = [];
    const entered = (w: number, n: number, dd: number) => (w === 0 ? `${n}/${dd}` : `${w} ${Math.abs(n)}/${Math.abs(dd)}`);
    if (v.w1 !== 0) steps.push(`Convert ${entered(v.w1, v.n1, v.d1)} to an improper fraction: (${Math.abs(v.w1)} × ${b} + ${Math.abs(v.n1)}) ÷ ${b} = ${a}/${b}`);
    if (v.w2 !== 0) steps.push(`Convert ${entered(v.w2, v.n2, v.d2)} to an improper fraction: (${Math.abs(v.w2)} × ${d} + ${Math.abs(v.n2)}) ÷ ${d} = ${c}/${d}`);

    let n: number;
    let den: number;
    if (op === 'add' || op === 'sub') {
      const lcd = (b / gcd(b, d)) * d;
      const a2 = a * (lcd / b);
      const c2 = c * (lcd / d);
      n = op === 'add' ? a2 + c2 : a2 - c2;
      den = lcd;
      if (b === d) {
        steps.push(`The denominators already match (${b}), so work with the numerators only.`);
      } else {
        steps.push(`Find the least common denominator of ${b} and ${d}: ${lcd}`);
        const over = (top: number, bottom: number, scaled: number) => (lcd === bottom ? `${top}/${bottom} already has that denominator` : `multiply the top and bottom of ${top}/${bottom} by ${lcd / bottom} to get ${scaled}/${lcd}`);
        steps.push(`Rewrite each fraction over ${lcd}: ${over(a, b, a2)}, and ${over(c, d, c2)}`);
      }
      steps.push(`${op === 'add' ? 'Add' : 'Subtract'} the numerators: ${a2} ${op === 'add' ? '+' : '-'} ${c2 < 0 ? `(${c2})` : c2} = ${n}, giving ${n}/${den}`);
    } else if (op === 'mul') {
      n = a * c;
      den = b * d;
      steps.push(`Multiply the numerators: ${a} × ${c < 0 ? `(${c})` : c} = ${n}`);
      steps.push(`Multiply the denominators: ${b} × ${d} = ${den}, giving ${n}/${den}`);
    } else {
      steps.push(`Flip the second fraction to get its reciprocal: ${c}/${d} becomes ${d}/${c}`);
      n = a * d;
      den = b * c;
      steps.push(`Multiply by the reciprocal: ${a}/${b} × ${d}/${c} = ${n}/${den}`);
      if (den < 0) {
        n = -n;
        den = -den;
        steps.push(`Move the negative sign to the top: ${n}/${den}`);
      }
    }
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(den)) return { error: 'Those numbers are too large to keep exact. Use smaller numerators and denominators.' };

    const g = gcd(n, den) || 1;
    const sn = n / g;
    const sd = den / g;
    if (g > 1) steps.push(`Simplify: the greatest common factor of ${Math.abs(n)} and ${den} is ${g}, so ${n}/${den} = ${fr(sn, sd)}`);
    else if (n !== 0) steps.push(`${n}/${den} is already in lowest terms, because ${Math.abs(n)} and ${den} share no factor other than 1.`);
    const isMixed = sd !== 1 && Math.abs(sn) > sd;
    if (isMixed) steps.push(`Write as a mixed number: ${Math.abs(sn)} ÷ ${sd} = ${Math.floor(Math.abs(sn) / sd)} remainder ${Math.abs(sn) % sd}, so ${fr(sn, sd)} = ${mixed(sn, sd)}`);

    const value = sn / sd;
    const first = v.w1 === 0 ? fr(a, b) : mixed(a, b);
    const second = v.w2 === 0 ? fr(c, d) : mixed(c, d);
    const expr = `${first} ${SYMBOL[op]} ${second}`;
    return {
      primary: { label: expr, value: isMixed ? mixed(sn, sd) : fr(sn, sd), sub: isMixed ? `Improper fraction: ${fr(sn, sd)}` : undefined, n: value },
      summary: sd === 1 ? `${expr} = ${fr(sn, sd)}, a whole number.` : `${expr} = ${fr(sn, sd)}${isMixed ? `, or ${mixed(sn, sd)} as a mixed number` : ''}, which is ${dec(value)} as a decimal.`,
      items: [
        { label: 'Simplified fraction', value: fr(sn, sd) },
        ...(isMixed ? [{ label: 'Mixed number', value: mixed(sn, sd) }] : []),
        { label: 'Decimal', value: dec(value) },
        { label: 'Percent', value: `${dec(value * 100)}%` },
        ...(g > 1 ? [{ label: 'Before simplifying', value: `${n}/${den}` }] : []),
      ],
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'fraction-calculator',
  name: 'Fraction Calculator',
  category: 'math',
  title: 'Fraction Calculator: Add, Subtract, Multiply & Divide',
  description:
    'Add, subtract, multiply or divide fractions and mixed numbers. Get the simplified answer, mixed number and decimal, with every step of the working shown.',
  intro: 'Enter two fractions or mixed numbers and pick an operation. The answer is simplified and shown as a fraction, a mixed number and a decimal, with the working.',
  popular: true,
  aliases: ['fractions', 'adding fractions', 'subtracting fractions', 'multiplying fractions', 'dividing fractions', 'mixed number calculator', 'simplify fractions'],
  formula: 'a/b + c/d = (ad + bc) / bd\na/b − c/d = (ad − bc) / bd\na/b × c/d = ac / bd\na/b ÷ c/d = ad / bc',
  sections: [
    {
      heading: 'How to use the fraction calculator',
      html: `<p>Type the numerator (top number) and denominator (bottom number) of each fraction. For a mixed number such as 1 1/2, put the 1 in the whole number box. Leave the whole number empty for a simple fraction. For a negative fraction, put a minus sign on the whole number, or on the numerator if there is no whole number.</p>
<p>The result is always reduced to lowest terms. The steps underneath use your own numbers, so you can check homework line by line.</p>`,
    },
    {
      heading: 'Adding and subtracting fractions',
      html: `<p>Fractions can only be added or subtracted when the denominators match.</p>
<ol>
<li>Turn any mixed numbers into improper fractions.</li>
<li>Find the least common denominator (LCD), the smallest number both denominators divide into.</li>
<li>Rewrite each fraction over the LCD.</li>
<li>Add or subtract the numerators and keep the denominator.</li>
<li>Simplify by dividing top and bottom by their greatest common factor.</li>
</ol>
<p><strong>Example: 1 1/2 + 3/4.</strong> 1 1/2 is 3/2. The LCD of 2 and 4 is 4, so 3/2 becomes 6/4. Then 6/4 + 3/4 = 9/4, which is <strong>2 1/4</strong>, or 2.25.</p>`,
    },
    {
      heading: 'Multiplying and dividing fractions',
      html: `<p>Multiplication needs no common denominator. Multiply the tops together and the bottoms together, then simplify: 3/2 × 3/4 = 9/8, or 1 1/8.</p>
<p>To divide, flip the second fraction and multiply. This is the “keep, change, flip” rule: 3/2 ÷ 3/4 = 3/2 × 4/3 = 12/6 = 2. Dividing by a fraction smaller than 1 makes the answer larger, because you are counting how many of those pieces fit.</p>`,
    },
    {
      heading: 'Simplifying and mixed numbers',
      html: `<p>A fraction is in lowest terms when the numerator and denominator share no factor other than 1. To simplify 18/24, divide both by their greatest common factor, 6, to get 3/4.</p>
<p>An improper fraction has a top that is larger than its bottom. To write it as a mixed number, divide: 9 ÷ 4 = 2 remainder 1, so 9/4 = 2 1/4. Recipes and tape measures use mixed numbers. Algebra usually keeps improper fractions because they are easier to multiply.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you add fractions with different denominators?', a: 'Rewrite both fractions over the least common denominator, then add the numerators. For 1/3 + 1/4 the LCD is 12, so 4/12 + 3/12 = 7/12.' },
    { q: 'How do you divide fractions?', a: 'Keep the first fraction, change division to multiplication and flip the second fraction. 2/3 ÷ 4/5 = 2/3 × 5/4 = 10/12 = 5/6.' },
    { q: 'How do you turn a mixed number into an improper fraction?', a: 'Multiply the whole number by the denominator and add the numerator. That total goes over the original denominator. 2 3/5 = (2 × 5 + 3)/5 = 13/5.' },
    { q: 'How do I simplify a fraction?', a: 'Divide the numerator and denominator by their greatest common factor. For 18/24 the GCF is 6, so the fraction simplifies to 3/4. The <a href="/lcm-gcf-calculator/">LCM and GCF calculator</a> finds the factor for you.' },
    { q: 'How do I convert a fraction to a decimal?', a: 'Divide the numerator by the denominator. 3/8 = 3 ÷ 8 = 0.375. The <a href="/decimal-to-fraction-calculator/">decimal to fraction calculator</a> converts in both directions.' },
    { q: 'What is 1/2 plus 1/3?', a: '5/6. The least common denominator is 6, so 1/2 = 3/6 and 1/3 = 2/6, and 3/6 + 2/6 = 5/6.' },
  ],
  related: ['decimal-to-fraction-calculator', 'lcm-gcf-calculator', 'ratio-calculator', 'percentage-calculator', 'cooking-converter', 'average-calculator'],
  updated: '2026-12-30',
};
