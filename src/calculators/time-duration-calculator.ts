import type { CalcLogic, CalcPage } from '../lib/types';
import { fixed, num, plural } from '../lib/format';

/** 'HH:MM' or 'HH:MM:SS' to seconds after midnight. */
function parseTime(t: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(t ?? '').trim());
  if (!m) return null;
  const h = +m[1];
  const min = +m[2];
  const s = +(m[3] ?? 0);
  if (h > 23 || min > 59 || s > 59) return null;
  return h * 3600 + min * 60 + s;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Seconds after midnight to "2:30 PM" (seconds shown only when not zero). */
function clock12(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)}${s ? ':' + pad(s) : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

function clock24(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${pad(h)}:${pad(m)}${s ? ':' + pad(s) : ''}`;
}

/** Duration in seconds to "8:30" or "8:30:15". */
function hms(sec: number, forceSeconds = false): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${num(h)}:${pad(m)}${s || forceSeconds ? ':' + pad(s) : ''}`;
}

function words(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts = [h ? plural(h, 'hour') : '', m ? plural(m, 'minute') : '', s ? plural(s, 'second') : ''].filter(Boolean);
  return parts.length ? parts.join(' ') : '0 minutes';
}

function durationItems(sec: number) {
  return [
    { label: 'Hours:minutes', value: hms(sec), hint: sec % 60 ? 'h:mm:ss' : 'h:mm' },
    { label: 'Decimal hours', value: fixed(sec / 3600, 2), hint: 'For timesheets and billing' },
    { label: 'Total minutes', value: num(sec / 60, 2) },
    { label: 'Total seconds', value: num(sec) },
  ];
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'What do you want to do?',
      type: 'select',
      segmented: true,
      default: 'between',
      options: [
        { value: 'between', label: 'Time between two times' },
        { value: 'addsub', label: 'Add or subtract time' },
      ],
    },
    { id: 'start', label: 'Start time', type: 'time', default: '09:00', half: true, showIf: { mode: 'between' } },
    {
      id: 'end',
      label: 'End time',
      type: 'time',
      default: '17:30',
      half: true,
      showIf: { mode: 'between' },
      help: 'An end time earlier than the start is treated as the next day.',
    },
    { id: 'base', label: 'Starting time', type: 'time', default: '09:00', half: true, showIf: { mode: 'addsub' } },
    {
      id: 'op',
      label: 'Operation',
      type: 'select',
      segmented: true,
      default: 'add',
      half: true,
      showIf: { mode: 'addsub' },
      options: [
        { value: 'add', label: 'Add' },
        { value: 'subtract', label: 'Subtract' },
      ],
    },
    { id: 'hours', label: 'Hours', type: 'number', default: 2, min: 0, max: 100000, optional: true, half: true, showIf: { mode: 'addsub' } },
    { id: 'minutes', label: 'Minutes', type: 'number', default: 45, min: 0, max: 1000000, optional: true, half: true, showIf: { mode: 'addsub' } },
    { id: 'seconds', label: 'Seconds', type: 'number', default: 0, min: 0, max: 10000000, optional: true, half: true, showIf: { mode: 'addsub' } },
  ],
  compute(v) {
    if (v.mode === 'addsub') {
      const base = parseTime(v.base);
      if (base === null) return { error: 'Enter the starting time.' };
      const h = Number(v.hours) || 0;
      const m = Number(v.minutes) || 0;
      const s = Number(v.seconds) || 0;
      const amount = Math.round(h * 3600 + m * 60 + s);
      const sign = v.op === 'subtract' ? -1 : 1;
      const raw = base + sign * amount;
      const dayShift = Math.floor(raw / 86400);
      const result = raw - dayShift * 86400;
      const dayText =
        dayShift === 0
          ? 'same day'
          : dayShift === 1
            ? 'the next day'
            : dayShift === -1
              ? 'the previous day'
              : dayShift > 0
                ? `${num(dayShift)} days later`
                : `${num(-dayShift)} days earlier`;
      const verb = sign < 0 ? 'before' : 'after';
      return {
        primary: { label: `${words(amount)} ${verb} ${clock12(base)}`, value: clock12(result), sub: `${clock24(result)} in 24-hour time, ${dayText}` },
        summary: `${words(amount)} ${verb} ${clock12(base)} is ${clock12(result)}${dayShift === 0 ? '' : ', ' + dayText}.`,
        items: [
          { label: '12-hour time', value: clock12(result) },
          { label: '24-hour time', value: clock24(result) },
          { label: 'Day', value: dayText.charAt(0).toUpperCase() + dayText.slice(1) },
          { label: sign < 0 ? 'Time subtracted' : 'Time added', value: hms(amount, true), hint: 'h:mm:ss' },
          { label: 'In decimal hours', value: fixed(amount / 3600, 2) },
          { label: 'In minutes', value: num(amount / 60, 2) },
        ],
        steps: [
          `Starting time ${clock24(base)} = ${num(base)} seconds after midnight`,
          `Amount = ${num(h, 4)} × 3,600 + ${num(m, 4)} × 60 + ${num(s, 4)} = ${num(amount)} seconds`,
          `${num(base)} ${sign < 0 ? '−' : '+'} ${num(amount)} = ${num(raw)} seconds`,
          dayShift === 0
            ? `${num(raw)} seconds after midnight = ${clock24(result)}, which is ${clock12(result)}`
            : `${num(raw)} is outside one day (0 to 86,399), so ${dayShift > 0 ? 'subtract' : 'add'} ${num(Math.abs(dayShift))} × 86,400 to get ${num(result)} seconds = ${clock24(result)}, ${dayText}`,
        ],
      };
    }

    const start = parseTime(v.start);
    const end = parseTime(v.end);
    if (start === null || end === null) return { error: 'Enter both a start time and an end time.' };
    const overnight = end < start;
    const dur = end - start + (overnight ? 86400 : 0);
    return {
      primary: { label: 'Duration', value: words(dur), n: dur / 3600, sub: `${hms(dur)} or ${fixed(dur / 3600, 2)} hours` },
      summary: `From ${clock12(start)} to ${clock12(end)}${overnight ? ' the next day' : ''} is ${words(dur)}.`,
      items: durationItems(dur),
      steps: [
        `Start ${clock24(start)} = ${Math.floor(start / 3600)} × 60 + ${Math.floor((start % 3600) / 60)} = ${num(start / 60, 2)} minutes after midnight`,
        `End ${clock24(end)} = ${Math.floor(end / 3600)} × 60 + ${Math.floor((end % 3600) / 60)} = ${num(end / 60, 2)} minutes after midnight${
          overnight ? `, plus 1,440 for the next day = ${num(end / 60 + 1440, 2)}` : ''
        }`,
        `Duration = ${num(end / 60 + (overnight ? 1440 : 0), 2)} − ${num(start / 60, 2)} = ${num(dur / 60, 2)} minutes`,
        `${num(dur / 60, 2)} ÷ 60 = ${fixed(dur / 3600, 2)} hours, which is ${words(dur)}`,
      ],
      notes: overnight ? ['The end time is earlier than the start time, so it is counted as the following day.'] : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'time-duration-calculator',
  name: 'Time Duration Calculator',
  category: 'time-date',
  title: 'Time Duration Calculator: Hours & Minutes Between Times',
  description:
    'Find the hours and minutes between two times, including overnight spans, or add and subtract hours, minutes and seconds from a clock time.',
  intro: 'Work out the time between a start and an end time, or add and subtract hours, minutes and seconds from any time of day.',
  aliases: ['time calculator', 'hours between times', 'elapsed time', 'time difference', 'add time', 'minutes between times', 'how long between two times'],
  formula: 'Duration = end time − start time   (add 24 hours if the end is on the next day)\nDecimal hours = hours + minutes ÷ 60 + seconds ÷ 3,600',
  sections: [
    {
      heading: 'How to use the time duration calculator',
      html: `<p>The calculator has two modes.</p>
<ul>
<li><strong>Time between two times:</strong> enter a start and an end time. If the end is earlier on the clock than the start, such as 10:00 PM to 6:00 AM, it is counted as the next day, so overnight shifts and sleep times work without extra settings.</li>
<li><strong>Add or subtract time:</strong> enter a starting time and an amount in hours, minutes and seconds. The result is the new clock time, with a note if it lands on the next or previous day.</li>
</ul>
<p>Every answer is shown four ways: hours and minutes, decimal hours, total minutes and total seconds.</p>`,
    },
    {
      heading: 'How the math works',
      html: `<p>Clock times use base 60, so they cannot be subtracted like ordinary decimals. The reliable method is to convert each time to minutes after midnight, subtract, then convert back.</p>
<p>To convert, multiply the hour (in 24-hour time) by 60 and add the minutes. For PM times other than 12 PM, add 12 to the hour first: 5:30 PM is hour 17, so 17 × 60 + 30 = 1,050 minutes. To convert back, divide by 60. The whole number is the hours and the remainder is the minutes.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>From 9:00 AM to 5:30 PM:</p>
<ul>
<li>9:00 AM = 9 × 60 = 540 minutes after midnight.</li>
<li>5:30 PM = 17 × 60 + 30 = 1,050 minutes after midnight.</li>
<li>1,050 − 540 = 510 minutes, which is <strong>8 hours 30 minutes</strong>, or 8.50 decimal hours.</li>
</ul>
<p>An overnight example: 10:00 PM to 6:00 AM. The end, 360 minutes, is before the start, 1,320 minutes, so add a day: 360 + 1,440 − 1,320 = 480 minutes, or 8 hours.</p>`,
    },
    {
      heading: 'Minutes as decimal hours',
      html: `<p>Timesheets and invoices usually need decimal hours. Divide the minutes by 60.</p>
<table><thead><tr><th>Minutes</th><th>Decimal hours</th><th>Minutes</th><th>Decimal hours</th></tr></thead><tbody>
<tr><td>6</td><td>0.10</td><td>36</td><td>0.60</td></tr>
<tr><td>12</td><td>0.20</td><td>40</td><td>0.67</td></tr>
<tr><td>15</td><td>0.25</td><td>45</td><td>0.75</td></tr>
<tr><td>20</td><td>0.33</td><td>48</td><td>0.80</td></tr>
<tr><td>30</td><td>0.50</td><td>54</td><td>0.90</td></tr>
</tbody></table>
<p>A common mistake is to write 8 hours 30 minutes as 8.30. It is 8.50. To total a full week of shifts with breaks and pay, use the <a href="/hours-calculator/">hours calculator</a>.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate the hours between two times?', a: 'Convert both times to minutes after midnight, subtract the start from the end, and divide by 60. From 9:00 AM to 5:30 PM is 1,050 − 540 = 510 minutes, or 8 hours 30 minutes.' },
    { q: 'How do I calculate time across midnight?', a: 'Add 24 hours to the end time before subtracting. From 10:00 PM to 6:00 AM is 6:00 + 24:00 − 22:00 = 8 hours. The calculator does this automatically when the end time is earlier than the start.' },
    { q: 'How do I convert minutes to decimal hours?', a: 'Divide the minutes by 60. Fifteen minutes is 0.25 hours, 30 minutes is 0.5 hours and 45 minutes is 0.75 hours.' },
    { q: 'What time will it be in 2 hours and 45 minutes?', a: 'Switch to “Add or subtract time”, enter the current time and add 2 hours 45 minutes. From 9:00 AM the answer is 11:45 AM.' },
    { q: 'Can I calculate a duration longer than 24 hours?', a: 'The between-times mode covers spans of less than 24 hours. For longer spans, use the add mode with a large number of hours, or count the days with the <a href="/date-difference-calculator/">date difference calculator</a> and add the hours.' },
  ],
  related: ['hours-calculator', 'military-time-converter', 'time-zone-converter', 'date-difference-calculator', 'overtime-calculator', 'sleep-calculator'],
  updated: '2026-12-30',
};
