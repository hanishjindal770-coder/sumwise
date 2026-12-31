import type { CalcLogic, CalcPage } from '../lib/types';

const g = (n: number): string => n.toLocaleString('en-US');

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number): string => String(n).split('').map((d) => SUP[+d]).join('');

/** Trial division. Fast enough for 10^12 because it only needs to test divisors up to 10^6. */
function factorize(n: number): { factors: [number, number][]; ladder: string[] } {
  const factors: [number, number][] = [];
  const ladder: string[] = [];
  for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) {
    let e = 0;
    while (n % p === 0) {
      ladder.push(`${g(n)} ÷ ${g(p)} = ${g(n / p)}`);
      n /= p;
      e++;
    }
    if (e) factors.push([p, e]);
  }
  if (n > 1) {
    factors.push([n, 1]);
    ladder.push(`${g(n)} is prime, so stop`);
  }
  return { factors, ladder };
}

export const calc: CalcLogic = {
  fields: [{ id: 'n', label: 'Whole number', type: 'number', default: 360, min: 1, max: 1000000000000, help: 'Any whole number from 2 to 1,000,000,000,000 (one trillion)' }],
  compute(v) {
    const n = v.n as number;
    if (!Number.isInteger(n)) return { error: 'Enter a whole number. Prime factorization does not apply to decimals or fractions.' };
    if (n === 1) return { error: '1 has no prime factors. It is neither prime nor composite, so enter a whole number of 2 or more.' };
    const { factors, ladder } = factorize(n);
    const isPrime = factors.length === 1 && factors[0][1] === 1;
    const expanded = factors.flatMap(([p, e]) => Array<string>(e).fill(g(p)));
    const expForm = factors.map(([p, e]) => (e > 1 ? `${g(p)}${sup(e)}` : g(p))).join(' × ');
    const total = expanded.length;
    const divisorCount = factors.reduce((a, [, e]) => a * (e + 1), 1);
    // Sum of divisors can exceed 2^53 for large inputs, so use big integers.
    const sigma = factors.reduce((a, [p, e]) => a * ((BigInt(p) ** BigInt(e + 1) - 1n) / (BigInt(p) - 1n)), 1n);

    let divisors: number[] = [1];
    if (divisorCount <= 400) {
      for (const [p, e] of factors) {
        const next: number[] = [];
        for (const d of divisors) for (let i = 0, m = 1; i <= e; i++, m *= p) next.push(d * m);
        divisors = next;
      }
      divisors.sort((a, b) => a - b);
    }
    const listed = divisorCount <= 400;
    const root = Math.round(Math.sqrt(n));
    const steps: string[] = isPrime
      ? [
          `Test whether any prime up to √${g(n)} ≈ ${g(Math.floor(Math.sqrt(n)))} divides ${g(n)}.`,
          n < 4 ? `${g(n)} is smaller than 4, so there is nothing to test.` : `None of them divide it evenly: ${g(n)} leaves a remainder when divided by 2${n > 9 ? ', 3' : ''}${n > 25 ? ', 5' : ''}${n > 49 ? ', 7' : ''}${n > 121 ? ' and every other prime up to that limit' : ''}.`,
          `${g(n)} is prime. Its only factors are 1 and ${g(n)}.`,
        ]
      : [
          'Divide by the smallest prime that goes in evenly, and repeat with the result until what is left is prime.',
          ...(ladder.length <= 14 ? ladder : [...ladder.slice(0, 11), `… ${ladder.length - 13} more divisions …`, ...ladder.slice(-2)]),
          `Collect the prime divisors: ${g(n)} = ${expanded.length <= 24 ? expanded.join(' × ') : expForm}`,
          ...(factors.some(([, e]) => e > 1) ? [`Group repeated primes with exponents: ${g(n)} = ${expForm}`] : []),
          `Number of divisors: add 1 to each exponent and multiply: ${factors.map(([, e]) => `(${e} + 1)`).join(' × ')} = ${g(divisorCount)}`,
        ];

    return {
      primary: { label: `Prime factorization of ${g(n)}`, value: isPrime ? `${g(n)} is prime` : expForm, sub: isPrime ? undefined : total <= 12 ? expanded.join(' × ') : undefined, n: total },
      summary: isPrime
        ? `${g(n)} is a prime number. It cannot be divided evenly by anything except 1 and itself.`
        : `${g(n)} = ${expForm}. It has ${g(total)} prime factors counting repeats, ${g(factors.length)} of them distinct, and ${g(divisorCount)} divisors.`,
      items: [
        { label: 'Prime or composite', value: isPrime ? 'Prime' : 'Composite' },
        { label: 'Exponent form', value: expForm },
        { label: 'Prime factors (with repeats)', value: total <= 24 ? expanded.join(', ') : `${g(total)} factors`, hint: `${g(total)} in total` },
        { label: 'Distinct prime factors', value: factors.map(([p]) => g(p)).join(', '), hint: `${g(factors.length)} distinct` },
        { label: 'Number of divisors', value: g(divisorCount) },
        { label: 'Sum of all divisors', value: sigma.toLocaleString('en-US'), hint: `Excluding ${g(n)} itself: ${(sigma - BigInt(n)).toLocaleString('en-US')}` },
        { label: 'Perfect square?', value: factors.every(([, e]) => e % 2 === 0) ? `Yes, ${g(root)}²` : 'No', hint: 'Yes when every exponent is even' },
      ],
      table: listed
        ? {
            title: `All ${g(divisorCount)} divisors of ${g(n)}, in pairs`,
            columns: ['Divisor', 'Paired with', 'Product'],
            rows: divisors.filter((d) => d * d <= n).map((d) => [g(d), g(n / d), g(n)]),
            note: 'Each divisor pairs with another to multiply back to the original number.',
          }
        : undefined,
      steps,
      notes: listed ? undefined : [`This number has ${g(divisorCount)} divisors, which is too many to list.`],
    };
  },
};

export const page: CalcPage = {
  slug: 'prime-factorization-calculator',
  name: 'Prime Factorization Calculator',
  category: 'math',
  title: 'Prime Factorization Calculator: Factors & Exponent Form',
  description:
    'Break any whole number up to one trillion into prime factors. See the exponent form, the division steps, whether it is prime, and every divisor.',
  intro: 'Enter a whole number to see its prime factors, the factorization in exponent form, whether the number is prime, and the full list of its divisors.',
  aliases: ['prime factors', 'factor a number', 'factor tree', 'is it prime', 'prime number checker', 'factors of a number', 'divisors calculator', 'factoring calculator'],
  formula: 'n = p₁^a × p₂^b × p₃^c × …        (each p is prime)\nNumber of divisors = (a + 1)(b + 1)(c + 1) …',
  sections: [
    {
      heading: 'What prime factorization is',
      html: `<p>A prime number is a whole number greater than 1 that can only be divided evenly by 1 and itself: 2, 3, 5, 7, 11, 13 and so on. Every other whole number greater than 1 is composite and can be written as a product of primes. That product is its prime factorization, and apart from the order of the factors there is only one. This fact is called the fundamental theorem of arithmetic.</p>`,
    },
    {
      heading: 'How to find the prime factors',
      html: `<ol>
<li>Divide the number by 2 as many times as it goes in evenly.</li>
<li>Move to 3, then 5, 7, 11 and each following prime, dividing out each one as often as possible.</li>
<li>Stop when what is left is 1 or a prime.</li>
</ol>
<p><strong>Example: 360.</strong></p>
<ul>
<li>360 ÷ 2 = 180</li>
<li>180 ÷ 2 = 90</li>
<li>90 ÷ 2 = 45</li>
<li>45 ÷ 3 = 15</li>
<li>15 ÷ 3 = 5, and 5 is prime</li>
</ul>
<p>So 360 = 2 × 2 × 2 × 3 × 3 × 5, written with exponents as <strong>2³ × 3² × 5</strong>.</p>
<p>You only need to test primes up to the square root of what remains. If nothing up to that point divides it, the remainder is prime. A factor tree reaches the same answer by splitting the number into any two factors and continuing until every branch ends in a prime.</p>`,
    },
    {
      heading: 'Counting divisors',
      html: `<p>Once you have the exponent form, you can count the divisors without listing them. Add 1 to each exponent and multiply the results. For 360 = 2³ × 3² × 5¹ that is (3 + 1) × (2 + 1) × (1 + 1) = <strong>24 divisors</strong>.</p>
<p>The rule works because each divisor is built by choosing how many of each prime to include: zero to three 2s, zero to two 3s, and zero or one 5.</p>`,
    },
    {
      heading: 'What prime factors are used for',
      html: `<ul>
<li><strong>Simplifying fractions.</strong> Cancel the primes that the top and bottom share.</li>
<li><strong>GCF and LCM.</strong> Both come straight from the prime factorizations. The <a href="/lcm-gcf-calculator/">LCM and GCF calculator</a> shows how.</li>
<li><strong>Simplifying radicals.</strong> Pairs of equal primes come out of a square root, so √360 = √(2³ × 3² × 5) = 6√10.</li>
<li><strong>Cryptography.</strong> Multiplying two large primes is easy, but recovering them from the product is extremely slow. RSA encryption depends on that gap.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'What is the prime factorization of 360?', a: '360 = 2³ × 3² × 5, or 2 × 2 × 2 × 3 × 3 × 5 written out. It has 24 divisors.' },
    { q: 'How can I tell whether a number is prime?', a: 'Try dividing it by each prime up to its square root. If none divides evenly, the number is prime. For 97 you only need to test 2, 3, 5 and 7, because the next prime, 11, is larger than √97.' },
    { q: 'Is 1 a prime number?', a: 'No. A prime must have exactly two different divisors, 1 and itself, and 1 has only one. Excluding it keeps every number’s prime factorization unique.' },
    { q: 'Is 2 a prime number?', a: 'Yes. 2 is the smallest prime and the only even one. Every other even number is divisible by 2 and is therefore composite.' },
    { q: 'What is the difference between factors and prime factors?', a: 'Factors are all the whole numbers that divide a number evenly. Prime factors are only the factors that are prime. The factors of 12 are 1, 2, 3, 4, 6 and 12, while its prime factors are 2 and 3.' },
    { q: 'How many divisors does a number have?', a: 'Write the number in exponent form, add 1 to each exponent and multiply. 72 = 2³ × 3², so it has (3 + 1) × (2 + 1) = 12 divisors.' },
  ],
  related: ['lcm-gcf-calculator', 'square-root-calculator', 'fraction-calculator', 'exponent-calculator', 'ratio-calculator', 'scientific-calculator'],
  updated: '2026-12-30',
};
