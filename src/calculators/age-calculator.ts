import type { CalcLogic, CalcPage } from '../lib/types';
import { daysBetween, diffYMD, longDate, num, parseDate, plural } from '../lib/format';

export const calc: CalcLogic = {
  fields: [
    { id: 'dob', label: 'Date of birth', type: 'date', default: '1990-06-15' },
    { id: 'asof', label: 'Age on this date', type: 'date', default: 'today', help: 'Defaults to today. Change it to find an age on any past or future date.' },
  ],
  compute(v) {
    const dob = parseDate(v.dob);
    const asof = parseDate(v.asof);
    if (!dob || !asof) return { error: 'Enter both dates.' };
    if (dob > asof) return { error: 'The date of birth is after the “age on” date. Swap them or pick an earlier birthday.' };
    const d = diffYMD(dob, asof);
    const days = daysBetween(dob, asof);
    // Next birthday (Feb 29 birthdays are celebrated on Feb 28 in common years).
    const bday = (year: number) => {
      const t = new Date(Date.UTC(year, dob.getUTCMonth(), dob.getUTCDate()));
      return t.getUTCMonth() === dob.getUTCMonth() ? t : new Date(Date.UTC(year, 1, 28));
    };
    let next = bday(asof.getUTCFullYear());
    if (next <= asof) next = bday(asof.getUTCFullYear() + 1);
    const until = daysBetween(asof, next);
    const isBirthday = d.months === 0 && d.days === 0 && d.years > 0;
    return {
      primary: {
        label: 'Age',
        value: `${plural(d.years, 'year')}`,
        n: d.years,
        sub: `${plural(d.months, 'month')} and ${plural(d.days, 'day')}`,
      },
      summary: isBirthday
        ? `Happy birthday! That is exactly ${d.years} years.`
        : `Born on a ${longDate(dob).split(',')[0]}. The next birthday is in ${plural(until, 'day')}, on ${longDate(next)}.`,
      items: [
        { label: 'In months', value: `${num(d.years * 12 + d.months)} months, ${plural(d.days, 'day')}` },
        { label: 'In weeks', value: `${num(Math.floor(days / 7))} weeks, ${plural(days % 7, 'day')}` },
        { label: 'In days', value: num(days) },
        { label: 'In hours', value: num(days * 24) },
        { label: 'In minutes', value: num(days * 1440) },
        { label: 'Next birthday', value: `Turns ${next.getUTCFullYear() - dob.getUTCFullYear()} in ${plural(until, 'day')}` },
      ],
      steps: [
        `From ${longDate(dob)} to ${longDate(asof)}`,
        `Count whole years first: ${d.years}`,
        `Then whole months since the last birthday: ${d.months}`,
        `Then the days left over: ${d.days}`,
        `Total days between the dates = ${num(days)}`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'age-calculator',
  name: 'Age Calculator',
  category: 'time-date',
  title: 'Age Calculator: Exact Age in Years, Months & Days',
  description:
    'Free age calculator. Enter a date of birth to get exact age in years, months and days, plus total weeks, days and hours and a next-birthday countdown.',
  intro: 'Find an exact age in years, months and days from a date of birth, on today’s date or any date you choose.',
  popular: true,
  aliases: ['how old am i', 'birthday calculator', 'date of birth', 'age in days', 'chronological age'],
  sections: [
    {
      heading: 'How age is calculated',
      html: `<p>The calculator counts the way people do in everyday life in the United States: your age goes up by one on each birthday. It counts whole years first, then whole months since your last birthday, then the days left over.</p>
<p>Months have different lengths, so “1 month” is counted from the same day number in the next month. From January 15 to February 15 is one month even though it is 31 days, and from February 15 to March 15 is one month at 28 or 29 days.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>For someone born June 15, 1990, the age on December 30, 2026 is counted as follows. The last birthday was June 15, 2026, which makes <strong>36 years</strong>. From June 15 to December 15 is <strong>6 months</strong>, and from December 15 to December 30 is <strong>15 days</strong>. In total days, that is 13,347.</p>`,
    },
    {
      heading: 'Leap years and February 29 birthdays',
      html: `<p>A leap year adds February 29 every four years, except century years that are not divisible by 400. The total-days figure includes every leap day you have lived through. If you were born on February 29, this calculator treats February 28 as your birthday in common years, which matches the legal convention in most US states for milestones such as turning 18 or 21. Some jurisdictions use March 1 instead.</p>`,
    },
    {
      heading: 'Common reasons to check an exact age',
      html: `<ul>
<li>Age cut-offs for school enrollment and youth sports leagues.</li>
<li>Eligibility dates: driving at 16, voting at 18, Medicare at 65, full Social Security retirement age between 66 and 67.</li>
<li>Retirement accounts: penalty-free withdrawals at 59½ and required distributions beginning at 73.</li>
<li>Forms that ask for age in years and months, such as pediatric and insurance paperwork.</li>
</ul>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate my age from my date of birth?', a: 'Subtract your birth year from the current year, then take one off if this year’s birthday has not happened yet. The calculator also counts the extra months and days since your last birthday.' },
    { q: 'How many days old am I?', a: 'Enter your date of birth and read the “In days” line. It counts every calendar day from your birth date to the chosen date, including leap days.' },
    { q: 'Can I find my age on a future date?', a: 'Yes. Change “Age on this date” to any date, past or future. This is useful for checking whether someone meets an age cut-off on a deadline.' },
    { q: 'Does the calculator count the birth day itself?', a: 'No. Like most age conventions, it counts completed days, so you are zero days old on the day you are born and one day old the next day.' },
    { q: 'Why do some countries count age differently?', a: 'Some East Asian traditions count a baby as one year old at birth and add a year at each New Year. South Korea moved to the international system for official use in 2023. This calculator uses the international system.' },
  ],
  related: ['date-difference-calculator', 'days-until-calculator', 'date-calculator', 'retirement-calculator', 'pregnancy-due-date-calculator'],
  updated: '2026-12-30',
};
