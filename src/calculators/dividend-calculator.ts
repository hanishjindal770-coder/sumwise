import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { num, pct, plural, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    {
      id: 'basis',
      label: 'Position entered as',
      type: 'select',
      segmented: true,
      half: true,
      default: 'amount',
      options: [
        { value: 'amount', label: 'Amount invested' },
        { value: 'shares', label: 'Number of shares' },
      ],
    },
    { id: 'amount', label: 'Amount invested', type: 'number', default: 10000, min: 0.01, max: 1000000000000, prefix: '$', half: true, showIf: { basis: 'amount' } },
    { id: 'shares', label: 'Shares owned', type: 'number', default: 200, min: 0.0001, max: 1000000000, half: true, showIf: { basis: 'shares' } },
    { id: 'price', label: 'Share price', type: 'number', default: 50, min: 0.01, max: 10000000, prefix: '$', half: true },
    {
      id: 'divtype',
      label: 'Dividend entered as',
      type: 'select',
      segmented: true,
      half: true,
      default: 'yield',
      options: [
        { value: 'yield', label: 'Dividend yield' },
        { value: 'dps', label: 'Dollars per share' },
      ],
    },
    { id: 'yield', label: 'Dividend yield', type: 'number', default: 3, min: 0, max: 100, suffix: '% / year', half: true, showIf: { divtype: 'yield' } },
    { id: 'dps', label: 'Annual dividend per share', type: 'number', default: 1.5, min: 0, max: 1000000, prefix: '$', half: true, showIf: { divtype: 'dps' }, help: 'A quarterly dividend × 4.' },
    { id: 'growth', label: 'Dividend growth', type: 'number', default: 5, min: -50, max: 50, suffix: '% / year', optional: true, half: true },
    { id: 'pricegrowth', label: 'Share price growth', type: 'number', default: 4, min: -50, max: 50, suffix: '% / year', optional: true, half: true },
    { id: 'years', label: 'Years', type: 'number', default: 10, min: 1, max: 60, suffix: 'years', half: true },
    { id: 'tax', label: 'Tax rate on dividends', type: 'number', default: 0, min: 0, max: 60, suffix: '%', optional: true, half: true, help: 'Optional. Use 0 for an IRA or 401(k).' },
    {
      id: 'drip',
      label: 'Reinvest dividends (DRIP)',
      type: 'select',
      segmented: true,
      default: 'yes',
      options: [
        { value: 'yes', label: 'Yes, buy more shares' },
        { value: 'no', label: 'No, take the cash' },
      ],
    },
  ],
  compute(v) {
    const shares0 = v.basis === 'shares' ? v.shares : v.amount / v.price;
    const invested = shares0 * v.price;
    const dps0 = v.divtype === 'dps' ? v.dps : (v.price * v.yield) / 100;
    if (!(shares0 > 0)) return { error: 'Enter an amount invested or a number of shares greater than zero.' };
    const yield0 = (dps0 / v.price) * 100;
    const years = Math.round(v.years);
    const g = v.growth / 100;
    const pg = v.pricegrowth / 100;
    const keep = 1 - v.tax / 100;
    const drip = v.drip !== 'no';

    let shares = shares0;
    let cumulative = 0; // after tax
    let taxPaid = 0;
    const rows: { year: number; shares: number; dps: number; income: number; net: number; cumulative: number; price: number; value: number }[] = [];
    for (let y = 1; y <= years; y++) {
      const dps = dps0 * Math.pow(1 + g, y - 1);
      const price = v.price * Math.pow(1 + pg, y);
      const income = shares * dps;
      const net = income * keep;
      taxPaid += income - net;
      cumulative += net;
      const held = shares;
      if (drip) shares += net / price; // reinvested at the year-end price
      rows.push({ year: y, shares: held, dps, income, net, cumulative, price, value: shares * price });
    }
    if (!(shares * rows[rows.length - 1].price < 1e15) || !(cumulative + taxPaid < 1e15)) return { error: 'The result is too large to display. Enter a lower rate, a smaller amount or fewer years.' };
    const first = rows[0];
    const last = rows[rows.length - 1];
    const endValue = last.value;
    const yoc = (last.income / invested) * 100;

    const items: ResultItem[] = [
      { label: 'Per month', value: usd(first.income / 12), hint: 'Year-one income ÷ 12' },
      { label: 'Per quarter', value: usd(first.income / 4), hint: 'Most US companies pay quarterly' },
      { label: 'Dividend yield', value: pct(yield0, 2), hint: `${usd(dps0)} per share ÷ ${usd(v.price)} price` },
      { label: `Income in year ${years}`, value: usd(last.income), tone: last.income >= first.income ? 'good' : 'warn', hint: `${num(last.shares, 2)} shares × ${usd(last.dps)}` },
      { label: `Total dividends over ${plural(years, 'year')}`, value: usd0(cumulative + taxPaid), hint: v.tax > 0 ? `${usd0(cumulative)} after ${usd0(taxPaid)} tax` : drip ? 'All reinvested' : 'Taken as cash' },
      { label: `Yield on cost in year ${years}`, value: pct(yoc, 2), hint: `Year-${years} income ÷ ${usd0(invested)} invested` },
      { label: `Position value after ${plural(years, 'year')}`, value: usd0(endValue), hint: `${num(shares, 2)} shares at ${usd(last.price)}${drip ? '' : `, plus ${usd0(cumulative)} cash collected`}` },
    ];

    return {
      primary: { label: 'Annual dividend income', value: usd(first.income), n: first.income, fmt: 'usd', sub: `Year one: ${num(shares0, 4)} shares × ${usd(dps0)} per share` },
      summary: drip
        ? `${usd0(invested)} at a ${pct(yield0, 2)} yield pays ${usd(first.income)} in the first year. With dividends reinvested, income reaches ${usd(last.income)} a year by year ${years}.`
        : `${usd0(invested)} at a ${pct(yield0, 2)} yield pays ${usd(first.income)} in the first year. Without reinvesting, income reaches ${usd(last.income)} a year by year ${years} and you collect ${usd0(cumulative)} in cash.`,
      items,
      chart:
        years >= 2
          ? {
              type: 'line',
              format: 'usd',
              xLabels: rows.map((r) => `Yr ${r.year}`),
              series: [{ label: 'Annual dividend income', values: rows.map((r) => r.income) }],
            }
          : undefined,
      chartTitle: 'Dividend income by year',
      table: {
        title: 'Dividend income schedule',
        columns: ['Year', 'Shares', 'Dividend / share', 'Annual income', v.tax > 0 ? 'Cumulative (after tax)' : 'Cumulative', 'Year-end value'],
        rows: rows.map((r) => [String(r.year), num(r.shares, 2), usd(r.dps), usd(r.income), usd0(r.cumulative), usd0(r.value)]),
        note: drip
          ? `Each year’s dividends${v.tax > 0 ? ', after tax,' : ''} buy more shares at the year-end price. "Shares" is the number held when that year’s dividends are paid.`
          : 'Dividends are taken as cash, so the share count stays the same. Year-end value is the shares only.',
      },
      steps: [
        v.basis === 'shares' ? `Position = ${num(shares0, 4)} shares × ${usd(v.price)} = ${usd(invested)}` : `Shares = ${usd(v.amount)} ÷ ${usd(v.price)} = ${num(shares0, 4)}`,
        v.divtype === 'dps' ? `Dividend yield = ${usd(dps0)} ÷ ${usd(v.price)} = ${pct(yield0, 2)}` : `Dividend per share = ${usd(v.price)} × ${pct(v.yield, 3)} = ${usd(dps0)}`,
        `Year-one income = ${num(shares0, 4)} shares × ${usd(dps0)} = ${usd(first.income)}`,
        ...(years >= 2
          ? [
              drip
                ? `Reinvested: ${usd(first.net)} ÷ ${usd(first.price)} year-end price = ${num(first.net / first.price, 4)} new shares, so year two starts with ${num(rows[1].shares, 4)}`
                : `No reinvestment: the share count stays at ${num(shares0, 4)}`,
              `Year-two income = ${num(rows[1].shares, 4)} shares × ${usd(dps0)} × ${num(1 + g, 4)} = ${usd(rows[1].income)}`,
            ]
          : []),
        `Year-${years} income = ${num(last.shares, 2)} shares × ${usd(last.dps)} = ${usd(last.income)}`,
      ],
      notes: ['Dividends are not guaranteed. Companies can cut or suspend them, and share prices can fall. Growth rates here are assumptions held constant.'],
    };
  },
  whatIf: [
    { label: 'Position twice as large', change: (v) => ({ ...v, amount: v.amount * 2, shares: v.shares * 2 }) },
    { label: 'Dividend 25% higher', change: (v) => ({ ...v, yield: v.yield * 1.25, dps: v.dps * 1.25 }) },
    { label: 'Dividend cut by half', change: (v) => ({ ...v, yield: v.yield / 2, dps: v.dps / 2 }) },
  ],
};

export const page: CalcPage = {
  slug: 'dividend-calculator',
  name: 'Dividend Calculator',
  category: 'investing',
  title: 'Dividend Calculator: Income, Yield & DRIP Growth',
  description:
    'Calculate dividend income from shares or an amount invested. See monthly and yearly payouts, yield on cost, and how reinvesting (DRIP) grows income over time.',
  intro: 'Estimate the dividend income from a stock or fund, and see how dividend growth and reinvestment change that income year by year.',
  aliases: ['dividend income calculator', 'drip calculator', 'dividend reinvestment calculator', 'dividend yield calculator', 'yield on cost', 'stock dividend calculator'],
  formula:
    'Annual income = Shares × Annual dividend per share\nDividend yield = Annual dividend per share ÷ Share price × 100\n\nEach year:\n  Dividend per share = previous × (1 + dividend growth)\n  With DRIP: new shares = after-tax dividends ÷ share price\n\nYield on cost = Annual income ÷ Original amount invested × 100',
  sections: [
    {
      heading: 'How to use the dividend calculator',
      html: `<ol>
<li><strong>Your position.</strong> Enter either the dollars invested or the number of shares, plus the share price.</li>
<li><strong>The dividend.</strong> Enter the dividend yield, or the yearly dividend in dollars per share. For a stock that pays quarterly, multiply the quarterly dividend by four.</li>
<li><strong>Growth rates.</strong> Dividend growth is the yearly increase in the payout per share. Share price growth affects how many shares each reinvested dividend buys. Both are assumptions. Enter 0 to keep them flat.</li>
<li><strong>Tax rate.</strong> Optional. In a taxable account, dividends are taxed in the year they are paid even when reinvested.</li>
<li><strong>DRIP.</strong> Choose whether dividends buy more shares or are taken as cash.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You invest $10,000 in a stock priced at $50 with a 3% dividend yield.</p>
<ul>
<li>Shares = 10,000 ÷ 50 = 200</li>
<li>Dividend per share = 50 × 3% = $1.50 a year</li>
<li>Year-one income = 200 × 1.50 = <strong>$300</strong>, or $25 a month</li>
</ul>
<p>Now assume the dividend grows 5% a year, the share price grows 4% a year, and you reinvest. The first year’s $300 buys 5.77 shares at the year-end price of $52. In year two, 205.77 shares each pay $1.575, for $324.09.</p>
<p>By year 10 you hold about 261 shares paying $2.33 each: <strong>$607.14 a year</strong>, a 6.07% yield on your original $10,000. Without reinvesting, year-10 income would be $465.40. The difference comes entirely from the extra shares.</p>`,
    },
    {
      heading: 'Dividend terms',
      html: `<ul>
<li><strong>Dividend yield.</strong> The yearly dividend divided by the current share price. It moves whenever the price moves. A very high yield can be a warning that the market expects a cut.</li>
<li><strong>Yield on cost.</strong> The current yearly dividend divided by what you originally paid. It rises as the dividend grows, and shows what your original dollars now earn.</li>
<li><strong>Payout ratio.</strong> The share of a company’s earnings paid out as dividends. A ratio near or above 100% leaves little room to maintain the payout.</li>
<li><strong>Ex-dividend date.</strong> You must own the shares before this date to receive the next payment.</li>
<li><strong>DRIP.</strong> A dividend reinvestment plan automatically uses each payout to buy more shares, usually including fractional shares, without commission.</li>
</ul>`,
    },
    {
      heading: 'How dividends are taxed',
      html: `<p>In a taxable brokerage account, dividends are taxed in the year you receive them, whether or not you reinvest.</p>
<ul>
<li><strong>Qualified dividends</strong> are taxed at the long-term capital gains rates of 0%, 15% or 20%, depending on your taxable income. Most dividends from US companies qualify if you have held the shares for more than 60 days around the ex-dividend date.</li>
<li><strong>Ordinary (nonqualified) dividends</strong>, including most REIT payouts, are taxed at your regular income tax rate.</li>
<li>Higher earners may also owe the 3.8% net investment income tax.</li>
</ul>
<p>Inside a traditional IRA, Roth IRA or 401(k), dividends are not taxed as they are paid. Reinvested dividends add to your cost basis, which lowers the taxable gain when you sell. Estimate that with the <a href="/capital-gains-tax-calculator/">capital gains tax calculator</a>.</p>`,
    },
  ],
  faqs: [
    {
      q: 'How do I calculate dividend income?',
      a: 'Multiply the number of shares by the annual dividend per share. 200 shares paying $1.50 a year produce $300. From a yield, multiply the amount invested by the yield: $10,000 × 3% = $300.',
    },
    {
      q: 'How much do I need to invest to earn $1,000 a month in dividends?',
      a: 'Divide the yearly income by the yield. $12,000 a year at a 3% yield needs $400,000 invested. At 4% it is $300,000, and at 5% it is $240,000.',
    },
    {
      q: 'What is a DRIP?',
      a: 'A dividend reinvestment plan. Each dividend automatically buys more shares, which then pay their own dividends. Most US brokers offer it at no charge on stocks and ETFs.',
    },
    {
      q: 'What is a good dividend yield?',
      a: 'There is no single answer. Broad US stock index funds have typically yielded between 1% and 2% in recent years, and established dividend-focused companies often pay 2% to 5%. Yields far above that deserve a close look at whether the payout is sustainable.',
    },
    {
      q: 'Are reinvested dividends taxed?',
      a: 'Yes, in a taxable account. Reinvested dividends are taxed the same as dividends taken in cash. In an IRA or 401(k) they are not taxed when paid.',
    },
    {
      q: 'What is the difference between dividend yield and yield on cost?',
      a: 'Dividend yield uses today’s share price. Yield on cost uses the price you paid. If you bought at $50 and the dividend has grown from $1.50 to $2.33, your yield on cost is 4.65% even if the current yield is still 3%.',
    },
  ],
  related: ['investment-calculator', 'compound-interest-calculator', 'roi-calculator', 'capital-gains-tax-calculator', 'retirement-calculator', 'roth-ira-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'IRS Topic No. 404: Dividends', url: 'https://www.irs.gov/taxtopics/tc404' },
    { label: 'Investor.gov (SEC): Dividend reinvestment plans', url: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/dividend-reinvestment-plans-drips' },
    { label: 'IRS Topic No. 559: Net investment income tax', url: 'https://www.irs.gov/taxtopics/tc559' },
  ],
};
