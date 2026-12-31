import type { CalcLogic, CalcPage, ResultItem, Values } from '../lib/types';
import { num, pct, plural, usd, usd0 } from '../lib/format';

const SS_MIN_AGE = 62;

interface Row {
  age: number;
  flow: number; // contributions (+) or withdrawals (−) during the year
  growth: number;
  balance: number; // at the end of the year
}

/** Year-by-year projection. `extraMonthly` and `income` can be overridden for solving. */
function project(v: Values, monthly: number, income: number) {
  const pre = v.prereturn / 100;
  const post = v.postreturn / 100;
  const inf = v.inflation / 100;
  const rm = Math.pow(1 + pre, 1 / 12) - 1;
  // Value at year end of 12 end-of-month deposits of 1.
  const yearFactor = rm !== 0 ? (Math.pow(1 + rm, 12) - 1) / rm : 12;
  const ssStart = Math.max(v.retire, SS_MIN_AGE);
  const rows: Row[] = [];
  let balance = v.savings;
  for (let age = v.age; age < v.retire; age++) {
    const end = balance * (1 + pre) + monthly * yearFactor;
    rows.push({ age: age + 1, flow: monthly * 12, growth: end - balance - monthly * 12, balance: end });
    balance = end;
  }
  const atRetire = balance;
  let needed = 0; // present value at retirement of every withdrawal
  let depletedAt = 0;
  let firstWithdrawal = 0;
  for (let age = v.retire; age < v.life; age++) {
    const price = Math.pow(1 + inf, age - v.age);
    const ss = age >= ssStart ? v.ss * 12 * price : 0;
    const want = Math.max(income * price - ss, 0);
    if (age === v.retire) firstWithdrawal = want;
    needed += want / Math.pow(1 + post, age - v.retire);
    if (depletedAt) {
      rows.push({ age: age + 1, flow: 0, growth: 0, balance: 0 });
      continue;
    }
    if (want > balance + 0.005) {
      depletedAt = age;
      rows.push({ age: age + 1, flow: -balance, growth: 0, balance: 0 });
      balance = 0;
      continue;
    }
    const growth = (balance - want) * post;
    balance = balance - want + growth;
    rows.push({ age: age + 1, flow: -want, growth, balance });
  }
  return { rows, atRetire, needed, depletedAt, firstWithdrawal, endBalance: balance, rm, yearFactor, ssStart };
}

export const calc: CalcLogic = {
  fields: [
    { id: 'age', label: 'Current age', type: 'number', default: 35, min: 16, max: 90, noGroup: true, half: true },
    { id: 'retire', label: 'Retirement age', type: 'number', default: 67, min: 30, max: 95, noGroup: true, half: true },
    { id: 'savings', label: 'Current retirement savings', type: 'number', default: 75000, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'monthly', label: 'Monthly contribution', type: 'number', default: 800, min: 0, max: 1000000, prefix: '$', optional: true, half: true, help: 'Include any employer match.' },
    { id: 'prereturn', label: 'Return before retirement', type: 'number', default: 7, min: 0, max: 20, suffix: '%', half: true },
    { id: 'postreturn', label: 'Return in retirement', type: 'number', default: 5, min: 0, max: 20, suffix: '%', half: true },
    { id: 'income', label: 'Retirement income wanted', type: 'number', default: 60000, min: 0, max: 10000000, prefix: '$', suffix: '/ year', half: true, help: 'Before tax, in today’s dollars.' },
    { id: 'ss', label: 'Social Security estimate', type: 'number', default: 2000, min: 0, max: 20000, prefix: '$', suffix: '/ month', optional: true, half: true, help: 'In today’s dollars. Find yours at ssa.gov/myaccount.' },
    { id: 'inflation', label: 'Inflation', type: 'number', default: 3, min: 0, max: 15, suffix: '%', half: true },
    { id: 'life', label: 'Plan through age', type: 'number', default: 92, min: 50, max: 120, noGroup: true, half: true },
  ],
  compute(v) {
    const age = Math.floor(v.age);
    const retire = Math.floor(v.retire);
    const life = Math.floor(v.life);
    if (retire <= age) return { error: 'Retirement age must be higher than your current age.' };
    if (life <= retire) return { error: 'The "plan through" age must be higher than your retirement age.' };
    const vv = { ...v, age, retire, life };
    const p = project(vv, v.monthly, v.income);
    const yearsToRetire = retire - age;
    const yearsRetired = life - retire;
    const gap = p.atRetire - p.needed;
    const lasts = !p.depletedAt;
    const price = Math.pow(1 + v.inflation / 100, yearsToRetire);
    const contribFactor = p.yearFactor * (v.prereturn > 0 ? (Math.pow(1 + v.prereturn / 100, yearsToRetire) - 1) / (v.prereturn / 100) : yearsToRetire);
    const extraMonthly = gap < 0 ? -gap / contribFactor : 0;

    // Income (today's dollars) the projected balance can support through the plan age, by bisection.
    let lo = 0;
    let hi = Math.max(v.income * 4, v.ss * 12 * 4, 400000);
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (project(vv, v.monthly, mid).needed <= p.atRetire) lo = mid;
      else hi = mid;
    }
    const supportable = lo;

    const items: ResultItem[] = [
      { label: 'Savings needed at retirement', value: usd0(p.needed), hint: `To fund ${plural(yearsRetired, 'year')} of withdrawals` },
      gap >= 0
        ? { label: 'Surplus', value: usd0(gap), tone: 'good', hint: `${usd0(gap / price)} in today’s dollars` }
        : { label: 'Shortfall', value: usd0(-gap), tone: 'bad', hint: `${usd0(-gap / price)} in today’s dollars` },
      lasts
        ? { label: 'Money lasts', value: `Past age ${life}`, tone: 'good', hint: `${usd0(p.endBalance)} left at ${life}` }
        : { label: 'Money runs out', value: `At age ${p.depletedAt}`, tone: 'bad', hint: `${plural(life - p.depletedAt, 'year')} before age ${life}` },
      { label: 'In today’s dollars', value: usd0(p.atRetire / price), hint: `Buying power of the balance at ${retire}` },
      { label: 'Income your savings can support', value: `${usd0(supportable)} / year`, hint: 'Today’s dollars, including Social Security' },
      { label: 'First-year withdrawal', value: usd0(p.firstWithdrawal), hint: `${usd0(v.income * price)} wanted${p.ssStart === retire && v.ss > 0 ? ` − ${usd0(v.ss * 12 * price)} Social Security` : ''}, in ${retire - age} years’ dollars` },
    ];
    if (gap < 0) items.push({ label: 'Extra saving to close the gap', value: `${usd0(extraMonthly)} / month`, tone: 'warn', hint: `On top of the ${usd0(v.monthly)} you save now` });

    const notes = [
      'Contributions stay level until retirement. Retirement income and Social Security rise with inflation each year. Withdrawals are taken at the start of each year.',
      'Returns are held constant, which real markets never do. Taxes on withdrawals are not included, so treat the income figure as before tax.',
    ];
    if (retire < SS_MIN_AGE && v.ss > 0) notes.push(`Social Security is counted from age ${SS_MIN_AGE}, the earliest age retirement benefits can start. Before that, savings cover the full income.`);

    const savingsFv = v.savings * Math.pow(1 + v.prereturn / 100, yearsToRetire);
    return {
      primary: {
        label: `Balance at age ${retire}`,
        value: usd0(p.atRetire),
        n: p.atRetire,
        fmt: 'usd0',
        tone: lasts ? 'good' : 'warn',
        sub: lasts ? `Enough to last past age ${life}` : `Runs out at age ${p.depletedAt}, before age ${life}`,
      },
      summary: lasts
        ? `You are on track: a projected ${usd0(p.atRetire)} at ${retire} covers ${usd0(v.income)} a year in today’s dollars through age ${life}, with ${usd0(gap)} to spare.`
        : `A projected ${usd0(p.atRetire)} at ${retire} falls ${usd0(-gap)} short of the ${usd0(p.needed)} needed to pay ${usd0(v.income)} a year in today’s dollars through age ${life}.`,
      items,
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: [`Age ${age}`, ...p.rows.map((r) => `Age ${r.age}`)],
        series: [{ label: 'Balance', values: [v.savings, ...p.rows.map((r) => r.balance)] }],
      },
      chartTitle: 'Retirement savings by age',
      table: {
        title: 'Year-by-year projection',
        columns: ['Age at year end', 'Saved / withdrawn', 'Investment growth', 'Balance'],
        rows: p.rows.map((r) => [String(r.age), (r.flow < 0 ? '−' : '') + usd0(Math.abs(r.flow)), usd0(r.growth), usd0(r.balance)]),
        note: `Saving years run to age ${retire}. Withdrawal years follow, with each year’s withdrawal taken at the start of the year.`,
      },
      steps: [
        `Years to retirement = ${retire} − ${age} = ${yearsToRetire}   |   Years in retirement = ${life} − ${retire} = ${yearsRetired}`,
        `Current savings grow to ${usd0(v.savings)} × (1 + ${num(v.prereturn / 100, 4)})^${yearsToRetire} = ${usd0(savingsFv)}`,
        `Contributions grow to ${usd0(v.monthly)} a month for ${yearsToRetire * 12} months at ${num(p.rm * 100, 4)}% a month = ${usd0(p.atRetire - savingsFv)}`,
        `Balance at ${retire} = ${usd0(savingsFv)} + ${usd0(p.atRetire - savingsFv)} = ${usd0(p.atRetire)}`,
        `First-year need = (${usd0(v.income)}${p.ssStart === retire && v.ss > 0 ? ` − ${usd0(v.ss * 12)} Social Security` : ''}) × (1 + ${num(v.inflation / 100, 4)})^${yearsToRetire} = ${usd0(p.firstWithdrawal)}`,
        `Savings needed = present value of ${yearsRetired} yearly withdrawals rising ${pct(v.inflation)} and discounted at ${pct(v.postreturn)} = ${usd0(p.needed)}   |   ${gap >= 0 ? 'Surplus' : 'Shortfall'} = ${usd0(Math.abs(gap))}`,
      ],
      notes,
    };
  },
  whatIf: [
    { label: 'Save $200 more a month', change: (v) => ({ ...v, monthly: v.monthly + 200 }) },
    { label: 'Retire 2 years later', change: (v) => ({ ...v, retire: v.retire + 2, life: Math.max(v.life, v.retire + 3) }) },
    { label: 'Returns 1 point lower', change: (v) => ({ ...v, prereturn: Math.max(v.prereturn - 1, 0), postreturn: Math.max(v.postreturn - 1, 0) }) },
    { label: 'Retire 3 years earlier', change: (v) => ({ ...v, retire: Math.max(v.retire - 3, v.age + 1) }) },
  ],
};

export const page: CalcPage = {
  slug: 'retirement-calculator',
  name: 'Retirement Calculator',
  category: 'investing',
  title: 'Retirement Calculator: Will Your Savings Last?',
  description:
    'Project your retirement savings, see if the money lasts through your plan age, and find the shortfall or surplus after inflation and Social Security.',
  intro: 'Estimate how much you will have at retirement, how much you need for the income you want, and how long the money will last.',
  popular: true,
  aliases: ['retirement savings calculator', 'retirement planner', 'how much do i need to retire', 'retirement income calculator', 'nest egg calculator', 'am i saving enough for retirement'],
  formula:
    'Balance at retirement = S × (1 + r)^Y + C × ((1 + i)^(12Y) − 1) ÷ i\nWithdrawal in year k = (Income − Social Security) × (1 + inflation)^(Y + k)\nSavings needed = Σ Withdrawal(k) ÷ (1 + q)^k\n\nS = current savings, C = monthly contribution\nr = return before retirement, i = (1 + r)^(1/12) − 1\nY = years to retirement, q = return in retirement\nk = 0, 1, 2 … for each year of retirement',
  sections: [
    {
      heading: 'How to use the retirement calculator',
      html: `<ol>
<li><strong>Ages.</strong> Your age now, the age you plan to stop working, and the age you want the money to last to. Planning into your 90s is common because running out late in life is the outcome to avoid.</li>
<li><strong>Savings and contributions.</strong> Add up 401(k), 403(b), IRA and other retirement balances. For the monthly contribution include your own deposits and any employer match.</li>
<li><strong>Returns.</strong> An average yearly return while you are saving and a lower one in retirement, when most people hold more bonds and cash.</li>
<li><strong>Income wanted.</strong> The yearly income you want in retirement, in today’s dollars. A common starting point is 70% to 80% of your pre-retirement income.</li>
<li><strong>Social Security.</strong> Your estimated monthly benefit in today’s dollars. Your personal estimate is in your <em>my Social Security</em> account at ssa.gov. Enter 0 to plan without it.</li>
</ol>`,
    },
    {
      heading: 'How the projection works',
      html: `<p>The calculator works in two phases.</p>
<p><strong>Saving.</strong> Your current balance and monthly contributions grow at the pre-retirement return until the year you retire. Contributions are held level.</p>
<p><strong>Spending.</strong> Each year of retirement you withdraw the income you want minus Social Security. Both figures are raised by inflation every year from today, so the income keeps its buying power. What remains keeps growing at the retirement return. If a withdrawal is larger than the balance, the money has run out.</p>
<p><strong>Savings needed</strong> is the amount that would exactly fund every withdrawal through your plan age. The difference between that and your projected balance is the surplus or shortfall.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 35-year-old has $75,000 saved, adds $800 a month, and plans to retire at 67. Returns are 7% before and 5% during retirement, with 3% inflation. The goal is $60,000 a year in today’s dollars through age 92, with $2,000 a month from Social Security.</p>
<ul>
<li>$75,000 grows for 32 years to $653,645. The contributions grow to $1,091,627. Balance at 67: <strong>$1,745,272</strong>.</li>
<li>Income needed from savings is $60,000 − $24,000 = $36,000 in today’s dollars. After 32 years of 3% inflation that is $92,703 in the first year of retirement.</li>
<li>Funding 25 rising withdrawals at a 5% return takes <strong>$1,857,706</strong>.</li>
<li>Shortfall: <strong>$112,434</strong>. The money runs out at age 90.</li>
</ul>
<p>Saving another $82 a month, or working two more years, closes the gap. Try both in the what-if panel.</p>`,
    },
    {
      heading: 'Ways to close a shortfall',
      html: `<ul>
<li><strong>Save more, starting now.</strong> Early dollars have the longest time to grow. Capture the full employer match first; see the <a href="/401k-calculator/">401(k) calculator</a>.</li>
<li><strong>Work longer.</strong> Each extra year adds contributions and growth and removes a year of withdrawals.</li>
<li><strong>Delay Social Security.</strong> Benefits claimed at 62 are permanently reduced. They rise for each month you wait, up to age 70.</li>
<li><strong>Plan for a lower income.</strong> A paid-off mortgage or a move to a cheaper area lowers the income you need.</li>
<li><strong>Do not rely on a higher return.</strong> Raising the return assumption makes the plan look better without changing anything real.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much money do I need to retire?',
      a: 'A common rule of thumb is 25 times the yearly income you need from savings, which matches a 4% first-year withdrawal. To draw $40,000 a year on top of Social Security, that is about $1,000,000. This calculator gives a figure based on your own ages, inflation and returns.',
    },
    {
      q: 'What is the 4% rule?',
      a: 'It is a guideline from a 1994 study by William Bengen: withdraw 4% of the portfolio in the first year, then raise that dollar amount with inflation each year. In historical US data that approach lasted at least 30 years. It is a starting point for planning, not a guarantee.',
    },
    {
      q: 'What rate of return should I assume?',
      a: 'Use a figure you would be comfortable being wrong about. Many plans use 5% to 7% a year before retirement and 3% to 5% after, when the portfolio is more conservative. Check that the plan still works with returns 1 point lower.',
    },
    {
      q: 'When can I start collecting Social Security?',
      a: 'Retirement benefits can start at 62, with a permanent reduction. Full retirement age is 67 for anyone born in 1960 or later. Waiting past full retirement age increases the benefit by 8% a year until 70.',
    },
    {
      q: 'Does this calculator include taxes?',
      a: 'No. Withdrawals from a traditional 401(k) or IRA are taxed as ordinary income, while qualified Roth withdrawals are tax-free. Enter the income you want before tax, and compare account types with the <a href="/roth-ira-calculator/">Roth IRA calculator</a>.',
    },
    {
      q: 'How much should I save for retirement each month?',
      a: 'A widely used guideline is 15% of gross pay, including any employer match. On a $75,000 salary that is $11,250 a year, or about $938 a month.',
    },
  ],
  related: ['401k-calculator', 'roth-ira-calculator', 'investment-calculator', 'compound-interest-calculator', 'inflation-calculator', 'savings-goal-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Social Security Administration: Retirement benefits and starting age', url: 'https://www.ssa.gov/benefits/retirement/planner/agereduction.html' },
    { label: 'Social Security Administration: Delayed retirement credits', url: 'https://www.ssa.gov/benefits/retirement/planner/delayret.html' },
    { label: 'Investor.gov (SEC): Saving and investing for retirement', url: 'https://www.investor.gov/additional-resources/retirement-toolkit' },
  ],
};
