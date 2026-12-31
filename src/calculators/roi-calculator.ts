import type { CalcLogic, CalcPage, ResultItem } from '../lib/types';
import { num, pct, plural, usd } from '../lib/format';

const UNIT: Record<string, { perYear: number; word: string }> = {
  years: { perYear: 1, word: 'year' },
  months: { perYear: 12, word: 'month' },
  days: { perYear: 365, word: 'day' },
};

export const calc: CalcLogic = {
  fields: [
    { id: 'invested', label: 'Amount invested', type: 'number', default: 10000, min: 0.01, max: 1000000000000, prefix: '$', half: true, help: 'Total cost, including fees.' },
    { id: 'returned', label: 'Amount returned', type: 'number', default: 14500, min: 0, max: 1000000000000, prefix: '$', half: true, help: 'Sale proceeds or current value, plus income received.' },
    { id: 'time', label: 'Holding period', type: 'number', default: 3, min: 0, max: 36500, optional: true, half: true, help: 'Optional. Needed for annualized ROI.' },
    {
      id: 'unit',
      label: 'Period in',
      type: 'select',
      segmented: true,
      half: true,
      default: 'years',
      options: [
        { value: 'years', label: 'Years' },
        { value: 'months', label: 'Months' },
        { value: 'days', label: 'Days' },
      ],
    },
  ],
  compute(v) {
    const u = UNIT[v.unit] ?? UNIT.years;
    const years = v.time / u.perYear;
    if (years > 200) return { error: 'Enter a holding period of 200 years or less.' };
    const gain = v.returned - v.invested;
    const roi = (gain / v.invested) * 100;
    const multiple = v.returned / v.invested;
    const hasTime = years > 0;
    // Annualized ROI is the constant yearly rate that turns the amount invested into the amount returned.
    const annual = hasTime ? (Math.pow(multiple, 1 / years) - 1) * 100 : 0;
    // Very short periods can annualize to absurd figures; show them only while they stay readable.
    const showAnnual = hasTime && Number.isFinite(annual) && Math.abs(annual) < 1e6;
    const tone = gain > 0 ? 'good' : gain < 0 ? 'bad' : 'neutral';
    const period = hasTime ? plural(v.time, u.word) : '';

    const items: ResultItem[] = [
      { label: gain >= 0 ? 'Net gain' : 'Net loss', value: usd(Math.abs(gain)), tone },
      { label: 'Return multiple', value: `${num(multiple, 3)}×`, hint: 'Amount returned ÷ amount invested' },
    ];
    if (showAnnual) {
      items.unshift({ label: 'Annualized ROI', value: pct(annual, 2), hint: `Average compound return per year over ${period}`, tone });
      items.push({ label: 'Simple average per year', value: pct(roi / years, 2), hint: 'Total ROI ÷ years. Ignores compounding.' });
    }

    const steps = [
      `Net ${gain >= 0 ? 'gain' : 'loss'} = ${usd(v.returned)} − ${usd(v.invested)} = ${gain < 0 ? '−' : ''}${usd(Math.abs(gain))}`,
      `ROI = net gain ÷ amount invested × 100 = ${gain < 0 ? '−' : ''}${usd(Math.abs(gain))} ÷ ${usd(v.invested)} × 100 = ${pct(roi, 2)}`,
    ];
    if (showAnnual) {
      if (v.unit !== 'years') steps.push(`Years held = ${plural(v.time, u.word)} ÷ ${u.perYear} = ${num(years, 4)}`);
      steps.push(`Annualized ROI = (returned ÷ invested)^(1 ÷ years) − 1 = (${num(multiple, 5)})^(1 ÷ ${num(years, 4)}) − 1 = ${pct(annual, 2)}`);
    }
    const notes: string[] = [];
    if (hasTime && years < 1 && showAnnual) notes.push('The holding period is under a year, so the annualized figure assumes the same result could be repeated all year. Treat it with caution.');
    if (hasTime && !showAnnual) notes.push('The holding period is too short for a meaningful annualized figure.');

    return {
      primary: { label: 'Return on investment (ROI)', value: pct(roi, 2), n: roi, fmt: 'pct', tone, sub: showAnnual ? `${pct(annual, 2)} a year, annualized` : gain >= 0 ? `${usd(gain)} gain` : `${usd(-gain)} loss` },
      summary:
        gain >= 0
          ? `You got back ${usd(v.returned)} on ${usd(v.invested)} invested, a gain of ${usd(gain)} or ${pct(roi, 2)}${showAnnual ? `, which works out to ${pct(annual, 2)} a year over ${period}` : ''}.`
          : `You got back ${usd(v.returned)} on ${usd(v.invested)} invested, a loss of ${usd(-gain)} or ${pct(Math.abs(roi), 2)}${showAnnual ? `, which works out to ${pct(annual, 2)} a year over ${period}` : ''}.`,
      items,
      chart: {
        type: 'bars',
        format: 'usd',
        bars: [
          { label: 'Invested', value: v.invested },
          { label: 'Returned', value: v.returned },
          { label: gain >= 0 ? 'Gain' : 'Loss', value: Math.abs(gain), display: (gain < 0 ? '−' : '') + usd(Math.abs(gain)) },
        ],
      },
      chartTitle: 'Invested vs. returned',
      steps,
      notes: notes.length ? notes : undefined,
    };
  },
  whatIf: [
    { label: 'Returned 10% more', change: (v) => ({ ...v, returned: v.returned * 1.1 }) },
    { label: 'Returned 10% less', change: (v) => ({ ...v, returned: v.returned * 0.9 }) },
    { label: '$500 more in costs', change: (v) => ({ ...v, invested: v.invested + 500 }) },
  ],
};

export const page: CalcPage = {
  slug: 'roi-calculator',
  name: 'ROI Calculator',
  category: 'investing',
  title: 'ROI Calculator: Return on Investment & Annualized ROI',
  description:
    'Calculate return on investment from the amount invested and the amount returned. Add the holding period to get annualized ROI, so you can compare investments fairly.',
  intro: 'Work out the percentage return on any investment, and the annualized return when you enter how long you held it.',
  aliases: ['return on investment', 'annualized return calculator', 'cagr calculator', 'rate of return calculator', 'investment return', 'roi formula'],
  formula:
    'ROI = (Amount returned − Amount invested) ÷ Amount invested × 100\n\nAnnualized ROI = ((Amount returned ÷ Amount invested)^(1 ÷ years) − 1) × 100\n\nyears = months ÷ 12, or days ÷ 365',
  sections: [
    {
      heading: 'How to calculate ROI',
      html: `<p>Return on investment compares what you gained with what you put in.</p>
<ol>
<li><strong>Amount invested.</strong> Everything it cost you: the purchase price plus commissions, fees, closing costs or improvements.</li>
<li><strong>Amount returned.</strong> Everything you got back: sale proceeds or current value, plus dividends, interest or rent received, minus selling costs.</li>
<li><strong>Holding period.</strong> Optional. With it, the calculator also gives the annualized ROI.</li>
</ol>
<p>Subtract the amount invested from the amount returned to get the net gain. Divide the gain by the amount invested and multiply by 100.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You invest $10,000 and three years later your position is worth $14,500.</p>
<ul>
<li>Net gain = 14,500 − 10,000 = $4,500</li>
<li>ROI = 4,500 ÷ 10,000 × 100 = <strong>45%</strong></li>
<li>Annualized ROI = (14,500 ÷ 10,000)^(1 ÷ 3) − 1 = 1.45^0.3333 − 1 = <strong>13.19% a year</strong></li>
</ul>
<p>The annualized figure is lower than 45% ÷ 3 = 15% because it allows for compounding: 13.19% earned three years in a row, each year building on the last, produces the same 45% total.</p>`,
    },
    {
      heading: 'Why annualized ROI matters',
      html: `<p>Plain ROI ignores time. A 45% return is excellent over three years and poor over twenty. Annualized ROI converts any result into an equivalent yearly rate, so investments held for different lengths of time can be compared.</p>
<table>
<tr><th>Total ROI of 45% earned over</th><th>Annualized ROI</th></tr>
<tr><td>1 year</td><td>45.00%</td></tr>
<tr><td>3 years</td><td>13.19%</td></tr>
<tr><td>5 years</td><td>7.71%</td></tr>
<tr><td>10 years</td><td>3.79%</td></tr>
<tr><td>20 years</td><td>1.88%</td></tr>
</table>
<p>Annualized ROI is the same calculation as compound annual growth rate (CAGR). It assumes one amount in at the start and one amount out at the end. If you added or withdrew money along the way, it is only an approximation.</p>`,
    },
    {
      heading: 'Limits of ROI',
      html: `<ul>
<li><strong>It says nothing about risk.</strong> Two investments with the same ROI can carry very different chances of loss.</li>
<li><strong>It depends on what you count.</strong> Leaving out fees, taxes or your own time inflates the figure. Decide what is included and apply it the same way to each option.</li>
<li><strong>It ignores inflation.</strong> A 3% annualized return in a year of 3% inflation leaves buying power unchanged. See the <a href="/inflation-calculator/">inflation calculator</a>.</li>
<li><strong>Short periods exaggerate.</strong> Annualizing a gain made in a few weeks assumes it could be repeated all year, which is rarely true.</li>
</ul>`,
    },
  ],
  faqs: [
    {
      q: 'What is the formula for ROI?',
      a: 'ROI = (amount returned − amount invested) ÷ amount invested × 100. If you invest $2,000 and get back $2,600, ROI is 600 ÷ 2,000 × 100 = 30%.',
    },
    {
      q: 'What is a good ROI?',
      a: 'It depends on the risk and the time involved, so compare annualized ROI against alternatives with similar risk, such as the yield on an insured savings account or the long-run return of a broad stock index fund. A higher ROI usually comes with a higher chance of loss.',
    },
    {
      q: 'What is the difference between ROI and annualized ROI?',
      a: 'ROI is the total percentage gain over the whole holding period. Annualized ROI is the yearly compound rate that would produce that total. A 50% ROI over 5 years is 8.45% annualized.',
    },
    {
      q: 'Can ROI be negative?',
      a: 'Yes. If you get back less than you invested, ROI is negative. Investing $5,000 and getting back $4,000 is an ROI of −20%. The lowest possible value is −100%, a total loss.',
    },
    {
      q: 'How do I calculate ROI on a rental property?',
      a: 'Add the purchase price, closing costs and repairs for the amount invested. For the amount returned, use the sale price or current value minus selling costs, plus rent collected, minus operating expenses and mortgage interest paid. Then apply the same formula.',
    },
  ],
  related: ['investment-calculator', 'compound-interest-calculator', 'percentage-change-calculator', 'margin-calculator', 'capital-gains-tax-calculator', 'dividend-calculator'],
  updated: '2026-12-30',
};
