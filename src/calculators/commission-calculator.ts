import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';

interface Tier {
  from: number;
  to: number;
  rate: number;
}

/** Sort the tiers and give each one an upper limit (the next tier's start). */
function tiersOf(rows: Values[]): Tier[] {
  const sorted = rows.map((r) => ({ from: Math.max(0, r.from), rate: r.rate })).sort((a, b) => a.from - b.from);
  return sorted.map((t, i) => ({ ...t, to: i + 1 < sorted.length ? sorted[i + 1].from : Infinity }));
}

function tiered(sale: number, tiers: Tier[]) {
  return tiers.map((t) => {
    const portion = Math.max(0, Math.min(sale, t.to) - t.from);
    return { ...t, portion, earned: (portion * t.rate) / 100 };
  });
}

function commissionOn(sale: number, v: Values): number {
  if (v.plan === 'flat') return (sale * v.rate) / 100;
  return tiered(sale, tiersOf(v.tiers as Values[])).reduce((a, t) => a + t.earned, 0);
}

const range = (t: Tier) => (t.to === Infinity ? `Over ${usd0(t.from)}` : `${usd0(t.from)} to ${usd0(t.to)}`);

export const calc: CalcLogic = {
  fields: [
    { id: 'sale', label: 'Sales amount', type: 'number', default: 60000, min: 0, max: 1000000000000, prefix: '$', help: 'Total sales for the pay period, or the price of a single sale.' },
    {
      id: 'plan',
      label: 'Commission plan',
      type: 'select',
      segmented: true,
      default: 'flat',
      options: [
        { value: 'flat', label: 'Flat rate' },
        { value: 'tiered', label: 'Tiered rates' },
      ],
    },
    { id: 'rate', label: 'Commission rate', type: 'number', default: 5, min: 0, max: 100, suffix: '%', showIf: { plan: 'flat' } },
    {
      id: 'tiers',
      label: 'Commission tiers',
      type: 'rows',
      addLabel: 'Add tier',
      maxRows: 8,
      showIf: { plan: 'tiered' },
      help: 'Each rate applies only to the sales that fall inside its tier.',
      columns: [
        { id: 'from', label: 'Sales above', type: 'number', default: 0, min: 0, max: 1000000000000, prefix: '$' },
        { id: 'rate', label: 'Rate', type: 'number', default: 5, min: 0, max: 100, suffix: '%' },
      ],
      default: [
        { from: 0, rate: 3 },
        { from: 20000, rate: 5 },
        { from: 50000, rate: 8 },
      ],
    },
    { id: 'base', label: 'Base pay', type: 'number', default: 0, min: 0, max: 1000000000, prefix: '$', optional: true, help: 'Optional. Salary or draw for the same period, added to the commission.' },
  ],
  compute(v) {
    const flat = v.plan === 'flat';
    const tiers = flat ? [] : tiersOf(v.tiers as Values[]);
    if (!flat && !tiers.length) return { error: 'Add at least one commission tier.' };
    const parts = tiered(v.sale, tiers);
    const commission = commissionOn(v.sale, v);
    const total = commission + v.base;
    const effective = v.sale > 0 ? (commission / v.sale) * 100 : 0;
    const hasBase = v.base > 0;
    const uncovered = !flat && tiers[0].from > 0;
    const marks = [0.5, 0.75, 1, 1.25, 1.5, 2].map((m) => v.sale * m).filter((s) => s > 0);

    return {
      primary: {
        label: 'Commission',
        value: usd(commission),
        n: commission,
        fmt: 'usd',
        sub: hasBase ? `${usd(total)} total pay with base` : `${pct(effective, 2)} of ${usd0(v.sale)} in sales`,
      },
      summary: flat
        ? `A ${pct(v.rate, 3)} commission on ${usd0(v.sale)} in sales is ${usd(commission)}${hasBase ? `, for total pay of ${usd(total)}` : ''}.`
        : `Across the tiers, ${usd0(v.sale)} in sales earns ${usd(commission)}, an effective rate of ${pct(effective, 2)}${hasBase ? `, for total pay of ${usd(total)}` : ''}.`,
      items: [
        ...(hasBase
          ? [
              { label: 'Total pay', value: usd(total), hint: `${usd(v.base)} base + ${usd(commission)} commission` },
              { label: 'Commission share of pay', value: pct((commission / total) * 100, 1) },
            ]
          : []),
        { label: 'Effective commission rate', value: pct(effective, 2), hint: 'Commission ÷ sales' },
        ...parts.filter((t) => t.portion > 0).map((t) => ({ label: `${range(t)} at ${pct(t.rate, 3)}`, value: usd(t.earned), hint: `On ${usd0(t.portion)} of sales` })),
        { label: 'Earned on the next $1,000 of sales', value: usd(commissionOn(v.sale + 1000, v) - commission) },
      ],
      chart:
        hasBase && commission > 0
          ? { type: 'donut', format: 'usd', segments: [{ label: 'Base pay', value: v.base }, { label: 'Commission', value: commission }] }
          : undefined,
      chartTitle: 'Base pay and commission',
      table: marks.length
        ? {
            title: 'Commission at other sales levels',
            columns: ['Sales', 'Commission', 'Effective rate', ...(hasBase ? ['Total pay'] : [])],
            rows: marks.map((s) => {
              const c = commissionOn(s, v);
              return [usd0(s), usd(c), pct((c / s) * 100, 2), ...(hasBase ? [usd(c + v.base)] : [])];
            }),
          }
        : undefined,
      steps: flat
        ? [`Commission = ${usd(v.sale)} × ${num(v.rate, 3)} ÷ 100 = ${usd(commission)}`, ...(hasBase ? [`Total pay = ${usd(v.base)} + ${usd(commission)} = ${usd(total)}`] : [])]
        : [
            ...parts.filter((t) => t.portion > 0).map((t) => `${range(t)}: ${usd0(t.portion)} × ${num(t.rate, 3)}% = ${usd(t.earned)}`),
            `Commission = ${usd(commission)}   |   Effective rate = ${usd(commission)} ÷ ${usd0(v.sale)} = ${pct(effective, 2)}`,
            ...(hasBase ? [`Total pay = ${usd(v.base)} + ${usd(commission)} = ${usd(total)}`] : []),
          ],
      notes: uncovered ? [`Your lowest tier starts at ${usd0(tiers[0].from)}, so sales below that amount earn no commission.`] : undefined,
    };
  },
  whatIf: [
    { label: '$10,000 more in sales', change: (v) => ({ ...v, sale: v.sale + 10000 }) },
    { label: '$10,000 less in sales', change: (v) => ({ ...v, sale: Math.max(v.sale - 10000, 0) }) },
    {
      label: 'Every rate 1 point higher',
      change: (v) => ({ ...v, rate: Math.min(v.rate + 1, 100), tiers: (v.tiers as Values[]).map((t) => ({ ...t, rate: Math.min(t.rate + 1, 100) })) }),
    },
  ],
};

export const page: CalcPage = {
  slug: 'commission-calculator',
  name: 'Commission Calculator',
  category: 'everyday',
  title: 'Commission Calculator: Sales Commission & Tiered Pay',
  description:
    'Free commission calculator. Enter sales and a commission rate, or build tiered rates, to get your commission, effective rate and total pay with base salary.',
  intro: 'Enter your sales and commission rate to see what you earn. Switch to tiered rates if your plan pays more as sales grow, and add base pay for the total.',
  aliases: ['sales commission calculator', 'tiered commission calculator', 'commission pay calculator', 'real estate commission', 'commission rate'],
  formula: 'Flat: commission = sales × rate ÷ 100\nTiered: commission = Σ (sales inside each tier × that tier’s rate ÷ 100)\nTotal pay = base pay + commission',
  sections: [
    {
      heading: 'How to use the commission calculator',
      html: `<ol>
<li><strong>Sales amount.</strong> Enter your total sales for the pay period, or the price of one deal.</li>
<li><strong>Plan.</strong> Choose <em>Flat rate</em> if one percentage applies to everything. Choose <em>Tiered rates</em> if the rate rises once you pass certain sales levels.</li>
<li><strong>Tiers.</strong> Each row has a starting amount and a rate. The first tier normally starts at $0. Add or remove rows to match your plan.</li>
<li><strong>Base pay.</strong> Enter salary or a draw for the same period to see total pay.</li>
</ol>
<p>If your commission is paid on gross profit instead of revenue, enter the profit as the sales amount.</p>`,
    },
    {
      heading: 'Flat-rate example',
      html: `<p>You close $60,000 in sales in a month at a 5% commission rate.</p>
<p>Commission = $60,000 × 0.05 = <strong>$3,000.00</strong>. With a $2,500 monthly base, total pay would be $5,500.00, and commission would make up 54.5% of it.</p>`,
    },
    {
      heading: 'How tiered commission works',
      html: `<p>The calculator uses marginal tiers, the most common design. Each rate applies only to the sales that fall inside that tier, the same way income tax brackets work. Passing a threshold never lowers what you earned on earlier sales.</p>
<p>With the default tiers and $60,000 in sales:</p>
<table><thead><tr><th>Tier</th><th>Rate</th><th>Sales in tier</th><th>Commission</th></tr></thead><tbody>
<tr><td>$0 to $20,000</td><td>3%</td><td>$20,000</td><td>$600.00</td></tr>
<tr><td>$20,000 to $50,000</td><td>5%</td><td>$30,000</td><td>$1,500.00</td></tr>
<tr><td>Over $50,000</td><td>8%</td><td>$10,000</td><td>$800.00</td></tr>
<tr><td><strong>Total</strong></td><td></td><td>$60,000</td><td><strong>$2,900.00</strong></td></tr>
</tbody></table>
<p>The effective rate is $2,900 ÷ $60,000 = 4.83%. Every further $1,000 of sales earns $80.</p>
<p>Some plans are retroactive instead: once you reach a tier, its rate applies to all sales back to the first dollar. To model that, use the flat-rate plan with the rate of the tier you reached. In this example a retroactive 8% would pay $4,800.</p>`,
    },
    {
      heading: 'Common commission structures',
      html: `<ul>
<li><strong>Straight commission.</strong> No base pay. Income depends entirely on sales.</li>
<li><strong>Base plus commission.</strong> A fixed salary with a lower commission rate on top.</li>
<li><strong>Draw against commission.</strong> An advance paid each period and deducted from commission earned later.</li>
<li><strong>Quota-based.</strong> Commission starts only after a sales quota is met. Model it with a first tier that starts at the quota.</li>
</ul>
<p>Commission is taxable income. Employers often withhold federal income tax from it at the flat supplemental rate, so the amount on your paycheck will be lower than the figure here. The <a href="/paycheck-calculator/">paycheck calculator</a> estimates take-home pay.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate commission?', a: 'Multiply the sale amount by the commission rate as a decimal. A 5% commission on a $60,000 sale is 60,000 × 0.05 = $3,000.' },
    { q: 'How does tiered commission work?', a: 'Each rate applies to the portion of sales inside its tier. With 3% up to $20,000 and 5% above it, $30,000 in sales pays $600 + $500 = $1,100.' },
    { q: 'What is 3% commission on $500,000?', a: 'It is $15,000. Home sale commissions are usually split between the listing and buyer brokerages and then between each agent and their broker, so an individual agent receives only part of it.' },
    { q: 'What is an effective commission rate?', a: 'It is total commission divided by total sales. On a tiered plan it falls between the lowest and highest tier rates, for example 4.83% when tiers of 3%, 5% and 8% pay $2,900 on $60,000.' },
    { q: 'Is commission taxed differently from salary?', a: 'No. Commission is ordinary wage income and is taxed at the same rates. The withholding method on the paycheck can differ, but the tax you finally owe is worked out on your total income for the year.' },
  ],
  related: ['salary-calculator', 'paycheck-calculator', 'margin-calculator', 'markup-calculator', 'percentage-calculator', 'pay-raise-calculator'],
  updated: '2026-12-30',
};
