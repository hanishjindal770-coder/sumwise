import type { CalcLogic, CalcPage } from '../lib/types';
import { num, usd, usd0 } from '../lib/format';

const L100 = 235.214583; // L/100 km = 235.214583 ÷ MPG (US gallon)
const KMPL = 0.425144; // km/L per MPG

export const calc: CalcLogic = {
  fields: [
    { id: 'miles', label: 'Miles driven', type: 'number', default: 320, min: 0.1, max: 10000000, suffix: 'miles', help: 'Distance since the last fill-up. Subtract the old odometer reading from the new one, or use the trip meter.' },
    { id: 'gallons', label: 'Gas used', type: 'number', default: 11.2, min: 0.01, max: 1000000, suffix: 'gallons', half: true, help: 'Gallons it took to refill the tank.' },
    { id: 'price', label: 'Gas price', type: 'number', default: 3.15, min: 0, max: 100, prefix: '$', suffix: '/ gallon', optional: true, half: true },
    { id: 'annual', label: 'Miles you drive per year', type: 'number', default: 12000, min: 0, max: 1000000, suffix: 'miles', optional: true, help: 'Optional. Used to estimate a year of fuel.' },
  ],
  compute(v) {
    const mpg = v.miles / v.gallons;
    const l100 = L100 / mpg;
    const fill = v.gallons * v.price;
    const perMile = v.price / mpg;
    const yearGal = v.annual / mpg;
    const hasPrice = v.price > 0;
    const hasYear = v.annual > 0;
    const better = mpg + 5;
    return {
      primary: { label: 'Gas mileage', value: `${num(mpg, 1)} MPG`, n: mpg, sub: `${num(l100, 1)} L/100 km` },
      summary: `You drove ${num(v.miles, 1)} miles on ${num(v.gallons, 2)} gallons, which is ${num(mpg, 1)} miles per gallon${hasPrice ? ` and ${num(perMile * 100, 1)} cents a mile in fuel` : ''}.`,
      items: [
        ...(hasPrice
          ? [
              { label: 'Fuel cost per mile', value: `${num(perMile * 100, 1)}¢` },
              { label: 'Cost of this fill-up', value: usd(fill) },
            ]
          : []),
        { label: 'Liters per 100 km', value: num(l100, 2) },
        { label: 'Kilometers per liter', value: num(mpg * KMPL, 2) },
        { label: 'Gallons per 100 miles', value: num(100 / mpg, 2) },
        ...(hasYear ? [{ label: 'Fuel used per year', value: `${num(yearGal, 0)} gal`, hint: `${num(v.annual)} miles a year` }] : []),
        ...(hasYear && hasPrice
          ? [
              { label: 'Fuel cost per year', value: usd0(yearGal * v.price) },
              { label: 'Saved per year with 5 more MPG', value: usd0((v.annual / mpg - v.annual / better) * v.price), hint: `At ${num(better, 1)} MPG`, tone: 'good' as const },
            ]
          : []),
      ],
      table:
        hasYear && hasPrice
          ? {
              title: `Yearly fuel cost for ${num(v.annual)} miles`,
              columns: ['Fuel economy', 'Gallons per year', 'Fuel cost per year'],
              rows: [15, 20, 25, 30, 35, 40, 50].map((m) => [`${m} MPG`, num(v.annual / m, 0), usd0((v.annual / m) * v.price)]),
              note: `At ${usd(v.price)} a gallon.`,
            }
          : undefined,
      steps: [
        `MPG = ${num(v.miles, 1)} miles ÷ ${num(v.gallons, 3)} gallons = ${num(mpg, 2)}`,
        `L/100 km = 235.215 ÷ ${num(mpg, 2)} = ${num(l100, 2)}`,
        ...(hasPrice ? [`Cost per mile = ${usd(v.price)} ÷ ${num(mpg, 2)} MPG = ${usd(perMile, 3)}`] : []),
        ...(hasYear && hasPrice ? [`Yearly fuel = ${num(v.annual)} ÷ ${num(mpg, 2)} = ${num(yearGal, 1)} gallons × ${usd(v.price)} = ${usd0(yearGal * v.price)}`] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'gas-mileage-calculator',
  name: 'Gas Mileage Calculator',
  category: 'everyday',
  title: 'Gas Mileage Calculator: MPG, Cost Per Mile & L/100 km',
  description:
    'Free gas mileage calculator. Enter miles driven and gallons used to get your MPG, fuel cost per mile, liters per 100 km and a yearly fuel cost estimate.',
  intro: 'Enter the miles you drove and the gallons it took to refill the tank. You get your real MPG, the fuel cost per mile and the metric equivalent.',
  aliases: ['mpg calculator', 'miles per gallon calculator', 'fuel economy calculator', 'fuel efficiency calculator', 'l/100km'],
  formula: 'MPG = miles driven ÷ gallons used\nCost per mile = price per gallon ÷ MPG\nL/100 km = 235.215 ÷ MPG',
  sections: [
    {
      heading: 'How to measure your gas mileage',
      html: `<ol>
<li>Fill the tank until the pump clicks off, then reset the trip meter or write down the odometer reading.</li>
<li>Drive as you normally do until you need gas again.</li>
<li>Fill the tank the same way. The gallons on the pump receipt are the gallons you used.</li>
<li>Enter the miles on the trip meter and the gallons from the receipt.</li>
</ol>
<p>One tank can mislead, because pumps shut off at slightly different levels. Averaging three or four fill-ups gives a steadier figure. To do that, add up all the miles and all the gallons and enter the totals.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>You drove 320 miles and the refill took 11.2 gallons at $3.15 a gallon.</p>
<p>MPG = 320 ÷ 11.2 = <strong>28.6</strong>. The fill-up cost 11.2 × $3.15 = $35.28, so each mile cost $3.15 ÷ 28.57 = <strong>11.0 cents</strong> in fuel. In metric terms that is 235.215 ÷ 28.57 = 8.23 liters per 100 km.</p>
<p>At 12,000 miles a year the car uses 420 gallons, or about $1,323 of gas.</p>`,
    },
    {
      heading: 'MPG and L/100 km',
      html: `<p>The United States measures distance per unit of fuel, so a higher number is better. Most other countries measure fuel per unit of distance in liters per 100 kilometers, where a lower number is better. One US gallon is 3.785 liters and one mile is 1.609 km, which gives the conversion constant 235.215.</p>
<table><thead><tr><th>MPG (US)</th><th>L/100 km</th><th>km per liter</th></tr></thead><tbody>
<tr><td>15</td><td>15.7</td><td>6.4</td></tr>
<tr><td>20</td><td>11.8</td><td>8.5</td></tr>
<tr><td>25</td><td>9.4</td><td>10.6</td></tr>
<tr><td>30</td><td>7.8</td><td>12.8</td></tr>
<tr><td>40</td><td>5.9</td><td>17.0</td></tr>
<tr><td>50</td><td>4.7</td><td>21.3</td></tr>
</tbody></table>
<p>British MPG figures use the larger imperial gallon, so a UK rating is about 20% higher than the US rating for the same car.</p>`,
    },
    {
      heading: 'Why your MPG differs from the window sticker',
      html: `<p>EPA ratings come from standardized laboratory tests. Your result depends on how and where you drive. Short trips on a cold engine, high speeds, hard acceleration, roof racks, heavy loads and under-inflated tires all lower fuel economy. A sudden drop in MPG with no change in driving can point to a maintenance problem, so tracking each tank is a cheap early warning.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate miles per gallon?', a: 'Divide the miles driven by the gallons used. 320 miles on 11.2 gallons is 320 ÷ 11.2 = 28.6 MPG.' },
    { q: 'How do I convert MPG to L/100 km?', a: 'Divide 235.215 by the MPG figure. 30 MPG is 235.215 ÷ 30 = 7.84 L/100 km. The same division converts L/100 km back to MPG.' },
    { q: 'How do I calculate fuel cost per mile?', a: 'Divide the price of a gallon by your MPG. At $3.15 a gallon and 28.6 MPG, fuel costs about 11 cents a mile. To price a whole journey, use the <a href="/fuel-cost-calculator/">fuel cost calculator</a>.' },
    { q: 'How much does 5 more MPG save?', a: 'It depends on where you start. Over 12,000 miles at $3.15 a gallon, going from 20 to 25 MPG saves $378 a year, while going from 35 to 40 MPG saves $135.' },
    { q: 'Is the MPG on my dashboard accurate?', a: 'Trip computers estimate fuel use from engine data and can be off by a few percent in either direction. Measuring from fill-up to fill-up is the reliable check.' },
  ],
  related: ['fuel-cost-calculator', 'unit-price-calculator', 'auto-loan-calculator', 'speed-converter', 'volume-converter', 'length-converter'],
  updated: '2026-12-30',
  sources: [{ label: 'FuelEconomy.gov: Why your fuel economy varies (US Department of Energy)', url: 'https://www.fueleconomy.gov/feg/why_differ.shtml' }],
};
