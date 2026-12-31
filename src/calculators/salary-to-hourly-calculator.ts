import type { CalcLogic, CalcPage } from '../lib/types';
import { num, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const MIN_WAGE = data.minimumWageFederal;
const SALARIES = [30000, 35000, 40000, 45000, 50000, 55000, 60000, 65000, 70000, 75000, 80000, 90000, 100000, 120000, 150000, 200000];

export const calc: CalcLogic = {
  fields: [
    { id: 'salary', label: 'Annual salary', type: 'number', default: 65000, min: 1, max: 1000000000, prefix: '$', suffix: '/ year' },
    { id: 'hours', label: 'Hours per week', type: 'number', default: 40, min: 1, max: 168, half: true, help: 'Use the hours you really work.' },
    { id: 'weeks', label: 'Weeks per year', type: 'number', default: 52, min: 1, max: 52, half: true, help: 'Paid vacation and holidays count.' },
  ],
  compute(v) {
    const yearHours = v.hours * v.weeks;
    const hourly = v.salary / yearHours;
    const weekly = v.salary / v.weeks;
    const at40 = v.salary / (40 * v.weeks);
    const salaries = SALARIES.includes(v.salary) ? SALARIES : [...SALARIES, v.salary].sort((a, b) => a - b);
    return {
      primary: { label: 'Hourly rate', value: usd(hourly), n: hourly, fmt: 'usd', sub: `${usd0(v.salary)} ÷ ${num(yearHours)} hours` },
      summary: `A ${usd0(v.salary)} salary works out to ${usd(hourly)} an hour at ${num(v.hours)} hours a week for ${num(v.weeks)} weeks a year.`,
      items: [
        { label: 'Daily', value: usd(weekly / 5), hint: '5 days a week' },
        { label: 'Weekly', value: usd(weekly) },
        { label: 'Every two weeks', value: usd(weekly * 2), hint: '26 paychecks at 52 weeks' },
        { label: 'Twice a month', value: usd(v.salary / 24), hint: '24 paychecks' },
        { label: 'Monthly', value: usd(v.salary / 12) },
        { label: 'Paid hours per year', value: num(yearHours) },
        ...(v.hours !== 40 ? [{ label: 'Hourly rate at 40 hours a week', value: usd(at40), hint: 'For comparison' }] : []),
      ],
      table: {
        title: 'Annual salary to hourly rate',
        columns: ['Annual salary', 'Hourly', 'Weekly', 'Monthly'],
        rows: salaries.map((s) => [usd0(s) + (s === v.salary ? ' (yours)' : ''), usd(s / yearHours), usd0(s / v.weeks), usd0(s / 12)]),
        note: `At ${num(v.hours)} hours a week for ${num(v.weeks)} weeks a year, before taxes.`,
      },
      steps: [
        `Hours per year = ${num(v.hours)} hours × ${num(v.weeks)} weeks = ${num(yearHours)}`,
        `Hourly rate = ${usd0(v.salary)} ÷ ${num(yearHours)} = ${usd(hourly)}`,
        `Weekly = ${usd0(v.salary)} ÷ ${num(v.weeks)} = ${usd(weekly)}   |   Monthly = ${usd0(v.salary)} ÷ 12 = ${usd(v.salary / 12)}`,
      ],
      notes: [
        ...(hourly < MIN_WAGE ? [`${usd(hourly)} an hour is below the federal minimum wage of ${usd(MIN_WAGE)}. Check the salary, hours and weeks you entered.`] : []),
        'Gross pay, before taxes and deductions.',
      ],
    };
  },
  whatIf: [
    { label: 'Working 45 hours a week', change: (v) => ({ ...v, hours: 45 }) },
    { label: 'Working 50 hours a week', change: (v) => ({ ...v, hours: 50 }) },
    { label: '$5,000 higher salary', change: (v) => ({ ...v, salary: v.salary + 5000 }) },
    { label: '$10,000 higher salary', change: (v) => ({ ...v, salary: v.salary + 10000 }) },
  ],
};

export const page: CalcPage = {
  slug: 'salary-to-hourly-calculator',
  name: 'Salary to Hourly Calculator',
  category: 'tax-pay',
  title: 'Salary to Hourly Calculator: Annual Pay Per Hour',
  description:
    'Free salary to hourly calculator. Convert an annual salary to an hourly rate, plus weekly, biweekly and monthly pay, with a table of common salaries.',
  intro: 'Enter your annual salary and the hours you work each week to see what you earn per hour, per week and per month before taxes.',
  aliases: ['annual to hourly', 'salary to hourly wage', 'yearly to hourly', 'how much is my salary per hour', 'salary per hour'],
  formula: 'Hourly rate = annual salary ÷ (hours per week × weeks per year)\n\nFull time: annual salary ÷ 2,080',
  sections: [
    {
      heading: 'How to convert a salary to an hourly rate',
      html: `<p>Divide the annual salary by the number of hours worked in a year. A full-time year is 40 hours × 52 weeks = <strong>2,080 hours</strong>.</p>
<p><strong>Worked example:</strong> $65,000 ÷ 2,080 hours = <strong>$31.25 an hour</strong>. The same salary is $1,250.00 a week, $2,500.00 every two weeks and $5,416.67 a month.</p>
<p>For a rough answer in your head, drop the last three digits of the salary and halve what is left. $65,000 becomes 65, and half of that is $32.50, close to the exact $31.25.</p>`,
    },
    {
      heading: 'Annual salary to hourly table',
      html: `<p>Full-time figures at 40 hours a week and 52 weeks a year, before taxes.</p>
<table><thead><tr><th>Annual salary</th><th>Hourly</th><th>Weekly</th><th>Monthly</th></tr></thead><tbody>
<tr><td>$30,000</td><td>$14.42</td><td>$577</td><td>$2,500</td></tr>
<tr><td>$40,000</td><td>$19.23</td><td>$769</td><td>$3,333</td></tr>
<tr><td>$50,000</td><td>$24.04</td><td>$962</td><td>$4,167</td></tr>
<tr><td>$60,000</td><td>$28.85</td><td>$1,154</td><td>$5,000</td></tr>
<tr><td>$75,000</td><td>$36.06</td><td>$1,442</td><td>$6,250</td></tr>
<tr><td>$100,000</td><td>$48.08</td><td>$1,923</td><td>$8,333</td></tr>
<tr><td>$150,000</td><td>$72.12</td><td>$2,885</td><td>$12,500</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Your real hourly rate',
      html: `<p>A salary pays the same whether you work 40 hours or 55. Enter the hours you actually work to see what each one earns. The $65,000 salary from the example is worth:</p>
<table><thead><tr><th>Hours per week</th><th>Effective hourly rate</th></tr></thead><tbody>
<tr><td>35</td><td>$35.71</td></tr>
<tr><td>40</td><td>$31.25</td></tr>
<tr><td>45</td><td>$27.78</td></tr>
<tr><td>50</td><td>$25.00</td></tr>
<tr><td>60</td><td>$20.83</td></tr>
</tbody></table>
<p>This is the number to use when comparing a salaried offer with an hourly job, or when deciding what to charge for freelance work. Freelancers also need to cover self-employment tax, health insurance and unpaid time between projects, so a contract rate has to be well above the employee equivalent.</p>`,
    },
    {
      heading: 'Salaried does not always mean no overtime',
      html: `<p>Being paid a salary does not by itself remove the right to overtime. Under the federal Fair Labor Standards Act, an employee is exempt only if the job meets both a duties test and a minimum salary level set by the Department of Labor. Salaried workers who do not meet those tests must be paid time and a half for hours over 40 in a week. Their regular hourly rate for that purpose is generally the weekly salary divided by the hours the salary is meant to cover. The <a href="/overtime-calculator/">overtime calculator</a> works out the extra pay.</p>`,
    },
  ],
  faqs: [
    { q: 'How much is $50,000 a year per hour?', a: '$24.04 an hour at 40 hours a week for 52 weeks. That is about $962 a week and $4,167 a month before taxes.' },
    { q: 'How much is $60,000 a year per hour?', a: '$28.85 an hour full time, which is about $1,154 a week and $5,000 a month before taxes.' },
    { q: 'How much is $100,000 a year per hour?', a: '$48.08 an hour at 2,080 hours a year. If you work 50 hours a week it falls to $38.46.' },
    { q: 'How many hours is a full-time year?', a: '2,080 hours, which is 40 hours a week for 52 weeks. Paid holidays and vacation are included in that figure.' },
    { q: 'How do I convert hourly pay to salary?', a: 'Multiply the hourly rate by the hours worked in a year. $31.25 × 2,080 = $65,000. The <a href="/hourly-to-salary-calculator/">hourly to salary calculator</a> handles other schedules.' },
  ],
  related: ['hourly-to-salary-calculator', 'salary-calculator', 'paycheck-calculator', 'overtime-calculator', 'pay-raise-calculator', 'income-tax-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'US Department of Labor: Overtime exemptions (Fact Sheet #17A)', url: 'https://www.dol.gov/agencies/whd/fact-sheets/17a-overtime' }],
};
