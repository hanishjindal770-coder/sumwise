import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';

/** Up to `sig` significant digits with no floating-point noise. */
function f(n: number, sig = 10): string {
  if (n === 0 || Math.abs(n) < 1e-14) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6) {
    const [m, e] = n.toExponential(sig - 1).split('e');
    return `${parseFloat(m)} × 10^${Number(e)}`;
  }
  return parseFloat(n.toPrecision(sig)).toLocaleString('en-US', { maximumFractionDigits: 12 });
}

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (s: string): string => s.split('').map((c) => (c >= '0' && c <= '9' ? SUB[+c] : c === '.' ? '.' : c)).join('');

/** "log₂ 64" for a whole-number base, otherwise "log base 0.5 of 64". */
const logName = (base: string, arg: string): string => (/^\d+$/.test(base) ? `log${sub(base)} ${arg}` : `log base ${base} of ${arg}`);

/** Wrap negatives in parentheses for readable working. */
const p = (n: number): string => (n < 0 ? `(${f(n)})` : f(n));

/** Logarithm with rounding noise removed when the answer is a whole number (log10 of 1000 is exactly 3). */
function logb(x: number, b: number): number {
  const r = b === 10 ? Math.log10(x) : b === 2 ? Math.log2(x) : Math.log(x) / Math.log(b);
  const near = Math.round(r);
  return Math.abs(r - near) < 1e-12 && Math.abs(Math.pow(b, near) - x) <= x * 1e-12 ? near : r;
}

export const calc: CalcLogic = {
  fields: [
    { id: 'x', label: 'Number (x)', type: 'number', default: 64, help: 'Must be greater than zero' },
    {
      id: 'base',
      label: 'Base',
      type: 'select',
      default: '2',
      options: [
        { value: '10', label: 'Base 10 (common log, log)' },
        { value: 'e', label: 'Base e (natural log, ln)' },
        { value: '2', label: 'Base 2 (binary log, log₂)' },
        { value: 'custom', label: 'Another base' },
      ],
    },
    { id: 'b', label: 'Base (b)', type: 'number', default: 4, showIf: { base: 'custom' }, help: 'Positive and not equal to 1' },
  ],
  compute(v) {
    const x = v.x as number;
    if (!(x > 0)) return { error: 'The number must be greater than zero. Logarithms of zero and of negative numbers are not real numbers.' };
    const isE = v.base === 'e';
    const b = isE ? Math.E : v.base === 'custom' ? (v.b as number) : v.base === '10' ? 10 : 2;
    if (!(b > 0)) return { error: 'The base must be greater than zero.' };
    if (b === 1) return { error: 'The base cannot be 1, because 1 raised to any power is still 1. Choose a different base.' };
    const baseText = isE ? 'e' : f(b);
    const name = isE ? `ln ${f(x)}` : v.base === '10' ? `log ${f(x)}` : logName(baseText, f(x));
    const result = isE ? logb(x, Math.E) : logb(x, b);
    if (!Number.isFinite(result)) return { error: 'That value is outside the range this calculator can handle.' };
    const lnX = Math.log(x);
    const lnB = Math.log(b);
    const whole = Number.isInteger(result);
    const steps: string[] = [`${name} asks: ${baseText} raised to what power gives ${f(x)}?`];

    if (isE) {
      steps.push(`The natural log uses the base e = 2.718281828. Evaluate directly: ln ${f(x)} = ${f(result)}`);
      steps.push(`Cross-check with the change of base formula from base 10: log ${f(x)} ÷ log e = ${f(Math.log10(x))} ÷ ${f(Math.LOG10E)} = ${f(result)}`);
    } else {
      steps.push(`Change of base formula: log base b of x = ln x ÷ ln b. It works with any base, so base 10 gives the same answer.`);
      steps.push(`Natural log of the number: ln ${f(x)} = ${f(lnX)}`);
      steps.push(`Natural log of the base: ln ${baseText} = ${f(lnB)}`);
      steps.push(`Divide: ${f(lnX)} ÷ ${p(lnB)} = ${f(result)}`);
    }
    steps.push(`Check: ${baseText}^${p(result)} = ${f(Math.pow(b, result), 8)}${whole && result !== 0 ? `, so ${f(x)} is an exact power of ${baseText}` : ''}`);

    const ln = logb(x, Math.E);
    const l10 = logb(x, 10);
    const l2 = logb(x, 2);
    const items: ResultItem[] = [];
    if (!isE) items.push({ label: `Natural log: ln ${f(x)}`, value: f(ln), hint: 'Base e' });
    if (v.base !== '10') items.push({ label: `Common log: log₁₀ ${f(x)}`, value: f(l10), hint: 'Base 10' });
    if (v.base !== '2') items.push({ label: `Binary log: log₂ ${f(x)}`, value: f(l2), hint: 'Base 2' });
    items.push({ label: 'Exponential form', value: `${baseText}^${p(result)} = ${f(x)}` });
    if (!isE && x !== 1) items.push({ label: 'Bases swapped', value: `${logName(f(x), baseText)} = ${f(1 / result)}`, hint: 'The reciprocal of the result' });
    items.push({ label: 'Sign of the result', value: result > 0 ? 'Positive' : result < 0 ? 'Negative' : 'Zero', hint: x === 1 ? 'The log of 1 is 0 in every base' : (x > 1) === (b > 1) ? 'The number and the base are on the same side of 1' : 'The number and the base are on opposite sides of 1' });

    return {
      primary: { label: name, value: f(result), n: result },
      summary: `The logarithm of ${f(x)} to base ${baseText} is ${f(result)}, because ${baseText} raised to the power ${f(result)} equals ${f(x)}.`,
      items,
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'log-calculator',
  name: 'Log Calculator',
  category: 'math',
  title: 'Log Calculator: Logarithm in Any Base, ln, log10, log2',
  description:
    'Calculate the logarithm of a number in any base, including ln, log10 and log2. Shows the change of base formula step by step and checks the answer.',
  intro: 'Enter a number and choose a base. The calculator returns the logarithm, shows the change of base working, and lists the natural, common and binary logs side by side.',
  aliases: ['logarithm calculator', 'log base 2', 'ln calculator', 'natural log calculator', 'log10', 'change of base', 'antilog', 'log base calculator', 'logarithm'],
  formula: 'log_b(x) = y   means   b^y = x\n\nChange of base:  log_b(x) = ln(x) ÷ ln(b) = log₁₀(x) ÷ log₁₀(b)',
  sections: [
    {
      heading: 'What a logarithm is',
      html: `<p>A logarithm answers the question: to what power must the base be raised to produce this number? It is the reverse of an exponent.</p>
<ul>
<li>2⁶ = 64, so log₂ 64 = 6</li>
<li>10³ = 1,000, so log₁₀ 1,000 = 3</li>
<li>e¹ = e, so ln e = 1</li>
</ul>
<p>The number must be positive. The base must be positive and cannot be 1. The result can be any real number: it is negative when the number is between 0 and 1 (for a base above 1), and zero when the number is exactly 1.</p>`,
    },
    {
      heading: 'The three common bases',
      html: `<table><thead><tr><th>Name</th><th>Written</th><th>Base</th><th>Where it is used</th></tr></thead><tbody>
<tr><td>Common log</td><td>log or log₁₀</td><td>10</td><td>pH, decibels, the Richter scale, orders of magnitude</td></tr>
<tr><td>Natural log</td><td>ln</td><td>e ≈ 2.71828</td><td>Calculus, continuous growth and decay, compound interest</td></tr>
<tr><td>Binary log</td><td>log₂ or lb</td><td>2</td><td>Computer science, bits, doubling times</td></tr>
</tbody></table>
<p>On most calculators the LOG key means base 10 and the LN key means base e. In programming languages and advanced math texts, “log” with no base often means the natural log, so check the context.</p>`,
    },
    {
      heading: 'Change of base formula',
      html: `<p>Calculators only have keys for base 10 and base e. To find a log in any other base, divide the log of the number by the log of the base:</p>
<p><strong>log<em>b</em>(x) = ln(x) ÷ ln(b)</strong></p>
<p><strong>Example: log₂ 64.</strong> ln 64 = 4.158883 and ln 2 = 0.693147. Dividing gives 4.158883 ÷ 0.693147 = <strong>6</strong>. Check: 2⁶ = 64.</p>
<p>It makes no difference whether you use ln or log₁₀ for the two logs, as long as you use the same one for both.</p>`,
    },
    {
      heading: 'Logarithm rules',
      html: `<table><thead><tr><th>Rule</th><th>Formula</th><th>Example (base 2)</th></tr></thead><tbody>
<tr><td>Product</td><td>log(xy) = log x + log y</td><td>log₂ 32 = log₂ 4 + log₂ 8 = 2 + 3</td></tr>
<tr><td>Quotient</td><td>log(x ÷ y) = log x − log y</td><td>log₂ 4 = log₂ 32 − log₂ 8 = 5 − 3</td></tr>
<tr><td>Power</td><td>log(xⁿ) = n × log x</td><td>log₂ 8² = 2 × 3 = 6</td></tr>
<tr><td>Log of 1</td><td>log 1 = 0</td><td>2⁰ = 1</td></tr>
<tr><td>Log of the base</td><td>log_b(b) = 1</td><td>log₂ 2 = 1</td></tr>
</tbody></table>
<p>The power rule is what makes logs useful for solving equations with the unknown in the exponent. To find how long money takes to double at 7% a year, solve 1.07ᵗ = 2: t = ln 2 ÷ ln 1.07 = 10.24 years.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the difference between log and ln?', a: 'On a calculator, log is the logarithm to base 10 and ln is the logarithm to base e, about 2.71828. They differ by a constant factor: ln x = 2.302585 × log x.' },
    { q: 'How do I calculate log base 2?', a: 'Divide the natural log of the number by the natural log of 2. For 64: ln 64 ÷ ln 2 = 4.158883 ÷ 0.693147 = 6.' },
    { q: 'What is the log of 0?', a: 'It does not exist. No power of a positive base equals zero. As the number approaches zero, its log falls without limit toward negative infinity.' },
    { q: 'Can you take the log of a negative number?', a: 'Not within the real numbers, because a positive base raised to any real power is positive. Logs of negative numbers exist only as complex numbers.' },
    { q: 'What is an antilog?', a: 'The antilog reverses a logarithm by raising the base to that power. If log₁₀ x = 3, then x = 10³ = 1,000. The <a href="/exponent-calculator/">exponent calculator</a> does this.' },
    { q: 'What is log base 10 of 1000?', a: '3, because 10 × 10 × 10 = 1,000. Every extra factor of ten adds 1 to the common log, so log 10,000 = 4 and log 0.01 = −2.' },
  ],
  related: ['exponent-calculator', 'scientific-notation-calculator', 'square-root-calculator', 'compound-interest-calculator', 'rule-of-72-calculator', 'scientific-calculator'],
  updated: '2026-12-30',
};
