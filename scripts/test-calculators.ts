// Sanity checks for every calculator: schema, default result, what-ifs and content.
// Run with: npm test            (all calculators)
//           npm test -- bmi     (only slugs containing "bmi")
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defaultValues, evaluate, validate } from '../src/lib/engine';
import { renderFields, renderResult, renderSteps, renderTable } from '../src/lib/render';
import type { CalcLogic, CalcPage } from '../src/lib/types';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../src/calculators');
const only = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && (!only || f.includes(only)));
const CATS = ['loans', 'investing', 'tax-pay', 'health', 'math', 'time-date', 'home-diy', 'everyday', 'conversions'];
const slugs = new Set([...readdirSync(dir).map((f) => f.replace(/\.ts$/, '')), 'scientific-calculator']);
let failed = 0;
let warned = 0;

for (const file of files) {
  const problems: string[] = [];
  const warnings: string[] = [];
  const slug = file.replace(/\.ts$/, '');
  try {
    const mod = (await import(pathToFileURL(join(dir, file)).href)) as { calc: CalcLogic; page: CalcPage };
    const { calc, page } = mod;
    if (!calc || !page) throw new Error('must export both `calc` and `page`');
    if (page.slug !== slug) problems.push(`page.slug "${page.slug}" must equal the file name "${slug}"`);
    if (!CATS.includes(page.category)) problems.push(`unknown category "${page.category}"`);
    if (page.title.length < 30 || page.title.length > 60) warnings.push(`title is ${page.title.length} chars (aim for 45 to 60)`);
    if (page.description.length < 120 || page.description.length > 165) problems.push(`description is ${page.description.length} chars (must be 120 to 165)`);
    if (page.sections.length < 3) problems.push('needs at least 3 content sections');
    if (page.faqs.length < 4) problems.push('needs at least 4 FAQs');
    const words = page.sections.map((s) => s.html.replace(/<[^>]+>/g, ' ')).join(' ').split(/\s+/).length;
    if (words < 250) problems.push(`content is only ${words} words (need 250+)`);
    for (const s of page.sections) if (/<h[1-6]/i.test(s.html)) problems.push(`section "${s.heading}" contains a heading tag`);
    const unknown = page.related.filter((r) => !slugs.has(r));
    if (unknown.length) warnings.push(`related slugs not built yet: ${unknown.join(', ')}`);
    const ids = new Set<string>();
    for (const f of calc.fields) {
      if (!/^[a-z][a-z0-9]*$/.test(f.id)) problems.push(`field id "${f.id}" must be lowercase letters/digits`);
      if (ids.has(f.id)) problems.push(`duplicate field id "${f.id}"`);
      ids.add(f.id);
      if (f.showIf) for (const k of Object.keys(f.showIf)) if (!calc.fields.some((x) => x.id === k && x.type === 'select')) problems.push(`showIf on "${f.id}" refers to "${k}", which is not a select field`);
    }
    const values = defaultValues(calc.fields);
    const errs = validate(calc.fields, values);
    if (Object.keys(errs).length) problems.push(`default values fail validation: ${JSON.stringify(errs)}`);
    renderFields(calc.fields, values);

    // Run the defaults, then every option of every select field.
    const variants = [values];
    for (const f of calc.fields) if (f.type === 'select') for (const o of f.options) if (o.value !== f.default) variants.push({ ...values, [f.id]: o.value });
    variants.forEach((v, i) => {
      const { result, whatIf } = evaluate(calc, v);
      const tag = i === 0 ? 'defaults' : `variant ${JSON.stringify(Object.fromEntries(Object.entries(v).filter(([k, val]) => values[k] !== val)))}`;
      if ('error' in result) {
        if (i === 0) problems.push(`defaults return an error: ${result.error}`);
        return;
      }
      const html = renderResult(result) + renderSteps(result.steps) + renderTable(result.table, true);
      const text = html.replace(/<[^>]+>/g, ' ').replace(/aria-label="[^"]*"/g, '');
      const bad = /\bNaN\b|undefined|\bnull\b|Infinity|\[object|—/.exec(text);
      if (bad) problems.push(`${tag}: output contains "${bad[0]}" near "${text.slice(Math.max(0, bad.index - 40), bad.index + 20).trim()}"`);
      if (i === 0 && calc.whatIf && whatIf.length !== calc.whatIf.length) problems.push('a what-if failed to compute with default values');
      if (i === 0 && !result.steps?.length) warnings.push('no "show the math" steps');
    });
  } catch (e) {
    problems.push(String((e as Error).stack ?? e).split('\n').slice(0, 3).join(' '));
  }
  if (problems.length) {
    failed++;
    console.log(`FAIL ${slug}\n  - ${problems.join('\n  - ')}`);
  }
  if (warnings.length) {
    warned++;
    console.log(`warn ${slug}\n  - ${warnings.join('\n  - ')}`);
  }
}
console.log(`\n${files.length} calculators checked, ${failed} failed, ${warned} with warnings.`);
process.exit(failed ? 1 : 0);
