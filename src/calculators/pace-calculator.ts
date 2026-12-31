import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num } from '../lib/format';

const KM_PER_MILE = 1.609344;

const RACES: Record<string, { name: string; km: number }> = {
  mile: { name: '1 mile', km: KM_PER_MILE },
  '5k': { name: '5K', km: 5 },
  '10k': { name: '10K', km: 10 },
  half: { name: 'Half marathon', km: 21.0975 },
  marathon: { name: 'Marathon', km: 42.195 },
};

/** 1:02:03 or 9:39 */
function clock(totalSeconds: number): string {
  const t = Math.round(totalSeconds);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const PT = { solve: ['pace', 'time'] };
const PD = { solve: ['pace', 'distance'] };
const TD = { solve: ['time', 'distance'] };

export const calc: CalcLogic = {
  fields: [
    {
      id: 'solve',
      label: 'Calculate',
      type: 'select',
      segmented: true,
      default: 'pace',
      options: [
        { value: 'pace', label: 'Pace' },
        { value: 'time', label: 'Time' },
        { value: 'distance', label: 'Distance' },
      ],
    },
    {
      id: 'race',
      label: 'Distance',
      type: 'select',
      default: '5k',
      options: [
        { value: 'mile', label: '1 mile' },
        { value: '5k', label: '5K (3.11 miles)' },
        { value: '10k', label: '10K (6.21 miles)' },
        { value: 'half', label: 'Half marathon (13.1 miles)' },
        { value: 'marathon', label: 'Marathon (26.2 miles)' },
        { value: 'custom', label: 'Other distance' },
      ],
      showIf: PT,
    },
    { id: 'distance', label: 'Distance', type: 'number', default: 4, min: 0.01, max: 500, half: true, showIf: { ...PT, race: 'custom' } },
    {
      id: 'dunit',
      label: 'Unit',
      type: 'select',
      default: 'mi',
      options: [
        { value: 'mi', label: 'Miles' },
        { value: 'km', label: 'Kilometers' },
      ],
      half: true,
      showIf: { ...PT, race: 'custom' },
    },
    { id: 'hours', label: 'Time: hours', type: 'number', default: 0, min: 0, max: 99, suffix: 'h', optional: true, showIf: PD },
    { id: 'minutes', label: 'Minutes', type: 'number', default: 30, min: 0, max: 59.99, suffix: 'min', optional: true, half: true, showIf: PD },
    { id: 'seconds', label: 'Seconds', type: 'number', default: 0, min: 0, max: 59.99, suffix: 'sec', optional: true, half: true, showIf: PD },
    { id: 'pmin', label: 'Pace: minutes', type: 'number', default: 9, min: 0, max: 59, suffix: 'min', optional: true, half: true, showIf: TD },
    { id: 'psec', label: 'Seconds', type: 'number', default: 39, min: 0, max: 59.99, suffix: 'sec', optional: true, half: true, showIf: TD },
    {
      id: 'punit',
      label: 'Pace is per',
      type: 'select',
      segmented: true,
      default: 'mi',
      options: [
        { value: 'mi', label: 'Mile' },
        { value: 'km', label: 'Kilometer' },
      ],
      showIf: TD,
    },
  ],
  compute(v: Values) {
    const solve = v.solve;
    let km = 0;
    let seconds = 0;
    let unit: 'mi' | 'km' = 'mi';
    let distName = '';
    const steps: string[] = [];
    if (solve !== 'distance') {
      if (v.race === 'custom') {
        km = v.dunit === 'km' ? v.distance : v.distance * KM_PER_MILE;
        unit = v.dunit === 'km' ? 'km' : 'mi';
        distName = `${num(v.distance, 2)} ${unit === 'km' ? 'km' : v.distance === 1 ? 'mile' : 'miles'}`;
      } else {
        const r = RACES[v.race] ?? RACES['5k'];
        km = r.km;
        distName = r.name;
      }
    }
    if (solve !== 'time') {
      seconds = v.hours * 3600 + v.minutes * 60 + v.seconds;
      if (seconds <= 0) return { error: 'Enter a time greater than zero.' };
    }
    let paceInput = 0;
    if (solve !== 'pace') {
      paceInput = v.pmin * 60 + v.psec;
      if (paceInput <= 0) return { error: 'Enter a pace greater than zero.' };
      unit = v.punit === 'km' ? 'km' : 'mi';
    }
    const perKm = (u: 'mi' | 'km') => (u === 'km' ? 1 : KM_PER_MILE);
    if (solve === 'time') {
      seconds = (paceInput * km) / perKm(unit);
      steps.push(`Distance = ${distName} = ${num(km / KM_PER_MILE, 3)} miles = ${num(km, 3)} km`);
      steps.push(`Time = pace × distance = ${clock(paceInput)} per ${unit === 'km' ? 'km' : 'mile'} × ${num(km / perKm(unit), 3)} = ${clock(seconds)}`);
    } else if (solve === 'distance') {
      km = (seconds / paceInput) * perKm(unit);
      steps.push(`Time = ${clock(seconds)} = ${num(seconds, 0)} seconds; pace = ${clock(paceInput)} = ${num(paceInput, 0)} seconds per ${unit === 'km' ? 'km' : 'mile'}`);
      steps.push(`Distance = time ÷ pace = ${num(seconds, 0)} ÷ ${num(paceInput, 0)} = ${num(km / perKm(unit), 2)} ${unit === 'km' ? 'km' : 'miles'}`);
    }
    const miles = km / KM_PER_MILE;
    const paceMi = seconds / miles;
    const paceKm = seconds / km;
    if (!(paceMi > 0) || !Number.isFinite(paceMi)) return { error: 'Those inputs do not give a valid pace. Check the distance and time.' };
    if (solve === 'pace') {
      steps.push(`Distance = ${distName} = ${num(miles, 3)} miles = ${num(km, 3)} km`);
      steps.push(`Time = ${clock(seconds)} = ${num(seconds, 0)} seconds`);
      steps.push(`Pace per mile = ${num(seconds, 0)} ÷ ${num(miles, 3)} = ${num(paceMi, 0)} seconds = ${clock(paceMi)}`);
      steps.push(`Pace per km = ${num(seconds, 0)} ÷ ${num(km, 3)} = ${num(paceKm, 0)} seconds = ${clock(paceKm)}`);
    }
    const mph = miles / (seconds / 3600);
    const kph = km / (seconds / 3600);

    // Splits at every whole mile or kilometer, plus the finish.
    const total = km / perKm(unit);
    const unitPace = unit === 'km' ? paceKm : paceMi;
    const rows: string[][] = [];
    const whole = Math.min(Math.floor(total + 1e-9), 100);
    for (let i = 1; i <= whole; i++) rows.push([`${i} ${unit}`, clock(unitPace), clock(unitPace * i)]);
    if (total - whole > 0.005 && whole < 100) rows.push([`${num(total, 2)} ${unit} (finish)`, clock(unitPace * (total - whole)), clock(seconds)]);

    const primary =
      solve === 'pace'
        ? { label: 'Pace', value: `${clock(paceMi)} per mile`, sub: `${clock(paceKm)} per km` }
        : solve === 'time'
          ? { label: 'Finish time', value: clock(seconds), sub: `${distName} at ${clock(paceInput)} per ${unit === 'km' ? 'km' : 'mile'}` }
          : { label: 'Distance', value: `${num(miles, 2)} miles`, sub: `${num(km, 2)} km` };
    const at = (key: string) => clock(paceKm * RACES[key].km);
    return {
      primary,
      summary: `Covering ${num(miles, 2)} ${num(miles, 2) === '1' ? 'mile' : 'miles'} (${num(km, 2)} km) in ${clock(seconds)} is a pace of ${clock(paceMi)} per mile, or ${clock(paceKm)} per kilometer.`,
      items: [
        { label: 'Pace per mile', value: clock(paceMi) },
        { label: 'Pace per kilometer', value: clock(paceKm) },
        { label: 'Speed', value: `${num(mph, 2)} mph`, hint: `${num(kph, 2)} km/h` },
        { label: '5K at this pace', value: at('5k') },
        { label: '10K at this pace', value: at('10k') },
        { label: 'Half marathon at this pace', value: at('half') },
        { label: 'Marathon at this pace', value: at('marathon') },
      ],
      table: rows.length
        ? {
            title: `Even-pace splits (per ${unit === 'km' ? 'kilometer' : 'mile'})`,
            columns: ['Distance', 'Split', 'Elapsed time'],
            rows,
            note: 'Times are rounded to the nearest second and assume the same pace from start to finish.',
          }
        : undefined,
      steps,
    };
  },
};

export const page: CalcPage = {
  slug: 'pace-calculator',
  name: 'Pace Calculator',
  category: 'health',
  title: 'Pace Calculator: Running Pace, Time, Distance & Splits',
  description:
    'Free running pace calculator. Find pace per mile and per km, finish time or distance, with a splits table and times for 5K, 10K, half marathon and marathon.',
  intro: 'Work out your running pace, finish time or distance, with mile and kilometer pace and a split for every mile.',
  aliases: ['running pace calculator', 'race pace', 'marathon pace calculator', 'min per mile', '5k pace', 'half marathon pace', 'split calculator', 'running calculator'],
  formula: 'Pace = time ÷ distance\nTime = pace × distance\nDistance = time ÷ pace\n\n1 mile = 1.609344 km · Marathon = 26.219 miles (42.195 km)',
  sections: [
    {
      heading: 'How to use the pace calculator',
      html: `<p>Pick what you want to find. The calculator needs the other two values.</p>
<ul>
<li><strong>Pace.</strong> Choose a race distance or enter your own, then enter your time. Use this after a run or race to see your average pace.</li>
<li><strong>Time.</strong> Choose a distance and enter a pace to see the finish time. Use this to plan a race.</li>
<li><strong>Distance.</strong> Enter how long you ran and your pace to see how far you went. Handy for treadmill and timed runs.</li>
</ul>
<p>Every result shows pace per mile and per kilometer, speed in mph and km/h, and what the same pace would give over a 5K, 10K, half marathon and marathon.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 5K is 5 kilometers, or 3.107 miles. Finishing in 30:00 is 1,800 seconds.</p>
<ul>
<li>Pace per mile: 1,800 ÷ 3.107 = 579 seconds = <strong>9:39 per mile</strong></li>
<li>Pace per kilometer: 1,800 ÷ 5 = 360 seconds = <strong>6:00 per km</strong></li>
<li>Speed: 3.107 miles ÷ 0.5 hours = <strong>6.21 mph</strong></li>
</ul>
<p>Held for a full marathon, that pace gives a finish time of 4:13:10.</p>`,
    },
    {
      heading: 'Common race distances and paces',
      html: `<table><thead><tr><th>Pace per mile</th><th>5K</th><th>10K</th><th>Half marathon</th><th>Marathon</th></tr></thead><tbody>
<tr><td>7:00</td><td>21:45</td><td>43:30</td><td>1:31:46</td><td>3:03:32</td></tr>
<tr><td>8:00</td><td>24:51</td><td>49:43</td><td>1:44:53</td><td>3:29:45</td></tr>
<tr><td>9:00</td><td>27:58</td><td>55:55</td><td>1:57:59</td><td>3:55:58</td></tr>
<tr><td>10:00</td><td>31:04</td><td>1:02:08</td><td>2:11:06</td><td>4:22:11</td></tr>
<tr><td>11:00</td><td>34:11</td><td>1:08:21</td><td>2:24:12</td><td>4:48:24</td></tr>
<tr><td>12:00</td><td>37:17</td><td>1:14:34</td><td>2:37:19</td><td>5:14:38</td></tr>
</tbody></table>
<p>A half marathon is 13.109 miles (21.0975 km) and a marathon is 26.219 miles (42.195 km).</p>`,
    },
    {
      heading: 'Using splits on race day',
      html: `<p>The splits table shows the clock time you should see at each mile or kilometer marker if you run an even pace. Even pacing, or a slightly faster second half, is how most distance records are set, and starting too fast is the most common pacing mistake in longer races.</p>
<p>Keep in mind that a pace held for a 5K will not carry over to a marathon. The projected times for other distances show the arithmetic of the same pace, not a prediction of what you can run. GPS watches also tend to measure a race slightly long, because few runners follow the shortest line the course was measured on.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate running pace?', a: 'Divide your time by your distance. A 10K (6.214 miles) in 55:00 is 3,300 seconds ÷ 6.214 = 531 seconds, or 8:51 per mile.' },
    { q: 'What pace is a 30-minute 5K?', a: 'A 30:00 5K is 9:39 per mile, or 6:00 per kilometer, which is 6.2 mph.' },
    { q: 'What pace do I need for a 4-hour marathon?', a: 'A 4:00:00 marathon needs an average of 9:09 per mile, or 5:41 per kilometer. A sub-2-hour half marathon needs the same 9:09 per mile.' },
    { q: 'How do I convert pace per mile to pace per kilometer?', a: 'Divide the per-mile pace by 1.609. An 8:00 mile is 480 seconds ÷ 1.609 = 298 seconds, or 4:58 per kilometer.' },
    { q: 'How do I convert treadmill speed to pace?', a: 'Divide 60 by the speed in mph to get minutes per mile. At 6.0 mph the pace is 10:00 per mile, and at 7.5 mph it is 8:00 per mile.' },
    { q: 'How many miles is a 5K, 10K, half marathon and marathon?', a: 'A 5K is 3.107 miles, a 10K is 6.214 miles, a half marathon is 13.109 miles and a marathon is 26.219 miles.' },
  ],
  related: ['calories-burned-calculator', 'target-heart-rate-calculator', 'speed-converter', 'length-converter', 'time-duration-calculator', 'calorie-calculator'],
  updated: '2026-12-30',
};
