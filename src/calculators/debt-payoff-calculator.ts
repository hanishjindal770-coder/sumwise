import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { addMonths, monthYear, num, pct, plural, today, usd, usd0 } from '../lib/format';

interface Debt {
  name: string;
  balance: number;
  apr: number;
  min: number;
}

interface Plan {
  months: number;
  interest: number;
  paid: number;
  /** Debts in the order they are targeted, with the month each is cleared and the interest it cost. */
  order: (Debt & { paidOff: number; interestPaid: number })[];
  /** Total balance after each month, starting with the opening total. */
  totals: number[];
}

const MAX_MONTHS = 1200;

function ordered(debts: Debt[], method: string): Debt[] {
  const list = debts.slice();
  if (method === 'avalanche') list.sort((a, b) => b.apr - a.apr || a.balance - b.balance);
  else list.sort((a, b) => a.balance - b.balance || b.apr - a.apr);
  return list;
}

/** Pay every minimum, then put everything left in the monthly budget on the first unpaid debt in the order. */
function simulate(debts: Debt[], extra: number, method: string): Plan | null {
  const order = ordered(debts, method).map((d) => ({ ...d, paidOff: 0, interestPaid: 0 }));
  const bal = order.map((d) => d.balance);
  const budget = order.reduce((a, d) => a + d.min, 0) + extra;
  const totals = [bal.reduce((a, b) => a + b, 0)];
  let interest = 0;
  let paid = 0;
  let m = 0;
  while (bal.some((b) => b > 0.005)) {
    if (++m > MAX_MONTHS) return null;
    let left = budget;
    for (let i = 0; i < order.length; i++) {
      if (bal[i] <= 0.005) continue;
      const int = (bal[i] * order[i].apr) / 100 / 12;
      bal[i] += int;
      order[i].interestPaid += int;
      interest += int;
      const p = Math.min(order[i].min, bal[i], left);
      bal[i] -= p;
      left -= p;
      paid += p;
    }
    for (let i = 0; i < order.length && left > 0.005; i++) {
      if (bal[i] <= 0.005) continue;
      const p = Math.min(left, bal[i]);
      bal[i] -= p;
      left -= p;
      paid += p;
    }
    for (let i = 0; i < order.length; i++) {
      if (bal[i] <= 0.005) {
        bal[i] = 0;
        if (!order[i].paidOff) order[i].paidOff = m;
      }
    }
    totals.push(bal.reduce((a, b) => a + b, 0));
  }
  return { months: m, interest, paid, order, totals };
}

function span(months: number): string {
  if (months < 12) return plural(months, 'month');
  const y = Math.floor(months / 12);
  const m = months % 12;
  return plural(y, 'year') + (m ? ` ${plural(m, 'month')}` : '');
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    {
      id: 'debts',
      label: 'Your debts',
      type: 'rows',
      addLabel: 'Add debt',
      maxRows: 15,
      columns: [
        { id: 'name', label: 'Name', type: 'text', default: '', placeholder: 'Debt' },
        { id: 'balance', label: 'Balance', type: 'number', default: 1000, min: 0, prefix: '$' },
        { id: 'apr', label: 'APR', type: 'number', default: 20, min: 0, max: 100, suffix: '%' },
        { id: 'min', label: 'Minimum payment', type: 'number', default: 30, min: 0, prefix: '$' },
      ],
      default: [
        { name: 'Credit card', balance: 6500, apr: 21, min: 160 },
        { name: 'Personal loan', balance: 3200, apr: 11, min: 110 },
        { name: 'Car loan', balance: 14000, apr: 7.5, min: 380 },
        { name: 'Student loan', balance: 22000, apr: 6, min: 245 },
      ],
    },
    { id: 'extra', label: 'Extra you can pay each month', type: 'number', default: 200, min: 0, prefix: '$', optional: true, help: 'On top of all the minimum payments.' },
    {
      id: 'method',
      label: 'Payoff method',
      type: 'select',
      segmented: true,
      default: 'avalanche',
      options: [
        { value: 'avalanche', label: 'Avalanche (highest APR first)' },
        { value: 'snowball', label: 'Snowball (smallest balance first)' },
      ],
    },
  ],
  compute(v) {
    const debts: Debt[] = (v.debts as Values[])
      .filter((d) => d.balance > 0)
      .map((d, i) => ({ name: String(d.name ?? '').trim() || `Debt ${i + 1}`, balance: d.balance, apr: d.apr, min: d.min }));
    if (!debts.length) return { error: 'Add at least one debt with a balance greater than zero.' };
    const total = debts.reduce((a, d) => a + d.balance, 0);
    const mins = debts.reduce((a, d) => a + d.min, 0);
    const budget = mins + v.extra;
    if (budget <= 0) return { error: 'Enter a minimum payment for your debts or an extra monthly amount.' };

    const plan = simulate(debts, v.extra, v.method);
    if (!plan) {
      const firstInterest = debts.reduce((a, d) => a + (d.balance * d.apr) / 100 / 12, 0);
      return {
        error: `Your payments of ${usd(budget)} a month are too small against about ${usd(firstInterest)} of monthly interest, so the debts would not be paid off. Raise the payments or the extra amount.`,
      };
    }
    const otherMethod = v.method === 'avalanche' ? 'snowball' : 'avalanche';
    const other = simulate(debts, v.extra, otherMethod) ?? plan;
    const avalanche = v.method === 'avalanche' ? plan : other;
    const snowball = v.method === 'snowball' ? plan : other;
    const noExtra = v.extra > 0 ? simulate(debts, 0, v.method) : null;
    const now = today();
    const date = monthYear(addMonths(now, plan.months));
    const methodName = v.method === 'avalanche' ? 'avalanche' : 'snowball';
    const first = plan.order[0];
    const gap = snowball.interest - avalanche.interest;

    const longest = Math.max(plan.months, noExtra ? noExtra.months : 0);
    const step = Math.max(1, Math.ceil(longest / 24));
    const idx: number[] = [];
    for (let i = 0; i < longest; i += step) idx.push(i);
    idx.push(longest);
    const at = (p: Plan, i: number) => (i < p.totals.length ? p.totals[i] : 0);

    return {
      primary: { label: 'Debt-free in', value: span(plan.months), n: plan.months, fmt: 'num', sub: `${date}, paying ${usd0(budget)} a month` },
      summary: `Using the ${methodName} method and ${usd0(budget)} a month, you clear ${usd0(total)} of debt by ${date} and pay ${usd0(plan.interest)} in interest.`,
      items: [
        { label: 'Total interest', value: usd(plan.interest) },
        { label: 'Total paid', value: usd(plan.paid) },
        { label: 'Monthly budget', value: usd(budget), hint: `${usd(mins)} in minimums + ${usd(v.extra)} extra` },
        { label: 'First debt to target', value: first.name, hint: `Cleared in month ${first.paidOff} (${monthYear(addMonths(now, first.paidOff))})` },
        { label: 'Avalanche result', value: `${span(avalanche.months)}, ${usd0(avalanche.interest)} interest`, tone: v.method === 'avalanche' ? 'good' : 'neutral' },
        { label: 'Snowball result', value: `${span(snowball.months)}, ${usd0(snowball.interest)} interest`, tone: v.method === 'snowball' ? 'good' : 'neutral' },
        {
          label: 'Avalanche saves',
          value: usd0(Math.max(gap, 0)),
          hint: gap < 0.5 ? 'Both methods cost the same for these debts' : `Less interest than snowball${snowball.months > avalanche.months ? `, and ${plural(snowball.months - avalanche.months, 'month')} sooner` : ''}`,
        },
        ...(noExtra
          ? [
              {
                label: `What the extra ${usd0(v.extra)} does`,
                value: `${plural(noExtra.months - plan.months, 'month')} sooner`,
                hint: `Saves ${usd0(noExtra.interest - plan.interest)} in interest compared with paying only the minimums`,
                tone: 'good' as const,
              },
            ]
          : []),
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: idx.map((i) => (i === 0 ? 'Now' : `Mo ${i}`)),
        series: [
          { label: v.extra > 0 ? `With ${usd0(v.extra)} extra` : 'Total debt', values: idx.map((i) => at(plan, i)) },
          ...(noExtra ? [{ label: 'Minimums only', values: idx.map((i) => at(noExtra, i)) }] : []),
        ],
      },
      chartTitle: 'Total debt remaining',
      table: {
        title: `Payoff order (${methodName})`,
        columns: ['Order', 'Debt', 'Balance', 'APR', 'Paid off', 'Interest paid'],
        rows: plan.order.map((d, i) => [String(i + 1), d.name, usd(d.balance), pct(d.apr, 2), `${monthYear(addMonths(now, d.paidOff))} (month ${d.paidOff})`, usd(d.interestPaid)]),
        note: 'When a debt is cleared, its whole payment moves to the next debt in the list.',
      },
      steps: [
        `Total debt = ${debts.map((d) => usd0(d.balance)).join(' + ')} = ${usd0(total)}`,
        `Monthly budget = ${usd(mins)} in minimums + ${usd(v.extra)} extra = ${usd(budget)}, kept the same until every debt is gone`,
        `Order (${v.method === 'avalanche' ? 'highest APR first' : 'smallest balance first'}): ${plan.order.map((d) => `${d.name} ${v.method === 'avalanche' ? pct(d.apr, 2) : usd0(d.balance)}`).join(' → ')}`,
        `Month 1: ${first.name} gets its ${usd(first.min)} minimum + ${usd(v.extra)} extra = ${usd(Math.min(first.min + v.extra, first.balance * (1 + first.apr / 1200)))}; every other debt gets its minimum`,
        `Each month, interest = balance × APR ÷ 12 is added before the payment. Example: ${first.name} ${usd(first.balance)} × ${num(first.apr, 3)}% ÷ 12 = ${usd((first.balance * first.apr) / 1200)}`,
        `All debts reach zero in month ${plan.months}, with ${usd(plan.interest)} of interest in total`,
      ],
      notes: ['Assumes fixed APRs, no new borrowing and minimum payments that stay at the amounts entered.'],
    };
  },
  whatIf: [
    { label: 'Pay $100 more a month', change: (v) => ({ ...v, extra: v.extra + 100 }) },
    { label: 'Pay $300 more a month', change: (v) => ({ ...v, extra: v.extra + 300 }) },
    { label: 'No extra payment', change: (v) => ({ ...v, extra: 0 }) },
  ],
};

export const page: CalcPage = {
  slug: 'debt-payoff-calculator',
  name: 'Debt Payoff Calculator',
  category: 'loans',
  title: 'Debt Payoff Calculator: Snowball vs. Avalanche Plan',
  description:
    'List your debts and extra monthly budget to get a payoff order, debt-free date and total interest. Compares the snowball and avalanche methods side by side.',
  intro: 'Enter each debt and what you can pay on top of the minimums to get a payoff order, a debt-free date and a comparison of the snowball and avalanche methods.',
  aliases: ['debt snowball', 'debt avalanche', 'debt free calculator', 'debt reduction', 'pay off debt', 'debt snowball calculator', 'debt avalanche calculator'],
  formula:
    'Monthly budget = sum of minimum payments + extra amount\n\nEach month, for every debt:\n  interest = balance × APR ÷ 12\n  pay the minimum\nThen put everything left in the budget on the target debt:\n  Avalanche: highest APR first\n  Snowball: smallest balance first',
  sections: [
    {
      heading: 'How to use the debt payoff calculator',
      html: `<ol>
<li><strong>List each debt</strong> with its current balance, APR and required minimum payment. Include credit cards, car loans, student loans, personal loans and medical debt on a payment plan. Leave the mortgage out.</li>
<li><strong>Enter the extra amount</strong> you can pay each month beyond all the minimums.</li>
<li><strong>Choose a method.</strong> The results show both, so you can see what the choice costs.</li>
</ol>
<p>The plan keeps your total monthly payment constant. When one debt is cleared, the money that went to it rolls onto the next debt, so the payments on the remaining debts grow over time.</p>`,
    },
    {
      heading: 'Snowball versus avalanche',
      html: `<table>
<tr><th></th><th>Avalanche</th><th>Snowball</th></tr>
<tr><td>Order</td><td>Highest APR first</td><td>Smallest balance first</td></tr>
<tr><td>Total interest</td><td>Lowest possible</td><td>Same or higher</td></tr>
<tr><td>First win</td><td>Can take longer</td><td>Comes quickly</td></tr>
<tr><td>Best for</td><td>Minimizing cost</td><td>Staying motivated</td></tr>
</table>
<p>The avalanche method is mathematically the cheapest because every extra dollar goes where interest is highest. The snowball method closes accounts faster, which some people find keeps them on the plan. When the smallest debt also has the highest rate, the two methods are identical.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Take four debts: a $6,500 credit card at 21% ($160 minimum), a $3,200 personal loan at 11% ($110), a $14,000 car loan at 7.5% ($380) and a $22,000 student loan at 6% ($245). The balances total <strong>$45,700</strong> and the minimums total $895. With $200 extra, the monthly budget is <strong>$1,095</strong>.</p>
<p><strong>Avalanche:</strong> the credit card comes first because 21% is the highest rate. It gets $160 + $200 = $360 a month and is cleared in month 22. That $360 then moves to the personal loan, and so on. Everything is paid off in 49 months with <strong>$7,577</strong> of interest.</p>
<p><strong>Snowball:</strong> the $3,200 personal loan comes first and is gone in month 11. The plan finishes in 50 months with <strong>$7,964</strong> of interest, $387 more than the avalanche order.</p>
<p>Either way, the extra $200 ends the debt more than a year sooner than paying the minimums alone.</p>`,
    },
    {
      heading: 'Making the plan work',
      html: `<ul>
<li><strong>Keep paying the full budget</strong> after each debt is cleared. Rolling the freed payment forward is what shortens the plan.</li>
<li><strong>Stop adding new debt</strong> on the cards you are paying down.</li>
<li><strong>Keep a small emergency fund</strong> so that a surprise bill does not go back on a card.</li>
<li><strong>Lower the rates if you can.</strong> A balance transfer or a <a href="/personal-loan-calculator/">consolidation loan</a> helps only when its APR, fees included, is below what you pay now.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'Which is better, debt snowball or debt avalanche?',
      a: 'Avalanche costs the least interest. Snowball gives quicker early wins. The difference in dollars is often modest, and the results above show it for your debts, so pick the one you are more likely to stick with.',
    },
    {
      q: 'How does the debt snowball method work?',
      a: 'Pay the minimum on every debt, then put all extra money on the smallest balance. When it is gone, add its payment to the next smallest. The payment grows like a rolling snowball.',
    },
    {
      q: 'How much extra should I pay on my debt?',
      a: 'Any amount helps, because the whole extra goes to principal. Try a few figures with the what-if options to see how the debt-free date moves.',
    },
    {
      q: 'Should I pay off debt or save first?',
      a: 'A common order is a small emergency fund first, then any employer retirement match, then high-interest debt. Debt at credit card rates usually costs more than savings earn.',
    },
    {
      q: 'Should I include my mortgage?',
      a: 'Usually not. Payoff plans focus on consumer debt. To see the effect of extra mortgage payments, use the <a href="/mortgage-payoff-calculator/">mortgage payoff calculator</a>.',
    },
  ],
  related: ['credit-card-payoff-calculator', 'debt-to-income-calculator', 'personal-loan-calculator', 'student-loan-calculator', 'loan-calculator', 'net-worth-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Consumer Financial Protection Bureau: How to reduce your debt', url: 'https://www.consumerfinance.gov/about-us/blog/how-reduce-your-debt/' }],
};
