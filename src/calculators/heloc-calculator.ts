import type { CalcLogic, CalcPage } from '../lib/types';
import { amortize, byYear } from '../lib/finance';
import { num, pct, usd, usd0 } from '../lib/format';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'value', label: 'Home value', type: 'number', default: 450000, min: 1000, max: 100000000, prefix: '$', half: true },
    { id: 'mortgage', label: 'Mortgage balance', type: 'number', default: 250000, min: 0, prefix: '$', optional: true, half: true },
    { id: 'cltv', label: 'Maximum combined loan-to-value', type: 'number', default: 85, min: 1, max: 100, suffix: '%', help: 'Most lenders cap total borrowing at 80% to 90% of the home’s value.' },
    { id: 'draw', label: 'Amount you plan to draw', type: 'number', default: 50000, min: 1, max: 100000000, prefix: '$', half: true },
    { id: 'rate', label: 'HELOC interest rate', type: 'number', default: 8.5, min: 0, max: 30, suffix: '%', half: true, help: 'Variable. Usually the prime rate plus a margin.' },
    {
      id: 'drawyears',
      label: 'Draw period',
      type: 'select',
      half: true,
      default: '10',
      options: [
        { value: '5', label: '5 years' },
        { value: '10', label: '10 years' },
        { value: '15', label: '15 years' },
      ],
    },
    {
      id: 'repayyears',
      label: 'Repayment period',
      type: 'select',
      half: true,
      default: '20',
      options: [
        { value: '10', label: '10 years' },
        { value: '15', label: '15 years' },
        { value: '20', label: '20 years' },
      ],
    },
  ],
  compute(v) {
    const limit = (v.value * v.cltv) / 100;
    const line = limit - v.mortgage;
    const equity = v.value - v.mortgage;
    if (line <= 0) {
      return {
        error: `Your mortgage balance (${usd0(v.mortgage)}) is already at or above ${pct(v.cltv, 1)} of the home’s value (${usd0(limit)}), so there is no room for a credit line. Lower the balance or raise the limit percent.`,
      };
    }
    if (v.draw > line + 0.005) {
      return { error: `The draw of ${usd0(v.draw)} is more than the available credit line of ${usd0(line)}. Enter a draw of ${usd0(Math.floor(line))} or less.` };
    }
    const r = v.rate / 100 / 12;
    const drawMonths = Number(v.drawyears) * 12;
    const repayMonths = Number(v.repayyears) * 12;
    const interestOnly = v.draw * r;
    const repay = amortize(v.draw, v.rate, repayMonths);
    const drawInterest = interestOnly * drawMonths;
    const totalInterest = drawInterest + repay.totalInterest;
    const jump = repay.payment - interestOnly;
    const cltvAfter = ((v.mortgage + v.draw) / v.value) * 100;
    const upRate = v.rate + 2;
    const repayYears = byYear(repay.rows);
    const dy = Number(v.drawyears);

    return {
      primary: {
        label: 'Payment during the draw period',
        value: usd(interestOnly),
        n: interestOnly,
        fmt: 'usd',
        sub: `Interest only on ${usd0(v.draw)}; rises to ${usd(repay.payment)} in the repayment period`,
      },
      summary: `Your home supports a credit line of up to ${usd0(line)}. Drawing ${usd0(v.draw)} at ${pct(v.rate, 2)} costs ${usd(interestOnly)} a month for ${v.drawyears} years, then ${usd(repay.payment)} a month for ${v.repayyears} years.`,
      items: [
        { label: 'Available credit line', value: usd0(line), hint: `${pct(v.cltv, 1)} of ${usd0(v.value)} minus the ${usd0(v.mortgage)} mortgage`, tone: 'good' },
        { label: 'Home equity', value: usd0(equity), hint: `${pct((equity / v.value) * 100, 1)} of the home’s value` },
        { label: 'Repayment-period payment', value: usd(repay.payment), hint: `Principal and interest over ${v.repayyears} years` },
        { label: 'Payment increase at repayment', value: usd(jump), hint: `${interestOnly > 0 ? num(repay.payment / interestOnly, 2) + ' times the draw-period payment' : 'Principal payments begin'}`, tone: 'warn' },
        { label: 'Combined loan-to-value after the draw', value: pct(cltvAfter, 1), hint: `${usd0(v.mortgage + v.draw)} owed on a ${usd0(v.value)} home` },
        { label: 'Credit line left unused', value: usd0(line - v.draw) },
        { label: 'Interest during the draw period', value: usd0(drawInterest) },
        { label: 'Interest during repayment', value: usd0(repay.totalInterest) },
        { label: 'Total interest', value: usd0(totalInterest), hint: 'If the balance and rate stay the same' },
        { label: `Draw payment if the rate rises to ${pct(upRate, 2)}`, value: usd((v.draw * upRate) / 1200), hint: 'HELOC rates are variable' },
      ],
      chart: {
        type: 'line',
        format: 'usd0',
        xLabels: ['Now', ...Array.from({ length: dy }, (_, i) => `Yr ${i + 1}`), ...repayYears.map((y) => `Yr ${dy + y.year}`)],
        series: [{ label: 'HELOC balance', values: [v.draw, ...Array.from({ length: dy }, () => v.draw), ...repayYears.map((y) => y.balance)] }],
      },
      chartTitle: 'Balance through the draw and repayment periods',
      chart2: {
        type: 'bars',
        format: 'usd',
        bars: [
          { label: `Draw period (years 1 to ${dy})`, value: interestOnly },
          { label: `Repayment (years ${dy + 1} to ${dy + Number(v.repayyears)})`, value: repay.payment },
        ],
      },
      chart2Title: 'Monthly payment in each phase',
      steps: [
        `Borrowing limit = ${usd0(v.value)} × ${num(v.cltv, 2)}% = ${usd0(limit)}`,
        `Available line = ${usd0(limit)} − ${usd0(v.mortgage)} mortgage = ${usd0(line)}`,
        `Draw-period payment = ${usd0(v.draw)} × ${num(v.rate, 3)}% ÷ 12 = ${usd(interestOnly)} (interest only)`,
        r === 0
          ? `Repayment payment = ${usd0(v.draw)} ÷ ${repayMonths} = ${usd(repay.payment)}`
          : `Repayment payment = ${usd0(v.draw)} × r ÷ (1 − (1 + r)^−${repayMonths}) with r = ${num(r, 7)} = ${usd(repay.payment)}`,
        `Total interest = ${usd(interestOnly)} × ${drawMonths} + ${usd0(repay.totalInterest)} = ${usd0(totalInterest)}`,
      ],
      notes: ['Assumes you draw the full amount at the start, pay interest only during the draw period and the rate does not change. Real HELOC rates move with the prime rate.'],
    };
  },
  whatIf: [
    { label: 'Rate 2 points higher', change: (v) => ({ ...v, rate: v.rate + 2 }) },
    { label: 'Rate 1 point lower', change: (v) => ({ ...v, rate: Math.max(v.rate - 1, 0) }) },
    { label: 'Draw half as much', change: (v) => ({ ...v, draw: Math.max(Math.round(v.draw / 2), 1) }) },
  ],
};

export const page: CalcPage = {
  slug: 'heloc-calculator',
  name: 'HELOC Calculator',
  category: 'loans',
  title: 'HELOC Calculator: Credit Line & Monthly Payments',
  description:
    'Estimate how much you can borrow with a home equity line of credit and what it costs: interest-only payments in the draw period and full payments after.',
  intro: 'Find the credit line your home equity supports, then see the interest-only payment during the draw period and the higher payment once repayment begins.',
  aliases: ['home equity line of credit', 'home equity calculator', 'heloc payment', 'home equity loan', 'cltv calculator', 'how much equity can i borrow'],
  formula:
    'Available line = home value × max CLTV % − mortgage balance\nDraw-period payment = amount drawn × rate ÷ 12\nRepayment payment = D × r ÷ (1 − (1 + r)^−n)\n\nD = amount drawn, r = rate ÷ 12, n = months in the repayment period',
  sections: [
    {
      heading: 'How a HELOC works',
      html: `<p>A home equity line of credit is a revolving credit line secured by your home, sitting behind your first mortgage. It has two phases:</p>
<ul>
<li><strong>Draw period,</strong> commonly 10 years. You can borrow, repay and borrow again up to the limit. Most lenders require only interest payments on what you have drawn.</li>
<li><strong>Repayment period,</strong> commonly 10 to 20 years. Borrowing stops and the balance is paid down with principal and interest payments.</li>
</ul>
<p>The rate is usually variable, set at the prime rate plus a margin, so the payment changes when rates change.</p>`,
    },
    {
      heading: 'How much you can borrow',
      html: `<p>Lenders limit the <strong>combined loan-to-value ratio</strong> (CLTV): your mortgage plus the HELOC, divided by the home’s appraised value. The cap is commonly 80% to 85%, and some lenders go to 90% for strong credit.</p>
<p>Available line = home value × CLTV limit − mortgage balance.</p>
<p>The lender also checks your credit score and <a href="/debt-to-income-calculator/">debt-to-income ratio</a>, so the approved line can be smaller than this figure.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Your home is worth <strong>$450,000</strong> and you owe <strong>$250,000</strong>. With an 85% CLTV limit:</p>
<ul>
<li>Borrowing limit: $450,000 × 85% = $382,500</li>
<li>Available line: $382,500 − $250,000 = <strong>$132,500</strong></li>
</ul>
<p>You draw $50,000 at 8.5%. During the 10-year draw period the interest-only payment is $50,000 × 8.5% ÷ 12 = <strong>$354.17</strong>. When the 20-year repayment period starts, the payment rises to <strong>$433.91</strong>.</p>
<p>If the balance and rate never changed, interest would total $42,500 during the draw period and about $54,139 during repayment.</p>`,
    },
    {
      heading: 'Things to watch',
      html: `<ul>
<li><strong>Payment shock.</strong> The jump from interest-only to full payments is larger when the repayment period is short. Paying some principal during the draw period softens it.</li>
<li><strong>Rate risk.</strong> A two-point rise adds $83.33 a month to the interest on a $50,000 balance.</li>
<li><strong>Your home is the collateral.</strong> Missing payments can lead to foreclosure.</li>
<li><strong>Fees.</strong> Ask about annual fees, early-closure fees and minimum draw requirements.</li>
<li><strong>Alternatives.</strong> A home equity loan gives a fixed rate and payment. A <a href="/mortgage-refinance-calculator/">cash-out refinance</a> replaces the first mortgage, which matters if your current rate is low.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'How much HELOC can I get?',
      a: 'Multiply your home’s value by the lender’s CLTV limit, usually 80% to 85%, and subtract your mortgage balance. A $450,000 home with a $250,000 mortgage and an 85% limit supports a line of up to $132,500.',
    },
    {
      q: 'What is the monthly payment on a $50,000 HELOC?',
      a: 'At 8.5%, the interest-only payment in the draw period is $354.17. In a 20-year repayment period the payment is $433.91; in a 10-year repayment period it is $619.93.',
    },
    {
      q: 'What is the difference between a HELOC and a home equity loan?',
      a: 'A HELOC is a revolving line with a variable rate that you draw from as needed. A home equity loan pays out a lump sum at a fixed rate with level payments from the start.',
    },
    {
      q: 'Is HELOC interest tax deductible?',
      a: 'Interest can be deductible if you itemize and the money is used to buy, build or substantially improve the home that secures the loan, within the IRS limits on total mortgage debt. Interest on money used for other purposes is not deductible.',
    },
    {
      q: 'Can I pay principal during the draw period?',
      a: 'Yes, in most cases. Paying principal lowers the balance, the interest charge and the later repayment-period payment. Check your agreement for any early-closure fee.',
    },
  ],
  related: ['mortgage-refinance-calculator', 'mortgage-calculator', 'debt-to-income-calculator', 'loan-calculator', 'mortgage-payoff-calculator', 'personal-loan-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Consumer Financial Protection Bureau: What you should know about home equity lines of credit', url: 'https://www.consumerfinance.gov/consumer-tools/mortgages/answers/key-terms/#home-equity-line-of-credit-heloc' },
    { label: 'IRS Publication 936: Home Mortgage Interest Deduction', url: 'https://www.irs.gov/publications/p936' },
  ],
};
