import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'msrp', label: 'MSRP (sticker price)', type: 'number', default: 40000, min: 1000, max: 10000000, prefix: '$', half: true, help: 'The residual is based on this.' },
    { id: 'price', label: 'Negotiated price', type: 'number', default: 38000, min: 1000, max: 10000000, prefix: '$', half: true },
    { id: 'residual', label: 'Residual value', type: 'number', default: 58, min: 1, max: 100, suffix: '% of MSRP', half: true },
    {
      id: 'term',
      label: 'Lease term',
      type: 'select',
      half: true,
      default: '36',
      options: [
        { value: '24', label: '24 months' },
        { value: '36', label: '36 months' },
        { value: '39', label: '39 months' },
        { value: '48', label: '48 months' },
      ],
    },
    {
      id: 'ratetype',
      label: 'Lease rate given as',
      type: 'select',
      segmented: true,
      half: true,
      default: 'mf',
      options: [
        { value: 'mf', label: 'Money factor' },
        { value: 'apr', label: 'APR' },
      ],
    },
    { id: 'mf', label: 'Money factor', type: 'number', default: 0.00275, min: 0, max: 0.02, half: true, showIf: { ratetype: 'mf' }, help: 'For example 0.00275.' },
    { id: 'apr', label: 'APR', type: 'number', default: 6.6, min: 0, max: 48, suffix: '%', half: true, showIf: { ratetype: 'apr' } },
    { id: 'down', label: 'Down payment and trade-in', type: 'number', default: 2500, min: 0, prefix: '$', optional: true, half: true, help: 'Called a capitalized cost reduction.' },
    { id: 'fees', label: 'Fees added to the lease', type: 'number', default: 895, min: 0, prefix: '$', optional: true, half: true, help: 'Acquisition fee and any other rolled-in charges.' },
    { id: 'taxrate', label: 'Sales tax on payments', type: 'number', default: 6.5, min: 0, max: 20, suffix: '%', optional: true, half: true },
  ],
  compute(v) {
    const months = Number(v.term);
    const mf = v.ratetype === 'apr' ? v.apr / 2400 : v.mf;
    const apr = mf * 2400;
    const residual = (v.msrp * v.residual) / 100;
    const cap = v.price + v.fees - v.down;
    if (cap <= 0) return { error: 'The down payment covers the whole price. Lower it so there is something to lease.' };
    if (residual >= cap)
      return { error: `The residual value (${usd0(residual)}) is at least as high as the amount being leased (${usd0(cap)}), so there is no depreciation to pay. Check the residual percent, price and down payment.` };
    const depreciation = (cap - residual) / months;
    const finance = (cap + residual) * mf;
    const base = depreciation + finance;
    const tax = (base * v.taxrate) / 100;
    const monthly = base + tax;
    const totalPayments = monthly * months;
    const totalCost = totalPayments + v.down;
    const effective = totalCost / months;

    return {
      primary: { label: 'Monthly lease payment', value: usd(monthly), n: monthly, fmt: 'usd', sub: v.taxrate > 0 ? `${usd(base)} + ${usd(tax)} tax, for ${months} months` : `${months} monthly payments` },
      summary: `Over ${months} months you pay ${usd0(totalCost)} in total, including the ${usd0(v.down)} paid up front. That works out to ${usd0(effective)} for each month you drive the car.`,
      items: [
        { label: 'Depreciation charge', value: usd(depreciation) + ' / month', hint: `The car loses ${usd0(cap - residual)} of value over the lease` },
        { label: 'Finance charge', value: usd(finance) + ' / month', hint: `Money factor ${num(mf, 5)} = ${pct(apr, 2)} APR` },
        { label: 'Sales tax', value: usd(tax) + ' / month' },
        { label: 'Adjusted capitalized cost', value: usd(cap), hint: 'Price + fees − down payment' },
        { label: 'Residual value', value: usd(residual), hint: `${pct(v.residual, 1)} of MSRP; your buyout price at lease end` },
        { label: 'Total of monthly payments', value: usd(totalPayments) },
        { label: 'Total lease cost', value: usd(totalCost), hint: 'Payments + down payment' },
        { label: 'Effective monthly cost', value: usd(effective), hint: 'Total lease cost ÷ months' },
        { label: 'Payment as a share of MSRP', value: pct((base / v.msrp) * 100, 2), hint: 'Before tax. Around 1% or less is often treated as a strong deal.' },
      ],
      chart: {
        type: 'donut',
        format: 'usd',
        segments: [
          { label: 'Depreciation', value: depreciation },
          { label: 'Finance charge', value: finance },
          { label: 'Sales tax', value: tax },
        ].filter((s) => s.value > 0),
      },
      chartTitle: 'What makes up each payment',
      steps: [
        `Adjusted cap cost = ${usd0(v.price)} price + ${usd0(v.fees)} fees − ${usd0(v.down)} down = ${usd0(cap)}`,
        `Residual value = ${usd0(v.msrp)} MSRP × ${num(v.residual, 2)}% = ${usd0(residual)}`,
        `Depreciation = (${usd0(cap)} − ${usd0(residual)}) ÷ ${months} = ${usd(depreciation)}`,
        v.ratetype === 'apr' ? `Money factor = ${num(v.apr, 3)}% ÷ 2,400 = ${num(mf, 6)}` : `Money factor ${num(mf, 6)} × 2,400 = ${pct(apr, 2)} APR`,
        `Finance charge = (${usd0(cap)} + ${usd0(residual)}) × ${num(mf, 6)} = ${usd(finance)}`,
        `Payment = ${usd(depreciation)} + ${usd(finance)} = ${usd(base)}${v.taxrate > 0 ? `, plus ${num(v.taxrate, 3)}% tax of ${usd(tax)} = ${usd(monthly)}` : ''}`,
      ],
      notes: [
        'Assumes sales tax is charged on each monthly payment, as most states do. A few states tax the full price or the total of payments up front.',
        'Amounts due at signing, such as the first payment, registration and any security deposit, are not included.',
      ],
    };
  },
  whatIf: [
    { label: 'No money down', change: (v) => ({ ...v, down: 0 }) },
    { label: '$1,000 lower price', change: (v) => ({ ...v, price: v.price - 1000 }) },
    { label: 'Residual 3 points higher', change: (v) => ({ ...v, residual: Math.min(v.residual + 3, 100) }) },
    { label: '24-month term', change: (v) => ({ ...v, term: '24' }) },
  ],
};

export const page: CalcPage = {
  slug: 'car-lease-calculator',
  name: 'Car Lease Calculator',
  category: 'loans',
  title: 'Car Lease Calculator: Monthly Payment & Money Factor',
  description:
    'Calculate a car lease payment from the price, residual value and money factor. See the depreciation and finance charge split, tax and total lease cost.',
  intro: 'Work out a lease payment the way the dealer does, and see how much of it is depreciation, how much is finance charge and how much is tax.',
  aliases: ['lease payment', 'auto lease', 'money factor', 'residual value', 'lease vs buy', 'vehicle lease'],
  formula:
    'Depreciation = (adjusted cap cost − residual value) ÷ months\nFinance charge = (adjusted cap cost + residual value) × money factor\nMonthly payment = (depreciation + finance charge) × (1 + sales tax rate)\n\nAdjusted cap cost = negotiated price + fees − down payment\nResidual value = MSRP × residual %\nMoney factor = APR ÷ 2,400',
  sections: [
    {
      heading: 'How a lease payment is calculated',
      html: `<p>When you lease, you pay for the value the car loses while you have it, plus a charge for the leasing company’s money. The payment has three parts:</p>
<ul>
<li><strong>Depreciation.</strong> The difference between what the car costs now (the adjusted capitalized cost) and what it is expected to be worth at the end (the residual value), spread evenly over the term.</li>
<li><strong>Finance charge.</strong> The cap cost and the residual added together, multiplied by the money factor. This is the lease equivalent of interest.</li>
<li><strong>Sales tax.</strong> In most states it is charged on each payment.</li>
</ul>`,
    },
    {
      heading: 'The terms on a lease quote',
      html: `<ul>
<li><strong>MSRP</strong> is the sticker price. The residual value is a percentage of MSRP, set by the leasing company, and is not negotiable.</li>
<li><strong>Negotiated price</strong> (gross capitalized cost) is negotiable, just as when buying. Every $1,000 off lowers a 36-month payment by about $30.</li>
<li><strong>Capitalized cost reduction</strong> is the down payment, trade-in equity or rebates applied up front.</li>
<li><strong>Money factor</strong> is the financing rate written as a small decimal. Multiply by 2,400 to get the approximate APR: 0.00275 × 2,400 = 6.6%.</li>
<li><strong>Acquisition fee</strong> is the leasing company’s setup charge. It is usually rolled into the cap cost.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A car with a <strong>$40,000</strong> MSRP is negotiated to <strong>$38,000</strong>. The lease is 36 months with a 58% residual and a 0.00275 money factor. You put $2,500 down and roll in an $895 acquisition fee.</p>
<ul>
<li>Adjusted cap cost: $38,000 + $895 − $2,500 = $36,395</li>
<li>Residual: $40,000 × 58% = $23,200</li>
<li>Depreciation: ($36,395 − $23,200) ÷ 36 = <strong>$366.53</strong></li>
<li>Finance charge: ($36,395 + $23,200) × 0.00275 = <strong>$163.89</strong></li>
<li>Base payment: $530.41. With 6.5% tax: <strong>$564.89</strong></li>
</ul>
<p>Total cost over the lease, including the down payment, is about $22,836, or $634 for each month.</p>`,
    },
    {
      heading: 'Getting a better lease deal',
      html: `<ul>
<li><strong>Negotiate the price first.</strong> Ask for the selling price, residual and money factor in writing, then check the payment here.</li>
<li><strong>Ask for the base money factor.</strong> Dealers may mark it up. A higher credit score qualifies for a lower one.</li>
<li><strong>Keep the down payment small.</strong> If the car is totaled or stolen early in the lease, money put down is generally not returned.</li>
<li><strong>Match the mileage allowance to your driving.</strong> Excess miles are billed per mile at lease end, commonly in the range of 15 to 30 cents.</li>
<li><strong>Compare with buying.</strong> Run the same car through the <a href="/auto-loan-calculator/">auto loan calculator</a>.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How do I convert a money factor to an interest rate?',
      a: 'Multiply the money factor by 2,400. A money factor of 0.00275 equals 6.6% APR. To go the other way, divide the APR by 2,400.',
    },
    {
      q: 'What is a good residual value?',
      a: 'Higher is better for the payment, because you pay for less depreciation. For a 36-month lease, residuals in the mid-50s to mid-60s percent of MSRP are typical of vehicles that hold their value well.',
    },
    {
      q: 'Why is the finance charge based on cap cost plus residual?',
      a: 'It is a shortcut for the interest on the average balance. The average amount owed is (cap cost + residual) ÷ 2, and the money factor already has that division by 2 built in, along with the conversion to a monthly rate.',
    },
    {
      q: 'Should I put money down on a lease?',
      a: 'A down payment lowers the monthly payment but does not reduce the total cost by much, and you can lose it if the car is totaled. Many people put down as little as possible.',
    },
    {
      q: 'Can I buy the car at the end of the lease?',
      a: 'Most leases let you buy it for the residual value stated in the contract, plus any purchase-option fee. That is a good deal when the car is worth more than the residual.',
    },
  ],
  related: ['auto-loan-calculator', 'loan-calculator', 'sales-tax-calculator', 'apr-calculator', 'fuel-cost-calculator', 'gas-mileage-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Federal Reserve: Keys to Vehicle Leasing', url: 'https://www.federalreserve.gov/pubs/leasing/' },
    { label: 'Consumer Financial Protection Bureau: leasing vs. buying a vehicle', url: 'https://www.consumerfinance.gov/ask-cfpb/what-should-i-know-about-the-differences-between-leasing-and-buying-a-vehicle-en-815/' },
  ],
};
