import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { addMonths, monthYear, num, pct, plural, today, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const APY = data.rates.savingsApy.value;

function duration(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return plural(m, 'month');
  if (m === 0) return plural(y, 'year');
  return `${plural(y, 'year')}, ${plural(m, 'month')}`;
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    {
      id: 'mode',
      label: 'What do you want to find?',
      type: 'select',
      segmented: true,
      default: 'deposit',
      options: [
        { value: 'deposit', label: 'Monthly deposit needed' },
        { value: 'time', label: 'Time to reach goal' },
      ],
    },
    { id: 'goal', label: 'Savings goal', type: 'number', default: 25000, min: 1, max: 1000000000, prefix: '$', half: true },
    { id: 'current', label: 'Saved so far', type: 'number', default: 5000, min: 0, max: 1000000000, prefix: '$', optional: true, half: true },
    { id: 'years', label: 'Time to reach the goal', type: 'number', default: 3, min: 0.1, max: 60, suffix: 'years', half: true, showIf: { mode: 'deposit' } },
    { id: 'deposit', label: 'Monthly deposit', type: 'number', default: 400, min: 0, max: 10000000, prefix: '$', optional: true, half: true, showIf: { mode: 'time' } },
    { id: 'rate', label: 'Interest rate (APY)', type: 'number', default: APY, min: 0, max: 30, suffix: '%', half: true, help: 'Use 0 for cash that earns no interest.' },
  ],
  compute(v) {
    const rm = Math.pow(1 + v.rate / 100, 1 / 12) - 1;
    const gap = v.goal - v.current;
    if (gap <= 0) {
      return {
        primary: { label: 'Goal reached', value: usd0(v.current), tone: 'good', sub: `You already have ${usd0(-gap)} more than the ${usd0(v.goal)} goal` },
        summary: 'Your current savings already meet this goal, so no further deposits are needed.',
        items: [
          { label: 'Savings goal', value: usd0(v.goal) },
          { label: 'Saved so far', value: usd0(v.current) },
        ],
        steps: [`${usd0(v.current)} saved − ${usd0(v.goal)} goal = ${usd0(-gap)} above the goal`],
      };
    }

    // Balance path for the chart and table.
    const path = (months: number, dep: number) => {
      const rows: { month: number; deposited: number; balance: number }[] = [];
      let bal = v.current;
      for (let m = 1; m <= months; m++) {
        bal = bal * (1 + rm) + dep;
        rows.push({ month: m, deposited: v.current + dep * m, balance: bal });
      }
      return rows;
    };
    const build = (months: number, dep: number, rows: { month: number; deposited: number; balance: number }[]) => {
      const stepSize = months <= 24 ? 1 : months <= 72 ? 3 : months <= 180 ? 6 : 12;
      const picked = rows.filter((r) => r.month % stepSize === 0 || r.month === months);
      const label = (m: number) => (stepSize >= 12 && m % 12 === 0 ? `Yr ${m / 12}` : `Mo ${m}`);
      return {
        chart: {
          type: 'line' as const,
          stacked: true,
          format: 'usd0' as const,
          xLabels: ['Now', ...picked.map((r) => label(r.month))],
          series: [
            { label: 'Your deposits', values: [v.current, ...picked.map((r) => r.deposited)] },
            { label: 'Interest', values: [0, ...picked.map((r) => Math.max(r.balance - r.deposited, 0))] },
          ],
        },
        chartTitle: 'Progress toward your goal',
        table: {
          title: 'Savings schedule',
          columns: ['Month', 'Total deposited', 'Interest to date', 'Balance'],
          rows: picked.map((r) => [monthYear(addMonths(today(), r.month)), usd0(r.deposited), usd(r.balance - r.deposited), usd(r.balance)]),
        },
      };
    };

    if (v.mode === 'time') {
      if (v.deposit <= 0 && (rm <= 0 || v.current <= 0)) return { error: 'Enter a monthly deposit greater than zero. Without deposits or interest the balance cannot grow.' };
      // n = ln((G + D/i) ÷ (S + D/i)) ÷ ln(1 + i); with no interest it is simply gap ÷ deposit.
      const exact = rm > 0 ? Math.log((v.goal + v.deposit / rm) / (v.current + v.deposit / rm)) / Math.log(1 + rm) : gap / v.deposit;
      const months = Math.max(1, Math.ceil(exact - 1e-9));
      if (months > 1200) return { error: 'At this deposit and rate the goal takes more than 100 years. Raise the monthly deposit or lower the goal.' };
      const rows = path(months, v.deposit);
      const end = rows[rows.length - 1];
      const noInterest = v.deposit > 0 ? Math.ceil(gap / v.deposit - 1e-9) : 0;
      const items: ResultItem[] = [
        { label: 'Goal reached in', value: monthYear(addMonths(today(), months)) },
        { label: 'Total you deposit', value: usd0(v.deposit * months), hint: `${num(months)} deposits of ${usd(v.deposit)}` },
        { label: 'Interest earned', value: usd(end.balance - end.deposited), tone: 'good' },
        { label: 'Balance at that point', value: usd(end.balance), hint: 'The last deposit usually carries you a little past the goal' },
      ];
      if (noInterest > months) items.push({ label: 'Time saved by interest', value: duration(noInterest - months), hint: `Without interest it would take ${duration(noInterest)}` });
      return {
        primary: { label: 'Time to reach your goal', value: duration(months), n: months, sub: `${num(months)} monthly deposits of ${usd0(v.deposit)}` },
        summary: `Saving ${usd0(v.deposit)} a month at ${pct(v.rate)} APY, you reach ${usd0(v.goal)} in ${duration(months)}.`,
        items,
        ...build(months, v.deposit, rows),
        steps: [
          `Amount still needed = ${usd0(v.goal)} − ${usd0(v.current)} = ${usd0(gap)}`,
          `Monthly rate i = (1 + ${num(v.rate / 100, 5)})^(1 ÷ 12) − 1 = ${num(rm * 100, 5)}%`,
          rm > 0
            ? `Months n = ln((G + D ÷ i) ÷ (S + D ÷ i)) ÷ ln(1 + i) = ln(${num(v.goal + v.deposit / rm, 2)} ÷ ${num(v.current + v.deposit / rm, 2)}) ÷ ln(${num(1 + rm, 7)}) = ${num(exact, 2)}`
            : `Months n = ${usd0(gap)} ÷ ${usd(v.deposit)} = ${num(exact, 2)}`,
          `Round up to whole months: ${num(months)} months = ${duration(months)}`,
        ],
      };
    }

    const months = Math.max(1, Math.round(v.years * 12));
    const g = Math.pow(1 + rm, months);
    const grown = v.current * g;
    if (grown >= v.goal) {
      return {
        primary: { label: 'Monthly deposit needed', value: usd(0), n: 0, fmt: 'usd', tone: 'good', sub: 'Interest alone gets you there' },
        summary: `Your ${usd0(v.current)} grows to ${usd0(grown)} in ${duration(months)} at ${pct(v.rate)} APY, which already covers the ${usd0(v.goal)} goal.`,
        items: [
          { label: 'Value of current savings by then', value: usd(grown) },
          { label: 'Above the goal', value: usd(grown - v.goal), tone: 'good' },
        ],
        ...build(months, 0, path(months, 0)),
        steps: [`Monthly rate i = ${num(rm * 100, 5)}%`, `Current savings grow to ${usd(v.current)} × (1 + i)^${months} = ${usd(grown)}, which is at least ${usd0(v.goal)}`],
      };
    }
    const dep = rm > 0 ? ((v.goal - grown) * rm) / (g - 1) : gap / months;
    const rows = path(months, dep);
    const flat = gap / months;
    return {
      primary: { label: 'Monthly deposit needed', value: usd(dep), n: dep, fmt: 'usd', sub: `For ${duration(months)}, to reach ${usd0(v.goal)}` },
      summary: `Deposit ${usd(dep)} at the end of each month for ${duration(months)} and your ${usd0(v.current)} becomes ${usd0(v.goal)} at ${pct(v.rate)} APY.`,
      items: [
        { label: 'Per week', value: usd((dep * 12) / 52), hint: 'If you prefer to save weekly' },
        { label: 'Total you deposit', value: usd0(dep * months) },
        { label: 'Interest earned', value: usd(v.goal - v.current - dep * months), tone: 'good' },
        { label: 'Target date', value: monthYear(addMonths(today(), months)) },
        { label: 'Deposit needed with no interest', value: usd(flat), hint: `Interest saves you ${usd(flat - dep)} a month` },
      ],
      ...build(months, dep, rows),
      steps: [
        `Monthly rate i = (1 + ${num(v.rate / 100, 5)})^(1 ÷ 12) − 1 = ${num(rm * 100, 5)}%   |   Months n = ${months}`,
        `Current savings grow to ${usd(v.current)} × (1 + i)^${months} = ${usd(grown)}`,
        `Still to cover from deposits = ${usd0(v.goal)} − ${usd(grown)} = ${usd(v.goal - grown)}`,
        rm > 0
          ? `Deposit D = ${usd(v.goal - grown)} × i ÷ ((1 + i)^${months} − 1) = ${usd(v.goal - grown)} × ${num(rm, 7)} ÷ ${num(g - 1, 6)} = ${usd(dep)}`
          : `Deposit D = ${usd(gap)} ÷ ${months} = ${usd(dep)}`,
      ],
    };
  },
  whatIf: [
    { label: 'Goal $5,000 higher', change: (v) => ({ ...v, goal: v.goal + 5000 }) },
    { label: '$2,500 more saved today', change: (v) => ({ ...v, current: v.current + 2500 }) },
    { label: 'APY 1 point higher', change: (v) => ({ ...v, rate: v.rate + 1 }) },
    { label: 'No interest (0% APY)', change: (v) => ({ ...v, rate: 0 }) },
  ],
};

export const page: CalcPage = {
  slug: 'savings-goal-calculator',
  name: 'Savings Goal Calculator',
  category: 'investing',
  title: 'Savings Goal Calculator: Monthly Deposit or Time Needed',
  description:
    'Find how much to save each month to hit a savings goal by a deadline, or how long it takes at your current deposit. Includes interest and a month-by-month plan.',
  intro: 'Work out the monthly deposit that reaches your savings target on time, or how long your current deposit will take to get there.',
  aliases: ['how much to save per month', 'savings target', 'time to save', 'down payment savings', 'emergency fund calculator', 'sinking fund'],
  formula:
    'Deposit needed:  D = (G − S × (1 + i)^n) × i ÷ ((1 + i)^n − 1)\nTime needed:     n = ln((G + D ÷ i) ÷ (S + D ÷ i)) ÷ ln(1 + i)\n\nG = goal\nS = saved so far\nD = monthly deposit (end of month)\ni = (1 + APY)^(1/12) − 1\nn = number of months',
  sections: [
    {
      heading: 'How to use the savings goal calculator',
      html: `<p>Pick the question you want answered.</p>
<ul>
<li><strong>Monthly deposit needed.</strong> You have a deadline, such as a house down payment in three years. Enter the goal, what you have saved, the time left and the rate. The result is the deposit to make at the end of every month.</li>
<li><strong>Time to reach goal.</strong> You know what you can afford each month. Enter that deposit and the result is how many months it takes, with the calendar month you finish.</li>
</ul>
<p>The rate is the APY on the account holding the money. The default is ${pct(APY)}, typical of the better high-yield savings accounts in late December 2026. Enter 0 for cash or a checking account that pays no interest.</p>`,
    },
    {
      heading: 'Worked example: deposit needed',
      html: `<p>You want $25,000 in 3 years, have $5,000 now, and earn 4.3% APY.</p>
<ul>
<li>Monthly rate: 1.043^(1/12) − 1 = 0.35146%. Months: 36.</li>
<li>The $5,000 grows by itself to 5,000 × 1.043^3 = $5,673.13.</li>
<li>Deposits must cover the remaining $19,326.87.</li>
<li>D = 19,326.87 × 0.0035146 ÷ (1.043^3 − 1) = <strong>$504.55 a month</strong>.</li>
</ul>
<p>Without interest you would need $555.56 a month ($20,000 ÷ 36), so the account pays about $51 of each month’s progress for you.</p>`,
    },
    {
      heading: 'Worked example: time needed',
      html: `<p>Same goal and starting point, but you can only spare $400 a month. Switch to <em>Time to reach goal</em> and the formula gives 44.3 months, which rounds up to <strong>45 months (3 years, 9 months)</strong>. With no interest the same deposits would take 50 months.</p>`,
    },
    {
      heading: 'Tips for reaching a savings goal',
      html: `<ul>
<li><strong>Automate the deposit.</strong> Schedule a transfer for the day after payday so the money moves before you can spend it.</li>
<li><strong>Keep the goal in its own account.</strong> Many banks let you open separate named savings accounts or buckets at no cost.</li>
<li><strong>Match risk to the deadline.</strong> Money needed within about five years generally belongs in insured savings, CDs or Treasury bills, not stocks, because a market drop close to the deadline may not recover in time.</li>
<li><strong>Adjust for inflation on long goals.</strong> A purchase that costs $25,000 today will probably cost more in five years. The <a href="/inflation-calculator/">inflation calculator</a> estimates the future price.</li>
<li><strong>Recheck when the rate changes.</strong> Savings APYs are variable. A lower rate means a slightly higher deposit.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much do I need to save each month to reach $10,000 in a year?',
      a: 'With no interest, $833.33 a month. At 4.3% APY the deposit drops to about $817, because interest on the growing balance covers the rest.',
    },
    {
      q: 'How long will it take to save $20,000?',
      a: 'It depends on the deposit. From zero at 4.3% APY, $500 a month takes about 38 months and $1,000 a month takes about 20 months. Switch the calculator to "Time to reach goal" for your own numbers.',
    },
    {
      q: 'How much should I save for a house down payment?',
      a: 'A 20% down payment avoids private mortgage insurance on a conventional loan, which is $80,000 on a $400,000 home. Many loans accept 3% to 5% down. Add 2% to 5% of the loan amount for closing costs. The <a href="/down-payment-calculator/">down payment calculator</a> has the details.',
    },
    {
      q: 'Does the calculator assume deposits at the start or the end of the month?',
      a: 'At the end of each month, so the first deposit is made one month from now. If you deposit at the start of the month instead, you will reach the goal very slightly sooner.',
    },
    {
      q: 'Should I invest instead of saving for a short-term goal?',
      a: 'For goals under about five years, most guidance favors insured savings accounts or CDs, because stock prices can fall sharply over short periods. For longer goals, compare outcomes with the <a href="/investment-calculator/">investment calculator</a>.',
    },
  ],
  related: ['savings-calculator', 'compound-interest-calculator', 'down-payment-calculator', 'cd-calculator', 'inflation-calculator', 'retirement-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Consumer Financial Protection Bureau: An essential guide to building an emergency fund', url: 'https://www.consumerfinance.gov/an-essential-guide-to-building-an-emergency-fund/' }],
};
