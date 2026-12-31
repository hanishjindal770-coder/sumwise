import type { CalcLogic, CalcPage, Tone, Values } from '../lib/types';
import { num, pct, usd, usd0 } from '../lib/format';
import data from '../data/us-data.json';

const INFLATION = data.rates.cpiInflation.value;
const WEEKS = 52;

/** The raise as a percentage, whichever way it was entered. */
const raisePct = (v: Values): number => (v.type === 'new' ? (v.newpay / v.pay - 1) * 100 : v.raise);
const withRaise = (v: Values, p: number): Values => ({ ...v, type: 'pct', raise: p });

export const calc: CalcLogic = {
  fields: [
    { id: 'pay', label: 'Current pay', type: 'number', default: 60000, min: 0.01, max: 1000000000, prefix: '$', half: true },
    {
      id: 'per',
      label: 'Paid',
      type: 'select',
      segmented: true,
      half: true,
      default: 'annual',
      options: [
        { value: 'annual', label: 'Per year' },
        { value: 'hourly', label: 'Per hour' },
      ],
    },
    {
      id: 'type',
      label: 'Enter the raise as',
      type: 'select',
      segmented: true,
      default: 'pct',
      options: [
        { value: 'pct', label: 'A percentage' },
        { value: 'new', label: 'A new pay amount' },
      ],
    },
    { id: 'raise', label: 'Raise', type: 'number', default: 4, min: -99, max: 1000, suffix: '%', showIf: { type: 'pct' } },
    { id: 'newpay', label: 'New pay', type: 'number', default: 62400, min: 0.01, max: 1000000000, prefix: '$', showIf: { type: 'new' }, help: 'In the same terms as your current pay (per year or per hour).' },
    { id: 'hours', label: 'Hours per week', type: 'number', default: 40, min: 1, max: 168, half: true },
    { id: 'inflation', label: 'Inflation over the same period', type: 'number', default: INFLATION, min: -20, max: 100, suffix: '%', optional: true, half: true, help: 'Change in consumer prices since your last raise.' },
  ],
  compute(v) {
    const yearHours = v.hours * WEEKS;
    const hourlyIn = v.per === 'hourly';
    const oldAnnual = hourlyIn ? v.pay * yearHours : v.pay;
    const r = raisePct(v);
    const newAnnual = oldAnnual * (1 + r / 100);
    const diff = newAnnual - oldAnnual;
    const real = ((1 + r / 100) / (1 + v.inflation / 100) - 1) * 100;
    const realDollars = newAnnual / (1 + v.inflation / 100) - oldAnnual;
    const keepUp = oldAnnual * (1 + v.inflation / 100);
    const cut = diff < 0;
    const hasInfl = v.inflation !== 0;
    const tone: Tone = real > 0.005 ? 'good' : real < -0.005 ? 'bad' : 'neutral';
    const signed = (x: number, f: (n: number) => string) => (x >= 0 ? '+' : '−') + f(Math.abs(x));
    const periods: [string, number][] = [
      ['Annual', 1],
      ['Monthly', 12],
      ['Every two weeks', 26],
      ['Weekly', WEEKS],
      ['Hourly', yearHours],
    ];
    return {
      primary: {
        label: 'New annual pay',
        value: usd0(newAnnual),
        n: newAnnual,
        fmt: 'usd0',
        sub: `${signed(diff, usd0)} a year (${signed(r, (x) => pct(x, 2))})`,
        tone: cut ? 'bad' : undefined,
      },
      summary: hasInfl
        ? `A ${pct(Math.abs(r), 2)} ${cut ? 'pay cut' : 'raise'} takes you from ${usd0(oldAnnual)} to ${usd0(newAnnual)} a year. After ${pct(v.inflation, 2)} inflation, your buying power changes by ${signed(real, (x) => pct(x, 2))}.`
        : `A ${pct(Math.abs(r), 2)} ${cut ? 'pay cut' : 'raise'} takes you from ${usd0(oldAnnual)} to ${usd0(newAnnual)} a year, a change of ${signed(diff, usd0)}.`,
      items: [
        { label: cut ? 'Pay change per year' : 'Raise amount per year', value: signed(diff, usd0), hint: signed(r, (x) => pct(x, 2)) },
        { label: 'New monthly pay', value: usd(newAnnual / 12), hint: `${signed(diff / 12, usd)} a month` },
        { label: 'New pay every two weeks', value: usd(newAnnual / 26), hint: `${signed(diff / 26, usd)} per paycheck` },
        { label: 'New hourly rate', value: usd(newAnnual / yearHours), hint: `${signed(diff / yearHours, usd)} an hour` },
        ...(hasInfl
          ? [
              { label: 'Real raise after inflation', value: signed(real, (x) => pct(x, 2)), tone, hint: `${signed(realDollars, usd0)} a year in today’s buying power` },
              { label: 'Pay needed to keep up with inflation', value: usd0(keepUp), hint: `A ${pct(v.inflation, 2)} raise` },
            ]
          : []),
      ],
      chart: {
        type: 'bars',
        format: 'usd0',
        bars: [
          { label: 'Current pay', value: oldAnnual },
          { label: 'New pay', value: newAnnual },
          ...(hasInfl ? [{ label: 'Needed to match inflation', value: keepUp }] : []),
        ],
      },
      chartTitle: 'Annual pay',
      table: {
        title: 'Before and after the raise',
        columns: ['Pay period', 'Current', 'New', 'Change'],
        rows: periods.map(([label, div]) => [label, usd(oldAnnual / div), usd(newAnnual / div), signed(diff / div, usd)]),
        note: `Gross pay at ${num(v.hours)} hours a week, 52 weeks a year.`,
      },
      steps: [
        ...(hourlyIn ? [`Current annual pay = ${usd(v.pay)} × ${num(v.hours)} hours × 52 weeks = ${usd0(oldAnnual)}`] : []),
        ...(v.type === 'new' ? [`Raise = (${usd(v.newpay)} − ${usd(v.pay)}) ÷ ${usd(v.pay)} × 100 = ${pct(r, 2)}`] : []),
        `New annual pay = ${usd0(oldAnnual)} × ${num(1 + r / 100, 6)} = ${usd0(newAnnual)}`,
        `Change = ${usd0(newAnnual)} − ${usd0(oldAnnual)} = ${signed(diff, usd0)} a year`,
        ...(hasInfl ? [`Real raise = ${num(1 + r / 100, 6)} ÷ ${num(1 + v.inflation / 100, 6)} − 1 = ${signed(real, (x) => pct(x, 2))}`] : []),
      ],
      notes: [cut ? 'Gross pay, before taxes and deductions.' : 'Gross pay, before taxes and deductions. Take-home pay rises by less than the raise, because the extra income is taxed at your marginal rate.'],
    };
  },
  whatIf: [
    { label: 'A raise equal to inflation', change: (v) => withRaise(v, v.inflation) },
    { label: '3% raise', change: (v) => withRaise(v, 3) },
    { label: '5% raise', change: (v) => withRaise(v, 5) },
    { label: '10% raise', change: (v) => withRaise(v, 10) },
  ],
};

export const page: CalcPage = {
  slug: 'pay-raise-calculator',
  name: 'Pay Raise Calculator',
  category: 'tax-pay',
  title: 'Pay Raise Calculator: New Salary & Real Raise',
  description:
    'Free pay raise calculator. Enter your pay and a raise percent or new salary to see new annual, monthly, biweekly and hourly pay and the raise after inflation.',
  intro: 'Enter your current pay and the raise, as a percentage or a new amount. You get your new pay for every period and what the raise is worth after inflation.',
  aliases: ['raise calculator', 'salary increase calculator', 'pay increase calculator', 'percent raise calculator', 'salary raise', 'cost of living raise'],
  formula: 'New pay = current pay × (1 + raise % ÷ 100)\nRaise % = (new pay − current pay) ÷ current pay × 100\nReal raise % = ((1 + raise) ÷ (1 + inflation) − 1) × 100',
  sections: [
    {
      heading: 'How to use the pay raise calculator',
      html: `<ol>
<li><strong>Current pay.</strong> Enter your annual salary or your hourly rate and pick which one it is.</li>
<li><strong>The raise.</strong> Enter a percentage, or switch to <em>A new pay amount</em> and type the new salary or hourly rate from your offer. The calculator works out the other figure.</li>
<li><strong>Hours per week.</strong> Used to convert between hourly and annual pay.</li>
<li><strong>Inflation.</strong> The box is filled with the most recent 12-month change in the Consumer Price Index. Replace it with the inflation over the period since your last raise, or set it to 0 to leave inflation out.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You earn $60,000 a year and receive a 4% raise.</p>
<p>New salary = $60,000 × 1.04 = <strong>$62,400</strong>, which is $2,400 more a year.</p>
<table><thead><tr><th>Pay period</th><th>Before</th><th>After</th><th>Change</th></tr></thead><tbody>
<tr><td>Monthly</td><td>$5,000.00</td><td>$5,200.00</td><td>+$200.00</td></tr>
<tr><td>Every two weeks</td><td>$2,307.69</td><td>$2,400.00</td><td>+$92.31</td></tr>
<tr><td>Hourly (40 hours a week)</td><td>$28.85</td><td>$30.00</td><td>+$1.15</td></tr>
</tbody></table>
<p>These are gross amounts. The increase in your take-home pay is smaller because the extra income is taxed at your highest bracket plus payroll taxes. The <a href="/paycheck-calculator/">paycheck calculator</a> shows the after-tax difference.</p>`,
    },
    {
      heading: 'Your raise after inflation',
      html: `<p>A raise only makes you better off if it is larger than the rise in prices. The <strong>real raise</strong> strips inflation out:</p>
<p>Real raise = (1 + raise) ÷ (1 + inflation) − 1</p>
<p>With a 4% raise and 3.7% inflation, that is 1.04 ÷ 1.037 − 1 = <strong>0.29%</strong>. The $62,400 buys what about $60,174 bought a year earlier, so the gain in buying power is roughly $174, not $2,400. A raise below the inflation rate is a pay cut in real terms. In this example you would have needed $62,220 just to stay even.</p>
<p>Subtracting inflation from the raise (4 − 3.7 = 0.3) gives nearly the same answer when both numbers are small. The <a href="/inflation-calculator/">inflation calculator</a> covers longer periods.</p>`,
    },
    {
      heading: 'Putting a raise in context',
      html: `<ul>
<li><strong>Raises compound.</strong> Next year’s percentage is applied to this year’s higher pay. Three 4% raises in a row lift pay by 12.5%, not 12%.</li>
<li><strong>A percentage and a dollar amount can tell different stories.</strong> A $2,000 raise is 5% of a $40,000 salary and 2% of a $100,000 salary.</li>
<li><strong>A raise is not a bonus.</strong> A raise repeats every year and becomes the base for future raises. A one-time bonus of the same size does not.</li>
<li><strong>Count the whole package.</strong> A higher salary with a smaller retirement match or costlier health insurance can leave you behind.</li>
</ul>
<p>The federal minimum wage has been $7.25 an hour since 2009, so workers paid at that rate have had no raise from federal law in that time. Many states index their own minimums to inflation.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate a pay raise percentage?', a: 'Subtract your old pay from your new pay, divide by the old pay and multiply by 100. Going from $60,000 to $62,400 is 2,400 ÷ 60,000 = 4%.' },
    { q: 'How much is a 3% raise?', a: 'Multiply your pay by 0.03. On a $50,000 salary a 3% raise is $1,500 a year, or about $57.69 per biweekly paycheck before taxes.' },
    { q: 'How much is a 5% raise on $20 an hour?', a: 'It is $1.00 an hour, bringing the rate to $21.00. At 40 hours a week that adds $2,080 a year before taxes.' },
    { q: 'What is a real raise?', a: 'It is your raise after removing inflation. A 4% raise with 3.7% inflation is a real raise of about 0.29%, because prices rose almost as fast as your pay.' },
    { q: 'Is a raise that matches inflation really a raise?', a: 'It keeps your buying power the same. You can afford what you could before, but no more. Any raise below the inflation rate leaves you able to buy less.' },
    { q: 'Will a raise push me into a higher tax bracket and lower my pay?', a: 'No. Only the income above a bracket threshold is taxed at the higher rate, so moving into a higher bracket never makes your after-tax pay smaller. The <a href="/income-tax-calculator/">income tax calculator</a> shows how brackets apply.' },
  ],
  related: ['salary-calculator', 'paycheck-calculator', 'inflation-calculator', 'percentage-change-calculator', 'hourly-to-salary-calculator', 'salary-to-hourly-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'US Bureau of Labor Statistics: Consumer Price Index', url: 'https://www.bls.gov/cpi/' },
    { label: 'US Department of Labor: Minimum wage', url: 'https://www.dol.gov/agencies/whd/minimum-wage' },
  ],
};
