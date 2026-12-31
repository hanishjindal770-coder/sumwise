import type { CalcLogic, CalcPage } from '../lib/types';
import { payment } from '../lib/finance';
import { addMonths, monthYear, num, plural, today, usd, usd0 } from '../lib/format';

interface Path {
  months: number;
  interest: number;
  /** Balance at the end of each year, starting with the opening balance. */
  yearly: number[];
}

const MAX_MONTHS = 1200;

/** Pay `pay` a month on `balance` until it is gone. Null if the payment does not cover the interest. */
function run(balance: number, ratePct: number, pay: number): Path | null {
  const r = ratePct / 100 / 12;
  if (balance <= 0.005) return { months: 0, interest: 0, yearly: [0] };
  if (pay <= balance * r + 0.000001) return null;
  let bal = balance;
  let interest = 0;
  let m = 0;
  const yearly = [bal];
  while (bal > 0.005 && m < MAX_MONTHS) {
    m++;
    const i = bal * r;
    bal = Math.max(bal + i - pay, 0);
    if (bal < 0.005) bal = 0;
    interest += i;
    if (m % 12 === 0 || bal === 0) yearly.push(bal);
  }
  if (bal > 0) return null;
  return { months: m, interest, yearly };
}

function span(months: number): string {
  if (months < 12) return plural(months, 'month');
  const y = Math.floor(months / 12);
  const m = months % 12;
  return plural(y, 'year') + (m ? ` ${plural(m, 'month')}` : '');
}

export const calc: CalcLogic = {
  fields: [
    { id: 'balance', label: 'Current mortgage balance', type: 'number', default: 300000, min: 1, max: 100000000, prefix: '$' },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 7, min: 0, max: 30, suffix: '%' },
    {
      id: 'know',
      label: 'I know my',
      type: 'select',
      segmented: true,
      default: 'term',
      options: [
        { value: 'term', label: 'Years remaining' },
        { value: 'payment', label: 'Monthly payment' },
      ],
    },
    { id: 'years', label: 'Years remaining', type: 'number', default: 25, min: 0.5, max: 50, suffix: 'years', showIf: { know: 'term' } },
    { id: 'pay', label: 'Monthly principal & interest', type: 'number', default: 2120, min: 1, prefix: '$', showIf: { know: 'payment' }, help: 'Leave out the escrow part for tax and insurance.' },
    { id: 'extra', label: 'Extra payment each month', type: 'number', default: 300, min: 0, prefix: '$', optional: true, half: true },
    { id: 'lump', label: 'One-time lump sum now', type: 'number', default: 0, min: 0, prefix: '$', optional: true, half: true },
  ],
  compute(v) {
    const r = v.rate / 100 / 12;
    const byTerm = v.know === 'term';
    const termMonths = Math.round(v.years * 12);
    if (byTerm && termMonths < 1) return { error: 'Enter at least one month remaining.' };
    const pay = byTerm ? payment(v.balance, v.rate, termMonths) : v.pay;
    const base = run(v.balance, v.rate, pay);
    if (!base) {
      return {
        error: `A payment of ${usd(pay)} does not cover the ${usd(v.balance * r)} of interest charged each month on this balance. Check the payment, balance and rate. The payment should be principal and interest only.`,
      };
    }
    if (v.lump >= v.balance) return { error: 'The lump sum is as large as the balance, which would pay the mortgage off today. Enter a smaller lump sum.' };
    const plan = run(v.balance - v.lump, v.rate, pay + v.extra) ?? base;
    const savedMonths = base.months - plan.months;
    const savedInterest = base.interest - plan.interest;
    const now = today();
    const hasExtra = v.extra > 0 || v.lump > 0;
    const extraPaid = v.lump + v.extra * plan.months;
    const years = Math.max(base.yearly.length, plan.yearly.length);
    const at = (p: Path, i: number) => (i < p.yearly.length ? p.yearly[i] : 0);
    const label = (p: Path, i: number) => (i === 0 ? 'Now' : `Yr ${i}`);

    // Reference table: what different extra amounts would do.
    const levels = [100, 200, 300, 500, 1000];
    if (v.extra > 0 && !levels.includes(v.extra)) levels.push(v.extra);
    levels.sort((a, b) => a - b);
    const rows = levels.map((x) => {
      const p = run(v.balance - v.lump, v.rate, pay + x) ?? base;
      return [usd0(x) + (x === v.extra ? ' (yours)' : ''), monthYear(addMonths(now, p.months)), span(base.months - p.months) + ' sooner', usd0(base.interest - p.interest)];
    });

    return {
      primary: hasExtra
        ? { label: 'Interest saved', value: usd0(savedInterest), n: savedInterest, fmt: 'usd0', tone: 'good', sub: `Paid off ${span(savedMonths)} sooner, in ${monthYear(addMonths(now, plan.months))}` }
        : { label: 'Payoff date', value: monthYear(addMonths(now, base.months)), sub: `${span(base.months)} from now at ${usd(pay)} a month` },
      summary: hasExtra
        ? `Paying ${v.extra > 0 ? `${usd0(v.extra)} extra a month` : ''}${v.extra > 0 && v.lump > 0 ? ' plus ' : ''}${v.lump > 0 ? `a ${usd0(v.lump)} lump sum` : ''} pays off the mortgage in ${span(plan.months)} instead of ${span(base.months)} and saves ${usd0(savedInterest)} in interest.`
        : `At ${usd(pay)} a month the mortgage is paid off in ${span(base.months)}, with ${usd0(base.interest)} of interest still to pay. Add an extra payment to see what it saves.`,
      items: [
        { label: 'New payoff date', value: monthYear(addMonths(now, plan.months)), hint: `${span(plan.months)} from now`, tone: hasExtra ? 'good' : 'neutral' },
        { label: 'Original payoff date', value: monthYear(addMonths(now, base.months)), hint: `${span(base.months)} from now` },
        { label: 'Time saved', value: savedMonths > 0 ? span(savedMonths) : 'None', tone: savedMonths > 0 ? 'good' : 'neutral' },
        { label: 'Interest with extra payments', value: usd0(plan.interest) },
        { label: 'Interest on current schedule', value: usd0(base.interest) },
        { label: 'Current payment', value: usd(pay), hint: byTerm ? `Principal and interest for ${termMonths} months` : 'Principal and interest' },
        { label: 'New monthly payment', value: usd(pay + v.extra), hint: v.extra > 0 ? `Includes ${usd0(v.extra)} extra principal` : 'No monthly extra' },
        ...(hasExtra && extraPaid > 0
          ? [{ label: 'Saved per extra dollar paid', value: usd(savedInterest / extraPaid), hint: `${usd0(extraPaid)} of extra payments saves ${usd0(savedInterest)}` }]
          : []),
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: Array.from({ length: years }, (_, i) => label(base, i)),
        series: hasExtra
          ? [
              { label: 'Current schedule', values: Array.from({ length: years }, (_, i) => at(base, i)) },
              { label: 'With extra payments', values: Array.from({ length: years }, (_, i) => at(plan, i)) },
            ]
          : [{ label: 'Balance', values: Array.from({ length: years }, (_, i) => at(base, i)) }],
      },
      chartTitle: 'Mortgage balance on each path',
      table: {
        title: 'What different extra monthly amounts would do',
        columns: ['Extra per month', 'Payoff date', 'Time saved', 'Interest saved'],
        rows,
        note: v.lump > 0 ? `Each row also includes your ${usd0(v.lump)} lump sum.` : undefined,
      },
      steps: [
        byTerm
          ? `Current payment = ${usd0(v.balance)} at ${num(v.rate, 3)}% over ${termMonths} months = ${usd(pay)}`
          : `Months left at ${usd(pay)} = −ln(1 − B × r ÷ P) ÷ ln(1 + r) = ${r === 0 ? num(v.balance / pay, 1) : num(-Math.log(1 - (v.balance * r) / pay) / Math.log(1 + r), 1)}, so ${plural(base.months, 'payment')}`,
        `Interest on the current schedule = ${usd0(base.interest)} over ${plural(base.months, 'month')}`,
        ...(v.lump > 0 ? [`Lump sum: ${usd0(v.balance)} − ${usd0(v.lump)} = ${usd0(v.balance - v.lump)} starting balance`] : []),
        `New payment = ${usd(pay)} + ${usd0(v.extra)} extra = ${usd(pay + v.extra)}`,
        `Paying ${usd(pay + v.extra)} a month on ${usd0(v.balance - v.lump)} at ${num(v.rate, 3)}% reaches zero after ${plural(plan.months, 'payment')}, with ${usd0(plan.interest)} of interest`,
        `Saved: ${base.months} − ${plan.months} = ${plural(savedMonths, 'month')} and ${usd0(base.interest)} − ${usd0(plan.interest)} = ${usd0(savedInterest)}`,
      ],
      notes: ['Assumes a fixed rate and that extra money is applied to principal as soon as it is paid.'],
    };
  },
  whatIf: [
    { label: '$100 more each month', change: (v) => ({ ...v, extra: v.extra + 100 }) },
    { label: '$500 more each month', change: (v) => ({ ...v, extra: v.extra + 500 }) },
    { label: 'Add a $10,000 lump sum', change: (v) => ({ ...v, lump: v.lump + 10000 }) },
    { label: 'One extra payment a year', change: (v) => ({ ...v, extra: v.extra + Math.round((v.know === 'term' ? payment(v.balance, v.rate, Math.round(v.years * 12)) : v.pay) / 12) }) },
  ],
};

export const page: CalcPage = {
  slug: 'mortgage-payoff-calculator',
  name: 'Mortgage Payoff Calculator',
  category: 'loans',
  title: 'Mortgage Payoff Calculator: Extra Payment Savings',
  description:
    'See how extra monthly payments or a lump sum shorten your mortgage. Get the new payoff date, months saved and interest saved, with both paths charted.',
  intro: 'Find out how much sooner you would own your home, and how much interest you would save, by paying extra each month or making a one-time lump sum payment.',
  aliases: ['early mortgage payoff', 'extra mortgage payment', 'pay off mortgage early', 'mortgage prepayment', 'additional principal payment'],
  formula:
    'Months to pay off:  n = −ln(1 − B × r ÷ P) ÷ ln(1 + r)\n\nB = balance (after any lump sum)\nr = annual rate ÷ 12\nP = monthly principal & interest + extra payment',
  sections: [
    {
      heading: 'How to use the mortgage payoff calculator',
      html: `<ol>
<li><strong>Balance and rate.</strong> Take the current principal balance and interest rate from your latest mortgage statement.</li>
<li><strong>Years remaining or payment.</strong> Enter whichever you know. If you enter the payment, use only the principal and interest part, not the escrow for tax and insurance.</li>
<li><strong>Extra payments.</strong> Enter an amount to add every month, a one-time lump sum, or both.</li>
</ol>
<p>The chart shows the balance on your current schedule and on the faster one. The table compares several extra amounts at once.</p>`,
    },
    {
      heading: 'Why extra payments save so much',
      html: `<p>Mortgage interest is charged each month on the balance that remains. An extra payment goes entirely to principal, so it removes that amount from every future month’s interest calculation. The earlier in the loan you pay it, the more months of interest it cancels.</p>
<p>The return on an extra payment is the mortgage’s interest rate, with no risk. Paying down a 7% mortgage is like earning 7% on that money, before considering taxes.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You owe <strong>$300,000 at 7%</strong> with 25 years left. The principal and interest payment is <strong>$2,120.34</strong>, and the interest still to come totals about $336,101.</p>
<p>Add <strong>$300 a month</strong> and the payment becomes $2,420.34. The loan is paid off in 18 years 5 months instead of 25 years. That is 6 years 7 months sooner, and it saves about <strong>$101,800</strong> in interest.</p>
<p>One extra payment a year has a similar effect to adding one-twelfth of the payment each month, here about $177.</p>`,
    },
    {
      heading: 'Before you pay extra',
      html: `<ul>
<li><strong>Tell the servicer to apply it to principal.</strong> Otherwise extra money may be held as an early payment of next month’s bill.</li>
<li><strong>Check for a prepayment penalty.</strong> Most current mortgages do not have one, but confirm in your loan documents.</li>
<li><strong>Pay off higher-rate debt first.</strong> Credit cards and many car loans cost more than a mortgage.</li>
<li><strong>Keep an emergency fund.</strong> Money paid into the house is hard to get back without selling or borrowing.</li>
<li><strong>Compare with refinancing.</strong> If rates have fallen, a <a href="/mortgage-refinance-calculator/">refinance</a> to a shorter term can save more.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much do I save by paying an extra $100 a month on my mortgage?',
      a: 'On a $300,000 balance at 7% with 25 years left, an extra $100 a month saves about $43,700 in interest and ends the loan 2 years 9 months sooner. See the table in the results for your loan.',
    },
    {
      q: 'Is it better to pay extra monthly or make one lump sum?',
      a: 'Money paid sooner saves more. A lump sum today beats the same total spread over later months, but regular monthly extras are easier for most budgets and add up to more over time.',
    },
    {
      q: 'What does one extra mortgage payment a year do?',
      a: 'On a 30-year loan at 7%, one extra payment a year from the start pays the loan off roughly six years early. The effect is smaller the further you are into the loan.',
    },
    {
      q: 'Do biweekly payments pay off a mortgage faster?',
      a: 'Yes, because 26 half-payments equal 13 full payments a year instead of 12. The result is the same as making one extra payment each year. Check that your servicer applies them as received and does not charge a fee.',
    },
    {
      q: 'Should I pay off my mortgage early or invest?',
      a: 'Paying extra earns a certain return equal to your mortgage rate. Investing may earn more or less. Many people first take any employer retirement match and clear higher-rate debt, then split extra money between the two.',
    },
  ],
  related: ['mortgage-calculator', 'amortization-calculator', 'mortgage-refinance-calculator', 'heloc-calculator', 'debt-payoff-calculator', 'investment-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'Consumer Financial Protection Bureau: prepayment penalties', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-prepayment-penalty-en-1957/' }],
};
