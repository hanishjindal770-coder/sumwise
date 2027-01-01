import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';
import { STATE_INCOME, STATUS_LABEL, STATUS_OPTIONS, YEAR_OPTIONS, fed, ficaTax, ordinaryTax } from '../lib/tax';
import { STATE_CAVEATS, stateIncomeTaxOn } from '../lib/state-tax';

const PERIODS: Record<string, { n: number; label: string }> = {
  weekly: { n: 52, label: 'Weekly' },
  biweekly: { n: 26, label: 'Every 2 weeks' },
  semimonthly: { n: 24, label: 'Twice a month' },
  monthly: { n: 12, label: 'Monthly' },
};

export const calc: CalcLogic = {
  fields: [
    {
      id: 'paytype',
      label: 'How are you paid?',
      type: 'select',
      segmented: true,
      default: 'salary',
      options: [
        { value: 'salary', label: 'Salary' },
        { value: 'hourly', label: 'Hourly' },
      ],
    },
    { id: 'salary', label: 'Annual salary', type: 'number', default: 75000, min: 0, max: 100000000, prefix: '$', showIf: { paytype: 'salary' } },
    { id: 'rate', label: 'Hourly rate', type: 'number', default: 28, min: 0, max: 100000, prefix: '$', half: true, showIf: { paytype: 'hourly' } },
    { id: 'hours', label: 'Hours per week', type: 'number', default: 40, min: 0, max: 168, half: true, showIf: { paytype: 'hourly' } },
    { id: 'freq', label: 'Pay frequency', type: 'select', default: 'biweekly', half: true, options: Object.entries(PERIODS).map(([value, p]) => ({ value, label: p.label })) },
    { id: 'year', label: 'Tax year', type: 'select', default: '2027', half: true, options: YEAR_OPTIONS },
    { id: 'status', label: 'Filing status', type: 'select', default: 'single', options: STATUS_OPTIONS },
    { id: 'kids', label: 'Children under 17', type: 'number', default: 0, min: 0, max: 20, optional: true, half: true },
    { id: 'k401', label: '401(k) contribution', type: 'number', default: 5, min: 0, max: 100, suffix: '% of pay', optional: true, half: true },
    { id: 'health', label: 'Pre-tax health premiums', type: 'number', default: 0, min: 0, prefix: '$', suffix: '/ paycheck', optional: true, help: 'Medical, dental, vision, HSA or FSA amounts taken out before tax.' },
    { id: 'state', label: 'State', type: 'select', default: 'TX', half: true, options: STATE_INCOME.map((s) => ({ value: s.abbr, label: s.state })) },
    { id: 'staterate', label: 'Override state rate', type: 'number', default: 0, min: 0, max: 20, suffix: '%', optional: true, half: true, help: 'Leave at 0 to use the state’s own brackets. Enter a rate to include local taxes.' },
  ],
  compute(v) {
    const p = PERIODS[v.freq];
    const gross = v.paytype === 'hourly' ? v.rate * v.hours * 52 : v.salary;
    if (gross <= 0) return { error: 'Enter your pay to see a paycheck estimate.' };
    const f = fed(v.year);
    const k401 = (gross * v.k401) / 100;
    const health = v.health * p.n;
    if (k401 + health >= gross) return { error: 'Pre-tax deductions are larger than your pay. Lower the 401(k) percentage or the health premium.' };
    const ficaWages = gross - health;
    const fica = ficaTax(ficaWages, 'single', v.year); // employers withhold the 0.9% above $200,000 for everyone
    const std = f.standardDeduction[v.status as 'single'];
    const taxable = Math.max(0, gross - k401 - health - std);
    const fedCalc = ordinaryTax(taxable, v.status, v.year);
    const credit = Math.min(fedCalc.tax, v.kids * f.childTaxCredit);
    const fedTax = fedCalc.tax - credit;
    const stateWages = gross - k401 - health;
    const st = stateIncomeTaxOn(v.state, stateWages, v.status, v.kids, v.year);
    const stateTax = v.staterate > 0 ? (stateWages * v.staterate) / 100 : st.tax;
    const stateRate = stateWages > 0 ? (stateTax / stateWages) * 100 : 0;
    const ficaTotal = fica.ss + fica.medicare + fica.addl;
    const net = gross - k401 - health - fedTax - ficaTotal - stateTax;
    const per = (x: number) => x / p.n;
    const stateName = st.rule?.state ?? v.state;
    const notes = [`Federal withholding uses ${v.year} brackets and the ${usd0(std)} standard deduction for ${STATUS_LABEL[v.status].toLowerCase()}.`];
    if (v.staterate > 0) notes.push(`State tax uses the ${pct(v.staterate)} rate you entered.`);
    else if (!st.rule || st.rule.type === 'none') notes.push(`${stateName} does not tax wages.`);
    else
      notes.push(
        `${stateName} income tax uses the state’s ${st.year} ${st.rule.type === 'flat' ? 'flat rate' : 'brackets'}${st.deduction > 0 ? `, after ${usd0(st.deduction)} of state deductions and exemptions` : ''}${st.credit > 0 ? ` and a ${usd0(st.credit)} exemption credit` : ''}. Local income taxes and other state credits are not included.`,
      );
    if (v.staterate === 0 && STATE_CAVEATS[v.state]) notes.push(STATE_CAVEATS[v.state]);

    const row = (label: string, annual: number) => [label, usd(per(annual)), usd0(annual), pct((annual / gross) * 100, 1)];
    return {
      primary: { label: `Take-home pay (${p.label.toLowerCase()})`, value: usd(per(net)), n: per(net), fmt: 'usd', sub: `${usd0(net)} a year, ${usd0(net / 12)} a month` },
      summary: `You keep ${pct((net / gross) * 100, 1)} of your ${usd0(gross)} gross pay. Taxes take ${usd0(fedTax + ficaTotal + stateTax)} a year.`,
      items: [
        { label: 'Gross pay', value: usd(per(gross)) },
        { label: 'Federal income tax', value: '−' + usd(per(fedTax)), hint: `${pct(fedCalc.marginal * 100, 0)} marginal bracket` },
        { label: 'Social Security (6.2%)', value: '−' + usd(per(fica.ss)) },
        { label: 'Medicare (1.45%)', value: '−' + usd(per(fica.medicare + fica.addl)) },
        { label: `${stateName} income tax`, value: stateTax > 0 ? '−' + usd(per(stateTax)) : usd(0) },
        ...(k401 > 0 ? [{ label: '401(k)', value: '−' + usd(per(k401)) }] : []),
        ...(health > 0 ? [{ label: 'Health premiums', value: '−' + usd(per(health)) }] : []),
        { label: 'Effective tax rate', value: pct(((fedTax + ficaTotal + stateTax) / gross) * 100, 1), hint: 'All taxes ÷ gross pay' },
      ],
      chart: {
        type: 'donut',
        format: 'usd0',
        segments: [
          { label: 'Take-home pay', value: net },
          { label: 'Federal income tax', value: fedTax },
          { label: 'Social Security & Medicare', value: ficaTotal },
          { label: 'State income tax', value: stateTax },
          { label: 'Pre-tax deductions', value: k401 + health },
        ],
      },
      chartTitle: 'Where a year of pay goes',
      table: {
        title: 'Paycheck breakdown',
        columns: ['', 'Per paycheck', 'Per year', 'Share of gross'],
        rows: [
          row('Gross pay', gross),
          row('Federal income tax', fedTax),
          row('Social Security', fica.ss),
          row('Medicare', fica.medicare + fica.addl),
          row(`${stateName} income tax`, stateTax),
          row('401(k) contribution', k401),
          row('Health premiums', health),
          row('Take-home pay', net),
        ],
      },
      steps: [
        `Annual gross pay = ${v.paytype === 'hourly' ? `${usd(v.rate)} × ${num(v.hours)} hours × 52 weeks = ` : ''}${usd0(gross)}`,
        `Federal taxable income = ${usd0(gross)} − ${usd0(k401 + health)} pre-tax − ${usd0(std)} standard deduction = ${usd0(taxable)}`,
        `Federal income tax from the ${v.year} brackets = ${usd0(fedCalc.tax)}${credit > 0 ? ` − ${usd0(credit)} child tax credit = ${usd0(fedTax)}` : ''}`,
        `Social Security = 6.2% × ${usd0(Math.min(ficaWages, f.fica.ssWageBase))} = ${usd0(fica.ss)}   |   Medicare = 1.45% × ${usd0(ficaWages)} = ${usd0(fica.medicare)}${fica.addl > 0 ? ` + ${usd0(fica.addl)} additional 0.9%` : ''}`,
        v.staterate > 0 || !st.rule || st.rule.type === 'none'
          ? `State income tax = ${pct(stateRate, 2)} × ${usd0(stateWages)} = ${usd0(stateTax)}`
          : `${stateName} taxable income = ${usd0(stateWages)} − ${usd0(st.deduction)} = ${usd0(st.taxable)}; tax from the state ${st.rule.type === 'flat' ? 'rate' : 'brackets'}${st.credit > 0 ? ` less ${usd0(st.credit)} credit` : ''} = ${usd0(stateTax)} (${pct(stateRate, 2)} of wages)`,
        `Take-home = ${usd0(net)} a year ÷ ${p.n} paychecks = ${usd(per(net))}`,
      ],
      notes,
    };
  },
  whatIf: [
    { label: 'A 5% raise', change: (v) => ({ ...v, salary: v.salary * 1.05, rate: v.rate * 1.05 }) },
    { label: 'Contribute 10% to 401(k)', change: (v) => ({ ...v, k401: 10 }) },
    { label: 'No 401(k) contribution', change: (v) => ({ ...v, k401: 0 }) },
  ],
};

export const page: CalcPage = {
  slug: 'paycheck-calculator',
  name: 'Paycheck Calculator',
  category: 'tax-pay',
  title: 'Paycheck Calculator: Take-Home Pay After Taxes (2027)',
  description:
    'Free paycheck calculator for salary or hourly pay. Estimate take-home pay after federal income tax, Social Security, Medicare and state tax for 2026 or 2027.',
  intro: 'Estimate your take-home pay per paycheck after federal income tax, Social Security, Medicare, state tax and pre-tax deductions.',
  popular: true,
  aliases: ['take home pay', 'net pay', 'salary after tax', 'payroll', 'withholding', 'adp', 'wage'],
  formula: 'Take-home pay = gross pay − pre-tax deductions − federal income tax − Social Security − Medicare − state income tax',
  sections: [
    {
      heading: 'How your paycheck is calculated',
      html: `<ol>
<li><strong>Gross pay.</strong> Your salary, or hourly rate × hours × 52 weeks.</li>
<li><strong>Pre-tax deductions.</strong> Traditional 401(k) contributions lower your income tax but are still subject to Social Security and Medicare. Health premiums paid through a cafeteria plan avoid all three.</li>
<li><strong>Federal income tax.</strong> The standard deduction is subtracted, then the rest is taxed through seven brackets from 10% to 37%. Each bracket’s rate applies only to the income inside it.</li>
<li><strong>FICA.</strong> Social Security is 6.2% of wages up to the annual wage base ($184,500 in 2026, $192,300 in 2027). Medicare is 1.45% of all wages, plus 0.9% on wages over $200,000.</li>
<li><strong>State income tax.</strong> Nine states do not tax wages. The rest use a flat rate or graduated brackets. The calculator applies each state’s own brackets, standard deduction and personal exemptions.</li>
</ol>`,
    },
    {
      heading: '2027 federal income tax brackets',
      html: `<table><thead><tr><th>Rate</th><th>Single: taxable income over</th><th>Married filing jointly: over</th></tr></thead><tbody>
<tr><td>10%</td><td>$0</td><td>$0</td></tr>
<tr><td>12%</td><td>$12,800</td><td>$25,600</td></tr>
<tr><td>22%</td><td>$52,025</td><td>$104,050</td></tr>
<tr><td>24%</td><td>$109,125</td><td>$218,250</td></tr>
<tr><td>32%</td><td>$208,325</td><td>$416,650</td></tr>
<tr><td>35%</td><td>$264,550</td><td>$529,100</td></tr>
<tr><td>37%</td><td>$661,375</td><td>$793,650</td></tr>
</tbody></table>
<p>The 2027 standard deduction is $16,600 for single filers, $33,200 for married couples filing jointly and $24,925 for heads of household. For 2026 the amounts are $16,100, $32,200 and $24,150.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A single person in Texas earns $75,000 and puts 5% ($3,750) into a 401(k). Federal taxable income is $75,000 − $3,750 − $16,600 = $54,650. The 2027 brackets give $1,280 + $4,707 + $577.50 = <strong>$6,564.50</strong> in federal income tax. Social Security is 6.2% of $75,000 = $4,650 and Medicare is 1.45% = $1,087.50. Texas has no income tax.</p>
<p>Take-home pay is $75,000 − $3,750 − $6,564.50 − $4,650 − $1,087.50 = $58,948 a year, or <strong>$2,267.23</strong> every two weeks.</p>`,
    },
    {
      heading: 'Why your real paycheck may differ',
      html: `<ul>
<li><strong>Your W-4.</strong> Extra withholding, a second job or a working spouse changes what your employer withholds.</li>
<li><strong>Local taxes and state credits.</strong> State tax is worked out from your state’s brackets, deduction and exemptions, but city, county and school district income taxes and state-specific credits are not included. Where they apply (for example in Maryland, Ohio, Pennsylvania, Indiana and New York City), enter a combined rate in “Override state rate”.</li>
<li><strong>Other deductions.</strong> Roth 401(k) contributions, union dues, garnishments and after-tax benefits come out of net pay.</li>
<li><strong>Bonuses and overtime.</strong> Employers often withhold a flat 22% federal rate on bonuses.</li>
</ul>
<p>This is an estimate for planning. Your pay stub and your employer’s payroll department are the final word.</p>`,
    },
  ],
  faqs: [
    { q: 'How much tax is taken out of a paycheck?', a: 'Every paycheck has 7.65% taken for Social Security and Medicare, plus federal income tax that depends on your pay and filing status, plus state income tax in most states. A single person earning $75,000 with no state tax keeps roughly 78% to 84% of gross pay, depending on pre-tax deductions.' },
    { q: 'How do I calculate take-home pay from my salary?', a: 'Subtract pre-tax deductions and the standard deduction to get taxable income, apply the federal brackets, then subtract Social Security (6.2%), Medicare (1.45%) and state tax. Divide the result by your number of pay periods: 26 if you are paid every two weeks.' },
    { q: 'Which states have no income tax?', a: 'Alaska, Florida, Nevada, New Hampshire, South Dakota, Tennessee, Texas, Washington and Wyoming do not tax wages. Washington does tax large long-term capital gains.' },
    { q: 'Does a 401(k) contribution reduce my taxes?', a: 'A traditional 401(k) contribution is taken out before federal income tax, so it lowers your taxable income now. It does not reduce Social Security or Medicare tax. The employee limit is $24,500 for 2026 and $25,500 for 2027.' },
    { q: 'Why is my first paycheck of the year different?', a: 'Social Security tax stops once your wages pass the annual wage base, so high earners see larger checks late in the year and a drop back in January. Benefit elections and W-4 changes also take effect at the start of the year.' },
    { q: 'What is the difference between biweekly and semimonthly pay?', a: 'Biweekly means every two weeks, 26 paychecks a year. Semimonthly means twice a month, 24 paychecks a year. The annual pay is the same, so each semimonthly check is slightly larger.' },
  ],
  related: ['income-tax-calculator', 'salary-calculator', 'hourly-to-salary-calculator', 'overtime-calculator', 'pay-raise-calculator', '401k-calculator'],
  updated: '2027-01-01',
  sources: [
    { label: 'IRS: Tax inflation adjustments for tax year 2027 (Rev. Proc. 2026-35)', url: 'https://www.irs.gov/newsroom' },
    { label: 'IRS Topic No. 751: Social Security and Medicare withholding rates', url: 'https://www.irs.gov/taxtopics/tc751' },
    { label: 'Tax Foundation: State individual income tax rates and brackets, 2026', url: 'https://taxfoundation.org/data/all/state/state-income-tax-rates/' },
  ],
};
