import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';

/** Up to `sig` significant digits with no floating-point noise. */
function f(n: number, sig = 10): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(sig - 1).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(sig)).toLocaleString('en-US', { maximumFractionDigits: 12 });
}

/** Wrap negatives in parentheses for readable working. */
const p = (n: number): string => (n < 0 || f(n).includes('×') ? `(${f(n)})` : f(n));

/** Write a decimal exponent as a fraction p/q in lowest terms when q is small (up to 1,000). */
function asFraction(x: number): { num: number; den: number } | null {
  for (let den = 1; den <= 1000; den++) {
    const num = Math.round(x * den);
    if (Math.abs(num / den - x) < 1e-12) return { num, den };
  }
  return null;
}

/** Remove rounding noise when the true answer is an integer (e.g. 27^(2/3) = 9). */
function tidy(n: number): number {
  const r = Math.round(n);
  return r !== 0 && Math.abs(n - r) < Math.abs(r) * 1e-13 ? r : n;
}

export const calc: CalcLogic = {
  fields: [
    { id: 'base', label: 'Base', type: 'number', default: 2, half: true },
    { id: 'exp', label: 'Exponent', type: 'number', default: 10, half: true, help: 'Whole, negative or decimal. Enter 0.5 for a square root or 1/3 for a cube root.' },
  ],
  compute(v) {
    if (Object.values(v).some((x) => typeof x === 'number' && Math.abs(x) > 1e15)) return { error: 'Use numbers with 15 digits or fewer. Larger values cannot be calculated precisely.' };
    const b = v.base as number;
    const e = v.exp as number;
    // Show a long decimal exponent such as 0.6666666667 as the fraction it stands for.
    const eText = (x: number): string => {
      const fr = Number.isInteger(x) ? null : asFraction(x);
      return fr && fr.den <= 100 && !/^-?\d+\.\d{1,4}$/.test(String(x)) ? `(${fr.num}/${fr.den})` : p(parseFloat(x.toPrecision(12)));
    };
    const label = `${p(b)}^${eText(e)}`;
    const steps: string[] = [];
    const items: ResultItem[] = [];
    const notes: string[] = [];

    if (b === 0 && e < 0) return { error: 'Zero cannot be raised to a negative power, because that would mean dividing by zero. Use a positive exponent or a non-zero base.' };
    const frac = Number.isInteger(e) ? null : asFraction(e);
    let sign = 1;
    if (b < 0 && !Number.isInteger(e)) {
      if (!frac || frac.den % 2 === 0) {
        return { error: `A negative base with the exponent ${f(e)} has no real answer, because it requires an even root of a negative number. Use a positive base or a whole-number exponent.` };
      }
      sign = frac.num % 2 === 0 ? 1 : -1;
    }

    let result = b < 0 && !Number.isInteger(e) ? sign * Math.pow(-b, e) : Math.pow(b, e);
    if (!Number.isFinite(result)) return { error: 'The result is too large to display. Use a smaller base or exponent.' };
    if (result === 0 && b !== 0) return { error: 'The result is too close to zero to display. Use an exponent closer to zero.' };
    if (Math.abs(result) < 1e-300 && b !== 0) return { error: 'The result is too close to zero to display. Use an exponent closer to zero.' };
    result = tidy(result);
    const absE = Math.abs(e);

    if (b === 0 && e > 0) {
      steps.push('Zero multiplied by itself any number of times is still zero, and every root of zero is zero.');
    } else if (e === 0) {
      steps.push(b === 0 ? 'By convention, 0^0 is taken to be 1' : `Any non-zero number raised to the power 0 equals 1, so ${label} = 1`);
      if (b === 0) notes.push('0^0 is treated as 1 here, which is the convention in algebra and in most software. Some contexts leave it without a value.');
    } else if (Number.isInteger(e)) {
      const pos = Math.pow(b, absE);
      if (e < 0) steps.push(`A negative exponent means the reciprocal: ${label} = 1 ÷ ${p(b)}^${f(absE)}`);
      if (absE === 1) steps.push(`${p(b)}^1 = ${f(b)}`);
      else if (absE <= 12) {
        steps.push(`Use ${f(b)} as a factor ${f(absE)} times: ${Array(absE).fill(p(b)).join(' × ')}`);
        if (absE > 2) {
          const run: string[] = [];
          let acc = 1;
          for (let i = 1; i <= absE; i++) {
            acc *= b;
            run.push(f(acc));
          }
          steps.push(`Keep a running product, multiplying by ${p(b)} each time: ${run.join(', ')}`);
        }
        if (e < 0) steps.push(`${p(b)}^${f(absE)} = ${f(pos)}`);
      } else {
        steps.push(`Use ${f(b)} as a factor ${f(absE)} times: ${p(b)}^${f(absE)} = ${f(pos)}`);
      }
      if (e < 0) steps.push(`Take the reciprocal: 1 ÷ ${f(pos)} = ${f(result)}`);
      if (b < 0) steps.push(`The base is negative and the exponent is ${absE % 2 === 0 ? 'even, so the result is positive' : 'odd, so the result is negative'}.`);
    } else if (frac && frac.den <= 100) {
      const n = Math.abs(frac.num);
      const rootName = frac.den === 2 ? 'square root' : frac.den === 3 ? 'cube root' : `${frac.den}th root`;
      const rt = tidy((b < 0 ? -1 : 1) * Math.pow(Math.abs(b), 1 / frac.den));
      steps.push(`Write the exponent as a fraction: ${f(e)}${/\.\d{8,}/.test(String(e)) ? '…' : ''} = ${frac.num}/${frac.den}`);
      steps.push(`A fractional exponent is a root and a power: x^(m/n) = (n-th root of x)^m`);
      if (e < 0) steps.push(`The exponent is negative, so the answer is a reciprocal: ${label} = 1 ÷ ${p(b)}^(${n}/${frac.den})`);
      steps.push(`Take the ${rootName} of ${f(b)}: ${f(rt)}`);
      if (n !== 1) steps.push(`Raise it to the power ${n}: ${p(rt)}^${n} = ${f(tidy(Math.pow(rt, n)))}`);
      if (e < 0) steps.push(`Take the reciprocal: 1 ÷ ${f(tidy(Math.pow(rt, n)))} = ${f(result)}`);
    } else {
      steps.push(`For an exponent that is not a simple fraction, use logarithms: b^x = e^(x × ln b)`);
      steps.push(`ln ${f(b)} = ${f(Math.log(b))}`);
      steps.push(`Multiply by the exponent: ${f(e)} × ${f(Math.log(b))} = ${f(e * Math.log(b))}`);
      steps.push(`e^${p(parseFloat((e * Math.log(b)).toPrecision(10)))} = ${f(result)}`);
    }
    steps.push(`Answer: ${label} = ${f(result)}`);

    if (result !== 0 && e !== 0) items.push({ label: 'Reciprocal', value: f(1 / result), hint: `${p(b)}^${eText(-e)}` });
    const a = Math.abs(result);
    if (a >= 1e6 && a < 1e15 || (a > 0 && a < 1e-3 && a >= 1e-6)) {
      const [m, x] = result.toExponential(9).split('e');
      items.push({ label: 'Scientific notation', value: `${parseFloat(m)} × 10^${Number(x)}` });
    }
    if (Number.isInteger(result) && a >= 1e3) items.push({ label: 'Number of digits', value: f(Math.floor(Math.log10(a)) + 1) });
    if (b > 0 && Number.isFinite(b ** (e + 1))) items.push({ label: `Next power: ${p(b)}^${eText(e + 1)}`, value: f(tidy(b ** (e + 1))) });
    if (b > 0 && e !== 1) items.push({ label: `Previous power: ${p(b)}^${eText(e - 1)}`, value: f(tidy(b ** (e - 1))) });
    if (b > 0 && b !== 1 && result > 0) items.push({ label: `Check with a logarithm`, value: `log base ${f(b)} of ${f(result)} = ${eText(e).replace(/^\((.*)\)$/, '$1')}` });
    if (Number.isInteger(result) && a > 9007199254740992) notes.push('Results beyond about 9 quadrillion are shown rounded to 10 significant digits.');

    return {
      primary: { label, value: f(result), n: result },
      summary: `${f(b)} raised to the power ${eText(e).replace(/^\((.*)\)$/, '$1')} equals ${f(result)}.`,
      items,
      steps,
      notes: notes.length ? notes : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'exponent-calculator',
  name: 'Exponent Calculator',
  category: 'math',
  title: 'Exponent Calculator: Powers, Negative & Fractional',
  description:
    'Raise any base to any power, including negative and fractional exponents. See the answer and the working: repeated multiplication, reciprocals and roots.',
  intro: 'Enter a base and an exponent to calculate the power. Negative exponents are worked as reciprocals and fractional exponents as roots, with every step shown.',
  aliases: ['power calculator', 'exponents', 'x to the power of y', 'negative exponents', 'fractional exponents', 'powers of 2', 'squared', 'cubed', 'raise to a power'],
  formula: 'bⁿ = b × b × … × b   (n factors)\nb⁻ⁿ = 1 ÷ bⁿ\nb^(m/n) = (ⁿ√b)ᵐ\nb⁰ = 1',
  sections: [
    {
      heading: 'What an exponent means',
      html: `<p>An exponent tells you how many times to multiply the base by itself. In 2¹⁰, 2 is the base and 10 is the exponent, so you multiply ten 2s together: 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 = <strong>1,024</strong>.</p>
<p>An exponent of 2 is called squaring and an exponent of 3 is called cubing, after the area of a square and the volume of a cube. On a keyboard, exponents are usually typed with a caret: 2^10.</p>`,
    },
    {
      heading: 'Negative exponents',
      html: `<p>A negative exponent means “one divided by”. Calculate the power as if the exponent were positive, then take the reciprocal.</p>
<p><strong>Example:</strong> 2⁻³ = 1 ÷ 2³ = 1 ÷ 8 = 0.125.</p>
<p>A negative exponent does not make the answer negative. It makes it small. Scientific notation relies on this: 10⁻⁶ is one millionth.</p>`,
    },
    {
      heading: 'Fractional exponents',
      html: `<p>A fractional exponent combines a root and a power. The denominator is the root and the numerator is the power: b^(m/n) is the nth root of b, raised to the m.</p>
<ul>
<li>9^(1/2) = √9 = 3</li>
<li>8^(1/3) = ∛8 = 2</li>
<li>27^(2/3) = (∛27)² = 3² = 9</li>
<li>16^(−3/4) = 1 ÷ (∜16)³ = 1 ÷ 2³ = 0.125</li>
</ul>
<p>Enter the exponent as a decimal or as a fraction such as 2/3. A negative base only has a real answer when the root is odd, so (−8)^(1/3) = −2 works but (−8)^(1/2) does not.</p>`,
    },
    {
      heading: 'Rules of exponents',
      html: `<table><thead><tr><th>Rule</th><th>Formula</th><th>Example</th></tr></thead><tbody>
<tr><td>Product</td><td>bᵐ × bⁿ = bᵐ⁺ⁿ</td><td>2³ × 2⁴ = 2⁷ = 128</td></tr>
<tr><td>Quotient</td><td>bᵐ ÷ bⁿ = bᵐ⁻ⁿ</td><td>2⁵ ÷ 2² = 2³ = 8</td></tr>
<tr><td>Power of a power</td><td>(bᵐ)ⁿ = bᵐⁿ</td><td>(2³)² = 2⁶ = 64</td></tr>
<tr><td>Power of a product</td><td>(ab)ⁿ = aⁿbⁿ</td><td>(2 × 3)² = 4 × 9 = 36</td></tr>
<tr><td>Zero exponent</td><td>b⁰ = 1</td><td>7⁰ = 1</td></tr>
<tr><td>Negative exponent</td><td>b⁻ⁿ = 1 ÷ bⁿ</td><td>5⁻² = 1/25 = 0.04</td></tr>
</tbody></table>
<p>These rules only combine powers with the same base. 2³ × 3² has to be worked out as 8 × 9 = 72.</p>`,
    },
  ],
  faqs: [
    { q: 'What is 2 to the power of 10?', a: '1,024. Multiply ten 2s together: 2, 4, 8, 16, 32, 64, 128, 256, 512, 1,024. This is why a kilobyte was traditionally 1,024 bytes.' },
    { q: 'Why is any number to the power of 0 equal to 1?', a: 'Dividing a power by itself gives 1, and the quotient rule says bⁿ ÷ bⁿ = b⁰. So b⁰ must equal 1 for every non-zero base.' },
    { q: 'How do you calculate a negative exponent?', a: 'Work out the power with a positive exponent and take the reciprocal. 4⁻² = 1 ÷ 4² = 1/16 = 0.0625.' },
    { q: 'What does a fractional exponent mean?', a: 'It is a root. An exponent of 1/2 is a square root and 1/3 is a cube root. For m/n, take the nth root and raise it to the m: 8^(2/3) = (∛8)² = 4.' },
    { q: 'Is −3² equal to 9 or −9?', a: 'Written without parentheses, −3² means −(3²) = −9, because the exponent is applied before the minus sign. (−3)² = 9. This calculator treats a negative base as being in parentheses.' },
    { q: 'How do I undo an exponent?', a: 'Use a root to recover the base, or a logarithm to recover the exponent. If 2ˣ = 1,024, then x = log₂ 1,024 = 10. The <a href="/log-calculator/">log calculator</a> does this.' },
  ],
  related: ['square-root-calculator', 'log-calculator', 'scientific-notation-calculator', 'scientific-calculator', 'compound-interest-calculator', 'quadratic-formula-calculator'],
  updated: '2026-12-30',
};
