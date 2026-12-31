import type { CalcLogic, CalcPage, Result } from '../lib/types';

const pad = (n: number) => String(n).padStart(2, '0');

interface Time {
  h: number; // 0 to 24 (24 only as 24:00:00, the end of the day)
  m: number;
  s: number;
  hasSeconds: boolean;
}

/** "2:30 PM", "230pm", "12 a.m.", "noon", "midnight". Returns an error string when it cannot be read. */
function parse12(text: string): Time | string {
  const t = text.trim().toLowerCase();
  if (!t) return 'Enter a time such as 2:30 PM.';
  if (t === 'noon' || t === '12 noon') return { h: 12, m: 0, s: 0, hasSeconds: false };
  if (t === 'midnight' || t === '12 midnight') return { h: 0, m: 0, s: 0, hasSeconds: false };
  const m = /^(\d{1,2})(?:[:.]?(\d{2}))?(?::(\d{2}))?\s*([ap])\.?\s*m?\.?$/.exec(t);
  if (!m) {
    return /^[\d:.\s]+$/.test(t)
      ? 'Add AM or PM after the time, for example 2:30 PM. To convert a 24-hour time, switch to “24-hour to 12-hour”.'
      : 'Enter a 12-hour time such as 2:30 PM or 11:05 AM.';
  }
  const h = +m[1];
  const min = +(m[2] ?? 0);
  const s = +(m[3] ?? 0);
  if (h < 1 || h > 12) return 'On a 12-hour clock the hour must be from 1 to 12. To convert a 24-hour time, switch to “24-hour to 12-hour”.';
  if (min > 59 || s > 59) return 'Minutes and seconds must be from 00 to 59.';
  const pm = m[4] === 'p';
  return { h: (h % 12) + (pm ? 12 : 0), m: min, s, hasSeconds: m[3] !== undefined };
}

/** "1430", "14:30", "0830 hours", "830", "14:30:15", "143015", "7". */
function parse24(text: string): Time | string {
  let t = text.trim().toLowerCase();
  if (!t) return 'Enter a time such as 1430 or 14:30.';
  if (/[ap]\.?\s*m\.?$/.test(t)) return 'That looks like a 12-hour time. Remove AM or PM, or switch to “12-hour to 24-hour”.';
  t = t.replace(/\s*(hours|hour|hrs|hr|h|z|zulu)$/, '').trim();
  let h: number;
  let min = 0;
  let s = 0;
  let hasSeconds = false;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/.exec(t))) {
    h = +m[1];
    min = +m[2];
    if (m[3] !== undefined) {
      s = +m[3];
      hasSeconds = true;
    }
  } else if ((m = /^(\d{2})(\d{2})(\d{2})$/.exec(t))) {
    h = +m[1];
    min = +m[2];
    s = +m[3];
    hasSeconds = true;
  } else if ((m = /^(\d{1,2})(\d{2})$/.exec(t))) {
    h = +m[1];
    min = +m[2];
  } else if ((m = /^(\d{1,2})$/.exec(t))) {
    h = +m[1];
  } else {
    return 'Enter a 24-hour time as four digits, such as 1430, or with a colon, such as 14:30.';
  }
  if (h > 24 || (h === 24 && (min > 0 || s > 0))) return 'The hour must be from 00 to 23. The only time written with 24 is 2400, the end of the day.';
  if (min > 59 || s > 59) return 'Minutes and seconds must be from 00 to 59.';
  return { h, m: min, s, hasSeconds };
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];

function word(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
}

/** How the time is said aloud: "zero eight thirty", "fourteen hundred", "zero zero zero five". */
function spoken(h: number, m: number): string {
  const hour = h < 10 ? `zero ${word(h)}` : word(h);
  if (m === 0) return h === 0 ? 'zero hundred hours' : `${hour} hundred hours`;
  return `${hour} ${m < 10 ? `zero ${word(m)}` : word(m)} hours`;
}

function to12(h: number, m: number, s: number, hasSeconds: boolean): string {
  const hh = h % 24;
  return `${hh % 12 === 0 ? 12 : hh % 12}:${pad(m)}${hasSeconds ? ':' + pad(s) : ''} ${hh < 12 ? 'AM' : 'PM'}`;
}

function partOfDay(h: number, m: number): string {
  const hh = h % 24;
  if (hh === 0 && m === 0) return 'Midnight';
  if (hh === 12 && m === 0) return 'Noon';
  if (hh < 12) return 'Morning (AM)';
  if (hh < 17) return 'Afternoon (PM)';
  if (hh < 21) return 'Evening (PM)';
  return 'Night (PM)';
}

const TABLE = {
  title: 'Military time chart: all 24 hours',
  columns: ['12-hour time', '24-hour time', 'Military time', 'Spoken'],
  rows: Array.from({ length: 24 }, (_, h) => [to12(h, 0, 0, false) + (h === 0 ? ' (midnight)' : h === 12 ? ' (noon)' : ''), `${pad(h)}:00`, `${pad(h)}00`, spoken(h, 0)]),
  note: 'Minutes are unchanged between the two systems. Only the hour and the AM or PM label change.',
};

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Convert',
      type: 'select',
      segmented: true,
      default: 'to24',
      options: [
        { value: 'to24', label: '12-hour to 24-hour' },
        { value: 'to12', label: '24-hour to 12-hour' },
      ],
    },
    {
      id: 'standard',
      label: '12-hour time',
      type: 'text',
      default: '2:30 PM',
      placeholder: '2:30 PM',
      showIf: { mode: 'to24' },
      help: 'Type the time with AM or PM, such as 7:05 AM, 12:00 PM or 11:59:30 PM.',
    },
    {
      id: 'military',
      label: '24-hour or military time',
      type: 'text',
      default: '1430',
      placeholder: '1430',
      showIf: { mode: 'to12' },
      help: 'Four digits such as 0830 or 1745, or with a colon such as 17:45.',
    },
  ],
  compute(v): Result {
    const toMilitary = v.mode !== 'to12';
    const parsed = toMilitary ? parse12(String(v.standard ?? '')) : parse24(String(v.military ?? ''));
    if (typeof parsed === 'string') return { error: parsed };
    const { h, m, s, hasSeconds } = parsed;
    const endOfDay = h === 24;
    const military = `${pad(h)}${pad(m)}${hasSeconds ? pad(s) : ''}`;
    const colon = `${pad(h)}:${pad(m)}${hasSeconds ? ':' + pad(s) : ''}`;
    const standard = to12(h, m, s, hasSeconds);
    const say = endOfDay ? 'twenty-four hundred hours' : spoken(h, m);
    const hh = h % 24;
    const items = [
      { label: 'Military time', value: `${military} hours`, hint: 'No colon' },
      { label: '24-hour time', value: colon },
      { label: '12-hour time', value: standard },
      { label: 'How to say it', value: say.charAt(0).toUpperCase() + say.slice(1) },
      { label: 'Part of the day', value: endOfDay ? 'Midnight at the end of the day' : partOfDay(h, m) },
      { label: 'Minutes after midnight', value: (h * 60 + m).toLocaleString('en-US') },
    ];

    let rule: string;
    if (toMilitary) {
      if (hh === 0) rule = `12 AM is the start of the day, so the hour becomes 00`;
      else if (hh < 12) rule = `AM hours from 1 to 11 keep the same number, written with two digits: ${pad(hh)}`;
      else if (hh === 12) rule = `12 PM is noon, so the hour stays 12`;
      else rule = `PM hours from 1 to 11 add 12: ${hh - 12} + 12 = ${hh}`;
      return {
        primary: { label: 'Military time', value: military, sub: `${colon} on a 24-hour clock` },
        summary: `${standard} is ${military} in military time, said “${say}”.`,
        items,
        table: TABLE,
        steps: [
          `Start with ${standard}`,
          rule,
          `Keep the minutes${hasSeconds ? ' and seconds' : ''} as they are: ${pad(m)}${hasSeconds ? ' and ' + pad(s) : ''}`,
          `Write it with a colon for 24-hour time, ${colon}, or without for military time, ${military}`,
        ],
      };
    }
    if (endOfDay) rule = `2400 means midnight at the end of the day, which is 12:00 AM as the next day begins`;
    else if (hh === 0) rule = `Hour 00 is the first hour of the day: 12 AM`;
    else if (hh < 12) rule = `Hours 01 to 11 are AM and keep the same number: ${hh} AM`;
    else if (hh === 12) rule = `Hour 12 is noon: 12 PM`;
    else rule = `Hours 13 to 23 are PM. Subtract 12: ${hh} − 12 = ${hh - 12} PM`;
    return {
      primary: { label: '12-hour time', value: standard, sub: `${military} hours in military time` },
      summary: `${military} hours is ${standard}${endOfDay ? ', midnight at the end of the day' : ''}, said “${say}”.`,
      items,
      table: TABLE,
      steps: [
        `Start with ${military}: the first two digits are the hour (${pad(h)}) and the next two are the minutes (${pad(m)})`,
        rule,
        `Keep the minutes${hasSeconds ? ' and seconds' : ''} as they are: ${pad(m)}${hasSeconds ? ' and ' + pad(s) : ''}`,
        `Result: ${standard}`,
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'military-time-converter',
  name: 'Military Time Converter',
  category: 'time-date',
  title: 'Military Time Converter: 24-Hour to 12-Hour & Chart',
  description:
    'Convert between military time and standard time in either direction. Shows the 24-hour time, how to say it, and a military time chart for all 24 hours.',
  intro: 'Convert standard AM and PM time to military (24-hour) time or back again, with the spoken form and a full 24-hour reference chart.',
  aliases: ['24 hour clock converter', 'military time chart', '24 hour to 12 hour', '12 hour to 24 hour', 'army time', 'what time is 1700', 'what time is 1500'],
  formula: 'To 24-hour: PM hours 1 to 11 add 12; 12 AM becomes 00; other hours stay the same\nTo 12-hour: hours 13 to 23 subtract 12 and use PM; 00 becomes 12 AM',
  sections: [
    {
      heading: 'How to convert military time',
      html: `<p>Military time runs from 0000 at midnight to 2359, one minute before the next midnight. There is no AM or PM, so each time of day has exactly one name.</p>
<ul>
<li><strong>Standard to military:</strong> for 1:00 PM through 11:59 PM, add 12 to the hour. For 12:00 AM through 12:59 AM, the hour becomes 00. Morning hours and the noon hour keep their number. Write the hour with two digits and drop the colon.</li>
<li><strong>Military to standard:</strong> for 1300 through 2359, subtract 12 and add PM. For 0000 through 0059, the hour is 12 AM. For 0100 through 1159 add AM, and 1200 through 1259 is 12 PM.</li>
</ul>
<p>The minutes never change. Choose a direction above and type the time. The converter accepts forms such as 2:30 PM, 230pm, 1430, 14:30 and 0830 hours.</p>`,
    },
    {
      heading: 'Worked examples',
      html: `<ul>
<li><strong>2:30 PM</strong> is a PM time, so 2 + 12 = 14. Military time is <strong>1430</strong>, said “fourteen thirty hours”.</li>
<li><strong>1745</strong> has an hour above 12, so 17 − 12 = 5. Standard time is <strong>5:45 PM</strong>.</li>
<li><strong>12:15 AM</strong> is just after midnight, so the hour is 00: <strong>0015</strong>.</li>
<li><strong>0800</strong> is a morning hour and keeps its number: <strong>8:00 AM</strong>, said “zero eight hundred hours”.</li>
</ul>`,
    },
    {
      heading: 'Military time chart',
      html: `<table><thead><tr><th>Standard</th><th>Military</th><th>Standard</th><th>Military</th></tr></thead><tbody>
<tr><td>12:00 AM</td><td>0000</td><td>12:00 PM</td><td>1200</td></tr>
<tr><td>1:00 AM</td><td>0100</td><td>1:00 PM</td><td>1300</td></tr>
<tr><td>2:00 AM</td><td>0200</td><td>2:00 PM</td><td>1400</td></tr>
<tr><td>3:00 AM</td><td>0300</td><td>3:00 PM</td><td>1500</td></tr>
<tr><td>4:00 AM</td><td>0400</td><td>4:00 PM</td><td>1600</td></tr>
<tr><td>5:00 AM</td><td>0500</td><td>5:00 PM</td><td>1700</td></tr>
<tr><td>6:00 AM</td><td>0600</td><td>6:00 PM</td><td>1800</td></tr>
<tr><td>7:00 AM</td><td>0700</td><td>7:00 PM</td><td>1900</td></tr>
<tr><td>8:00 AM</td><td>0800</td><td>8:00 PM</td><td>2000</td></tr>
<tr><td>9:00 AM</td><td>0900</td><td>9:00 PM</td><td>2100</td></tr>
<tr><td>10:00 AM</td><td>1000</td><td>10:00 PM</td><td>2200</td></tr>
<tr><td>11:00 AM</td><td>1100</td><td>11:00 PM</td><td>2300</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Military time and the 24-hour clock',
      html: `<p>Military time and the 24-hour clock count hours the same way. The difference is in how they are written and said. The 24-hour clock used on tickets, hospital charts and in most countries is written with a colon, as 14:30. The US military writes four digits with no colon, 1430, and says “fourteen thirty hours”. A leading zero is spoken, so 0600 is “zero six hundred”.</p>
<p>Midnight can be written two ways. 0000 is the start of a day and 2400 is the end of the previous one. Schedules use 2400 for something that ends at midnight, such as “open 0600 to 2400”. When a time must be the same for everyone regardless of location, the military adds a time zone letter. Z, spoken “Zulu”, means UTC. To change zones, use the <a href="/time-zone-converter/">time zone converter</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'What time is 1700 in military time?', a: '1700 is 5:00 PM. Subtract 12 from any hour between 13 and 23 to get the PM hour: 17 − 12 = 5.' },
    { q: 'What is 12 AM in military time?', a: '12:00 AM, midnight, is 0000. Times in the first hour of the day start with 00, so 12:30 AM is 0030.' },
    { q: 'What is 12 PM in military time?', a: '12:00 PM, noon, is 1200. The noon hour is the one PM hour that does not have 12 added.' },
    { q: 'How do you say military time?', a: 'Say the hour and the minutes as two numbers. 1430 is “fourteen thirty”, 0800 is “zero eight hundred” and 2005 is “twenty zero five”. The word “hours” is often added at the end.' },
    { q: 'Is 2400 or 0000 correct for midnight?', a: 'Both are used. 0000 is midnight at the start of a day and 2400 is midnight at the end of a day. Digital clocks show 00:00.' },
    { q: 'Who uses the 24-hour clock in the United States?', a: 'The armed forces, hospitals, emergency services, aviation and railroads use it to avoid mixing up AM and PM. Most other countries use it for everyday schedules as well.' },
  ],
  related: ['time-zone-converter', 'time-duration-calculator', 'hours-calculator', 'date-calculator', 'day-of-week-calculator', 'week-number-calculator'],
  updated: '2026-12-30',
};
