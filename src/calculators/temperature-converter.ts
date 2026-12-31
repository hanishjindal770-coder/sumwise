import { converterCalc } from '../lib/units';
import { converterPage } from '../lib/converter-pages';

export const calc = converterCalc('temperature');
export const page = converterPage('temperature', {
  slug: 'temperature-converter',
  name: 'Temperature Converter',
  title: 'Temperature Converter: Fahrenheit, Celsius & Kelvin',
  description: 'Free temperature converter for Fahrenheit, Celsius and Kelvin, with the formula and each step shown. Includes oven temperature and common reference points.',
  intro: 'Convert between Fahrenheit, Celsius and Kelvin and see the formula worked through with your number.',
  aliases: ['f to c', 'c to f', 'fahrenheit to celsius', 'celsius to fahrenheit', 'kelvin', 'oven temperature'],
  popular: true,
  about: [
    {
      heading: 'Temperature conversion formulas',
      html: `<ul>
<li><strong>Fahrenheit to Celsius:</strong> subtract 32, then multiply by 5/9. 72 °F is (72 − 32) × 5 ÷ 9 = 22.2 °C.</li>
<li><strong>Celsius to Fahrenheit:</strong> multiply by 9/5, then add 32. 20 °C is 20 × 9 ÷ 5 + 32 = 68 °F.</li>
<li><strong>Celsius to Kelvin:</strong> add 273.15. Kelvin uses the same size of degree as Celsius but starts at absolute zero.</li>
</ul>
<p>For a quick mental estimate from Celsius to Fahrenheit, double it and add 30. From Fahrenheit to Celsius, subtract 30 and halve it. The estimate is within a few degrees for everyday weather.</p>`,
    },
    {
      heading: 'Reference points',
      html: `<table><thead><tr><th></th><th>°F</th><th>°C</th></tr></thead><tbody>
<tr><td>Absolute zero</td><td>−459.67</td><td>−273.15</td></tr>
<tr><td>Fahrenheit and Celsius are equal</td><td>−40</td><td>−40</td></tr>
<tr><td>Water freezes</td><td>32</td><td>0</td></tr>
<tr><td>Room temperature</td><td>68 to 72</td><td>20 to 22</td></tr>
<tr><td>Normal body temperature</td><td>98.6</td><td>37</td></tr>
<tr><td>Water boils at sea level</td><td>212</td><td>100</td></tr>
<tr><td>Moderate oven</td><td>350</td><td>177</td></tr>
<tr><td>Hot oven</td><td>425</td><td>218</td></tr>
</tbody></table>`,
    },
    {
      heading: 'Where each scale is used',
      html: `<p>The United States uses Fahrenheit for weather, cooking and body temperature. Nearly every other country uses Celsius for daily life, so travel forecasts, foreign recipes and imported appliances are the usual reasons to convert. Scientists use Kelvin, which has no negative values and makes gas-law and energy calculations simpler.</p>
<p>A change of one degree Celsius equals a change of 1.8 degrees Fahrenheit. That matters when converting a temperature <em>difference</em>, such as “5 degrees warmer”: multiply by 1.8 and do not add 32.</p>`,
    },
  ],
  faqs: [
    { q: 'How do I convert Fahrenheit to Celsius?', a: 'Subtract 32 from the Fahrenheit temperature and multiply by 5/9. For 100 °F: (100 − 32) × 5 ÷ 9 = 37.8 °C.' },
    { q: 'How do I convert Celsius to Fahrenheit?', a: 'Multiply the Celsius temperature by 9/5 and add 32. For 25 °C: 25 × 9 ÷ 5 + 32 = 77 °F.' },
    { q: 'What is 350 °F in Celsius?', a: '350 °F is 176.7 °C. Recipes usually round this to 180 °C, or 160 °C for a fan oven.' },
    { q: 'At what temperature are Fahrenheit and Celsius the same?', a: 'At −40 degrees. −40 °F equals −40 °C.' },
    { q: 'What temperature is a fever?', a: 'The CDC considers a temperature of 100.4 °F (38 °C) or higher to be a fever.' },
  ],
  related: ['cooking-converter', 'length-converter', 'weight-converter', 'volume-converter'],
});
