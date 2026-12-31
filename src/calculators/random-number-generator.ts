import type { CalcLogic, CalcPage } from '../lib/types';

/** Up to 12 significant digits with no floating-point noise. */
function f(n: number): string {
  if (n === 0) return '0';
  return parseFloat(n.toPrecision(12)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/**
 * A uniform random number in [0, 1) with 53 bits of randomness.
 * Uses the browser's cryptographic source (crypto.getRandomValues) and falls back to Math.random.
 */
function random(): number {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (c?.getRandomValues) {
    const buf = c.getRandomValues(new Uint32Array(2));
    return ((buf[0] >>> 5) * 67108864 + (buf[1] >>> 6)) / 9007199254740992;
  }
  return Math.random();
}

const hasCrypto = (): boolean => typeof (globalThis as { crypto?: { getRandomValues?: unknown } }).crypto?.getRandomValues === 'function';

export const calc: CalcLogic = {
  fields: [
    { id: 'min', label: 'Minimum', type: 'number', default: 1, half: true },
    { id: 'max', label: 'Maximum', type: 'number', default: 100, half: true },
    { id: 'count', label: 'How many numbers', type: 'number', default: 5, min: 1, max: 1000 },
    {
      id: 'kind',
      label: 'Number type',
      type: 'select',
      segmented: true,
      default: 'integer',
      options: [
        { value: 'integer', label: 'Whole numbers' },
        { value: 'decimal', label: 'Decimals' },
      ],
    },
    { id: 'places', label: 'Decimal places', type: 'number', default: 2, min: 1, max: 10, showIf: { kind: 'decimal' } },
    {
      id: 'dupes',
      label: 'Duplicates',
      type: 'select',
      segmented: true,
      default: 'yes',
      options: [
        { value: 'yes', label: 'Allow repeats' },
        { value: 'no', label: 'All different' },
      ],
      help: 'Choose “All different” for raffles, lottery-style picks and drawing names.',
    },
    {
      id: 'sort',
      label: 'Order',
      type: 'select',
      segmented: true,
      default: 'drawn',
      options: [
        { value: 'drawn', label: 'As drawn' },
        { value: 'asc', label: 'Low to high' },
      ],
    },
  ],
  compute(v) {
    const lo = v.min as number;
    const hi = v.max as number;
    const count = v.count as number;
    const decimal = v.kind === 'decimal';
    const unique = v.dupes === 'no';
    if (!Number.isInteger(count)) return { error: 'The number of results must be a whole number, such as 1 or 5.' };
    if (hi < lo) return { error: 'The maximum is smaller than the minimum. Swap the two values.' };
    if (Math.abs(lo) > 1e15 || Math.abs(hi) > 1e15) return { error: 'Keep the minimum and maximum within ±1,000,000,000,000,000.' };
    const places = decimal ? (v.places as number) : 0;
    if (decimal && !Number.isInteger(places)) return { error: 'Decimal places must be a whole number from 1 to 10.' };
    if (!decimal && (!Number.isInteger(lo) || !Number.isInteger(hi))) return { error: 'For whole numbers, the minimum and maximum must be whole numbers too. Switch to decimals to use a range such as 0.5 to 2.5.' };

    // Work in integer steps so every possible value is equally likely and decimals carry no rounding noise.
    const scale = 10 ** places;
    const first = Math.ceil(lo * scale - 1e-9);
    const last = Math.floor(hi * scale + 1e-9);
    const size = last - first + 1;
    if (size < 1) return { error: `No number with ${places} decimal ${places === 1 ? 'place' : 'places'} fits between the minimum and maximum. Widen the range or add decimal places.` };
    if (!Number.isSafeInteger(size) || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return { error: 'That range has too many possible values. Narrow the range or use fewer decimal places.' };
    if (unique && count > size) {
      return { error: `There are only ${f(size)} different ${decimal ? 'values' : 'whole numbers'} from ${f(lo)} to ${f(hi)}, so ${f(count)} without repeats is impossible. Lower the count, widen the range or allow repeats.` };
    }

    const draw = (): number => first + Math.floor(random() * size);
    let picks: number[] = [];
    if (!unique) {
      for (let i = 0; i < count; i++) picks.push(draw());
    } else if (size <= 20000) {
      // Partial Fisher-Yates shuffle: every ordering is equally likely.
      const pool = Array.from({ length: size }, (_, i) => first + i);
      for (let i = 0; i < count; i++) {
        const j = i + Math.floor(random() * (size - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      picks = pool.slice(0, count);
    } else {
      const seen = new Set<number>();
      while (seen.size < count) seen.add(draw());
      picks = [...seen];
    }
    if (v.sort === 'asc') picks.sort((a, b) => a - b);
    const values = picks.map((k) => k / scale);
    const show = (n: number): string => (decimal ? n.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places }) : n.toLocaleString('en-US'));
    const sum = picks.reduce((a, b) => a + b, 0) / scale;
    const text = values.map(show).join(count > 12 ? ', ' : '   ');
    const chance = 1 / size;

    return {
      primary: { label: count === 1 ? `Random number from ${f(lo)} to ${f(hi)}` : `${f(count)} random numbers from ${f(lo)} to ${f(hi)}`, value: count <= 30 ? text : `${values.slice(0, 30).map(show).join(', ')}, …`, sub: count > 30 ? 'Full list in the table below' : undefined },
      summary: `${count === 1 ? 'One number' : `${f(count)} numbers`} drawn at random from ${f(size)} equally likely ${decimal ? 'values' : 'whole numbers'}, ${unique ? 'with no repeats' : 'repeats allowed'}. Change any input or reload to draw again.`,
      items: [
        { label: 'Possible values', value: f(size), hint: `${show(first / scale)} to ${show(last / scale)}` },
        { label: 'Chance of any one value per draw', value: size <= 1e6 ? `1 in ${f(size)} (${f(parseFloat((chance * 100).toPrecision(4)))}%)` : `1 in ${f(size)}` },
        ...(count > 1
          ? [
              { label: 'Sum', value: show(sum) },
              { label: 'Average', value: f(parseFloat((sum / count).toPrecision(8))), hint: `Expected over many draws: ${f((first + last) / 2 / scale)}` },
              { label: 'Lowest drawn', value: show(Math.min(...picks) / scale) },
              { label: 'Highest drawn', value: show(Math.max(...picks) / scale) },
            ]
          : []),
      ],
      table: count > 12 ? { title: 'Your random numbers', columns: ['Draw', 'Number'], rows: values.map((n, i) => [String(i + 1), show(n)]) } : undefined,
      steps: [
        decimal
          ? `Count the possible values: with ${places} decimal ${places === 1 ? 'place' : 'places'} the steps are ${f(1 / scale)} apart, so there are (${show(last / scale)} - ${show(first / scale)}) × ${f(scale)} + 1 = ${f(size)} values`
          : `Count the possible values: ${f(hi)} - ${f(lo)} + 1 = ${f(size)}`,
        `Ask the browser for a random fraction r between 0 and 1 (not including 1)`,
        `Scale it to the range: position = floor(r × ${f(size)}), a whole number from 0 to ${f(size - 1)}`,
        decimal ? `Convert the position to a value: ${show(first / scale)} + position × ${f(1 / scale)}` : `Add the minimum: result = ${f(lo)} + position`,
        unique ? `Repeat ${f(count)} times, removing each number from the pool once it is drawn so it cannot come up again` : `Repeat ${f(count)} ${count === 1 ? 'time' : 'times'}. Each draw is independent, so the same number can come up more than once`,
      ],
      notes: [
        hasCrypto()
          ? 'Numbers come from your browser’s cryptographic random source (crypto.getRandomValues). They are generated on your device and are not sent or stored anywhere.'
          : 'Numbers come from your browser’s built-in random source (Math.random). They are generated on your device and are not sent or stored anywhere.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'random-number-generator',
  name: 'Random Number Generator',
  category: 'math',
  title: 'Random Number Generator: Pick Numbers in Any Range',
  description:
    'Generate one or many random numbers between any minimum and maximum. Choose whole numbers or decimals, allow or block repeats, and sort the results.',
  intro: 'Set a range and how many numbers you want. Choose whole numbers or decimals and whether repeats are allowed. A new set is drawn each time you change an input.',
  aliases: ['rng', 'random number picker', 'number picker', 'random number between 1 and 100', 'random integer', 'lottery number generator', 'dice roller', 'raffle picker', 'random numbers no repeats'],
  formula: 'possible values = max − min + 1\nresult = min + floor( r × possible values )     where 0 ≤ r < 1',
  sections: [
    {
      heading: 'How to use the random number generator',
      html: `<ol>
<li>Enter the smallest and largest numbers you want. Both ends are included, so 1 to 100 can return 1 or 100.</li>
<li>Enter how many numbers to draw, up to 1,000.</li>
<li>Pick whole numbers or decimals. For decimals, set how many decimal places to use.</li>
<li>Choose whether the same number may appear more than once.</li>
</ol>
<p>Changing any input draws a fresh set. Negative ranges such as −50 to 50 work as well.</p>`,
    },
    {
      heading: 'Repeats or no repeats',
      html: `<p><strong>Allow repeats</strong> makes every draw independent, like rolling a die again and again. Use it for dice, coin flips, simulations and sample data.</p>
<p><strong>All different</strong> works like pulling numbered balls from a bag without putting them back. Use it for raffles, picking winners, assigning random order and lottery-style picks. You cannot ask for more numbers than the range contains: ten different numbers cannot come from 1 to 6.</p>`,
    },
    {
      heading: 'Common settings',
      html: `<table><thead><tr><th>Purpose</th><th>Min</th><th>Max</th><th>How many</th><th>Repeats</th></tr></thead><tbody>
<tr><td>Coin flip (1 = heads, 2 = tails)</td><td>1</td><td>2</td><td>1</td><td>Allowed</td></tr>
<tr><td>One six-sided die</td><td>1</td><td>6</td><td>1</td><td>Allowed</td></tr>
<tr><td>Two dice</td><td>1</td><td>6</td><td>2</td><td>Allowed</td></tr>
<tr><td>Raffle with 250 tickets, 3 prizes</td><td>1</td><td>250</td><td>3</td><td>All different</td></tr>
<tr><td>Random order for 30 students</td><td>1</td><td>30</td><td>30</td><td>All different</td></tr>
<tr><td>Random percentage</td><td>0</td><td>100</td><td>1</td><td>Allowed</td></tr>
</tbody></table>`,
    },
    {
      heading: 'How random are the numbers',
      html: `<p>The generator asks your browser for random bits through the Web Crypto interface, the same source browsers use when creating encryption keys. Each possible value in your range has an equal chance of being drawn. Everything runs on your device. Nothing is sent to a server, and no record of the results is kept.</p>
<p>Random does not mean evenly spread. In a short run, streaks and clusters are normal: drawing 7 twice in five tries from 1 to 100 is unusual but not a sign of a fault. Over thousands of draws, the average settles near the middle of the range.</p>
<p>For anything with legal or financial stakes, such as a regulated sweepstakes, follow the rules that apply to it. Those often require a documented or audited drawing method.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I pick a random number between 1 and 100?', a: 'Set the minimum to 1, the maximum to 100 and the count to 1. Both 1 and 100 are included, and each of the 100 numbers has a 1% chance.' },
    { q: 'Can I generate random numbers without repeats?', a: 'Yes. Set Duplicates to “All different”. Each number is removed from the pool once drawn, so the count cannot be larger than the number of values in the range.' },
    { q: 'Are the numbers truly random?', a: 'They come from your browser’s cryptographically secure random source, which is seeded by your operating system from unpredictable physical events. That is suitable for games, raffles, sampling and classroom use.' },
    { q: 'Can it generate decimal numbers?', a: 'Yes. Choose Decimals and set the number of decimal places, from 1 to 10. A range of 0 to 1 with 2 decimal places gives one of 101 values from 0.00 to 1.00.' },
    { q: 'Can I use this to pick lottery numbers?', a: 'Yes. For a pick-5 game drawn from 1 to 69, set the range to 1 to 69, the count to 5 and Duplicates to “All different”. Random picks have exactly the same odds as any other combination.' },
    { q: 'How do I put a list of names in random order?', a: 'Number the names, then generate that many numbers with the range 1 to the list size and “All different”. The order the numbers come out is the random order.' },
  ],
  related: ['password-generator', 'average-calculator', 'standard-deviation-calculator', 'percentage-calculator', 'rounding-calculator', 'scientific-calculator'],
  updated: '2026-12-30',
};
