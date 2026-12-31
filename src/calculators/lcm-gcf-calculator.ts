import type { CalcLogic, CalcPage } from '../lib/types';

const grp = (n: number | bigint): string => n.toLocaleString('en-US');

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number): string => String(n).split('').map((d) => SUP[+d]).join('');

const gcd = (a: number, b: number): number => {
  while (b) [a, b] = [b, a % b];
  return a;
};

/** Prime factorization as a map of prime -> exponent. */
function factorize(n: number): Map<number, number> {
  const out = new Map<number, number>();
  for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) {
    while (n % p === 0) {
      out.set(p, (out.get(p) ?? 0) + 1);
      n /= p;
    }
  }
  if (n > 1) out.set(n, (out.get(n) ?? 0) + 1);
  return out;
}

const powers = (m: Map<number, number>): string => (m.size ? [...m].sort((a, b) => a[0] - b[0]).map(([p, e]) => (e > 1 ? `${grp(p)}${sup(e)}` : grp(p))).join(' × ') : '1');

/** The Euclidean algorithm written out line by line. */
function euclid(a: number, b: number): string {
  let [x, y] = a >= b ? [a, b] : [b, a];
  const lines: string[] = [];
  while (y) {
    lines.push(`${grp(x)} ÷ ${grp(y)} = ${grp(Math.floor(x / y))} remainder ${grp(x % y)}`);
    [x, y] = [y, x % y];
  }
  return `${lines.join('; ')}. The last non-zero remainder is ${grp(x)}`;
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'data',
      label: 'Whole numbers',
      type: 'text',
      default: '12, 18, 30',
      placeholder: 'e.g. 12, 18, 30',
      help: 'Enter 2 to 15 whole numbers separated by commas or spaces.',
    },
  ],
  compute(v) {
    const parts = String(v.data ?? '').split(/[\s,;]+/).filter(Boolean);
    if (!parts.length) return { error: 'Enter at least two whole numbers separated by commas or spaces, for example 12, 18, 30.' };
    const nums: number[] = [];
    for (const part of parts) {
      const n = Number(part.replace(/−/g, '-'));
      if (!Number.isInteger(n)) return { error: `“${part.slice(0, 20)}” is not a whole number. GCF and LCM are only defined for whole numbers.` };
      if (n === 0) return { error: 'Zero is not allowed. Every number is a factor of 0 and 0 has no positive multiple, so remove it from the list.' };
      if (Math.abs(n) > 1e12) return { error: 'Use numbers no larger than 1,000,000,000,000.' };
      nums.push(Math.abs(n));
    }
    if (nums.length < 2) return { error: 'Enter at least two numbers to compare. For the factors of a single number, use the prime factorization calculator.' };
    if (nums.length > 15) return { error: 'Enter 15 numbers or fewer.' };

    const g = nums.reduce((a, b) => gcd(a, b));
    let lcm = 1n;
    for (const n of nums) {
      const big = BigInt(n);
      let x = lcm;
      let y = big;
      while (y) [x, y] = [y, x % y];
      lcm = (lcm / x) * big;
    }
    const facts = nums.map(factorize);
    const gFact = factorize(g);
    const lFact = new Map<number, number>();
    for (const m of facts) for (const [p, e] of m) lFact.set(p, Math.max(lFact.get(p) ?? 0, e));
    const list = nums.map(grp).join(', ');
    const lcmText = grp(lcm);

    const steps: string[] = nums.map((n, i) => `Prime factorization of ${grp(n)}: ${n === 1 ? '1 (no prime factors)' : powers(facts[i])}`);
    steps.push(
      g === 1
        ? 'GCF: no prime appears in every factorization, so the greatest common factor is 1'
        : `GCF: take each prime that appears in every factorization, with its smallest exponent: ${powers(gFact)} = ${grp(g)}`,
    );
    steps.push(`LCM: take every prime that appears in any factorization, with its largest exponent: ${powers(lFact)} = ${lcmText}`);
    steps.push(`Check the GCF with Euclid’s algorithm on ${grp(nums[0])} and ${grp(nums[1])}: ${euclid(nums[0], nums[1])}`);
    if (nums.length > 2) {
      let run = gcd(nums[0], nums[1]);
      const chain: string[] = [];
      for (let i = 2; i < nums.length; i++) {
        const next = gcd(run, nums[i]);
        chain.push(`GCF(${grp(run)}, ${grp(nums[i])}) = ${grp(next)}`);
        run = next;
      }
      steps.push(`Carry that result through the remaining numbers: ${chain.join(', then ')}`);
    } else {
      steps.push(`For two numbers, LCM = a × b ÷ GCF = ${grp(nums[0])} × ${grp(nums[1])} ÷ ${grp(g)} = ${lcmText}`);
    }

    return {
      primary: { label: `GCF and LCM of ${list}`, value: `GCF ${grp(g)} · LCM ${lcmText}`, n: g },
      summary: `The greatest common factor of ${list} is ${grp(g)} and the least common multiple is ${lcmText}.`,
      items: [
        { label: 'Greatest common factor (GCF)', value: grp(g), hint: g === 1 ? 'The numbers share no factor other than 1' : `As primes: ${powers(gFact)}` },
        { label: 'Least common multiple (LCM)', value: lcmText, hint: `As primes: ${powers(lFact)}` },
        ...(nums.length === 2 ? [{ label: 'As a simplified fraction', value: `${grp(nums[0] / g)}/${grp(nums[1] / g)}`, hint: `${grp(nums[0])}/${grp(nums[1])} in lowest terms` }] : []),
        { label: 'Relatively prime?', value: g === 1 ? 'Yes' : 'No', hint: 'Yes when the GCF is 1' },
      ],
      table: {
        title: 'Each number in terms of the GCF and LCM',
        columns: ['Number', 'Prime factorization', 'Number ÷ GCF', 'LCM ÷ number'],
        rows: nums.map((n, i) => [grp(n), n === 1 ? '1' : powers(facts[i]), grp(n / g), grp(lcm / BigInt(n))]),
      },
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'lcm-gcf-calculator',
  name: 'LCM and GCF Calculator',
  category: 'math',
  title: 'LCM and GCF Calculator with Prime Factorization Steps',
  description:
    'Find the greatest common factor and least common multiple of two or more whole numbers. Shows prime factorizations and Euclid’s algorithm step by step.',
  intro: 'Enter two or more whole numbers to get their greatest common factor and least common multiple together, with the prime factorizations and Euclid’s algorithm written out.',
  aliases: ['gcf', 'gcd', 'lcm', 'greatest common factor', 'greatest common divisor', 'least common multiple', 'lowest common multiple', 'hcf', 'highest common factor', 'least common denominator'],
  formula: 'GCF = product of shared primes, each with its smallest exponent\nLCM = product of all primes, each with its largest exponent\nFor two numbers:  LCM(a, b) = a × b ÷ GCF(a, b)',
  sections: [
    {
      heading: 'What GCF and LCM mean',
      html: `<p>The <strong>greatest common factor</strong> (GCF) is the largest whole number that divides every number in the list with no remainder. It is also called the greatest common divisor (GCD) or highest common factor (HCF).</p>
<p>The <strong>least common multiple</strong> (LCM) is the smallest positive number that every number in the list divides into evenly.</p>
<p>The GCF can never be larger than the smallest number in the list. The LCM can never be smaller than the largest.</p>`,
    },
    {
      heading: 'Worked example: 12, 18 and 30',
      html: `<p>Start by breaking each number into primes:</p>
<ul>
<li>12 = 2² × 3</li>
<li>18 = 2 × 3²</li>
<li>30 = 2 × 3 × 5</li>
</ul>
<p><strong>GCF:</strong> the primes common to all three are 2 and 3. Take each with its smallest exponent: 2 × 3 = <strong>6</strong>.</p>
<p><strong>LCM:</strong> take every prime that appears, each with its largest exponent: 2² × 3² × 5 = 4 × 9 × 5 = <strong>180</strong>.</p>`,
    },
    {
      heading: 'Euclid’s algorithm',
      html: `<p>For large numbers, factoring is slow. Euclid’s algorithm finds the GCF of two numbers using only division:</p>
<ol>
<li>Divide the larger number by the smaller and note the remainder.</li>
<li>Replace the larger number with the smaller, and the smaller with the remainder.</li>
<li>Repeat until the remainder is 0. The last non-zero remainder is the GCF.</li>
</ol>
<p>For 18 and 12: 18 ÷ 12 leaves remainder 6, then 12 ÷ 6 leaves remainder 0, so the GCF is 6. With more than two numbers, find the GCF of the first pair and then the GCF of that result with the next number. Once you have the GCF of two numbers, their LCM is the product divided by the GCF: 12 × 18 ÷ 6 = 36.</p>`,
    },
    {
      heading: 'When you need each one',
      html: `<ul>
<li><strong>Simplifying fractions</strong> uses the GCF. To reduce 18/30, divide top and bottom by 6 to get 3/5.</li>
<li><strong>Adding fractions</strong> uses the LCM. The least common denominator of 1/12 and 1/18 is 36.</li>
<li><strong>Splitting into equal groups</strong> uses the GCF. With 12 pens and 18 pencils you can make at most 6 identical kits.</li>
<li><strong>Repeating schedules</strong> use the LCM. Buses that leave every 12 and 18 minutes depart together every 36 minutes.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'What is the difference between GCF and LCM?', a: 'The GCF is the largest number that divides into all the numbers. The LCM is the smallest number that all the numbers divide into. For 12 and 18 the GCF is 6 and the LCM is 36.' },
    { q: 'Are GCF, GCD and HCF the same thing?', a: 'Yes. Greatest common factor, greatest common divisor and highest common factor are three names for the same number.' },
    { q: 'How do you find the LCM of two numbers quickly?', a: 'Multiply the numbers and divide by their GCF. For 12 and 18: 12 × 18 = 216, and 216 ÷ 6 = 36.' },
    { q: 'What does it mean if the GCF is 1?', a: 'The numbers share no common factor other than 1 and are called relatively prime or coprime. Their LCM is then simply their product, as with 8 and 15, which give 120.' },
    { q: 'How do I find the least common denominator?', a: 'The least common denominator of a set of fractions is the LCM of their denominators. For 1/4, 1/6 and 1/10 it is the LCM of 4, 6 and 10, which is 60. The <a href="/fraction-calculator/">fraction calculator</a> applies it for you.' },
    { q: 'Can the GCF equal one of the numbers?', a: 'Yes, when one number divides all the others. The GCF of 6 and 18 is 6, and their LCM is 18.' },
  ],
  related: ['prime-factorization-calculator', 'fraction-calculator', 'ratio-calculator', 'decimal-to-fraction-calculator', 'average-calculator', 'percentage-calculator'],
  updated: '2026-12-30',
};
