import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { amortize, solveRate } from '../lib/finance';
import { num, pct, usd, usd0 } from '../lib/format';

function monthsOf(v: Values): number {
  return Math.round(v.termunit === 'months' ? v.term : v.term * 12);
}

/** Present value of `n` payments of `pmt` at periodic rate `r`. */
function pv(pmt: number, r: number, n: number): number {
  return r === 0 ? pmt * n : (pmt * (1 - Math.pow(1 + r, -n))) / r;
}

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'amount', label: 'Loan amount', type: 'number', default: 250000, min: 100, max: 100000000, prefix: '$' },
    { id: 'rate', label: 'Interest rate', type: 'number', default: 6.75, min: 0, max: 100, suffix: '%', help: 'The nominal (note) rate that sets the payment.' },
    { id: 'term', label: 'Loan term', type: 'number', default: 30, min: 1, max: 600, half: true },
    {
      id: 'termunit',
      label: 'Term in',
      type: 'select',
      segmented: true,
      half: true,
      default: 'years',
      options: [
        { value: 'years', label: 'Years' },
        { value: 'months', label: 'Months' },
      ],
    },
    { id: 'fees', label: 'Upfront fees and points', type: 'number', default: 6000, min: 0, prefix: '$', optional: true, help: 'Origination fee, discount points and other lender charges.' },
    {
      id: 'feemode',
      label: 'Fees are',
      type: 'select',
      segmented: true,
      default: 'paid',
      options: [
        { value: 'paid', label: 'Paid at closing' },
        { value: 'financed', label: 'Added to the loan' },
      ],
    },
  ],
  compute(v) {
    const months = monthsOf(v);
    if (months < 1) return { error: 'Enter a loan term of at least one month.' };
    if (months > 600) return { error: 'Enter a loan term of 50 years (600 months) or less.' };
    const financed = v.feemode === 'financed';
    // Either way the borrower gets the use of `received` and repays `principal`.
    const principal = financed ? v.amount + v.fees : v.amount;
    const received = financed ? v.amount : v.amount - v.fees;
    if (received <= 0) return { error: 'The fees are as large as the loan. Enter fees smaller than the loan amount.' };
    const a = amortize(principal, v.rate, months);
    const r = v.rate / 100 / 12;
    let apr = v.rate;
    if (v.fees > 0) {
      const m = solveRate((x) => pv(a.payment, x, months) - received, 0, 1);
      if (!Number.isFinite(m)) return { error: 'The APR cannot be worked out for these inputs. Check that the fees are much smaller than the loan.' };
      apr = m * 12 * 100;
    }
    const ear = (Math.pow(1 + apr / 100 / 12, 12) - 1) * 100;
    const finance = a.totalInterest + v.fees;

    return {
      primary: { label: 'APR', value: pct(apr, 3), n: apr, fmt: 'pct', sub: `${pct(v.rate, 3)} interest rate + ${usd0(v.fees)} in fees` },
      summary:
        v.fees > 0
          ? `The ${usd0(v.fees)} in fees raises the cost of this loan from a ${pct(v.rate, 3)} interest rate to a ${pct(apr, 3)} APR, a difference of ${num(apr - v.rate, 3)} percentage points.`
          : `With no fees, the APR equals the interest rate of ${pct(v.rate, 3)}.`,
      items: [
        { label: 'Monthly payment', value: usd(a.payment), hint: `On ${usd0(principal)} at ${pct(v.rate, 3)}` },
        { label: 'Amount financed', value: usd(received), hint: financed ? 'Cash you receive; fees are added to the loan balance' : 'Loan amount minus the fees you pay up front' },
        { label: 'Total interest', value: usd(a.totalInterest) },
        { label: 'Finance charge', value: usd(finance), hint: 'Interest + fees' },
        { label: 'Total of payments', value: usd(a.totalPaid) },
        { label: 'APR minus interest rate', value: `${num(apr - v.rate, 3)} points` },
        { label: 'Effective annual rate', value: pct(ear, 3), hint: 'The APR with monthly compounding included' },
      ],
      chart: {
        type: 'bars',
        format: 'pct',
        bars: [
          { label: 'Interest rate', value: v.rate, display: pct(v.rate, 3) },
          { label: 'APR', value: apr, display: pct(apr, 3) },
          { label: 'Effective annual rate', value: ear, display: pct(ear, 3) },
        ],
      },
      chartTitle: 'Rate before and after fees',
      steps: [
        `Monthly rate r = ${num(v.rate, 3)}% ÷ 12 = ${num(r * 100, 5)}%   |   Payments n = ${months}`,
        `Payment = ${usd(principal)} × r ÷ (1 − (1 + r)^−n) = ${usd(a.payment)}`,
        financed ? `Amount financed = ${usd(principal)} balance − ${usd(v.fees)} fees = ${usd(received)}` : `Amount financed = ${usd(v.amount)} − ${usd(v.fees)} fees = ${usd(received)}`,
        v.fees > 0
          ? `Find the monthly rate i where ${usd(a.payment)} × (1 − (1 + i)^−${months}) ÷ i = ${usd(received)}. Solving gives i = ${num(apr / 12, 5)}%`
          : `No fees, so i = r = ${num(apr / 12, 5)}%`,
        `APR = i × 12 = ${num(apr / 12, 5)}% × 12 = ${pct(apr, 3)}`,
      ],
      notes: ['This is the APR if you keep the loan for its full term. Paying off or refinancing early spreads the fees over fewer months and makes the effective rate higher.'],
    };
  },
  whatIf: [
    { label: 'No fees', change: (v) => ({ ...v, fees: 0 }) },
    { label: 'Fees doubled', change: (v) => ({ ...v, fees: v.fees * 2 }) },
    { label: 'Rate 0.25 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 0.25, 0) }) },
    { label: 'Term cut in half', change: (v) => ({ ...v, termunit: 'months', term: Math.max(Math.round(monthsOf(v) / 2), 1) }) },
  ],
};

export const page: CalcPage = {
  slug: 'apr-calculator',
  name: 'APR Calculator',
  category: 'loans',
  title: 'APR Calculator: True Loan Cost with Fees Included',
  description:
    'Convert an interest rate plus lender fees into an APR. Enter the loan amount, rate, term and upfront fees to see the true yearly cost of borrowing.',
  intro: 'Turn an interest rate and a list of fees into one comparable number: the annual percentage rate.',
  aliases: ['annual percentage rate', 'apr vs interest rate', 'loan apr', 'mortgage apr', 'effective interest rate'],
  formula:
    'Payment M = L × r ÷ (1 − (1 + r)^−n)\n\nAPR = 12 × i, where i solves:\nL − fees = M × (1 − (1 + i)^−n) ÷ i\n\nL = loan amount, r = interest rate ÷ 12, n = number of payments',
  sections: [
    {
      heading: 'What APR measures',
      html: `<p>The <strong>interest rate</strong> determines your payment. The <strong>annual percentage rate</strong> (APR) measures the total cost of the loan per year, counting the fees you pay to get it. When a loan has fees, you repay the full loan amount but effectively receive less, so the APR is higher than the interest rate.</p>
<p>Under the Truth in Lending Act, US lenders must disclose the APR on consumer loans. That makes it the standard way to compare two offers with different mixes of rate and fees.</p>`,
    },
    {
      heading: 'How to use the APR calculator',
      html: `<ol>
<li><strong>Loan amount, rate and term.</strong> Take these from the loan offer.</li>
<li><strong>Upfront fees.</strong> Add the lender charges that count as finance charges: origination and underwriting fees, discount points, mortgage broker fees and prepaid interest. For a mortgage, third-party costs such as the appraisal, title insurance and recording fees are generally left out of the APR.</li>
<li><strong>How fees are paid.</strong> Choose whether you pay them at closing or add them to the loan balance.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A <strong>$250,000</strong> mortgage at <strong>6.75%</strong> for 30 years has a payment of $1,621.50. With <strong>$6,000</strong> in fees paid at closing, the amount you effectively receive is $244,000.</p>
<p>The APR is the rate at which 360 payments of $1,621.50 pay off a $244,000 loan. There is no formula that isolates this rate, so the calculator tries values until the two sides match. The result is a monthly rate of 0.5824%, which is an APR of about <strong>6.989%</strong>, roughly 0.24 points above the interest rate.</p>
<p>The same $6,000 on a 15-year loan would push the APR higher, because the cost is spread over half as many payments.</p>`,
    },
    {
      heading: 'Using APR to compare loans',
      html: `<ul>
<li><strong>Compare loans of the same type and term.</strong> APRs for a 15-year and a 30-year loan are not directly comparable.</li>
<li><strong>Think about how long you will keep the loan.</strong> APR assumes the full term. If you expect to sell or refinance in a few years, a loan with a slightly higher rate and low fees can cost less than one with a low rate and high fees.</li>
<li><strong>Adjustable-rate loans:</strong> the APR is based on assumptions about future rates, so treat it as an estimate.</li>
<li><strong>Credit cards:</strong> the APR is simply the interest rate. Card fees are not part of it.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'What is the difference between APR and interest rate?',
      a: 'The interest rate is the charge for borrowing the principal and sets your payment. APR adds lender fees to that cost and expresses the total as a yearly rate. With no fees the two are equal.',
    },
    {
      q: 'How do you calculate APR?',
      a: 'Find the loan payment from the interest rate, subtract the fees from the loan amount, then solve for the rate at which those payments repay that reduced amount. Multiply the monthly rate by 12.',
    },
    {
      q: 'Is a lower APR always better?',
      a: 'For loans you will keep to the end, usually yes. If you will pay the loan off early, upfront fees weigh more heavily than APR suggests, so a low-fee loan can win even with a higher APR.',
    },
    {
      q: 'What is the difference between APR and APY?',
      a: 'APR is a simple yearly rate that ignores compounding within the year. APY, or effective annual rate, includes it. A 12% APR compounded monthly is a 12.68% effective annual rate. See the <a href="/apy-calculator/">APY calculator</a>.',
    },
    {
      q: 'Do discount points change the APR?',
      a: 'Yes. Points are prepaid interest, so they count as a fee. Buying points lowers the interest rate and payment, and the APR shows whether the trade is worth it over the full term.',
    },
  ],
  related: ['loan-calculator', 'personal-loan-calculator', 'mortgage-calculator', 'mortgage-refinance-calculator', 'apy-calculator', 'auto-loan-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Regulation Z (Truth in Lending), 12 CFR 1026.22: determination of APR', url: 'https://www.consumerfinance.gov/rules-policy/regulations/1026/22/' },
    { label: 'Consumer Financial Protection Bureau: interest rate vs. APR', url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-the-difference-between-a-mortgage-interest-rate-and-an-apr-en-135/' },
  ],
};
