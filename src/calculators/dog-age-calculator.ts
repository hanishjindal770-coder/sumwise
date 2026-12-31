import type { CalcLogic, CalcPage } from '../lib/types';
import { num, plural } from '../lib/format';

// Human-equivalent age for dog ages 1 to 16, from the American Kennel Club size chart.
const CHART: Record<string, number[]> = {
  small: [15, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 68, 72, 76, 80],
  medium: [15, 24, 28, 32, 36, 42, 47, 51, 56, 60, 65, 69, 74, 78, 83, 87],
  large: [15, 24, 28, 32, 36, 45, 50, 55, 61, 66, 72, 77, 82, 88, 93, 99],
  giant: [12, 22, 31, 38, 45, 49, 56, 64, 71, 79, 86, 93, 100, 107, 114, 121],
};
const SIZES: Record<string, { label: string; weight: string }> = {
  small: { label: 'Small', weight: '20 lb or less' },
  medium: { label: 'Medium', weight: '21 to 50 lb' },
  large: { label: 'Large', weight: '51 to 100 lb' },
  giant: { label: 'Giant', weight: 'over 100 lb' },
};

/** Chart value with straight-line interpolation between whole years. */
function humanAge(size: string, age: number): number {
  const c = CHART[size] ?? CHART.medium;
  if (age <= 1) return c[0] * age;
  if (age >= 16) return c[15] + (age - 16) * (c[15] - c[14]);
  const lo = Math.floor(age);
  return c[lo - 1] + (age - lo) * (c[lo] - c[lo - 1]);
}

/** Wang et al. (UC San Diego): human age = 16 × ln(dog age) + 31. */
const epigenetic = (age: number) => 16 * Math.log(age) + 31;

export const calc: CalcLogic = {
  fields: [
    { id: 'years', label: 'Dog’s age', type: 'number', default: 5, min: 0, max: 30, suffix: 'years', half: true, noGroup: true },
    { id: 'months', label: 'Plus months', type: 'number', default: 0, min: 0, max: 11, suffix: 'months', half: true, optional: true },
    {
      id: 'size',
      label: 'Dog’s size (adult weight)',
      type: 'select',
      default: 'medium',
      options: Object.entries(SIZES).map(([value, s]) => ({ value, label: `${s.label} (${s.weight})` })),
    },
  ],
  compute(v) {
    const age = v.years + v.months / 12;
    if (!(age > 0)) return { error: 'Enter your dog’s age in years, months or both.' };
    const size = SIZES[v.size] ? v.size : 'medium';
    const human = humanAge(size, age);
    const ucsd = epigenetic(age);
    const showUcsd = age >= 1;
    const ageText = [v.years > 0 ? plural(v.years, 'year') : '', v.months > 0 ? plural(v.months, 'month') : ''].filter(Boolean).join(' and ');
    const next = humanAge(size, age + 1) - human;
    const xs = Array.from({ length: 16 }, (_, i) => i + 1);
    const notes: string[] = [];
    if (age < 1) notes.push('The published chart starts at one year. For puppies the calculator scales the first-year figure in a straight line, which is a rough guide only. Puppies mature fastest in their first months.');
    if (age > 16) notes.push('The published chart ends at 16 years. Beyond that the calculator continues at the same yearly rate as the last step of the chart.');
    return {
      primary: {
        label: 'Age in human years',
        value: `${num(human, human < 10 ? 1 : 0)} years`,
        n: human,
        sub: `${SIZES[size].label} dog, ${ageText} old`,
      },
      summary: `A ${SIZES[size].label.toLowerCase()} dog that is ${ageText} old is roughly ${num(human, human < 10 ? 1 : 0)} in human years by the size-based chart.`,
      items: [
        { label: 'Old “multiply by 7” rule', value: `${num(age * 7, 0)} years`, hint: 'Not accurate; shown for comparison' },
        ...(showUcsd ? [{ label: 'UC San Diego formula', value: `${num(ucsd, 0)} years`, hint: '16 × ln(age) + 31, from a study of Labrador retrievers' }] : []),
        { label: 'Human years added by the next dog year', value: num(next, 1) },
        ...Object.keys(SIZES)
          .filter((s) => s !== size)
          .map((s) => ({ label: `${SIZES[s].label} dog of the same age`, value: `${num(humanAge(s, age), humanAge(s, age) < 10 ? 1 : 0)} years` })),
      ],
      chart: {
        type: 'line',
        xLabels: xs.map((x) => String(x)),
        series: [
          { label: `${SIZES[size].label} dog (size chart)`, values: xs.map((x) => CHART[size][x - 1]) },
          { label: 'UC San Diego formula', values: xs.map((x) => Math.round(epigenetic(x))) },
          { label: 'Dog age × 7', values: xs.map((x) => x * 7) },
        ],
      },
      chartTitle: 'Human-equivalent age by dog age in years',
      table: {
        title: 'Dog years to human years by size',
        columns: ['Dog age', 'Small', 'Medium', 'Large', 'Giant'],
        rows: xs.map((x) => [String(x), ...Object.keys(SIZES).map((s) => String(CHART[s][x - 1]))]),
        note: 'Size-based chart published by the American Kennel Club.',
      },
      steps: [
        ...(v.months > 0 ? [`Dog age = ${ageText} = ${num(age, 2)} years`] : []),
        age <= 1
          ? `First-year value for a ${SIZES[size].label.toLowerCase()} dog is ${CHART[size][0]}, scaled by ${num(age, 2)} = ${num(human, 1)}`
          : age >= 16
            ? `Chart value at 16 is ${CHART[size][15]}, plus ${num(age - 16, 2)} × ${CHART[size][15] - CHART[size][14]} a year = ${num(human, 1)}`
            : Number.isInteger(age)
              ? `Chart value for a ${SIZES[size].label.toLowerCase()} dog at age ${age} = ${num(human, 0)}`
              : `Between the chart values at ${Math.floor(age)} (${CHART[size][Math.floor(age) - 1]}) and ${Math.floor(age) + 1} (${CHART[size][Math.floor(age)]}): ${num(human, 1)}`,
        ...(showUcsd ? [`UC San Diego formula: 16 × ln(${num(age, 2)}) + 31 = 16 × ${num(Math.log(age), 3)} + 31 = ${num(ucsd, 1)}`] : []),
        `Multiply-by-7 rule: ${num(age, 2)} × 7 = ${num(age * 7, 1)}`,
      ],
      notes,
    };
  },
};

export const page: CalcPage = {
  slug: 'dog-age-calculator',
  name: 'Dog Age Calculator',
  category: 'everyday',
  title: 'Dog Age Calculator: Dog Years to Human Years by Size',
  description:
    'Free dog age calculator. Convert dog years to human years by size using the AKC chart, and compare with the UC San Diego formula and the old times-7 rule.',
  intro: 'Enter your dog’s age and size to see the equivalent age in human years. The result uses the size-based chart instead of the old multiply-by-seven rule.',
  aliases: ['dog years calculator', 'dog years to human years', 'how old is my dog in human years', 'puppy age calculator', 'dog age chart'],
  formula: 'Size-based guideline (medium dog):\n  first year = 15 human years\n  second year = about 9 more (24 in total)\n  each year after that = about 5 more\n\nUC San Diego formula: human age = 16 × ln(dog age) + 31',
  sections: [
    {
      heading: 'How dog years are calculated',
      html: `<p>Dogs do not age at a steady seven human years per year. They mature very quickly at first and more slowly afterward. The American Veterinary Medical Association gives this general guideline:</p>
<ul>
<li>The first year of a medium-sized dog’s life equals about <strong>15 human years</strong>.</li>
<li>The second year equals about <strong>nine</strong> more.</li>
<li>After that, each year equals about <strong>five</strong> human years.</li>
</ul>
<p>Size changes the picture in later life. Small dogs tend to live longer than large ones, and giant breeds age fastest. The calculator uses the American Kennel Club’s chart, which follows the guideline above and then separates small, medium, large and giant dogs. For ages between whole years it interpolates between the two nearest chart values.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A 5-year-old medium dog (21 to 50 lb): 15 for the first year, 9 for the second, then 4 for each of the next three years on the chart gives <strong>36 human years</strong>. The multiply-by-seven rule would say 35, which happens to be close at this age. At age 1 the two disagree sharply: 15 against 7.</p>
<p>The same 5-year-old as a giant breed is about 45 in human years. At age 10 the gap is wider: 56 for a small dog, 60 for a medium dog, 66 for a large dog and 79 for a giant dog.</p>`,
    },
    {
      heading: 'The UC San Diego formula',
      html: `<p>In 2019, researchers at the University of California San Diego proposed a formula based on chemical changes to DNA, called methylation, that build up with age in both dogs and people. Their result, published in <em>Cell Systems</em> in 2020, is:</p>
<p><strong>human age = 16 × ln(dog age) + 31</strong></p>
<p>Here ln is the natural logarithm. For a 5-year-old dog it gives 16 × 1.609 + 31 = about 57, well above the chart’s 36. The study looked at 104 Labrador retrievers, so it describes one breed and does not adjust for size. It also behaves oddly for very young dogs, which is why the calculator shows it only from age one. It is included here as a comparison, not as the headline answer.</p>`,
    },
    {
      heading: 'Life stages and vet care',
      html: `<p>Human-year figures are a way to picture where a dog is in its life. They are estimates, and individual dogs vary with breed, genetics, weight and care. According to the AVMA, small dogs are generally considered senior at around seven years old, while larger breeds are considered senior at five to six. Many vets suggest more frequent checkups from that point.</p>
<p>If you do not know a rescue dog’s age, a veterinarian can estimate it from the teeth, eyes and coat. This page does not give veterinary advice.</p>`,
    },
  ],
  faqs: [
    { q: 'How old is a 1-year-old dog in human years?', a: 'About 15 for small, medium and large dogs, and about 12 for giant breeds. A dog reaches the equivalent of adolescence in its first year.' },
    { q: 'Is one dog year really seven human years?', a: 'No. Dogs age much faster than that early on and more slowly later. A 2-year-old medium dog is about 24 in human years, not 14.' },
    { q: 'How old is a 10-year-old dog in human years?', a: 'About 56 for a small dog, 60 for a medium dog, 66 for a large dog and 79 for a giant dog, according to the AKC size chart.' },
    { q: 'Why do small dogs live longer than big dogs?', a: 'Researchers do not fully know. Large breeds appear to age at a faster rate, and several studies link rapid growth to earlier age-related disease.' },
    { q: 'What is the new formula for dog years?', a: 'Human age = 16 × ln(dog age) + 31, from a UC San Diego study of Labrador retrievers. It gives higher numbers than the size chart for young and middle-aged dogs, for example about 42 at age 2.' },
  ],
  related: ['age-calculator', 'date-difference-calculator', 'log-calculator', 'weight-converter', 'days-until-calculator'],
  updated: '2026-12-30',
  sources: [
    { label: 'American Kennel Club: How to calculate dog years to human years', url: 'https://www.akc.org/expert-advice/health/how-to-calculate-dog-years-to-human-years/' },
    { label: 'AVMA: Senior pets', url: 'https://www.avma.org/resources-tools/pet-owners/petcare/senior-pets' },
    { label: 'Wang et al. (2020), Quantitative translation of dog-to-human aging by conserved remodeling of the DNA methylome, Cell Systems', url: 'https://doi.org/10.1016/j.cels.2020.06.006' },
  ],
};
