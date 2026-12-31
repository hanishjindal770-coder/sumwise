import type { CalcLogic, CalcPage } from '../lib/types';

// The conversion works on the digits as text, so nothing is lost to floating-point rounding.

interface Sci {
  neg: boolean;
  /** Significant digits with no leading zeros, e.g. "456" for 0.000456. */
  digits: string;
  /** Power of ten of the first digit: value = d.ddd × 10^exp. */
  exp: number;
  /** Which way the visitor typed it. */
  from: 'decimal' | 'scientific';
}

function parse(text: unknown): Sci | null | 'zero' {
  let t = String(text ?? '').trim().toLowerCase().replace(/[\s,]/g, '').replace(/−/g, '-');
  // "4.56 × 10^-4", "4.56x10^-4", "4.56*10^(-4)", "4.56·10**-4" → "4.56e-4"; a bare "10^6" → "1e6".
  t = t.replace(/^([+-]?)10(?:\^|\*\*)\(?([+-]?\d+)\)?$/, '$11e$2');
  t = t.replace(/(?:[x×*·])10(?:\^|\*\*)?\(?([+-]?\d+)\)?$/, 'e$1');
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/.exec(t);
  if (!m) return null;
  const int = m[2] ?? '';
  const frac = m[3] ?? '';
  if (!(int + frac)) return null;
  const e = m[4] ? Number(m[4]) : 0;
  if (Math.abs(e) > 100000) return null;
  const hasPoint = m[3] !== undefined;
  const all = int + frac;
  const lead = all.search(/[1-9]/);
  if (lead === -1) return 'zero';
  let digits = all.slice(lead);
  // Trailing zeros are kept only when a decimal point shows they were measured (1.50 has three significant figures).
  if (!hasPoint) digits = digits.replace(/0+$/, '');
  if (digits.length > 60) return null;
  return { neg: m[1] === '-', digits, exp: int.length - 1 - lead + e, from: m[4] !== undefined ? 'scientific' : 'decimal' };
}

const group = (s: string): string => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** d.ddd from a digit string with the point after `intDigits` digits. */
function mantissa(digits: string, intDigits = 1): string {
  const padded = digits.padEnd(intDigits, '0');
  const frac = padded.slice(intDigits);
  return padded.slice(0, intDigits) + (frac ? '.' + frac : '');
}

/** Ordinary decimal notation, or null when it would be unreasonably long. */
function standard(x: Sci): string | null {
  const { digits, exp } = x;
  if (exp > 40 || exp < -40) return null;
  if (exp >= 0) {
    const int = digits.slice(0, exp + 1).padEnd(exp + 1, '0');
    const frac = digits.slice(exp + 1);
    return group(int) + (frac ? '.' + frac : '');
  }
  return '0.' + '0'.repeat(-exp - 1) + digits;
}

const PREFIX: Record<string, string> = { '-24': 'yocto (y)', '-21': 'zepto (z)', '-18': 'atto (a)', '-15': 'femto (f)', '-12': 'pico (p)', '-9': 'nano (n)', '-6': 'micro (µ)', '-3': 'milli (m)', '3': 'kilo (k)', '6': 'mega (M)', '9': 'giga (G)', '12': 'tera (T)', '15': 'peta (P)', '18': 'exa (E)', '21': 'zetta (Z)', '24': 'yotta (Y)' };
const NAMES: Record<string, string> = { '3': 'thousand', '6': 'million', '9': 'billion', '12': 'trillion', '15': 'quadrillion', '-3': 'thousandths', '-6': 'millionths', '-9': 'billionths', '-12': 'trillionths' };

export const calc: CalcLogic = {
  fields: [
    {
      id: 'x',
      label: 'Number',
      type: 'text',
      default: '0.000456',
      placeholder: 'e.g. 0.000456 or 4.56 x 10^-4',
      help: 'Type an ordinary number (299,792,458) or scientific notation in any common form: 3.2 x 10^5, 3.2e5 or 3.2E5.',
    },
  ],
  compute(v) {
    const x = parse(v.x);
    if (x === 'zero') return { error: 'Zero cannot be written in scientific notation, because no power of ten multiplied by a number from 1 to 10 gives zero. It is simply written as 0.' };
    if (!x) return { error: 'That could not be read as a number. Enter a decimal such as 0.000456 or scientific notation such as 4.56 x 10^-4 or 4.56e-4.' };
    const sign = x.neg ? '-' : '';
    const m = mantissa(x.digits);
    const sci = `${sign}${m} × 10^${x.exp}`;
    const eNote = `${sign}${m}E${x.exp >= 0 ? '+' : ''}${x.exp}`;
    const engExp = Math.floor(x.exp / 3) * 3;
    const engM = mantissa(x.digits, x.exp - engExp + 1);
    const eng = `${sign}${engM} × 10^${engExp}`;
    const std = standard(x);
    const stdText = std ? sign + std : null;
    const sig = x.digits.length;
    const moves = Math.abs(x.exp);
    const steps: string[] = [];

    if (x.from === 'decimal') {
      steps.push(`Start with ${stdText ?? sci}. Scientific notation needs exactly one non-zero digit in front of the decimal point.`);
      steps.push(
        x.exp === 0
          ? `The number is already between 1 and 10, so the decimal point does not move and the exponent is 0.`
          : `Move the decimal point ${moves} ${moves === 1 ? 'place' : 'places'} to the ${x.exp > 0 ? 'left' : 'right'} so it sits after the first non-zero digit, ${x.digits[0]}: this gives ${m}`,
      );
      if (x.exp !== 0) steps.push(`The point moved ${x.exp > 0 ? 'left, so the exponent is positive' : 'right, so the exponent is negative'}: ${x.exp > 0 ? '' : '-'}${moves}`);
      steps.push(`Scientific notation: ${sci}`);
    } else {
      steps.push(`Normalize so there is one non-zero digit before the decimal point: ${sci}`);
      if (stdText) {
        steps.push(
          x.exp === 0
            ? 'The exponent is 0, and 10^0 = 1, so the number is unchanged.'
            : `To write it out, move the decimal point ${moves} ${moves === 1 ? 'place' : 'places'} to the ${x.exp > 0 ? 'right' : 'left'}, because the exponent is ${x.exp > 0 ? 'positive' : 'negative'}. Fill empty places with zeros.`,
        );
        steps.push(`Standard form: ${stdText}`);
      } else {
        steps.push(`Written out, this number would have about ${group(String(moves + 1))} ${x.exp > 0 ? 'digits' : 'decimal places'}, which is why scientific notation is used.`);
      }
    }
    steps.push(`E-notation replaces “× 10^” with the letter E: ${eNote}`);
    steps.push(
      engExp === x.exp
        ? `Engineering notation needs an exponent that is a multiple of 3. ${x.exp} already is, so it is the same: ${eng}`
        : `Engineering notation needs an exponent that is a multiple of 3. Lower the exponent from ${x.exp} to ${engExp} and move the decimal point ${x.exp - engExp} ${x.exp - engExp === 1 ? 'place' : 'places'} right to compensate: ${eng}`,
    );

    const asNumber = Number(`${sign}${m}e${x.exp}`);
    const primaryIsStd = x.from === 'scientific' && stdText;
    return {
      primary: {
        label: primaryIsStd ? 'Standard (decimal) form' : 'Scientific notation',
        value: primaryIsStd ? stdText! : sci,
        sub: primaryIsStd ? `Scientific notation: ${sci}` : stdText && stdText !== sci ? `From ${stdText}` : undefined,
        n: Number.isFinite(asNumber) && Math.abs(x.exp) < 300 ? asNumber : undefined,
      },
      summary: stdText
        ? `${stdText} is ${sci} in scientific notation, ${eNote} in E-notation and ${eng} in engineering notation.`
        : `In normalized scientific notation this is ${sci}, which is ${eNote} in E-notation and ${eng} in engineering notation.`,
      items: [
        { label: 'Scientific notation', value: sci },
        { label: 'E-notation', value: eNote, hint: 'As shown on calculators and in spreadsheets' },
        { label: 'Engineering notation', value: eng, hint: PREFIX[String(engExp)] ? `SI prefix: ${PREFIX[String(engExp)]}` : 'Exponent is a multiple of 3' },
        { label: 'Standard form', value: stdText ?? 'Too long to write out', hint: stdText ? undefined : `About ${group(String(moves + 1))} ${x.exp > 0 ? 'digits' : 'decimal places'}` },
        { label: 'Coefficient', value: `${sign}${m}` },
        { label: 'Exponent (order of magnitude)', value: String(x.exp) },
        { label: 'Significant figures', value: String(sig), hint: x.from === 'decimal' && sig === 1 && x.exp > 0 ? 'Trailing zeros in a whole number are not counted' : undefined },
        ...(NAMES[String(engExp)] && Math.abs(engExp) <= 15 ? [{ label: 'In words', value: `${sign}${engM} ${NAMES[String(engExp)]}` }] : []),
      ],
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'scientific-notation-calculator',
  name: 'Scientific Notation Calculator',
  category: 'math',
  title: 'Scientific Notation Calculator & Converter with Steps',
  description:
    'Convert any number to scientific notation, E-notation and engineering notation, or turn scientific notation back into a decimal. Steps are shown.',
  intro: 'Type an ordinary number or one already in scientific notation. You get scientific, engineering and E-notation along with the written-out decimal, and the steps between them.',
  aliases: ['scientific notation converter', 'standard form calculator', 'e notation', 'engineering notation', 'decimal to scientific notation', 'scientific notation to decimal', 'standard form', 'powers of ten'],
  formula: 'a × 10ⁿ     where 1 ≤ |a| < 10 and n is a whole number\n\nLarge number: move the point left, n is positive\nSmall number: move the point right, n is negative',
  sections: [
    {
      heading: 'How to write a number in scientific notation',
      html: `<p>Scientific notation writes a number as a coefficient between 1 and 10, multiplied by a power of ten.</p>
<ol>
<li>Move the decimal point until exactly one non-zero digit is to its left.</li>
<li>Count how many places it moved. That count is the exponent.</li>
<li>If you moved the point left (a large number), the exponent is positive. If you moved it right (a small number), the exponent is negative.</li>
</ol>
<p><strong>Example:</strong> 0.000456. Move the point 4 places right to get 4.56. The number is small, so the exponent is negative: <strong>4.56 × 10⁻⁴</strong>.</p>
<p><strong>Example:</strong> 299,792,458, the speed of light in meters per second. Move the point 8 places left: <strong>2.99792458 × 10⁸</strong>.</p>`,
    },
    {
      heading: 'Converting scientific notation back to a decimal',
      html: `<p>Reverse the process. A positive exponent moves the decimal point right, and a negative exponent moves it left. Fill any gaps with zeros.</p>
<ul>
<li>3.2 × 10⁵: move the point 5 places right to get 320,000.</li>
<li>7.1 × 10⁻³: move the point 3 places left to get 0.0071.</li>
</ul>`,
    },
    {
      heading: 'E-notation and engineering notation',
      html: `<p><strong>E-notation</strong> is how calculators, spreadsheets and programming languages display scientific notation on one line. The letter E stands for “times ten to the power of”, so 4.56E-4 means 4.56 × 10⁻⁴. It has nothing to do with the constant e (2.718…).</p>
<p><strong>Engineering notation</strong> only uses exponents that are multiples of 3, so the coefficient runs from 1 up to 999. This lines up with metric prefixes: 4.56 × 10⁻⁴ becomes 456 × 10⁻⁶, which reads directly as 456 micro-units.</p>
<table><thead><tr><th>Power</th><th>Prefix</th><th>Name</th></tr></thead><tbody>
<tr><td>10⁹</td><td>giga (G)</td><td>billion</td></tr>
<tr><td>10⁶</td><td>mega (M)</td><td>million</td></tr>
<tr><td>10³</td><td>kilo (k)</td><td>thousand</td></tr>
<tr><td>10⁻³</td><td>milli (m)</td><td>thousandth</td></tr>
<tr><td>10⁻⁶</td><td>micro (µ)</td><td>millionth</td></tr>
<tr><td>10⁻⁹</td><td>nano (n)</td><td>billionth</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Significant figures',
      html: `<p>Scientific notation makes precision explicit, because every digit in the coefficient is significant. Writing 45,000 leaves it unclear whether the zeros were measured. Writing 4.5 × 10⁴ says two significant figures, and 4.500 × 10⁴ says four.</p>
<p>This calculator keeps trailing zeros when you type a decimal point, so 1.50 stays 1.50 × 10⁰. For a whole number with no decimal point, trailing zeros are treated as placeholders.</p>`,
    },
  ],
  faqs: [
    { q: 'How do you convert a number to scientific notation?', a: 'Move the decimal point until one non-zero digit is in front of it, then multiply by 10 raised to the number of places moved. The exponent is positive for large numbers and negative for numbers smaller than 1. 52,000 = 5.2 × 10⁴.' },
    { q: 'What does E mean on a calculator?', a: 'E means “times ten to the power of”. A display of 3.2E5 is 3.2 × 10⁵, or 320,000. A display of 3.2E-5 is 0.000032.' },
    { q: 'What is a negative exponent in scientific notation?', a: 'It marks a number smaller than 1. The exponent says how many places the decimal point moves to the left: 4.56 × 10⁻⁴ = 0.000456.' },
    { q: 'What is the difference between scientific and engineering notation?', a: 'Scientific notation keeps one digit before the decimal point with any whole-number exponent. Engineering notation restricts the exponent to multiples of 3 and allows one to three digits before the point, to match metric prefixes such as kilo and micro.' },
    { q: 'How do you multiply numbers in scientific notation?', a: 'Multiply the coefficients and add the exponents, then adjust if the coefficient is 10 or more. (2 × 10³) × (6 × 10⁴) = 12 × 10⁷ = 1.2 × 10⁸.' },
    { q: 'Is standard form the same as scientific notation?', a: 'In the UK and some other countries, “standard form” means scientific notation. In US classrooms, “standard form” usually means the ordinary written-out number, such as 320,000.' },
  ],
  related: ['exponent-calculator', 'rounding-calculator', 'log-calculator', 'scientific-calculator', 'square-root-calculator', 'percent-error-calculator'],
  updated: '2026-12-30',
};
