import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { num, pct, plural, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const YEAR = '2027';
const LIM = data.federal[YEAR].limits;
const PRIOR = data.federal['2026'].limits;

/** Employee elective deferral limit for a given age, using the 2027 figures. */
function limitAt(age: number): number {
  if (age >= 60 && age <= 63) return LIM.k401Employee + LIM.k401CatchUp60to63;
  if (age >= 50) return LIM.k401Employee + LIM.k401CatchUp50;
  return LIM.k401Employee;
}

export const calc: CalcLogic = {
  fields: [
    { id: 'age', label: 'Current age', type: 'number', default: 30, min: 16, max: 80, noGroup: true, half: true },
    { id: 'retire', label: 'Retirement age', type: 'number', default: 65, min: 30, max: 90, noGroup: true, half: true },
    { id: 'salary', label: 'Annual salary', type: 'number', default: 75000, min: 0, max: 100000000, prefix: '$', half: true },
    { id: 'balance', label: 'Current 401(k) balance', type: 'number', default: 25000, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'contrib', label: 'Your contribution', type: 'number', default: 8, min: 0, max: 100, suffix: '% of salary', half: true },
    { id: 'raise', label: 'Annual salary increase', type: 'number', default: 3, min: 0, max: 20, suffix: '%', optional: true, half: true },
    { id: 'match', label: 'Employer match', type: 'number', default: 50, min: 0, max: 300, suffix: '%', optional: true, half: true, help: '50 means 50 cents per dollar you contribute.' },
    { id: 'matchcap', label: 'Match applies up to', type: 'number', default: 6, min: 0, max: 100, suffix: '% of salary', optional: true, half: true },
    { id: 'rate', label: 'Expected annual return', type: 'number', default: 7, min: 0, max: 20, suffix: '%' },
  ],
  compute(v) {
    const age = Math.floor(v.age);
    const retire = Math.floor(v.retire);
    if (retire <= age) return { error: 'Retirement age must be higher than your current age.' };
    if (v.salary <= 0 && v.balance <= 0) return { error: 'Enter a salary or a current balance greater than zero.' };
    const r = v.rate / 100;
    const rm = Math.pow(1 + r, 1 / 12) - 1;
    // Year-end value of 12 equal end-of-month deposits that total 1.
    const within = rm > 0 ? (Math.pow(1 + rm, 12) - 1) / rm / 12 : 1;
    let salary = v.salary;
    let balance = v.balance;
    let mine = 0;
    let employer = 0;
    let cappedYears = 0;
    let firstCappedAge = 0;
    const rows: { age: number; salary: number; mine: number; employer: number; limit: number; wanted: number; balance: number; mineTotal: number; employerTotal: number }[] = [];
    for (let a = age; a < retire; a++) {
      const limit = limitAt(a);
      const wanted = (salary * v.contrib) / 100;
      const own = Math.min(wanted, limit);
      if (wanted > limit + 0.005) {
        cappedYears++;
        if (!firstCappedAge) firstCappedAge = a;
      }
      const matched = (Math.min(own, (salary * v.matchcap) / 100) * v.match) / 100;
      balance = balance * (1 + r) + (own + matched) * within;
      mine += own;
      employer += matched;
      rows.push({ age: a, salary, mine: own, employer: matched, limit, wanted, balance, mineTotal: mine, employerTotal: employer });
      salary *= 1 + v.raise / 100;
    }
    const first = rows[0];
    const years = retire - age;
    const growth = balance - v.balance - mine - employer;
    const fullMatch = (first.salary * Math.min(v.matchcap, 100) * v.match) / 100 / 100;
    const missed = Math.max(fullMatch - first.employer, 0);

    const items: ResultItem[] = [
      { label: 'Your contributions', value: usd0(mine), hint: `${usd0(first.mine)} in year one (${usd0(first.mine / 12)} a month)` },
      { label: 'Employer match', value: usd0(employer), hint: v.match > 0 && v.matchcap > 0 ? `${usd0(first.employer)} in year one` : 'No match entered', tone: employer > 0 ? 'good' : undefined },
      { label: 'Investment growth', value: usd0(growth), tone: 'good' },
      { label: 'Final salary', value: usd0(rows[rows.length - 1].salary), hint: `After ${pct(v.raise)} raises` },
      { label: '4% of the balance', value: `${usd0(balance * 0.04)} / year`, hint: 'A common first-year withdrawal guideline, before tax' },
    ];
    if (first.wanted > first.limit + 0.005) {
      items.push({
        label: `Over the ${YEAR} limit`,
        value: usd0(first.wanted - first.limit),
        tone: 'warn',
        hint: `${pct(v.contrib)} of salary is ${usd0(first.wanted)}; the limit at age ${age} is ${usd0(first.limit)}. Capped in the projection.`,
      });
    } else if (cappedYears > 0) {
      items.push({ label: 'Reaches the annual limit', value: `At age ${firstCappedAge}`, tone: 'warn', hint: `Contributions are capped in ${plural(cappedYears, 'year')} of the projection` });
    } else {
      items.push({ label: `${YEAR} limit at age ${age}`, value: usd0(first.limit), hint: `You use ${pct((first.mine / first.limit) * 100, 0)} of it in year one` });
    }
    if (missed > 0.5) {
      items.push({ label: 'Match you are missing', value: `${usd0(missed)} / year`, tone: 'bad', hint: `Contribute at least ${pct(v.matchcap)} to get the full ${usd0(fullMatch)}` });
    }

    return {
      primary: { label: `401(k) balance at age ${retire}`, value: usd0(balance), n: balance, fmt: 'usd0', sub: `After ${plural(years, 'year')} at ${pct(v.rate)} a year` },
      summary: `Contributing ${pct(v.contrib)} of a ${usd0(v.salary)} salary${employer > 0 ? ' with the employer match' : ''} builds ${usd0(balance)} by age ${retire}: ${usd0(v.balance + mine)} from you, ${usd0(employer)} from your employer and ${usd0(growth)} of growth.`,
      items,
      chart: {
        type: 'line',
        stacked: true,
        format: 'usd0',
        xLabels: [`Age ${age}`, ...rows.map((x) => `Age ${x.age + 1}`)],
        series: [
          { label: 'Your money', values: [v.balance, ...rows.map((x) => v.balance + x.mineTotal)] },
          { label: 'Employer match', values: [0, ...rows.map((x) => x.employerTotal)] },
          { label: 'Investment growth', values: [0, ...rows.map((x) => Math.max(x.balance - v.balance - x.mineTotal - x.employerTotal, 0))] },
        ],
      },
      chartTitle: 'Where the balance comes from',
      table: {
        title: 'Projection by year',
        columns: ['Age at start of year', 'Salary', 'You contribute', 'Employer adds', 'Year-end balance'],
        rows: rows.map((x) => [String(x.age), usd0(x.salary), usd0(x.mine) + (x.wanted > x.limit + 0.005 ? ' (limit)' : ''), usd0(x.employer), usd0(x.balance)]),
        note: `Employee limits are the ${YEAR} figures, held flat for future years: ${usd0(LIM.k401Employee)} under 50, ${usd0(LIM.k401Employee + LIM.k401CatchUp50)} at 50 and over, ${usd0(LIM.k401Employee + LIM.k401CatchUp60to63)} at ages 60 to 63.`,
      },
      steps: [
        `Year-one contribution = ${usd0(v.salary)} × ${pct(v.contrib)} = ${usd0(first.wanted)}${first.wanted > first.limit + 0.005 ? `, capped at the ${YEAR} limit of ${usd0(first.limit)}` : ` (limit ${usd0(first.limit)})`}`,
        `Employer match = ${pct(v.match)} × the lesser of ${usd0(first.mine)} and ${pct(v.matchcap)} of salary (${usd0((first.salary * v.matchcap) / 100)}) = ${usd0(first.employer)}`,
        `Year-one balance = ${usd0(v.balance)} × ${num(1 + r, 4)} + (${usd0(first.mine)} + ${usd0(first.employer)}) × ${num(within, 5)} for monthly deposits = ${usd0(first.balance)}`,
        `Each later year: salary rises ${pct(v.raise)}, contributions are recalculated, and the balance grows ${pct(v.rate)}`,
        `After ${plural(years, 'year')}: ${usd0(v.balance)} starting + ${usd0(mine)} yours + ${usd0(employer)} employer + ${usd0(growth)} growth = ${usd0(balance)}`,
      ],
      notes: [
        'Balances are in future dollars and before tax. Traditional 401(k) withdrawals are taxed as ordinary income; qualified Roth 401(k) withdrawals are not.',
        'Returns are held constant and are not guaranteed. Some plans match per paycheck and some have vesting schedules, which this estimate does not model.',
      ],
    };
  },
  whatIf: [
    { label: 'Contribute 2 points more', change: (v) => ({ ...v, contrib: Math.min(v.contrib + 2, 100) }) },
    { label: 'Contribute 15%', change: (v) => ({ ...v, contrib: 15 }) },
    { label: 'No employer match', change: (v) => ({ ...v, match: 0 }) },
    { label: 'Return 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
  ],
};

const d = (n: number) => usd0(n);

export const page: CalcPage = {
  slug: '401k-calculator',
  name: '401(k) Calculator',
  category: 'investing',
  title: '401(k) Calculator: Balance at Retirement with Match',
  description: `Estimate your 401(k) balance at retirement from your salary, contribution rate and employer match. Checks contributions against the ${YEAR} limit of ${d(LIM.k401Employee)}.`,
  intro: `Project your 401(k) at retirement with salary growth and an employer match, and see whether your contribution rate runs into the ${YEAR} IRS limit.`,
  aliases: ['401k', '401(k) growth', '401k match calculator', '401k contribution calculator', '403b calculator', 'employer match'],
  formula:
    'Each year:\n  You = min(salary × contribution %, IRS limit for your age)\n  Match = match % × min(You, salary × match cap %)\n  Balance = Balance × (1 + r) + (You + Match) × f\n  Salary = Salary × (1 + raise %)\n\nr = annual return\nf = adjustment for deposits spread over 12 months',
  sections: [
    {
      heading: 'How to use the 401(k) calculator',
      html: `<ol>
<li><strong>Ages, salary and balance.</strong> Enter your current age, planned retirement age, gross annual salary and what is in the plan today.</li>
<li><strong>Your contribution.</strong> The percentage of pay you defer. Your pay stub or plan website shows it.</li>
<li><strong>Employer match.</strong> Plans describe the match as a rate up to a share of pay. "50% of the first 6%" means enter 50 and 6. "Dollar for dollar up to 4%" means 100 and 4.</li>
<li><strong>Salary increase and return.</strong> A yearly raise and an average yearly investment return. Both are assumptions; try lower figures too.</li>
</ol>
<p>The same math applies to 403(b) and most 457(b) plans, which share the employee limit.</p>`,
    },
    {
      heading: `401(k) contribution limits for ${YEAR}`,
      html: `<p>The IRS caps what an employee can defer each year. The calculator applies the ${YEAR} figures by age and keeps them flat for later years, because future limits are not known.</p>
<table>
<tr><th>Age during the year</th><th>${YEAR} employee limit</th><th>2026</th></tr>
<tr><td>Under 50</td><td>${d(LIM.k401Employee)}</td><td>${d(PRIOR.k401Employee)}</td></tr>
<tr><td>50 to 59, and 64 or older</td><td>${d(LIM.k401Employee + LIM.k401CatchUp50)} (includes a ${d(LIM.k401CatchUp50)} catch-up)</td><td>${d(PRIOR.k401Employee + PRIOR.k401CatchUp50)}</td></tr>
<tr><td>60 to 63</td><td>${d(LIM.k401Employee + LIM.k401CatchUp60to63)} (includes a ${d(LIM.k401CatchUp60to63)} catch-up)</td><td>${d(PRIOR.k401Employee + PRIOR.k401CatchUp60to63)}</td></tr>
</table>
<p>These limits cover your traditional and Roth 401(k) deferrals combined. Employer matching contributions do not count toward them. If your percentage would go over, the result flags it and the projection uses the capped amount.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 30-year-old earns $75,000, has $25,000 in the plan and contributes 8%. The employer matches 50% of the first 6% of pay. Salary rises 3% a year and investments return 7%.</p>
<ul>
<li>Year one: you contribute $75,000 × 8% = $6,000. The match is 50% of $4,500 (6% of pay) = $2,250.</li>
<li>Total going in: $8,250 a year, or $687.50 a month.</li>
<li>After 35 years the projected balance at 65 is <strong>$1,939,994</strong>.</li>
<li>Of that, $362,772 is your own contributions, $136,040 is employer match and $1,416,182 is investment growth. The other $25,000 is the starting balance.</li>
</ul>
<p>Dropping the match would cost about $456,000 of the final balance. That is the value of money the employer adds only if you contribute.</p>`,
    },
    {
      heading: 'Getting the most from a 401(k)',
      html: `<ul>
<li><strong>Contribute at least enough for the full match.</strong> A 50% match is an immediate 50% return on those dollars before any investment growth. The calculator shows how much match you are leaving unclaimed.</li>
<li><strong>Raise your rate with each pay increase.</strong> Adding 1 point a year is barely noticeable in take-home pay. Many plans can do this automatically.</li>
<li><strong>Check fund fees.</strong> A lower expense ratio leaves more of the return in your account. The <a href="/investment-calculator/">investment calculator</a> shows the long-run cost of a fee.</li>
<li><strong>Know your vesting schedule.</strong> Your own contributions are always yours. Employer contributions may vest over several years of service.</li>
<li><strong>Avoid early withdrawals.</strong> Money taken out before age 59½ is generally taxed as income and charged an additional 10% tax, with some exceptions.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: `What is the 401(k) contribution limit for ${YEAR}?`,
      a: `For ${YEAR} the employee limit is ${d(LIM.k401Employee)}. People aged 50 and over can add a ${d(LIM.k401CatchUp50)} catch-up, and people aged 60 to 63 can add ${d(LIM.k401CatchUp60to63)} instead. The 2026 limit was ${d(PRIOR.k401Employee)}.`,
    },
    {
      q: 'How much should I contribute to my 401(k)?',
      a: 'At minimum, enough to receive the full employer match. A common long-term target is 15% of gross pay including the match. On a $75,000 salary, 15% is $11,250 a year.',
    },
    {
      q: 'How does an employer match work?',
      a: 'The employer adds money based on what you contribute, up to a cap. With "50% of the first 6%" on a $75,000 salary, contributing 6% ($4,500) earns a $2,250 match. Contributing 3% earns only $1,125.',
    },
    {
      q: 'Does the employer match count toward my contribution limit?',
      a: `No. The ${d(LIM.k401Employee)} limit for ${YEAR} applies only to your own deferrals. A separate, higher limit covers employee and employer contributions combined.`,
    },
    {
      q: 'Should I choose a traditional or Roth 401(k)?',
      a: 'Traditional contributions reduce taxable income now and are taxed when withdrawn. Roth contributions are taxed now and qualified withdrawals are tax-free. Roth tends to favor people who expect a higher tax rate in retirement than today. The projected balance is the same either way; the tax treatment differs.',
    },
    {
      q: 'When can I withdraw from a 401(k) without penalty?',
      a: 'Generally from age 59½. Earlier withdrawals are usually subject to income tax plus a 10% additional tax. One exception: if you leave your job in or after the year you turn 55, withdrawals from that employer’s plan avoid the 10% tax.',
    },
  ],
  related: ['retirement-calculator', 'roth-ira-calculator', 'investment-calculator', 'compound-interest-calculator', 'paycheck-calculator', 'salary-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: `IRS: 401(k) limit increases to ${d(LIM.k401Employee)} for ${YEAR}`, url: 'https://www.irs.gov/newsroom/401k-limit-increases-to-25500-for-2027-ira-limit-remains-7500' },
    { label: 'IRS: Retirement topics, 401(k) and profit-sharing plan contribution limits', url: 'https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-401k-and-profit-sharing-plan-contribution-limits' },
    { label: 'IRS: Retirement topics, exceptions to tax on early distributions', url: 'https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-exceptions-to-tax-on-early-distributions' },
  ],
};
