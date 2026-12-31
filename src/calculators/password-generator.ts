import type { CalcLogic, CalcPage, Tone, Values } from '../lib/types';
import { num, plural } from '../lib/format';

const SETS: { id: string; label: string; chars: string }[] = [
  { id: 'upper', label: 'uppercase letters', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { id: 'lower', label: 'lowercase letters', chars: 'abcdefghijklmnopqrstuvwxyz' },
  { id: 'digits', label: 'digits', chars: '0123456789' },
  { id: 'symbols', label: 'symbols', chars: '!@#$%^&*-_=+?' },
];
const LOOKALIKE = /[O0oIl1|]/g;

/** A random integer from 0 to n − 1, with no modulo bias. Uses the browser's CSPRNG when it exists. */
function randomInt(n: number): number {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const limit = Math.floor(0x100000000 / n) * n;
    const buf = new Uint32Array(1);
    for (;;) {
      c.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % n;
    }
  }
  // Fallback for environments without Web Crypto (old build tooling). Not cryptographically secure.
  return Math.floor(Math.random() * n);
}

function hasCrypto(): boolean {
  const c = (globalThis as { crypto?: { getRandomValues?: unknown } }).crypto;
  return !!c && typeof c.getRandomValues === 'function';
}

function generate(length: number, sets: string[]): string {
  const pool = sets.join('');
  // One character from every selected set, then fill from the whole pool, then shuffle.
  const out = sets.slice(0, length).map((s) => s[randomInt(s.length)]);
  while (out.length < length) out.push(pool[randomInt(pool.length)]);
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}

function strength(bits: number): { label: string; tone: Tone } {
  if (bits < 40) return { label: 'Weak', tone: 'bad' };
  if (bits < 60) return { label: 'Fair', tone: 'warn' };
  if (bits < 80) return { label: 'Strong', tone: 'good' };
  return { label: 'Very strong', tone: 'good' };
}

/** Rough time to try half of all combinations at a given guess rate, in plain words. */
function crackTime(bits: number, guessesPerSecond: number): string {
  const seconds = Math.pow(2, bits - 1) / guessesPerSecond;
  const units: [number, string][] = [
    [31557600e9, 'billion years'],
    [31557600e6, 'million years'],
    [31557600e3, 'thousand years'],
    [31557600, 'years'],
    [86400, 'days'],
    [3600, 'hours'],
    [60, 'minutes'],
  ];
  if (seconds >= 31557600e12) return 'more than a trillion years';
  for (const [size, name] of units) if (seconds >= size) return `about ${num(seconds / size, seconds / size < 10 ? 1 : 0)} ${name}`;
  return seconds < 1 ? 'less than a second' : `about ${num(seconds, 0)} seconds`;
}

const yesNo = (id: string, label: string, def: 'yes' | 'no', help?: string) => ({
  id,
  label,
  type: 'select' as const,
  segmented: true,
  half: true,
  default: def,
  help,
  options: [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ],
});

export const calc: CalcLogic = {
  noSave: true,
  fields: [
    { id: 'length', label: 'Password length', type: 'number', default: 16, min: 4, max: 128, suffix: 'characters', noGroup: true },
    yesNo('upper', 'Uppercase letters (A to Z)', 'yes'),
    yesNo('lower', 'Lowercase letters (a to z)', 'yes'),
    yesNo('digits', 'Digits (0 to 9)', 'yes'),
    yesNo('symbols', 'Symbols (!@#$%^&*-_=+?)', 'yes'),
    yesNo('avoid', 'Leave out look-alike characters', 'no', 'Removes O, 0, o, I, l, 1 and |.'),
    { id: 'count', label: 'How many passwords', type: 'number', default: 5, min: 1, max: 20, noGroup: true, half: true, help: 'Change any setting to generate a fresh set.' },
  ],
  compute(v: Values) {
    const length = Math.round(v.length);
    const count = Math.round(v.count);
    const chosen = SETS.filter((s) => v[s.id] === 'yes');
    if (!chosen.length) return { error: 'Turn on at least one character type: uppercase, lowercase, digits or symbols.' };
    const sets = chosen.map((s) => (v.avoid === 'yes' ? s.chars.replace(LOOKALIKE, '') : s.chars));
    const pool = sets.join('').length;
    const bits = length * Math.log2(pool);
    const s = strength(bits);
    const passwords = Array.from({ length: count }, () => generate(length, sets));
    const secure = hasCrypto();
    return {
      primary: { label: 'Your password', value: passwords[0], sub: `${s.label} · ${num(bits, 0)} bits of entropy`, tone: s.tone },
      summary: `A random ${length}-character password drawn from ${pool} possible characters has about ${num(bits, 0)} bits of entropy, which rates as ${s.label.toLowerCase()}.`,
      items: [
        { label: 'Strength', value: s.label, tone: s.tone },
        { label: 'Entropy', value: `${num(bits, 1)} bits`, hint: `${length} × log2(${pool})` },
        { label: 'Character pool', value: plural(pool, 'character'), hint: chosen.map((c) => c.label).join(', ') },
        { label: 'Offline attack at 10 billion guesses a second', value: crackTime(bits, 1e10), hint: 'Average time to guess; assumes a fast unsalted hash' },
        { label: 'Online attack at 100 guesses a second', value: crackTime(bits, 100), hint: 'Average time to guess' },
      ],
      chart: {
        type: 'gauge',
        min: 0,
        max: 128,
        value: Math.min(bits, 128),
        bands: [
          { to: 40, label: 'Weak', tone: 'bad' },
          { to: 60, label: 'Fair', tone: 'warn' },
          { to: 80, label: 'Strong', tone: 'good' },
          { to: 128, label: 'Very strong', tone: 'good' },
        ],
      },
      chartTitle: 'Strength in bits of entropy',
      table: count > 1 ? { title: 'More passwords with the same settings', columns: ['#', 'Password'], rows: passwords.map((p, i) => [String(i + 1), p]) } : undefined,
      steps: [
        `Character pool = ${chosen.map((c, i) => `${sets[i].length} ${c.label}`).join(' + ')} = ${pool}`,
        `Entropy per character = log2(${pool}) = ${num(Math.log2(pool), 3)} bits`,
        `Total entropy = ${length} × ${num(Math.log2(pool), 3)} = ${num(bits, 1)} bits`,
        `Possible passwords = ${pool}^${length}, about 10^${num(length * Math.log10(pool), 0)}`,
      ],
      notes: [
        secure
          ? 'Generated on your device with the browser’s cryptographic random number generator (crypto.getRandomValues). The password is never sent to a server or logged.'
          : 'This environment has no cryptographic random number generator, so a weaker fallback was used. Open the page in a current browser before using a password from it.',
        ...(chosen.length > 1 && length >= chosen.length ? ['Each password contains at least one character of every type you selected, which most sign-up forms require.'] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'password-generator',
  name: 'Password Generator',
  category: 'everyday',
  title: 'Password Generator: Strong, Random & Made in Browser',
  description:
    'Free random password generator. Choose length and character types to create strong passwords in your browser. Nothing is sent to a server. Shows entropy bits.',
  intro: 'Pick a length and the character types you want. Passwords are generated on your device with a cryptographic random source and are never sent anywhere.',
  aliases: ['random password generator', 'strong password generator', 'secure password', 'password maker', 'password strength', 'password entropy'],
  formula: 'Entropy (bits) = length × log2(size of character pool)',
  sections: [
    {
      heading: 'How to use the password generator',
      html: `<ol>
<li><strong>Length.</strong> Set the number of characters. 16 is the default. Longer is stronger, and length matters more than anything else.</li>
<li><strong>Character types.</strong> Leave all four on unless a site rejects symbols. Each password includes at least one character from every type you keep on.</li>
<li><strong>Look-alikes.</strong> Turn this on to drop characters that are easy to confuse, such as the letter O and the digit 0, if you will ever read or type the password by hand.</li>
<li><strong>Copy.</strong> Take the headline password or any from the list under it. Changing any setting generates a new set.</li>
</ol>`,
    },
    {
      heading: 'Your passwords stay on your device',
      html: `<p>The generator is a small script that runs inside your browser. It asks the browser’s built-in cryptographic random number generator, <em>crypto.getRandomValues</em>, for random numbers and turns them into characters without bias. No password is transmitted, saved to a server or written to a log, and the page works with the network disconnected once it has loaded.</p>
<p>The generated password is not placed in the page address, so it is not kept in your browser history or in a shared link.</p>`,
    },
    {
      heading: 'What entropy means',
      html: `<p>Entropy measures how many guesses an attacker would need. Each extra bit doubles the number of possibilities. For a truly random password it is the length multiplied by log2 of the number of characters it could be drawn from.</p>
<p><strong>Worked example:</strong> with all four types on, the pool is 26 + 26 + 10 + 13 = 75 characters. log2(75) is 6.23 bits, so a 16-character password has 16 × 6.23 = <strong>about 100 bits</strong>.</p>
<table><thead><tr><th>Length</th><th>Lowercase only (26)</th><th>Letters and digits (62)</th><th>All four types (75)</th></tr></thead><tbody>
<tr><td>8</td><td>38 bits</td><td>48 bits</td><td>50 bits</td></tr>
<tr><td>12</td><td>56 bits</td><td>71 bits</td><td>75 bits</td></tr>
<tr><td>16</td><td>75 bits</td><td>95 bits</td><td>100 bits</td></tr>
<tr><td>20</td><td>94 bits</td><td>119 bits</td><td>125 bits</td></tr>
</tbody></table>
<p>The gauge rates under 40 bits as weak, 40 to 59 as fair, 60 to 79 as strong and 80 or more as very strong. These figures apply only to random passwords. A password a person makes up has far less entropy than its length suggests. The guessing-time figures are rough averages that depend heavily on how the site stores passwords.</p>`,
    },
    {
      heading: 'Using strong passwords well',
      html: `<ul>
<li><strong>One password per account.</strong> Reuse is the main risk. When one site is breached, attackers try the same login everywhere else.</li>
<li><strong>Use a password manager.</strong> It stores random passwords so you only need to remember one. NIST guidance says sites should allow pasting so that managers work.</li>
<li><strong>Turn on multi-factor authentication</strong> wherever it is offered, especially for email and banking.</li>
<li><strong>Prefer length.</strong> NIST’s digital identity guidelines favor longer passwords over forced complexity rules and advise against routine scheduled password changes. Change a password when there is evidence it has been exposed.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'Is it safe to use an online password generator?', a: 'It is when the password is created in your browser and never transmitted. This generator runs entirely on your device using crypto.getRandomValues and sends nothing to a server.' },
    { q: 'How long should a password be?', a: 'Use at least 12 to 16 random characters for accounts protected by a password manager. NIST’s guidelines call for at least 15 characters when a password is the only login factor and say sites should accept passwords of at least 64 characters.' },
    { q: 'What makes a password strong?', a: 'Randomness and length. A 16-character random password using all four character types has about 100 bits of entropy, far beyond what guessing can reach.' },
    { q: 'How many bits of entropy is enough?', a: 'Around 60 bits holds up against most attacks, and 80 bits or more is a comfortable margin for important accounts. Every added bit doubles the work for an attacker.' },
    { q: 'Do I need symbols in my password?', a: 'Not if the password is long enough. Symbols add about 0.3 bits per character to a letters-and-digits pool, while one extra character adds about 6 bits. Add length first.' },
    { q: 'Does this site store the passwords it generates?', a: 'No. Nothing is sent to a server or logged, and the password is not added to the page address. It is not saved in your browser either.' },
  ],
  related: ['random-number-generator', 'percentage-calculator', 'log-calculator', 'exponent-calculator', 'data-storage-converter'],
  updated: '2026-12-30',
  sources: [
    { label: 'NIST SP 800-63B: Digital Identity Guidelines, Authentication', url: 'https://pages.nist.gov/800-63-4/sp800-63b.html' },
    { label: 'MDN: Crypto.getRandomValues()', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues' },
  ],
};
