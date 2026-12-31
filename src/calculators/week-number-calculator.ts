import type { CalcLogic, CalcPage } from '../lib/types';
import { addDays, daysBetween, longDate, num, parseDate, shortDate } from '../lib/format';

/** Parse a date field; years before 1600 are rejected (JavaScript maps years 0 to 99 to the 1900s). */
function readDate(iso: unknown): Date | null {
  const d = parseDate(String(iso ?? ''));
  return d && Number(String(iso).slice(0, 4)) >= 1600 ? d : null;
}

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');

/** ISO 8601 week: weeks start on Monday and week 1 is the week containing the first Thursday of the year. */
function isoWeek(d: Date): { week: number; year: number; monday: Date; thursday: Date } {
  const monday = addDays(d, -((d.getUTCDay() + 6) % 7));
  const thursday = addDays(monday, 3);
  const year = thursday.getUTCFullYear();
  return { week: Math.floor(daysBetween(utc(year, 0, 1), thursday) / 7) + 1, year, monday, thursday };
}

/** Number of ISO weeks in an ISO year (52 or 53): December 28 is always in the last week. */
const isoWeeksInYear = (y: number) => isoWeek(utc(y, 11, 28)).week;

/** US week: weeks start on Sunday and week 1 is the week containing January 1 (Excel WEEKNUM default). */
function usWeek(d: Date): { week: number; sunday: Date; jan1Dow: number; dayNo: number } {
  const jan1 = utc(d.getUTCFullYear(), 0, 1);
  const dayNo = daysBetween(jan1, d) + 1;
  const jan1Dow = jan1.getUTCDay();
  return { week: Math.floor((dayNo - 1 + jan1Dow) / 7) + 1, sunday: addDays(d, -d.getUTCDay()), jan1Dow, dayNo };
}

export const calc: CalcLogic = {
  fields: [{ id: 'date', label: 'Date', type: 'date', default: 'today', help: 'Opens on today. Pick any date to see its week number.' }],
  compute(v) {
    const d = readDate(v.date);
    if (!d) return { error: 'Enter a date, using a year from 1600 onward.' };
    const y = d.getUTCFullYear();
    if (y > 9990) return { error: 'Enter a date before the year 9990.' };
    const iso = isoWeek(d);
    const us = usWeek(d);
    const isoEnd = addDays(iso.monday, 6);
    const usEnd = addDays(us.sunday, 6);
    const isoDayNo = ((d.getUTCDay() + 6) % 7) + 1;
    const weeksInIsoYear = isoWeeksInYear(iso.year);
    const usWeeksInYear = usWeek(utc(y, 11, 31)).week;
    const isoDate = `${iso.year}-W${pad(iso.week)}-${isoDayNo}`;

    const rows: string[][] = [];
    for (let k = -2; k <= 6; k++) {
      const mon = addDays(iso.monday, k * 7);
      if (mon.getUTCFullYear() < 1600) continue;
      const w = isoWeek(mon);
      rows.push([`Week ${w.week}, ${w.year}${k === 0 ? ' (selected)' : ''}`, shortDate(mon), shortDate(addDays(mon, 6)), String(usWeek(mon).week)]);
    }

    const notes: string[] = [];
    if (iso.year !== y) {
      notes.push(
        iso.year < y
          ? `This date is in ${y}, but its ISO week belongs to ${iso.year} because the week’s Thursday falls in ${iso.year}.`
          : `This date is in ${y}, but its ISO week is week 1 of ${iso.year} because the week’s Thursday falls in ${iso.year}.`,
      );
    }
    const sy = us.sunday.getUTCFullYear();
    const ey = usEnd.getUTCFullYear();
    if (sy !== ey) {
      notes.push(
        `In the US system this calendar week is split by the new year: its days in ${sy} are week ${usWeek(utc(sy, 11, 31)).week} of ${sy} and its days in ${ey} are week 1 of ${ey}.`,
      );
    }

    return {
      primary: { label: 'ISO week number', value: `Week ${iso.week}`, n: iso.week, sub: `of ${weeksInIsoYear} in ${iso.year}, ${shortDate(iso.monday)} to ${shortDate(isoEnd)}` },
      summary: `${longDate(d)} is in ISO week ${iso.week} of ${iso.year} and US week ${us.week} of ${y}.`,
      items: [
        { label: 'ISO week', value: `Week ${iso.week} of ${iso.year}`, hint: 'Monday start' },
        { label: 'ISO week starts', value: longDate(iso.monday) },
        { label: 'ISO week ends', value: longDate(isoEnd) },
        { label: 'US week number', value: `Week ${us.week} of ${y}`, hint: 'Sunday start, week 1 has January 1' },
        { label: 'US week starts', value: longDate(us.sunday) },
        { label: 'US week ends', value: longDate(usEnd) },
        { label: 'ISO week date', value: isoDate, hint: 'Year, week, weekday (Monday = 1)' },
        { label: 'Weeks in the year', value: `${weeksInIsoYear} ISO, ${usWeeksInYear} US` },
      ],
      table: {
        title: 'Weeks around this date',
        columns: ['ISO week', 'Starts (Monday)', 'Ends (Sunday)', 'US week no. of the Monday'],
        rows,
      },
      steps: [
        `${shortDate(d)} is a ${WEEKDAYS[d.getUTCDay()]}. The Monday of its week is ${shortDate(iso.monday)} and the Thursday is ${shortDate(iso.thursday)}.`,
        `The Thursday is in ${iso.year}, so the week belongs to ISO year ${iso.year}. It is day ${daysBetween(utc(iso.year, 0, 1), iso.thursday) + 1} of that year.`,
        `ISO week = (${daysBetween(utc(iso.year, 0, 1), iso.thursday) + 1} − 1) ÷ 7, rounded down, + 1 = ${iso.week}`,
        `US week: ${shortDate(d)} is day ${us.dayNo} of ${y}, and January 1, ${y} is a ${WEEKDAYS[us.jan1Dow]} (${us.jan1Dow} ${us.jan1Dow === 1 ? 'day' : 'days'} after Sunday).`,
        `US week = (${us.dayNo} − 1 + ${us.jan1Dow}) ÷ 7, rounded down, + 1 = ${num(us.week)}`,
      ],
      notes: notes.length ? notes : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'week-number-calculator',
  name: 'Week Number Calculator',
  category: 'time-date',
  title: 'Week Number Calculator: What Week of the Year Is It?',
  description:
    'Find the week number for any date. Shows the ISO 8601 week and the US Sunday-start week, the first and last day of that week, and weeks in the year.',
  intro: 'Enter a date to get its week number under both the ISO standard and the US convention, with the dates that week starts and ends.',
  aliases: ['what week is it', 'week of the year', 'iso week number', 'current week number', 'calendar week', 'week number today', 'weeknum', 'how many weeks in a year'],
  formula: 'ISO week = floor((day of year of that week’s Thursday − 1) ÷ 7) + 1\nUS week = floor((day of year − 1 + weekday of January 1) ÷ 7) + 1, with Sunday = 0',
  sections: [
    {
      heading: 'Two ways to number weeks',
      html: `<p>There is no single week numbering system, so the calculator shows the two most common ones.</p>
<ul>
<li><strong>ISO 8601 week.</strong> Weeks start on Monday. Week 1 is the week that contains the first Thursday of the year, which is the same as the week containing January 4. Every week has a full 7 days, and a year has 52 or 53 weeks. This is the system used in Europe, in international business and on most printed week-number calendars.</li>
<li><strong>US week.</strong> Weeks start on Sunday. Week 1 is the week that contains January 1, even if that week has only one day in the new year. This matches the default WEEKNUM function in Excel and Google Sheets. The first and last weeks of the year are usually partial weeks.</li>
</ul>
<p>The two numbers are often the same or one apart. Ask which system a schedule uses before relying on a week number.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Take Wednesday, March 10, 2027.</p>
<ul>
<li><strong>ISO:</strong> the Monday of that week is March 8 and the Thursday is March 11, which is day 70 of 2027. (70 − 1) ÷ 7 = 9.86, rounded down to 9, plus 1 gives <strong>week 10</strong>, running Monday, March 8 to Sunday, March 14.</li>
<li><strong>US:</strong> March 10 is day 69, and January 1, 2027 is a Friday, 5 days after Sunday. (69 − 1 + 5) ÷ 7 = 10.43, rounded down to 10, plus 1 gives <strong>week 11</strong>, running Sunday, March 7 to Saturday, March 13.</li>
</ul>`,
    },
    {
      heading: 'Weeks that cross the new year',
      html: `<p>Because ISO weeks are never split, the days around January 1 can belong to a week of the neighboring year. January 1, 2027 is a Friday, so it falls in ISO week 53 of 2026, and ISO week 1 of 2027 starts on Monday, January 4. In the US system the same day is simply week 1 of 2027.</p>
<p>An ISO year has 53 weeks when January 1 is a Thursday, or when it is a Wednesday in a leap year. Recent and upcoming 53-week years are 2020, 2026 and 2032. All other years have 52.</p>`,
    },
    {
      heading: 'Where week numbers are used',
      html: `<ul>
<li>Payroll calendars, production schedules and delivery dates, often written as “WK 10” or “2027-W10”.</li>
<li>Retail and accounting calendars such as the 4-4-5 calendar, which group weeks into periods. These fiscal calendars set their own week 1, so check the company calendar.</li>
<li>Manufacturing date codes on electronics, tires and packaged goods.</li>
<li>Pregnancy and training plans that count in weeks. For those, count from your own start date with the <a href="/date-difference-calculator/">date difference calculator</a>.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'What week of the year is it?', a: 'The calculator opens on today’s date and shows the current week number. It gives the ISO week, which starts on Monday, and the US week, which starts on Sunday.' },
    { q: 'How many weeks are in a year?', a: 'A year is 52 weeks plus 1 day, or 2 days in a leap year. In the ISO system a year has 52 numbered weeks, or 53 in years such as 2026 and 2032.' },
    { q: 'Why is my week number different from the one on another calendar?', a: 'The calendars are probably using different systems. ISO weeks start on Monday and week 1 has the first Thursday. US weeks start on Sunday and week 1 has January 1. The two can differ by one.' },
    { q: 'Does the week start on Sunday or Monday?', a: 'In the United States, calendars usually start the week on Sunday. The ISO 8601 standard, used in most other countries and in business software, starts it on Monday.' },
    { q: 'How do I get the week number in Excel?', a: 'Use =WEEKNUM(A1) for the US Sunday-start number and =ISOWEEKNUM(A1) for the ISO number. This calculator shows both results.' },
    { q: 'Can January 1 be in week 52 or 53?', a: 'Yes, in the ISO system. When January 1 falls on a Friday, Saturday or Sunday, it belongs to the last week of the previous year. January 1, 2027 is in ISO week 53 of 2026.' },
  ],
  related: ['day-of-week-calculator', 'date-calculator', 'date-difference-calculator', 'business-days-calculator', 'days-until-calculator', 'age-calculator'],
  updated: '2026-12-30',
};
