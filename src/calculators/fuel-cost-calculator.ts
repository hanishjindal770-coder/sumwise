import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural, usd } from '../lib/format';

export const calc: CalcLogic = {
  lowerIsBetter: true,
  fields: [
    { id: 'distance', label: 'Trip distance', type: 'number', default: 300, min: 0.1, max: 100000, suffix: 'miles', help: 'One-way distance.' },
    {
      id: 'trip',
      label: 'Trip type',
      type: 'select',
      segmented: true,
      default: 'one',
      options: [
        { value: 'one', label: 'One way' },
        { value: 'round', label: 'Round trip' },
      ],
    },
    { id: 'mpg', label: 'Fuel economy', type: 'number', default: 27, min: 1, max: 300, suffix: 'MPG', half: true },
    { id: 'price', label: 'Gas price', type: 'number', default: 3.15, min: 0.01, max: 100, prefix: '$', suffix: '/ gallon', half: true },
    { id: 'people', label: 'Split between', type: 'number', default: 1, min: 1, max: 100, suffix: 'people', help: 'Driver plus any passengers sharing the cost.' },
  ],
  compute(v) {
    const people = Math.max(1, Math.round(v.people));
    const miles = v.trip === 'round' ? v.distance * 2 : v.distance;
    const gallons = miles / v.mpg;
    const cost = gallons * v.price;
    const perMile = v.price / v.mpg;
    const split = people > 1;
    return {
      primary: {
        label: split ? 'Fuel cost per person' : 'Trip fuel cost',
        value: usd(cost / people),
        n: cost / people,
        fmt: 'usd',
        sub: split ? `${usd(cost)} total, split ${people} ways` : `${num(gallons, 2)} gallons for ${num(miles, 1)} miles`,
      },
      summary: `Driving ${num(miles, 1)} miles at ${num(v.mpg, 1)} MPG burns ${num(gallons, 2)} gallons, which costs ${usd(cost)} at ${usd(v.price)} a gallon.`,
      items: [
        ...(split ? [{ label: 'Total fuel cost', value: usd(cost) }] : []),
        { label: 'Fuel needed', value: `${num(gallons, 2)} gal` },
        { label: 'Cost per mile', value: `${num(perMile * 100, 1)}¢`, hint: 'Fuel only' },
        { label: 'Total distance', value: `${num(miles, 1)} mi`, hint: v.trip === 'round' ? `${num(v.distance, 1)} miles each way` : 'One way' },
        ...(v.trip === 'one' ? [{ label: 'Round trip would cost', value: usd(cost * 2) }] : []),
      ],
      table: {
        title: `Cost of this ${num(miles, 1)}-mile trip by fuel economy`,
        columns: ['Fuel economy', 'Gallons', 'Fuel cost', ...(split ? ['Per person'] : [])],
        rows: [15, 20, 25, 30, 35, 40, 50].map((m) => {
          const c = (miles / m) * v.price;
          return [`${m} MPG`, num(miles / m, 1), usd(c), ...(split ? [usd(c / people)] : [])];
        }),
        note: `At ${usd(v.price)} a gallon.`,
      },
      steps: [
        ...(v.trip === 'round' ? [`Total distance = ${num(v.distance, 1)} × 2 = ${num(miles, 1)} miles`] : []),
        `Gallons = ${num(miles, 1)} miles ÷ ${num(v.mpg, 1)} MPG = ${num(gallons, 2)}`,
        `Cost = ${num(gallons, 2)} gallons × ${usd(v.price)} = ${usd(cost)}`,
        ...(split ? [`Per person = ${usd(cost)} ÷ ${plural(people, 'person', 'people')} = ${usd(cost / people)}`] : []),
      ],
    };
  },
  whatIf: [
    { label: 'Gas $0.50 more per gallon', change: (v) => ({ ...v, price: v.price + 0.5 }) },
    { label: 'A 35 MPG car', change: (v) => ({ ...v, mpg: 35 }) },
    { label: 'A 20 MPG truck or SUV', change: (v) => ({ ...v, mpg: 20 }) },
    { label: 'One more person sharing', change: (v) => ({ ...v, people: v.people + 1 }) },
  ],
};

export const page: CalcPage = {
  slug: 'fuel-cost-calculator',
  name: 'Fuel Cost Calculator',
  category: 'everyday',
  title: 'Fuel Cost Calculator: Gas Cost for Any Road Trip',
  description:
    'Free fuel cost calculator. Enter trip distance, MPG and gas price to get the gas cost of a drive, one way or round trip, and each passenger’s share.',
  intro: 'Enter the distance, your vehicle’s MPG and the price of gas to see what a trip costs in fuel and how to split it between passengers.',
  aliases: ['gas cost calculator', 'trip cost calculator', 'gas calculator', 'road trip gas calculator', 'fuel calculator', 'gas trip calculator'],
  formula: 'Fuel cost = distance ÷ MPG × price per gallon',
  sections: [
    {
      heading: 'How to use the fuel cost calculator',
      html: `<ol>
<li><strong>Distance.</strong> Enter the one-way mileage from a maps app, then choose one way or round trip.</li>
<li><strong>Fuel economy.</strong> Use the MPG your car really gets. The trip computer shows it, or you can measure it with the <a href="/gas-mileage-calculator/">gas mileage calculator</a>. For a trip that is mostly interstate, the EPA highway rating is a fair starting point.</li>
<li><strong>Gas price.</strong> The default is only a placeholder. Replace it with the price at the pump where you will fill up. Prices differ by more than a dollar a gallon between states.</li>
<li><strong>Split.</strong> Enter the number of people sharing the cost to get each person’s share.</li>
</ol>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 300-mile drive in a car that gets 27 MPG, with gas at $3.15 a gallon:</p>
<p>Gallons = 300 ÷ 27 = 11.11. Cost = 11.11 × $3.15 = <strong>$35.00</strong>. That is 11.7 cents a mile. The round trip costs $70.00, and three people sharing it would pay $23.33 each.</p>`,
    },
    {
      heading: 'Fuel cost per mile',
      html: `<p>Dividing the gas price by MPG gives the fuel cost of each mile. The table uses $3.15 a gallon. Because cost depends on gallons per mile, each extra MPG saves less than the one before it: going from 15 to 20 MPG saves more per mile than going from 30 to 50.</p>
<table><thead><tr><th>Fuel economy</th><th>Cost per mile</th><th>Cost per 100 miles</th></tr></thead><tbody>
<tr><td>15 MPG</td><td>21.0¢</td><td>$21.00</td></tr>
<tr><td>20 MPG</td><td>15.8¢</td><td>$15.75</td></tr>
<tr><td>25 MPG</td><td>12.6¢</td><td>$12.60</td></tr>
<tr><td>30 MPG</td><td>10.5¢</td><td>$10.50</td></tr>
<tr><td>40 MPG</td><td>7.9¢</td><td>$7.88</td></tr>
<tr><td>50 MPG</td><td>6.3¢</td><td>$6.30</td></tr>
</tbody></table>`,
    },
    {
      heading: 'What changes real-world fuel use',
      html: `<ul>
<li><strong>Speed.</strong> Fuel economy usually falls quickly above 50 mph, according to the US Department of Energy.</li>
<li><strong>Load and drag.</strong> A roof box, a trailer or a fully loaded car uses more fuel than the rating suggests.</li>
<li><strong>Terrain and traffic.</strong> Mountain grades and stop-and-go driving raise consumption.</li>
<li><strong>Weather.</strong> Cold temperatures and heavy air-conditioning use both lower MPG.</li>
</ul>
<p>Fuel is only part of the cost of driving. Tires, maintenance and depreciation are extra. For business mileage the IRS publishes a standard rate per mile that covers all of them.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate gas cost for a trip?', a: 'Divide the distance by your MPG to get gallons, then multiply by the price per gallon. A 300-mile trip at 27 MPG and $3.15 a gallon costs 300 ÷ 27 × 3.15 = $35.00.' },
    { q: 'How much gas does a 500-mile trip use?', a: 'Divide 500 by your fuel economy. At 25 MPG that is 20 gallons, and at 35 MPG it is about 14.3 gallons.' },
    { q: 'How should passengers split gas money?', a: 'The simplest fair split is the total fuel cost divided by everyone in the car, driver included. Some groups leave the driver out to cover wear on the car, which you can do by entering one fewer person.' },
    { q: 'How much does it cost to drive one mile?', a: 'For fuel alone, divide the gas price by your MPG. At $3.15 a gallon and 27 MPG it is about 11.7 cents a mile.' },
    { q: 'Should I use city or highway MPG?', a: 'Use highway MPG for a long interstate trip and combined MPG for mixed driving. Your own measured figure is better than either rating.' },
  ],
  related: ['gas-mileage-calculator', 'tip-calculator', 'unit-price-calculator', 'auto-loan-calculator', 'speed-converter', 'length-converter'],
  updated: '2026-12-30',
  sources: [
    { label: 'FuelEconomy.gov: Driving more efficiently (US Department of Energy)', url: 'https://www.fueleconomy.gov/feg/driveHabits.jsp' },
    { label: 'AAA: National average gas prices', url: 'https://gasprices.aaa.com/' },
  ],
};
