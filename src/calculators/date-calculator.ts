import type { CalcLogic, CalcPage } from '../lib/types';
import { addDays, addMonths, daysBetween, longDate, num, parseDate, plural, shortDate, toISO } from '../lib/format';

/** Parse a date field; years before 1600 are rejected (JavaScript maps years 0 to 99 to the 1900s). */
function readDate(iso: unknown): Date | null {
  const d = parseDate(String(iso ?? ''));
  return d && Number(String(iso).slice(0, 4)) >= 1600 ? d : null;
}

function dayOfYear(d: Date): number {
  return Math.round((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
}

export const calc: CalcLogic = {
  fields: [
    { id: 'start', label: 'Start date', type: 'date', default: 'today' },
    {
      id: 'op',
      label: 'Operation',
      type: 'select',
      segmented: true,
      default: 'add',
      options: [
        { value: 'add', label: 'Add' },
        { value: 'subtract', label: 'Subtract' },
      ],
    },
    { id: 'years', label: 'Years', type: 'number', default: 0, min: 0, max: 1000, optional: true, half: true },
    { id: 'months', label: 'Months', type: 'number', default: 0, min: 0, max: 12000, optional: true, half: true },
    { id: 'weeks', label: 'Weeks', type: 'number', default: 0, min: 0, max: 60000, optional: true, half: true },
    { id: 'days', label: 'Days', type: 'number', default: 90, min: 0, max: 400000, optional: true, half: true },
  ],
  compute(v) {
    const start = readDate(v.start);
    if (!start) return { error: 'Enter a start date, using a year from 1600 onward.' };
    const parts = [v.years, v.months, v.weeks, v.days].map((n) => Number(n) || 0);
    if (parts.some((n) => !Number.isInteger(n))) return { error: 'Use whole numbers for years, months, weeks and days.' };
    const [years, months, weeks, days] = parts;
    const sign = v.op === 'subtract' ? -1 : 1;
    const monthShift = sign * (years * 12 + months);
    const dayShift = sign * (weeks * 7 + days);
    const targetYear = start.getUTCFullYear() + Math.floor((start.getUTCMonth() + monthShift) / 12);
    if (targetYear < 1600 || targetYear > 9998) return { error: 'The result is outside the supported range of years 1600 to 9998. Use a smaller amount.' };
    const afterMonths = addMonths(start, monthShift);
    const result = addDays(afterMonths, dayShift);
    const ry = result.getUTCFullYear();
    if (ry < 1600 || ry > 9998) return { error: 'The result is outside the supported range of years 1600 to 9998. Use a smaller amount.' };
    const clamped = monthShift !== 0 && afterMonths.getUTCDate() !== start.getUTCDate();
    const total = daysBetween(start, result);
    const amount =
      [years ? plural(years, 'year') : '', months ? plural(months, 'month') : '', weeks ? plural(weeks, 'week') : '', days ? plural(days, 'day') : '']
        .filter(Boolean)
        .join(', ') || '0 days';
    const verb = sign < 0 ? 'before' : 'after';
    const symbol = sign < 0 ? '−' : '+';
    const weekday = longDate(result).split(',')[0];
    const yearLength = (ry % 4 === 0 && ry % 100 !== 0) || ry % 400 === 0 ? 366 : 365;
    const steps = [`Start: ${longDate(start)}`];
    if (monthShift !== 0) {
      steps.push(
        `${symbol} ${[years ? plural(years, 'year') : '', months ? plural(months, 'month') : ''].filter(Boolean).join(' and ')} = ${longDate(afterMonths)}${
          clamped ? ` (that month has no day ${start.getUTCDate()}, so its last day is used)` : ''
        }`,
      );
    }
    if (dayShift !== 0) {
      steps.push(
        `${symbol} ${weeks ? `${num(weeks)} × 7 = ${num(weeks * 7)} days` : ''}${weeks && days ? ' and ' : ''}${days ? plural(days, 'day') : ''}${
          weeks && days ? ` = ${num(weeks * 7 + days)} days` : ''
        } = ${longDate(result)}`,
      );
    }
    steps.push(`Total change from the start date: ${plural(Math.abs(total), 'day')}`);
    return {
      primary: { label: `${amount} ${verb} the start date`, value: shortDate(result), sub: weekday },
      summary: `${amount} ${verb} ${longDate(start)} is ${longDate(result)}.`,
      items: [
        { label: 'Day of the week', value: weekday },
        { label: 'Numeric date', value: `${result.getUTCMonth() + 1}/${result.getUTCDate()}/${ry}`, hint: 'Month/day/year' },
        { label: 'ISO date', value: toISO(result) },
        { label: 'Total days moved', value: `${num(Math.abs(total))} ${sign < 0 ? 'back' : 'forward'}` },
        { label: 'In weeks', value: `${plural(Math.floor(Math.abs(total) / 7), 'week')}, ${plural(Math.abs(total) % 7, 'day')}` },
        { label: 'Day of the year', value: `${dayOfYear(result)} of ${yearLength}` },
      ],
      steps,
      notes: clamped ? [`${shortDate(afterMonths)} is used for the month step because the target month is shorter than day ${start.getUTCDate()}.`] : undefined,
    };
  },
  whatIf: [
    { label: '30 days', change: (v) => ({ ...v, years: 0, months: 0, weeks: 0, days: 30 }) },
    { label: '60 days', change: (v) => ({ ...v, years: 0, months: 0, weeks: 0, days: 60 }) },
    { label: '6 months', change: (v) => ({ ...v, years: 0, months: 6, weeks: 0, days: 0 }) },
    { label: '1 year', change: (v) => ({ ...v, years: 1, months: 0, weeks: 0, days: 0 }) },
  ],
};

export const page: CalcPage = {
  slug: 'date-calculator',
  name: 'Date Calculator',
  category: 'time-date',
  title: 'Date Calculator: Add or Subtract Days, Weeks, Months',
  description:
    'Add or subtract years, months, weeks and days from any date. Get the resulting date, its day of the week and the total number of days moved.',
  intro: 'Start from any date, add or subtract years, months, weeks and days, and get the resulting date and the day of the week it falls on.',
  aliases: ['add days to date', 'date plus days', 'subtract days from date', '90 days from today', 'days from today', 'date adder', 'what date is 30 days from now'],
  formula: 'New date = start date ± (years and months, by calendar) ± (weeks × 7 + days)',
  sections: [
    {
      heading: 'How to use the date calculator',
      html: `<p>Pick a start date (it opens on today), choose Add or Subtract, and fill in any mix of years, months, weeks and days. Leave the boxes you do not need at zero. The result shows the new date, its weekday, and how many days you moved in total.</p>
<p>The start date itself is not counted. Adding 1 day to a Monday gives Tuesday, and adding 7 days gives the following Monday.</p>`,
    },
    {
      heading: 'How months and years are added',
      html: `<p>Years and months are applied first, by the calendar, and keep the same day number: one month after March 15 is April 15. Weeks and days are then counted from that date. The same order is used when subtracting.</p>
<p>When the target month is too short, the last day of that month is used. One month after January 31, 2027 is February 28, 2027, because February has no 31st. One year after February 29, 2028 is February 28, 2029.</p>
<p>Because months vary from 28 to 31 days, “3 months” and “90 days” are not the same thing. Three months from January 1, 2027 is April 1, which happens to be 90 days. Three months from June 1, 2027 is September 1, which is 92 days.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>What date is 90 days after Friday, January 1, 2027? January has 30 days left after the 1st, February has 28 and March has 31, for 89 days, which lands on March 31. One more day gives <strong>Thursday, April 1, 2027</strong>. As a check, 90 days is 12 weeks and 6 days, and 6 days after a Friday is a Thursday.</p>
<p>Subtracting works the same way in reverse: 45 days before July 4, 2027 is May 20, 2027.</p>`,
    },
    {
      heading: 'Common uses',
      html: `<ul>
<li><strong>Deadlines:</strong> 30, 60 and 90 day windows for returns, invoices, notices and warranties.</li>
<li><strong>Planning back from a date:</strong> subtract 6 weeks from an event to find when invitations should go out.</li>
<li><strong>Medical and fitness schedules:</strong> a follow-up in 12 weeks or a 100-day program.</li>
<li><strong>Contracts and leases:</strong> a 12-month term from the start date.</li>
</ul>
<p>If a deadline is counted in working days, use the <a href="/business-days-calculator/">business days calculator</a>, which skips weekends and federal holidays.</p>`,
    },
  ],
  faqs: [
    { q: 'What date is 90 days from today?', a: 'Leave the start date on today, choose Add, and enter 90 in the days box. The calculator opens with this example. Ninety days is 12 weeks and 6 days, so the result falls one weekday earlier than today’s weekday.' },
    { q: 'Is the start date counted?', a: 'No. Counting begins the day after the start date, so 1 day after January 1 is January 2. If your rule counts the start date as day 1, enter one day fewer.' },
    { q: 'What happens when I add a month to the 31st?', a: 'If the target month has fewer days, the result is the last day of that month. One month after January 31 is February 28, or February 29 in a leap year.' },
    { q: 'Is 3 months the same as 90 days?', a: 'Not usually. Three calendar months range from 89 to 92 days depending on the months involved. Use the months box for calendar months and the days box for an exact day count.' },
    { q: 'How do I find the number of days between two dates instead?', a: 'Use the <a href="/date-difference-calculator/">date difference calculator</a>, which takes two dates and returns the days, weeks and months between them.' },
  ],
  related: ['date-difference-calculator', 'business-days-calculator', 'days-until-calculator', 'day-of-week-calculator', 'week-number-calculator', 'age-calculator'],
  updated: '2026-12-30',
};
