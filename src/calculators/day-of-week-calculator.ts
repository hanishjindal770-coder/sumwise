import type { CalcLogic, CalcPage } from '../lib/types';
import { addDays, daysBetween, longDate, num, parseDate, plural, shortDate } from '../lib/format';

/** Parse a date field; years before 1600 are rejected (JavaScript maps years 0 to 99 to the 1900s). */
function readDate(iso: unknown): Date | null {
  const d = parseDate(String(iso ?? ''));
  return d && Number(String(iso).slice(0, 4)) >= 1600 ? d : null;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** ISO 8601 week: weeks start on Monday and week 1 is the week containing the first Thursday of the year. */
function isoWeek(d: Date): { week: number; year: number } {
  const thursday = addDays(d, 3 - ((d.getUTCDay() + 6) % 7));
  const year = thursday.getUTCFullYear();
  return { week: Math.floor(daysBetween(utc(year, 0, 1), thursday) / 7) + 1, year };
}

function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${num(n)}${s}`;
}

export const calc: CalcLogic = {
  fields: [{ id: 'date', label: 'Date', type: 'date', default: 'today', help: 'Any date from the year 1600 to 9999, such as a birthday or a future event.' }],
  compute(v) {
    const d = readDate(v.date);
    if (!d) return { error: 'Enter a date, using a year from 1600 onward.' };
    const y = d.getUTCFullYear();
    const dow = d.getUTCDay();
    const name = WEEKDAYS[dow];
    const leap = isLeap(y);
    const yearLength = leap ? 366 : 365;
    const dayNo = daysBetween(utc(y, 0, 1), d) + 1;
    const remaining = yearLength - dayNo;
    const iso = isoWeek(d);
    const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
    const weekend = dow === 0 || dow === 6;
    const monthDay = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
    // Which occurrence of this weekday in its month (e.g. the 2nd Tuesday).
    const nth = Math.floor((d.getUTCDate() - 1) / 7) + 1;
    const monthName = d.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

    // The same month and day in nearby years (February 29 only exists in leap years).
    const isFeb29 = d.getUTCMonth() === 1 && d.getUTCDate() === 29;
    const rows: string[][] = [];
    for (let yr = Math.max(1600, y - 5); yr <= Math.min(9999, y + 10); yr++) {
      if (isFeb29 && !isLeap(yr)) continue;
      const x = utc(yr, d.getUTCMonth(), d.getUTCDate());
      rows.push([String(yr) + (yr === y ? ' (selected)' : ''), WEEKDAYS[x.getUTCDay()], isLeap(yr) ? 'Leap year' : 'Common year']);
    }
    let nextSame = 0;
    for (let yr = y + 1; yr <= Math.min(9999, y + 40); yr++) {
      if (isFeb29 && !isLeap(yr)) continue;
      if (utc(yr, d.getUTCMonth(), d.getUTCDate()).getUTCDay() === dow) {
        nextSame = yr;
        break;
      }
    }

    // Working shown from a fixed anchor: Saturday, January 1, 2000.
    const anchor = utc(2000, 0, 1);
    const offset = daysBetween(anchor, d);
    const mod = ((offset % 7) + 7) % 7;
    return {
      primary: { label: 'Day of the week', value: name, sub: longDate(d).split(', ').slice(1).join(', '), tone: 'neutral' },
      summary: `${shortDate(d)} is a ${name}, day ${dayNo} of ${yearLength} in ${y}, with ${plural(remaining, 'day')} left in the year.`,
      items: [
        { label: 'Day of the year', value: `${dayNo} of ${yearLength}` },
        { label: 'Days left in the year', value: num(remaining) },
        { label: 'ISO week number', value: `Week ${iso.week} of ${iso.year}`, hint: 'Weeks start on Monday' },
        { label: 'Leap year', value: leap ? `Yes, ${y} has 366 days` : `No, ${y} has 365 days` },
        { label: 'Weekday or weekend', value: weekend ? 'Weekend' : 'Weekday' },
        { label: 'Position in the month', value: `${ordinal(nth)} ${name} of ${monthName}` },
        { label: 'Quarter', value: `Q${quarter}` },
        ...(nextSame ? [{ label: `Next ${monthDay} on a ${name}`, value: String(nextSame) }] : []),
      ],
      table: {
        title: `Day of the week for ${monthDay} by year`,
        columns: ['Year', 'Day of the week', 'Year type'],
        rows,
      },
      steps: [
        `Reference point: January 1, 2000 was a Saturday.`,
        `Days from January 1, 2000 to ${shortDate(d)} = ${num(offset)}`,
        `${num(offset)} ÷ 7 leaves a remainder of ${mod} (counting forward from Saturday)`,
        `Saturday + ${mod} ${mod === 1 ? 'day' : 'days'} = ${name}`,
        `Day of the year: ${shortDate(d)} − January 1, ${y} + 1 = ${dayNo}. Days left = ${yearLength} − ${dayNo} = ${remaining}.`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'day-of-week-calculator',
  name: 'Day of the Week Calculator',
  category: 'time-date',
  title: 'Day of the Week Calculator: Find the Weekday for Any Date',
  description:
    'Find the day of the week for any date, past or future. Also shows the day number of the year, ISO week number, days left in the year and leap year status.',
  intro: 'Enter any date to see which day of the week it falls on, along with its day number in the year, week number and whether the year is a leap year.',
  aliases: ['what day of the week', 'what day was i born', 'weekday calculator', 'day finder', 'what day is', 'day of year', 'julian day of year', 'what day was it'],
  formula: 'Weekday = (days since a known date) mod 7, counted forward from that date’s weekday',
  sections: [
    {
      heading: 'How to find the day of the week',
      html: `<p>Enter a date and the weekday appears at once. It opens on today’s date. The calculator works for any date from 1600 to 9999 on the Gregorian calendar, so you can check the day you were born, the weekday of a holiday years from now, or a historical date.</p>
<p>Alongside the weekday you get the day number of the year (1 to 365, or 366 in a leap year), the days remaining in the year, the ISO week number, the quarter, and a table showing which weekday the same date falls on in nearby years.</p>`,
    },
    {
      heading: 'How the math works',
      html: `<p>The week repeats every 7 days, so the weekday depends only on how many days separate your date from a date whose weekday is known. Count the days, divide by 7, and move forward from the known weekday by the remainder.</p>
<p>Example: July 4, 2027. January 1, 2000 was a Saturday. There are 10,046 days from then to July 4, 2027. Dividing 10,046 by 7 leaves a remainder of 1, and one day after Saturday is <strong>Sunday</strong>. July 4, 2027 is day 185 of the year, with 180 days left.</p>
<p>A common year is 52 weeks plus 1 day, so a date moves forward one weekday each year. A leap day pushes it forward two. Christmas falls on a Friday in 2026, a Saturday in 2027 and, because 2028 is a leap year, a Monday in 2028.</p>`,
    },
    {
      heading: 'Leap years',
      html: `<p>A year is a leap year when it is divisible by 4, except century years, which must also be divisible by 400. So 2024 and 2028 are leap years, 1900 and 2100 are not, and 2000 was. Leap years have 366 days, with February 29 as day 60. After February, every day number is one higher than in a common year.</p>
<p>The Gregorian calendar repeats exactly every 400 years, so a date has the same weekday 400 years later.</p>`,
    },
    {
      heading: 'Day numbers and week numbers',
      html: `<p>The day of the year, sometimes called the ordinal date or loosely the Julian date, is used in manufacturing date codes, military and government records, and food packaging. The ISO week number shown here follows the international standard: weeks start on Monday, and week 1 is the week with the year’s first Thursday. For the US Sunday-start week number as well, see the <a href="/week-number-calculator/">week number calculator</a>.</p>
<p>Dates before the calendar change are shown in the Gregorian calendar. Britain and its American colonies used the Julian calendar until September 1752, so weekdays for earlier colonial dates will not match records written at the time.</p>`,
    },
  ],
  faqs: [
    { q: 'What day of the week was I born?', a: 'Enter your date of birth and the calculator shows the weekday. For example, someone born on June 15, 1990 was born on a Friday.' },
    { q: 'What day of the week is July 4, 2027?', a: 'July 4, 2027 is a Sunday. The federal holiday is observed on Monday, July 5.' },
    { q: 'How do I calculate the day of the year?', a: 'Add the lengths of the months before your date, then add the day of the month. March 1 is day 60 in a common year (31 + 28 + 1) and day 61 in a leap year.' },
    { q: 'Is 2028 a leap year?', a: 'Yes. 2028 is divisible by 4 and is not a century year, so it has 366 days and a February 29. The next leap year after that is 2032.' },
    { q: 'How often does a date fall on the same weekday?', a: 'The pattern is usually 6, 5, 6 and 11 years, depending on where the leap years fall. The full calendar repeats every 28 years within a century and every 400 years overall.' },
    { q: 'Which day does the week start on?', a: 'US calendars usually start the week on Sunday. The ISO 8601 standard used in most of the world starts it on Monday.' },
  ],
  related: ['week-number-calculator', 'date-calculator', 'date-difference-calculator', 'age-calculator', 'days-until-calculator', 'business-days-calculator'],
  updated: '2026-12-30',
};
