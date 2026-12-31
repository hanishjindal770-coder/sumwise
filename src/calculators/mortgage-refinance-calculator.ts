import type { CalcLogic, CalcPage } from '../lib/types';
import { amortize, byYear } from '../lib/finance';
import { num, plural, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    { id: 'balance', label: 'Current loan balance', type: 'number', default: 320000, min: 1000, max: 100000000, prefix: '$' },
    { id: 'rate', label: 'Current interest rate', type: 'number', default: 7.5, min: 0, max: 30, suffix: '%', half: true },
    { id: 'remaining', label: 'Years left on current loan', type: 'number', default: 27, min: 1, max: 50, suffix: 'years', half: true },
    { id: 'newrate', label: 'New interest rate', type: 'number', default: 6.5, min: 0, max: 30, suffix: '%', half: true },
    {
      id: 'newterm',
      label: 'New loan term',
      type: 'select',
      half: true,
      default: '30',
      options: [
        { value: '30', label: '30 years' },
        { value: '25', label: '25 years' },
        { value: '20', label: '20 years' },
        { value: '15', label: '15 years' },
        { value: '10', label: '10 years' },
      ],
    },
    { id: 'costs', label: 'Closing costs', type: 'number', default: 6000, min: 0, prefix: '$', optional: true, help: 'Lender fees, appraisal, title and any points.' },
    {
      id: 'roll',
      label: 'Pay closing costs',
      type: 'select',
      segmented: true,
      default: 'cash',
      options: [
        { value: 'cash', label: 'In cash' },
        { value: 'roll', label: 'Add to the loan' },
      ],
    },
  ],
  compute(v) {
    const oldMonths = Math.round(v.remaining * 12);
    const newMonths = Number(v.newterm) * 12;
    const rolled = v.roll === 'roll';
    const newLoan = v.balance + (rolled ? v.costs : 0);
    const cur = amortize(v.balance, v.rate, oldMonths);
    const neu = amortize(newLoan, v.newrate, newMonths);
    const saving = cur.payment - neu.payment;
    // Lifetime cost counts every remaining payment plus closing costs paid in cash.
    const curCost = cur.totalPaid;
    const newCost = neu.totalPaid + (rolled ? 0 : v.costs);
    const lifetime = curCost - newCost;
    const interestDiff = cur.totalInterest - neu.totalInterest;
    const breakeven = saving > 0 && v.costs > 0 ? Math.ceil(v.costs / saving) : 0;

    const curYears = byYear(cur.rows);
    const newYears = byYear(neu.rows);
    const span = Math.max(curYears.length, newYears.length);
    const upfront = rolled ? 0 : v.costs;
    const curCum: number[] = [0];
    const newCum: number[] = [upfront];
    for (let y = 1; y <= span; y++) {
      curCum.push(Math.min(y * 12, cur.months) * cur.payment);
      newCum.push(upfront + Math.min(y * 12, neu.months) * neu.payment);
    }

    let verdict: string;
    if (saving > 0 && v.costs === 0) verdict = `Refinancing lowers your payment by ${usd(saving)} a month with no closing costs to recover.`;
    else if (saving > 0)
      verdict = `Refinancing lowers your payment by ${usd(saving)} a month, and the ${usd0(v.costs)} in closing costs is recovered after ${plural(breakeven, 'month')}.`;
    else if (lifetime > 0)
      verdict = `Your payment rises by ${usd(-saving)} a month, but the new loan costs ${usd0(lifetime)} less over its life because it is paid off sooner or at a lower rate.`;
    else verdict = `This refinance raises your payment by ${usd(-saving)} a month and costs ${usd0(-lifetime)} more over the life of the loan.`;

    return {
      primary: {
        label: saving >= 0 ? 'Monthly savings' : 'Monthly payment increase',
        value: usd(Math.abs(saving)),
        n: saving,
        fmt: 'usd',
        tone: saving > 0 ? 'good' : saving < 0 ? 'warn' : 'neutral',
        sub: `${usd(cur.payment)} now, ${usd(neu.payment)} after refinancing`,
      },
      summary: verdict,
      items: [
        { label: 'Current payment', value: usd(cur.payment), hint: 'Principal and interest' },
        { label: 'New payment', value: usd(neu.payment), hint: `${usd0(newLoan)} at ${num(v.newrate, 3)}% for ${v.newterm} years` },
        {
          label: 'Break-even point',
          value: saving <= 0 ? 'None' : v.costs === 0 ? 'Immediate' : plural(breakeven, 'month'),
          hint:
            saving <= 0
              ? 'The payment does not go down, so closing costs are not recovered monthly'
              : v.costs === 0
                ? 'No closing costs to recover'
                : `${usd0(v.costs)} ÷ ${usd(saving)} a month (${num(breakeven / 12, 1)} years)`,
          tone: saving > 0 && breakeven <= 36 ? 'good' : 'neutral',
        },
        { label: 'Interest left on current loan', value: usd0(cur.totalInterest) },
        { label: 'Interest on new loan', value: usd0(neu.totalInterest) },
        {
          label: interestDiff >= 0 ? 'Lifetime interest saved' : 'Extra lifetime interest',
          value: usd0(Math.abs(interestDiff)),
          tone: interestDiff >= 0 ? 'good' : 'bad',
          hint: 'Before closing costs',
        },
        {
          label: lifetime >= 0 ? 'Net lifetime savings' : 'Net lifetime cost',
          value: usd0(Math.abs(lifetime)),
          tone: lifetime >= 0 ? 'good' : 'bad',
          hint: 'All remaining payments compared, closing costs included',
        },
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...Array.from({ length: span }, (_, i) => `Yr ${i + 1}`)],
        series: [
          { label: 'Keep current loan', values: curCum },
          { label: 'Refinance', values: newCum },
        ],
      },
      chartTitle: 'Cumulative amount paid',
      steps: [
        `Current payment = ${usd0(v.balance)} at ${num(v.rate, 3)}% over ${oldMonths} months = ${usd(cur.payment)}`,
        `New loan = ${usd0(v.balance)}${rolled ? ` + ${usd0(v.costs)} closing costs` : ''} = ${usd0(newLoan)}`,
        `New payment = ${usd0(newLoan)} at ${num(v.newrate, 3)}% over ${newMonths} months = ${usd(neu.payment)}`,
        `Monthly change = ${usd(cur.payment)} − ${usd(neu.payment)} = ${saving >= 0 ? usd(saving) + ' saved' : usd(-saving) + ' more'}`,
        ...(saving > 0 && v.costs > 0 ? [`Break-even = ${usd0(v.costs)} ÷ ${usd(saving)} = ${num(v.costs / saving, 1)}, rounded up to ${plural(breakeven, 'month')}`] : []),
        `Lifetime: current ${usd(cur.payment)} × ${cur.months} = ${usd0(curCost)}; new ${usd(neu.payment)} × ${neu.months}${rolled ? '' : ` + ${usd0(v.costs)}`} = ${usd0(newCost)}`,
      ],
      notes: [
        'Payments shown are principal and interest only. Property tax and insurance do not change when you refinance.',
        ...(newMonths > oldMonths && saving > 0
          ? [`The new loan runs ${num((newMonths - oldMonths) / 12, 1)} years longer than your current one. Part of the lower payment comes from the longer term, not the lower rate.`]
          : []),
      ],
    };
  },
  whatIf: [
    { label: 'New rate 0.5 point lower', change: (v) => ({ ...v, newrate: Math.max(v.newrate - 0.5, 0) }) },
    { label: 'New rate 0.5 point higher', change: (v) => ({ ...v, newrate: v.newrate + 0.5 }) },
    { label: '20-year new term', change: (v) => ({ ...v, newterm: '20' }) },
    { label: '15-year new term', change: (v) => ({ ...v, newterm: '15' }) },
  ],
};

export const page: CalcPage = {
  slug: 'mortgage-refinance-calculator',
  name: 'Mortgage Refinance Calculator',
  category: 'loans',
  title: 'Mortgage Refinance Calculator: Savings & Break-Even',
  description:
    'See if refinancing pays off. Compare your current mortgage with a new rate and term to find monthly savings, the break-even point and lifetime interest.',
  intro: 'Compare your current mortgage with a new loan to see the monthly savings, how long closing costs take to pay back and the change in lifetime interest.',
  aliases: ['refinance', 'refi calculator', 'refinance break even', 'should i refinance', 'mortgage refi'],
  formula:
    'Monthly savings = current payment − new payment\nBreak-even months = closing costs ÷ monthly savings\nNet lifetime savings = remaining payments on current loan − (payments on new loan + closing costs)',
  sections: [
    {
      heading: 'How to use the refinance calculator',
      html: `<ol>
<li><strong>Current loan.</strong> Enter the balance from your latest statement, your rate and the years remaining. The calculator works out your current principal and interest payment from these.</li>
<li><strong>New loan.</strong> Enter the rate and term you have been quoted.</li>
<li><strong>Closing costs.</strong> Use the total from the lender’s Loan Estimate. Refinance closing costs typically run 2% to 6% of the loan amount.</li>
<li><strong>Cash or rolled in.</strong> Adding the costs to the loan avoids paying up front but raises the new balance and the interest on it.</li>
</ol>`,
    },
    {
      heading: 'The three numbers that decide a refinance',
      html: `<ul>
<li><strong>Monthly savings.</strong> The difference between the two principal and interest payments.</li>
<li><strong>Break-even point.</strong> Closing costs divided by monthly savings. If you expect to sell or refinance again before this many months pass, the refinance loses money.</li>
<li><strong>Lifetime cost.</strong> A new 30-year loan restarts the clock. A lower payment can still mean more total interest if you add years to the loan. The net lifetime figure compares every remaining payment on both paths.</li>
</ul>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You owe <strong>$320,000 at 7.5%</strong> with 27 years left. The payment is $2,306.35. A new 30-year loan at <strong>6.5%</strong> has a payment of $2,022.62, a saving of <strong>$283.73 a month</strong>.</p>
<p>With $6,000 in closing costs paid in cash, break-even is $6,000 ÷ $283.73 = 21.1, so the costs are recovered in month 22.</p>
<p>The remaining interest on the current loan is about $427,257. The new loan’s interest is about $408,142. After the $6,000 in costs, the net lifetime saving is about $13,114, even though the new loan runs three years longer. Choosing a 25-year term instead still saves $145.69 a month and cuts the lifetime interest by far more, because the loan ends two years earlier than your current one.</p>`,
    },
    {
      heading: 'When refinancing makes sense',
      html: `<ul>
<li>You can lower the rate enough to break even well before you plan to move.</li>
<li>You want to shorten the term. A 15-year loan often has a lower rate, and the interest saved is large even when the payment goes up.</li>
<li>You want to switch from an adjustable rate to a fixed rate.</li>
<li>You can remove mortgage insurance because your home has gained value.</li>
</ul>
<p>It usually does not pay if the break-even point is beyond the time you expect to keep the home, or if you are far into the current loan and would restart a 30-year term.</p>`,
    },
  ],
  faqs: [
    {
      q: 'How much does the rate need to drop to make refinancing worth it?',
      a: 'There is no fixed rule. What matters is the break-even point: closing costs divided by monthly savings. A drop of half a point can pay off on a large balance if you stay for years, while a full point may not on a small one.',
    },
    {
      q: 'How is the refinance break-even point calculated?',
      a: 'Divide total closing costs by the monthly payment savings. $6,000 in costs and $283.73 in monthly savings gives 21.1, so you come out ahead from month 22.',
    },
    {
      q: 'Should I roll closing costs into the new loan?',
      a: 'Rolling them in saves cash today, but you pay interest on them for the life of the loan. $6,000 added to a 30-year loan at 6.5% costs about $7,650 in extra interest if you keep the loan to the end.',
    },
    {
      q: 'Does refinancing restart my loan?',
      a: 'Yes. A refinance replaces your loan with a new one, with a new term. To avoid adding years, choose a term close to the time you have left or keep making your old payment amount on the new loan.',
    },
    {
      q: 'What is a no-closing-cost refinance?',
      a: 'The lender covers the costs in exchange for a higher interest rate, or adds them to the balance. You still pay them, just over time. Enter 0 for closing costs and the higher rate to compare.',
    },
  ],
  related: ['mortgage-calculator', 'mortgage-payoff-calculator', 'amortization-calculator', 'apr-calculator', 'heloc-calculator', 'home-affordability-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: Loan Estimate explainer', url: 'https://www.consumerfinance.gov/owning-a-home/loan-estimate/' },
    { label: 'Federal Reserve: A Consumer’s Guide to Mortgage Refinancings', url: 'https://www.federalreserve.gov/pubs/refinancings/' },
  ],
};
