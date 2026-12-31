import type { CalcLogic, CalcPage } from '../lib/types';
import { num, pct, plural, usd } from '../lib/format';
import data from '../data/us-data.json';

const CPI = data.rates.cpiInflation;

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'amount', label: 'Amount today', type: 'number', default: 1000, min: 0.01, max: 1000000000000, prefix: '$' },
    {
      id: 'rate',
      label: 'Annual inflation rate',
      type: 'number',
      default: CPI.value,
      min: -10,
      max: 100,
      suffix: '%',
      half: true,
      help: `CPI-U rose ${CPI.value}% in the 12 months ending November 2026.`,
    },
    { id: 'years', label: 'Number of years', type: 'number', default: 10, min: 1, max: 100, suffix: 'years', half: true },
  ],
  compute(v) {
    const years = Math.round(v.years);
    const i = v.rate / 100;
    const factor = Math.pow(1 + i, years);
    const future = v.amount * factor;
    const power = v.amount / factor;
    if (!(future < 1e15)) return { error: 'The result is too large to display. Enter a lower rate, a smaller amount or fewer years.' };
    const totalPct = (factor - 1) * 100;
    const lostPct = (1 - 1 / factor) * 100;
    const stepSize = years <= 30 ? 1 : years <= 60 ? 2 : 5;
    const marks: number[] = [];
    for (let y = stepSize; y < years; y += stepSize) marks.push(y);
    marks.push(years);
    const doubling = i > 0 ? Math.log(2) / Math.log(1 + i) : 0;
    const rising = i >= 0;
    return {
      primary: {
        label: `Cost in ${plural(years, 'year')}`,
        value: usd(future),
        n: future,
        fmt: 'usd',
        sub: `What costs ${usd(v.amount)} today, at ${pct(v.rate)} inflation`,
      },
      summary: rising
        ? `At ${pct(v.rate)} inflation, something that costs ${usd(v.amount)} today will cost ${usd(future)} in ${plural(years, 'year')}, and ${usd(v.amount)} held as cash will buy only what ${usd(power)} buys now.`
        : `At ${pct(v.rate)} a year (deflation), something that costs ${usd(v.amount)} today will cost ${usd(future)} in ${plural(years, 'year')}, and ${usd(v.amount)} of cash will buy what ${usd(power)} buys now.`,
      items: [
        { label: `Buying power of ${usd(v.amount)} in ${plural(years, 'year')}`, value: usd(power), hint: 'In today’s dollars', tone: rising && i > 0 ? 'warn' : undefined },
        { label: rising ? 'Buying power lost' : 'Buying power gained', value: pct(Math.abs(lostPct), 1) },
        { label: 'Total price change', value: pct(totalPct, 1), hint: `${pct(v.rate)} a year compounded for ${plural(years, 'year')}` },
        ...(i > 0 ? [{ label: 'Prices double in', value: `${num(doubling, 1)} years`, hint: 'At this rate, held constant' }] : []),
        ...(i > 0 ? [{ label: 'Return needed to keep up', value: pct(v.rate) + ' a year', hint: 'After tax, just to hold buying power steady' }] : []),
      ],
      chart: {
        type: 'line',
        format: 'usd',
        xLabels: ['Today', ...marks.map((y) => `Yr ${y}`)],
        series: [
          { label: 'Future cost', values: [v.amount, ...marks.map((y) => v.amount * Math.pow(1 + i, y))] },
          { label: 'Buying power', values: [v.amount, ...marks.map((y) => v.amount / Math.pow(1 + i, y))] },
        ],
      },
      chartTitle: 'Future cost and buying power',
      table: {
        title: 'Inflation by year',
        columns: ['Year', 'Future cost', 'Buying power', 'Cumulative inflation'],
        rows: marks.map((y) => {
          const f = Math.pow(1 + i, y);
          return [String(y), usd(v.amount * f), usd(v.amount / f), pct((f - 1) * 100, 1)];
        }),
      },
      steps: [
        `Inflation factor = (1 + ${num(i, 5)})^${years} = ${num(factor, 5)}`,
        `Future cost = ${usd(v.amount)} × ${num(factor, 5)} = ${usd(future)}`,
        `Buying power = ${usd(v.amount)} ÷ ${num(factor, 5)} = ${usd(power)}`,
        `Buying power ${rising ? 'lost' : 'gained'} = |1 − 1 ÷ ${num(factor, 5)}| = ${pct(Math.abs(lostPct), 1)}`,
      ],
      notes: ['This projects a constant rate forward. Actual inflation changes every year and differs by category and by region.'],
    };
  },
  whatIf: [
    { label: '2% inflation (Fed target)', change: (v) => ({ ...v, rate: 2 }) },
    { label: '3% inflation', change: (v) => ({ ...v, rate: 3 }) },
    { label: '5% inflation', change: (v) => ({ ...v, rate: 5 }) },
    { label: '10 more years', change: (v) => ({ ...v, years: Math.min(v.years + 10, 100) }) },
  ],
};

export const page: CalcPage = {
  slug: 'inflation-calculator',
  name: 'Inflation Calculator',
  category: 'investing',
  title: 'Inflation Calculator: Future Cost and Buying Power',
  description:
    'See what today’s dollars will cost and be worth in the future at any inflation rate. Shows future cost, purchasing power lost and a year-by-year table.',
  intro: 'Project how inflation changes the cost of something and the buying power of your money over any number of years.',
  aliases: ['purchasing power calculator', 'future cost calculator', 'cost of living increase', 'value of a dollar', 'cpi calculator', 'buying power calculator'],
  formula: 'Future cost = Amount × (1 + i)^n\nBuying power = Amount ÷ (1 + i)^n\n\ni = annual inflation rate as a decimal\nn = number of years',
  sections: [
    {
      heading: 'How to use the inflation calculator',
      html: `<ol>
<li><strong>Amount today.</strong> A price, a salary, a yearly budget or a sum of savings in today’s dollars.</li>
<li><strong>Annual inflation rate.</strong> The yearly rise in prices you want to assume. The default is ${pct(CPI.value)}, the change in the Consumer Price Index for All Urban Consumers (CPI-U) over the 12 months ending November 2026, as published by the Bureau of Labor Statistics. Core CPI, which leaves out food and energy, rose ${pct(CPI.coreCpi)} over the same period.</li>
<li><strong>Number of years.</strong> How far ahead to project.</li>
</ol>
<p>The calculator answers two questions at once: what the same item will cost later, and how much less the same dollars will buy.</p>`,
    },
    {
      heading: 'How the math works',
      html: `<p>Inflation compounds like interest. Each year’s increase applies to prices that have already risen, so the factor is (1 + rate) multiplied by itself once for every year.</p>
<p><strong>Future cost</strong> multiplies today’s amount by that factor. <strong>Buying power</strong> divides by it. They describe the same change from two sides: if prices rise 44%, each dollar buys about 30% less, because 1 ÷ 1.44 = 0.70.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>Something costs $1,000 today and inflation runs at 3.7% a year for 10 years.</p>
<ul>
<li>Inflation factor = 1.037^10 = 1.43809</li>
<li>Future cost = 1,000 × 1.43809 = <strong>$1,438.09</strong></li>
<li>Buying power of $1,000 = 1,000 ÷ 1.43809 = <strong>$695.36</strong></li>
</ul>
<p>Prices are 43.8% higher and cash kept under the mattress has lost 30.5% of its buying power. At the Federal Reserve’s 2% long-run target the same $1,000 item would cost $1,218.99 after 10 years.</p>`,
    },
    {
      heading: 'What different inflation rates do over time',
      html: `<p>Future cost of $1,000 at a constant rate:</p>
<table>
<tr><th>Rate</th><th>10 years</th><th>20 years</th><th>30 years</th></tr>
<tr><td>2%</td><td>$1,219</td><td>$1,486</td><td>$1,811</td></tr>
<tr><td>3%</td><td>$1,344</td><td>$1,806</td><td>$2,427</td></tr>
<tr><td>4%</td><td>$1,480</td><td>$2,191</td><td>$3,243</td></tr>
<tr><td>5%</td><td>$1,629</td><td>$2,653</td><td>$4,322</td></tr>
</table>
<p>This matters most for long plans. A retirement budget set in today’s dollars needs to grow every year, and savings need to earn at least the inflation rate after tax to hold their value. The <a href="/retirement-calculator/">retirement calculator</a> builds inflation into both.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is the current US inflation rate?',
      a: `The Consumer Price Index for All Urban Consumers rose ${pct(CPI.value)} over the 12 months ending November 2026, according to the Bureau of Labor Statistics release of December 10, 2026. Core CPI, excluding food and energy, rose ${pct(CPI.coreCpi)}.`,
    },
    {
      q: 'How do I calculate inflation over several years?',
      a: 'Multiply the amount by (1 + rate) raised to the number of years. At 3% for 5 years the factor is 1.03^5 = 1.1593, so $100 becomes $115.93.',
    },
    {
      q: 'How much will $100,000 be worth in 20 years?',
      a: 'At 3% inflation, $100,000 will buy what about $55,368 buys today. At 2% it is about $67,297, and at 4% about $45,639.',
    },
    {
      q: 'What inflation rate should I use for long-term planning?',
      a: 'The Federal Reserve aims for 2% a year over the long run. Many planners use 2.5% to 3% to leave a margin. Run the plan at more than one rate to see how sensitive it is.',
    },
    {
      q: 'How do I protect savings from inflation?',
      a: 'Money needs to earn at least the inflation rate after tax to keep its buying power. Compare what your account pays with the <a href="/savings-calculator/">savings calculator</a>, and see real, inflation-adjusted growth in the <a href="/investment-calculator/">investment calculator</a>.',
    },
  ],
  related: ['investment-calculator', 'retirement-calculator', 'savings-calculator', 'compound-interest-calculator', 'present-value-calculator', 'pay-raise-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'Bureau of Labor Statistics: Consumer Price Index summary', url: 'https://www.bls.gov/news.release/cpi.nr0.htm' },
    { label: 'Federal Reserve: Why does the Federal Reserve aim for inflation of 2 percent?', url: 'https://www.federalreserve.gov/faqs/economy_14400.htm' },
  ],
};
