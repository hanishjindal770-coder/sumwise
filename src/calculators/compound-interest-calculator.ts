import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, pct, plural, usd, usd0 } from '../lib/format';

const FREQ: Record<string, { n: number; label: string }> = {
  '1': { n: 1, label: 'annually' },
  '2': { n: 2, label: 'semiannually' },
  '4': { n: 4, label: 'quarterly' },
  '12': { n: 12, label: 'monthly' },
  '365': { n: 365, label: 'daily' },
};

/** Month-by-month growth. Interest compounds `n` times a year; deposits are monthly. */
function project(v: Values) {
  const n = FREQ[v.compound]?.n ?? 12;
  const months = Math.round(v.years * 12);
  // Monthly growth factor that is equivalent to compounding n times a year.
  const rm = Math.pow(1 + v.rate / 100 / n, n / 12) - 1;
  const atStart = v.timing === 'start';
  let balance = v.principal;
  let contributed = v.principal;
  const yearly: { year: number; deposits: number; interest: number; contributed: number; balance: number }[] = [];
  let yDep = 0;
  let yInt = 0;
  for (let m = 1; m <= months; m++) {
    if (atStart) balance += v.monthly;
    const interest = balance * rm;
    balance += interest;
    if (!atStart) balance += v.monthly;
    contributed += v.monthly;
    yDep += v.monthly;
    yInt += interest;
    if (m % 12 === 0 || m === months) {
      yearly.push({ year: Math.ceil(m / 12), deposits: yDep, interest: yInt, contributed, balance });
      yDep = 0;
      yInt = 0;
    }
  }
  return { n, months, rm, balance, contributed, interest: balance - contributed, yearly };
}

export const calc: CalcLogic = {
  fields: [
    { id: 'principal', label: 'Starting amount', type: 'number', default: 10000, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'monthly', label: 'Monthly contribution', type: 'number', default: 500, min: 0, max: 10000000, prefix: '$', optional: true, half: true },
    { id: 'rate', label: 'Annual interest rate', type: 'number', default: 7, min: 0, max: 50, suffix: '%', half: true },
    { id: 'years', label: 'Time', type: 'number', default: 20, min: 1, max: 80, suffix: 'years', half: true },
    {
      id: 'compound',
      label: 'Compounding',
      type: 'select',
      default: '12',
      half: true,
      options: [
        { value: '1', label: 'Annually' },
        { value: '2', label: 'Semiannually' },
        { value: '4', label: 'Quarterly' },
        { value: '12', label: 'Monthly' },
        { value: '365', label: 'Daily' },
      ],
    },
    {
      id: 'timing',
      label: 'Contributions made',
      type: 'select',
      segmented: true,
      default: 'end',
      half: true,
      options: [
        { value: 'end', label: 'End of month' },
        { value: 'start', label: 'Start of month' },
      ],
    },
  ],
  compute(v) {
    if (v.principal <= 0 && v.monthly <= 0) return { error: 'Enter a starting amount or a monthly contribution greater than zero.' };
    const p = project(v);
    if (!(p.balance < 1e15)) return { error: 'The result is too large to display. Enter a lower rate, a smaller amount or fewer years.' };
    const r = v.rate / 100;
    const apy = (Math.pow(1 + r / p.n, p.n) - 1) * 100;
    const growthFactor = Math.pow(1 + p.rm, p.months);
    const fvPrincipal = v.principal * growthFactor;
    const fvDeposits = p.balance - fvPrincipal;
    const freq = FREQ[v.compound].label;
    const steps = [
      `Effective annual rate = (1 + ${num(v.rate, 3)}% ÷ ${p.n})^${p.n} − 1 = ${pct(apy, 3)}`,
      `Monthly growth rate i = (1 + ${num(r, 5)} ÷ ${p.n})^(${p.n} ÷ 12) − 1 = ${num(p.rm * 100, 5)}%   |   Months N = ${num(v.years, 2)} × 12 = ${p.months}`,
      `Starting amount grows to ${usd(v.principal)} × (1 + i)^${p.months} = ${usd(v.principal)} × ${num(growthFactor, 5)} = ${usd(fvPrincipal)}`,
    ];
    if (v.monthly > 0) {
      steps.push(
        p.rm > 0
          ? `Contributions grow to ${usd(v.monthly)} × ((1 + i)^${p.months} − 1) ÷ i${v.timing === 'start' ? ' × (1 + i)' : ''} = ${usd(fvDeposits)}`
          : `Contributions add ${usd(v.monthly)} × ${p.months} = ${usd(fvDeposits)}`,
      );
    }
    steps.push(`Future value = ${usd(fvPrincipal)} + ${usd(fvDeposits)} = ${usd(p.balance)}`, `Interest earned = ${usd(p.balance)} − ${usd(p.contributed)} contributed = ${usd(p.interest)}`);
    return {
      primary: { label: 'Future value', value: usd(p.balance), n: p.balance, fmt: 'usd', sub: `After ${plural(v.years, 'year')} at ${pct(v.rate, 3)} compounded ${freq}` },
      summary: `You put in ${usd0(p.contributed)} and interest adds ${usd0(p.interest)}, so ${pct((p.interest / p.balance) * 100, 1)} of the final balance is growth.`,
      items: [
        { label: 'Total contributed', value: usd0(p.contributed), hint: `${usd0(v.principal)} to start + ${usd0(p.contributed - v.principal)} in deposits` },
        { label: 'Interest earned', value: usd0(p.interest), tone: 'good' },
        { label: 'Effective annual rate (APY)', value: pct(apy, 3), hint: `${pct(v.rate, 3)} compounded ${freq}` },
        { label: 'Growth multiple', value: `${num(p.balance / p.contributed, 2)}×`, hint: 'Final balance ÷ money you put in' },
      ],
      chart: {
        type: 'line',
        stacked: true,
        format: 'usd0',
        xLabels: ['Now', ...p.yearly.map((y) => `Yr ${y.year}`)],
        series: [
          { label: 'Contributions', values: [v.principal, ...p.yearly.map((y) => y.contributed)] },
          { label: 'Interest', values: [0, ...p.yearly.map((y) => y.balance - y.contributed)] },
        ],
      },
      chartTitle: 'Contributions and interest over time',
      table: {
        title: 'Year-by-year growth',
        columns: ['Year', 'Deposits', 'Interest', 'Total contributed', 'Balance'],
        rows: p.yearly.map((y) => [String(y.year), usd0(y.deposits), usd0(y.interest), usd0(y.contributed), usd0(y.balance)]),
      },
      steps,
      notes: ['The rate is held constant. Real investment returns vary from year to year, and taxes, fees and inflation are not included.'],
    };
  },
  whatIf: [
    { label: 'Rate 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: '$100 more each month', change: (v) => ({ ...v, monthly: v.monthly + 100 }) },
    { label: '5 more years', change: (v) => ({ ...v, years: v.years + 5 }) },
  ],
};

export const page: CalcPage = {
  slug: 'compound-interest-calculator',
  name: 'Compound Interest Calculator',
  category: 'investing',
  title: 'Compound Interest Calculator with Monthly Contributions',
  description:
    'Free compound interest calculator. Enter a starting amount, monthly contribution, rate and years to see the future value, interest earned and a year-by-year table.',
  intro: 'See how a starting amount and regular monthly contributions grow when interest earns interest, with daily, monthly, quarterly or annual compounding.',
  popular: true,
  aliases: ['compounding calculator', 'compound growth', 'interest on interest', 'daily compound interest', 'monthly compound interest'],
  formula:
    'A = P × (1 + r ÷ n)^(n × t)  +  PMT × ((1 + i)^N − 1) ÷ i\n\nA = future value\nP = starting amount\nr = annual rate (as a decimal)\nn = compounding periods per year\nt = years\nPMT = monthly contribution\ni = (1 + r ÷ n)^(n ÷ 12) − 1, the equivalent monthly rate\nN = number of months',
  sections: [
    {
      heading: 'How to use the compound interest calculator',
      html: `<ol>
<li><strong>Starting amount.</strong> What you have today. Enter 0 if you are starting from nothing.</li>
<li><strong>Monthly contribution.</strong> What you will add each month. Leave it at 0 to see a single lump sum grow.</li>
<li><strong>Rate and time.</strong> The yearly interest rate or expected return, and how many years the money stays invested.</li>
<li><strong>Compounding.</strong> How often interest is added to the balance. Savings accounts usually compound daily or monthly. For investments, annual compounding of an average yearly return is the usual convention.</li>
</ol>
<p>The chart splits the balance into money you put in and interest. The table shows every year, so you can see the point where yearly interest passes yearly deposits.</p>`,
    },
    {
      heading: 'How compound interest works',
      html: `<p>With simple interest you earn interest only on the original amount. With compound interest, each interest payment is added to the balance and earns interest itself. The effect is small at first and large later, because growth is a percentage of an ever larger balance.</p>
<p>$10,000 at 7% simple interest earns $700 every year, or $14,000 over 20 years. The same $10,000 compounded monthly at 7% earns $30,387 over 20 years. No extra money was added; the difference is interest on earlier interest.</p>
<p>When contributions are monthly but interest compounds on a different schedule, the calculator converts the rate to an equivalent monthly rate so both line up. That is the <em>i</em> in the formula above.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Start with $10,000, add $500 at the end of every month, and earn 7% compounded monthly for 20 years.</p>
<ul>
<li>Monthly rate: 7% ÷ 12 = 0.5833%. Number of months: 240.</li>
<li>The $10,000 grows to $10,000 × 1.005833^240 = <strong>$40,387.39</strong>.</li>
<li>The $500 deposits grow to $500 × (1.005833^240 − 1) ÷ 0.005833 = <strong>$260,463.33</strong>.</li>
<li>Future value: <strong>$300,850.72</strong>.</li>
</ul>
<p>You contributed $130,000 in total ($10,000 plus 240 deposits of $500). The other $170,851 is interest, more than half of the final balance.</p>`,
    },
    {
      heading: 'How much compounding frequency matters',
      html: `<p>More frequent compounding raises the effective annual rate, but the gain shrinks quickly. At a 7% nominal rate:</p>
<table>
<tr><th>Compounding</th><th>Effective annual rate</th></tr>
<tr><td>Annually</td><td>7.000%</td></tr>
<tr><td>Quarterly</td><td>7.186%</td></tr>
<tr><td>Monthly</td><td>7.229%</td></tr>
<tr><td>Daily</td><td>7.250%</td></tr>
</table>
<p>The rate, the time and the amount you add matter far more than the compounding schedule. Starting five years earlier usually beats any difference between monthly and daily compounding.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is the compound interest formula?',
      a: 'A = P × (1 + r ÷ n)^(n × t), where P is the starting amount, r the annual rate as a decimal, n the number of compounding periods per year and t the number of years. $5,000 at 6% compounded monthly for 10 years is 5,000 × 1.005^120 = $9,096.98.',
    },
    {
      q: 'How long does it take money to double with compound interest?',
      a: 'Divide 72 by the annual rate for a close estimate. At 7% money doubles in about 10.3 years, and at 4% in about 18 years. The <a href="/rule-of-72-calculator/">rule of 72 calculator</a> gives the exact figure.',
    },
    {
      q: 'What is the difference between APR and APY?',
      a: 'APR is the stated yearly rate without compounding. APY includes compounding, so it is the rate you actually earn over a year. A 7% rate compounded monthly is a 7.229% APY. Convert between them with the <a href="/apy-calculator/">APY calculator</a>.',
    },
    {
      q: 'Is compound interest calculated daily or monthly?',
      a: 'It depends on the account. Most US savings accounts and CDs compound daily and credit the interest monthly. Bonds typically pay twice a year. The account disclosure states the schedule, and the APY already reflects it.',
    },
    {
      q: 'Does this calculator account for inflation or taxes?',
      a: 'No. The result is in future dollars before tax. To see the value in today’s dollars, use the <a href="/investment-calculator/">investment calculator</a>, which has an inflation adjustment.',
    },
  ],
  related: ['savings-calculator', 'investment-calculator', 'simple-interest-calculator', 'apy-calculator', 'rule-of-72-calculator', 'future-value-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Investor.gov (SEC): Compound interest', url: 'https://www.investor.gov/additional-resources/information/youth/teachers-classroom-resources/what-compound-interest' }],
};
