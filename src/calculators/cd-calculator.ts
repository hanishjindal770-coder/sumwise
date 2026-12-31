import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { addMonths, monthYear, num, pct, plural, shortDate, today, usd } from '../lib/format';

const FREQ: Record<string, { n: number; label: string }> = {
  '365': { n: 365, label: 'daily' },
  '12': { n: 12, label: 'monthly' },
  '4': { n: 4, label: 'quarterly' },
  '2': { n: 2, label: 'semiannually' },
  '1': { n: 1, label: 'annually' },
};

function termLabel(months: number): string {
  if (months % 12 === 0) return plural(months / 12, 'year');
  return plural(months, 'month');
}

export const calc: CalcLogic = {
  fields: [
    { id: 'deposit', label: 'Deposit amount', type: 'number', default: 10000, min: 1, max: 1000000000, prefix: '$' },
    { id: 'rate', label: 'Rate', type: 'number', default: 4, min: 0, max: 30, suffix: '%', half: true },
    {
      id: 'ratetype',
      label: 'Rate is quoted as',
      type: 'select',
      segmented: true,
      half: true,
      default: 'apy',
      options: [
        { value: 'apy', label: 'APY' },
        { value: 'apr', label: 'Interest rate' },
      ],
    },
    { id: 'term', label: 'Term', type: 'number', default: 12, min: 1, max: 360, suffix: 'months', half: true },
    {
      id: 'compound',
      label: 'Compounding',
      type: 'select',
      half: true,
      default: '365',
      showIf: { ratetype: 'apr' },
      help: 'Needed only when you enter the interest rate rather than the APY.',
      options: [
        { value: '365', label: 'Daily' },
        { value: '12', label: 'Monthly' },
        { value: '4', label: 'Quarterly' },
        { value: '2', label: 'Semiannually' },
        { value: '1', label: 'Annually' },
      ],
    },
    { id: 'taxrate', label: 'Your income tax rate', type: 'number', default: 0, min: 0, max: 60, suffix: '%', optional: true, half: true, help: 'Optional. Shows interest after tax.' },
  ],
  compute(v) {
    const months = Math.round(v.term);
    if (months < 1) return { error: 'Enter a term of at least 1 month.' };
    const f = FREQ[v.compound] ?? FREQ['365'];
    const isApy = v.ratetype !== 'apr';
    // Everything is driven by the effective annual yield.
    const apy = isApy ? v.rate / 100 : Math.pow(1 + v.rate / 100 / f.n, f.n) - 1;
    const nominal = isApy ? f.n * (Math.pow(1 + apy, 1 / f.n) - 1) : v.rate / 100;
    const years = months / 12;
    const value = v.deposit * Math.pow(1 + apy, years);
    const interest = value - v.deposit;
    const afterTax = interest * (1 - v.taxrate / 100);
    const maturity = addMonths(today(), months);
    const at = (m: number) => v.deposit * Math.pow(1 + apy, m / 12);

    const items: ResultItem[] = [
      { label: 'Value at maturity', value: usd(value), hint: `Matures ${shortDate(maturity)} if opened today` },
      { label: 'APY', value: pct(apy * 100, 3), hint: isApy ? 'As entered' : `${pct(v.rate, 3)} compounded ${f.label}` },
      { label: 'Interest per month, on average', value: usd(interest / months) },
      { label: 'Total return over the term', value: pct((interest / v.deposit) * 100, 2) },
    ];
    if (isApy) items.splice(2, 0, { label: 'Equivalent interest rate', value: pct(nominal * 100, 3), hint: 'With daily compounding' });
    if (v.taxrate > 0) items.push({ label: 'Interest after tax', value: usd(afterTax), hint: `${usd(interest - afterTax)} of tax at ${pct(v.taxrate)}` });

    // Milestones: monthly for short CDs, otherwise every 6 or 12 months, always ending at maturity.
    const stepSize = months <= 18 ? 1 : months <= 60 ? 6 : 12;
    const marks: number[] = [];
    for (let m = stepSize; m < months; m += stepSize) marks.push(m);
    marks.push(months);

    const steps = isApy
      ? [
          `Term in years t = ${months} ÷ 12 = ${num(years, 4)}`,
          `Value at maturity = Deposit × (1 + APY)^t = ${usd(v.deposit)} × (1 + ${num(apy, 6)})^${num(years, 4)} = ${usd(value)}`,
          `Interest earned = ${usd(value)} − ${usd(v.deposit)} = ${usd(interest)}`,
        ]
      : [
          `APY = (1 + r ÷ n)^n − 1 = (1 + ${num(v.rate / 100, 6)} ÷ ${f.n})^${f.n} − 1 = ${pct(apy * 100, 4)}`,
          `Term in years t = ${months} ÷ 12 = ${num(years, 4)}`,
          `Value at maturity = Deposit × (1 + r ÷ n)^(n × t) = ${usd(v.deposit)} × (1 + ${num(v.rate / 100, 6)} ÷ ${f.n})^(${f.n} × ${num(years, 4)}) = ${usd(value)}`,
          `Interest earned = ${usd(value)} − ${usd(v.deposit)} = ${usd(interest)}`,
        ];
    if (v.taxrate > 0) steps.push(`After tax = ${usd(interest)} × (1 − ${num(v.taxrate / 100, 4)}) = ${usd(afterTax)}`);

    return {
      primary: { label: 'Interest earned', value: usd(interest), n: interest, fmt: 'usd', sub: `${termLabel(months)} at ${pct(apy * 100, 3)} APY` },
      summary: `A ${usd(v.deposit)} CD at ${pct(apy * 100, 3)} APY is worth ${usd(value)} when it matures in ${termLabel(months)}.`,
      items,
      chart:
        marks.length >= 2
          ? {
              type: 'line',
              format: 'usd',
              xLabels: ['Open', ...marks.map((m) => `Mo ${m}`)],
              series: [{ label: 'CD value', values: [v.deposit, ...marks.map(at)] }],
            }
          : undefined,
      chartTitle: 'CD value over the term',
      table: {
        title: 'Growth schedule',
        columns: ['After', 'Date', 'Interest to date', 'Value'],
        rows: marks.map((m) => [termLabel(m), monthYear(addMonths(today(), m)), usd(at(m) - v.deposit), usd(at(m))]),
        note: 'Assumes interest stays in the CD and no money is withdrawn before maturity.',
      },
      steps,
      notes: ['Withdrawing before maturity usually triggers an early withdrawal penalty, often several months of interest. Check the terms before opening.'],
    };
  },
  whatIf: [
    { label: 'Rate 0.5 point higher', change: (v) => ({ ...v, rate: v.rate + 0.5 }) },
    { label: 'Rate 0.5 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 0.5, 0) }) },
    { label: 'Twice the term', change: (v) => ({ ...v, term: Math.min(v.term * 2, 360) }) },
    { label: '$5,000 more deposited', change: (v) => ({ ...v, deposit: v.deposit + 5000 }) },
  ],
};

export const page: CalcPage = {
  slug: 'cd-calculator',
  name: 'CD Calculator',
  category: 'investing',
  title: 'CD Calculator: Certificate of Deposit Interest & Value',
  description:
    'Calculate the interest a certificate of deposit earns and its value at maturity from the deposit, APY and term. Works with APY or an interest rate and compounding.',
  intro: 'Find out how much interest a certificate of deposit will pay and what it will be worth at maturity, from either the APY or the interest rate.',
  aliases: ['certificate of deposit calculator', 'cd interest calculator', 'cd rate calculator', 'cd earnings', 'share certificate calculator'],
  formula:
    'From APY:            A = P × (1 + APY)^t\nFrom interest rate:  A = P × (1 + r ÷ n)^(n × t)\nAPY = (1 + r ÷ n)^n − 1\n\nA = value at maturity\nP = deposit\nt = term in years (months ÷ 12)\nr = interest rate, n = compounding periods per year',
  sections: [
    {
      heading: 'How to use the CD calculator',
      html: `<ol>
<li><strong>Deposit amount.</strong> The amount you put into the CD on day one. CDs do not accept later deposits, apart from special add-on CDs.</li>
<li><strong>Rate.</strong> Banks advertise the <strong>APY</strong>, which already includes compounding, so that is the default. If you only have the interest rate (sometimes called the dividend rate at credit unions), switch to <em>Interest rate</em> and choose how often it compounds.</li>
<li><strong>Term.</strong> The length in months. Common terms are 3, 6, 9, 12, 18, 24, 36 and 60 months.</li>
<li><strong>Tax rate.</strong> Optional. Enter your marginal income tax rate to see interest after tax.</li>
</ol>
<p>The default 4% rate is an example. CD rates change often and differ by bank and term, so enter the rate from the offer you are considering.</p>`,
    },
    {
      heading: 'How CD interest is calculated',
      html: `<p>APY is the growth over one full year with compounding included. For a term of <em>t</em> years the deposit is multiplied by (1 + APY)^t. A 6-month CD therefore earns a little less than half the APY, and a 5-year CD earns more than five times the APY because interest compounds from year to year.</p>
<p>When you enter an interest rate instead, the calculator first converts it to an APY using the compounding schedule. At 4%, daily compounding gives a 4.081% APY and annual compounding gives exactly 4%.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You deposit $10,000 in a 12-month CD at 4% APY.</p>
<ul>
<li>t = 12 ÷ 12 = 1 year.</li>
<li>Value at maturity = 10,000 × 1.04^1 = <strong>$10,400.00</strong>.</li>
<li>Interest earned = <strong>$400.00</strong>.</li>
</ul>
<p>The same deposit in other terms at the same APY:</p>
<table>
<tr><th>Term</th><th>Interest</th><th>Value at maturity</th></tr>
<tr><td>6 months</td><td>$198.04</td><td>$10,198.04</td></tr>
<tr><td>12 months</td><td>$400.00</td><td>$10,400.00</td></tr>
<tr><td>24 months</td><td>$816.00</td><td>$10,816.00</td></tr>
<tr><td>60 months</td><td>$2,166.53</td><td>$12,166.53</td></tr>
</table>
<p>In practice longer and shorter terms carry different rates, so compare actual offers.</p>`,
    },
    {
      heading: 'Things to know before opening a CD',
      html: `<ul>
<li><strong>Early withdrawal penalties.</strong> Taking money out before maturity usually costs a set number of months of interest, and can reduce principal if you withdraw very early. No-penalty CDs avoid this in exchange for a lower rate.</li>
<li><strong>Insurance.</strong> CDs at FDIC-insured banks and NCUA-insured credit unions are covered up to $250,000 per depositor, per institution, per ownership category.</li>
<li><strong>Taxes.</strong> Interest is ordinary income in the year it is credited, even if the CD has not matured. For a multi-year CD you owe tax on each year’s interest as you go.</li>
<li><strong>Renewal.</strong> Most CDs renew automatically at the current rate unless you act during the grace period, often 7 to 10 days after maturity.</li>
<li><strong>Laddering.</strong> Splitting money across CDs that mature at different times gives regular access to cash and spreads out rate risk.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much does a $10,000 CD earn in a year?',
      a: 'Multiply by the APY. At 4% APY a $10,000 CD earns $400 in 12 months. At 4.5% it earns $450, and at 3.5% it earns $350.',
    },
    {
      q: 'What is the difference between APY and interest rate on a CD?',
      a: 'The interest rate is the base yearly rate. APY includes the effect of compounding during the year, so it is slightly higher and is the figure to compare. A 4% rate compounded daily is a 4.081% APY. See the <a href="/apy-calculator/">APY calculator</a>.',
    },
    {
      q: 'How is interest calculated on a 6-month CD?',
      a: 'The APY is an annual figure, so a 6-month CD earns roughly half of it. Exactly: deposit × ((1 + APY)^0.5 − 1). At 4% APY, $10,000 earns $198.04 in 6 months.',
    },
    {
      q: 'Do I pay tax on CD interest?',
      a: 'Yes. CD interest is taxed as ordinary income at the federal level and by most states. The bank reports it on Form 1099-INT when it is $10 or more for the year.',
    },
    {
      q: 'Is a CD better than a high-yield savings account?',
      a: 'A CD locks in a fixed rate for the term, which helps if rates fall, but your money is tied up. A savings account can be withdrawn at any time, but its rate can change. Compare the two with the <a href="/savings-calculator/">savings calculator</a>.',
    },
  ],
  related: ['savings-calculator', 'apy-calculator', 'compound-interest-calculator', 'savings-goal-calculator', 'simple-interest-calculator', 'inflation-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'FDIC: Deposit insurance', url: 'https://www.fdic.gov/resources/deposit-insurance' },
    { label: 'Investor.gov (SEC): Certificates of deposit', url: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/certificates-deposit-cds' },
    { label: 'IRS Topic No. 403: Interest received', url: 'https://www.irs.gov/taxtopics/tc403' },
  ],
};
