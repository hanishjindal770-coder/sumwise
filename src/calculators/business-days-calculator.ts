import type { CalcLogic, CalcPage } from '../lib/types';
import { addDays, daysBetween, longDate, num, parseDate, plural, shortDate, toISO } from '../lib/format';

/** Parse a date field; years before 1600 are rejected (JavaScript maps years 0 to 99 to the 1900s). */
function readDate(iso: unknown): Date | null {
  const d = parseDate(String(iso ?? ''));
  return d && Number(String(iso).slice(0, 4)) >= 1600 ? d : null;
}

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

/** The nth (1-based) given weekday of a month; n = -1 means the last one. Month is 0-based, weekday 0 = Sunday. */
function nthWeekday(y: number, month: number, weekday: number, n: number): Date {
  if (n < 0) {
    const last = utc(y, month + 1, 0);
    return addDays(last, -((last.getUTCDay() - weekday + 7) % 7));
  }
  const first = utc(y, month, 1);
  return addDays(first, ((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7);
}

interface Holiday {
  name: string;
  /** The legal holiday date. */
  actual: Date;
  /** The weekday federal employees get off: Friday for a Saturday holiday, Monday for a Sunday holiday. */
  observed: Date;
}

/** The 11 federal holidays (5 U.S.C. 6103) for a calendar year, under today's rules. Juneteenth starts in 2021. */
function federalHolidays(y: number): Holiday[] {
  const list: [string, Date][] = [
    ['New Year’s Day', utc(y, 0, 1)],
    ['Martin Luther King Jr. Day', nthWeekday(y, 0, 1, 3)],
    ['Washington’s Birthday (Presidents’ Day)', nthWeekday(y, 1, 1, 3)],
    ['Memorial Day', nthWeekday(y, 4, 1, -1)],
    ...(y >= 2021 ? ([['Juneteenth', utc(y, 5, 19)]] as [string, Date][]) : []),
    ['Independence Day', utc(y, 6, 4)],
    ['Labor Day', nthWeekday(y, 8, 1, 1)],
    ['Columbus Day', nthWeekday(y, 9, 1, 2)],
    ['Veterans Day', utc(y, 10, 11)],
    ['Thanksgiving Day', nthWeekday(y, 10, 4, 4)],
    ['Christmas Day', utc(y, 11, 25)],
  ];
  return list.map(([name, actual]) => {
    const dow = actual.getUTCDay();
    return { name, actual, observed: dow === 6 ? addDays(actual, -1) : dow === 0 ? addDays(actual, 1) : actual };
  });
}

/** Observed holidays with observed date in [from, to], in date order. */
function holidaysBetween(from: Date, to: Date): Holiday[] {
  const out: Holiday[] = [];
  // A January 1 that falls on Saturday is observed on December 31 of the year before, so look one year ahead.
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear() + 1; y++) {
    for (const h of federalHolidays(y)) if (h.observed >= from && h.observed <= to) out.push(h);
  }
  return out.sort((a, b) => a.observed.getTime() - b.observed.getTime());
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

function holidayRow(h: Holiday): string[] {
  const shifted = h.observed.getTime() !== h.actual.getTime();
  return [h.name, longDate(h.observed), shifted ? `Observed (holiday is ${longDate(h.actual).split(',').slice(0, 2).join(',')})` : 'On the holiday itself'];
}

const MAX_TABLE = 120;

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'What do you want to do?',
      type: 'select',
      segmented: true,
      default: 'between',
      options: [
        { value: 'between', label: 'Count business days' },
        { value: 'add', label: 'Add business days to a date' },
      ],
    },
    { id: 'start', label: 'Start date', type: 'date', default: '2027-01-01', half: true },
    { id: 'end', label: 'End date', type: 'date', default: '2027-12-31', half: true, showIf: { mode: 'between' } },
    { id: 'days', label: 'Business days', type: 'number', default: 10, min: 0, max: 5000, half: true, showIf: { mode: 'add' } },
    {
      id: 'direction',
      label: 'Direction',
      type: 'select',
      segmented: true,
      default: 'after',
      showIf: { mode: 'add' },
      options: [
        { value: 'after', label: 'After the start date' },
        { value: 'before', label: 'Before the start date' },
      ],
    },
    {
      id: 'holidays',
      label: 'US federal holidays',
      type: 'select',
      segmented: true,
      default: 'exclude',
      options: [
        { value: 'exclude', label: 'Skip them' },
        { value: 'include', label: 'Count as business days' },
      ],
    },
    {
      id: 'includeend',
      label: 'Count the end date',
      type: 'select',
      segmented: true,
      default: 'yes',
      showIf: { mode: 'between' },
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ],
      help: 'The start date is always counted when it is a business day. Yes matches the NETWORKDAYS function in Excel and Google Sheets.',
    },
  ],
  compute(v) {
    const start = readDate(v.start);
    if (!start) return { error: 'Enter a start date, using a year from 1600 onward.' };
    const skipHolidays = v.holidays !== 'include';

    if (v.mode === 'add') {
      const n = Number(v.days) || 0;
      if (!Number.isInteger(n) || n < 0) return { error: 'Enter a whole number of business days, 0 or more.' };
      if (start.getUTCFullYear() > 9900) return { error: 'Enter a start date before the year 9900.' };
      const dir = v.direction === 'before' ? -1 : 1;
      // Holidays for a window wide enough to hold the answer (n business days never span more than about 1.5n + 30 days).
      const reach = Math.ceil(n * 1.5) + 40;
      const lo = dir > 0 ? start : addDays(start, -reach);
      const hi = dir > 0 ? addDays(start, reach) : start;
      if (lo.getUTCFullYear() < 1600) return { error: 'The result falls before the year 1600. Use a later start date or fewer days.' };
      const all = holidaysBetween(lo, hi);
      const holidaySet = new Set(skipHolidays ? all.map((h) => toISO(h.observed)) : []);
      let cur = start;
      let left = n;
      let weekendsSkipped = 0;
      const skipped: Holiday[] = [];
      while (left > 0) {
        cur = addDays(cur, dir);
        if (isWeekend(cur)) weekendsSkipped++;
        else if (holidaySet.has(toISO(cur))) skipped.push(all.find((h) => toISO(h.observed) === toISO(cur))!);
        else left--;
      }
      skipped.sort((a, b) => a.observed.getTime() - b.observed.getTime());
      const calendarDays = Math.abs(daysBetween(start, cur));
      const word = dir > 0 ? 'after' : 'before';
      const startIsBusiness = !isWeekend(start) && !holidaySet.has(toISO(start));
      return {
        primary: { label: `${plural(n, 'business day')} ${word} ${shortDate(start)}`, value: shortDate(cur), sub: longDate(cur).split(',')[0] },
        summary: `${plural(n, 'business day')} ${word} ${longDate(start)} is ${longDate(cur)}, which is ${plural(calendarDays, 'calendar day')} ${dir > 0 ? 'later' : 'earlier'}.`,
        items: [
          { label: 'Resulting date', value: longDate(cur) },
          { label: 'Calendar days', value: num(calendarDays) },
          { label: 'Weekend days skipped', value: num(weekendsSkipped) },
          { label: 'Federal holidays skipped', value: skipHolidays ? num(skipped.length) : 'Not skipped' },
          { label: 'Start date', value: startIsBusiness ? 'A business day (not counted)' : 'Not a business day' },
        ],
        table: skipped.length
          ? { title: 'Federal holidays skipped', columns: ['Holiday', 'Day off', 'Note'], rows: skipped.map(holidayRow) }
          : undefined,
        steps: [
          `Start on ${longDate(start)}. The start date is not counted.`,
          `Step ${dir > 0 ? 'forward' : 'back'} one day at a time, counting only Monday to Friday${skipHolidays ? ' and skipping federal holidays' : ''}.`,
          `Skipped ${plural(weekendsSkipped, 'weekend day')}${skipHolidays ? ` and ${plural(skipped.length, 'federal holiday')}` : ''}.`,
          `${plural(n, 'business day')} + ${num(weekendsSkipped)} weekend days${skipHolidays ? ` + ${num(skipped.length)} holidays` : ''} = ${plural(calendarDays, 'calendar day')}, landing on ${longDate(cur)}.`,
        ],
      };
    }

    const endIn = readDate(v.end);
    if (!endIn) return { error: 'Enter an end date, using a year from 1600 onward.' };
    let a = start;
    let b = endIn;
    const swapped = a > b;
    if (swapped) [a, b] = [b, a];
    const include = v.includeend !== 'no';
    // Days counted: a through `last`, both inclusive.
    const last = include ? b : addDays(b, -1);
    const calendarDays = daysBetween(a, last) + 1;
    const weekdays = weekdaysIn(a, calendarDays);
    const weekendDays = calendarDays - weekdays;
    const hols = calendarDays > 0 ? holidaysBetween(a, last) : [];
    const business = weekdays - (skipHolidays ? hols.length : 0);
    const endText = include ? 'counting both the start and end dates' : 'counting the start date but not the end date';
    return {
      primary: {
        label: 'Business days',
        value: plural(business, 'business day'),
        n: business,
        sub: `${plural(calendarDays, 'calendar day')} in the range`,
      },
      summary: `There are ${plural(business, 'business day')} from ${longDate(a)} to ${longDate(b)}, ${endText}${skipHolidays ? ' and skipping federal holidays' : ''}.`,
      items: [
        { label: 'Calendar days', value: num(calendarDays) },
        { label: 'Weekdays', value: num(weekdays), hint: 'Monday to Friday' },
        { label: 'Weekend days', value: num(weekendDays), hint: 'Saturday and Sunday' },
        { label: 'Federal holidays on weekdays', value: num(hols.length), hint: skipHolidays ? 'Removed from the count' : 'Counted as business days' },
        { label: 'Work weeks', value: num(business / 5, 1), hint: 'Business days ÷ 5' },
        { label: 'Work hours', value: num(business * 8), hint: 'At 8 hours a day' },
      ],
      chart:
        calendarDays > 0
          ? {
              type: 'donut',
              segments: [
                { label: 'Business days', value: business },
                { label: 'Weekend days', value: weekendDays },
                ...(skipHolidays && hols.length ? [{ label: 'Federal holidays', value: hols.length }] : []),
              ],
            }
          : undefined,
      chartTitle: 'How the calendar days split',
      table: hols.length
        ? {
            title: `Federal holidays in the range${skipHolidays ? '' : ' (not removed)'}`,
            columns: ['Holiday', 'Day off', 'Note'],
            rows: hols.slice(0, MAX_TABLE).map(holidayRow),
            note:
              hols.length > MAX_TABLE
                ? `Showing the first ${MAX_TABLE} of ${num(hols.length)} holidays. All of them are included in the count.`
                : 'A holiday on Saturday is observed the Friday before. A holiday on Sunday is observed the Monday after.',
          }
        : undefined,
      steps: [
        `Range: ${longDate(a)} to ${longDate(last)} = ${plural(calendarDays, 'calendar day')}${include ? '' : ' (end date left out)'}`,
        `Full weeks: ${num(Math.floor(calendarDays / 7))} × 5 = ${num(Math.floor(calendarDays / 7) * 5)} weekdays, plus ${num(weekdays - Math.floor(calendarDays / 7) * 5)} in the ${calendarDays % 7} leftover days = ${num(weekdays)} weekdays`,
        `Federal holidays observed on a weekday in the range: ${num(hols.length)}`,
        skipHolidays ? `Business days = ${num(weekdays)} − ${num(hols.length)} = ${num(business)}` : `Holidays are counted as business days, so business days = ${num(weekdays)}`,
      ],
      notes: swapped ? ['The start date was after the end date, so the two were swapped.'] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'business-days-calculator',
  name: 'Business Days Calculator',
  category: 'time-date',
  title: 'Business Days Calculator: Working Days Between Dates',
  description:
    'Count working days between two dates or add business days to a date. Skips weekends and the 11 US federal holidays, and lists each holiday in the range.',
  intro: 'Count the working days between two dates, or find the date a set number of business days from a start date, skipping weekends and US federal holidays.',
  aliases: ['working days calculator', 'workdays between dates', 'business days from today', 'networkdays', 'weekdays between dates', 'add business days', 'work days in a year'],
  formula: 'Business days = weekdays (Mon to Fri) in the range − federal holidays observed on a weekday',
  sections: [
    {
      heading: 'How business days are counted',
      html: `<p>A business day here is Monday through Friday, except a US federal holiday. The calculator counts the weekdays in your range, then removes each federal holiday that is observed on one of them.</p>
<p>In count mode the <strong>start date is counted</strong> if it is a business day, and the <strong>end date is counted too</strong> unless you switch “Count the end date” to No. Counting both ends matches the NETWORKDAYS function in Excel and Google Sheets. In add mode the start date is not counted: 1 business day after a Friday is the following Monday, the same as the WORKDAY function.</p>`,
    },
    {
      heading: 'The 11 federal holidays and observed dates',
      html: `<table><thead><tr><th>Holiday</th><th>Rule</th><th>Day off in 2027</th></tr></thead><tbody>
<tr><td>New Year’s Day</td><td>January 1</td><td>Fri, Jan 1</td></tr>
<tr><td>Martin Luther King Jr. Day</td><td>Third Monday in January</td><td>Mon, Jan 18</td></tr>
<tr><td>Washington’s Birthday</td><td>Third Monday in February</td><td>Mon, Feb 15</td></tr>
<tr><td>Memorial Day</td><td>Last Monday in May</td><td>Mon, May 31</td></tr>
<tr><td>Juneteenth</td><td>June 19</td><td>Fri, Jun 18 (observed)</td></tr>
<tr><td>Independence Day</td><td>July 4</td><td>Mon, Jul 5 (observed)</td></tr>
<tr><td>Labor Day</td><td>First Monday in September</td><td>Mon, Sep 6</td></tr>
<tr><td>Columbus Day</td><td>Second Monday in October</td><td>Mon, Oct 11</td></tr>
<tr><td>Veterans Day</td><td>November 11</td><td>Thu, Nov 11</td></tr>
<tr><td>Thanksgiving Day</td><td>Fourth Thursday in November</td><td>Thu, Nov 25</td></tr>
<tr><td>Christmas Day</td><td>December 25</td><td>Fri, Dec 24 (observed)</td></tr>
</tbody></table>
<p>When a holiday falls on a Saturday, federal offices close the Friday before. When it falls on a Sunday, they close the Monday after. The calculator uses these observed dates. Today’s rules are applied to every year, with Juneteenth included from 2021, the year it became a federal holiday.</p>`,
    },
    {
      heading: 'Worked example: working days in 2027',
      html: `<p>From January 1, 2027 through December 31, 2027 there are 365 calendar days. That is 52 full weeks (260 weekdays) plus one extra day, a Friday, for 261 weekdays and 104 weekend days.</p>
<p>Twelve observed federal holidays land in the range rather than 11, because January 1, 2028 is a Saturday and is observed on Friday, December 31, 2027. That leaves 261 − 12 = <strong>249 business days</strong>.</p>
<p>In add mode, 10 business days after Friday, January 1, 2027 is Friday, January 15, 2027: two full work weeks with two weekends skipped.</p>`,
    },
    {
      heading: 'What this calculator does not know',
      html: `<p>Private employers are not required to follow the federal holiday list, and many stay open on Columbus Day or Veterans Day or close on the day after Thanksgiving. State holidays, bank-specific closures and company shutdowns are not included. Stock markets follow a different calendar, closing on Good Friday and staying open on Columbus Day and Veterans Day. If your workplace ignores federal holidays, choose “Count as business days” to count every weekday.</p>`,
    },
  ],
  faqs: [
    { q: 'How many business days are in a year?', a: 'A year has 260 to 262 weekdays. Removing the 11 federal holidays leaves about 250 business days. In 2027 there are 261 weekdays and 249 business days, because a twelfth observed holiday falls on December 31.' },
    { q: 'Does the count include the start and end dates?', a: 'Yes by default, when they are business days. Switch “Count the end date” to No to leave the end date out. In add mode the start date is not counted.' },
    { q: 'What is 5 business days from today?', a: 'Five business days is one calendar week when no holiday is in the way, so it is the same weekday next week. Use the add mode with your start date to account for holidays.' },
    { q: 'Is Saturday a business day?', a: 'Not in the usual sense used for contracts, shipping estimates and banking, where business days are Monday through Friday except holidays. This calculator never counts Saturday or Sunday.' },
    { q: 'What happens when a federal holiday falls on a weekend?', a: 'A Saturday holiday is observed on the Friday before and a Sunday holiday on the Monday after. July 4, 2027 is a Sunday, so the day off is Monday, July 5.' },
    { q: 'How do I count all days, including weekends?', a: 'Use the <a href="/date-difference-calculator/">date difference calculator</a>, which counts every calendar day and also shows weekdays and weekend days separately.' },
  ],
  related: ['date-difference-calculator', 'date-calculator', 'days-until-calculator', 'hours-calculator', 'week-number-calculator', 'day-of-week-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'US Office of Personnel Management: Federal holidays', url: 'https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/' },
    { label: '5 U.S.C. 6103: Holidays', url: 'https://www.govinfo.gov/app/details/USCODE-2023-title5/USCODE-2023-title5-partIII-subpartE-chap61-subchapI-sec6103' },
  ],
};
