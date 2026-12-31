import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd } from '../lib/format';

const FREQ: { value: string; label: string; n: number; word: string }[] = [
  { value: '365', label: 'Daily', n: 365, word: 'daily' },
  { value: '52', label: 'Weekly', n: 52, word: 'weekly' },
  { value: '12', label: 'Monthly', n: 12, word: 'monthly' },
  { value: '4', label: 'Quarterly', n: 4, word: 'quarterly' },
  { value: '2', label: 'Semiannually', n: 2, word: 'semiannually' },
  { value: '1', label: 'Annually', n: 1, word: 'annually' },
  { value: 'cont', label: 'Continuously', n: 0, word: 'continuously' },
];

/** APY (as a fraction) from a nominal rate; n = 0 means continuous compounding. */
function toApy(r: number, n: number): number {
  return n === 0 ? Math.exp(r) - 1 : Math.pow(1 + r / n, n) - 1;
}

/** Nominal rate (as a fraction) from an APY. */
function toApr(apy: number, n: number): number {
  return n === 0 ? Math.log(1 + apy) : n * (Math.pow(1 + apy, 1 / n) - 1);
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Convert',
      type: 'select',
      segmented: true,
      default: 'toapy',
      options: [
        { value: 'toapy', label: 'Interest rate (APR) → APY' },
        { value: 'toapr', label: 'APY → interest rate (APR)' },
      ],
    },
    { id: 'rate', label: 'Rate', type: 'number', default: 4.25, min: 0, max: 1000, suffix: '%', half: true },
    { id: 'compound', label: 'Compounding', type: 'select', default: '365', half: true, options: FREQ.map((f) => ({ value: f.value, label: f.label })) },
    { id: 'balance', label: 'Balance', type: 'number', default: 10000, min: 0, max: 1000000000000, prefix: '$', optional: true, help: 'Optional. Shows the interest earned or charged in one year.' },
  ],
  compute(v) {
    const f = FREQ.find((x) => x.value === v.compound) ?? FREQ[0];
    const toApyMode = v.mode !== 'toapr';
    const apr = toApyMode ? v.rate / 100 : toApr(v.rate / 100, f.n);
    const apy = toApyMode ? toApy(v.rate / 100, f.n) : v.rate / 100;
    const out = toApyMode ? apy : apr;
    const diff = (apy - apr) * 100;
    const perPeriod = f.n > 0 ? apr / f.n : 0;
    const steps = toApyMode
      ? f.n === 0
        ? [`APY = e^r − 1 = e^${num(apr, 6)} − 1 = ${num(Math.exp(apr), 6)} − 1 = ${pct(apy * 100, 4)}`]
        : [
            `Rate per period = ${pct(v.rate, 4)} ÷ ${f.n} = ${num(perPeriod * 100, 6)}%`,
            `APY = (1 + r ÷ n)^n − 1 = (1 + ${num(apr, 6)} ÷ ${f.n})^${f.n} − 1 = ${num(1 + apy, 6)} − 1 = ${pct(apy * 100, 4)}`,
          ]
      : f.n === 0
        ? [`APR = ln(1 + APY) = ln(${num(1 + apy, 6)}) = ${pct(apr * 100, 4)}`]
        : [
            `Growth per period = (1 + APY)^(1 ÷ n) = ${num(1 + apy, 6)}^(1 ÷ ${f.n}) = ${num(Math.pow(1 + apy, 1 / f.n), 8)}`,
            `APR = n × ((1 + APY)^(1 ÷ n) − 1) = ${f.n} × ${num(Math.pow(1 + apy, 1 / f.n) - 1, 8)} = ${pct(apr * 100, 4)}`,
          ];
    if (v.balance > 0) steps.push(`Interest in one year = ${usd(v.balance)} × ${num(apy, 6)} = ${usd(v.balance * apy)}`);
    return {
      primary: {
        label: toApyMode ? 'APY' : 'Interest rate (APR)',
        value: pct(out * 100, 3),
        n: out * 100,
        fmt: 'pct',
        sub: toApyMode ? `${pct(v.rate, 3)} compounded ${f.word}` : `Compounded ${f.word}, this gives a ${pct(v.rate, 3)} APY`,
      },
      summary: `A ${pct(apr * 100, 3)} interest rate compounded ${f.word} is the same as a ${pct(apy * 100, 3)} APY, which is ${num(diff, 3)} percentage points above the stated rate.`,
      items: [
        { label: 'Interest rate (APR)', value: pct(apr * 100, 4) },
        { label: 'APY', value: pct(apy * 100, 4) },
        { label: 'Added by compounding', value: `${num(diff, 4)} points` },
        ...(f.n > 0 ? [{ label: 'Rate per compounding period', value: `${num(perPeriod * 100, 5)}%`, hint: `${num(f.n)} ${f.n === 1 ? 'period' : 'periods'} a year` }] : []),
        ...(v.balance > 0
          ? [
              { label: `Interest on ${usd(v.balance)} in one year`, value: usd(v.balance * apy), hint: `${usd(v.balance * (apy - apr))} more than simple interest at the APR` },
              { label: 'Balance after one year', value: usd(v.balance * (1 + apy)) },
            ]
          : []),
      ],
      table: {
        title: `${pct(apr * 100, 3)} interest rate at each compounding frequency`,
        columns: ['Compounding', 'Periods per year', 'APY', ...(v.balance > 0 ? [`Interest on ${usd(v.balance)}`] : [])],
        rows: FREQ.slice()
          .reverse()
          .filter((x) => x.n > 0)
          .concat(FREQ.filter((x) => x.n === 0))
          .map((x) => {
            const a = toApy(apr, x.n);
            return [x.label, x.n > 0 ? num(x.n) : 'Continuous', pct(a * 100, 4), ...(v.balance > 0 ? [usd(v.balance * a)] : [])];
          }),
        note: 'The interest rate is held fixed in every row; only the compounding schedule changes.',
      },
      steps,
    };
  },
  whatIf: [
    { label: 'Monthly compounding', change: (v) => ({ ...v, compound: '12' }) },
    { label: 'Annual compounding', change: (v) => ({ ...v, compound: '1' }) },
    { label: 'Rate 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
  ],
};

export const page: CalcPage = {
  slug: 'apy-calculator',
  name: 'APY Calculator',
  category: 'investing',
  title: 'APY Calculator: Convert APR to APY and APY to APR',
  description:
    'Convert an interest rate (APR) to APY or APY back to APR for daily, monthly, quarterly or continuous compounding. Shows the working and interest on your balance.',
  intro: 'Convert between a stated interest rate and the annual percentage yield for any compounding schedule, and see the interest on your balance for one year.',
  aliases: ['apr to apy', 'apy to apr', 'annual percentage yield', 'effective annual rate', 'ear calculator', 'effective interest rate'],
  formula:
    'APY = (1 + r ÷ n)^n − 1\nAPR = n × ((1 + APY)^(1 ÷ n) − 1)\n\nContinuous compounding:\nAPY = e^r − 1\nAPR = ln(1 + APY)\n\nr = stated annual interest rate as a decimal\nn = compounding periods per year',
  sections: [
    {
      heading: 'APR and APY: what each one means',
      html: `<p>Both describe a yearly rate. The difference is compounding.</p>
<ul>
<li><strong>Interest rate (APR)</strong> is the stated or nominal yearly rate. It does not include the effect of interest being added to the balance during the year.</li>
<li><strong>APY</strong> (annual percentage yield) is what a deposit actually earns over a full year once compounding is counted. It is also called the effective annual rate.</li>
</ul>
<p>Under the Truth in Savings Act, US banks must disclose APY on deposit accounts, so savings accounts and CDs can be compared directly. Lenders quote APR on loans and credit cards. On a credit card that compounds daily, the effective yearly cost of carrying a balance is higher than the APR for the same reason.</p>
<p>On loans, the legal APR also folds in certain fees. This calculator covers only the compounding relationship. For fees, use the <a href="/apr-calculator/">APR calculator</a>.</p>`,
    },
    {
      heading: 'How to use the APY calculator',
      html: `<ol>
<li>Choose the direction: interest rate to APY, or APY back to the interest rate.</li>
<li>Enter the rate you know.</li>
<li>Pick how often interest compounds. Most savings accounts compound daily. Many CDs compound daily or monthly.</li>
<li>Optionally enter a balance to see one year of interest in dollars.</li>
</ol>
<p>The table under the result shows the APY for the same interest rate at every compounding frequency.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>An account pays a 4.25% interest rate compounded daily.</p>
<ul>
<li>Rate per day = 0.0425 ÷ 365 = 0.00011644</li>
<li>APY = (1 + 0.00011644)^365 − 1 = 1.043413 − 1 = <strong>4.341%</strong></li>
<li>On $10,000 that is <strong>$434.13</strong> of interest in a year, $9.13 more than the $425 simple interest would pay.</li>
</ul>
<p>Going the other way, a bank advertising 4.25% APY with daily compounding is paying an interest rate of 365 × (1.0425^(1/365) − 1) = 4.162%.</p>`,
    },
    {
      heading: 'How much compounding frequency changes the yield',
      html: `<p>APY for a range of interest rates:</p>
<table>
<tr><th>Interest rate</th><th>Annually</th><th>Quarterly</th><th>Monthly</th><th>Daily</th></tr>
<tr><td>2%</td><td>2.000%</td><td>2.015%</td><td>2.018%</td><td>2.020%</td></tr>
<tr><td>4%</td><td>4.000%</td><td>4.060%</td><td>4.074%</td><td>4.081%</td></tr>
<tr><td>6%</td><td>6.000%</td><td>6.136%</td><td>6.168%</td><td>6.183%</td></tr>
<tr><td>20%</td><td>20.000%</td><td>21.551%</td><td>21.939%</td><td>22.134%</td></tr>
</table>
<p>At savings-account rates the gap between monthly and daily compounding is a few thousandths of a point. At credit card rates compounding adds about two full points.</p>`,
    },
  ],
  faqs: [
    {
      q: 'How do I convert APR to APY?',
      a: 'APY = (1 + APR ÷ n)^n − 1, where n is the number of compounding periods per year. A 5% rate compounded monthly is (1 + 0.05 ÷ 12)^12 − 1 = 5.116% APY.',
    },
    {
      q: 'Is APY always higher than APR?',
      a: 'APY is higher whenever interest compounds more than once a year. With annual compounding the two are equal. The higher the rate and the more frequent the compounding, the bigger the gap.',
    },
    {
      q: 'What is 5% APY on $10,000?',
      a: '$500 in one year. APY already includes compounding, so you multiply the balance by the APY. Over 6 months it is $10,000 × (1.05^0.5 − 1) = $246.95.',
    },
    {
      q: 'Why do banks advertise APY but lenders advertise APR?',
      a: 'Federal rules require APY on deposit accounts and APR on loans. APY is the larger number, which suits deposits. APR is the smaller number, which suits loans. Converting both to the same basis lets you compare them fairly.',
    },
    {
      q: 'What is the difference between daily and monthly compounding?',
      a: 'Very little at typical savings rates. A 4% rate is a 4.074% APY compounded monthly and a 4.081% APY compounded daily. On $10,000 that is about 66 cents a year.',
    },
  ],
  related: ['compound-interest-calculator', 'savings-calculator', 'cd-calculator', 'apr-calculator', 'simple-interest-calculator', 'credit-card-payoff-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: Truth in Savings (Regulation DD)', url: 'https://www.consumerfinance.gov/rules-policy/regulations/1030/' },
    { label: 'Investor.gov (SEC): Compound interest', url: 'https://www.investor.gov/additional-resources/information/youth/teachers-classroom-resources/what-compound-interest' },
  ],
};
