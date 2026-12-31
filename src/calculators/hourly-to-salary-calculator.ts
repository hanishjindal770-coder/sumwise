import type { CalcLogic, CalcPage } from '../lib/types';
import { num, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const MIN_WAGE = data.minimumWageFederal;
const WAGES = [15, 16, 17, 18, 19, 20, 22, 24, 25, 28, 30, 32, 35, 40, 45, 50];

export const calc: CalcLogic = {
  fields: [
    { id: 'wage', label: 'Hourly wage', type: 'number', default: 25, min: 0.01, max: 100000, prefix: '$', suffix: '/ hour' },
    { id: 'hours', label: 'Hours per week', type: 'number', default: 40, min: 1, max: 168, half: true },
    { id: 'weeks', label: 'Weeks worked per year', type: 'number', default: 52, min: 1, max: 52, half: true, help: 'Count paid vacation and holidays as worked.' },
  ],
  compute(v) {
    const weekly = v.wage * v.hours;
    const annual = weekly * v.weeks;
    const yearHours = v.hours * v.weeks;
    const wages = WAGES.includes(v.wage) ? WAGES : [...WAGES, v.wage].sort((a, b) => a - b);
    return {
      primary: { label: 'Annual salary', value: usd0(annual), n: annual, fmt: 'usd0', sub: `${usd(annual / 12)} a month before taxes` },
      summary: `${usd(v.wage)} an hour is ${usd0(annual)} a year if you work ${num(v.hours)} hours a week for ${num(v.weeks)} weeks.`,
      items: [
        { label: 'Monthly', value: usd(annual / 12) },
        { label: 'Every two weeks', value: usd(weekly * 2), hint: `${num(v.hours * 2)} hours` },
        { label: 'Weekly', value: usd(weekly), hint: `${num(v.hours)} hours` },
        { label: 'Daily', value: usd((weekly / 5)), hint: `${num(v.hours / 5, 2)} hours a day, 5 days a week` },
        { label: 'Paid hours per year', value: num(yearHours) },
        { label: 'Each $1 an hour more adds', value: `${usd0(yearHours)} a year` },
      ],
      table: {
        title: 'Hourly wage to annual salary',
        columns: ['Hourly', 'Weekly', 'Monthly', 'Annual'],
        rows: wages.map((w) => [usd(w) + (w === v.wage ? ' (yours)' : ''), usd0(w * v.hours), usd0((w * yearHours) / 12), usd0(w * yearHours)]),
        note: `At ${num(v.hours)} hours a week for ${num(v.weeks)} weeks a year, before taxes.`,
      },
      steps: [
        `Weekly pay = ${usd(v.wage)} × ${num(v.hours)} hours = ${usd(weekly)}`,
        `Annual salary = ${usd(weekly)} × ${num(v.weeks)} weeks = ${usd0(annual)}`,
        `Monthly = ${usd0(annual)} ÷ 12 = ${usd(annual / 12)}`,
        `Shortcut: ${usd(v.wage)} × ${num(yearHours)} hours a year = ${usd0(annual)}`,
      ],
      notes: [
        ...(v.wage < MIN_WAGE ? [`${usd(v.wage)} is below the federal minimum wage of ${usd(MIN_WAGE)} an hour. Lower rates are legal only in limited cases, such as tipped work where tips make up the difference.`] : []),
        ...(v.hours > 40 ? ['Hours over 40 in a week are counted at your regular rate here. If you are paid overtime, use the overtime calculator for the time-and-a-half portion.'] : []),
        'Gross pay, before taxes and deductions.',
      ],
    };
  },
  whatIf: [
    { label: '$1 an hour more', change: (v) => ({ ...v, wage: v.wage + 1 }) },
    { label: '$5 an hour more', change: (v) => ({ ...v, wage: v.wage + 5 }) },
    { label: '30 hours a week', change: (v) => ({ ...v, hours: 30 }) },
    { label: '50 weeks a year (2 unpaid)', change: (v) => ({ ...v, weeks: 50 }) },
  ],
};

export const page: CalcPage = {
  slug: 'hourly-to-salary-calculator',
  name: 'Hourly to Salary Calculator',
  category: 'tax-pay',
  title: 'Hourly to Salary Calculator: Wage to Annual Pay',
  description:
    'Free hourly to salary calculator. Convert an hourly wage to annual, monthly, biweekly and weekly pay, with a table of common wages from $15 to $50 an hour.',
  intro: 'Enter your hourly wage and weekly hours to see what you earn in a year, a month, two weeks and a week before taxes.',
  aliases: ['hourly to annual', 'hourly wage to salary', 'hourly to yearly', 'how much is an hour a year', 'wage to salary'],
  formula: 'Annual salary = hourly wage × hours per week × weeks per year\n\nFull time: hourly wage × 2,080',
  sections: [
    {
      heading: 'How to convert hourly pay to a salary',
      html: `<p>Multiply your hourly wage by the hours you work in a week, then by the weeks you are paid in a year. A full-time schedule is 40 hours × 52 weeks = <strong>2,080 hours</strong>, so the full-time conversion is simply the wage times 2,080.</p>
<p><strong>Worked example:</strong> $25.00 an hour × 40 hours = $1,000.00 a week. $1,000.00 × 52 weeks = <strong>$52,000</strong> a year. Divide by 12 for $4,333.33 a month, or double the weekly figure for $2,000.00 every two weeks.</p>
<p>For a quick estimate in your head, double the hourly wage and add three zeros. $25 becomes $50,000, which is within 4% of the exact answer.</p>`,
    },
    {
      heading: 'Hourly wage to annual salary table',
      html: `<p>Full-time figures at 40 hours a week and 52 weeks a year, before taxes. The table under the calculator recalculates for your own hours.</p>
<table><thead><tr><th>Hourly</th><th>Weekly</th><th>Monthly</th><th>Annual</th></tr></thead><tbody>
<tr><td>$7.25</td><td>$290</td><td>$1,257</td><td>$15,080</td></tr>
<tr><td>$15</td><td>$600</td><td>$2,600</td><td>$31,200</td></tr>
<tr><td>$18</td><td>$720</td><td>$3,120</td><td>$37,440</td></tr>
<tr><td>$20</td><td>$800</td><td>$3,467</td><td>$41,600</td></tr>
<tr><td>$25</td><td>$1,000</td><td>$4,333</td><td>$52,000</td></tr>
<tr><td>$30</td><td>$1,200</td><td>$5,200</td><td>$62,400</td></tr>
<tr><td>$35</td><td>$1,400</td><td>$6,067</td><td>$72,800</td></tr>
<tr><td>$40</td><td>$1,600</td><td>$6,933</td><td>$83,200</td></tr>
<tr><td>$50</td><td>$2,000</td><td>$8,667</td><td>$104,000</td></tr>
</tbody></table>
<p>The first row is the federal minimum wage of $7.25 an hour. Many states and cities require more.</p>`,
    },
    {
      heading: 'Adjusting for your real schedule',
      html: `<ul>
<li><strong>Part time.</strong> Enter your usual weekly hours. At 25 hours a week, $25 an hour is $32,500 a year.</li>
<li><strong>Unpaid time off.</strong> If you take two unpaid weeks, enter 50 weeks. Each unpaid week costs one week’s pay, which is about 1.9% of the annual total.</li>
<li><strong>Paid time off.</strong> Paid vacation and holidays count as weeks worked, so leave the weeks at 52.</li>
<li><strong>Overtime.</strong> This page pays every hour at the same rate. For hours over 40 at time and a half, use the <a href="/overtime-calculator/">overtime calculator</a>.</li>
</ul>`,
    },
    {
      heading: 'Gross pay is not take-home pay',
      html: `<p>The salary shown is gross income. Social Security and Medicare taxes take 7.65% of wages for most employees, and federal and state income tax withholding come on top of that, along with any health insurance premiums and retirement contributions. The <a href="/paycheck-calculator/">paycheck calculator</a> estimates what reaches your bank account.</p>
<p>When you compare an hourly job with a salaried offer, look at the benefits too. Employer-paid health insurance, retirement matching and paid leave can be worth several dollars an hour.</p>`,
    },
  ],
  faqs: [
    { q: 'How much is $20 an hour annually?', a: '$41,600 a year at 40 hours a week for 52 weeks. That is $800 a week and about $3,467 a month before taxes.' },
    { q: 'How much is $25 an hour annually?', a: '$52,000 a year full time, which is $1,000 a week, $2,000 every two weeks and about $4,333 a month before taxes.' },
    { q: 'How much is $15 an hour annually?', a: '$31,200 a year full time, or $600 a week and $2,600 a month before taxes.' },
    { q: 'Why multiply by 2,080?', a: 'Because 40 hours a week times 52 weeks is 2,080 paid hours in a full-time year. Use your own hours and weeks if your schedule differs.' },
    { q: 'How do I go from salary back to hourly?', a: 'Divide the annual salary by the hours worked in a year. $52,000 ÷ 2,080 = $25 an hour. The <a href="/salary-to-hourly-calculator/">salary to hourly calculator</a> does this for any schedule.' },
  ],
  related: ['salary-to-hourly-calculator', 'salary-calculator', 'paycheck-calculator', 'overtime-calculator', 'pay-raise-calculator', 'income-tax-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'US Department of Labor: Minimum wage', url: 'https://www.dol.gov/agencies/whd/minimum-wage' }],
};
