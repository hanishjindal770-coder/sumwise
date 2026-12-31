import type { CalcLogic, CalcPage, Result } from '../lib/types';

// Fractions are kept exact with big integers; nothing is rounded until the final decimal check.

const bgcd = (a: bigint, b: bigint): bigint => {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b) [a, b] = [b, a % b];
  return a;
};
const pow10 = (n: number): bigint => 10n ** BigInt(n);
const g = (n: bigint | number): string => n.toLocaleString('en-US');

/** Up to 10 significant digits with no floating-point noise. */
function f(n: number): string {
  if (n === 0) return '0';
  return parseFloat(n.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 12 });
}

/** "2 3/8", "-3/8" or "5" from a reduced fraction with a positive denominator. */
function mixed(n: bigint, d: bigint): string {
  if (d === 1n) return g(n);
  const neg = n < 0n;
  const a = neg ? -n : n;
  const whole = a / d;
  const rem = a % d;
  return `${neg ? '-' : ''}${whole > 0n ? `${g(whole)} ` : ''}${rem}/${d}`;
}

const frac = (n: bigint, d: bigint): string => (d === 1n ? g(n) : `${n}/${d}`);

/** Closest fraction to n/d whose denominator is at most `max` (continued fractions, as in Python's limit_denominator). */
function limitDenominator(n: bigint, d: bigint, max: bigint): { n: bigint; d: bigint; terms: bigint[]; convergents: string[] } {
  const terms: bigint[] = [];
  const convergents: string[] = [];
  let [p0, q0, p1, q1] = [0n, 1n, 1n, 0n];
  let [nn, dd] = [n, d];
  for (;;) {
    const a = nn / dd;
    const q2 = q0 + a * q1;
    if (q2 > max) break;
    [p0, q0, p1, q1] = [p1, q1, p0 + a * p1, q2];
    terms.push(a);
    convergents.push(`${p1}/${q1}`);
    [nn, dd] = [dd, nn - a * dd];
    if (dd === 0n) break;
  }
  if (dd === 0n) return { n: p1, d: q1, terms, convergents };
  const k = (max - q0) / q1;
  const b1n = p0 + k * p1;
  const b1d = q0 + k * q1;
  // Pick whichever of the two candidates is closer to n/d.
  const abs = (x: bigint) => (x < 0n ? -x : x);
  const err1 = abs(b1n * d - n * b1d) * q1;
  const err2 = abs(p1 * d - n * q1) * b1d;
  return err2 <= err1 ? { n: p1, d: q1, terms, convergents } : { n: b1n, d: b1d, terms, convergents };
}

function fractionToDecimal(num: number, den: number): Result {
  if (!Number.isInteger(num) || !Number.isInteger(den)) return { error: 'The numerator and denominator must be whole numbers.' };
  if (den === 0) return { error: 'The denominator cannot be zero. Enter a number other than 0 on the bottom.' };
  if (Math.abs(num) > 1e12 || Math.abs(den) > 1e9) return { error: 'Use a numerator up to 1,000,000,000,000 and a denominator up to 1,000,000,000.' };
  const neg = num < 0 !== den < 0 && num !== 0;
  let n = BigInt(Math.abs(num));
  let d = BigInt(Math.abs(den));
  const common = bgcd(n, d);
  const sn = n / common;
  const sd = d / common;
  const whole = sn / sd;
  let rem = sn % sd;
  const seen = new Map<bigint, number>();
  const digits: string[] = [];
  const lines: string[] = [`${g(sn)} ÷ ${g(sd)} = ${g(whole)} remainder ${g(rem)}`];
  let start = -1;
  const LIMIT = 3000;
  while (rem !== 0n && digits.length < LIMIT) {
    if (seen.has(rem)) {
      start = seen.get(rem)!;
      break;
    }
    seen.set(rem, digits.length);
    const next = rem * 10n;
    const q = next / sd;
    if (lines.length < 9) lines.push(`Bring down a 0: ${g(next)} ÷ ${g(sd)} = ${q} remainder ${g(next % sd)}`);
    digits.push(q.toString());
    rem = next % sd;
  }
  const terminating = rem === 0n;
  const repeating = start >= 0;
  const sign = neg ? '-' : '';
  const fixedPart = digits.slice(0, repeating ? start : digits.length).join('');
  const block = repeating ? digits.slice(start).join('') : '';
  let text: string;
  if (terminating) text = `${sign}${g(whole)}${fixedPart ? '.' + fixedPart : ''}`;
  else if (repeating) {
    let shown = fixedPart;
    while (shown.length < Math.max(12, fixedPart.length + block.length * 2) && shown.length < 40) shown += block;
    text = `${sign}${g(whole)}.${shown.slice(0, 40)}…`;
  } else text = `${sign}${g(whole)}.${digits.slice(0, 40).join('')}…`;
  const value = num / den;
  const blockShown = block.length > 30 ? `${block.slice(0, 30)}…` : block;
  let m2 = sd;
  while (m2 % 2n === 0n) m2 /= 2n;
  while (m2 % 5n === 0n) m2 /= 5n;

  const steps: string[] = [];
  if (common > 1n) steps.push(`Simplify first: ${g(n)}/${g(d)} = ${g(sn)}/${g(sd)} after dividing top and bottom by ${g(common)}`);
  steps.push(`Divide the numerator by the denominator using long division. ${lines[0]}`);
  for (const l of lines.slice(1)) steps.push(l);
  if (terminating) steps.push(`The remainder reached 0, so the decimal ends: ${text}`);
  else if (repeating) steps.push(`The remainder ${g(rem)} has appeared before, so from here the ${block.length === 1 ? `digit ${blockShown} repeats` : `${block.length > 30 ? `${g(block.length)}-digit block starting ${blockShown}` : `digits ${blockShown}`} ${block.length > 30 ? 'repeats' : 'repeat'}`} forever: ${text}`);
  else steps.push(`The digits have not started repeating within ${g(LIMIT)} places. The repeating block is longer than that.`);
  steps.push(
    m2 === 1n
      ? `Why it ends: the simplified denominator ${g(sd)} has no prime factors other than 2 and 5.`
      : `Why it repeats: the simplified denominator ${g(sd)} has a prime factor other than 2 or 5, so it can never divide a power of 10 evenly.`,
  );

  return {
    primary: { label: `${g(num)}/${g(den)} as a decimal`, value: text, sub: terminating ? 'Terminating decimal' : repeating ? `Repeating decimal: the ${block.length === 1 ? 'digit' : 'digits'} ${blockShown} ${block.length === 1 ? 'repeats' : 'repeat'}` : 'Repeating decimal', n: value },
    summary: `${g(num)}/${g(den)} equals ${text}${terminating ? ' exactly' : repeating ? `, with ${blockShown} repeating without end` : ''}.`,
    items: [
      { label: 'Decimal type', value: terminating ? 'Terminating' : 'Repeating' },
      ...(repeating ? [{ label: 'Repeating block', value: blockShown, hint: `${g(block.length)} ${block.length === 1 ? 'digit' : 'digits'} long` }] : []),
      { label: 'Rounded to 4 decimal places', value: value.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 }) },
      { label: 'Percent', value: `${f(value * 100)}%` },
      { label: 'Simplified fraction', value: `${sign}${frac(sn, sd)}` },
      ...(sn > sd && sd !== 1n ? [{ label: 'Mixed number', value: mixed(neg ? -sn : sn, sd) }] : []),
    ],
    steps,
  };
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Convert',
      type: 'select',
      segmented: true,
      default: 'd2f',
      options: [
        { value: 'd2f', label: 'Decimal to fraction' },
        { value: 'f2d', label: 'Fraction to decimal' },
      ],
    },
    { id: 'dec', label: 'Decimal', type: 'text', default: '0.375', placeholder: 'e.g. 0.375 or 2.5', showIf: { mode: 'd2f' } },
    {
      id: 'kind',
      label: 'The decimal',
      type: 'select',
      default: 'exact',
      showIf: { mode: 'd2f' },
      options: [
        { value: 'exact', label: 'Ends exactly as typed' },
        { value: 'repeat', label: 'Has trailing digits that repeat forever' },
        { value: 'approx', label: 'Is rounded: find the closest simple fraction' },
        { value: 'inch', label: 'Should become a tape-measure fraction (1/8, 1/16, 1/32, 1/64)' },
      ],
      help: 'Use the second option for decimals such as 0.333… and the third for rounded values such as 0.67 or 3.14159.',
    },
    { id: 'replen', label: 'How many of the last digits repeat', type: 'number', default: 1, min: 1, max: 12, showIf: { mode: 'd2f', kind: 'repeat' }, help: 'For 0.1666… type 0.16 and enter 1. For 0.272727… type 0.27 and enter 2.' },
    { id: 'maxden', label: 'Largest denominator allowed', type: 'number', default: 1000, min: 1, max: 1000000, showIf: { mode: 'd2f', kind: 'approx' }, help: 'A smaller limit gives a simpler fraction that is further from your decimal.' },
    {
      id: 'inch',
      label: 'Round to the nearest',
      type: 'select',
      segmented: true,
      default: '16',
      showIf: { mode: 'd2f', kind: 'inch' },
      options: [
        { value: '8', label: '1/8' },
        { value: '16', label: '1/16' },
        { value: '32', label: '1/32' },
        { value: '64', label: '1/64' },
      ],
    },
    { id: 'num', label: 'Numerator (top)', type: 'number', default: 7, noGroup: true, half: true, showIf: { mode: 'f2d' } },
    { id: 'den', label: 'Denominator (bottom)', type: 'number', default: 12, noGroup: true, half: true, showIf: { mode: 'f2d' } },
  ],
  compute(v) {
    if (v.mode === 'f2d') return fractionToDecimal(v.num as number, v.den as number);

    const raw = String(v.dec ?? '').replace(/[\s,]/g, '').replace(/−/g, '-').replace(/(\.\.\.|…)$/, '');
    const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(raw);
    if (!m || !(m[2] + (m[3] ?? ''))) return { error: 'Enter a decimal number such as 0.375, 2.5 or -1.25. To convert a fraction, switch to “Fraction to decimal”.' };
    const intPart = m[2] || '0';
    const fracPart = m[3] ?? '';
    if (intPart.length > 15 || fracPart.length > 18) return { error: 'Use at most 15 digits before the decimal point and 18 after it.' };
    const neg = m[1] === '-';
    const k = fracPart.length;
    const shownDec = `${neg ? '-' : ''}${g(BigInt(intPart))}${k ? '.' + fracPart : ''}`;
    const N = BigInt(intPart + fracPart);
    const D = pow10(k);
    const sign = neg ? -1n : 1n;
    const steps: string[] = [];
    let n: bigint;
    let d: bigint;
    let label = `${shownDec} as a fraction`;
    let note: string | undefined;

    if (v.kind === 'repeat') {
      const r = v.replen as number;
      if (!Number.isInteger(r)) return { error: 'The number of repeating digits must be a whole number.' };
      if (r > k) return { error: `You typed ${k} decimal ${k === 1 ? 'digit' : 'digits'}, so at most ${k} can repeat. Type the repeating block at least once, for example 0.16 with 1 repeating digit.` };
      const fixedDigits = fracPart.slice(0, k - r);
      const block = fracPart.slice(k - r);
      if (/^0+$/.test(block)) return { error: 'The repeating digits are all zeros, which means the decimal simply ends. Choose “Ends exactly as typed” instead.' };
      const shownRep = `${neg ? '-' : ''}${g(BigInt(intPart))}.${fixedDigits}${block}${block}${block.length < 3 ? block : ''}…`;
      label = `${shownRep} as a fraction`;
      const top = N - BigInt(intPart + fixedDigits);
      const bottom = pow10(k) - pow10(k - r);
      steps.push(`Let x = ${shownRep.replace('-', '')} where ${block} repeats forever.`);
      steps.push(`Multiply by ${g(pow10(k))} to move one full repeating block to the left of the point: ${g(pow10(k))}x = ${g(N)}.${block}${block}…`);
      steps.push(k - r === 0 ? `The original is x = ${intPart}.${block}${block}…` : `Multiply by ${g(pow10(k - r))} to move just the non-repeating digits: ${g(pow10(k - r))}x = ${g(BigInt(intPart + fixedDigits))}.${block}${block}…`);
      steps.push(`Subtract. The repeating tails cancel: ${g(pow10(k))}x − ${k - r === 0 ? '' : g(pow10(k - r))}x = ${g(N)} − ${g(BigInt(intPart + fixedDigits))}, so ${g(bottom)}x = ${g(top)}`);
      steps.push(`Divide both sides by ${g(bottom)}: x = ${top}/${bottom}`);
      n = top;
      d = bottom;
    } else if (v.kind === 'approx') {
      const max = v.maxden as number;
      if (!Number.isInteger(max)) return { error: 'The largest denominator must be a whole number, such as 16 or 1000.' };
      const c = bgcd(N, D);
      const best = limitDenominator(N / c, D / c, BigInt(max));
      steps.push(`Write the decimal as an exact fraction first: ${shownDec.replace('-', '')} = ${N}/${D}${c > 1n ? ` = ${N / c}/${D / c}` : ''}`);
      if (D / c <= BigInt(max)) {
        steps.push(`Its denominator, ${g(D / c)}, is already within your limit of ${g(max)}, so no approximation is needed.`);
      } else {
        steps.push(`Its denominator, ${g(D / c)}, is over your limit of ${g(max)}, so look for the closest fraction with a smaller denominator.`);
        steps.push(`Expand as a continued fraction: [${best.terms.slice(0, 1).join('')}; ${best.terms.slice(1).join(', ')}]. Each term gives a better approximation: ${best.convergents.slice(-6).join(', ')}`);
        steps.push(`The closest fraction with a denominator of ${g(max)} or less is ${best.n}/${best.d}`);
      }
      n = best.n;
      d = best.d;
      const exactVal = Number(N) / Number(D);
      const err = Number(n) / Number(d) - exactVal;
      note = Math.abs(err) < 1e-15 ? 'This fraction equals the decimal exactly.' : `This fraction is ${f(Number(n) / Number(d))}, which differs from ${shownDec.replace('-', '')} by ${Math.abs(err) < 1e-12 ? 'less than 0.000000000001' : parseFloat(Math.abs(err).toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 15 })}.`;
      label = `${shownDec} as the closest fraction`;
    } else if (v.kind === 'inch') {
      const parts = BigInt(['8', '16', '32', '64'].includes(String(v.inch)) ? String(v.inch) : '16');
      // Round N/D × parts to the nearest whole number, with halves going up.
      const count = (N * parts * 2n + D) / (D * 2n);
      const exactTimes = (Number(N) / Number(D)) * Number(parts);
      steps.push(`Multiply the decimal by ${parts} to count how many ${parts}ths it contains: ${shownDec.replace('-', '')} × ${parts} = ${f(exactTimes)}`);
      steps.push(count * D === N * parts ? `That is a whole number, so the decimal is exactly ${count}/${parts}.` : `Round to the nearest whole number: ${g(count)}. The closest fraction is ${count}/${parts}.`);
      n = count;
      d = parts;
      const err = Number(count) / Number(parts) - Number(N) / Number(D);
      note = count * D === N * parts ? 'This fraction equals the decimal exactly.' : `Rounding to the nearest 1/${parts} moves the value ${err > 0 ? 'up' : 'down'} by ${parseFloat(Math.abs(err).toPrecision(3)).toLocaleString('en-US', { maximumFractionDigits: 10 })}. The most it can ever be off is half of 1/${parts}, which is ${f(0.5 / Number(parts))}.`;
      label = `${shownDec} to the nearest 1/${parts}`;
    } else {
      steps.push(k === 0 ? `${shownDec.replace('-', '')} has no decimal digits, so it is already a whole number: ${N}/1` : `Count the digits after the decimal point: ${fracPart} has ${k} ${k === 1 ? 'digit' : 'digits'}.`);
      if (k > 0) steps.push(`Write the digits over 1 followed by ${k} ${k === 1 ? 'zero' : 'zeros'}: ${shownDec.replace('-', '')} = ${N}/${D}`);
      n = N;
      d = D;
    }

    const c = bgcd(n, d);
    const sn = (n / c) * sign;
    const sd = d / c;
    if (c > 1n) steps.push(`Simplify: the greatest common factor of ${g(n)} and ${g(d)} is ${g(c)}. ${g(n)} ÷ ${g(c)} = ${g(n / c)} and ${g(d)} ÷ ${g(c)} = ${g(sd)}, giving ${frac(n / c, sd)}`);
    else if (sd !== 1n) steps.push(`${n}/${d} is already in lowest terms.`);
    const isMixed = sd !== 1n && (sn < 0n ? -sn : sn) > sd;
    if (isMixed) steps.push(`As a mixed number: ${g(n / c)} ÷ ${g(sd)} = ${g(n / c / sd)} remainder ${g((n / c) % sd)}, so ${mixed(n / c, sd)}`);
    const value = Number(sn) / Number(sd);
    if (neg && sn !== 0n) steps.push(`Put the minus sign back: ${frac(sn, sd)}`);
    steps.push(`Check by dividing: ${g(sn < 0n ? -sn : sn)} ÷ ${g(sd)} = ${f(Math.abs(value))}${v.kind === 'repeat' ? '…' : ''}`);

    return {
      primary: { label, value: frac(sn, sd), sub: isMixed ? `Mixed number: ${mixed(sn, sd)}` : undefined, n: value },
      summary:
        sd === 1n && v.kind === 'exact'
          ? `${shownDec} is a whole number. As a fraction it is ${g(sn)}/1.`
          : `${label.replace(/ (as a fraction|as the closest fraction|to the nearest 1\/\d+)$/, '')} ${note && !note.startsWith('This fraction equals') ? 'is approximately' : 'equals'} ${frac(sn, sd)}${isMixed ? `, or ${mixed(sn, sd)}` : ''}.`,
      items: [
        { label: 'Fraction in lowest terms', value: frac(sn, sd) },
        ...(isMixed ? [{ label: 'Mixed number', value: mixed(sn, sd) }] : []),
        ...(c > 1n ? [{ label: 'Before simplifying', value: `${neg ? '-' : ''}${n}/${d}`, hint: `Divided top and bottom by ${g(c)}` }] : []),
        { label: 'Decimal value of the fraction', value: f(value) + (v.kind === 'repeat' ? '…' : '') },
        { label: 'Percent', value: `${f(value * 100)}%` },
      ],
      steps,
      notes: note ? [note] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'decimal-to-fraction-calculator',
  name: 'Decimal to Fraction Calculator',
  category: 'math',
  title: 'Decimal to Fraction Calculator (and Fraction to Decimal)',
  description:
    'Convert a decimal to a simplified fraction or a fraction to a decimal. Handles repeating decimals and closest-fraction approximations, with steps shown.',
  intro: 'Convert in either direction. Decimals become fractions in lowest terms, including repeating decimals such as 0.333… Fractions become decimals with the repeating digits identified.',
  aliases: ['decimal to fraction', 'fraction to decimal', 'convert decimal to fraction', 'repeating decimal to fraction', 'decimal as a fraction', 'fraction converter', 'inch fraction calculator'],
  formula: 'Terminating:  0.375 = 375/1000 = 3/8\nRepeating:    x = 0.1666…   →   100x − 10x = 16 − 1   →   x = 15/90 = 1/6\nFraction:     numerator ÷ denominator',
  sections: [
    {
      heading: 'How to convert a decimal to a fraction',
      html: `<ol>
<li>Count the digits after the decimal point.</li>
<li>Write the number without the point over 1 followed by that many zeros.</li>
<li>Divide top and bottom by their greatest common factor.</li>
</ol>
<p><strong>Example: 0.375.</strong> Three decimal digits, so 0.375 = 375/1000. The greatest common factor of 375 and 1,000 is 125. Dividing both gives <strong>3/8</strong>.</p>
<p>For a number above 1, such as 2.375, the same steps give 2375/1000 = 19/8, which is 2 3/8 as a mixed number.</p>`,
    },
    {
      heading: 'Repeating decimals',
      html: `<p>A repeating decimal never ends, so the method above does not apply directly. Algebra removes the repeating tail instead.</p>
<p><strong>Example: 0.1666…</strong> (the 6 repeats). Let x = 0.1666… Then 100x = 16.666… and 10x = 1.666… Subtracting cancels the tails: 90x = 15, so x = 15/90 = <strong>1/6</strong>.</p>
<p>In the calculator, type the decimal with the repeating block written once (0.16), choose the repeating option and say how many of the last digits repeat (1).</p>`,
    },
    {
      heading: 'Rounded decimals and the closest fraction',
      html: `<p>A rounded decimal such as 0.67 is exactly 67/100, but it usually stands for 2/3. The closest-fraction option searches for the simplest fraction near your decimal, with a denominator no larger than the limit you set. It uses continued fractions, which always find the best match for a given denominator size.</p>
<p>With a limit of 10, 0.67 becomes 2/3. With a limit of 1,000, 3.14159 becomes 355/113, the classic approximation of π.</p>
<p>For shop and construction work, choose the tape-measure option instead. It rounds to the nearest 1/8, 1/16, 1/32 or 1/64 and then simplifies, so 0.3 becomes 5/16 when working in sixteenths and 0.4375 becomes exactly 7/16.</p>`,
    },
    {
      heading: 'Common conversions',
      html: `<table><thead><tr><th>Fraction</th><th>Decimal</th><th>Fraction</th><th>Decimal</th></tr></thead><tbody>
<tr><td>1/2</td><td>0.5</td><td>1/8</td><td>0.125</td></tr>
<tr><td>1/3</td><td>0.333…</td><td>3/8</td><td>0.375</td></tr>
<tr><td>2/3</td><td>0.666…</td><td>5/8</td><td>0.625</td></tr>
<tr><td>1/4</td><td>0.25</td><td>7/8</td><td>0.875</td></tr>
<tr><td>3/4</td><td>0.75</td><td>1/16</td><td>0.0625</td></tr>
<tr><td>1/5</td><td>0.2</td><td>1/6</td><td>0.1666…</td></tr>
</tbody></table>
<p>A fraction in lowest terms gives a decimal that ends only when its denominator has no prime factors other than 2 and 5. Halves, quarters, eighths, fifths and tenths end. Thirds, sixths, sevenths and ninths repeat.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you convert a decimal to a fraction?', a: 'Write the decimal digits over a power of ten and simplify. 0.375 has three decimal digits, so it is 375/1000, which reduces to 3/8.' },
    { q: 'What is 0.333 repeating as a fraction?', a: '1/3. If x = 0.333…, then 10x = 3.333…, and subtracting gives 9x = 3, so x = 3/9 = 1/3.' },
    { q: 'How do you turn a fraction into a decimal?', a: 'Divide the numerator by the denominator. 7 ÷ 12 = 0.58333…, where the 3 repeats. 3 ÷ 8 = 0.375 exactly.' },
    { q: 'What is 0.75 as a fraction?', a: '3/4. Write it as 75/100 and divide the top and bottom by 25.' },
    { q: 'How do I convert a decimal to a fraction of an inch?', a: 'Multiply the decimal by 16 and round to a whole number to get sixteenths, then simplify. 0.3 × 16 = 4.8, which rounds to 5, so 0.3 inch is about 5/16 inch. The tape-measure option does this for eighths through sixty-fourths.' },
    { q: 'Why do some fractions give repeating decimals?', a: 'Decimals are built on powers of 10, which only have the prime factors 2 and 5. If a simplified fraction’s denominator contains any other prime, such as 3 or 7, the division never comes out even and the digits repeat.' },
  ],
  related: ['fraction-calculator', 'percentage-calculator', 'rounding-calculator', 'lcm-gcf-calculator', 'ratio-calculator', 'length-converter'],
  updated: '2026-12-30',
};
