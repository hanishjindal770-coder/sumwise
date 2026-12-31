import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const CYCLE = 90;

function parseTime(t: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ''));
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Minutes since midnight (any integer, wraps around) to "10:45 PM". */
function clock(minutes: number): string {
  const t = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

function dur(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hours` : `${h} hr ${m} min`;
}

const QUALITY: Record<number, string> = {
  6: 'Long night; suits teens and people who need 9 hours',
  5: 'Meets the 7-hour minimum for adults',
  4: 'Short of the 7 hours recommended for adults',
  3: 'Well short; a fallback for a late night only',
};

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'I want to know',
      type: 'select',
      segmented: true,
      default: 'wake',
      options: [
        { value: 'wake', label: 'When to go to bed' },
        { value: 'bed', label: 'When to wake up' },
      ],
    },
    { id: 'waketime', label: 'I need to wake up at', type: 'time', default: '06:30', showIf: { mode: 'wake' } },
    { id: 'bedtime', label: 'I am going to bed at', type: 'time', default: '22:30', showIf: { mode: 'bed' } },
    { id: 'latency', label: 'Time to fall asleep', type: 'number', default: 15, min: 0, max: 120, suffix: 'minutes', optional: true, help: 'Most healthy adults take 10 to 20 minutes.' },
  ],
  compute(v: Values) {
    const wakeMode = v.mode === 'wake';
    const base = parseTime(wakeMode ? v.waketime : v.bedtime);
    if (base === null) return { error: 'Enter a time in hours and minutes.' };
    const latency = Math.round(v.latency);
    const at = (cycles: number) => (wakeMode ? base - cycles * CYCLE - latency : base + latency + cycles * CYCLE);
    const rows = [6, 5, 4, 3].map((c) => [clock(at(c)), `${c} cycles`, dur(c * CYCLE), QUALITY[c]]);
    const best = clock(at(5));
    const alt = clock(at(6));
    return {
      primary: {
        label: wakeMode ? 'Go to bed at' : 'Set your alarm for',
        value: best,
        sub: `5 sleep cycles, 7 hr 30 min of sleep. Or ${alt} for 6 cycles (9 hours).`,
      },
      summary: wakeMode
        ? `To wake at ${clock(base)} after five full 90-minute cycles, be in bed by ${best}, allowing ${num(latency)} minutes to fall asleep.`
        : `Going to bed at ${clock(base)} and falling asleep in about ${num(latency)} minutes, five full 90-minute cycles end at ${best}.`,
      items: [
        { label: '6 cycles (9 hours of sleep)', value: clock(at(6)) },
        { label: '5 cycles (7.5 hours of sleep)', value: clock(at(5)), tone: 'good' },
        { label: '4 cycles (6 hours of sleep)', value: clock(at(4)), hint: 'Below the 7 hours recommended for adults' },
        { label: '3 cycles (4.5 hours of sleep)', value: clock(at(3)), hint: 'Not enough for regular use' },
      ],
      table: {
        title: wakeMode ? `Bedtimes for waking at ${clock(base)}` : `Wake-up times for a ${clock(base)} bedtime`,
        columns: [wakeMode ? 'Go to bed at' : 'Wake up at', 'Sleep cycles', 'Time asleep', 'Notes'],
        rows,
        note: `Each time allows ${num(latency)} minutes to fall asleep and 90 minutes per cycle.`,
      },
      steps: wakeMode
        ? [
            `Sleep needed for 5 cycles = 5 × 90 minutes = 450 minutes (7 hr 30 min)`,
            `Add time to fall asleep: 450 + ${num(latency)} = ${num(450 + latency)} minutes`,
            `Bedtime = ${clock(base)} − ${num(450 + latency)} minutes = ${best}`,
            `For 6 cycles: ${clock(base)} − ${num(540 + latency)} minutes = ${alt}`,
          ]
        : [
            `Asleep at about ${clock(base)} + ${num(latency)} minutes = ${clock(base + latency)}`,
            `5 cycles = 5 × 90 minutes = 450 minutes (7 hr 30 min)`,
            `Wake-up time = ${clock(base + latency)} + 450 minutes = ${best}`,
            `For 6 cycles: ${clock(base + latency)} + 540 minutes = ${alt}`,
          ],
      notes: [
        'Ninety minutes is an average. Real cycles vary from night to night and between people, so treat these times as a guide.',
        'Getting enough total sleep matters more than waking at a cycle boundary.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'sleep-calculator',
  name: 'Sleep Calculator',
  category: 'health',
  title: 'Sleep Calculator: Best Bedtime & Wake-Up Time by Cycle',
  description:
    'Free sleep calculator. Enter when you need to wake up or go to bed to get bedtimes and wake times based on 90-minute sleep cycles, plus hours of sleep by age.',
  intro: 'Find what time to go to bed, or when to set your alarm, so that you wake at the end of a sleep cycle.',
  aliases: ['bedtime calculator', 'sleep cycle calculator', 'what time should i go to bed', 'wake up time calculator', 'when to wake up', 'sleep time calculator', 'rem sleep calculator'],
  formula: 'Bedtime      = wake-up time − (cycles × 90 minutes) − time to fall asleep\nWake-up time = bedtime + time to fall asleep + (cycles × 90 minutes)',
  sections: [
    {
      heading: 'How the sleep calculator works',
      html: `<p>Sleep runs in repeating cycles. Each one moves from light sleep into deep sleep and then into REM sleep, the stage linked with vivid dreams. A full cycle averages about 90 minutes in adults, and a typical night contains four to six of them.</p>
<p>Waking from deep sleep tends to leave people groggy, an effect called sleep inertia. Waking near the end of a cycle, when sleep is lighter, usually feels easier. The calculator counts back (or forward) in 90-minute blocks and adds the time it takes you to fall asleep, 15 minutes by default.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You need to be up at 6:30 AM and take about 15 minutes to fall asleep.</p>
<ul>
<li>Five cycles: 5 × 90 = 450 minutes, plus 15 = 465 minutes before 6:30 AM, which is <strong>10:45 PM</strong>.</li>
<li>Six cycles: 540 + 15 = 555 minutes before 6:30 AM, which is <strong>9:15 PM</strong>.</li>
<li>Four cycles: 360 + 15 = 375 minutes before, which is 12:15 AM, giving only 6 hours of sleep.</li>
</ul>`,
    },
    {
      heading: 'How much sleep you need by age',
      html: `<table><thead><tr><th>Age</th><th>Recommended sleep per day</th></tr></thead><tbody>
<tr><td>Newborn, 0 to 3 months</td><td>14 to 17 hours</td></tr>
<tr><td>Infant, 4 to 12 months</td><td>12 to 16 hours, including naps</td></tr>
<tr><td>Toddler, 1 to 2 years</td><td>11 to 14 hours, including naps</td></tr>
<tr><td>Preschool, 3 to 5 years</td><td>10 to 13 hours, including naps</td></tr>
<tr><td>School age, 6 to 12 years</td><td>9 to 12 hours</td></tr>
<tr><td>Teen, 13 to 17 years</td><td>8 to 10 hours</td></tr>
<tr><td>Adult, 18 to 60 years</td><td>7 or more hours</td></tr>
<tr><td>Adult, 61 to 64 years</td><td>7 to 9 hours</td></tr>
<tr><td>Adult, 65 and older</td><td>7 to 8 hours</td></tr>
</tbody></table>
<p>These are the amounts listed by the CDC. For adults, five cycles (7.5 hours) meets the recommendation and four cycles (6 hours) does not.</p>`,
    },
    {
      heading: 'Limits of the 90-minute rule',
      html: `<p>The 90-minute figure is an average, not a constant. Individual cycles commonly run anywhere from about 70 to 120 minutes. Early cycles contain more deep sleep and later ones more REM sleep, and their length shifts through the night. Children have shorter cycles than adults, so the timing here fits adults and teens best.</p>
<p>Because of that variation, no calculator can promise you will wake at the exact end of a cycle. The larger gains come from getting enough hours and keeping a consistent schedule: going to bed and getting up at the same times every day, including weekends. If you regularly sleep seven or more hours and still feel tired, or you snore heavily or stop breathing during sleep, talk to a doctor.</p>`,
    },
  ],
  faqs: [
    { q: 'What time should I go to bed if I wake up at 6 AM?', a: 'For five sleep cycles plus 15 minutes to fall asleep, go to bed at 10:15 PM. For six cycles, 8:45 PM.' },
    { q: 'What time should I wake up if I go to bed at 11 PM?', a: 'Allowing 15 minutes to fall asleep, five cycles end at 6:45 AM and six cycles end at 8:15 AM.' },
    { q: 'How long is a sleep cycle?', a: 'About 90 minutes on average for adults, with a normal range of roughly 70 to 120 minutes. Most people complete four to six cycles a night.' },
    { q: 'How many hours of sleep do adults need?', a: 'The CDC recommends 7 or more hours a night for adults aged 18 to 60, 7 to 9 hours for ages 61 to 64 and 7 to 8 hours for 65 and older.' },
    { q: 'Is 6 hours of sleep enough?', a: 'Not for most adults. Six hours is four cycles and falls below the recommended minimum of 7 hours.' },
    { q: 'Why do I feel tired after 8 hours of sleep?', a: 'An alarm that goes off during deep sleep can cause grogginess that lasts 15 to 60 minutes. Irregular schedules, alcohol, and sleep disorders such as sleep apnea also reduce sleep quality.' },
  ],
  related: ['time-duration-calculator', 'hours-calculator', 'age-calculator', 'calorie-calculator', 'water-intake-calculator', 'bmi-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'CDC: About sleep (recommended hours by age)', url: 'https://www.cdc.gov/sleep/about/index.html' },
    { label: 'NIH National Institute of Neurological Disorders and Stroke: Brain basics, understanding sleep', url: 'https://www.ninds.nih.gov/health-information/public-education/brain-basics/brain-basics-understanding-sleep' },
    { label: 'NIH National Heart, Lung, and Blood Institute: How sleep works', url: 'https://www.nhlbi.nih.gov/health/sleep/stages-of-sleep' },
  ],
};
