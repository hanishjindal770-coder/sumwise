import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'What do you want to find?',
      type: 'select',
      default: 'of',
      options: [
        { value: 'of', label: 'What is X% of Y?' },
        { value: 'is', label: 'X is what percent of Y?' },
        { value: 'change', label: 'Percent change from X to Y' },
        { value: 'whole', label: 'X is P% of what number?' },
        { value: 'adjust', label: 'Increase or decrease X by P%' },
      ],
    },
    { id: 'p', label: 'Percent', type: 'number', default: 15, suffix: '%', half: true, showIf: { mode: 'of' } },
    { id: 'y', label: 'Of this number', type: 'number', default: 240, half: true, showIf: { mode: 'of' } },
    { id: 'part', label: 'This number (X)', type: 'number', default: 45, half: true, showIf: { mode: 'is' } },
    { id: 'total', label: 'Is what percent of (Y)', type: 'number', default: 180, half: true, showIf: { mode: 'is' } },
    { id: 'from', label: 'Starting value (X)', type: 'number', default: 80, half: true, showIf: { mode: 'change' } },
    { id: 'to', label: 'New value (Y)', type: 'number', default: 100, half: true, showIf: { mode: 'change' } },
    { id: 'known', label: 'This number (X)', type: 'number', default: 30, half: true, showIf: { mode: 'whole' } },
    { id: 'kp', label: 'Is this percent (P)', type: 'number', default: 20, suffix: '%', half: true, showIf: { mode: 'whole' } },
    { id: 'base', label: 'Starting number (X)', type: 'number', default: 250, half: true, showIf: { mode: 'adjust' } },
    { id: 'ap', label: 'Percent (P)', type: 'number', default: 12, suffix: '%', half: true, showIf: { mode: 'adjust' } },
    {
      id: 'dir',
      label: 'Direction',
      type: 'select',
      segmented: true,
      default: 'up',
      showIf: { mode: 'adjust' },
      options: [
        { value: 'up', label: 'Increase' },
        { value: 'down', label: 'Decrease' },
      ],
    },
  ],
  compute(v) {
    if (v.mode === 'of') {
      const r = (v.p / 100) * v.y;
      return {
        primary: { label: `${pct(v.p, 6)} of ${num(v.y, 6)}`, value: num(r, 6), n: r },
        summary: `${pct(v.p, 6)} of ${num(v.y, 6)} is ${num(r, 6)}.`,
        items: [
          { label: `${num(v.y, 6)} plus ${pct(v.p, 6)}`, value: num(v.y + r, 6) },
          { label: `${num(v.y, 6)} minus ${pct(v.p, 6)}`, value: num(v.y - r, 6) },
        ],
        steps: [`Convert the percent to a decimal: ${num(v.p, 6)} ÷ 100 = ${num(v.p / 100, 8)}`, `Multiply: ${num(v.p / 100, 8)} × ${num(v.y, 6)} = ${num(r, 6)}`],
      };
    }
    if (v.mode === 'is') {
      if (v.total === 0) return { error: 'Y cannot be zero, because you cannot take a percentage of nothing.' };
      const r = (v.part / v.total) * 100;
      return {
        primary: { label: `${num(v.part, 6)} as a percent of ${num(v.total, 6)}`, value: pct(r, 4), n: r, fmt: 'pct' },
        summary: `${num(v.part, 6)} is ${pct(r, 4)} of ${num(v.total, 6)}.`,
        items: [
          { label: 'As a decimal', value: num(v.part / v.total, 6) },
          { label: 'Remaining share', value: pct(100 - r, 4) },
        ],
        steps: [`Divide the part by the whole: ${num(v.part, 6)} ÷ ${num(v.total, 6)} = ${num(v.part / v.total, 8)}`, `Multiply by 100: ${num(v.part / v.total, 8)} × 100 = ${pct(r, 4)}`],
      };
    }
    if (v.mode === 'change') {
      if (v.from === 0) return { error: 'The starting value cannot be zero. Percent change from zero is undefined.' };
      const diff = v.to - v.from;
      const r = (diff / Math.abs(v.from)) * 100;
      const word = r > 0 ? 'increase' : r < 0 ? 'decrease' : 'change';
      return {
        primary: { label: `Percent ${word}`, value: (r > 0 ? '+' : '') + pct(r, 4), n: r, fmt: 'pct' },
        summary: `Going from ${num(v.from, 6)} to ${num(v.to, 6)} is a ${pct(Math.abs(r), 4)} ${word}.`,
        items: [
          { label: 'Difference', value: (diff > 0 ? '+' : '') + num(diff, 6) },
          { label: 'New value as a multiple of the old', value: `${num(v.to / v.from, 4)}×` },
          ...(v.to !== 0 ? [{ label: 'Change needed to get back', value: pct(((v.from - v.to) / Math.abs(v.to)) * 100, 4), hint: 'From the new value to the old one' }] : []),
        ],
        steps: [`Find the difference: ${num(v.to, 6)} − ${num(v.from, 6)} = ${num(diff, 6)}`, `Divide by the starting value: ${num(diff, 6)} ÷ ${num(Math.abs(v.from), 6)} = ${num(diff / Math.abs(v.from), 8)}`, `Multiply by 100: ${pct(r, 4)}`],
      };
    }
    if (v.mode === 'whole') {
      if (v.kp === 0) return { error: 'The percent cannot be zero.' };
      const r = v.known / (v.kp / 100);
      return {
        primary: { label: `${num(v.known, 6)} is ${pct(v.kp, 6)} of`, value: num(r, 6), n: r },
        summary: `${num(v.known, 6)} is ${pct(v.kp, 6)} of ${num(r, 6)}.`,
        steps: [`Convert the percent to a decimal: ${num(v.kp, 6)} ÷ 100 = ${num(v.kp / 100, 8)}`, `Divide: ${num(v.known, 6)} ÷ ${num(v.kp / 100, 8)} = ${num(r, 6)}`],
      };
    }
    const sign = v.dir === 'down' ? -1 : 1;
    const amount = (v.base * v.ap) / 100;
    const r = v.base + sign * amount;
    return {
      primary: { label: `${num(v.base, 6)} ${sign > 0 ? 'increased' : 'decreased'} by ${pct(v.ap, 6)}`, value: num(r, 6), n: r },
      summary: `${num(v.base, 6)} ${sign > 0 ? 'plus' : 'minus'} ${pct(v.ap, 6)} is ${num(r, 6)}.`,
      items: [
        { label: 'Amount of change', value: num(amount, 6) },
        { label: 'Multiplier', value: `× ${num(1 + (sign * v.ap) / 100, 6)}` },
      ],
      steps: [`Find ${pct(v.ap, 6)} of ${num(v.base, 6)}: ${num(v.ap / 100, 8)} × ${num(v.base, 6)} = ${num(amount, 6)}`, `${sign > 0 ? 'Add' : 'Subtract'}: ${num(v.base, 6)} ${sign > 0 ? '+' : '−'} ${num(amount, 6)} = ${num(r, 6)}`],
    };
  },
};

export const page: CalcPage = {
  slug: 'percentage-calculator',
  name: 'Percentage Calculator',
  category: 'math',
  title: 'Percentage Calculator: Percent Of, Change & More',
  description:
    'Free percentage calculator with steps. Find X% of a number, what percent one number is of another, percent change, and percent increase or decrease.',
  intro: 'Five percentage problems in one place. Pick the question you are asking, enter two numbers, and see the answer with each step of the working.',
  popular: true,
  aliases: ['percent', 'percent of', 'percent change', 'percent increase', 'percent decrease', '%'],
  formula: 'X% of Y            = (X ÷ 100) × Y\nX as a % of Y      = (X ÷ Y) × 100\n% change X → Y     = (Y − X) ÷ |X| × 100\nX is P% of what?   = X ÷ (P ÷ 100)',
  sections: [
    {
      heading: 'How to calculate a percentage',
      html: `<p>Percent means “per hundred”. To work with a percentage, turn it into a decimal by dividing by 100, then multiply or divide as the question requires.</p>
<ul>
<li><strong>What is 15% of 240?</strong> 15 ÷ 100 = 0.15, and 0.15 × 240 = <strong>36</strong>.</li>
<li><strong>45 is what percent of 180?</strong> 45 ÷ 180 = 0.25, and 0.25 × 100 = <strong>25%</strong>.</li>
<li><strong>What is the change from 80 to 100?</strong> (100 − 80) ÷ 80 = 0.25, so a <strong>25% increase</strong>.</li>
<li><strong>30 is 20% of what?</strong> 30 ÷ 0.20 = <strong>150</strong>.</li>
</ul>`,
    },
    {
      heading: 'Percent change is not symmetric',
      html: `<p>A rise from 80 to 100 is a 25% increase, but a fall from 100 back to 80 is only a 20% decrease. The base changes, so the percentage changes. This is why a stock that drops 50% must gain 100% to recover. The calculator shows the “change needed to get back” figure for this reason.</p>`,
    },
    {
      heading: 'Mental math shortcuts',
      html: `<ul>
<li><strong>10%</strong>: move the decimal point one place left. 10% of 240 is 24.</li>
<li><strong>5%</strong>: half of 10%. <strong>20%</strong>: double it. <strong>15%</strong>: 10% plus half of that.</li>
<li><strong>1%</strong>: move the decimal two places left, then multiply for any whole percent.</li>
<li><strong>Swap the numbers.</strong> X% of Y equals Y% of X, so 8% of 50 is the same as 50% of 8, which is 4.</li>
</ul>`,
    },
    {
      heading: 'Percent vs. percentage points',
      html: `<p>If an interest rate goes from 5% to 6%, it rose by one <em>percentage point</em>, but by 20 <em>percent</em>. News reports mix these up often. Use the percent change mode for the relative change and simple subtraction for percentage points.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I find the percentage of a number?', a: 'Divide the percent by 100 and multiply by the number. For 15% of 240: 15 ÷ 100 = 0.15, then 0.15 × 240 = 36.' },
    { q: 'How do I calculate percent increase?', a: 'Subtract the old value from the new one, divide by the old value and multiply by 100. From 80 to 100: (100 − 80) ÷ 80 × 100 = 25%.' },
    { q: 'How do I work out a test score as a percentage?', a: 'Divide the points you earned by the points possible and multiply by 100. 42 out of 50 is 42 ÷ 50 × 100 = 84%. Our <a href="/grade-calculator/">grade calculator</a> handles weighted categories.' },
    { q: 'How do I take a percentage off a price?', a: 'Multiply the price by the percent as a decimal and subtract the result. For 30% off $80: 0.30 × 80 = $24 off, so you pay $56. The <a href="/discount-calculator/">discount calculator</a> also adds sales tax.' },
    { q: 'How do I reverse a percentage?', a: 'Divide by one plus the rate. If a price including 8% tax is $108, the pre-tax price is 108 ÷ 1.08 = $100. Subtracting 8% of $108 gives the wrong answer because the 8% was charged on the smaller number.' },
  ],
  related: ['percentage-change-calculator', 'discount-calculator', 'fraction-calculator', 'tip-calculator', 'grade-calculator', 'average-calculator'],
  updated: '2026-12-30',
};
