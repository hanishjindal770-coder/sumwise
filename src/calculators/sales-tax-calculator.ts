import type { CalcLogic, CalcPage } from '../lib/types';
import { pct, usd } from '../lib/format';
import { STATE_SALES, slugifyState } from '../lib/tax';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    {
      id: 'mode',
      label: 'What do you want to do?',
      type: 'select',
      segmented: true,
      default: 'add',
      options: [
        { value: 'add', label: 'Add tax to a price' },
        { value: 'remove', label: 'Take tax out of a total' },
      ],
    },
    { id: 'amount', label: 'Price before tax', type: 'number', default: 100, min: 0, max: 1000000000, prefix: '$', showIf: { mode: 'add' } },
    { id: 'total', label: 'Total including tax', type: 'number', default: 107.53, min: 0, max: 1000000000, prefix: '$', showIf: { mode: 'remove' } },
    {
      id: 'state',
      label: 'State',
      type: 'select',
      default: 'custom',
      options: [{ value: 'custom', label: 'Enter my own rate' }, ...STATE_SALES.map((s) => ({ value: s.abbr, label: `${s.state} (${pct(s.combinedRate)} avg.)` }))],
    },
    { id: 'rate', label: 'Sales tax rate', type: 'number', default: 7.53, min: 0, max: 30, suffix: '%', showIf: { state: 'custom' }, help: 'Your combined state, county and city rate. 7.53% is the US average.' },
    {
      id: 'scope',
      label: 'Rate to use',
      type: 'select',
      segmented: true,
      default: 'combined',
      showIf: { state: STATE_SALES.map((s) => s.abbr) },
      options: [
        { value: 'combined', label: 'State + average local' },
        { value: 'state', label: 'State rate only' },
      ],
    },
  ],
  compute(v) {
    const s = STATE_SALES.find((x) => x.abbr === v.state);
    const rate = s ? (v.scope === 'state' ? s.stateRate : s.combinedRate) : v.rate;
    const r = rate / 100;
    const before = v.mode === 'add' ? v.amount : v.total / (1 + r);
    const tax = before * r;
    const total = before + tax;
    const where = s ? ` in ${s.state}` : '';
    return {
      primary:
        v.mode === 'add'
          ? { label: 'Total with tax', value: usd(total), n: total, fmt: 'usd', sub: `${usd(tax)} sales tax at ${pct(rate, 3)}` }
          : { label: 'Price before tax', value: usd(before), n: before, fmt: 'usd', sub: `${usd(tax)} of the total is sales tax` },
      summary: v.mode === 'add' ? `A ${usd(before)} purchase${where} costs ${usd(total)} with ${pct(rate, 3)} sales tax.` : `A ${usd(total)} total${where} at ${pct(rate, 3)} is ${usd(before)} plus ${usd(tax)} tax.`,
      items: [
        { label: 'Price before tax', value: usd(before) },
        { label: `Sales tax (${pct(rate, 3)})`, value: usd(tax) },
        { label: 'Total', value: usd(total) },
        ...(s ? [{ label: `${s.state} state rate`, value: pct(s.stateRate, 3) }, { label: 'Average local rate', value: pct(s.avgLocalRate, 2), hint: 'Varies by city and county' }] : []),
      ],
      steps:
        v.mode === 'add'
          ? [`Tax = ${usd(before)} × ${pct(rate, 3)} = ${usd(before)} × ${r.toFixed(5).replace(/0+$/, '')} = ${usd(tax)}`, `Total = ${usd(before)} + ${usd(tax)} = ${usd(total)}`]
          : [`Price before tax = total ÷ (1 + rate) = ${usd(v.total)} ÷ ${(1 + r).toFixed(5).replace(/0+$/, '')} = ${usd(before)}`, `Tax = ${usd(v.total)} − ${usd(before)} = ${usd(tax)}`],
      notes: s ? ['Local rates differ by city and county, and some items (often groceries, medicine and clothing) are taxed at a lower rate or not at all. Check your receipt or your state revenue department for the exact rate at an address.'] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'sales-tax-calculator',
  name: 'Sales Tax Calculator',
  category: 'tax-pay',
  title: 'Sales Tax Calculator: All 50 States, Add or Remove Tax',
  description:
    'Free sales tax calculator with state and average local rates for all 50 states. Add sales tax to a price or work backward from a total to the pre-tax price.',
  intro: 'Add sales tax to a price or take it out of a total. Pick a state to use its current state and average local rate, or enter your own.',
  popular: true,
  aliases: ['reverse sales tax', 'tax on purchase', 'state sales tax', 'sales tax rate', 'vat'],
  formula: 'Sales tax = price × rate\nTotal = price × (1 + rate)\nPrice before tax = total ÷ (1 + rate)',
  sections: [
    {
      heading: 'How to calculate sales tax',
      html: `<p>Turn the rate into a decimal and multiply. At 7.53%, a $100 purchase has $100 × 0.0753 = <strong>$7.53</strong> of tax, for a total of $107.53.</p>
<p>To go the other way, divide the total by one plus the rate: $107.53 ÷ 1.0753 = $100. Subtracting 7.53% of the total does not work, because the tax was charged on the smaller pre-tax price.</p>`,
    },
    {
      heading: 'State and local sales tax in the US',
      html: `<p>There is no national sales tax. Forty-five states and the District of Columbia charge one, and most let cities and counties add their own. The rate you pay is the sum of the state, county, city and any special district rates at the place of sale, or at the delivery address for most online orders.</p>
<p><strong>Five states have no statewide sales tax:</strong> Alaska, Delaware, Montana, New Hampshire and Oregon. Alaska still allows local sales taxes, which average about 1.8%.</p>
<p>The population-weighted average combined rate across the country is 7.53%. Combined rates are highest in Louisiana, Tennessee, Arkansas, Washington and Alabama, where they average above 9%.</p>`,
    },
    {
      heading: 'What is and is not taxed',
      html: `<ul>
<li><strong>Groceries</strong> are exempt or taxed at a reduced rate in most states.</li>
<li><strong>Prescription drugs</strong> are exempt in nearly every state.</li>
<li><strong>Clothing</strong> is exempt in a few states, including Pennsylvania, New Jersey and Minnesota, and under a price limit in New York.</li>
<li><strong>Services</strong> are mostly untaxed, though a handful of states tax many of them.</li>
<li><strong>Online purchases</strong> are taxed at your delivery address. Since the 2018 Supreme Court decision in South Dakota v. Wayfair, states can require out-of-state sellers to collect it.</li>
<li><strong>Vehicles</strong> are usually taxed where the car is registered, not where it is bought.</li>
</ul>`,
    },
    {
      heading: 'Sales tax rates by state',
      html: `<table><thead><tr><th>State</th><th>State rate</th><th>Avg. local</th><th>Combined</th></tr></thead><tbody>${STATE_SALES.map(
        (s) => `<tr><td><a href="/sales-tax-calculator/${slugifyState(s.state)}/">${s.state}</a></td><td>${pct(s.stateRate, 3)}</td><td>${pct(s.avgLocalRate)}</td><td>${pct(s.combinedRate)}</td></tr>`,
      ).join('')}</tbody></table><p>Rates as of July 1, 2026. Local rates are population-weighted averages; the rate at a specific address may differ.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate sales tax on a purchase?', a: 'Multiply the price by the tax rate as a decimal. For a $50 item at 8%: 50 × 0.08 = $4 of tax, so the total is $54.' },
    { q: 'How do I calculate sales tax backward from a total?', a: 'Divide the total by 1 plus the rate. For a $54 total at 8%: 54 ÷ 1.08 = $50 before tax, so $4 was tax. Switch the calculator to “Take tax out of a total” to do this.' },
    { q: 'Which states have no sales tax?', a: 'Alaska, Delaware, Montana, New Hampshire and Oregon have no statewide sales tax. Some Alaska cities and boroughs charge a local sales tax.' },
    { q: 'Which state has the highest sales tax?', a: 'California has the highest state-level rate at 7.25%. Counting local taxes, Louisiana and Tennessee have the highest average combined rates, above 9.5%.' },
    { q: 'Do I pay sales tax on online orders?', a: 'In almost all cases, yes. Large online sellers collect the tax for your delivery address. If a seller does not collect it, most states expect you to report use tax on your state return.' },
    { q: 'Can I deduct sales tax on my federal return?', a: 'If you itemize, you can deduct either state and local sales taxes or state and local income taxes, not both, within the overall cap on state and local tax deductions.' },
  ],
  related: ['discount-calculator', 'tip-calculator', 'percentage-calculator', 'auto-loan-calculator', 'income-tax-calculator', 'margin-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Tax Foundation: State and local sales tax rates, midyear 2026', url: 'https://taxfoundation.org/data/all/state/sales-tax-rates/' }],
};
