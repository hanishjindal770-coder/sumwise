import type { CalcLogic, CalcPage } from '../lib/types';

// All rounding here is done on the decimal digits themselves (as big integers), never on binary
// floating-point values, so a number such as 2.675 rounds the way it does on paper.

interface Dec {
  neg: boolean;
  /** All digits as an integer, e.g. 2675 for 2.675. */
  d: bigint;
  /** Number of digits after the decimal point. */
  s: number;
}

const pow10 = (n: number): bigint => 10n ** BigInt(n);

function parse(text: unknown): Dec | null {
  const t = String(text ?? '').replace(/[\s,$]/g, '').replace(/−/g, '-').toLowerCase();
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/.exec(t);
  if (!m || !(m[2] + (m[3] ?? ''))) return null;
  const exp = m[4] ? Number(m[4]) : 0;
  if (Math.abs(exp) > 40) return null;
  let digits = m[2] + (m[3] ?? '');
  let s = (m[3] ?? '').length - exp;
  if (s < 0) {
    digits += '0'.repeat(-s);
    s = 0;
  }
  if (digits.length > 80) return null;
  return { neg: m[1] === '-', d: BigInt(digits), s };
}

/** Write an integer of digits with `scale` decimal places, with thousands separators. */
function show(d: bigint, scale: number, neg = false, strip = false): string {
  let str = d.toString();
  let frac = '';
  if (scale > 0) {
    str = str.padStart(scale + 1, '0');
    frac = str.slice(-scale);
    str = str.slice(0, -scale);
    if (strip) frac = frac.replace(/0+$/, '');
  }
  const whole = str.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg && d !== 0n ? '-' : '') + whole + (frac ? '.' + frac : '');
}

type Mode = 'halfup' | 'halfeven' | 'up' | 'down' | 'trunc';

/** Round x to a multiple of 10^p. Returns the multiple count q, and how the discarded part compared with half. */
function roundAt(x: Dec, p: number, mode: Mode): { q: bigint; exact: boolean; cmp: number; lower: bigint; rem: bigint; shift: number } {
  const shift = x.s + p;
  if (shift <= 0) return { q: x.d * pow10(-shift), exact: true, cmp: -1, lower: x.d * pow10(-shift), rem: 0n, shift };
  const div = pow10(shift);
  const lower = x.d / div;
  const rem = x.d % div;
  if (rem === 0n) return { q: lower, exact: true, cmp: -1, lower, rem, shift };
  const twice = rem * 2n;
  const cmp = twice > div ? 1 : twice === div ? 0 : -1;
  let away: boolean;
  if (mode === 'halfup') away = cmp >= 0;
  else if (mode === 'halfeven') away = cmp > 0 || (cmp === 0 && lower % 2n === 1n);
  else if (mode === 'up') away = !x.neg;
  else if (mode === 'down') away = x.neg;
  else away = false;
  return { q: away ? lower + 1n : lower, exact: false, cmp, lower, rem, shift };
}

/** Text for q × 10^p. */
const place = (q: bigint, p: number, neg: boolean): string => (p >= 0 ? show(q * pow10(p), 0, neg) : show(q, -p, neg));

const PLACES: { value: string; p: number; label: string; name: string }[] = [
  { value: 'p6', p: 6, label: 'Millions', name: 'million' },
  { value: 'p5', p: 5, label: 'Hundred thousands', name: 'hundred thousand' },
  { value: 'p4', p: 4, label: 'Ten thousands', name: 'ten thousand' },
  { value: 'p3', p: 3, label: 'Thousands', name: 'thousand' },
  { value: 'p2', p: 2, label: 'Hundreds', name: 'hundred' },
  { value: 'p1', p: 1, label: 'Tens', name: 'ten' },
  { value: 'p0', p: 0, label: 'Ones (whole number)', name: 'whole number' },
  { value: 'm1', p: -1, label: 'Tenths (1 decimal place)', name: 'tenth' },
  { value: 'm2', p: -2, label: 'Hundredths (2 decimal places)', name: 'hundredth' },
  { value: 'm3', p: -3, label: 'Thousandths (3 decimal places)', name: 'thousandth' },
  { value: 'm4', p: -4, label: 'Ten-thousandths (4 decimal places)', name: 'ten-thousandth' },
  { value: 'm5', p: -5, label: 'Hundred-thousandths (5 decimal places)', name: 'hundred-thousandth' },
  { value: 'm6', p: -6, label: 'Millionths (6 decimal places)', name: 'millionth' },
];

const MODES: { value: Mode; label: string; rule: string }[] = [
  { value: 'halfup', label: 'Half up (standard)', rule: 'round to the nearest value, and when exactly halfway go away from zero' },
  { value: 'halfeven', label: 'Half even (banker’s)', rule: 'round to the nearest value, and when exactly halfway go to the neighbor whose last digit is even' },
  { value: 'up', label: 'Always up (ceiling)', rule: 'always go to the larger neighbor' },
  { value: 'down', label: 'Always down (floor)', rule: 'always go to the smaller neighbor' },
  { value: 'trunc', label: 'Truncate (toward zero)', rule: 'drop the extra digits without adjusting' },
];

export const calc: CalcLogic = {
  fields: [
    { id: 'x', label: 'Number to round', type: 'text', default: '2.675', placeholder: 'e.g. 1234.5678' },
    {
      id: 'to',
      label: 'Round to',
      type: 'select',
      segmented: true,
      default: 'place',
      options: [
        { value: 'place', label: 'A place value' },
        { value: 'sig', label: 'Significant figures' },
      ],
    },
    { id: 'place', label: 'Nearest', type: 'select', default: 'm2', showIf: { to: 'place' }, options: PLACES.map(({ value, label }) => ({ value, label })) },
    { id: 'sig', label: 'Significant figures', type: 'number', default: 3, min: 1, max: 30, showIf: { to: 'sig' } },
    { id: 'mode', label: 'Rounding method', type: 'select', default: 'halfup', options: MODES.map(({ value, label }) => ({ value, label })), help: 'Half up is the method taught in school and used by most stores and spreadsheets.' },
  ],
  compute(v) {
    const x = parse(v.x);
    if (!x) return { error: 'Enter a number to round, such as 1234.5678 or 2.675. Letters and symbols other than a minus sign and a decimal point are not accepted.' };
    const mode = (MODES.find((m) => m.value === v.mode) ?? MODES[0]).value;
    const modeInfo = MODES.find((m) => m.value === mode)!;
    const original = show(x.d, x.s, x.neg);
    const bySig = v.to === 'sig';
    let p: number;
    let target: string;
    const steps: string[] = [];

    if (bySig) {
      const n = v.sig as number;
      if (!Number.isInteger(n)) return { error: 'Significant figures must be a whole number, such as 2 or 3.' };
      if (x.d === 0n) return { error: 'Zero has no significant figures to round. Enter a non-zero number.' };
      const len = x.d.toString().length;
      p = len - x.s - n;
      target = `${n} significant ${n === 1 ? 'figure' : 'figures'}`;
      steps.push(`Count significant figures from the first non-zero digit. In ${original} that digit is ${x.d.toString()[0]}, and the number has ${len} significant ${len === 1 ? 'digit' : 'digits'} as written.`);
      steps.push(n >= len ? `You asked for ${n}, which is at least as many as the number has, so no rounding is needed.` : `Keeping the first ${n} means the answer must be a multiple of ${p >= 0 ? show(pow10(p), 0) : show(1n, -p)}.`);
    } else {
      const pl = PLACES.find((q) => q.value === v.place) ?? PLACES[8];
      p = pl.p;
      target = `the nearest ${pl.name}`;
      steps.push(`Rounding to ${target} means the answer must be a multiple of ${p >= 0 ? show(pow10(p), 0) : show(1n, -p)}${p < 0 ? `, which keeps ${-p} decimal ${p === -1 ? 'place' : 'places'}` : ''}.`);
    }

    const run = (m: Mode) => {
      const r = roundAt(x, p, m);
      let q = r.q;
      let pp = p;
      // In significant-figure mode a carry (9.99 → 10.0) would add a digit, so drop the extra zero.
      if (bySig && q.toString().length > (v.sig as number) && q % 10n === 0n) {
        q /= 10n;
        pp += 1;
      }
      return { ...r, text: place(q, pp, x.neg && q !== 0n), q, pp };
    };
    const r = run(mode);
    const result = r.text;

    if (r.exact) {
      steps.push(`${original} is already a multiple of that place value, so every rounding method leaves it at ${result}.`);
    } else {
      const lowText = place(r.lower, p, x.neg && r.lower !== 0n);
      const highText = place(r.lower + 1n, p, x.neg);
      const keep = r.lower % 10n;
      const dropped = r.rem.toString().padStart(r.shift, '0');
      steps.push(`The digit in the rounding position is ${keep}. The digits after it are ${dropped.replace(/0+$/, '') || '0'}${r.shift > x.s ? ' (reading through to the ones place)' : ''}.`);
      steps.push(`The two candidates are ${x.neg ? highText : lowText} and ${x.neg ? lowText : highText}. ${original} is ${r.cmp === 0 ? 'exactly halfway between them' : r.cmp > 0 ? `more than halfway toward ${highText}` : `less than halfway toward ${highText}`}${r.cmp === 0 ? '' : `, because the dropped digits (${dropped.replace(/0+$/, '')}) are ${r.cmp > 0 ? 'more' : 'less'} than a 5 followed by zeros`}.`);
      steps.push(`${modeInfo.label}: ${modeInfo.rule}.`);
      if (mode === 'halfeven' && r.cmp === 0) steps.push(`It is a tie. The rounding digit ${keep} is ${keep % 2n === 0n ? 'even, so it stays' : `odd, so it goes up to ${(keep + 1n) % 10n}`}.`);
      steps.push(`${original} rounds to ${result}.`);
    }

    // Exact difference between the rounded value and the original.
    const S = Math.max(x.s, -r.pp, 0);
    const origScaled = x.d * pow10(S - x.s) * (x.neg ? -1n : 1n);
    const resScaled = r.q * pow10(r.pp + S) * (x.neg ? -1n : 1n);
    const diff = resScaled - origScaled;
    const diffText = (diff > 0n ? '+' : '') + show(diff < 0n ? -diff : diff, S, diff < 0n, true);
    const asNumber = Number(result.replace(/,/g, ''));

    return {
      primary: { label: `${original} rounded to ${target}`, value: result, n: Number.isFinite(asNumber) ? asNumber : undefined, sub: modeInfo.label },
      summary: r.exact ? `${original} needs no rounding at ${target}: it is already ${result}.` : `${original} rounded to ${target} is ${result}.`,
      items: [
        { label: 'Original number', value: original },
        { label: 'Change from rounding', value: diff === 0n ? '0' : diffText, hint: diff === 0n ? 'Nothing was changed' : diff > 0n ? 'Rounded up' : 'Rounded down' },
        ...(!r.exact ? [{ label: 'Nearest values below and above', value: `${x.neg ? place(r.lower + 1n, p, true) : place(r.lower, p, false)} and ${x.neg ? place(r.lower, p, r.lower !== 0n) : place(r.lower + 1n, p, false)}` }] : []),
      ],
      table: {
        title: 'Result with each rounding method',
        columns: ['Method', 'Result', 'Rule'],
        rows: MODES.map((m) => [m.label, run(m.value).text, m.rule[0].toUpperCase() + m.rule.slice(1)]),
      },
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'rounding-calculator',
  name: 'Rounding Calculator',
  category: 'math',
  title: 'Rounding Calculator: Decimal Places & Significant Figures',
  description:
    'Round a number to any place value or number of significant figures. Compare half up, half even, ceiling, floor and truncation, with the steps explained.',
  intro: 'Enter a number and choose a place value or a number of significant figures. The result is shown for the method you pick, next to what every other method would give.',
  aliases: ['round to nearest', 'rounding numbers', 'round to 2 decimal places', 'significant figures calculator', 'sig fig calculator', 'round to nearest tenth', 'round to nearest hundredth', 'bankers rounding', 'round half even'],
  formula: 'Look at the first digit being dropped:\n  0 to 4  →  keep the rounding digit\n  5 to 9  →  raise the rounding digit by 1',
  sections: [
    {
      heading: 'How to round a number',
      html: `<ol>
<li>Find the digit in the place you are rounding to. This is the rounding digit.</li>
<li>Look at the digit immediately to its right.</li>
<li>If that digit is 0, 1, 2, 3 or 4, leave the rounding digit alone. If it is 5 or more, add 1 to the rounding digit.</li>
<li>Drop every digit after the rounding digit. To the left of the decimal point, replace them with zeros.</li>
</ol>
<p><strong>Example:</strong> round 2.675 to the nearest hundredth. The rounding digit is 7 and the next digit is 5, so the 7 goes up to 8 and the answer is <strong>2.68</strong>.</p>
<p>Many programming languages return 2.67 for this, because they store 2.675 in binary as a value slightly below it. This calculator works on the decimal digits exactly as written, so it gives the answer you would get on paper.</p>`,
    },
    {
      heading: 'Place value names',
      html: `<table><thead><tr><th>Place</th><th>Multiple of</th><th>1,234.5678 becomes</th></tr></thead><tbody>
<tr><td>Thousands</td><td>1,000</td><td>1,000</td></tr>
<tr><td>Hundreds</td><td>100</td><td>1,200</td></tr>
<tr><td>Tens</td><td>10</td><td>1,230</td></tr>
<tr><td>Ones</td><td>1</td><td>1,235</td></tr>
<tr><td>Tenths</td><td>0.1</td><td>1,234.6</td></tr>
<tr><td>Hundredths</td><td>0.01</td><td>1,234.57</td></tr>
<tr><td>Thousandths</td><td>0.001</td><td>1,234.568</td></tr>
</tbody></table>
<p>Money is rounded to hundredths (cents). “Two decimal places” and “nearest hundredth” mean the same thing.</p>`,
    },
    {
      heading: 'Rounding methods compared',
      html: `<p>The methods only disagree about what to do with the digits being dropped.</p>
<table><thead><tr><th>Method</th><th>2.5</th><th>3.5</th><th>−2.5</th><th>2.1</th><th>−2.1</th></tr></thead><tbody>
<tr><td>Half up (standard)</td><td>3</td><td>4</td><td>−3</td><td>2</td><td>−2</td></tr>
<tr><td>Half even (banker’s)</td><td>2</td><td>4</td><td>−2</td><td>2</td><td>−2</td></tr>
<tr><td>Always up (ceiling)</td><td>3</td><td>4</td><td>−2</td><td>3</td><td>−2</td></tr>
<tr><td>Always down (floor)</td><td>2</td><td>3</td><td>−3</td><td>2</td><td>−3</td></tr>
<tr><td>Truncate</td><td>2</td><td>3</td><td>−2</td><td>2</td><td>−2</td></tr>
</tbody></table>
<p><strong>Half up</strong> is the school method, and what Excel’s ROUND function does. Ties move away from zero, so −2.5 becomes −3. <strong>Half even</strong> sends ties to the nearest even digit, which stops a long column of rounded figures from drifting upward. It is the default in the IEEE 754 floating-point standard and in Python’s round function. <strong>Ceiling</strong> is used when you must not fall short, such as boxes of tile to buy. <strong>Floor</strong> and <strong>truncate</strong> are used for completed years of age or whole units already finished.</p>`,
    },
    {
      heading: 'Significant figures',
      html: `<p>Significant figures count digits from the first non-zero digit, wherever the decimal point is. Rounded to three significant figures, 1,234.5678 becomes 1,230, 0.0012345 becomes 0.00123 and 98,765 becomes 98,800. Leading zeros never count. Science classes use significant figures so that an answer does not claim more precision than the measurements behind it.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you round to 2 decimal places?', a: 'Look at the third decimal digit. If it is 5 or more, raise the second decimal digit by one. Otherwise leave it. Then drop everything after the second decimal. 3.14159 becomes 3.14 and 2.675 becomes 2.68.' },
    { q: 'Does 5 round up or down?', a: 'Under the standard method taught in school, 5 rounds up: 2.5 becomes 3. Under banker’s rounding, an exact 5 rounds to the nearest even digit, so 2.5 becomes 2 and 3.5 becomes 4.' },
    { q: 'What is banker’s rounding?', a: 'Banker’s rounding, or round half to even, sends exact ties to the neighbor with an even last digit. Half the ties go up and half go down, which removes the upward bias that builds when many rounded values are added.' },
    { q: 'How do you round to the nearest ten or hundred?', a: 'For the nearest ten, look at the ones digit: 0 to 4 rounds down and 5 to 9 rounds up, so 1,234 becomes 1,230. For the nearest hundred, look at the tens digit, so 1,234 becomes 1,200 and 1,250 becomes 1,300.' },
    { q: 'How do you round negative numbers?', a: 'With the standard method, round the size of the number and keep the minus sign: −2.5 becomes −3 and −2.4 becomes −2. Ceiling and floor behave differently, because “up” means toward positive infinity: the ceiling of −2.5 is −2.' },
    { q: 'What is the difference between rounding and truncating?', a: 'Rounding goes to the nearest value. Truncating just cuts off the extra digits. 7.89 rounds to 7.9 at one decimal place but truncates to 7.8.' },
  ],
  related: ['scientific-notation-calculator', 'decimal-to-fraction-calculator', 'percentage-calculator', 'average-calculator', 'percent-error-calculator', 'scientific-calculator'],
  updated: '2026-12-30',
};
