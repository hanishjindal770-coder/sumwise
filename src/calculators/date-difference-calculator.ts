import type { CalcLogic, CalcPage } from '../lib/types';
import { addDays, addMonths, daysBetween, longDate, num, parseDate, plural } from '../lib/format';

/** Parse a date field; years before 1600 are rejected (JavaScript maps years 0 to 99 to the 1900s). */
function readDate(iso: unknown): Date | null {
  const d = parseDate(String(iso ?? ''));
  return d && Number(String(iso).slice(0, 4)) >= 1600 ? d : null;
}

/**
 * Whole years, months and leftover days from a to b (b >= a). Whole months are counted with end-of-month clamping,
 * the same rule the date calculator uses when adding months, so the leftover days are never negative
 * (January 31 to March 1 is 1 month and 1 day).
 */
function calendarDiff(a: Date, b: Date): { years: number; months: number; days: number } {
  let m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (addMonths(a, m) > b) m -= 1;
  return { years: Math.floor(m / 12), months: m % 12, days: daysBetween(addMonths(a, m), b) };
}

/** Number of Monday-to-Friday days among `n` consecutive days starting on `start`. */
function weekdaysIn(start: Date, n: number): number {
  let count = Math.floor(n / 7) * 5;
  let dow = start.getUTCDay();
  for (let i = 0; i < n % 7; i++) {
    if (dow !== 0 && dow !== 6) count++;
    dow = (dow + 1) % 7;
  }
  return count;
}

export const calc: CalcLogic = {
  fields: [
    { id: 'start', label: 'Start date', type: 'date', default: '2027-01-01', half: true },
    { id: 'end', label: 'End date', type: 'date', default: '2027-07-04', half: true },
    {
      id: 'includeend',
      label: 'Count the end date',
      type: 'select',
      segmented: true,
      default: 'no',
      options: [
        { value: 'no', label: 'No' },
        { value: 'yes', label: 'Yes, add 1 day' },
      ],
      help: 'Choose Yes when both the first and last day count, such as a hotel stay counted in days or a project that runs through the end date.',
    },
  ],
  compute(v) {
    let a = readDate(v.start);
    let b = readDate(v.end);
    if (!a || !b) return { error: 'Enter both dates, using years from 1600 onward.' };
    const swapped = a > b;
    if (swapped) [a, b] = [b, a];
    const include = v.includeend === 'yes';
    // The counted span is the half-open range [a, stop): every day from the start up to, not including, `stop`.
    const stop = include ? addDays(b, 1) : b;
    const days = daysBetween(a, stop);
    const d = calendarDiff(a, stop);
    const weekdays = weekdaysIn(a, days);
    const weekends = days - weekdays;
    const totalMonths = d.years * 12 + d.months;
    const ymd = [d.years ? plural(d.years, 'year') : '', d.months ? plural(d.months, 'month') : '', d.days || (!d.years && !d.months) ? plural(d.days, 'day') : '']
      .filter(Boolean)
      .join(', ');
    const endNote = include ? 'counting both the start and end dates' : 'not counting the end date';
    return {
      primary: { label: 'Days between the dates', value: plural(days, 'day'), n: days, sub: ymd },
      summary: `From ${longDate(a)} to ${longDate(b)} is ${plural(days, 'day')}, ${endNote}.`,
      items: [
        { label: 'Years, months, days', value: ymd },
        ...(d.years ? [{ label: 'Months and days', value: `${plural(totalMonths, 'month')}, ${plural(d.days, 'day')}` }] : []),
        { label: 'Weeks and days', value: `${plural(Math.floor(days / 7), 'week')}, ${plural(days % 7, 'day')}` },
        { label: 'Weekdays', value: num(weekdays), hint: 'Monday to Friday' },
        { label: 'Weekend days', value: num(weekends), hint: 'Saturday and Sunday' },
        { label: 'Hours', value: num(days * 24) },
        { label: 'Minutes', value: num(days * 1440) },
        { label: 'Seconds', value: num(days * 86400) },
      ],
      chart: days > 0 ? { type: 'donut', segments: [{ label: 'Weekdays', value: weekdays }, { label: 'Weekend days', value: weekends }] } : undefined,
      chartTitle: 'Weekdays and weekend days in the range',
      steps: [
        `Start: ${longDate(a)}. End: ${longDate(b)}.`,
        `Days from start to end = ${num(daysBetween(a, b))}${include ? `, plus 1 to count the end date = ${num(days)}` : ' (the start date is counted, the end date is not)'}`,
        `Whole years: ${d.years}. Whole months after that: ${d.months}. Days left over: ${d.days}.`,
        `Weeks = ${num(days)} ÷ 7 = ${num(Math.floor(days / 7))} with ${days % 7} left over`,
        `Weekdays = ${num(weekdays)}, weekend days = ${num(days)} − ${num(weekdays)} = ${num(weekends)}`,
      ],
      notes: swapped ? ['The start date was after the end date, so the two were swapped.'] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'date-difference-calculator',
  name: 'Date Difference Calculator',
  category: 'time-date',
  title: 'Days Between Dates Calculator: Date Difference',
  description:
    'Count the days between two dates. See the difference in years, months and days, total weeks, weekdays and weekend days, with or without the end date.',
  intro: 'Pick two dates to see how far apart they are in days, weeks, and years, months and days, with weekdays and weekend days counted separately.',
  popular: true,
  aliases: ['days between dates', 'date duration', 'how many days between', 'days from date to date', 'date to date calculator', 'day counter'],
  formula: 'Days between = end date − start date   (add 1 to count the end date too)',
  sections: [
    {
      heading: 'How the days are counted',
      html: `<p>The calculator subtracts the start date from the end date. That counts the start date but <strong>not the end date</strong>, which is the usual convention: from Monday to Friday of the same week is 4 days. If both the first and last day should count, switch “Count the end date” to Yes and one day is added, making Monday to Friday 5 days.</p>
<p>The years, months and days figure counts whole years first, then whole months, then the days left over. A month runs from a day number to the same day number in the next month, so January 15 to February 15 is one month. When the next month is too short, its last day completes the month: January 31 to February 28 is one month. Leap days are included automatically.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>From Friday, January 1, 2027 to Sunday, July 4, 2027:</p>
<ul>
<li>January through June has 31 + 28 + 31 + 30 + 31 + 30 = 181 days, which reaches July 1. Three more days reach July 4, for <strong>184 days</strong>.</li>
<li>As calendar units that is 6 months and 3 days, or 26 weeks and 2 days.</li>
<li>Of those 184 days, 131 are weekdays and 53 fall on a Saturday or Sunday.</li>
</ul>
<p>With the end date counted, the answer is 185 days, and July 4 itself, a Sunday, brings the weekend days to 54.</p>`,
    },
    {
      heading: 'When to count the end date',
      html: `<ul>
<li><strong>Do not count it</strong> for ages, anniversaries, countdowns, hotel nights, and “how many days until” questions.</li>
<li><strong>Count it</strong> when both days are in use: a rental from the 1st through the 5th is 5 days, and a job that starts Monday and ends Friday covers 5 working days.</li>
<li><strong>Legal and contract deadlines</strong> often exclude the first day and include the last, which gives the same number as not counting the end date. Check the rule that applies to your court or contract.</li>
</ul>`,
    },
    {
      heading: 'Weekdays, weekends and holidays',
      html: `<p>Weekdays here means Monday through Friday. Public holidays are not removed. To count working days with the 11 US federal holidays taken out, use the <a href="/business-days-calculator/">business days calculator</a>. To move forward or back from a single date by a set number of days, weeks or months, use the <a href="/date-calculator/">date calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate the number of days between two dates?', a: 'Subtract the earlier date from the later one. The result counts the first day but not the last. For example, March 1 to March 31 is 30 days, or 31 days if you count both.' },
    { q: 'Does the calculator include the end date?', a: 'Not by default. Set “Count the end date” to Yes to add one day so that both the start and end dates are counted.' },
    { q: 'How many days are in a year?', a: 'A common year has 365 days and a leap year has 366. Leap years are divisible by 4, except century years, which must be divisible by 400. 2028 is the next leap year.' },
    { q: 'How many weeks are between two dates?', a: 'Divide the number of days by 7. The whole number is the weeks and the remainder is the extra days, so 184 days is 26 weeks and 2 days.' },
    { q: 'How do I count only working days?', a: 'The weekdays figure counts Monday through Friday. To also remove federal holidays, use the <a href="/business-days-calculator/">business days calculator</a>.' },
    { q: 'Can I use dates in the past?', a: 'Yes. Any two dates from the year 1600 onward work, in either order. If the start is later than the end, the calculator swaps them.' },
  ],
  related: ['date-calculator', 'business-days-calculator', 'days-until-calculator', 'age-calculator', 'week-number-calculator', 'day-of-week-calculator'],
  updated: '2026-12-30',
};
