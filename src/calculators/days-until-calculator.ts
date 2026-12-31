import type { CalcLogic, CalcPage } from '../lib/types';
import { addDays, addMonths, daysBetween, longDate, num, parseDate, plural, shortDate } from '../lib/format';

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

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** The nth (1-based) given weekday of a month; n = -1 means the last one. Month is 0-based, weekday 0 = Sunday. */
function nthWeekday(y: number, month: number, weekday: number, n: number): Date {
  if (n < 0) {
    const last = utc(y, month + 1, 0);
    return addDays(last, -((last.getUTCDay() - weekday + 7) % 7));
  }
  const first = utc(y, month, 1);
  return addDays(first, ((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7);
}

/** Western (Gregorian) Easter Sunday, by the anonymous Gregorian algorithm. */
function easter(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month - 1, day);
}

/**
 * Federal individual tax filing deadline: April 15, moved to the next business day when it falls on a weekend
 * or on Emancipation Day, the District of Columbia holiday on April 16 (observed Friday or Monday if on a weekend).
 */
function taxDay(y: number): Date {
  const dow = utc(y, 3, 15).getUTCDay();
  if (dow === 5) return utc(y, 3, 18); // Friday: Emancipation Day observed on the 15th, so Monday the 18th
  if (dow === 6) return utc(y, 3, 18); // Saturday: Monday the 17th is Emancipation Day observed, so Tuesday
  if (dow === 0) return utc(y, 3, 17); // Sunday: Monday the 16th is Emancipation Day, so Tuesday
  return utc(y, 3, 15);
}

interface Event {
  id: string;
  name: string;
  rule: string;
  on: (year: number) => Date;
}

const EVENTS: Event[] = [
  { id: 'christmas', name: 'Christmas Day', rule: 'December 25', on: (y) => utc(y, 11, 25) },
  { id: 'newyear', name: 'New Year’s Day', rule: 'January 1', on: (y) => utc(y, 0, 1) },
  { id: 'valentines', name: 'Valentine’s Day', rule: 'February 14', on: (y) => utc(y, 1, 14) },
  { id: 'easter', name: 'Easter Sunday', rule: 'First Sunday after the first full moon on or after March 21', on: easter },
  { id: 'taxday', name: 'Tax Day', rule: 'April 15, or the next business day', on: taxDay },
  { id: 'mothersday', name: 'Mother’s Day', rule: 'Second Sunday in May', on: (y) => nthWeekday(y, 4, 0, 2) },
  { id: 'memorialday', name: 'Memorial Day', rule: 'Last Monday in May', on: (y) => nthWeekday(y, 4, 1, -1) },
  { id: 'fathersday', name: 'Father’s Day', rule: 'Third Sunday in June', on: (y) => nthWeekday(y, 5, 0, 3) },
  { id: 'july4', name: 'Independence Day', rule: 'July 4', on: (y) => utc(y, 6, 4) },
  { id: 'laborday', name: 'Labor Day', rule: 'First Monday in September', on: (y) => nthWeekday(y, 8, 1, 1) },
  { id: 'halloween', name: 'Halloween', rule: 'October 31', on: (y) => utc(y, 9, 31) },
  { id: 'thanksgiving', name: 'Thanksgiving', rule: 'Fourth Thursday in November', on: (y) => nthWeekday(y, 10, 4, 4) },
  { id: 'blackfriday', name: 'Black Friday', rule: 'Day after Thanksgiving', on: (y) => addDays(nthWeekday(y, 10, 4, 4), 1) },
  { id: 'newyearseve', name: 'New Year’s Eve', rule: 'December 31', on: (y) => utc(y, 11, 31) },
];

/** The next time the event happens on or after `from`. */
function nextOccurrence(e: Event, from: Date): Date {
  const y = from.getUTCFullYear();
  const thisYear = e.on(y);
  return thisYear >= from ? thisYear : e.on(y + 1);
}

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
    {
      id: 'event',
      label: 'Count down to',
      type: 'select',
      default: 'christmas',
      options: [...EVENTS.map((e) => ({ value: e.id, label: e.name })), { value: 'custom', label: 'A date I choose' }],
    },
    { id: 'target', label: 'Your date', type: 'date', default: 'today+100', showIf: { event: 'custom' } },
    { id: 'from', label: 'Count from', type: 'date', default: 'today', help: 'Defaults to today. Holidays are found for their next occurrence on or after this date.' },
  ],
  compute(v) {
    const from = readDate(v.from);
    if (!from) return { error: 'Enter the date to count from, using a year from 1600 onward.' };
    if (from.getUTCFullYear() > 9990) return { error: 'Enter a “count from” date before the year 9990.' };
    const event = EVENTS.find((e) => e.id === v.event);
    let target: Date;
    let name: string;
    if (event) {
      target = nextOccurrence(event, from);
      name = event.name;
    } else {
      const t = readDate(v.target);
      if (!t) return { error: 'Enter the date you are counting down to, using a year from 1600 onward.' };
      target = t;
      name = shortDate(t);
    }
    const upcoming = EVENTS.map((e) => ({ e, date: nextOccurrence(e, from) }))
      .map((x) => ({ ...x, days: daysBetween(from, x.date) }))
      .sort((a, b) => a.days - b.days);
    const table = {
      title: `Days until upcoming US dates from ${shortDate(from)}`,
      columns: ['Occasion', 'Date', 'Days away', 'Weeks'],
      rows: upcoming.map((x) => [x.e.name, longDate(x.date), x.days === 0 ? 'Today' : num(x.days), num(x.days / 7, 1)]),
      note: 'Tax Day is the federal filing deadline: April 15, moved to the next business day for weekends and the Emancipation Day holiday in Washington, DC.',
    };

    const signed = daysBetween(from, target);
    const past = signed < 0;
    const days = Math.abs(signed);
    const [a, b] = past ? [target, from] : [from, target];
    const d = calendarDiff(a, b);
    const totalMonths = d.years * 12 + d.months;
    // Weekdays counted over the same days as the total: the day after the earlier date through the later date.
    const weekdays = weekdaysIn(addDays(a, 1), days);
    const label = event ? `Days until ${name}` : past ? `Days since ${name}` : `Days until ${name}`;
    const summary =
      days === 0
        ? event
          ? `${name} is today, ${longDate(target)}.`
          : `${longDate(target)} is the same day you are counting from.`
        : past
          ? `${longDate(target)} was ${plural(days, 'day')} before ${longDate(from)}.`
          : `${event ? `${name} falls on ${longDate(target)}` : longDate(target)}${event ? ', which' : ''} is ${plural(days, 'day')} after ${longDate(from)}.`;
    return {
      primary: {
        label,
        value: days === 0 ? 'Today' : plural(days, 'day'),
        n: days,
        sub: longDate(target),
      },
      summary,
      items: [
        { label: 'Date', value: longDate(target), hint: event ? event.rule : undefined },
        { label: 'Weeks and days', value: `${plural(Math.floor(days / 7), 'week')}, ${plural(days % 7, 'day')}` },
        { label: 'Months and days', value: `${plural(totalMonths, 'month')}, ${plural(d.days, 'day')}` },
        { label: 'Weekdays', value: num(weekdays), hint: 'Monday to Friday' },
        { label: 'Weekend days', value: num(days - weekdays) },
        { label: past ? 'Nights since' : 'Sleeps', value: num(days) },
        { label: 'Hours', value: num(days * 24), hint: 'Midnight to midnight' },
      ],
      table,
      steps: [
        `Count from: ${longDate(from)}`,
        event ? `${name} rule: ${event.rule}. Next occurrence on or after the start: ${longDate(target)}` : `Target date: ${longDate(target)}`,
        `${past ? 'Start − target' : 'Target − start'} = ${plural(days, 'day')} (the earlier date is not counted, the later date is)`,
        `${num(days)} ÷ 7 = ${num(Math.floor(days / 7))} weeks with ${plural(days % 7, 'day')} left over`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'days-until-calculator',
  name: 'Days Until Calculator',
  category: 'time-date',
  title: 'Days Until Calculator: Countdown to Any Date or Holiday',
  description:
    'Count the days until Christmas, Thanksgiving, Tax Day, July 4 or any date you choose. See weeks, months, weekdays and a table of upcoming US dates.',
  intro: 'Choose a US holiday or enter your own date to see how many days, weeks and weekdays are left until it arrives.',
  aliases: ['countdown', 'how many days until', 'days until christmas', 'days till', 'days until thanksgiving', 'day countdown', 'how many sleeps'],
  formula: 'Days until = target date − today',
  sections: [
    {
      heading: 'How the countdown works',
      html: `<p>The calculator subtracts the “count from” date, which starts on today, from the target date. Today is not counted and the target day is, so if today is December 20, Christmas is 5 days away. The same number is the count of nights, or “sleeps”, in between.</p>
<p>When you choose a holiday, the calculator finds its next occurrence. Once this year’s date has passed, it rolls over to next year automatically. On the day itself it reports “Today”. Pick “A date I choose” for birthdays, weddings, trips, due dates or any other date. A custom date in the past is reported as days since.</p>`,
    },
    {
      heading: 'How the holiday dates are found',
      html: `<table><thead><tr><th>Occasion</th><th>Rule</th><th>2027 date</th></tr></thead><tbody>
<tr><td>New Year’s Day</td><td>January 1</td><td>Friday, January 1</td></tr>
<tr><td>Valentine’s Day</td><td>February 14</td><td>Sunday, February 14</td></tr>
<tr><td>Easter Sunday</td><td>First Sunday after the first full moon on or after March 21</td><td>March 28</td></tr>
<tr><td>Tax Day</td><td>April 15, or the next business day</td><td>Thursday, April 15</td></tr>
<tr><td>Mother’s Day</td><td>Second Sunday in May</td><td>May 9</td></tr>
<tr><td>Memorial Day</td><td>Last Monday in May</td><td>May 31</td></tr>
<tr><td>Father’s Day</td><td>Third Sunday in June</td><td>June 20</td></tr>
<tr><td>Independence Day</td><td>July 4</td><td>Sunday, July 4</td></tr>
<tr><td>Labor Day</td><td>First Monday in September</td><td>September 6</td></tr>
<tr><td>Halloween</td><td>October 31</td><td>Sunday, October 31</td></tr>
<tr><td>Thanksgiving</td><td>Fourth Thursday in November</td><td>November 25</td></tr>
<tr><td>Christmas Day</td><td>December 25</td><td>Saturday, December 25</td></tr>
</tbody></table>
<p>Tax Day moves when April 15 lands on a weekend or on Emancipation Day, a Washington, DC holiday on April 16. In 2028 April 15 is a Saturday and the following Monday is the observed holiday, so federal returns are due Tuesday, April 18.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Counting from Wednesday, December 30, 2026, this year’s Christmas has already passed, so the next one is Saturday, December 25, 2027. December 30, 2026 to December 30, 2027 is 365 days, and Christmas is 5 days earlier, giving <strong>360 days</strong>. That is 51 weeks and 3 days, or 11 months and 25 days.</p>`,
    },
    {
      heading: 'Weekdays and working days',
      html: `<p>The weekdays figure counts Monday through Friday between the two dates, which helps for school days or work days left. It does not remove public holidays. For that, use the <a href="/business-days-calculator/">business days calculator</a>. To find the date a set number of days from now, use the <a href="/date-calculator/">date calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'How many days until Christmas?', a: 'Choose Christmas Day in the list. Christmas is December 25 every year, and the calculator counts from today to the next December 25. On December 1 the answer is 24 days.' },
    { q: 'Does the countdown include today?', a: 'No. Today is not counted and the target day is. If the event is tomorrow, the answer is 1 day.' },
    { q: 'When is Thanksgiving?', a: 'Thanksgiving is the fourth Thursday in November, so it falls between November 22 and November 28. In 2027 it is November 25.' },
    { q: 'When is Tax Day in 2027?', a: 'Federal individual income tax returns for 2026 are due Thursday, April 15, 2027. The date moves to the next business day when April 15 falls on a weekend or on the Emancipation Day holiday in Washington, DC.' },
    { q: 'How many weeks until my date?', a: 'Divide the days by 7. The calculator shows this as whole weeks plus leftover days, so 360 days is 51 weeks and 3 days.' },
    { q: 'Can I count down from a date other than today?', a: 'Yes. Change the “Count from” date. Holidays are then found for their next occurrence on or after that date.' },
  ],
  related: ['date-difference-calculator', 'date-calculator', 'business-days-calculator', 'age-calculator', 'day-of-week-calculator', 'pregnancy-due-date-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'IRS: When to file', url: 'https://www.irs.gov/filing/individuals/when-to-file' },
    { label: 'US Office of Personnel Management: Federal holidays', url: 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/' },
  ],
};
