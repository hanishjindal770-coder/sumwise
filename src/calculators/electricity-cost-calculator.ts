import type { CalcLogic, CalcPage, Values } from '../lib/types';
import { num, usd } from '../lib/format';

const DAYS_PER_YEAR = 365;

export const calc: CalcLogic = {
  fields: [
    {
      id: 'mode',
      label: 'Calculate for',
      type: 'select',
      segmented: true,
      default: 'one',
      options: [
        { value: 'one', label: 'One appliance' },
        { value: 'many', label: 'Several appliances' },
      ],
    },
    { id: 'watts', label: 'Power', type: 'number', default: 1500, min: 0.1, max: 1000000, suffix: 'watts', half: true, showIf: { mode: 'one' }, help: 'On the nameplate or label. Amps × volts = watts.' },
    { id: 'hours', label: 'Hours used per day', type: 'number', default: 4, min: 0, max: 24, suffix: 'hours', half: true, showIf: { mode: 'one' } },
    {
      id: 'appliances',
      label: 'Appliances',
      type: 'rows',
      addLabel: 'Add appliance',
      maxRows: 30,
      showIf: { mode: 'many' },
      help: 'For appliances that cycle on and off, such as a refrigerator, enter the hours the compressor actually runs.',
      columns: [
        { id: 'name', label: 'Appliance (optional)', type: 'text', default: '', placeholder: 'Appliance' },
        { id: 'watts', label: 'Watts', type: 'number', default: 100, min: 0, max: 1000000 },
        { id: 'hours', label: 'Hours per day', type: 'number', default: 1, min: 0, max: 24 },
        { id: 'qty', label: 'Quantity', type: 'number', default: 1, min: 0, max: 1000 },
      ],
      default: [
        { name: 'Refrigerator', watts: 150, hours: 8, qty: 1 },
        { name: 'Television', watts: 100, hours: 4, qty: 1 },
        { name: 'LED bulbs', watts: 10, hours: 5, qty: 10 },
        { name: 'Space heater', watts: 1500, hours: 4, qty: 1 },
      ],
    },
    { id: 'rate', label: 'Electricity rate', type: 'number', default: 17.5, min: 0.1, max: 500, suffix: '¢ per kWh', help: 'On your bill. The US residential average is roughly 17 to 18 cents; states range from about 11 to over 40.' },
  ],
  compute(v) {
    const rate = v.rate / 100; // dollars per kWh
    const many = v.mode === 'many';
    const rows = many
      ? (v.appliances as Values[]).map((r, i) => ({ name: (r.name as string) || `Appliance ${i + 1}`, watts: r.watts as number, hours: r.hours as number, qty: r.qty as number })).filter((r) => r.watts * r.hours * r.qty > 0)
      : [{ name: 'Appliance', watts: v.watts as number, hours: v.hours as number, qty: 1 }];
    const withKwh = rows.map((r) => ({ ...r, kwh: (r.watts * r.hours * r.qty) / 1000 }));
    const kwhDay = withKwh.reduce((s, r) => s + r.kwh, 0);
    if (!kwhDay) return { error: many ? 'Add at least one appliance with watts, hours and quantity greater than zero.' : 'Enter hours per day greater than zero.' };
    const day = kwhDay * rate;
    const year = day * DAYS_PER_YEAR;
    const month = year / 12;
    const kwhYear = kwhDay * DAYS_PER_YEAR;
    const sorted = [...withKwh].sort((a, b) => b.kwh - a.kwh);
    return {
      primary: { label: 'Cost per month', value: usd(month), n: month, fmt: 'usd', sub: `${num(kwhYear / 12, 1)} kWh per month` },
      summary: many
        ? `These ${rows.length === 1 ? 'appliance uses' : `${rows.length} appliances use`} ${num(kwhDay, 2)} kWh a day, which costs ${usd(month)} a month at ${num(v.rate, 2)}¢ per kWh. ${sorted[0].name} is the largest share at ${num((sorted[0].kwh / kwhDay) * 100, 0)}%.`
        : `Running ${num(v.watts, 1)} watts for ${num(v.hours, 2)} hours a day uses ${num(kwhDay, 2)} kWh and costs ${usd(day)} a day at ${num(v.rate, 2)}¢ per kWh.`,
      items: [
        { label: 'Cost per day', value: usd(day), hint: `${num(kwhDay, 2)} kWh` },
        { label: 'Cost per year', value: usd(year), hint: `${num(kwhYear, 0)} kWh` },
        { label: 'Cost per hour of use', value: many ? usd(day / 24, 3) : usd((v.watts / 1000) * rate, 3), hint: many ? 'Averaged over 24 hours' : `${num(v.watts / 1000, 3)} kW × ${num(v.rate, 2)}¢` },
        { label: 'Energy per month', value: `${num(kwhYear / 12, 1)} kWh`, hint: 'Year ÷ 12' },
      ],
      ...(many && withKwh.length > 1
        ? {
            chart: { type: 'bars' as const, format: 'usd' as const, bars: sorted.map((r) => ({ label: r.name, value: (r.kwh * rate * DAYS_PER_YEAR) / 12, display: usd((r.kwh * rate * DAYS_PER_YEAR) / 12) })) },
            chartTitle: 'Cost per month by appliance',
            table: {
              title: 'Cost by appliance',
              columns: ['Appliance', 'kWh per day', 'Per month', 'Per year'],
              rows: sorted.map((r) => [r.name, num(r.kwh, 2), usd((r.kwh * rate * DAYS_PER_YEAR) / 12), usd(r.kwh * rate * DAYS_PER_YEAR)]),
            },
          }
        : {}),
      steps: [
        ...(many
          ? [...withKwh.slice(0, 8).map((r) => `${r.name}: ${num(r.watts, 1)} W × ${num(r.hours, 2)} h${r.qty !== 1 ? ` × ${num(r.qty)}` : ''} ÷ 1,000 = ${num(r.kwh, 3)} kWh per day`), `Total = ${num(kwhDay, 3)} kWh per day`]
          : [`Energy = ${num(v.watts, 1)} W × ${num(v.hours, 2)} h ÷ 1,000 = ${num(kwhDay, 3)} kWh per day`]),
        `Cost per day = ${num(kwhDay, 3)} kWh × $${num(rate, 4)} = ${usd(day)}`,
        `Cost per year = ${usd(day)} × 365 = ${usd(year)}`,
        `Cost per month = ${usd(year)} ÷ 12 = ${usd(month)}`,
      ],
    };
  },
  whatIf: [
    { label: 'Rate of 12¢ per kWh', change: (v) => ({ ...v, rate: 12 }) },
    { label: 'Rate of 30¢ per kWh', change: (v) => ({ ...v, rate: 30 }) },
    { label: 'Rate 10% higher', change: (v) => ({ ...v, rate: v.rate * 1.1 }) },
  ],
  lowerIsBetter: true,
};

export const page: CalcPage = {
  slug: 'electricity-cost-calculator',
  name: 'Electricity Cost Calculator',
  category: 'home-diy',
  title: 'Electricity Cost Calculator: Appliance kWh & Cost',
  description:
    'Free electricity cost calculator. Enter watts, hours per day and your rate per kWh to see what an appliance costs to run per day, month and year.',
  intro: 'Enter the wattage, the hours of use per day and your electricity rate to see what an appliance costs to run. Switch to several appliances to total a whole list.',
  aliases: ['kwh calculator', 'appliance energy cost', 'power consumption calculator', 'energy cost calculator', 'electric bill calculator', 'watts to kwh', 'cost to run'],
  formula: 'kWh per day  = watts × hours per day ÷ 1,000\nCost per day = kWh per day × rate ($ per kWh)\nCost per year = cost per day × 365     Cost per month = cost per year ÷ 12',
  sections: [
    {
      heading: 'How to calculate electricity cost',
      html: `<p>Utilities bill by the kilowatt-hour (kWh). One kWh is 1,000 watts running for one hour. To find what an appliance costs:</p>
<ol>
<li>Find the wattage on the nameplate, the label or the manual. If it lists amps only, multiply amps by volts. A 12.5 amp appliance on a 120 volt circuit draws 1,500 watts.</li>
<li>Multiply watts by the hours used per day and divide by 1,000 to get kWh per day.</li>
<li>Multiply by your rate. Divide your bill total by the kWh used to get your true all-in rate, including delivery charges and fees.</li>
</ol>
<p>The monthly figure is the yearly cost divided by 12, so it reflects an average month of 30.4 days.</p>`,
    },
    {
      heading: 'Worked example: 1,500 watt space heater',
      html: `<p>A 1,500 watt space heater running 4 hours a day at 17.5 cents per kWh:</p>
<ul>
<li>Energy = 1,500 × 4 ÷ 1,000 = 6 kWh per day</li>
<li>Cost per day = 6 × $0.175 = <strong>$1.05</strong></li>
<li>Cost per year = $1.05 × 365 = <strong>$383.25</strong></li>
<li>Cost per month = $383.25 ÷ 12 = <strong>$31.94</strong></li>
</ul>`,
    },
    {
      heading: 'Typical appliance wattage',
      html: `<p>These are common running wattages. Your model may differ, so use the nameplate when you can.</p>
<table><thead><tr><th>Appliance</th><th>Typical watts</th></tr></thead><tbody>
<tr><td>LED bulb (60 watt equivalent)</td><td>8 to 10</td></tr>
<tr><td>Ceiling fan</td><td>30 to 75</td></tr>
<tr><td>Laptop</td><td>30 to 70</td></tr>
<tr><td>LED television, 50 to 65 in</td><td>60 to 150</td></tr>
<tr><td>Refrigerator (while the compressor runs)</td><td>100 to 250</td></tr>
<tr><td>Desktop computer and monitor</td><td>150 to 300</td></tr>
<tr><td>Window air conditioner</td><td>500 to 1,500</td></tr>
<tr><td>Microwave oven</td><td>1,000 to 1,500</td></tr>
<tr><td>Dishwasher</td><td>1,200 to 1,800</td></tr>
<tr><td>Space heater, hair dryer</td><td>1,500</td></tr>
<tr><td>Central air conditioner</td><td>2,000 to 5,000</td></tr>
<tr><td>Electric clothes dryer</td><td>2,000 to 5,000</td></tr>
<tr><td>Electric water heater</td><td>4,500</td></tr>
<tr><td>Level 2 electric vehicle charger</td><td>7,200 to 11,500</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Getting an accurate number',
      html: `<p>Nameplate watts are the maximum draw. Many appliances cycle. A refrigerator compressor runs about a third of the time, and an air conditioner or oven switches on and off to hold its set temperature. Enter the hours the appliance is actually drawing power, not the hours it is plugged in.</p>
<p>For a measured figure, plug the appliance into a plug-in watt meter for a few days and read the kWh directly. For large appliances, the yellow EnergyGuide label lists estimated kWh per year. Multiply that by your rate to get the yearly cost.</p>
<p>If you are on a time-of-use plan, your rate changes by hour. Use the peak rate for appliances you run in the late afternoon and evening, and the off-peak rate for overnight loads such as vehicle charging.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I calculate the cost of running an appliance?', a: 'Multiply watts by hours of use, divide by 1,000 to get kWh, then multiply by your rate per kWh. A 100 watt device running 10 hours uses 1 kWh, which costs 17.5 cents at a rate of 17.5¢ per kWh.' },
    { q: 'How much does it cost to run a 1,500 watt heater?', a: 'At 17.5¢ per kWh a 1,500 watt heater costs about 26 cents per hour. Running it 4 hours a day costs $1.05 a day, or about $32 a month.' },
    { q: 'How do I convert watts to kWh?', a: 'Multiply watts by hours and divide by 1,000. A 60 watt device running for 5 hours uses 60 × 5 ÷ 1,000 = 0.3 kWh.' },
    { q: 'What is the average electricity rate in the US?', a: 'The US Energy Information Administration reports a national residential average of roughly 17 to 18 cents per kWh. Rates vary widely by state, so use the rate on your own bill.' },
    { q: 'How do I find my electricity rate?', a: 'Divide the total amount of your bill by the kWh used in that period. A $150 bill for 850 kWh works out to 17.6 cents per kWh, including delivery charges and fees.' },
    { q: 'How many kWh does a house use per day?', a: 'EIA data puts the average US home at roughly 850 to 900 kWh per month, which is about 29 kWh per day. Homes with electric heat, electric water heating or an electric vehicle use more.' },
  ],
  related: ['btu-calculator', 'fuel-cost-calculator', 'unit-price-calculator', 'percentage-calculator', 'square-footage-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'U.S. Energy Information Administration: Electric Power Monthly, average price of electricity by state', url: 'https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a' },
    { label: 'U.S. Department of Energy: Estimating appliance and home electronic energy use', url: 'https://www.energy.gov/energysaver/estimating-appliance-and-home-electronic-energy-use' },
  ],
};
