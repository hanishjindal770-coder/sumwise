import type { CalcLogic, CalcPage } from '../lib/types';
import { pct, usd0 } from '../lib/format';
import { STATUS_LABEL, STATUS_OPTIONS, YEAR_OPTIONS, fed, ltcgTax, ordinaryTax } from '../lib/tax';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'year', label: 'Tax year', type: 'select', default: '2026', half: true, options: YEAR_OPTIONS, help: '2026 returns are filed in early 2027.' },
    { id: 'status', label: 'Filing status', type: 'select', default: 'single', half: true, options: STATUS_OPTIONS },
    { id: 'income', label: 'Wages and other ordinary income', type: 'number', default: 85000, min: 0, max: 1000000000, prefix: '$' },
    { id: 'gains', label: 'Long-term gains and qualified dividends', type: 'number', default: 0, min: 0, prefix: '$', optional: true },
    { id: 'adjust', label: 'Pre-tax contributions', type: 'number', default: 0, min: 0, prefix: '$', optional: true, help: 'Traditional 401(k), traditional IRA, HSA and similar.' },
    {
      id: 'deduction',
      label: 'Deduction',
      type: 'select',
      segmented: true,
      default: 'standard',
      options: [
        { value: 'standard', label: 'Standard' },
        { value: 'itemized', label: 'Itemized' },
      ],
    },
    { id: 'itemized', label: 'Itemized deductions', type: 'number', default: 20000, min: 0, prefix: '$', showIf: { deduction: 'itemized' } },
    {
      id: 'senior',
      label: 'Filers aged 65 or older',
      type: 'select',
      segmented: true,
      default: '0',
      options: [
        { value: '0', label: 'None' },
        { value: '1', label: 'One' },
        { value: '2', label: 'Both spouses' },
      ],
    },
    { id: 'kids', label: 'Children under 17', type: 'number', default: 0, min: 0, max: 20, optional: true, half: true },
    { id: 'deps', label: 'Other dependents', type: 'number', default: 0, min: 0, max: 20, optional: true, half: true },
    { id: 'withheld', label: 'Federal tax already withheld', type: 'number', default: 0, min: 0, prefix: '$', optional: true, help: 'From your W-2 box 2 or last pay stub. Shows your refund or balance due.' },
  ],
  compute(v) {
    const f = fed(v.year);
    const married = v.status === 'mfj' || v.status === 'mfs';
    const seniors = Math.min(Number(v.senior), v.status === 'mfj' ? 2 : 1);
    const agi = Math.max(0, v.income + v.gains - v.adjust);
    const extra65 = seniors * (married ? f.standardDeduction.additional65Married : f.standardDeduction.additional65Single);
    const standard = f.standardDeduction[v.status as 'single'] + extra65;
    const base = v.deduction === 'itemized' ? v.itemized : standard;
    // Senior deduction: $6,000 per eligible person (2025-2028), reduced by 6% of income above $75,000 ($150,000 joint). Not available to married filing separately.
    const seniorDed = v.status === 'mfs' ? 0 : Math.max(0, seniors * f.standardDeduction.seniorDeduction - seniors * 0.06 * Math.max(0, agi - (v.status === 'mfj' ? 150000 : 75000)));
    const deduction = base + seniorDed;
    const taxableTotal = Math.max(0, agi - deduction);
    const gainsTaxable = Math.min(v.gains, taxableTotal);
    const ordinary = taxableTotal - gainsTaxable;
    const ord = ordinaryTax(ordinary, v.status, v.year);
    const cg = ltcgTax(ordinary, gainsTaxable, v.status, v.year);
    const before = ord.tax + cg.tax;
    // Child tax credit: phases out by $50 per $1,000 of income over $200,000 ($400,000 joint).
    const phase = Math.ceil(Math.max(0, agi - (v.status === 'mfj' ? 400000 : 200000)) / 1000) * 50;
    const creditFull = Math.max(0, v.kids * f.childTaxCredit + v.deps * 500 - phase);
    const nonref = Math.min(before, creditFull);
    const refundable = Math.max(0, Math.min(creditFull - nonref, v.kids * f.childTaxCreditRefundableMax, 0.15 * Math.max(0, v.income - 2500)));
    const tax = before - nonref - refundable;
    const balance = tax - v.withheld;
    const gross = v.income + v.gains;
    const effective = gross > 0 ? (Math.max(tax, 0) / gross) * 100 : 0;

    return {
      primary: { label: `${v.year} federal income tax`, value: tax < 0 ? `−${usd0(-tax)}` : usd0(tax), n: tax, fmt: 'usd0', sub: v.withheld > 0 ? (balance > 0 ? `You owe ${usd0(balance)} after withholding` : `Refund of ${usd0(-balance)}`) : `${pct(effective, 1)} effective rate` },
      summary: `Your top dollar is taxed at ${pct(ord.marginal * 100, 0)}, but your tax works out to ${pct(effective, 1)} of your total income${tax < 0 ? ' and the refundable child tax credit pays you the difference' : ''}.`,
      items: [
        { label: 'Adjusted gross income', value: usd0(agi) },
        { label: v.deduction === 'itemized' ? 'Itemized deductions' : 'Standard deduction', value: '−' + usd0(base), hint: extra65 > 0 && v.deduction === 'standard' ? `Includes ${usd0(extra65)} for age 65+` : undefined },
        ...(seniorDed > 0 ? [{ label: 'Senior deduction', value: '−' + usd0(seniorDed), hint: 'Up to $6,000 per person, 2025 to 2028' }] : []),
        { label: 'Taxable income', value: usd0(taxableTotal) },
        { label: 'Tax on ordinary income', value: usd0(ord.tax) },
        ...(v.gains > 0 ? [{ label: 'Tax on long-term gains', value: usd0(cg.tax), hint: '0%, 15% or 20% rates' }] : []),
        ...(nonref + refundable > 0 ? [{ label: 'Child and dependent credits', value: '−' + usd0(nonref + refundable), tone: 'good' as const }] : []),
        { label: 'Marginal tax rate', value: pct(ord.marginal * 100, 0) },
        { label: 'Effective tax rate', value: pct(effective, 1), hint: 'Tax ÷ total income' },
        ...(v.withheld > 0 ? [{ label: balance > 0 ? 'Balance due' : 'Estimated refund', value: usd0(Math.abs(balance)), tone: balance > 0 ? ('bad' as const) : ('good' as const) }] : []),
      ],
      chart: {
        type: 'bars',
        format: 'usd0',
        bars: ord.rows.filter((r) => r.amount > 0).map((r) => ({ label: `${pct(r.rate * 100, 0)} bracket`, value: r.tax })),
      },
      chartTitle: 'Tax owed in each bracket',
      table: {
        title: `How the ${v.year} brackets apply to you`,
        columns: ['Bracket', `Taxable income range (${STATUS_LABEL[v.status]})`, 'Your income in bracket', 'Tax'],
        rows: ord.rows.map((r) => [pct(r.rate * 100, 0), Number.isFinite(r.to) ? `${usd0(r.from)} to ${usd0(r.to)}` : `Over ${usd0(r.from)}`, usd0(r.amount), usd0(r.tax)]),
      },
      steps: [
        v.gains > 0 || v.adjust > 0 ? `Adjusted gross income = ${usd0(v.income)}${v.gains > 0 ? ` + ${usd0(v.gains)} gains` : ''}${v.adjust > 0 ? ` − ${usd0(v.adjust)} pre-tax contributions` : ''} = ${usd0(agi)}` : `Adjusted gross income = ${usd0(agi)}`,
        `Taxable income = ${usd0(agi)} − ${usd0(deduction)} deductions = ${usd0(taxableTotal)}`,
        ...ord.rows.filter((r) => r.amount > 0).map((r) => `${pct(r.rate * 100, 0)} × ${usd0(r.amount)} = ${usd0(r.tax)}`),
        ...(v.gains > 0 ? [`Long-term gains of ${usd0(gainsTaxable)} taxed at 0/15/20% = ${usd0(cg.tax)}`] : []),
        `Total tax${nonref + refundable > 0 ? ` = ${usd0(before)} − ${usd0(nonref + refundable)} credits` : ''} = ${tax < 0 ? '−' + usd0(-tax) : usd0(tax)}`,
      ],
      notes: ['Covers federal income tax only. It does not include state tax, Social Security and Medicare, the alternative minimum tax, the net investment income tax or credits other than the child and dependent credits.'],
    };
  },
  whatIf: [
    { label: 'Put $5,000 more in a 401(k) or IRA', change: (v) => ({ ...v, adjust: v.adjust + 5000 }) },
    { label: 'Earn $10,000 more', change: (v) => ({ ...v, income: v.income + 10000 }) },
    { label: 'Married filing jointly', change: (v) => ({ ...v, status: 'mfj' }) },
  ],
};

export const page: CalcPage = {
  slug: 'income-tax-calculator',
  name: 'Income Tax Calculator',
  category: 'tax-pay',
  title: 'Federal Income Tax Calculator for 2026 & 2027',
  description:
    'Free federal income tax calculator with 2026 and 2027 IRS brackets. Estimate your tax, refund, marginal and effective rate, bracket by bracket.',
  intro: 'Estimate your federal income tax and refund using the official 2026 and 2027 brackets, and see how much of your income falls in each bracket.',
  popular: true,
  aliases: ['tax calculator', 'federal tax', 'tax refund', 'tax bracket', 'irs', 'tax estimator', '1040'],
  formula: 'Taxable income = income − adjustments − (standard or itemized deduction)\nTax = sum over brackets of (income inside the bracket × bracket rate) − credits',
  sections: [
    {
      heading: 'How federal income tax is calculated',
      html: `<ol>
<li><strong>Total your income</strong> and subtract pre-tax contributions such as a traditional 401(k), traditional IRA or HSA. The result is your adjusted gross income (AGI).</li>
<li><strong>Subtract a deduction.</strong> Most people take the standard deduction. Itemize only if your mortgage interest, state and local taxes, charitable gifts and other itemized amounts add up to more.</li>
<li><strong>Apply the brackets.</strong> The US uses marginal rates. Moving into a higher bracket only raises the rate on the dollars above that threshold, never on your whole income.</li>
<li><strong>Subtract credits</strong> such as the child tax credit, which reduce the tax itself dollar for dollar.</li>
<li><strong>Compare with what was withheld</strong> to find your refund or balance due.</li>
</ol>`,
    },
    {
      heading: 'Standard deduction and brackets',
      html: `<table><thead><tr><th>Filing status</th><th>2026 standard deduction</th><th>2027 standard deduction</th></tr></thead><tbody>
<tr><td>Single or married filing separately</td><td>$16,100</td><td>$16,600</td></tr>
<tr><td>Married filing jointly</td><td>$32,200</td><td>$33,200</td></tr>
<tr><td>Head of household</td><td>$24,150</td><td>$24,925</td></tr>
</tbody></table>
<p>Filers aged 65 or older add $2,050 (2026) or $2,100 (2027) if unmarried, or $1,650 or $1,700 per spouse if married. From 2025 through 2028 there is also a separate senior deduction of up to $6,000 per person, which shrinks for incomes above $75,000 (single) or $150,000 (joint).</p>
<p>The seven rates are 10%, 12%, 22%, 24%, 32%, 35% and 37%. The table under the calculator shows the exact thresholds for your filing status and year.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A single filer with $85,000 of wages in 2026 takes the $16,100 standard deduction, leaving $68,900 of taxable income.</p>
<ul>
<li>10% on the first $12,400 = $1,240</li>
<li>12% on the next $38,000 (up to $50,400) = $4,560</li>
<li>22% on the remaining $18,500 = $4,070</li>
</ul>
<p>Total federal income tax is <strong>$9,870</strong>. The marginal rate is 22%, but the effective rate is 11.6% of the $85,000 income.</p>`,
    },
    {
      heading: 'Ways to lower your tax bill',
      html: `<ul>
<li><strong>Contribute to a traditional 401(k) or IRA.</strong> In the 22% bracket, each $1,000 contributed saves $220 in federal tax.</li>
<li><strong>Use an HSA</strong> if you have a qualifying high-deductible health plan. Contributions are deductible and withdrawals for medical costs are tax-free.</li>
<li><strong>Claim every credit you qualify for.</strong> The child tax credit is $2,200 per child for 2026 and $2,300 for 2027.</li>
<li><strong>Hold investments over a year</strong> so gains are taxed at the lower long-term rates.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'What are the federal tax brackets for 2026?', a: 'For single filers in 2026: 10% up to $12,400 of taxable income, 12% to $50,400, 22% to $105,700, 24% to $201,775, 32% to $256,225, 35% to $640,600 and 37% above that. Joint filers’ thresholds are double through the 32% bracket.' },
    { q: 'What is the difference between marginal and effective tax rate?', a: 'Your marginal rate is the rate on your last dollar of income. Your effective rate is your total tax divided by your total income. The effective rate is always lower because the first dollars are taxed at lower rates or not at all.' },
    { q: 'Will a raise push me into a higher bracket and lower my take-home pay?', a: 'No. Only the income above the bracket threshold is taxed at the higher rate. A raise always increases your after-tax income.' },
    { q: 'Should I itemize or take the standard deduction?', a: 'Take whichever is larger. About nine in ten filers take the standard deduction. Itemizing tends to pay off for homeowners with large mortgage interest and state tax bills or for people who give a lot to charity.' },
    { q: 'When are 2026 taxes due?', a: 'Federal returns for tax year 2026 are due April 15, 2027. An extension gives you until October 15, 2027 to file, but any tax owed is still due in April.' },
    { q: 'How are capital gains taxed?', a: 'Gains on assets held over a year are taxed at 0%, 15% or 20% depending on your taxable income. Gains on assets held a year or less are taxed as ordinary income. See the <a href="/capital-gains-tax-calculator/">capital gains tax calculator</a>.' },
  ],
  related: ['paycheck-calculator', 'capital-gains-tax-calculator', 'self-employment-tax-calculator', 'sales-tax-calculator', '401k-calculator', 'salary-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'IRS Rev. Proc. 2025-32: inflation adjustments for tax year 2026', url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf' },
    { label: 'IRS: Federal income tax rates and brackets', url: 'https://www.irs.gov/filing/federal-income-tax-rates-and-brackets' },
    { label: 'IRS: Child Tax Credit', url: 'https://www.irs.gov/credits-deductions/individuals/child-tax-credit' },
  ],
};
