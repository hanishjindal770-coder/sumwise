import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';

/** Up to `sig` significant digits with no floating-point noise. */
function f(n: number, sig = 10): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(sig - 1).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(sig)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number): string => String(n).split('').map((d) => SUP[+d]).join('');
/** Radical sign with its index: √, ∛, ∜ or ⁵√. */
const rad = (k: number): string => (k === 2 ? '√' : k === 3 ? '∛' : k === 4 ? '∜' : `${sup(k)}√`);
const ordinal = (k: number): string => (k === 2 ? 'square' : k === 3 ? 'cube' : `${k}${k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th'}`);

/** Prime factorization of a positive integer up to 10^12. */
function factorize(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) {
    let e = 0;
    while (n % p === 0) {
      n /= p;
      e++;
    }
    if (e) out.push([p, e]);
  }
  if (n > 1) out.push([n, 1]);
  return out;
}

/** Real k-th root of a non-negative number, snapped to an integer when it is one. */
function root(x: number, k: number): number {
  const r = k === 2 ? Math.sqrt(x) : k === 3 ? Math.cbrt(x) : Math.pow(x, 1 / k);
  const near = Math.round(r);
  return Math.abs(near ** k - x) <= x * 1e-14 ? near : r;
}

/** Simplest radical form of the k-th root of a positive integer: outside × root(inside). */
function simplest(n: number, k: number): { outside: number; inside: number; factors: [number, number][] } {
  const factors = factorize(n);
  let outside = 1;
  let inside = 1;
  for (const [p, e] of factors) {
    outside *= p ** Math.floor(e / k);
    inside *= p ** (e % k);
  }
  return { outside, inside, factors };
}

/** "2 × 3 = 6", or just "6" when there is nothing to multiply. */
const eqn = (product: string, value: string): string => (product === value ? value : `${product} = ${value}`);

const radicalText = (outside: number, inside: number, k: number): string => (inside === 1 ? f(outside) : outside === 1 ? `${rad(k)}${f(inside)}` : `${f(outside)}${rad(k)}${f(inside)}`);

export const calc: CalcLogic = {
  fields: [
    { id: 'x', label: 'Number', type: 'number', default: 72 },
    { id: 'k', label: 'Root', type: 'number', default: 2, min: 2, max: 100, noGroup: true, help: '2 for a square root, 3 for a cube root, or any whole number up to 100' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const x = v.x as number;
    const k = v.k as number;
    if (!Number.isInteger(k)) return { error: 'The root must be a whole number such as 2, 3 or 4. For fractional powers use the exponent calculator.' };
    const neg = x < 0;
    const a = Math.abs(x);
    const even = k % 2 === 0;
    const name = `${ordinal(k)} root`;
    const isInt = Number.isInteger(a) && a >= 2 && a <= 1e12;
    const r = root(a, k);
    const exact = Math.abs(parseFloat(r.toPrecision(10)) ** k - a) <= a * 1e-12;
    const imaginary = neg && even;
    const value = imaginary ? `${f(r)}i` : f(neg ? -r : r);
    const steps: string[] = [];
    const items: ResultItem[] = [];
    let radical = '';

    if (imaginary) steps.push(`${f(x)} is negative and the root is even, so there is no real answer. Factor out √-1 = i and work with ${f(a)}.`);
    else if (neg) steps.push(`An odd root of a negative number is negative: ${rad(k)}(${f(x)}) = -${rad(k)}${f(a)}`);

    if (isInt) {
      const s = simplest(a, k);
      const fact = s.factors.map(([p, e]) => (e > 1 ? `${p}${sup(e)}` : String(p))).join(' × ');
      radical = `${neg && !even ? '-' : ''}${radicalText(s.outside, s.inside, k)}${imaginary ? (s.inside === 1 ? 'i' : ' · i') : ''}`;
      steps.push(`Write ${f(a)} as a product of primes: ${f(a)} = ${fact}`);
      if (s.outside > 1) {
        const pulled = s.factors.filter(([, e]) => e >= k).map(([p, e]) => `${p}${sup(e)} contains ${Math.floor(e / k)} ${Math.floor(e / k) === 1 ? 'group' : 'groups'} of ${k}`);
        steps.push(`Every group of ${k} equal prime factors comes out of the radical as one factor: ${pulled.join('; ')}`);
        steps.push(`Outside the radical: ${eqn(s.factors.filter(([, e]) => e >= k).map(([p, e]) => (Math.floor(e / k) > 1 ? `${p}${sup(Math.floor(e / k))}` : String(p))).join(' × '), f(s.outside))}${s.inside > 1 ? `. Left inside: ${eqn(s.factors.filter(([, e]) => e % k).map(([p, e]) => (e % k > 1 ? `${p}${sup(e % k)}` : String(p))).join(' × '), f(s.inside))}` : '. Nothing is left inside.'}`);
        steps.push(s.inside === 1 ? `${f(a)} is a perfect ${k === 2 ? 'square' : k === 3 ? 'cube' : `${ordinal(k)} power`}: ${rad(k)}${f(a)} = ${f(s.outside)}` : `Simplest radical form: ${rad(k)}${f(a)} = ${radicalText(s.outside, s.inside, k)}`);
        if (s.inside > 1) steps.push(`As a decimal: ${f(s.outside)} × ${rad(k)}${f(s.inside)} = ${f(s.outside)} × ${f(root(s.inside, k))} = ${f(r)}`);
      } else {
        steps.push(`No prime appears ${k} or more times, so ${rad(k)}${f(a)} cannot be simplified.`);
        steps.push(`As a decimal: ${rad(k)}${f(a)} = ${f(r)}`);
      }
      items.push({ label: 'Simplest radical form', value: radical });
    } else if (a === 0 || a === 1) {
      steps.push(`${rad(k)}${f(a)} = ${f(a)}, because ${f(a)} multiplied by itself any number of times is still ${f(a)}.`);
    } else {
      steps.push(`${rad(k)}${f(a)} = ${f(a)}^(1/${k}) = ${f(r)}`);
    }
    if (!exact || !isInt) steps.push(`Check: ${f(r)}${sup(k)} = ${f(r ** k, 8)}`);
    else steps.push(`Check: ${f(r)}${sup(k)} = ${f(a)}`);
    if (imaginary) steps.push(`Put the i back: ${rad(k)}(${f(x)}) = ${radical || `${f(r)}i`}${radical && radical !== `${f(r)}i` ? `, about ${f(r)}i` : ''}`);

    const sq = root(a, 2);
    const cb = root(a, 3);
    if (k !== 2) items.push({ label: 'Square root', value: neg ? `${f(sq)}i` : f(sq), hint: neg ? 'Imaginary, because the number is negative' : undefined });
    if (k !== 3) items.push({ label: 'Cube root', value: f(neg ? -cb : cb) });
    if (k !== 4 && !neg) items.push({ label: 'Fourth root', value: f(root(a, 4)) });
    if (k === 2 && !neg && a > 0) items.push({ label: 'Both square roots', value: `±${f(r)}`, hint: 'The negative root also squares to your number' });
    if (Number.isInteger(a) && a > 1 && k === 2 && !exact && !neg) {
      const lo = Math.floor(r);
      items.push({ label: 'Nearest perfect squares', value: `${f(lo * lo)} and ${f((lo + 1) ** 2)}`, hint: `So the root is between ${f(lo)} and ${f(lo + 1)}` });
    }
    items.push({ label: 'Number squared', value: f(x * x) });
    items.push({ label: `Perfect ${k === 2 ? 'square' : k === 3 ? 'cube' : `${ordinal(k)} power`}?`, value: Number.isInteger(r) && Number.isInteger(a) && !imaginary ? 'Yes' : 'No' });

    return {
      primary: { label: `${name[0].toUpperCase()}${name.slice(1)} of ${f(x)}`, value, sub: radical && radical !== value ? `Simplified: ${radical}` : undefined, n: imaginary ? undefined : neg ? -r : r },
      summary: imaginary
        ? `${f(x)} has no real ${name}. Its principal ${name} is the imaginary number ${value}.`
        : `The ${name} of ${f(x)} is ${exact ? 'exactly' : 'approximately'} ${value}${radical && radical !== value ? `, or ${radical} in simplest radical form` : ''}.`,
      items,
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'square-root-calculator',
  name: 'Square Root Calculator',
  category: 'math',
  title: 'Square Root Calculator: Simplify Radicals & Nth Roots',
  description:
    'Find the square root, cube root or any nth root of a number. Get the decimal value and simplest radical form, with the prime factorization steps shown.',
  intro: 'Enter a number to get its square root as a decimal and in simplest radical form. Change the root to 3 for a cube root, or to any whole number for an nth root.',
  aliases: ['sqrt', 'root calculator', 'cube root calculator', 'nth root', 'simplify radicals', 'radical calculator', 'simplify square roots', 'square root of'],
  formula: '√x = r   means   r × r = x\nⁿ√x = x^(1/n)\n√(a² × b) = a√b',
  sections: [
    {
      heading: 'What a square root is',
      html: `<p>The square root of a number is the value that, multiplied by itself, gives that number. √49 = 7 because 7 × 7 = 49. Every positive number has two square roots, one positive and one negative, since (−7) × (−7) is also 49. The √ symbol refers to the positive one, called the principal root.</p>
<p>A cube root is the value that multiplies by itself three times to give the number: ∛64 = 4. An nth root does the same for n factors. Roots are the reverse of exponents, and the nth root of x can be written as x raised to the power 1/n.</p>`,
    },
    {
      heading: 'How to simplify a square root',
      html: `<p>A radical is in simplest form when the number under the sign has no perfect-square factor left.</p>
<ol>
<li>Break the number into prime factors.</li>
<li>Pair up identical factors. Each pair comes out of the radical as a single factor.</li>
<li>Multiply what came out. Multiply what stayed in.</li>
</ol>
<p><strong>Example: √72.</strong> 72 = 2 × 2 × 2 × 3 × 3. One pair of 2s and one pair of 3s come out, giving 2 × 3 = 6 outside. A single 2 stays inside. So √72 = <strong>6√2</strong>, which is about 8.485281.</p>
<p>For a cube root, take out groups of three instead of pairs. ∛72 = ∛(2³ × 3²) = 2∛9.</p>`,
    },
    {
      heading: 'Perfect squares and cubes',
      html: `<table><thead><tr><th>n</th><th>n²</th><th>n³</th><th>n</th><th>n²</th><th>n³</th></tr></thead><tbody>
<tr><td>1</td><td>1</td><td>1</td><td>7</td><td>49</td><td>343</td></tr>
<tr><td>2</td><td>4</td><td>8</td><td>8</td><td>64</td><td>512</td></tr>
<tr><td>3</td><td>9</td><td>27</td><td>9</td><td>81</td><td>729</td></tr>
<tr><td>4</td><td>16</td><td>64</td><td>10</td><td>100</td><td>1,000</td></tr>
<tr><td>5</td><td>25</td><td>125</td><td>11</td><td>121</td><td>1,331</td></tr>
<tr><td>6</td><td>36</td><td>216</td><td>12</td><td>144</td><td>1,728</td></tr>
</tbody></table>
<p>To estimate a root by hand, find the perfect squares on either side. 72 sits between 64 and 81, so √72 is between 8 and 9, and closer to 8.</p>`,
    },
    {
      heading: 'Roots of negative numbers',
      html: `<p>No real number squared gives a negative result, so the square root of a negative number is not real. Mathematicians define i as √−1, which makes √−72 = 6√2 · i, about 8.485i. The same applies to every even root.</p>
<p>Odd roots are different. A negative number multiplied by itself three times stays negative, so ∛−27 = −3 is a perfectly ordinary real number.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you find a square root without a calculator?', a: 'Find the two perfect squares the number falls between, then refine. For √72: 8² = 64 and 9² = 81, so the root is between 8 and 9. Try 8.5² = 72.25, slightly high, so the root is a little under 8.5.' },
    { q: 'What is the square root of 2?', a: 'Approximately 1.41421356. It is irrational, so its decimal digits never end or repeat. It is the length of the diagonal of a square with sides of 1.' },
    { q: 'How do you simplify the square root of 72?', a: 'Factor out the largest perfect square. 72 = 36 × 2 and √36 = 6, so √72 = 6√2.' },
    { q: 'Can you take the square root of a negative number?', a: 'Not within the real numbers. Using the imaginary unit i = √−1, the square root of −9 is 3i. Odd roots of negative numbers are real: the cube root of −8 is −2.' },
    { q: 'Is the square root of a number always smaller than the number?', a: 'Only for numbers greater than 1. For numbers between 0 and 1 the square root is larger: √0.25 = 0.5. The square roots of 0 and 1 equal themselves.' },
    { q: 'How is a root written as an exponent?', a: 'The nth root of x equals x to the power 1/n. So √x = x^(1/2) and ∛x = x^(1/3). The <a href="/exponent-calculator/">exponent calculator</a> handles fractional powers.' },
  ],
  related: ['exponent-calculator', 'pythagorean-theorem-calculator', 'quadratic-formula-calculator', 'prime-factorization-calculator', 'log-calculator', 'scientific-calculator'],
  updated: '2026-12-30',
};
