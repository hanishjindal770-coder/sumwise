import type { CalcLogic, CalcPage, ResultItem, Values } from '../lib/types';
import { num, pct, plural, usd, usd0 } from '../lib/format';

/** Month-by-month projection at an effective annual return of `annualPct`. Deposits at the end of each month. */
function grow(v: Values, annualPct: number) {
  const months = Math.round(v.years * 12);
  const rm = Math.pow(1 + annualPct / 100, 1 / 12) - 1;
  let balance = v.start;
  let contributed = v.start;
  const yearly: { year: number; contributed: number; balance: number }[] = [];
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + rm) + v.monthly;
    contributed += v.monthly;
    if (m % 12 === 0 || m === months) yearly.push({ year: m / 12, contributed, balance });
  }
  return { months, rm, balance, contributed, yearly };
}

export const calc: CalcLogic = {
  fields: [
    { id: 'start', label: 'Starting amount', type: 'number', default: 10000, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'monthly', label: 'Monthly contribution', type: 'number', default: 500, min: 0, max: 10000000, prefix: '$', optional: true, half: true },
    { id: 'rate', label: 'Expected annual return', type: 'number', default: 7, min: -20, max: 40, suffix: '%', half: true, help: 'Average yearly return before fees.' },
    { id: 'years', label: 'Years invested', type: 'number', default: 25, min: 1, max: 70, suffix: 'years', half: true },
    { id: 'expense', label: 'Expense ratio', type: 'number', default: 0.1, min: 0, max: 5, suffix: '% / year', optional: true, half: true, help: 'Annual fund fee. Optional.' },
    { id: 'inflation', label: 'Inflation', type: 'number', default: 3, min: 0, max: 20, suffix: '% / year', optional: true, half: true, help: 'Used for the value in today’s dollars. Optional.' },
  ],
  compute(v) {
    if (v.start <= 0 && v.monthly <= 0) return { error: 'Enter a starting amount or a monthly contribution greater than zero.' };
    // The fee is taken from assets each year, so the net growth factor is (1 + return) × (1 − fee).
    const netPct = ((1 + v.rate / 100) * (1 - v.expense / 100) - 1) * 100;
    const p = grow(v, netPct);
    const gross = v.expense > 0 ? grow(v, v.rate) : p;
    if (!(gross.balance < 1e15)) return { error: 'The result is too large to display. Enter a lower rate, a smaller amount or fewer years.' };
    const deflator = Math.pow(1 + v.inflation / 100, p.months / 12);
    const real = p.balance / deflator;
    const gain = p.balance - p.contributed;
    const realPct = ((1 + netPct / 100) / (1 + v.inflation / 100) - 1) * 100;
    const feeCost = gross.balance - p.balance;
    const g = Math.pow(1 + p.rm, p.months);
    const items: ResultItem[] = [
      { label: 'Total contributed', value: usd0(p.contributed), hint: `${usd0(v.start)} to start + ${usd0(p.contributed - v.start)} in deposits` },
      { label: gain >= 0 ? 'Investment growth' : 'Investment loss', value: usd0(Math.abs(gain)), tone: gain >= 0 ? 'good' : 'bad' },
    ];
    if (v.inflation > 0) {
      items.push(
        { label: 'Value in today’s dollars', value: usd0(real), hint: `What ${usd0(p.balance)} buys after ${pct(v.inflation)} inflation for ${plural(v.years, 'year')}` },
        { label: 'Real return after fees and inflation', value: pct(realPct, 2) + ' a year' },
      );
    }
    if (v.expense > 0) {
      items.push(
        { label: 'Return after fees', value: pct(netPct, 3) + ' a year', hint: `${pct(v.rate, 3)} less the ${pct(v.expense, 3)} expense ratio` },
        { label: 'Cost of fees', value: usd0(feeCost), hint: `Ending value would be ${usd0(gross.balance)} with no fee`, tone: 'warn' },
      );
    }
    const steps = [
      v.expense > 0
        ? `Net annual return = (1 + ${num(v.rate / 100, 5)}) × (1 − ${num(v.expense / 100, 5)}) − 1 = ${pct(netPct, 4)}`
        : `Annual return = ${pct(v.rate, 4)} (no expense ratio entered)`,
      `Monthly rate i = (1 + ${num(netPct / 100, 6)})^(1 ÷ 12) − 1 = ${num(p.rm * 100, 5)}%   |   Months N = ${p.months}`,
      `Starting amount grows to ${usd(v.start)} × (1 + i)^${p.months} = ${usd(v.start * g)}`,
      p.rm !== 0
        ? `Contributions grow to ${usd(v.monthly)} × ((1 + i)^${p.months} − 1) ÷ i = ${usd(p.balance - v.start * g)}`
        : `Contributions add ${usd(v.monthly)} × ${p.months} = ${usd(v.monthly * p.months)}`,
      `Ending value = ${usd(v.start * g)} + ${usd(p.balance - v.start * g)} = ${usd(p.balance)}`,
    ];
    if (v.inflation > 0) steps.push(`Today’s dollars = ${usd(p.balance)} ÷ (1 + ${num(v.inflation / 100, 4)})^${num(p.months / 12, 2)} = ${usd(p.balance)} ÷ ${num(deflator, 4)} = ${usd(real)}`);
    return {
      primary: {
        label: 'Ending value',
        value: usd(p.balance),
        n: p.balance,
        fmt: 'usd',
        sub: v.inflation > 0 ? `${usd0(real)} in today’s dollars` : `After ${plural(v.years, 'year')} at ${pct(netPct, 2)} a year`,
      },
      summary:
        gain >= 0
          ? `${usd0(p.contributed)} of contributions grows to ${usd0(p.balance)} in ${plural(v.years, 'year')} if the portfolio averages ${pct(netPct, 2)} a year after fees.`
          : `At an average of ${pct(netPct, 2)} a year after fees, ${usd0(p.contributed)} of contributions would be worth ${usd0(p.balance)} in ${plural(v.years, 'year')}.`,
      items,
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...p.yearly.map((y) => `Yr ${num(y.year, 1)}`)],
        series: [
          { label: 'Ending value', values: [v.start, ...p.yearly.map((y) => y.balance)] },
          ...(v.inflation > 0 ? [{ label: 'In today’s dollars', values: [v.start, ...p.yearly.map((y) => y.balance / Math.pow(1 + v.inflation / 100, y.year))] }] : []),
          { label: 'Contributions', values: [v.start, ...p.yearly.map((y) => y.contributed)] },
        ],
      },
      chartTitle: v.inflation > 0 ? 'Nominal value, real value and contributions' : 'Value and contributions',
      table: {
        title: 'Projection by year',
        columns: ['Year', 'Contributed', 'Growth to date', 'Value', 'In today’s dollars'],
        rows: p.yearly.map((y) => [num(y.year, 1), usd0(y.contributed), usd0(y.balance - y.contributed), usd0(y.balance), usd0(y.balance / Math.pow(1 + v.inflation / 100, y.year))]),
      },
      steps,
      notes: ['This is a projection at a constant average return, not a forecast. Actual returns vary every year and investments can lose value. Taxes are not included.'],
    };
  },
  whatIf: [
    { label: 'Return 2 points lower', change: (v) => ({ ...v, rate: v.rate - 2 }) },
    { label: 'Return 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: '1% expense ratio', change: (v) => ({ ...v, expense: 1 }) },
    { label: '$200 more each month', change: (v) => ({ ...v, monthly: v.monthly + 200 }) },
  ],
};

export const page: CalcPage = {
  slug: 'investment-calculator',
  name: 'Investment Calculator',
  category: 'investing',
  title: 'Investment Calculator: Growth After Fees and Inflation',
  description:
    'Project how an investment grows with monthly contributions. See the ending value, the effect of the expense ratio, and what it is worth in today’s dollars.',
  intro: 'Project the future value of an investment with regular contributions, then see what fund fees cost and what the total buys after inflation.',
  aliases: ['investment growth calculator', 'investment return calculator', 'stock market calculator', 'index fund calculator', 'real return calculator', 'expense ratio calculator'],
  formula:
    'Net return = (1 + return) × (1 − expense ratio) − 1\nEnding value = S × (1 + i)^N + C × ((1 + i)^N − 1) ÷ i\nReal value = Ending value ÷ (1 + inflation)^years\n\nS = starting amount\nC = monthly contribution\ni = (1 + net return)^(1/12) − 1\nN = months',
  sections: [
    {
      heading: 'How to use the investment calculator',
      html: `<ol>
<li><strong>Starting amount and monthly contribution.</strong> What you have invested now and what you will add each month.</li>
<li><strong>Expected annual return.</strong> The average yearly return you assume before fees. This is an assumption, not a promise. A stock-heavy portfolio has historically returned more than bonds or cash over long periods, with much larger swings along the way. Try a lower figure as well as your base case.</li>
<li><strong>Expense ratio.</strong> The yearly fee charged by a mutual fund or ETF, shown in its prospectus. Broad index funds often charge under 0.1%. Actively managed funds commonly charge 0.5% to 1% or more.</li>
<li><strong>Inflation.</strong> The yearly rise in prices you expect. The Federal Reserve targets 2% over the long run. CPI inflation was 3.7% for the 12 months ending November 2026.</li>
</ol>`,
    },
    {
      heading: 'Nominal and real value',
      html: `<p>The <strong>ending value</strong> is in future dollars: the number your statement would show. The <strong>value in today’s dollars</strong> divides that by the rise in prices, so you can compare it with what things cost now. Both are correct. The real figure is the one to use when asking whether the money will be enough.</p>
<p>The real return is not simply the return minus inflation. It is (1 + return) ÷ (1 + inflation) − 1. A 6.893% return with 3% inflation is a 3.78% real return.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You invest $10,000, add $500 a month for 25 years, and assume a 7% average return in a fund with a 0.1% expense ratio. Inflation averages 3%.</p>
<ul>
<li>Net return: 1.07 × 0.999 − 1 = 6.893%. Monthly rate: 0.5570%.</li>
<li>Ending value: <strong>$438,313.30</strong> on $160,000 of contributions.</li>
<li>In today’s dollars: 438,313.30 ÷ 1.03^25 = <strong>$209,341</strong>.</li>
<li>With no fee the ending value would be $445,795, so the 0.1% fee costs about $7,482 over 25 years.</li>
</ul>
<p>Raise the expense ratio to 1% and the ending value drops to about $377,000. A fee that looks small each year takes a large share of the growth over decades because the money paid in fees never compounds for you.</p>`,
    },
    {
      heading: 'Choosing a return assumption',
      html: `<ul>
<li><strong>Be conservative.</strong> Nobody knows future returns. Planning with a lower number and being pleasantly surprised is safer than the reverse.</li>
<li><strong>Averages hide the path.</strong> A 7% average can include years of −30% and +25%. The order of those years matters most when you are close to needing the money.</li>
<li><strong>Match the mix.</strong> A portfolio holding bonds and cash should use a lower expected return than one holding only stocks.</li>
<li><strong>Taxes reduce returns in taxable accounts.</strong> Accounts such as a <a href="/401k-calculator/">401(k)</a> or <a href="/roth-ira-calculator/">Roth IRA</a> defer or remove that tax.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much will $10,000 be worth in 20 years?',
      a: 'It depends on the return. With no further contributions, $10,000 grows to about $26,533 at 5%, $38,697 at 7% and $67,275 at 10% a year. These are projections at a constant rate, not guarantees.',
    },
    {
      q: 'What is a realistic rate of return to use?',
      a: 'There is no single right number. Many planners use 5% to 7% a year for a diversified stock-heavy portfolio and less for a balanced one. Run the calculator with a low, middle and high figure and plan around the low one.',
    },
    {
      q: 'How much does a 1% fee cost over time?',
      a: 'With the default inputs ($10,000 plus $500 a month for 25 years at 7%), a 1% expense ratio leaves about $377,000 compared with about $446,000 with no fee. That is roughly $69,000, or 15% of the no-fee ending value.',
    },
    {
      q: 'What is the difference between nominal and real return?',
      a: 'Nominal return is the growth in dollars. Real return removes inflation: (1 + nominal) ÷ (1 + inflation) − 1. A 7% nominal return with 3% inflation is a 3.88% real return.',
    },
    {
      q: 'Does this calculator include taxes?',
      a: 'No. In a taxable brokerage account, dividends and realized gains are taxed along the way. Estimate the tax on a sale with the <a href="/capital-gains-tax-calculator/">capital gains tax calculator</a>.',
    },
  ],
  related: ['compound-interest-calculator', 'retirement-calculator', '401k-calculator', 'roth-ira-calculator', 'roi-calculator', 'inflation-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Investor.gov (SEC): How fees and expenses affect your investment portfolio', url: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/how-fees-expenses-affect' },
    { label: 'Bureau of Labor Statistics: Consumer Price Index', url: 'https://www.bls.gov/cpi/' },
  ],
};
