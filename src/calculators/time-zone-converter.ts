import type { CalcLogic, CalcPage } from '../lib/types';
import { num, parseDate } from '../lib/format';

interface Zone {
  id: string;
  label: string;
  /** Short name used in sentences. */
  short: string;
}

const ZONES: Zone[] = [
  { id: 'America/New_York', label: 'Eastern Time (New York)', short: 'Eastern Time' },
  { id: 'America/Chicago', label: 'Central Time (Chicago)', short: 'Central Time' },
  { id: 'America/Denver', label: 'Mountain Time (Denver)', short: 'Mountain Time' },
  { id: 'America/Phoenix', label: 'Arizona (Phoenix, no DST)', short: 'Arizona' },
  { id: 'America/Los_Angeles', label: 'Pacific Time (Los Angeles)', short: 'Pacific Time' },
  { id: 'America/Anchorage', label: 'Alaska Time (Anchorage)', short: 'Alaska Time' },
  { id: 'Pacific/Honolulu', label: 'Hawaii Time (Honolulu)', short: 'Hawaii' },
  { id: 'America/Puerto_Rico', label: 'Atlantic Time (Puerto Rico)', short: 'Puerto Rico' },
  { id: 'UTC', label: 'UTC / GMT', short: 'UTC' },
  { id: 'America/Mexico_City', label: 'Mexico City', short: 'Mexico City' },
  { id: 'America/Sao_Paulo', label: 'São Paulo', short: 'São Paulo' },
  { id: 'Europe/London', label: 'London', short: 'London' },
  { id: 'Europe/Paris', label: 'Paris', short: 'Paris' },
  { id: 'Europe/Berlin', label: 'Berlin', short: 'Berlin' },
  { id: 'Europe/Moscow', label: 'Moscow', short: 'Moscow' },
  { id: 'Africa/Johannesburg', label: 'Johannesburg', short: 'Johannesburg' },
  { id: 'Asia/Dubai', label: 'Dubai', short: 'Dubai' },
  { id: 'Asia/Kolkata', label: 'India (Mumbai, New Delhi)', short: 'India' },
  { id: 'Asia/Singapore', label: 'Singapore', short: 'Singapore' },
  { id: 'Asia/Hong_Kong', label: 'Hong Kong', short: 'Hong Kong' },
  { id: 'Asia/Shanghai', label: 'China (Beijing, Shanghai)', short: 'China' },
  { id: 'Asia/Tokyo', label: 'Tokyo', short: 'Tokyo' },
  { id: 'Asia/Seoul', label: 'Seoul', short: 'Seoul' },
  { id: 'Asia/Manila', label: 'Manila', short: 'Manila' },
  { id: 'Australia/Sydney', label: 'Sydney', short: 'Sydney' },
  { id: 'Pacific/Auckland', label: 'Auckland', short: 'Auckland' },
];

const US_TABLE = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Puerto_Rico'];

const partsFmt: Record<string, Intl.DateTimeFormat> = {};
const nameFmt: Record<string, Intl.DateTimeFormat> = {};

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** The wall-clock date and time in a zone at a UTC instant. */
function wallTime(zone: string, ms: number): Wall {
  const f = (partsFmt[zone] ??= new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }));
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return { year: o.year, month: o.month, day: o.day, hour: o.hour % 24, minute: o.minute };
}

const wallAsUtc = (w: Wall) => Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);

/** Minutes the zone is ahead of UTC at a UTC instant (negative in the Americas). */
function offsetMinutes(zone: string, ms: number): number {
  return Math.round((wallAsUtc(wallTime(zone, ms)) - ms) / 60000);
}

/** Abbreviation such as EST or PDT; zones without an English abbreviation return something like GMT+9. */
function abbreviation(zone: string, ms: number): string {
  const f = (nameFmt[zone] ??= new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }));
  return f.formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? '';
}

const pad = (n: number) => String(n).padStart(2, '0');
const clock12 = (w: Wall) => `${w.hour % 12 === 0 ? 12 : w.hour % 12}:${pad(w.minute)} ${w.hour < 12 ? 'AM' : 'PM'}`;
const clock24 = (w: Wall) => `${pad(w.hour)}:${pad(w.minute)}`;
const dateText = (w: Wall, weekday: 'long' | 'short' = 'long') =>
  new Date(wallAsUtc(w)).toLocaleDateString('en-US', { weekday, month: weekday === 'long' ? 'long' : 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** "UTC−5", "UTC+5:30", "UTC+0". */
function utcOffset(min: number): string {
  const a = Math.abs(min);
  return `UTC${min < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + pad(a % 60) : ''}`;
}

function span(min: number): string {
  const a = Math.abs(min);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return [h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '', m ? `${m} minutes` : ''].filter(Boolean).join(' ');
}

export const calc: CalcLogic = {
  fields: [
    { id: 'date', label: 'Date', type: 'date', default: 'today', half: true },
    { id: 'time', label: 'Time', type: 'time', default: '12:00', half: true },
    { id: 'from', label: 'From time zone', type: 'select', default: 'America/New_York', options: ZONES.map((z) => ({ value: z.id, label: z.label })) },
    { id: 'to', label: 'To time zone', type: 'select', default: 'America/Los_Angeles', options: ZONES.map((z) => ({ value: z.id, label: z.label })) },
  ],
  compute(v) {
    const d = parseDate(String(v.date ?? ''));
    const year = Number(String(v.date ?? '').slice(0, 4));
    if (!d || year < 1970 || year > 2100) return { error: 'Enter a date between 1970 and 2100. Time zone rules outside that range are not reliable.' };
    const tm = /^(\d{1,2}):(\d{2})/.exec(String(v.time ?? '').trim());
    if (!tm || +tm[1] > 23 || +tm[2] > 59) return { error: 'Enter a time.' };
    const from = ZONES.find((z) => z.id === v.from);
    const to = ZONES.find((z) => z.id === v.to);
    if (!from || !to) return { error: 'Choose both time zones.' };

    const asked: Wall = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: +tm[1], minute: +tm[2] };
    // Find the UTC instant whose wall-clock time in the source zone is the entered time.
    const guess = wallAsUtc(asked);
    const first = guess - offsetMinutes(from.id, guess) * 60000;
    const second = guess - offsetMinutes(from.id, first) * 60000;
    const matches = (ms: number) => {
      const w = wallTime(from.id, ms);
      return w.hour === asked.hour && w.minute === asked.minute;
    };
    // In a spring-forward gap neither candidate matches; the later one (the time moved ahead an hour) is used.
    let instant = matches(second) ? second : matches(first) ? first : Math.max(first, second);

    const notes: string[] = [];
    const src = wallTime(from.id, instant);
    if (src.hour !== asked.hour || src.minute !== asked.minute) {
      notes.push(
        `${clock12(asked)} does not exist in ${from.short} on that date because clocks jump forward for daylight saving time. The conversion uses ${clock12(src)} instead.`,
      );
    } else {
      // A time that happens twice when clocks fall back: the earlier (daylight time) one is used.
      for (const shift of [-3600000, 3600000]) {
        const other = wallTime(from.id, instant + shift);
        if (other.hour === asked.hour && other.minute === asked.minute && other.day === asked.day) {
          instant = Math.min(instant, instant + shift);
          notes.push(`${clock12(asked)} happens twice in ${from.short} on that date because clocks fall back an hour. The first one, before the change, is used.`);
          break;
        }
      }
    }

    const fromWall = wallTime(from.id, instant);
    const toWall = wallTime(to.id, instant);
    const utcWall = wallTime('UTC', instant);
    const fromOff = offsetMinutes(from.id, instant);
    const toOff = offsetMinutes(to.id, instant);
    const diff = toOff - fromOff;
    const fromAbbr = abbreviation(from.id, instant);
    const toAbbr = abbreviation(to.id, instant);
    const dayDiff = Math.round((Date.UTC(toWall.year, toWall.month - 1, toWall.day) - Date.UTC(fromWall.year, fromWall.month - 1, fromWall.day)) / 86400000);
    const dayText = dayDiff === 0 ? 'the same day' : dayDiff > 0 ? 'the next day' : 'the previous day';
    const relation = diff === 0 ? `${to.short} and ${from.short} are on the same time` : `${to.short} is ${span(diff)} ${diff > 0 ? 'ahead of' : 'behind'} ${from.short}`;

    return {
      primary: { label: `Time in ${to.short}`, value: `${clock12(toWall)} ${toAbbr}`, sub: `${dateText(toWall)} (${dayText})` },
      summary: `${clock12(fromWall)} ${fromAbbr} on ${dateText(fromWall)} is ${clock12(toWall)} ${toAbbr} on ${dateText(toWall)}. ${relation} on this date.`,
      items: [
        { label: 'Time difference', value: diff === 0 ? 'No difference' : `${span(diff)} ${diff > 0 ? 'ahead' : 'behind'}`, hint: `${to.short} compared with ${from.short}` },
        { label: `${from.short} offset`, value: utcOffset(fromOff), hint: fromAbbr },
        { label: `${to.short} offset`, value: utcOffset(toOff), hint: toAbbr },
        { label: '24-hour time', value: `${clock24(toWall)} ${toAbbr}` },
        { label: 'UTC time', value: `${clock24(utcWall)} UTC, ${dateText(utcWall, 'short')}` },
        { label: 'Date change', value: dayText.charAt(0).toUpperCase() + dayText.slice(1) },
      ],
      table: {
        title: 'The same moment across US time zones',
        columns: ['Time zone', 'Time', 'Date', 'UTC offset'],
        rows: US_TABLE.map((id) => {
          const z = ZONES.find((x) => x.id === id)!;
          const w = wallTime(id, instant);
          return [`${z.short} (${abbreviation(id, instant)})`, clock12(w), dateText(w, 'short'), utcOffset(offsetMinutes(id, instant))];
        }),
        note: 'Arizona (outside the Navajo Nation), Hawaii and Puerto Rico do not observe daylight saving time.',
      },
      steps: [
        `${from.short} on ${dateText(fromWall, 'short')} is ${fromAbbr}, ${utcOffset(fromOff)}`,
        `Convert to UTC: ${clock24(fromWall)} ${fromOff <= 0 ? '+' : '−'} ${span(fromOff) || '0 hours'} = ${clock24(utcWall)} UTC on ${dateText(utcWall, 'short')}`,
        `${to.short} at that moment is ${toAbbr}, ${utcOffset(toOff)}`,
        `Convert from UTC: ${clock24(utcWall)} ${toOff >= 0 ? '+' : '−'} ${span(toOff) || '0 hours'} = ${clock24(toWall)}, which is ${clock12(toWall)} on ${dateText(toWall, 'short')}`,
        `Difference = (${num(toOff / 60, 2)}) − (${num(fromOff / 60, 2)}) = ${num(diff / 60, 2)} hours`,
      ],
      notes: notes.length ? notes : undefined,
    };
  },
};

export const page: CalcPage = {
  slug: 'time-zone-converter',
  name: 'Time Zone Converter',
  category: 'time-date',
  title: 'Time Zone Converter: EST, CST, MST, PST & World Times',
  description:
    'Convert a date and time between US and world time zones with daylight saving handled for you. See the hour difference and the time in every US zone.',
  intro: 'Convert any date and time between US time zones and major world cities. Daylight saving time is applied automatically for the date you pick.',
  aliases: ['time converter', 'est to pst', 'pst to est', 'cst to est', 'utc to est', 'gmt converter', 'time difference between cities', 'world clock', 'est to ist'],
  formula: 'Time in zone B = time in zone A − (UTC offset of A) + (UTC offset of B)',
  sections: [
    {
      heading: 'How to convert between time zones',
      html: `<p>Pick the date, enter the time, and choose the zone that time is in. Then choose the zone you want it converted to. The answer shows the time and date in the second zone, the hour difference between the two, each zone’s UTC offset, and a table of the same moment in every US time zone.</p>
<p>The date matters. The gap between two places can change during the year because they switch to and from daylight saving time on different dates, or because one of them does not switch at all.</p>`,
    },
    {
      heading: 'US time zones and UTC offsets',
      html: `<table><thead><tr><th>Zone</th><th>Standard time</th><th>Daylight time</th></tr></thead><tbody>
<tr><td>Eastern</td><td>EST, UTC−5</td><td>EDT, UTC−4</td></tr>
<tr><td>Central</td><td>CST, UTC−6</td><td>CDT, UTC−5</td></tr>
<tr><td>Mountain</td><td>MST, UTC−7</td><td>MDT, UTC−6</td></tr>
<tr><td>Arizona</td><td>MST, UTC−7</td><td>Not observed</td></tr>
<tr><td>Pacific</td><td>PST, UTC−8</td><td>PDT, UTC−7</td></tr>
<tr><td>Alaska</td><td>AKST, UTC−9</td><td>AKDT, UTC−8</td></tr>
<tr><td>Hawaii</td><td>HST, UTC−10</td><td>Not observed</td></tr>
<tr><td>Atlantic (Puerto Rico)</td><td>AST, UTC−4</td><td>Not observed</td></tr>
</tbody></table>
<p>Within the contiguous United States the zones are one hour apart, so Eastern is always 1 hour ahead of Central, 2 ahead of Mountain and 3 ahead of Pacific. Arizona matches Mountain time in winter and Pacific time in summer.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Convert 12:00 PM Eastern on July 15, 2027 to Pacific time. In July, Eastern is on daylight time, UTC−4, so noon Eastern is 16:00 UTC. Pacific is on daylight time too, UTC−7, and 16:00 − 7 hours is <strong>9:00 AM PDT</strong> the same day. Pacific is 3 hours behind Eastern.</p>
<p>The same noon Eastern is 5:00 PM in London (UTC+1 in summer), 9:30 PM in India (UTC+5:30 all year) and 1:00 AM the next day in Tokyo (UTC+9).</p>`,
    },
    {
      heading: 'Daylight saving time',
      html: `<p>Most of the United States moves clocks forward one hour at 2:00 AM on the second Sunday in March and back one hour at 2:00 AM on the first Sunday in November. In 2027 those dates are March 14 and November 7.</p>
<p>Europe changes on the last Sunday in March and the last Sunday in October, so for a few weeks each spring and fall New York is 4 hours behind London instead of the usual 5. Countries south of the equator, such as Australia and New Zealand, run daylight time during the US winter. Many places, including India, China, Japan and Singapore, never change. The converter uses the time zone rules built into your browser, which cover all of this.</p>`,
    },
  ],
  faqs: [
    { q: 'What is the time difference between Eastern and Pacific time?', a: 'Pacific time is 3 hours behind Eastern time all year, because both switch to daylight saving time on the same dates. 12:00 PM Eastern is 9:00 AM Pacific.' },
    { q: 'Is it EST or EDT right now?', a: 'Eastern Daylight Time (EDT, UTC−4) runs from the second Sunday in March to the first Sunday in November. Eastern Standard Time (EST, UTC−5) covers the rest of the year.' },
    { q: 'How do I convert UTC to Eastern time?', a: 'Subtract 5 hours during standard time or 4 hours during daylight saving time. 18:00 UTC is 1:00 PM EST in January and 2:00 PM EDT in July.' },
    { q: 'Does Arizona observe daylight saving time?', a: 'No, except for the Navajo Nation. Most of Arizona stays on Mountain Standard Time (UTC−7) all year, so it matches Denver in winter and Los Angeles in summer.' },
    { q: 'What is the time difference between New York and London?', a: 'London is normally 5 hours ahead of New York. For two to three weeks in March and one week in late October and early November the gap is 4 hours, because the US and the UK change their clocks on different dates.' },
    { q: 'What is the difference between GMT and UTC?', a: 'For everyday use they are the same time. UTC is the modern standard kept by atomic clocks, and GMT is the older name based on mean solar time at Greenwich, England.' },
  ],
  related: ['time-duration-calculator', 'military-time-converter', 'hours-calculator', 'date-calculator', 'day-of-week-calculator', 'date-difference-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'NIST: Daylight saving time rules', url: 'https://www.nist.gov/pml/time-and-frequency-division/popular-links/daylight-saving-time-dst' },
    { label: 'US Department of Transportation: Time zones', url: 'https://www.transportation.gov/regulations/time-act' },
  ],
};
