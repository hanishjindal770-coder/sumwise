import type { CalcLogic, CalcPage } from '../lib/types';
import { pct, usd0 } from '../lib/format';
import { STATUS_OPTIONS, YEAR_OPTIONS, fed, ordinaryTax, type Status } from '../lib/tax';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'profit', label: 'Net self-employment profit', type: 'number', default: 80000, min: 0, max: 1000000000, prefix: '$', help: 'Business income minus business expenses (Schedule C line 31).' },
    { id: 'wages', label: 'W-2 wages from a job', type: 'number', default: 0, min: 0, prefix: '$', optional: true, help: 'Wages already had Social Security tax withheld, which lowers the cap left for self-employment income.' },
    { id: 'status', label: 'Filing status', type: 'select', default: 'single', half: true, options: STATUS_OPTIONS },
    { id: 'year', label: 'Tax year', type: 'select', default: '2027', half: true, options: YEAR_OPTIONS },
  ],
  compute(v) {
    const f = fed(v.year);
    const base = v.profit * 0.9235;
    if (base < 400) {
      return {
        primary: { label: 'Self-employment tax', value: usd0(0), n: 0, fmt: 'usd0', sub: 'Below the $400 filing threshold', tone: 'good' },
        summary: 'Self-employment tax applies only when net earnings are $400 or more. Income tax may still be due.',
        steps: [`Net earnings = ${usd0(v.profit)} × 92.35% = ${usd0(base)}, which is under $400`],
      };
    }
    const ssRoom = Math.max(0, f.fica.ssWageBase - v.wages);
    const ss = Math.min(base, ssRoom) * 0.124;
    const medicare = base * 0.029;
    const addl = Math.max(0, base + v.wages - f.fica.addlMedicareThreshold[v.status as Status]) > 0 ? Math.min(base, Math.max(0, base + v.wages - f.fica.addlMedicareThreshold[v.status as Status])) * 0.009 : 0;
    const se = ss + medicare;
    const half = se / 2;
    const std = f.standardDeduction[v.status as Status];
    const taxable = Math.max(0, v.profit + v.wages - half - std);
    const income = ordinaryTax(taxable, v.status, v.year);
    const wageOnly = ordinaryTax(Math.max(0, v.wages - std), v.status, v.year).tax;
    const incomeOnProfit = Math.max(0, income.tax - wageOnly);
    const total = se + addl + incomeOnProfit;
    return {
      primary: { label: 'Self-employment tax', value: usd0(se + addl), n: se + addl, fmt: 'usd0', sub: `${pct(((se + addl) / v.profit) * 100, 1)} of your net profit` },
      summary: `Set aside about ${usd0(total)} for the year, or ${usd0(total / 4)} per quarterly estimated payment, to cover self-employment tax plus federal income tax on this profit.`,
      items: [
        { label: 'Social Security (12.4%)', value: usd0(ss), hint: `On earnings up to ${usd0(f.fica.ssWageBase)}` },
        { label: 'Medicare (2.9%)', value: usd0(medicare) },
        ...(addl > 0 ? [{ label: 'Additional Medicare tax (0.9%)', value: usd0(addl) }] : []),
        { label: 'Deductible half of SE tax', value: usd0(half), hint: 'Reduces your income tax, not the SE tax' },
        { label: 'Estimated federal income tax on profit', value: usd0(incomeOnProfit), hint: `${pct(income.marginal * 100, 0)} marginal bracket, standard deduction` },
        { label: 'Total federal tax on this profit', value: usd0(total) },
        { label: 'Quarterly estimated payment', value: usd0(total / 4) },
        { label: 'Share of profit to set aside', value: pct((total / v.profit) * 100, 0) },
      ],
      chart: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Profit you keep', value: Math.max(0, v.profit - total) },
          { label: 'Self-employment tax', value: se + addl },
          { label: 'Federal income tax', value: incomeOnProfit },
        ],
      },
      chartTitle: 'Where your profit goes',
      steps: [
        `Net earnings subject to SE tax = ${usd0(v.profit)} × 92.35% = ${usd0(base)}`,
        `Social Security = 12.4% × ${usd0(Math.min(base, ssRoom))} = ${usd0(ss)}${v.wages > 0 ? ` (cap of ${usd0(f.fica.ssWageBase)} less ${usd0(v.wages)} of wages)` : ''}`,
        `Medicare = 2.9% × ${usd0(base)} = ${usd0(medicare)}`,
        `Self-employment tax = ${usd0(ss)} + ${usd0(medicare)}${addl > 0 ? ` + ${usd0(addl)}` : ''} = ${usd0(se + addl)}`,
        `Income tax: ${usd0(v.profit + v.wages)} − ${usd0(half)} (half of SE tax) − ${usd0(std)} standard deduction = ${usd0(taxable)} taxable`,
      ],
      notes: ['The income tax estimate ignores the qualified business income deduction, retirement contributions, health insurance deductions and credits, all of which can lower it.'],
    };
  },
  whatIf: [
    { label: '$5,000 more in business expenses', change: (v) => ({ ...v, profit: Math.max(0, v.profit - 5000) }) },
    { label: '$20,000 more profit', change: (v) => ({ ...v, profit: v.profit + 20000 }) },
  ],
};

export const page: CalcPage = {
  slug: 'self-employment-tax-calculator',
  name: 'Self-Employment Tax Calculator',
  category: 'tax-pay',
  title: 'Self-Employment Tax Calculator for 1099 Income',
  description:
    'Free self-employment tax calculator for freelancers and 1099 contractors. Estimate the 15.3% SE tax, income tax and quarterly estimated payments for 2026 or 2027.',
  intro: 'Estimate the 15.3% self-employment tax on freelance or 1099 income, the income tax on top of it, and how much to send the IRS each quarter.',
  aliases: ['1099 tax', 'freelance tax', 'se tax', 'quarterly taxes', 'estimated tax', 'independent contractor', 'schedule se'],
  formula: 'Net earnings = net profit × 92.35%\nSE tax = 12.4% × net earnings (up to the Social Security wage base) + 2.9% × net earnings',
  sections: [
    {
      heading: 'What self-employment tax is',
      html: `<p>Employees split Social Security and Medicare tax with their employer, 7.65% each. When you work for yourself you pay both halves: <strong>12.4% for Social Security</strong> and <strong>2.9% for Medicare</strong>, 15.3% in total. It is charged on your net profit and is separate from income tax.</p>
<p>You owe it if your net self-employment earnings are $400 or more for the year. It is calculated on Schedule SE and paid with your Form 1040.</p>`,
    },
    {
      heading: 'How the calculation works',
      html: `<ol>
<li>Multiply net profit by 92.35%. This mirrors the fact that employees are not taxed on the employer’s half.</li>
<li>Apply 12.4% up to the Social Security wage base: $184,500 for 2026 and $192,300 for 2027. Wages from a regular job count toward the cap first.</li>
<li>Apply 2.9% to all net earnings, with no cap.</li>
<li>Add 0.9% on combined earnings over $200,000 (single) or $250,000 (married filing jointly).</li>
<li>Deduct half of the self-employment tax when working out your income tax.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A freelancer nets $80,000 in 2027. Net earnings are $80,000 × 92.35% = $73,880. Social Security tax is 12.4% × $73,880 = $9,161 and Medicare tax is 2.9% × $73,880 = $2,143, for <strong>$11,304</strong> of self-employment tax.</p>
<p>Half of that, $5,652, is deducted before income tax. With the $16,600 standard deduction, taxable income is $57,748 and federal income tax is about $7,246. The total is roughly $18,550, or about $4,640 per quarter.</p>`,
    },
    {
      heading: 'Quarterly estimated payments',
      html: `<p>No employer withholds tax for you, so the IRS expects payments during the year if you will owe $1,000 or more. The due dates are <strong>April 15, June 15, September 15 and January 15</strong> of the following year, moved to the next business day when they fall on a weekend or holiday.</p>
<p>You avoid an underpayment penalty by paying at least 90% of this year’s tax or 100% of last year’s tax (110% if your adjusted gross income was over $150,000). A common habit is to move 25% to 30% of each payment you receive into a separate savings account.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the self-employment tax rate?', a: 'It is 15.3%: 12.4% for Social Security and 2.9% for Medicare, applied to 92.35% of your net profit. That works out to about 14.13% of net profit until you reach the Social Security wage base.' },
    { q: 'Do I pay self-employment tax and income tax?', a: 'Yes. They are separate taxes on the same profit. You can deduct half of the self-employment tax when calculating income tax, which softens the overlap slightly.' },
    { q: 'How much should I set aside for taxes on 1099 income?', a: 'A common rule is 25% to 30% of net profit for federal taxes, more if your state has an income tax. The calculator gives a figure based on your own profit and filing status.' },
    { q: 'Do business expenses reduce self-employment tax?', a: 'Yes. The tax is charged on net profit, so every legitimate business expense lowers both self-employment tax and income tax.' },
    { q: 'Does an S corporation reduce self-employment tax?', a: 'It can. An S corporation owner pays payroll tax only on a reasonable salary, not on the remaining profit distributed. It adds payroll and filing costs, so ask a tax professional before electing it.' },
  ],
  related: ['income-tax-calculator', 'paycheck-calculator', 'salary-calculator', 'margin-calculator', 'hourly-to-salary-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'IRS: Self-employment tax (Social Security and Medicare taxes)', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes' },
    { label: 'IRS: Estimated taxes', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/estimated-taxes' },
  ],
};
