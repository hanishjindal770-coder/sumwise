import type { CalcLogic, CalcPage } from '../lib/types';
import { amortize, payment, solveRate } from '../lib/finance';
import { num, pct, usd, usd0 } from '../lib/format';

/** Present value of `n` payments of `pmt` at periodic rate `r`. */
function pv(pmt: number, r: number, n: number): number {
  return r === 0 ? pmt * n : (pmt * (1 - Math.pow(1 + r, -n))) / r;
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'amount', label: 'Loan amount', type: 'number', default: 15000, min: 100, max: 1000000, prefix: '$' },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 12, min: 0, max: 100, suffix: '%', half: true },
    {
      id: 'term',
      label: 'Term',
      type: 'select',
      half: true,
      default: '36',
      options: [
        { value: '12', label: '12 months' },
        { value: '24', label: '24 months' },
        { value: '36', label: '36 months' },
        { value: '48', label: '48 months' },
        { value: '60', label: '60 months' },
        { value: '72', label: '72 months' },
        { value: '84', label: '84 months' },
      ],
    },
    { id: 'fee', label: 'Origination fee', type: 'number', default: 5, min: 0, max: 25, suffix: '%', optional: true, half: true },
    {
      id: 'feemode',
      label: 'Fee is',
      type: 'select',
      segmented: true,
      half: true,
      default: 'deduct',
      options: [
        { value: 'deduct', label: 'Taken from the loan' },
        { value: 'add', label: 'Added to the loan' },
      ],
    },
  ],
  compute(v) {
    const months = Number(v.term);
    const added = v.feemode === 'add';
    // Deducted: you repay `amount` and receive less. Added: you receive `amount` and repay more.
    const principal = added ? v.amount / (1 - v.fee / 100) : v.amount;
    const fee = (principal * v.fee) / 100;
    const proceeds = principal - fee;
    if (proceeds <= 0) return { error: 'The origination fee uses up the whole loan. Enter a smaller fee.' };
    const a = amortize(principal, v.rate, months);
    const r = v.rate / 100 / 12;
    let apr = v.rate;
    if (fee > 0) {
      const m = solveRate((x) => pv(a.payment, x, months) - proceeds, 0, 1);
      if (!Number.isFinite(m)) return { error: 'The APR cannot be worked out for these inputs. Try a smaller fee or a longer term.' };
      apr = m * 12 * 100;
    }
    const costOfCredit = a.totalInterest + fee;
    const noFeePayment = payment(proceeds, v.rate, months);

    return {
      primary: { label: 'Monthly payment', value: usd(a.payment), n: a.payment, fmt: 'usd', sub: `${months} payments at ${pct(v.rate, 2)}` },
      summary: `You receive ${usd0(proceeds)} and repay ${usd0(a.totalPaid)}. Counting the ${usd0(fee)} fee, the true cost of the loan is an APR of ${pct(apr, 2)}.`,
      items: [
        { label: 'Money you receive', value: usd(proceeds), hint: added ? 'The fee is added on top of this' : `${usd0(principal)} minus the fee` },
        { label: 'Origination fee', value: usd(fee), hint: `${pct(v.fee, 2)} of ${usd(principal)}` },
        { label: 'Amount you repay interest on', value: usd(principal) },
        { label: 'APR including the fee', value: pct(apr, 2), hint: `Interest rate is ${pct(v.rate, 2)}`, tone: apr - v.rate >= 3 ? 'warn' : 'neutral' },
        { label: 'Total interest', value: usd(a.totalInterest) },
        { label: 'Total cost of borrowing', value: usd(costOfCredit), hint: 'Interest + fee' },
        { label: 'Total of payments', value: usd(a.totalPaid) },
      ],
      chart: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Money you receive', value: proceeds },
          { label: 'Origination fee', value: fee },
          { label: 'Interest', value: a.totalInterest },
        ].filter((s) => s.value > 0),
      },
      chartTitle: 'Where your payments go',
      table: {
        title: 'Payment schedule',
        columns: ['Month', 'Payment', 'Principal', 'Interest', 'Balance'],
        rows: a.rows.map((x) => [String(x.month), usd(x.payment), usd(x.principal), usd(x.interest), usd(x.balance)]),
      },
      steps: [
        added
          ? `Loan principal = ${usd(v.amount)} ÷ (1 − ${num(v.fee, 2)}%) = ${usd(principal)}, so that ${usd(v.amount)} is left after the ${usd(fee)} fee`
          : `Fee = ${usd(v.amount)} × ${num(v.fee, 2)}% = ${usd(fee)}   |   You receive ${usd(v.amount)} − ${usd(fee)} = ${usd(proceeds)}`,
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${months}`,
        r === 0
          ? `Payment = ${usd(principal)} ÷ ${months} = ${usd(a.payment)}`
          : `Payment = L × r ÷ (1 − (1 + r)^−n) = ${usd(principal)} × ${num(r, 7)} ÷ (1 − ${num(1 + r, 7)}^−${months}) = ${usd(a.payment)}`,
        `Total interest = ${usd(a.payment)} × ${months} − ${usd(principal)} = ${usd(a.totalInterest)}`,
        fee > 0
          ? `APR = the rate at which ${months} payments of ${usd(a.payment)} are worth the ${usd(proceeds)} you received = ${num(apr / 12, 4)}% a month × 12 = ${pct(apr, 2)}`
          : `With no fee, the APR equals the interest rate: ${pct(apr, 2)}`,
      ],
      notes: fee > 0 && !added ? [`To walk away with the full ${usd0(v.amount)}, you would need to borrow ${usd0(v.amount / (1 - v.fee / 100))}. A no-fee loan of ${usd0(proceeds)} at the same rate would cost ${usd(noFeePayment)} a month.`] : undefined,
    };
  },
  whatIf: [
    { label: 'No origination fee', change: (v) => ({ ...v, fee: 0 }) },
    { label: 'Rate 3 points lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 3, 0) }) },
    { label: '24-month term', change: (v) => ({ ...v, term: '24' }) },
    { label: '60-month term', change: (v) => ({ ...v, term: '60' }) },
  ],
};

export const page: CalcPage = {
  slug: 'personal-loan-calculator',
  name: 'Personal Loan Calculator',
  category: 'loans',
  title: 'Personal Loan Calculator: Payment, Fees & True APR',
  description:
    'Calculate a personal loan payment and total interest, see how much you receive after the origination fee, and get the true APR with the fee included.',
  intro: 'See your monthly payment, how much cash you actually receive after the origination fee, and the true APR once that fee is counted.',
  aliases: ['personal loan payment', 'origination fee', 'debt consolidation loan', 'unsecured loan', 'signature loan'],
  formula:
    'M = L × r ÷ (1 − (1 + r)^−n)\nNet proceeds = L − origination fee\n\nAPR = 12 × i, where i solves:\nNet proceeds = M × (1 − (1 + i)^−n) ÷ i',
  sections: [
    {
      heading: 'How to use the personal loan calculator',
      html: `<ol>
<li><strong>Loan amount.</strong> Enter the amount on the loan offer.</li>
<li><strong>Interest rate and term.</strong> Personal loans usually run 2 to 7 years at a fixed rate.</li>
<li><strong>Origination fee.</strong> Many lenders charge a one-time fee, commonly 1% to 10% of the loan. Enter 0 if your lender does not charge one.</li>
<li><strong>How the fee is charged.</strong> Most lenders take it out of the money they send you. Choose <em>Added to the loan</em> if you want to receive the full amount and have the fee financed on top.</li>
</ol>`,
    },
    {
      heading: 'Why the fee changes the real cost',
      html: `<p>When a fee is deducted, you pay interest on the full loan but only get to use part of it. The <strong>APR</strong> captures this. It is the yearly rate that makes your payments equal in value to the money you actually received, so it is always higher than the interest rate when there is a fee.</p>
<p>The same fee hurts more on a short loan, because the cost is spread over fewer months. Federal Truth in Lending rules require lenders to disclose the APR, which makes it the right number for comparing offers with different fees.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You take a <strong>$15,000</strong> loan at <strong>12%</strong> for 36 months with a <strong>5% origination fee</strong> taken from the loan.</p>
<ul>
<li>Fee: $15,000 × 5% = $750, so you receive <strong>$14,250</strong>.</li>
<li>Payment on the full $15,000: <strong>$498.21</strong> a month.</li>
<li>Total interest: $2,935.73. Interest plus fee: $3,685.73.</li>
<li>APR with the fee included: about <strong>15.6%</strong>, compared with the 12% interest rate.</li>
</ul>
<p>If you need the full $15,000 in hand, you would have to borrow $15,789.47 to cover the fee.</p>`,
    },
    {
      heading: 'Comparing personal loan offers',
      html: `<ul>
<li><strong>Compare APRs for the same term.</strong> A 10% loan with a 6% fee can cost more than a 12% loan with no fee.</li>
<li><strong>Prequalify with several lenders.</strong> Prequalification uses a soft credit check and does not affect your score.</li>
<li><strong>Check for prepayment penalties.</strong> Most personal loans do not have them, but confirm before signing.</li>
<li><strong>Consolidating cards?</strong> The loan only saves money if its APR is below your card rates and you stop adding to the cards. Compare with the <a href="/credit-card-payoff-calculator/">credit card payoff calculator</a>.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'What is an origination fee?',
      a: 'A one-time charge for processing the loan, usually 1% to 10% of the amount. Most lenders deduct it from the funds, so a $15,000 loan with a 5% fee pays out $14,250.',
    },
    {
      q: 'What is the monthly payment on a $10,000 personal loan?',
      a: 'At 12% it is $332.14 for 36 months or $222.44 for 60 months. A lower rate or longer term reduces the payment.',
    },
    {
      q: 'Why is the APR higher than the interest rate?',
      a: 'APR includes fees. A $15,000, 36-month loan at 12% with a 5% origination fee has an APR of about 15.6%. With no fees the two numbers are the same.',
    },
    {
      q: 'Does a longer term cost more?',
      a: 'Yes, in total. $15,000 at 12% costs $2,935.73 in interest over 36 months and $5,020 over 60 months, although the monthly payment falls from $498.21 to $333.67.',
    },
    {
      q: 'Can I pay off a personal loan early?',
      a: 'Usually yes, and you save the remaining interest. The origination fee is not refunded, so the effective APR you paid ends up higher than the one quoted.',
    },
  ],
  related: ['loan-calculator', 'apr-calculator', 'credit-card-payoff-calculator', 'debt-payoff-calculator', 'debt-to-income-calculator', 'auto-loan-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: What is a personal installment loan?', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-personal-installment-loan-en-2109/' },
    { label: 'Regulation Z (Truth in Lending), 12 CFR 1026.22: determination of APR', url: 'https://www.consumerfinance.gov/rules-policy/regulations/1026/22/' },
  ],
};
