import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { addDays, daysBetween, longDate, num, parseDate, plural, shortDate, today } from '../lib/format';

const wd = (days: number) => `${plural(Math.floor(days / 7), 'week')}, ${plural(days % 7, 'day')}`;

export const calc: CalcLogic = {
  fields: [
    {
      id: 'method',
      label: 'Calculate from',
      type: 'select',
      default: 'lmp',
      options: [
        { value: 'lmp', label: 'First day of last period' },
        { value: 'conception', label: 'Conception date' },
        { value: 'ivf', label: 'IVF transfer date' },
      ],
    },
    { id: 'lmp', label: 'First day of last menstrual period', type: 'date', default: 'today-70', showIf: { method: 'lmp' } },
    { id: 'cycle', label: 'Average cycle length', type: 'number', default: 28, min: 20, max: 45, suffix: 'days', showIf: { method: 'lmp' }, help: 'Leave at 28 if you are not sure.' },
    { id: 'conception', label: 'Conception date', type: 'date', default: 'today-56', showIf: { method: 'conception' }, help: 'The day of ovulation or fertilization, if known.' },
    { id: 'transfer', label: 'Embryo transfer date', type: 'date', default: 'today-51', showIf: { method: 'ivf' } },
    {
      id: 'embryo',
      label: 'Embryo age at transfer',
      type: 'select',
      segmented: true,
      default: '5',
      options: [
        { value: '3', label: 'Day 3' },
        { value: '5', label: 'Day 5' },
        { value: '6', label: 'Day 6' },
      ],
      showIf: { method: 'ivf' },
    },
  ],
  compute(v: Values) {
    const now = today();
    let due: Date;
    const steps: string[] = [];
    if (v.method === 'conception') {
      const c = parseDate(v.conception);
      if (!c) return { error: 'Enter the conception date.' };
      due = addDays(c, 266);
      steps.push(`Conception date: ${longDate(c)}`);
      steps.push(`Due date = conception date + 266 days (38 weeks) = ${longDate(due)}`);
    } else if (v.method === 'ivf') {
      const t = parseDate(v.transfer);
      if (!t) return { error: 'Enter the embryo transfer date.' };
      const age = Number(v.embryo) || 5;
      due = addDays(t, 266 - age);
      steps.push(`Transfer date: ${longDate(t)}, day-${age} embryo`);
      steps.push(`Due date = transfer date + (266 − ${age}) days = transfer date + ${266 - age} days = ${longDate(due)}`);
    } else {
      const l = parseDate(v.lmp);
      if (!l) return { error: 'Enter the first day of your last period.' };
      const adj = Math.round(v.cycle) - 28;
      due = addDays(l, 280 + adj);
      steps.push(`First day of last period: ${longDate(l)}`);
      steps.push(`Naegele’s rule: last period + 280 days (40 weeks) = ${longDate(addDays(l, 280))}`);
      if (adj !== 0) steps.push(`Cycle adjustment: ${num(v.cycle)} − 28 = ${adj > 0 ? '+' : '−'}${Math.abs(adj)} days, so the due date = ${longDate(due)}`);
    }
    const start = addDays(due, -280); // day 0 of gestational age
    const ga = daysBetween(start, now);
    if (ga < 0) return { error: 'That date is too far in the future to be pregnant today. Check the date you entered.' };
    if (ga > 301) return { error: 'That date gives a due date more than three weeks in the past. Check the month and year.' };
    const toGo = daysBetween(now, due);
    const trimester = ga < 98 ? 'First trimester' : ga < 196 ? 'Second trimester' : 'Third trimester';
    const range = (a: number, b: number) => `${shortDate(addDays(start, a))} to ${shortDate(addDays(start, b))}`;
    steps.push(`Gestational age today = 280 − ${toGo >= 0 ? `${num(toGo)} days to go` : `(−${num(-toGo)}) days`} = ${num(ga)} days = ${wd(ga)}`);
    return {
      primary: { label: 'Estimated due date', value: longDate(due), sub: toGo > 0 ? `${plural(toGo, 'day')} to go` : toGo === 0 ? 'Due today' : `${plural(-toGo, 'day')} past the due date` },
      summary: `You are about ${wd(ga)} pregnant, in the ${trimester.toLowerCase()}. Only about 1 in 20 babies arrives on the exact due date, and most are born within two weeks either side of it.`,
      items: [
        { label: 'Gestational age today', value: wd(ga), hint: 'Counted from the first day of the last period' },
        { label: 'Trimester', value: trimester },
        { label: 'Progress', value: `${num(Math.min(100, (ga / 280) * 100), 0)}% of 40 weeks` },
        { label: 'Estimated conception date', value: shortDate(addDays(due, -266)), hint: 'Due date minus 266 days' },
        { label: 'Full term begins', value: shortDate(addDays(start, 273)), hint: '39 weeks, 0 days' },
      ],
      table: {
        title: 'Trimester and term dates',
        columns: ['Stage', 'Weeks of pregnancy', 'Dates'],
        rows: [
          ['First trimester', 'Start to 13 weeks, 6 days', range(0, 97)],
          ['Second trimester', '14 weeks, 0 days to 27 weeks, 6 days', range(98, 195)],
          ['Third trimester', '28 weeks, 0 days to birth', range(196, 280)],
          ['Early term', '37 weeks, 0 days to 38 weeks, 6 days', range(259, 272)],
          ['Full term', '39 weeks, 0 days to 40 weeks, 6 days', range(273, 286)],
          ['Late term', '41 weeks, 0 days to 41 weeks, 6 days', range(287, 293)],
        ],
        note: 'Trimester and term definitions follow the American College of Obstetricians and Gynecologists (ACOG).',
      },
      steps,
      notes: [
        'This is an estimate. A first-trimester ultrasound is the most accurate way to date a pregnancy, and your clinician may change the due date after it.',
        'This tool does not replace prenatal care.',
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'pregnancy-due-date-calculator',
  name: 'Pregnancy Due Date Calculator',
  category: 'health',
  title: 'Pregnancy Due Date Calculator: Weeks & Trimester Dates',
  description:
    'Free pregnancy due date calculator. Use your last period, conception date or IVF transfer date to find your due date, weeks along and trimester dates.',
  intro: 'Estimate your due date from your last period, a conception date or an IVF transfer date, and see how far along you are today.',
  popular: true,
  aliases: ['due date calculator', 'pregnancy calculator', 'how far along am i', 'edd calculator', 'gestational age calculator', 'ivf due date calculator', 'pregnancy week calculator'],
  formula:
    'Last period (Naegele’s rule):  due date = first day of last period + 280 days + (cycle length − 28)\nConception date:               due date = conception date + 266 days\nIVF transfer:                  due date = transfer date + 266 days − embryo age (3, 5 or 6 days)\n\nGestational age today = 280 days − days until the due date',
  sections: [
    {
      heading: 'How the due date is calculated',
      html: `<p>Pregnancy is dated from the first day of the last menstrual period (LMP), not from conception. Naegele’s rule adds 280 days, or 40 weeks, to that date. The rule assumes a 28-day cycle with ovulation on day 14. If your cycles are longer or shorter, ovulation is assumed to shift by the same number of days, so the calculator adds or subtracts the difference from 28.</p>
<p>If you know the conception date, the calculator adds 266 days (38 weeks). For IVF, the embryo’s age is known exactly, so the due date is the transfer date plus 266 days minus the embryo age: 263 days after a day-3 transfer and 261 days after a day-5 transfer. ACOG recommends using embryo age and transfer date to date IVF pregnancies.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Suppose the first day of the last period was March 1, 2027 and cycles average 28 days. Adding 280 days gives a due date of <strong>December 6, 2027</strong>. The shortcut form of Naegele’s rule gets nearly the same answer: add one year, subtract three months and add seven days, which lands on December 8. The two differ by a day or two because months vary in length; this calculator counts the exact 280 days.</p>
<p>With a 32-day cycle, the due date moves four days later to December 10, 2027. On May 10, 2027, 70 days after the last period, that pregnancy with a 28-day cycle would be 10 weeks, 0 days along.</p>`,
    },
    {
      heading: 'Trimesters and term',
      html: `<table><thead><tr><th>Stage</th><th>Weeks</th></tr></thead><tbody>
<tr><td>First trimester</td><td>Through 13 weeks, 6 days</td></tr>
<tr><td>Second trimester</td><td>14 weeks, 0 days through 27 weeks, 6 days</td></tr>
<tr><td>Third trimester</td><td>28 weeks, 0 days to birth</td></tr>
<tr><td>Early term</td><td>37 weeks, 0 days through 38 weeks, 6 days</td></tr>
<tr><td>Full term</td><td>39 weeks, 0 days through 40 weeks, 6 days</td></tr>
<tr><td>Late term</td><td>41 weeks, 0 days through 41 weeks, 6 days</td></tr>
<tr><td>Postterm</td><td>42 weeks, 0 days and beyond</td></tr>
</tbody></table>
<p>These definitions are from ACOG. The table under your result converts them to calendar dates.</p>`,
    },
    {
      heading: 'How accurate is a due date',
      html: `<p>A due date is the middle of a window, not an appointment. Only about 4% to 5% of babies are born on their estimated date. Dating by last period also depends on remembering the date correctly and on ovulating when the rule assumes.</p>
<p>ACOG considers an ultrasound in the first trimester, up to 13 weeks and 6 days, the most accurate way to establish or confirm gestational age. If the ultrasound date and the period date differ by more than a set margin, your clinician will use the ultrasound date. Use this calculator for planning, and rely on your prenatal provider for the official date.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate my due date?', a: 'Add 280 days (40 weeks) to the first day of your last period. A quick version is to add one year, subtract three months and add seven days.' },
    { q: 'How many weeks pregnant am I?', a: 'Count the weeks since the first day of your last period. Gestational age includes roughly two weeks before conception, so at the time of a missed period you are already about 4 weeks pregnant.' },
    { q: 'How is an IVF due date calculated?', a: 'Add 266 days to the transfer date and subtract the embryo’s age. That is 261 days after a day-5 transfer and 263 days after a day-3 transfer.' },
    { q: 'How accurate is a due date from the last period?', a: 'It is an estimate. About 1 in 20 babies is born on the due date. A first-trimester ultrasound is more accurate and may change the date.' },
    { q: 'When does each trimester start?', a: 'The second trimester starts at 14 weeks, 0 days and the third at 28 weeks, 0 days, using ACOG’s definitions.' },
    { q: 'When did I conceive?', a: 'Conception usually happens about two weeks after the first day of the last period in a 28-day cycle, or roughly 266 days before the due date. The <a href="/ovulation-calculator/">ovulation calculator</a> estimates fertile days for a given cycle.' },
  ],
  related: ['ovulation-calculator', 'date-calculator', 'days-until-calculator', 'date-difference-calculator', 'age-calculator', 'bmi-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'ACOG Committee Opinion No. 700: Methods for Estimating the Due Date', url: 'https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2017/05/methods-for-estimating-the-due-date' },
    { label: 'ACOG Committee Opinion No. 579: Definition of Term Pregnancy', url: 'https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2013/11/definition-of-term-pregnancy' },
    { label: 'ACOG: How Your Fetus Grows During Pregnancy (trimester definitions)', url: 'https://www.acog.org/womens-health/faqs/how-your-fetus-grows-during-pregnancy' },
  ],
};
