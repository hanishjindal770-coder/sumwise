import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const MIN_WAGE = data.minimumWageFederal;
const PER: Record<string, string> = { hourly: 'hour', daily: 'day', weekly: 'week', biweekly: 'two weeks', monthly: 'month', annual: 'year' };

function annualOf(v: Values): number {
  switch (v.per) {
    case 'hourly':
      return v.amount * v.hours * v.weeks;
    case 'daily':
      return v.amount * v.days * v.weeks;
    case 'weekly':
      return v.amount * v.weeks;
    case 'biweekly':
      return (v.amount / 2) * v.weeks;
    case 'monthly':
      return v.amount * 12;
    default:
      return v.amount;
  }
}

export const calc: CalcLogic = {
  fields: [
    { id: 'amount', label: 'Pay amount', type: 'number', default: 30, min: 0.01, max: 1000000000, prefix: '$', half: true },
    {
      id: 'per',
      label: 'Per',
      type: 'select',
      half: true,
      default: 'hourly',
      options: [
        { value: 'hourly', label: 'Hour' },
        { value: 'daily', label: 'Day' },
        { value: 'weekly', label: 'Week' },
        { value: 'biweekly', label: 'Two weeks' },
        { value: 'monthly', label: 'Month' },
        { value: 'annual', label: 'Year' },
      ],
    },
    { id: 'hours', label: 'Hours per week', type: 'number', default: 40, min: 1, max: 168, half: true },
    { id: 'days', label: 'Days per week', type: 'number', default: 5, min: 1, max: 7, half: true },
    { id: 'weeks', label: 'Paid weeks per year', type: 'number', default: 52, min: 1, max: 52, half: true, help: 'Lower this for unpaid time off or seasonal work.' },
    { id: 'pto', label: 'Paid days off per year', type: 'number', default: 20, min: 0, max: 365, optional: true, half: true, help: 'Paid holidays plus vacation. Does not reduce your pay.' },
  ],
  compute(v) {
    const annual = annualOf(v);
    const weekly = annual / v.weeks;
    const hourly = weekly / v.hours;
    const daily = weekly / v.days;
    const paidHours = v.hours * v.weeks;
    const hoursPerDay = v.hours / v.days;
    const workedHours = paidHours - v.pto * hoursPerDay;
    if (v.pto > 0 && workedHours <= 0) return { error: 'The paid days off are as many as the working days in the year. Enter fewer paid days off.' };
    const perWorked = annual / workedHours;
    const fromAnnual = v.per === 'annual';
    const rows: [string, number, string][] = [
      ['Hourly', hourly, 'usd'],
      ['Daily', daily, 'usd'],
      ['Weekly', weekly, 'usd'],
      ['Every two weeks', weekly * 2, 'usd'],
      ['Twice a month', annual / 24, 'usd'],
      ['Monthly', annual / 12, 'usd'],
      ['Quarterly', annual / 4, 'usd'],
      ['Annual', annual, 'usd'],
    ];
    const notes: string[] = [];
    if (hourly < MIN_WAGE) notes.push(`This works out to ${usd(hourly)} an hour, which is below the federal minimum wage of ${usd(MIN_WAGE)}. Check the hours and weeks you entered.`);
    if (v.weeks < 52) notes.push(`With ${num(v.weeks)} paid weeks, the weekly and two-week figures are what you earn in a week you are paid. The monthly figure spreads the annual total over 12 months.`);
    notes.push('All figures are gross pay, before taxes and deductions.');
    return {
      primary: fromAnnual
        ? { label: 'Hourly rate', value: usd(hourly), n: hourly, fmt: 'usd', sub: `${usd(annual / 12)} a month` }
        : { label: 'Annual salary', value: usd0(annual), n: annual, fmt: 'usd0', sub: `${usd(annual / 12)} a month` },
      summary:
        v.per === 'hourly'
          ? `${usd(v.amount)} per hour is ${usd0(annual)} a year, ${usd(annual / 12)} a month or ${usd(weekly)} a week at ${num(v.hours)} hours a week for ${num(v.weeks)} weeks.`
          : v.per === 'annual'
            ? `${usd0(annual)} a year is ${usd(annual / 12)} a month, ${usd(weekly)} a week or ${usd(hourly)} an hour at ${num(v.hours)} hours a week for ${num(v.weeks)} weeks.`
            : `${usd(v.amount)} per ${PER[v.per]} is ${usd0(annual)} a year, ${usd(annual / 12)} a month or ${usd(hourly)} an hour at ${num(v.hours)} hours a week for ${num(v.weeks)} weeks.`,
      items: [
        { label: 'Hourly', value: usd(hourly) },
        { label: 'Weekly', value: usd(weekly) },
        { label: 'Every two weeks', value: usd(weekly * 2) },
        { label: 'Monthly', value: usd(annual / 12) },
        { label: 'Annual', value: usd0(annual) },
        ...(v.pto > 0
          ? [
              { label: 'Pay per hour actually worked', value: usd(perWorked), hint: `${num(workedHours, 0)} hours worked after ${num(v.pto)} paid days off` },
              { label: 'Value of paid time off', value: usd0(v.pto * daily), hint: `${num(v.pto)} days × ${usd(daily)}` },
            ]
          : []),
      ],
      table: {
        title: 'Your pay in every period',
        columns: ['Pay period', 'Gross pay'],
        rows: rows.map(([label, n]) => [label, usd(n)]),
        note: `Based on ${num(v.hours)} hours and ${num(v.days)} days a week, ${num(v.weeks)} paid weeks a year.`,
      },
      steps: [
        v.per === 'hourly'
          ? `Annual = ${usd(v.amount)} × ${num(v.hours)} hours × ${num(v.weeks)} weeks = ${usd0(annual)}`
          : v.per === 'daily'
            ? `Annual = ${usd(v.amount)} × ${num(v.days)} days × ${num(v.weeks)} weeks = ${usd0(annual)}`
            : v.per === 'weekly'
              ? `Annual = ${usd(v.amount)} × ${num(v.weeks)} weeks = ${usd0(annual)}`
              : v.per === 'biweekly'
                ? `Annual = ${usd(v.amount)} ÷ 2 × ${num(v.weeks)} weeks = ${usd0(annual)}`
                : v.per === 'monthly'
                  ? `Annual = ${usd(v.amount)} × 12 months = ${usd0(annual)}`
                  : `Annual salary = ${usd0(annual)}`,
        `Weekly = ${usd0(annual)} ÷ ${num(v.weeks)} weeks = ${usd(weekly)}`,
        `Hourly = ${usd(weekly)} ÷ ${num(v.hours)} hours = ${usd(hourly)}   |   Daily = ${usd(weekly)} ÷ ${num(v.days)} days = ${usd(daily)}`,
        `Monthly = ${usd0(annual)} ÷ 12 = ${usd(annual / 12)}`,
        ...(v.pto > 0 ? [`Hours actually worked = ${num(paidHours)} − ${num(v.pto)} days × ${num(hoursPerDay, 2)} hours = ${num(workedHours, 0)}, so ${usd0(annual)} ÷ ${num(workedHours, 0)} = ${usd(perWorked)} per hour worked`] : []),
      ],
      notes,
    };
  },
  whatIf: [
    { label: '5% raise', change: (v) => ({ ...v, amount: v.amount * 1.05 }) },
    { label: '35-hour week', change: (v) => ({ ...v, hours: 35 }) },
    { label: '45-hour week', change: (v) => ({ ...v, hours: 45 }) },
    { label: '48 paid weeks (4 unpaid)', change: (v) => ({ ...v, weeks: 48 }) },
  ],
};

export const page: CalcPage = {
  slug: 'salary-calculator',
  name: 'Salary Calculator',
  category: 'tax-pay',
  title: 'Salary Calculator: Hourly, Weekly, Monthly & Annual',
  description:
    'Free salary calculator. Convert pay between hourly, daily, weekly, biweekly, monthly and annual amounts using your own hours, weeks and paid days off.',
  intro: 'Enter your pay for any period, from an hour to a year. The calculator converts it to every other period using your hours and weeks.',
  popular: true,
  aliases: ['salary converter', 'wage calculator', 'pay calculator', 'annual salary calculator', 'wage converter', 'income calculator'],
  formula: 'Annual = hourly × hours per week × weeks per year\nMonthly = annual ÷ 12\nBiweekly = weekly × 2\nHourly = annual ÷ (hours per week × weeks per year)',
  sections: [
    {
      heading: 'How to use the salary calculator',
      html: `<ol>
<li><strong>Pay amount and period.</strong> Enter the figure you know and choose what it covers: an hour, a day, a week, two weeks, a month or a year.</li>
<li><strong>Hours and days per week.</strong> Full time is usually 40 hours over 5 days. Change these for part-time or compressed schedules.</li>
<li><strong>Paid weeks per year.</strong> Leave this at 52 if you are paid year-round, including paid vacation. Lower it only for weeks you are not paid.</li>
<li><strong>Paid days off.</strong> Enter paid holidays plus vacation days. They do not change your pay, but they show what you earn for each hour you actually work.</li>
</ol>
<p>Every figure is gross pay. For take-home pay after federal and state taxes, use the <a href="/paycheck-calculator/">paycheck calculator</a>.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>$30.00 an hour, 40 hours a week, 52 weeks a year:</p>
<table><thead><tr><th>Period</th><th>Calculation</th><th>Gross pay</th></tr></thead><tbody>
<tr><td>Daily</td><td>$30 × 8 hours</td><td>$240.00</td></tr>
<tr><td>Weekly</td><td>$30 × 40 hours</td><td>$1,200.00</td></tr>
<tr><td>Every two weeks</td><td>$1,200 × 2</td><td>$2,400.00</td></tr>
<tr><td>Twice a month</td><td>$62,400 ÷ 24</td><td>$2,600.00</td></tr>
<tr><td>Monthly</td><td>$62,400 ÷ 12</td><td>$5,200.00</td></tr>
<tr><td>Annual</td><td>$30 × 40 × 52</td><td>$62,400</td></tr>
</tbody></table>
<p>With 20 paid days off, you work 2,080 − 160 = 1,920 hours for that $62,400, which is <strong>$32.50 for each hour actually worked</strong>. The paid time off is worth $4,800.</p>`,
    },
    {
      heading: 'The 2,080-hour year',
      html: `<p>Most conversions assume a full-time year of 40 hours × 52 weeks = 2,080 hours. That gives two shortcuts. To turn an hourly wage into a rough annual salary, double it and add three zeros: $30 an hour is about $60,000 (exactly $62,400). To go the other way, drop three zeros and halve it.</p>
<p>A calendar year is slightly longer than 52 weeks. It contains 260 to 262 weekdays depending on the year, so employers that pay by the day or by the hour may show 2,088 or 2,096 hours in some years.</p>`,
    },
    {
      heading: 'Biweekly and twice a month are different',
      html: `<p>Biweekly pay arrives every two weeks, which makes 26 paychecks a year. Semi-monthly pay arrives twice a month, usually on fixed dates, which makes 24. On a $62,400 salary a biweekly check is $2,400 and a semi-monthly check is $2,600. The annual total is the same.</p>
<p>With biweekly pay, two months of the year contain three paydays. Monthly budgets built on two checks a month will have extra income in those months.</p>`,
    },
    {
      heading: 'Comparing a salary with an hourly job',
      html: `<p>A salary and an hourly wage with the same annual total are not always equal in practice. Hourly workers covered by federal overtime rules earn at least 1.5 times their rate for hours over 40 in a week, while many salaried employees are exempt and earn nothing extra for long weeks. Enter the hours you really work to see your true hourly rate. Benefits such as health insurance, retirement matching and paid leave also matter and are not counted here.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I convert an hourly wage to an annual salary?', a: 'Multiply the hourly wage by hours per week and by weeks per year. At 40 hours and 52 weeks, multiply by 2,080, so $30 an hour is $62,400 a year. See the <a href="/hourly-to-salary-calculator/">hourly to salary calculator</a> for a full table.' },
    { q: 'How much is $60,000 a year per hour?', a: 'At 40 hours a week for 52 weeks it is $60,000 ÷ 2,080 = $28.85 an hour. The <a href="/salary-to-hourly-calculator/">salary to hourly calculator</a> lists other salaries.' },
    { q: 'How many work hours are in a year?', a: 'A full-time schedule of 40 hours a week for 52 weeks is 2,080 hours. That count includes paid holidays and vacation.' },
    { q: 'Is biweekly pay the same as twice a month?', a: 'No. Biweekly means 26 paychecks a year and twice a month means 24. Each biweekly check is smaller, but the yearly total is the same.' },
    { q: 'Does paid time off change my annual salary?', a: 'No. Paid days off are included in your salary. They reduce the hours you work, which raises your pay per hour actually worked.' },
    { q: 'What is the federal minimum wage?', a: 'It is $7.25 an hour, which is $15,080 a year at 2,080 hours. Many states and cities set a higher minimum.' },
  ],
  related: ['hourly-to-salary-calculator', 'salary-to-hourly-calculator', 'paycheck-calculator', 'overtime-calculator', 'pay-raise-calculator', 'income-tax-calculator'],
  updated: '2026-12-30',
  sources: [{ label: 'US Department of Labor: Minimum wage', url: 'https://www.dol.gov/agencies/whd/minimum-wage' }],
};
