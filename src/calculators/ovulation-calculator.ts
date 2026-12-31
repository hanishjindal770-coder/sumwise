import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { addDays, daysBetween, longDate, num, parseDate, shortDate, today } from '../lib/format';

const md = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const calc: CalcLogic = {
  fields: [
    { id: 'lmp', label: 'First day of last period', type: 'date', default: 'today-10' },
    { id: 'cycle', label: 'Average cycle length', type: 'number', default: 28, min: 21, max: 45, suffix: 'days', help: 'Days from the first day of one period to the first day of the next.' },
  ],
  compute(v: Values) {
    const lmp = parseDate(v.lmp);
    if (!lmp) return { error: 'Enter the first day of your last period.' };
    const cycle = Math.round(v.cycle);
    const now = today();
    if (daysBetween(now, lmp) > 0) return { error: 'The period date is in the future. Enter the first day of your most recent period.' };
    // If the date entered is more than one cycle old, roll forward to the cycle that contains today.
    const skipped = Math.floor(daysBetween(lmp, now) / cycle);
    const cycleStart = addDays(lmp, skipped * cycle);
    const one = (start: Date) => {
      const next = addDays(start, cycle);
      const ov = addDays(next, -14);
      return { start, next, ov, from: addDays(ov, -5) };
    };
    const cur = one(cycleStart);
    const untilOv = daysBetween(now, cur.ov);
    const inWindow = daysBetween(cur.from, now) >= 0 && untilOv >= 0;
    const status = inWindow
      ? 'Today falls inside the estimated fertile window.'
      : untilOv > 0
        ? `The estimated fertile window opens in ${num(daysBetween(now, cur.from))} days.`
        : 'The estimated fertile window for this cycle has passed.';
    const rows: string[][] = [];
    for (let i = 0; i < 6; i++) {
      const c = one(addDays(cycleStart, i * cycle));
      rows.push([shortDate(c.start), `${md(c.from)} to ${md(c.ov)}`, shortDate(c.ov), shortDate(c.next), shortDate(addDays(c.ov, 266))]);
    }
    const steps = [
      `Cycle start: ${longDate(cycleStart)}${skipped > 0 ? ` (the date entered, moved forward ${skipped} × ${cycle} days to the current cycle)` : ''}`,
      `Next period = cycle start + ${cycle} days = ${longDate(cur.next)}`,
      `Ovulation = next period − 14 days = ${longDate(cur.ov)}, which is ${cycle - 14} days after the period started`,
      `Fertile window = 5 days before ovulation through ovulation day = ${md(cur.from)} to ${md(cur.ov)}`,
    ];
    return {
      primary: { label: 'Estimated fertile window', value: `${md(cur.from)} to ${md(cur.ov)}`, sub: `Ovulation around ${longDate(cur.ov)}` },
      summary: `${status} With a ${cycle}-day cycle, ovulation is estimated ${cycle - 14} days after the first day of the period.`,
      items: [
        { label: 'Estimated ovulation', value: longDate(cur.ov) },
        { label: 'Most fertile days', value: `${md(addDays(cur.ov, -2))} to ${md(cur.ov)}`, hint: 'The two days before ovulation and ovulation day' },
        { label: 'Next period expected', value: longDate(cur.next) },
        { label: 'Earliest reliable pregnancy test', value: shortDate(cur.next), hint: 'The first day of a missed period' },
        { label: 'Due date if you conceive this cycle', value: shortDate(addDays(cur.ov, 266)), hint: 'Ovulation date plus 266 days' },
      ],
      table: {
        title: 'Next 6 cycles',
        columns: ['Period starts', 'Fertile window', 'Ovulation', 'Next period', 'Due date if conceived'],
        rows,
        note: `Assumes every cycle is ${cycle} days. Real cycles vary, so later rows are less certain.`,
      },
      steps,
      notes: [
        'These dates are calendar estimates. Ovulation can shift by several days from cycle to cycle, even in regular cycles.',
        'Do not use this calculator as birth control.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'ovulation-calculator',
  name: 'Ovulation Calculator',
  category: 'health',
  title: 'Ovulation Calculator: Fertile Window & Ovulation Date',
  description:
    'Free ovulation calculator. Enter your last period and cycle length to see your estimated ovulation date, fertile window, next period and the next 6 cycles.',
  intro: 'Estimate your fertile window, ovulation date and next period from the first day of your last period and your cycle length.',
  aliases: ['fertility calculator', 'fertile window calculator', 'ovulation calendar', 'when do i ovulate', 'period calculator', 'conception calculator'],
  formula:
    'Next period     = first day of last period + cycle length\nOvulation       = next period − 14 days\nFertile window  = the 5 days before ovulation, plus ovulation day',
  sections: [
    {
      heading: 'How the calculator estimates ovulation',
      html: `<p>A menstrual cycle runs from the first day of one period to the first day of the next. Ovulation, the release of an egg, happens on average about 14 days before the next period starts. The calculator adds your cycle length to the first day of your last period to predict the next period, then counts back 14 days.</p>
<p>That puts ovulation 14 days after the start of the period in a 28-day cycle, 16 days after in a 30-day cycle and 21 days after in a 35-day cycle. If the date you enter is more than one cycle old, the calculator moves forward in whole cycles to the one that contains today.</p>`,
    },
    {
      heading: 'The fertile window',
      html: `<p>Sperm can survive in the reproductive tract for up to five days, and an egg can be fertilized for about 12 to 24 hours after release. A study of 221 women published in the New England Journal of Medicine in 1995 found that nearly all pregnancies came from intercourse in a six-day span: the five days before ovulation and the day of ovulation itself. The chance of conception was highest in the last two to three days of that span.</p>
<p>The calculator shows the full six-day window and marks the three most fertile days.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>If a period started on March 1, 2027 and cycles average 28 days:</p>
<ul>
<li>Next period: March 1 + 28 days = <strong>March 29</strong></li>
<li>Ovulation: March 29 − 14 days = <strong>March 15</strong></li>
<li>Fertile window: <strong>March 10 to March 15</strong></li>
<li>Most fertile days: March 13 to March 15</li>
</ul>`,
    },
    {
      heading: 'Limits of a calendar estimate',
      html: `<p>The 14-day figure is an average. The time from ovulation to the next period commonly ranges from about 11 to 17 days, and the first half of the cycle varies even more. A later study by the same research group found that even among women with regular cycles, the fertile window often fell earlier or later than the textbook days.</p>
<p>If you are trying to conceive, ovulation predictor kits that detect the LH surge, basal body temperature tracking and changes in cervical mucus give information about your actual cycle. If your cycles are shorter than 21 days, longer than 35 days, or vary a lot from month to month, a calendar estimate is unreliable and it is worth raising with a clinician.</p>
<p>Calendar predictions should not be used to prevent pregnancy. Once you are pregnant, the <a href="/pregnancy-due-date-calculator/">due date calculator</a> estimates how far along you are.</p>`,
    },
  ],
  faqs: [
    { q: 'When do you ovulate?', a: 'On average about 14 days before the next period. In a 28-day cycle that is about 14 days after the period starts, and in a 32-day cycle about 18 days after.' },
    { q: 'How long is the fertile window?', a: 'About six days: the five days before ovulation and the day of ovulation. The two days before ovulation and ovulation day carry the highest chance of conception.' },
    { q: 'How do I work out my cycle length?', a: 'Count from the first day of one period to the day before the next period starts. Average the last three to six cycles for a better figure. Cycles of 21 to 35 days are considered typical for adults.' },
    { q: 'Can I get pregnant outside the fertile window?', a: 'It is unlikely on days truly outside the window, but calendar estimates are often off by several days, so the predicted window and the real one may not match.' },
    { q: 'Is this calculator accurate with irregular periods?', a: 'No. If cycle length varies by more than a few days, counting back 14 days from a predicted period is not reliable. Ovulation test kits are a better guide.' },
    { q: 'When can I take a pregnancy test?', a: 'Home tests are most reliable from the first day of a missed period, about 14 days after ovulation. Testing earlier raises the chance of a false negative.' },
  ],
  related: ['pregnancy-due-date-calculator', 'date-calculator', 'days-until-calculator', 'date-difference-calculator', 'age-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Wilcox AJ, Weinberg CR, Baird DD. Timing of sexual intercourse in relation to ovulation. N Engl J Med, 1995', url: 'https://pubmed.ncbi.nlm.nih.gov/7477165/' },
    { label: 'Wilcox AJ, Dunson D, Baird DD. The timing of the “fertile window” in the menstrual cycle. BMJ, 2000', url: 'https://pubmed.ncbi.nlm.nih.gov/11082086/' },
    { label: 'ACOG: Fertility awareness-based methods of family planning', url: 'https://www.acog.org/womens-health/faqs/fertility-awareness-based-methods-of-family-planning' },
  ],
};
