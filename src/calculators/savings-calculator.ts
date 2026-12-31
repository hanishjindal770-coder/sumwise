import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, plural, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const APY = data.rates.savingsApy;

export const calc: CalcLogic = {
  fields: [
    { id: 'start', label: 'Starting balance', type: 'number', default: 5000, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'monthly', label: 'Monthly deposit', type: 'number', default: 300, min: 0, max: 10000000, prefix: '$', optional: true, half: true },
    {
      id: 'apy',
      label: 'APY',
      type: 'number',
      default: APY.value,
      min: 0,
      max: 30,
      suffix: '%',
      half: true,
      help: 'The annual percentage yield your bank advertises.',
    },
    { id: 'years', label: 'Time', type: 'number', default: 5, min: 1, max: 60, suffix: 'years', half: true },
  ],
  compute(v) {
    if (v.start <= 0 && v.monthly <= 0) return { error: 'Enter a starting balance or a monthly deposit greater than zero.' };
    const months = Math.round(v.years * 12);
    // APY already includes compounding, so the monthly rate is its 12th root.
    const rm = Math.pow(1 + v.apy / 100, 1 / 12) - 1;
    let balance = v.start;
    let deposited = v.start;
    let yInt = 0;
    const yearly: { year: number; deposits: number; interest: number; deposited: number; balance: number }[] = [];
    for (let m = 1; m <= months; m++) {
      const interest = balance * rm;
      balance += interest + v.monthly;
      deposited += v.monthly;
      yInt += interest;
      if (m % 12 === 0 || m === months) {
        yearly.push({ year: Math.ceil(m / 12), deposits: v.monthly * (m % 12 === 0 ? 12 : m % 12), interest: yInt, deposited, balance });
        yInt = 0;
      }
    }
    const interest = balance - deposited;
    const g = Math.pow(1 + rm, months);
    const lowRate = data.rates.savingsApy.nationalAverageApy;
    const rmLow = Math.pow(1 + lowRate / 100, 1 / 12) - 1;
    const gLow = Math.pow(1 + rmLow, months);
    const lowBalance = v.start * gLow + (rmLow > 0 ? (v.monthly * (gLow - 1)) / rmLow : v.monthly * months);
    return {
      primary: { label: 'Balance after ' + plural(v.years, 'year'), value: usd(balance), n: balance, fmt: 'usd', sub: `${usd0(deposited)} deposited + ${usd0(interest)} interest` },
      summary: `Saving ${usd0(v.monthly)} a month at ${pct(v.apy)} APY turns ${usd0(deposited)} of deposits into ${usd0(balance)} in ${plural(v.years, 'year')}.`,
      items: [
        { label: 'Total deposited', value: usd0(deposited), hint: `${usd0(v.start)} to start + ${usd0(deposited - v.start)} added` },
        { label: 'Interest earned', value: usd(interest), tone: 'good' },
        { label: 'Interest in the final year', value: usd(yearly[yearly.length - 1].interest) },
        {
          label: `Same plan at ${pct(lowRate)} APY`,
          value: usd0(lowBalance),
          hint: `National average savings rate. ${usd0(Math.abs(balance - lowBalance))} ${balance >= lowBalance ? 'less' : 'more'} than your result`,
        },
      ],
      chart: {
        type: 'line',
        stacked: true,
        format: 'usd0',
        xLabels: ['Now', ...yearly.map((y) => `Yr ${y.year}`)],
        series: [
          { label: 'Deposits', values: [v.start, ...yearly.map((y) => y.deposited)] },
          { label: 'Interest', values: [0, ...yearly.map((y) => y.balance - y.deposited)] },
        ],
      },
      chartTitle: 'Savings growth',
      table: {
        title: 'Savings by year',
        columns: ['Year', 'Deposits', 'Interest', 'Balance'],
        rows: yearly.map((y) => [String(y.year), usd0(y.deposits), usd(y.interest), usd(y.balance)]),
      },
      steps: [
        `Monthly rate i = (1 + ${num(v.apy / 100, 5)})^(1 ÷ 12) − 1 = ${num(rm * 100, 5)}%   |   Months N = ${p2(v.years)} × 12 = ${months}`,
        `Starting balance grows to ${usd(v.start)} × (1 + i)^${months} = ${usd(v.start * g)}`,
        rm > 0
          ? `Deposits grow to ${usd(v.monthly)} × ((1 + i)^${months} − 1) ÷ i = ${usd(balance - v.start * g)}`
          : `Deposits add ${usd(v.monthly)} × ${months} = ${usd(v.monthly * months)}`,
        `Balance = ${usd(v.start * g)} + ${usd(balance - v.start * g)} = ${usd(balance)}`,
        `Interest = ${usd(balance)} − ${usd(deposited)} deposited = ${usd(interest)}`,
      ],
      notes: ['Deposits are added at the end of each month. Savings rates are variable and can change at any time. Interest is taxable income in the year it is paid.'],
    };
  },
  whatIf: [
    { label: '$100 more each month', change: (v) => ({ ...v, monthly: v.monthly + 100 }) },
    { label: 'APY 1 point lower', change: (v) => ({ ...v, apy: Math.max(v.apy - 1, 0) }) },
    { label: 'APY 1 point higher', change: (v) => ({ ...v, apy: v.apy + 1 }) },
    { label: '5 more years', change: (v) => ({ ...v, years: v.years + 5 }) },
  ],
};

function p2(n: number): string {
  return num(n, 2);
}

export const page: CalcPage = {
  slug: 'savings-calculator',
  name: 'Savings Calculator',
  category: 'investing',
  title: 'Savings Calculator: Growth with Monthly Deposits & APY',
  description:
    'See how your savings grow with a starting balance, monthly deposits and your account APY. Shows interest earned, a growth chart and a year-by-year table.',
  intro: 'Estimate what a savings account, money market account or high-yield account will be worth after regular monthly deposits at a given APY.',
  aliases: ['savings account calculator', 'high yield savings calculator', 'hysa calculator', 'savings interest calculator', 'savings growth'],
  formula:
    'Balance = S × (1 + i)^N + D × ((1 + i)^N − 1) ÷ i\n\nS = starting balance\nD = monthly deposit (end of month)\ni = (1 + APY)^(1/12) − 1, the monthly rate\nN = number of months',
  sections: [
    {
      heading: 'How to use the savings calculator',
      html: `<ol>
<li><strong>Starting balance.</strong> What is in the account today.</li>
<li><strong>Monthly deposit.</strong> The amount you add each month. An automatic transfer on payday is the simplest way to keep this steady.</li>
<li><strong>APY.</strong> The annual percentage yield shown by your bank. The default of ${pct(APY.value)} is typical of the better high-yield savings accounts as of late December 2026. The national average for all savings accounts is much lower, about ${pct(APY.nationalAverageApy)}.</li>
<li><strong>Time.</strong> How many years you will keep saving.</li>
</ol>
<p>The result shows the ending balance, how much of it is interest, and a comparison with the same plan at the national average rate.</p>`,
    },
    {
      heading: 'How the math works',
      html: `<p>APY is the return over a full year with compounding already included. Banks usually compound daily and pay interest monthly, but you do not need those details: any account with the same APY earns the same amount in a year. The calculator converts the APY to a monthly rate by taking its twelfth root, applies that rate to the balance each month, then adds your deposit.</p>
<p>Deposits are counted at the end of each month, so a deposit starts earning interest the month after it is made.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You have $5,000 saved and add $300 a month for 5 years at 4.3% APY.</p>
<ul>
<li>Monthly rate: 1.043^(1/12) − 1 = 0.35146%. Months: 60.</li>
<li>The $5,000 grows to 5,000 × 1.043^5 = <strong>$6,171.51</strong>.</li>
<li>The deposits grow to 300 × (1.043^5 − 1) ÷ 0.0035146 = <strong>$19,999.67</strong>.</li>
<li>Ending balance: <strong>$26,171.18</strong>.</li>
</ul>
<p>You deposited $23,000 in total, so the account paid $3,171.18 in interest.</p>`,
    },
    {
      heading: 'Getting more from your savings',
      html: `<ul>
<li><strong>Check the rate you are paid.</strong> Many large banks pay well under 1% on standard savings accounts while online banks pay several times more. Moving the money takes a few minutes and both are FDIC insured up to $250,000 per depositor, per bank, per ownership category.</li>
<li><strong>Rates move.</strong> A savings APY is variable. It tends to follow the Federal Reserve’s target rate, so rerun the numbers when your bank changes its rate. A <a href="/cd-calculator/">CD</a> locks a rate for a fixed term.</li>
<li><strong>Remember tax.</strong> Interest is taxed as ordinary income. Banks report it on Form 1099-INT when it reaches $10 in a year.</li>
<li><strong>Match the account to the goal.</strong> Savings accounts suit emergency funds and goals within a few years. For long-term goals, see the <a href="/investment-calculator/">investment calculator</a>.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much interest will $10,000 earn in a savings account?',
      a: 'Multiply by the APY. At 4.3% APY, $10,000 earns $430 in one year. At the 0.58% national average it earns $58.',
    },
    {
      q: 'How much will I have if I save $500 a month for 5 years?',
      a: 'You deposit $30,000. At 4.3% APY, starting from zero, the balance reaches about $33,333, of which roughly $3,333 is interest. Enter your own rate above for an exact figure.',
    },
    {
      q: 'What is the difference between APY and interest rate?',
      a: 'The interest rate is the base yearly rate. APY adds the effect of compounding within the year, so it is the figure to compare between banks. Convert one to the other with the <a href="/apy-calculator/">APY calculator</a>.',
    },
    {
      q: 'Is savings account interest taxed?',
      a: 'Yes. Interest is ordinary income for federal tax and for most state income taxes in the year it is credited, whether or not you withdraw it.',
    },
    {
      q: 'How big should an emergency fund be?',
      a: 'A common guideline is three to six months of essential expenses. If your essentials cost $3,500 a month, that is $10,500 to $21,000. Use the <a href="/savings-goal-calculator/">savings goal calculator</a> to find the monthly deposit that gets you there.',
    },
  ],
  related: ['savings-goal-calculator', 'compound-interest-calculator', 'cd-calculator', 'apy-calculator', 'investment-calculator', 'inflation-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Bankrate: Savings account rates', url: 'https://www.bankrate.com/banking/savings/rates/' },
    { label: 'FDIC: Deposit insurance', url: 'https://www.fdic.gov/resources/deposit-insurance' },
    { label: 'IRS Topic No. 403: Interest received', url: 'https://www.irs.gov/taxtopics/tc403' },
  ],
};
