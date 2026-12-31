import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const MIN_WAGE = data.minimumWageFederal;

export const calc: CalcLogic = {
  fields: [
    { id: 'rate', label: 'Regular hourly rate', type: 'number', default: 22, min: 0.01, max: 100000, prefix: '$', suffix: '/ hour' },
    { id: 'regular', label: 'Regular hours this week', type: 'number', default: 40, min: 0, max: 168, half: true },
    { id: 'ot', label: 'Overtime hours this week', type: 'number', default: 8, min: 0, max: 168, half: true },
    {
      id: 'mult',
      label: 'Overtime rate',
      type: 'select',
      segmented: true,
      default: '1.5',
      options: [
        { value: '1.5', label: '1.5× (time and a half)' },
        { value: '2', label: '2× (double time)' },
      ],
    },
    { id: 'weeks', label: 'Weeks per year like this', type: 'number', default: 52, min: 1, max: 52, help: 'Used for the annual figure. Lower it if overtime is seasonal.' },
  ],
  compute(v) {
    const mult = v.mult === '2' ? 2 : 1.5;
    const hours = v.regular + v.ot;
    if (!(hours > 0)) return { error: 'Enter the hours worked. Regular and overtime hours cannot both be zero.' };
    if (hours > 168) return { error: 'There are only 168 hours in a week. Lower the regular or overtime hours.' };
    const otRate = v.rate * mult;
    const regPay = v.rate * v.regular;
    const otPay = otRate * v.ot;
    const total = regPay + otPay;
    const premium = (otRate - v.rate) * v.ot;
    const average = total / hours;
    const notes: string[] = [];
    if (v.regular > 40) notes.push(`You entered ${num(v.regular)} regular hours. Under federal law, hours over 40 in a workweek must be paid at 1.5 times the regular rate or more for nonexempt employees, so move the extra ${num(v.regular - 40)} hours to overtime unless you are exempt.`);
    if (v.rate < MIN_WAGE) notes.push(`${usd(v.rate)} is below the federal minimum wage of ${usd(MIN_WAGE)} an hour.`);
    notes.push('Gross pay, before taxes and deductions.');
    return {
      primary: { label: 'Total pay this week', value: usd(total), n: total, fmt: 'usd', sub: `${usd(regPay)} regular + ${usd(otPay)} overtime` },
      summary: `${num(v.ot)} overtime hours at ${usd(otRate)} an hour add ${usd(otPay)} to ${usd(regPay)} of regular pay, for ${usd(total)} this week.`,
      items: [
        { label: 'Overtime hourly rate', value: usd(otRate), hint: `${usd(v.rate)} × ${mult}` },
        { label: 'Overtime pay', value: usd(otPay), hint: `${num(v.ot)} hours`, tone: 'good' },
        { label: 'Regular pay', value: usd(regPay), hint: `${num(v.regular)} hours` },
        { label: 'Extra earned from the overtime premium', value: usd(premium), hint: 'Compared with straight time for the same hours' },
        { label: 'Average pay per hour worked', value: usd(average), hint: `${num(hours)} hours` },
        { label: `Annual pay over ${num(v.weeks)} weeks`, value: usd0(total * v.weeks), hint: `${usd0(otPay * v.weeks)} of it from overtime` },
        { label: 'Annual pay with no overtime', value: usd0(regPay * v.weeks) },
      ],
      chart:
        otPay > 0 && regPay > 0
          ? { type: 'donut', format: 'usd', segments: [{ label: 'Regular pay', value: regPay }, { label: 'Overtime pay', value: otPay }] }
          : undefined,
      chartTitle: 'This week’s pay',
      table: {
        title: 'Weekly pay by overtime hours',
        columns: ['Overtime hours', 'Overtime pay', 'Total weekly pay', 'Increase over no overtime'],
        rows: [0, 2, 4, 5, 8, 10, 12, 16, 20].map((h) => [
          String(h),
          usd(otRate * h),
          usd(regPay + otRate * h),
          regPay > 0 ? pct(((otRate * h) / regPay) * 100, 1) : usd(otRate * h),
        ]),
        note: `With ${num(v.regular)} regular hours at ${usd(v.rate)} and overtime at ${mult}×.`,
      },
      steps: [
        `Overtime rate = ${usd(v.rate)} × ${mult} = ${usd(otRate)}`,
        `Regular pay = ${usd(v.rate)} × ${num(v.regular)} hours = ${usd(regPay)}`,
        `Overtime pay = ${usd(otRate)} × ${num(v.ot)} hours = ${usd(otPay)}`,
        `Total for the week = ${usd(regPay)} + ${usd(otPay)} = ${usd(total)}`,
        `Annualized = ${usd(total)} × ${num(v.weeks)} weeks = ${usd0(total * v.weeks)}`,
      ],
      notes,
    };
  },
  whatIf: [
    { label: '5 more overtime hours', change: (v) => ({ ...v, ot: v.ot + 5 }) },
    { label: 'No overtime', change: (v) => ({ ...v, ot: 0 }) },
    { label: 'Double time instead', change: (v) => ({ ...v, mult: '2' }) },
    { label: '$2 an hour raise', change: (v) => ({ ...v, rate: v.rate + 2 }) },
  ],
};

export const page: CalcPage = {
  slug: 'overtime-calculator',
  name: 'Overtime Calculator',
  category: 'tax-pay',
  title: 'Overtime Calculator: Time and a Half & Double Time',
  description:
    'Free overtime calculator. Enter your hourly rate and hours to get your overtime rate, overtime pay and total weekly pay at time and a half or double time.',
  intro: 'Enter your hourly rate, regular hours and overtime hours to see your overtime rate, this week’s gross pay and what it adds up to over a year.',
  aliases: ['time and a half calculator', 'overtime pay calculator', 'double time calculator', 'ot calculator', 'overtime rate'],
  formula: 'Overtime rate = regular rate × 1.5 (or × 2)\nOvertime pay = overtime rate × overtime hours\nTotal pay = regular rate × regular hours + overtime pay',
  sections: [
    {
      heading: 'How overtime pay is calculated',
      html: `<p>Multiply your regular hourly rate by the overtime multiplier to get the overtime rate, then multiply by the overtime hours and add your regular pay.</p>
<p><strong>Worked example:</strong> you earn $22.00 an hour and work 48 hours in a week.</p>
<ul>
<li>Overtime rate = $22.00 × 1.5 = <strong>$33.00</strong></li>
<li>Regular pay = $22.00 × 40 = $880.00</li>
<li>Overtime pay = $33.00 × 8 = <strong>$264.00</strong></li>
<li>Total = $880.00 + $264.00 = <strong>$1,144.00</strong></li>
</ul>
<p>Those eight hours are 17% of the week’s hours and 23% of its pay. Averaged over all 48 hours, the week pays $23.83 an hour. If every week of the year looked like this one, annual pay would be $59,488 instead of $45,760.</p>`,
    },
    {
      heading: 'The federal 40-hour rule',
      html: `<p>The Fair Labor Standards Act (FLSA) requires employers to pay covered, nonexempt employees at least <strong>1.5 times their regular rate</strong> for every hour worked over <strong>40 in a workweek</strong>. Points that are often misunderstood:</p>
<ul>
<li><strong>It is weekly, not daily.</strong> Federal law does not require overtime for a long day. Working four 10-hour days is 40 hours and no federal overtime is due.</li>
<li><strong>Each workweek stands alone.</strong> A workweek is a fixed, recurring period of 168 hours. Hours cannot be averaged over two weeks, so 50 hours one week and 30 the next still includes 10 overtime hours.</li>
<li><strong>Weekends and holidays are not special.</strong> Federal law does not require extra pay for nights, weekends or holidays unless those hours push the week past 40.</li>
<li><strong>Only hours worked count.</strong> Paid vacation, sick leave and holidays that were not worked do not count toward the 40.</li>
<li><strong>Double time is not a federal requirement.</strong> It comes from state law, a union contract or employer policy.</li>
<li><strong>The regular rate can be more than the base wage.</strong> Nondiscretionary bonuses, shift differentials and most commissions must be included when the regular rate is worked out.</li>
</ul>`,
    },
    {
      heading: 'Who is exempt',
      html: `<p>Not every employee is entitled to overtime. The most common exemptions cover executive, administrative and professional employees who are paid a salary and whose duties meet tests set by the Department of Labor. The salary must also be at least the federal minimum for exemption, which is $684 a week ($35,568 a year) under the regulations currently enforced by the Department of Labor. A job title alone does not make someone exempt, and neither does being paid a salary.</p>
<p>Independent contractors are not covered by the FLSA. Whether a worker is truly a contractor depends on the working relationship, not on the label in the contract.</p>`,
    },
    {
      heading: 'State overtime rules',
      html: `<p>States can set stricter rules, and the employee gets whichever rule pays more. California, for example, requires time and a half for hours over 8 in a day and for the first 8 hours on the seventh consecutive day of work in a workweek, and double time for hours over 12 in a day. Alaska, Nevada and Colorado also have daily overtime rules. Several states set a higher salary threshold for exemption than the federal one.</p>
<p>This calculator applies the multiplier you choose to the overtime hours you enter. It does not decide which of your hours qualify, so check your state labor department’s rules if you work long days. To see overtime in the context of a full paycheck after taxes, use the <a href="/paycheck-calculator/">paycheck calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate time and a half?', a: 'Multiply your hourly rate by 1.5. At $22 an hour, time and a half is $33 an hour, so 8 overtime hours pay $264.' },
    { q: 'What is time and a half for $20 an hour?', a: '$30 an hour. Ten overtime hours at that rate pay $300, on top of $800 for a 40-hour week.' },
    { q: 'Is overtime after 8 hours a day or 40 hours a week?', a: 'Under federal law it is after 40 hours in a workweek. A few states, including California, Alaska, Nevada and Colorado, also require daily overtime.' },
    { q: 'Do salaried employees get overtime?', a: 'Some do. A salaried employee is owed overtime unless the job meets an FLSA exemption, which requires both specific duties and a salary of at least the federal minimum for exemption.' },
    { q: 'Is overtime taxed at a higher rate?', a: 'No. Overtime is taxed at the same rates as other wages, and Social Security and Medicare taxes apply to all of it. For tax years 2025 through 2028, eligible workers can deduct the premium part of FLSA overtime pay (the “half” in time and a half) on their federal return, up to $12,500, or $25,000 on a joint return, with the deduction phasing out at higher incomes.' },
    { q: 'Does holiday pay count toward overtime?', a: 'Not under federal law. Only hours actually worked count toward the 40-hour threshold, so a paid holiday you did not work is left out.' },
  ],
  related: ['paycheck-calculator', 'salary-calculator', 'hourly-to-salary-calculator', 'salary-to-hourly-calculator', 'pay-raise-calculator', 'hours-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'US Department of Labor: Overtime pay', url: 'https://www.dol.gov/agencies/whd/overtime' },
    { label: 'US Department of Labor: Fact Sheet #23, Overtime pay requirements of the FLSA', url: 'https://www.dol.gov/agencies/whd/fact-sheets/23-flsa-overtime-pay' },
    { label: 'US Department of Labor: Fact Sheet #17A, Exemptions for executive, administrative and professional employees', url: 'https://www.dol.gov/agencies/whd/fact-sheets/17a-overtime' },
    { label: 'IRS: One, Big, Beautiful Bill provisions (deduction for qualified overtime compensation)', url: 'https://www.irs.gov/newsroom/one-big-beautiful-bill-provisions' },
  ],
};
