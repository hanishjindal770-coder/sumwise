import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, pct, plural, usd } from '../lib/format';

const cents = (x: number) => Math.round(x * 100) / 100;
const RATES = [15, 18, 20, 22, 25];

function work(v: Values) {
  const people = Math.max(1, Math.round(v.people));
  const base = v.tipon === 'pretax' ? v.bill - v.tax : v.bill;
  let tip = cents((base * v.tip) / 100);
  let total = cents(v.bill + tip);
  let each = total / people;
  if (v.round === 'tip') {
    tip = Math.ceil(tip - 1e-9);
    total = cents(v.bill + tip);
    each = total / people;
  } else if (v.round === 'total') {
    total = Math.ceil(total - 1e-9);
    tip = cents(total - v.bill);
    each = total / people;
  } else if (v.round === 'each') {
    each = Math.ceil(total / people - 1e-9);
    total = each * people;
    tip = cents(total - v.bill);
  }
  return { people, base, tip, total, each };
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'bill', label: 'Bill total', type: 'number', default: 85, min: 0.01, max: 1000000, prefix: '$', help: 'The amount on the check, including tax.' },
    { id: 'tip', label: 'Tip', type: 'number', default: 20, min: 0, max: 100, suffix: '%', half: true },
    { id: 'people', label: 'Split between', type: 'number', default: 2, min: 1, max: 100, suffix: 'people', half: true },
    {
      id: 'tipon',
      label: 'Calculate the tip on',
      type: 'select',
      segmented: true,
      default: 'total',
      options: [
        { value: 'total', label: 'Full bill' },
        { value: 'pretax', label: 'Pre-tax amount' },
      ],
    },
    { id: 'tax', label: 'Sales tax on the bill', type: 'number', default: 6.3, min: 0, prefix: '$', optional: true, showIf: { tipon: 'pretax' }, help: 'The tax line printed on the check.' },
    {
      id: 'round',
      label: 'Round up',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'No rounding' },
        { value: 'tip', label: 'Round the tip up to a whole dollar' },
        { value: 'total', label: 'Round the total up to a whole dollar' },
        { value: 'each', label: 'Round each person’s share up to a whole dollar' },
      ],
    },
  ],
  compute(v) {
    if (v.tipon === 'pretax' && v.tax >= v.bill) return { error: 'The sales tax must be smaller than the bill total. Enter the tax amount in dollars, not the tax rate.' };
    const { people, base, tip, total, each } = work(v);
    const effective = (tip / base) * 100;
    const split = people > 1;
    const rawTip = cents((base * v.tip) / 100);
    const rounded = v.round !== 'none' && Math.abs(tip - rawTip) > 0.001;
    return {
      primary: {
        label: split ? 'Each person pays' : 'Total with tip',
        value: usd(each),
        n: each,
        fmt: 'usd',
        sub: split ? `${usd(total)} total, split ${people} ways` : `${usd(v.bill)} bill + ${usd(tip)} tip`,
      },
      summary: rounded
        ? `Tipping ${pct(v.tip)} on ${usd(base)} comes to ${usd(rawTip)}. Rounded up, the tip is ${usd(tip)} (${pct(effective, 1)}) and the total is ${usd(total)}${split ? `, or ${usd(each)} each for ${people} people` : ''}.`
        : `Tipping ${pct(v.tip)} on ${usd(base)} comes to ${usd(tip)}, which brings the total to ${usd(total)}${split ? `, or ${usd(each)} each for ${people} people` : ''}.`,
      items: [
        { label: 'Tip', value: usd(tip), hint: rounded ? `${pct(effective, 1)} after rounding` : `${pct(v.tip)} of ${usd(base)}` },
        { label: 'Total with tip', value: usd(total) },
        ...(split
          ? [
              { label: 'Tip per person', value: usd(tip / people) },
              { label: 'Bill per person before tip', value: usd(v.bill / people) },
            ]
          : []),
        ...(v.tipon === 'pretax' ? [{ label: 'Pre-tax amount', value: usd(base), hint: `${usd(v.bill)} − ${usd(v.tax)} tax` }] : []),
      ],
      table: {
        title: 'Tip at common percentages',
        columns: ['Tip', 'Tip amount', 'Total', ...(split ? ['Per person'] : [])],
        rows: RATES.map((r) => {
          const t = cents((base * r) / 100);
          return [`${r}%`, usd(t), usd(v.bill + t), ...(split ? [usd((v.bill + t) / people)] : [])];
        }),
        note: 'Before any rounding.',
      },
      steps: [
        ...(v.tipon === 'pretax' ? [`Pre-tax amount = ${usd(v.bill)} − ${usd(v.tax)} = ${usd(base)}`] : []),
        `Tip = ${usd(base)} × ${num(v.tip)} ÷ 100 = ${usd(rawTip)}`,
        ...(rounded ? [`After rounding up, the tip is ${usd(tip)} and the total is ${usd(total)}`] : [`Total = ${usd(v.bill)} + ${usd(tip)} = ${usd(total)}`]),
        ...(split ? [`Per person = ${usd(total)} ÷ ${people} = ${usd(each)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Tip 15%', change: (v) => ({ ...v, tip: 15 }) },
    { label: 'Tip 18%', change: (v) => ({ ...v, tip: 18 }) },
    { label: 'Tip 25%', change: (v) => ({ ...v, tip: 25 }) },
    { label: 'One more person splitting', change: (v) => ({ ...v, people: v.people + 1 }) },
  ],
};

export const page: CalcPage = {
  slug: 'tip-calculator',
  name: 'Tip Calculator',
  category: 'everyday',
  title: 'Tip Calculator: Split the Bill & Tip Per Person',
  description:
    'Free tip calculator. Enter the bill and tip percent to get the tip, the total and each person’s share. Tip on the pre-tax amount and round up if you like.',
  intro: 'Enter the bill, pick a tip percentage and the number of people. You get the tip, the total and what each person owes.',
  popular: true,
  aliases: ['gratuity calculator', 'split the bill', 'bill splitter', 'restaurant tip', 'how much to tip'],
  formula: 'Tip = bill × tip % ÷ 100\nTotal = bill + tip\nPer person = total ÷ number of people',
  sections: [
    {
      heading: 'How to use the tip calculator',
      html: `<ol>
<li><strong>Bill total.</strong> Type the amount printed at the bottom of the check.</li>
<li><strong>Tip percent.</strong> 20% is filled in. Change it to any figure, or read the table under the result to see 15%, 18%, 20%, 22% and 25% side by side.</li>
<li><strong>Split.</strong> Enter how many people are paying. The answer switches to the amount each person owes.</li>
<li><strong>Pre-tax tipping.</strong> Choose <em>Pre-tax amount</em> and enter the sales tax from the check if you prefer to tip only on the food and drink.</li>
<li><strong>Round up.</strong> Round the tip, the total or each share up to the next whole dollar. The calculator then shows the tip percentage you are really leaving.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Two people share an $85.00 dinner and want to leave 20%.</p>
<p>Tip = $85.00 × 0.20 = <strong>$17.00</strong>. Total = $85.00 + $17.00 = <strong>$102.00</strong>. Split two ways, each person pays <strong>$51.00</strong>.</p>
<p>If $6.30 of that bill is sales tax and you tip on the pre-tax amount, the tip is 20% of $78.70, which is $15.74. The total becomes $100.74, or $50.37 each.</p>`,
    },
    {
      heading: 'How much to tip in the United States',
      html: `<p>Tipping is a custom, not a law, and the right amount is your decision. These are the ranges most etiquette guides give for common situations.</p>
<table><thead><tr><th>Service</th><th>Customary tip</th></tr></thead><tbody>
<tr><td>Sit-down restaurant</td><td>15% to 20%, more for excellent service</td></tr>
<tr><td>Bartender</td><td>$1 to $2 per drink, or 15% to 20% of the tab</td></tr>
<tr><td>Food delivery</td><td>15% to 20%, with a few dollars as a minimum</td></tr>
<tr><td>Taxi or rideshare</td><td>15% to 20%</td></tr>
<tr><td>Hair stylist or barber</td><td>15% to 20%</td></tr>
<tr><td>Counter service or takeout</td><td>Optional</td></tr>
</tbody></table>
<p>Many restaurants add an automatic gratuity for large groups, often 18% for parties of six or more. Check the bill before adding a second tip.</p>`,
    },
    {
      heading: 'Quick mental math',
      html: `<p>To find 20% in your head, move the decimal point one place to the left to get 10%, then double it. On an $85.00 bill, 10% is $8.50 and 20% is $17.00. For 15%, take 10% and add half of it: $8.50 + $4.25 = $12.75. For 18%, work out 20% and subtract a tenth of the tip: $17.00 − $1.70 = $15.30.</p>
<p>Tipping on the full bill instead of the pre-tax amount makes only a small difference. With 8% sales tax and a 20% tip, it adds about 1.6% of the pre-tax price.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate a 20% tip?', a: 'Multiply the bill by 0.20. A quick way is to move the decimal one place left to get 10% and double it, so a $60 bill gives a $12 tip.' },
    { q: 'Should I tip on the total before or after tax?', a: 'Etiquette guides traditionally base the tip on the pre-tax amount, but many people tip on the full bill because it is simpler. On a typical check the difference is under two percentage points of the pre-tax price.' },
    { q: 'How do I split a bill with tip evenly?', a: 'Add the tip to the bill, then divide by the number of people. An $85 bill with a 20% tip is $102, which is $51 each for two people or $34 each for three.' },
    { q: 'What is 18% of a $50 bill?', a: 'It is $9.00, which makes the total $59.00. Use the <a href="/percentage-calculator/">percentage calculator</a> for any other percent-of question.' },
    { q: 'Is an automatic gratuity the same as a tip?', a: 'It takes the place of one. If the check already includes a gratuity or service charge, you do not need to add a tip on top unless you want to.' },
  ],
  related: ['discount-calculator', 'percentage-calculator', 'sales-tax-calculator', 'unit-price-calculator', 'fuel-cost-calculator'],
  updated: '2026-12-30',
};
