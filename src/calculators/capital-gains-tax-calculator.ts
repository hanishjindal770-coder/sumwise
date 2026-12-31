import type { CalcLogic, CalcPage } from '../lib/types';
import { pct, usd0 } from '../lib/format';
import { NIIT_THRESHOLD, STATUS_OPTIONS, YEAR_OPTIONS, fed, ltcgTax, ordinaryTax, type Status } from '../lib/tax';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'buy', label: 'Purchase price', type: 'number', default: 20000, min: 0, prefix: '$', half: true, help: 'Include fees paid to buy.' },
    { id: 'sell', label: 'Sale price', type: 'number', default: 45000, min: 0, prefix: '$', half: true, help: 'After selling fees.' },
    {
      id: 'held',
      label: 'How long did you hold it?',
      type: 'select',
      segmented: true,
      default: 'long',
      options: [
        { value: 'long', label: 'More than 1 year' },
        { value: 'short', label: '1 year or less' },
      ],
    },
    { id: 'income', label: 'Other taxable income', type: 'number', default: 80000, min: 0, prefix: '$', help: 'Your income after deductions, not counting this gain.' },
    { id: 'status', label: 'Filing status', type: 'select', default: 'single', half: true, options: STATUS_OPTIONS },
    { id: 'year', label: 'Tax year', type: 'select', default: '2026', half: true, options: YEAR_OPTIONS },
    { id: 'staterate', label: 'State tax rate on gains', type: 'number', default: 0, min: 0, max: 20, suffix: '%', optional: true, help: 'Most states tax gains as ordinary income. Enter 0 for states with no income tax.' },
  ],
  compute(v) {
    const gain = v.sell - v.buy;
    if (gain <= 0) {
      const loss = -gain;
      return {
        primary: { label: 'Capital gains tax', value: usd0(0), n: 0, fmt: 'usd0', sub: loss > 0 ? `You have a ${usd0(loss)} capital loss` : 'No gain, no tax', tone: 'good' },
        summary: loss > 0 ? `A loss is not taxed. It first offsets other capital gains, then up to $3,000 of ordinary income per year ($1,500 if married filing separately), and the rest carries forward.` : 'You sold for what you paid, so there is nothing to tax.',
        items: [{ label: 'Capital loss', value: usd0(loss) }],
        steps: [`Gain = ${usd0(v.sell)} − ${usd0(v.buy)} = −${usd0(loss)}`],
      };
    }
    const long = v.held === 'long';
    const base = ordinaryTax(v.income, v.status, v.year).tax;
    const federal = long ? ltcgTax(v.income, gain, v.status, v.year).tax : ordinaryTax(v.income + gain, v.status, v.year).tax - base;
    const other = long ? ordinaryTax(v.income + gain, v.status, v.year).tax - base : ltcgTax(v.income, gain, v.status, v.year).tax;
    // 3.8% net investment income tax on the part of the gain above the threshold (using taxable income as a stand-in for MAGI).
    const threshold = NIIT_THRESHOLD[v.status as Status];
    const niit = 0.038 * Math.max(0, Math.min(gain, v.income + gain - threshold));
    const state = (gain * v.staterate) / 100;
    const total = federal + niit + state;
    const rows = long ? ltcgTax(v.income, gain, v.status, v.year).rows.filter((r) => r.amount > 0) : [];
    const b = fed(v.year).ltcg[v.status as Status];
    return {
      primary: { label: 'Capital gains tax', value: usd0(total), n: total, fmt: 'usd0', sub: `${pct((total / gain) * 100, 1)} of your ${usd0(gain)} gain` },
      summary: `You keep ${usd0(gain - total)} of the ${usd0(gain)} gain after tax. ${long ? `Selling before the one-year mark would have cost about ${usd0(Math.max(0, other - federal))} more in federal tax.` : `Holding for more than a year would have saved about ${usd0(Math.max(0, federal - other))} in federal tax.`}`,
      items: [
        { label: long ? 'Long-term gain' : 'Short-term gain', value: usd0(gain), hint: `${pct((gain / Math.max(v.buy, 1)) * 100, 1)} return` },
        { label: 'Federal tax on the gain', value: usd0(federal), hint: long ? '0%, 15% or 20% rates' : 'Taxed as ordinary income' },
        ...(niit > 0 ? [{ label: 'Net investment income tax (3.8%)', value: usd0(niit) }] : []),
        ...(state > 0 ? [{ label: 'State tax', value: usd0(state) }] : []),
        { label: 'After-tax proceeds', value: usd0(v.sell - total) },
        { label: 'After-tax profit', value: usd0(gain - total), tone: 'good' },
      ],
      chart: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Profit you keep', value: gain - total },
          { label: 'Federal tax', value: federal + niit },
          { label: 'State tax', value: state },
        ],
      },
      chartTitle: 'Where the gain goes',
      steps: [
        `Gain = ${usd0(v.sell)} − ${usd0(v.buy)} = ${usd0(gain)}`,
        ...(long
          ? [`Long-term gains stack on top of your ${usd0(v.income)} of other taxable income`, ...rows.map((r) => `${pct(r.rate * 100, 0)} × ${usd0(r.amount)} = ${usd0(r.tax)}`), `The 15% rate starts at ${usd0(b[1].from)} of taxable income and the 20% rate at ${usd0(b[2].from)}`]
          : [`Tax on ${usd0(v.income + gain)} at ordinary rates − tax on ${usd0(v.income)} = ${usd0(federal)}`]),
        ...(niit > 0 ? [`NIIT = 3.8% × ${usd0(niit / 0.038)} above the ${usd0(threshold)} threshold = ${usd0(niit)}`] : []),
        ...(state > 0 ? [`State tax = ${pct(v.staterate)} × ${usd0(gain)} = ${usd0(state)}`] : []),
        `Total tax = ${usd0(total)}`,
      ],
      notes: ['For stocks, funds, crypto and similar assets. Home sales, collectibles (28% maximum rate) and depreciation recapture follow different rules.'],
    };
  },
  whatIf: [
    { label: 'Held 1 year or less', change: (v) => ({ ...v, held: 'short' }) },
    { label: 'Held more than 1 year', change: (v) => ({ ...v, held: 'long' }) },
    { label: 'Other income $40,000 lower', change: (v) => ({ ...v, income: Math.max(0, v.income - 40000) }) },
  ],
};

export const page: CalcPage = {
  slug: 'capital-gains-tax-calculator',
  name: 'Capital Gains Tax Calculator',
  category: 'tax-pay',
  title: 'Capital Gains Tax Calculator: 2026 & 2027 Rates',
  description:
    'Free capital gains tax calculator for stocks, funds and crypto. Compare short-term and long-term tax using 2026 and 2027 IRS rates, plus NIIT and state tax.',
  intro: 'Estimate the federal and state tax on a sale of stocks, funds or crypto, and see how much holding for more than a year would save.',
  aliases: ['stock tax', 'crypto tax', 'long term capital gains', 'short term capital gains', 'investment tax'],
  formula: 'Gain = sale price − purchase price (cost basis)\nLong-term tax = gain taxed at 0%, 15% or 20% depending on taxable income\nShort-term tax = gain taxed at your ordinary income rates',
  sections: [
    {
      heading: 'Short-term vs. long-term gains',
      html: `<p>The holding period decides the rate. Sell an asset after owning it for <strong>more than one year</strong> and the gain is long-term, taxed at 0%, 15% or 20%. Sell at one year or less and the gain is short-term, taxed at the same rates as wages, up to 37%.</p>
<p>The holding period starts the day after you buy and includes the day you sell. Waiting a few extra days to cross the one-year line can cut the tax on a gain by more than half.</p>`,
    },
    {
      heading: 'Long-term capital gains rates',
      html: `<table><thead><tr><th>Rate</th><th>Single, 2026 taxable income</th><th>Married filing jointly, 2026</th></tr></thead><tbody>
<tr><td>0%</td><td>Up to $49,450</td><td>Up to $98,900</td></tr>
<tr><td>15%</td><td>$49,450 to $545,500</td><td>$98,900 to $613,700</td></tr>
<tr><td>20%</td><td>Over $545,500</td><td>Over $613,700</td></tr>
</tbody></table>
<p>For 2027 the 15% rate starts at $51,050 (single) or $102,100 (joint), and the 20% rate at $563,200 or $633,600. The gain is stacked on top of your other taxable income, so part of one gain can fall in the 0% band and the rest in the 15% band.</p>`,
    },
    {
      heading: 'The 3.8% net investment income tax',
      html: `<p>Higher earners pay an extra 3.8% on investment income when modified adjusted gross income exceeds $200,000 (single or head of household), $250,000 (married filing jointly) or $125,000 (married filing separately). These thresholds are fixed in law and do not rise with inflation. The calculator adds this tax when your income plus the gain passes the threshold.</p>`,
    },
    {
      heading: 'Ways to reduce capital gains tax',
      html: `<ul>
<li><strong>Hold for more than a year</strong> to get long-term rates.</li>
<li><strong>Harvest losses.</strong> Losses offset gains dollar for dollar, and up to $3,000 of extra losses can offset ordinary income each year.</li>
<li><strong>Sell in a low-income year.</strong> In 2026, a single filer with taxable income under $49,450 pays 0% on long-term gains.</li>
<li><strong>Use tax-advantaged accounts.</strong> Sales inside a 401(k), IRA or HSA are not taxed when they happen.</li>
<li><strong>Donate appreciated shares</strong> to charity in place of cash; neither you nor the charity pays tax on the gain.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How much is capital gains tax on stocks?', a: 'If you held the stock more than a year, the federal rate is 0%, 15% or 20% depending on your taxable income; most people pay 15%. If you held it a year or less, the gain is taxed at your ordinary rate, from 10% to 37%. State tax may apply on top.' },
    { q: 'Is crypto taxed the same way as stocks?', a: 'Yes. The IRS treats cryptocurrency as property, so selling, trading or spending it creates a capital gain or loss taxed under the same short-term and long-term rules.' },
    { q: 'Do I pay capital gains tax when I sell my home?', a: 'Often not. You can exclude up to $250,000 of gain ($500,000 for a married couple filing jointly) on a primary home you owned and lived in for at least two of the last five years. This calculator does not apply that exclusion.' },
    { q: 'What is cost basis?', a: 'Cost basis is what you paid for the asset, including commissions and fees, adjusted for events such as stock splits and reinvested dividends. Your gain is the sale price minus the cost basis.' },
    { q: 'Can a capital gain push my wages into a higher bracket?', a: 'No. Long-term gains sit on top of ordinary income and never raise the rate on your wages. Your wages can, however, push the gain into the 15% or 20% band.' },
  ],
  related: ['income-tax-calculator', 'roi-calculator', 'investment-calculator', 'dividend-calculator', 'paycheck-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'IRS Topic No. 409: Capital gains and losses', url: 'https://www.irs.gov/taxtopics/tc409' },
    { label: 'IRS: Net investment income tax', url: 'https://www.irs.gov/individuals/net-investment-income-tax' },
  ],
};
