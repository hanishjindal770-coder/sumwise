import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { num, pct, plural, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const YEAR = '2027';
const LIM = data.federal[YEAR].limits;
const PRIOR = data.federal['2026'].limits;
type Status = 'single' | 'mfj' | 'mfs';
const PHASE: Record<Status, number[]> = { single: LIM.rothIraPhaseOut.single, mfj: LIM.rothIraPhaseOut.mfj, mfs: LIM.rothIraPhaseOut.mfs };
const STATUS_LABEL: Record<Status, string> = { single: 'single or head of household', mfj: 'married filing jointly', mfs: 'married filing separately' };

/** Share of the limit allowed at this income (IRS Pub. 590-A worksheet, before rounding). */
function allowedShare(status: Status, magi: number): number {
  const [lo, hi] = PHASE[status];
  if (magi <= 0 || magi <= lo) return 1;
  if (magi >= hi) return 0;
  return (hi - magi) / (hi - lo);
}

/** Reduced limit: rounded up to the next $10, and at least $200 unless it is zero. */
function reduce(limit: number, share: number): number {
  if (share >= 1) return limit;
  if (share <= 0) return 0;
  return Math.min(limit, Math.max(Math.ceil((limit * share) / 10 - 1e-9) * 10, 200));
}

export const calc: CalcLogic = {
  fields: [
    { id: 'age', label: 'Current age', type: 'number', default: 30, min: 0, max: 90, noGroup: true, half: true },
    { id: 'retire', label: 'Retirement age', type: 'number', default: 65, min: 1, max: 100, noGroup: true, half: true },
    { id: 'balance', label: 'Current Roth IRA balance', type: 'number', default: 0, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'contrib', label: 'Annual contribution', type: 'number', default: LIM.iraLimit, min: 0, max: 1000000, prefix: '$', half: true, help: `${YEAR} limit: ${usd0(LIM.iraLimit)}, or ${usd0(LIM.iraLimit + LIM.iraCatchUp50)} from age 50.` },
    { id: 'rate', label: 'Expected annual return', type: 'number', default: 7, min: 0, max: 20, suffix: '%', half: true },
    { id: 'tax', label: 'Tax rate on investment earnings', type: 'number', default: 15, min: 0, max: 60, suffix: '%', half: true, help: 'For the taxable-account comparison.' },
    {
      id: 'catchup',
      label: 'Add the catch-up from age 50',
      type: 'select',
      segmented: true,
      default: 'no',
      options: [
        { value: 'no', label: 'No' },
        { value: 'yes', label: `Yes, +${usd0(LIM.iraCatchUp50)}` },
      ],
    },
    {
      id: 'status',
      label: 'Tax filing status',
      type: 'select',
      default: 'single',
      half: true,
      options: [
        { value: 'single', label: 'Single / head of household' },
        { value: 'mfj', label: 'Married filing jointly' },
        { value: 'mfs', label: 'Married filing separately' },
      ],
    },
    { id: 'magi', label: 'Modified adjusted gross income', type: 'number', default: 90000, min: 0, max: 100000000, prefix: '$', optional: true, half: true, help: 'Checks the income limit. Leave empty to skip.' },
  ],
  compute(v) {
    const age = Math.floor(v.age);
    const retire = Math.floor(v.retire);
    if (retire <= age) return { error: 'Retirement age must be higher than your current age.' };
    const status = (['single', 'mfj', 'mfs'].includes(v.status) ? v.status : 'single') as Status;
    const share = allowedShare(status, v.magi);
    const r = v.rate / 100;
    const rTax = r * (1 - v.tax / 100);
    let roth = v.balance;
    let taxable = v.balance;
    let contributed = 0;
    let cappedAny = false;
    const rows: { age: number; contrib: number; roth: number; taxable: number; contributed: number }[] = [];
    for (let a = age; a < retire; a++) {
      const legal = reduce(LIM.iraLimit + (a >= 50 ? LIM.iraCatchUp50 : 0), share);
      const wanted = v.contrib + (v.catchup === 'yes' && a >= 50 ? LIM.iraCatchUp50 : 0);
      const c = Math.min(wanted, legal);
      if (wanted > legal + 0.005) cappedAny = true;
      // Contribution at the start of the year, then a year of growth.
      roth = (roth + c) * (1 + r);
      taxable = (taxable + c) * (1 + rTax);
      contributed += c;
      rows.push({ age: a + 1, contrib: c, roth, taxable, contributed });
    }
    const years = retire - age;
    const first = rows[0];
    const firstLegal = reduce(LIM.iraLimit + (age >= 50 ? LIM.iraCatchUp50 : 0), share);
    const advantage = roth - taxable;
    const [lo, hi] = PHASE[status];

    const items: ResultItem[] = [
      { label: 'Taxable account, same deposits', value: usd0(taxable), hint: `Growing at ${pct(rTax * 100, 3)} after ${pct(v.tax)} tax on earnings each year` },
      { label: 'Roth IRA advantage', value: usd0(advantage), tone: advantage > 0 ? 'good' : undefined, hint: 'Tax the Roth IRA avoids on growth' },
      { label: 'Total contributions', value: usd0(contributed), hint: `${usd0(first.contrib)} in year one` },
      { label: 'Tax-free growth', value: usd0(roth - contributed - v.balance), tone: 'good' },
    ];
    if (v.magi > 0) {
      if (share >= 1) items.push({ label: `${YEAR} income limit`, value: 'Full contribution allowed', tone: 'good', hint: `Income of ${usd0(v.magi)} is under the ${usd0(lo)} phase-out start for ${STATUS_LABEL[status]}` });
      else if (share > 0) items.push({ label: `${YEAR} income limit`, value: `Reduced to ${usd0(firstLegal)}`, tone: 'warn', hint: `Income of ${usd0(v.magi)} is inside the ${usd0(lo)} to ${usd0(hi)} phase-out range` });
      else items.push({ label: `${YEAR} income limit`, value: 'Not eligible to contribute', tone: 'bad', hint: `Income of ${usd0(v.magi)} is at or above the ${usd0(hi)} cutoff for ${STATUS_LABEL[status]}` });
    }
    if (cappedAny && share > 0) items.push({ label: 'Contribution capped', value: `${usd0(first.contrib)} in year one`, tone: 'warn', hint: `You entered ${usd0(v.contrib)}; the projection uses the most the ${YEAR} rules allow` });

    const steps = [
      `Contribution limit at age ${age} (${YEAR}) = ${usd0(LIM.iraLimit + (age >= 50 ? LIM.iraCatchUp50 : 0))}${
        share < 1 && share > 0
          ? ` × (${usd0(hi)} − ${usd0(v.magi)}) ÷ ${usd0(hi - lo)} = ${usd(((LIM.iraLimit + (age >= 50 ? LIM.iraCatchUp50 : 0)) * share))}, rounded up to ${usd0(firstLegal)}`
          : share <= 0
            ? `, reduced to $0 by income`
            : ''
      }`,
      `Year-one contribution = the lesser of what you entered and the limit = ${usd0(first.contrib)}`,
      `Roth IRA each year: (balance + contribution) × (1 + ${num(r, 4)})   →   after ${plural(years, 'year')}: ${usd0(roth)}`,
      `Taxable account return = ${pct(v.rate)} × (1 − ${num(v.tax / 100, 4)}) = ${pct(rTax * 100, 3)}   →   after ${plural(years, 'year')}: ${usd0(taxable)}`,
      `Roth advantage = ${usd0(roth)} − ${usd0(taxable)} = ${usd0(advantage)}`,
    ];
    const notes = [
      `Contributions are made at the start of each year and use the ${YEAR} limits for every future year. Limits usually rise over time.`,
      'The taxable account is taxed on its full return every year, a simplification. Qualified Roth withdrawals (after age 59½ and five years) are free of federal income tax.',
    ];
    if (share <= 0) notes.push('High earners sometimes use a "backdoor" Roth conversion instead of a direct contribution. That has its own tax rules and is not modeled here.');

    return {
      primary: { label: `Roth IRA value at age ${retire}`, value: usd0(roth), n: roth, fmt: 'usd0', sub: share <= 0 && v.balance <= 0 ? 'No contribution is allowed at this income' : 'Tax-free in retirement' },
      summary:
        contributed > 0 || v.balance > 0
          ? `After ${plural(years, 'year')} the Roth IRA is worth ${usd0(roth)} with no tax due on withdrawal, ${usd0(advantage)} more than the same deposits in a taxable account.`
          : `At an income of ${usd0(v.magi)} (${STATUS_LABEL[status]}), direct Roth IRA contributions are not allowed for ${YEAR}, so there is nothing to project.`,
      items,
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: [`Age ${age}`, ...rows.map((x) => `Age ${x.age}`)],
        series: [
          { label: 'Roth IRA', values: [v.balance, ...rows.map((x) => x.roth)] },
          { label: 'Taxable account', values: [v.balance, ...rows.map((x) => x.taxable)] },
          { label: 'Contributions', values: [v.balance, ...rows.map((x) => v.balance + x.contributed)] },
        ],
      },
      chartTitle: 'Roth IRA vs. taxable account',
      table: {
        title: 'Growth by year',
        columns: ['Age at year end', 'Contribution', 'Roth IRA', 'Taxable account', 'Difference'],
        rows: rows.map((x) => [String(x.age), usd0(x.contrib), usd0(x.roth), usd0(x.taxable), usd0(x.roth - x.taxable)]),
      },
      steps,
      notes,
    };
  },
  whatIf: [
    { label: 'Return 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: 'Contribute $500 a month', change: (v) => ({ ...v, contrib: 6000 }) },
    { label: 'Start 5 years later', change: (v) => ({ ...v, age: Math.min(v.age + 5, v.retire - 1) }) },
    { label: 'Add the age-50 catch-up', change: (v) => ({ ...v, catchup: 'yes' }) },
  ],
};

const d = (n: number) => usd0(n);
const P = LIM.rothIraPhaseOut;
const P0 = PRIOR.rothIraPhaseOut;

export const page: CalcPage = {
  slug: 'roth-ira-calculator',
  name: 'Roth IRA Calculator',
  category: 'investing',
  title: `Roth IRA Calculator: Tax-Free Growth & ${YEAR} Limits`,
  description: `Project a Roth IRA to retirement and compare it with a taxable account. Applies the ${YEAR} limit of ${d(LIM.iraLimit)} and checks the income phase-out for your filing status.`,
  intro: `See what yearly Roth IRA contributions could be worth at retirement, how much tax the account saves compared with a taxable account, and whether your income allows a full contribution for ${YEAR}.`,
  aliases: ['roth calculator', 'roth ira growth', 'roth ira contribution limit', 'roth ira income limit', 'ira calculator', 'roth vs taxable'],
  formula:
    'Roth value: B(next) = (B + C) × (1 + r)\nTaxable value: B(next) = (B + C) × (1 + r × (1 − t))\n\nB = balance, C = contribution at the start of the year\nr = annual return, t = tax rate on investment earnings\n\nReduced limit = Limit × (phase-out end − MAGI) ÷ (phase-out end − phase-out start)\nrounded up to the next $10, minimum $200',
  sections: [
    {
      heading: 'How to use the Roth IRA calculator',
      html: `<ol>
<li><strong>Ages and balance.</strong> Your age now, the age you plan to start withdrawals, and any existing Roth IRA balance.</li>
<li><strong>Annual contribution.</strong> What you plan to put in each year. Anything above the legal limit is capped. Turn on the catch-up to add ${d(LIM.iraCatchUp50)} a year from age 50.</li>
<li><strong>Expected return.</strong> An average yearly return for your investments. It is an assumption, not a guarantee.</li>
<li><strong>Tax rate on investment earnings.</strong> Used only for the comparison account. 15% is the long-term capital gains and qualified dividend rate that applies to most middle-income investors. Use your ordinary rate if you hold bonds or trade often.</li>
<li><strong>Filing status and income.</strong> Your modified adjusted gross income (MAGI) decides whether you can contribute the full amount, a reduced amount, or nothing.</li>
</ol>`,
    },
    {
      heading: `Roth IRA limits for ${YEAR}`,
      html: `<p>The ${YEAR} contribution limit is <strong>${d(LIM.iraLimit)}</strong>, or <strong>${d(LIM.iraLimit + LIM.iraCatchUp50)}</strong> if you are 50 or older. The limit is shared across all your traditional and Roth IRAs, and you cannot contribute more than your taxable compensation for the year.</p>
<table>
<tr><th>Filing status</th><th>${YEAR} full contribution up to</th><th>${YEAR} no contribution at</th><th>2026 range</th></tr>
<tr><td>Single or head of household</td><td>${d(P.single[0])}</td><td>${d(P.single[1])}</td><td>${d(P0.single[0])} to ${d(P0.single[1])}</td></tr>
<tr><td>Married filing jointly</td><td>${d(P.mfj[0])}</td><td>${d(P.mfj[1])}</td><td>${d(P0.mfj[0])} to ${d(P0.mfj[1])}</td></tr>
<tr><td>Married filing separately (lived with spouse)</td><td>${d(P.mfs[0])}</td><td>${d(P.mfs[1])}</td><td>${d(P0.mfs[0])} to ${d(P0.mfs[1])}</td></tr>
</table>
<p>Between the two figures the limit shrinks in proportion. You can make a contribution for a tax year until the tax filing deadline the following April.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 30-year-old single filer with $90,000 of income contributes ${d(LIM.iraLimit)} at the start of every year until 65 and earns 7% a year.</p>
<ul>
<li>$90,000 is under the ${d(P.single[0])} phase-out start, so the full contribution is allowed.</li>
<li>Roth IRA: 35 contributions of $7,500 total $262,500 and grow to <strong>$1,109,351</strong>, all of it tax-free in retirement.</li>
<li>Taxable account: the same deposits earn 7% × (1 − 0.15) = 5.95% after tax and reach <strong>$876,118</strong>.</li>
<li>The Roth IRA finishes <strong>$233,233</strong> ahead.</li>
</ul>
<p>Starting five years later, at 35, cuts the Roth value to about $758,000. Time in the account matters more than any other input.</p>`,
    },
    {
      heading: 'How a Roth IRA is taxed',
      html: `<ul>
<li><strong>Contributions</strong> are made with money you have already paid income tax on. There is no deduction.</li>
<li><strong>Growth</strong> is not taxed while it stays in the account.</li>
<li><strong>Qualified withdrawals</strong> are free of federal income tax. A withdrawal is qualified once you are 59½ and at least five tax years have passed since your first Roth IRA contribution.</li>
<li><strong>Your contributions</strong> (not the earnings) can be taken out at any time without tax or penalty.</li>
<li><strong>No required minimum distributions</strong> apply to the original owner.</li>
</ul>
<p>A traditional IRA or 401(k) works the other way round: a tax break now and taxable withdrawals later. See the <a href="/401k-calculator/">401(k) calculator</a> for workplace plans.</p>`,
    },
  ],
  faqs: [
    {
      q: `What is the Roth IRA contribution limit for ${YEAR}?`,
      a: `${d(LIM.iraLimit)}, or ${d(LIM.iraLimit + LIM.iraCatchUp50)} if you are 50 or older. The 2026 limit was ${d(PRIOR.iraLimit)}, or ${d(PRIOR.iraLimit + PRIOR.iraCatchUp50)} for people 50 and over.`,
    },
    {
      q: `What is the Roth IRA income limit for ${YEAR}?`,
      a: `For ${YEAR}, single filers can contribute the full amount with MAGI up to ${d(P.single[0])} and nothing at ${d(P.single[1])} or more. For married couples filing jointly the range is ${d(P.mfj[0])} to ${d(P.mfj[1])}.`,
    },
    {
      q: 'How much will a Roth IRA be worth in 30 years?',
      a: `Contributing ${d(LIM.iraLimit)} at the start of each year for 30 years at a 7% average return gives about $758,000. At 5% it is about $523,000. Neither figure is guaranteed.`,
    },
    {
      q: 'Is a Roth IRA better than a traditional IRA?',
      a: 'A Roth IRA tends to come out ahead if your tax rate in retirement is higher than it is today, and a traditional IRA if it is lower. If the two rates are equal, the after-tax results are the same for the same pre-tax amount.',
    },
    {
      q: 'Can I withdraw from a Roth IRA before retirement?',
      a: 'You can withdraw your contributions at any time without tax or penalty. Earnings withdrawn before 59½ or before the five-year mark are generally taxable and subject to a 10% additional tax, with exceptions such as up to $10,000 for a first home.',
    },
    {
      q: 'Can I have a Roth IRA and a 401(k)?',
      a: `Yes. The limits are separate: ${d(LIM.k401Employee)} for 401(k) deferrals and ${d(LIM.iraLimit)} for IRAs in ${YEAR}. A workplace plan does not affect Roth IRA eligibility; only your income does.`,
    },
  ],
  related: ['401k-calculator', 'retirement-calculator', 'investment-calculator', 'compound-interest-calculator', 'capital-gains-tax-calculator', 'income-tax-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: `IRS: ${YEAR} retirement plan limits announcement`, url: 'https://www.irs.gov/newsroom/401k-limit-increases-to-25500-for-2027-ira-limit-remains-7500' },
    { label: 'IRS: Roth IRAs', url: 'https://www.irs.gov/retirement-plans/roth-iras' },
    { label: 'IRS Publication 590-A: Contributions to Individual Retirement Arrangements', url: 'https://www.irs.gov/publications/p590a' },
    { label: 'IRS Publication 590-B: Distributions from Individual Retirement Arrangements', url: 'https://www.irs.gov/publications/p590b' },
  ],
};
