import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { fixed, num, usd } from '../lib/format';

/** 'HH:MM' to minutes after midnight; null when empty or invalid. */
function parseTime(t: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? '').trim());
  if (!m) return null;
  const h = +m[1];
  const min = +m[2];
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

const pad = (n: number) => String(n).padStart(2, '0');

function clock12(min: number): string {
  const day = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(day / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(day % 60)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Minutes to "8:30". */
function hm(min: number): string {
  return `${num(Math.floor(min / 60))}:${pad(Math.round(min % 60))}`;
}

const roundTo = (min: number, step: number) => (step > 0 ? Math.round(min / step) * step : min);

interface Day {
  label: string;
  inMin: number;
  outMin: number;
  brk: number;
  worked: number;
  overnight: boolean;
}

export const calc: CalcLogic = {
  fields: [
    {
      id: 'shifts',
      label: 'Your time card',
      type: 'rows',
      addLabel: 'Add day or shift',
      maxRows: 14,
      columns: [
        { id: 'day', label: 'Day', type: 'text', default: '', placeholder: 'Day' },
        { id: 'in', label: 'Clock in', type: 'time', default: '09:00' },
        { id: 'out', label: 'Clock out', type: 'time', default: '17:00' },
        { id: 'brk', label: 'Unpaid break (min)', type: 'number', default: 30, min: 0, max: 1440, optional: true },
      ],
      default: [
        { day: 'Monday', in: '08:00', out: '17:00', brk: 30 },
        { day: 'Tuesday', in: '08:00', out: '17:30', brk: 30 },
        { day: 'Wednesday', in: '08:00', out: '17:00', brk: 30 },
        { day: 'Thursday', in: '08:00', out: '18:00', brk: 30 },
        { day: 'Friday', in: '08:00', out: '16:00', brk: 30 },
      ],
      help: 'A clock-out earlier than the clock-in is treated as the next day, for overnight shifts.',
    },
    { id: 'rate', label: 'Hourly rate', type: 'number', default: 25, min: 0, max: 100000, prefix: '$', optional: true, half: true, help: 'Optional. Leave at 0 to total hours only.' },
    {
      id: 'overtime',
      label: 'Overtime',
      type: 'select',
      default: 'weekly',
      half: true,
      options: [
        { value: 'weekly', label: '1.5× after 40 hours' },
        { value: 'none', label: 'No overtime' },
      ],
    },
    {
      id: 'rounding',
      label: 'Round clock times',
      type: 'select',
      default: 'none',
      options: [
        { value: 'none', label: 'No rounding' },
        { value: '5', label: 'Nearest 5 minutes' },
        { value: '6', label: 'Nearest 6 minutes (tenth of an hour)' },
        { value: '15', label: 'Nearest 15 minutes (7-minute rule)' },
      ],
      help: 'Rounds each clock-in and clock-out the way many payroll systems do.',
    },
  ],
  compute(v) {
    const step = Number(v.rounding) || 0;
    const rows = Array.isArray(v.shifts) ? (v.shifts as Values[]) : [];
    const days: Day[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const label = String(r.day ?? '').trim() || `Shift ${i + 1}`;
      const rawIn = parseTime(r.in);
      const rawOut = parseTime(r.out);
      if (rawIn === null && rawOut === null) continue; // an empty row is skipped
      if (rawIn === null || rawOut === null) return { error: `${label} needs both a clock-in and a clock-out time. Fill in the missing time or remove the row.` };
      const inMin = roundTo(rawIn, step);
      let outMin = roundTo(rawOut, step);
      const overnight = outMin < inMin;
      if (overnight) outMin += 1440;
      const brk = Math.max(0, Math.round(Number(r.brk) || 0));
      const span = outMin - inMin;
      if (brk > span) return { error: `${label}: the ${num(brk)}-minute break is longer than the ${hm(span)} shift. Shorten the break or fix the times.` };
      days.push({ label, inMin, outMin, brk, worked: span - brk, overnight });
    }
    if (!days.length) return { error: 'Add at least one day with a clock-in and a clock-out time.' };

    const total = days.reduce((a, d) => a + d.worked, 0);
    const breaks = days.reduce((a, d) => a + d.brk, 0);
    const hours = total / 60;
    const useOt = v.overtime === 'weekly';
    const otMin = useOt ? Math.max(0, total - 2400) : 0;
    const regMin = total - otMin;
    const rate = Number(v.rate) || 0;
    const regPay = (regMin / 60) * rate;
    const otPay = (otMin / 60) * rate * 1.5;
    const gross = regPay + otPay;
    const hasPay = rate > 0;

    const items = [
      { label: 'Total hours (decimal)', value: fixed(hours, 2) },
      { label: 'Regular hours', value: `${hm(regMin)} (${fixed(regMin / 60, 2)})` },
      ...(useOt ? [{ label: 'Overtime hours', value: `${hm(otMin)} (${fixed(otMin / 60, 2)})`, hint: 'Over 40 in the week' }] : []),
      ...(hasPay
        ? [
            { label: 'Regular pay', value: usd(regPay), hint: `${fixed(regMin / 60, 2)} h × ${usd(rate)}` },
            ...(useOt ? [{ label: 'Overtime pay', value: usd(otPay), hint: `${fixed(otMin / 60, 2)} h × ${usd(rate * 1.5)}` }] : []),
            { label: 'Gross pay', value: usd(gross), hint: 'Before taxes and deductions' },
          ]
        : []),
      { label: 'Days or shifts', value: num(days.length) },
      { label: 'Average per shift', value: `${hm(Math.round(total / days.length))} (${fixed(hours / days.length, 2)})` },
      { label: 'Unpaid breaks', value: `${hm(breaks)} total` },
    ];

    const steps = [
      ...days.map(
        (d) =>
          `${d.label}: ${clock12(d.inMin)} to ${clock12(d.outMin)}${d.overnight ? ' (next day)' : ''} = ${hm(d.outMin - d.inMin)}${
            d.brk ? `, minus ${num(d.brk)} min break` : ''
          } = ${hm(d.worked)} (${fixed(d.worked / 60, 2)} h)`,
      ),
      `Total = ${days.map((d) => hm(d.worked)).join(' + ')} = ${hm(total)} = ${fixed(hours, 2)} hours`,
      ...(useOt ? [`Overtime = hours over 40 = ${fixed(otMin / 60, 2)}; regular = ${fixed(regMin / 60, 2)}`] : []),
      ...(hasPay
        ? [
            useOt
              ? `Gross pay = ${fixed(regMin / 60, 2)} × ${usd(rate)} + ${fixed(otMin / 60, 2)} × ${usd(rate)} × 1.5 = ${usd(regPay)} + ${usd(otPay)} = ${usd(gross)}`
              : `Gross pay = ${fixed(hours, 2)} × ${usd(rate)} = ${usd(gross)}`,
          ]
        : []),
    ];

    return {
      primary: {
        label: 'Total hours worked',
        value: `${hm(total)}`,
        n: hours,
        sub: `${fixed(hours, 2)} decimal hours${hasPay ? `, ${usd(gross)} gross pay` : ''}`,
      },
      summary: hasPay
        ? `You worked ${Math.floor(total / 60)} hours ${total % 60} minutes${otMin > 0 ? `, including ${fixed(otMin / 60, 2)} overtime hours` : ''}, which earns ${usd(gross)} before taxes at ${usd(rate)} an hour.`
        : `You worked ${Math.floor(total / 60)} hours ${total % 60} minutes across ${days.length} ${days.length === 1 ? 'shift' : 'shifts'}, which is ${fixed(hours, 2)} decimal hours.`,
      items,
      chart: days.length > 1 ? { type: 'bars', bars: days.map((d) => ({ label: d.label, value: d.worked / 60, display: `${hm(d.worked)} · ${fixed(d.worked / 60, 2)} h` })) } : undefined,
      chartTitle: 'Paid hours by day',
      table: {
        title: 'Time card',
        columns: ['Day', 'Clock in', 'Clock out', 'Break', 'Hours (h:mm)', 'Hours (decimal)'],
        rows: [
          ...days.map((d) => [d.label, clock12(d.inMin), clock12(d.outMin) + (d.overnight ? ' (next day)' : ''), `${num(d.brk)} min`, hm(d.worked), fixed(d.worked / 60, 2)]),
          ['Total', '', '', `${num(breaks)} min`, hm(total), fixed(hours, 2)],
        ],
        note: step ? `Clock times are shown after rounding to the nearest ${step} minutes.` : undefined,
      },
      steps,
      notes: hasPay ? ['Gross pay is before federal and state income tax, Social Security, Medicare and other deductions.'] : undefined,
    };
  },
  whatIf: [
    { label: 'No overtime premium', change: (v) => ({ ...v, overtime: 'none' }) },
    { label: 'Times rounded to 15 minutes', change: (v) => ({ ...v, rounding: '15' }) },
    { label: 'No unpaid breaks', change: (v) => ({ ...v, shifts: (v.shifts as Values[]).map((r) => ({ ...r, brk: 0 })) }) },
  ],
};

export const page: CalcPage = {
  slug: 'hours-calculator',
  name: 'Hours Calculator',
  category: 'time-date',
  title: 'Hours Calculator: Time Card, Work Hours & Overtime Pay',
  description:
    'Free time card calculator. Enter clock-in and clock-out times and breaks for each day to total weekly hours in h:mm and decimal, with overtime and gross pay.',
  intro: 'Enter each day’s clock-in, clock-out and unpaid break to total your hours for the week. Add an hourly rate to see overtime and gross pay.',
  popular: true,
  aliases: ['time card calculator', 'work hours', 'timesheet calculator', 'hours worked calculator', 'time clock calculator', 'payroll hours', 'weekly hours'],
  formula: 'Daily hours = clock out − clock in − unpaid break\nGross pay = regular hours × rate + overtime hours × rate × 1.5',
  sections: [
    {
      heading: 'How to use the time card calculator',
      html: `<p>Each row is one day or one shift. Enter the clock-in time, the clock-out time and any unpaid break in minutes. Add rows for extra days or split shifts, and remove the ones you do not need. The day label is only a name for the row, so you can type a date or a job name instead.</p>
<p>A clock-out that is earlier than the clock-in, such as 10:00 PM to 6:00 AM, is counted as an overnight shift ending the next day. Enter an hourly rate to turn the hours into gross pay, or leave it at zero to total hours only.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A week with an 8:00 AM start each day and a 30-minute unpaid lunch:</p>
<table><thead><tr><th>Day</th><th>Clock out</th><th>On the clock</th><th>Paid hours</th></tr></thead><tbody>
<tr><td>Monday</td><td>5:00 PM</td><td>9:00</td><td>8:30</td></tr>
<tr><td>Tuesday</td><td>5:30 PM</td><td>9:30</td><td>9:00</td></tr>
<tr><td>Wednesday</td><td>5:00 PM</td><td>9:00</td><td>8:30</td></tr>
<tr><td>Thursday</td><td>6:00 PM</td><td>10:00</td><td>9:30</td></tr>
<tr><td>Friday</td><td>4:00 PM</td><td>8:00</td><td>7:30</td></tr>
</tbody></table>
<p>The total is 43:00, or 43.00 decimal hours. At $25 an hour with overtime after 40 hours, pay is 40 × $25 = $1,000.00 plus 3 × $37.50 = $112.50, for <strong>$1,112.50</strong> gross.</p>`,
    },
    {
      heading: 'How overtime is calculated',
      html: `<p>Under the federal Fair Labor Standards Act, non-exempt employees must be paid at least 1.5 times their regular rate for hours worked over 40 in a workweek. Federal law counts by the week, not by the day, and does not require overtime for weekends or holidays as such.</p>
<p>Some states add their own rules. California, for example, also requires overtime after 8 hours in a day. This calculator applies the federal weekly rule, so enter one workweek at a time. If your time card covers two weeks, total each week separately because hours cannot be averaged across weeks.</p>`,
    },
    {
      heading: 'Rounding and decimal hours',
      html: `<p>Payroll runs on decimal hours, so 8 hours 30 minutes is 8.50, not 8.30. Divide the minutes by 60 to convert: 15 minutes is 0.25, 20 minutes is 0.33 and 45 minutes is 0.75.</p>
<p>Many employers round punches to the nearest 5, 6 or 15 minutes. Federal rules allow this as long as it does not, over time, underpay employees. With 15-minute rounding, also called the 7-minute rule, 8:07 rounds back to 8:00 and 8:08 rounds up to 8:15. Choose a rounding option to see your time card the way payroll will.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate hours worked?', a: 'Subtract the clock-in time from the clock-out time and take off any unpaid break. From 8:00 AM to 5:00 PM is 9 hours, and with a 30-minute lunch that is 8 hours 30 minutes, or 8.5 decimal hours.' },
    { q: 'How do I convert hours and minutes to decimal hours?', a: 'Divide the minutes by 60 and add the result to the hours. For example, 7 hours 45 minutes is 7 + 45 ÷ 60 = 7.75 hours.' },
    { q: 'How is overtime pay calculated?', a: 'Under federal law, hours over 40 in a workweek are paid at 1.5 times the regular rate. At $25 an hour, overtime pays $37.50 an hour, so 43 hours earns $1,000 plus $112.50. See the <a href="/overtime-calculator/">overtime calculator</a> for more options.' },
    { q: 'Are lunch breaks paid?', a: 'Federal rules treat meal periods of about 30 minutes or more as unpaid when the employee is fully relieved of duties. Short rest breaks of 5 to 20 minutes count as paid work time, so do not subtract those.' },
    { q: 'What is the 7-minute rule?', a: 'It is rounding to the nearest quarter hour. Punches up to 7 minutes past the quarter round down and punches 8 minutes or more round up, so 8:07 becomes 8:00 and 8:08 becomes 8:15.' },
    { q: 'How do I turn gross pay into take-home pay?', a: 'Gross pay is before taxes. Use the <a href="/paycheck-calculator/">paycheck calculator</a> to estimate federal and state withholding, Social Security and Medicare.' },
  ],
  related: ['time-duration-calculator', 'overtime-calculator', 'paycheck-calculator', 'hourly-to-salary-calculator', 'salary-to-hourly-calculator', 'military-time-converter'],
  updated: '2026-12-30',
  sources: [
    { label: 'US Department of Labor: Overtime pay', url: 'https://www.dol.gov/agencies/whd/overtime' },
    { label: 'US Department of Labor: Breaks and meal periods', url: 'https://www.dol.gov/general/topic/workhours/breaks' },
    { label: '29 CFR 785.48: Use of time clocks (rounding)', url: 'https://www.ecfr.gov/current/title-29/section-785.48' },
  ],
};
