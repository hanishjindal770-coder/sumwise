# Adding a calculator

Every calculator is ONE file: `src/calculators/<slug>.ts`. The file name is the URL (`/<slug>/`).
It exports two things:

```ts
export const calc: CalcLogic = { fields, compute, whatIf?, lowerIsBetter? };  // inputs + math (runs in the browser)
export const page: CalcPage  = { slug, name, category, title, description, intro, formula?, sections, faqs, related, updated, ... };
```

Read these before writing: `src/lib/types.ts` (the full contract, with comments), `src/lib/format.ts`
(usd, usd0, num, fixed, pct, plural, date helpers), `src/lib/finance.ts` (payment, amortize, byYear,
futureValue, monthsToPayoff, solveRate). Reference calculators to copy patterns from:

| Pattern | File |
|---|---|
| Loan with schedule table, donut + line chart, what-ifs | `src/calculators/mortgage-calculator.ts` |
| Unit toggle with `showIf`, gauge chart, tones | `src/calculators/bmi-calculator.ts` |
| Several modes in one calculator (`showIf` per mode) | `src/calculators/percentage-calculator.ts` |
| Repeating rows the visitor can add/remove, bars chart | `src/calculators/gpa-calculator.ts` |
| Dates | `src/calculators/age-calculator.ts` |

## Rules for `calc`

- Field ids: lowercase letters and digits only, unique. They become URL parameters.
- `compute(v)` gets numbers for number fields, strings for select/date/time/text, an array of objects for rows.
  The engine has already validated min/max and that numbers are numbers. Optional empty numbers arrive as 0.
- `compute` must be pure and must never return NaN, Infinity, "undefined" or a "—" placeholder in any output.
  For impossible input return `{ error: 'Plain sentence saying what is wrong and how to fix it.' }`.
- Every select option must produce a valid result with the other defaults (the test runs each one).
- Always return: `primary` (with `n` and `fmt` when numeric), a one-sentence `summary`, `items` (the supporting
  numbers a person would want next), and `steps` ("show the math" with the visitor's own numbers, 2 to 6 lines).
- Add a `chart` when it clarifies something (donut for a split, line for growth over time, bars for comparing a few
  values, gauge for a value on a banded scale). Do not add a chart for decoration.
- Add a `table` for schedules and reference tables. Cells are pre-formatted strings.
- Add 2 to 4 `whatIf` entries when "what if this input were different" is a natural question. Set
  `lowerIsBetter: true` when the headline is a cost or payment.
- Defaults must be realistic for a US visitor in 2027 so the page shows a meaningful worked answer on load.
- US conventions: dollars, US customary units first with a metric toggle where people expect one.
- Use `half: true` to pair short related fields side by side. Use `segmented: true` for 2 to 4 short options.
- Keep inputs to what matters. 3 to 8 fields is typical.
- No external libraries, no network calls, no DOM access.
- Current US figures (tax brackets, contribution limits, rates) are in `src/data/us-data.json`; import from there
  rather than typing numbers from memory.

## Rules for `page` (this is the SEO content; quality matters)

- `slug` equals the file name. `category` is one of: loans, investing, tax-pay, health, math, time-date, home-diy, everyday, conversions.
- `title`: 45 to 60 characters, main keyword first (e.g. "Auto Loan Calculator: Monthly Car Payment & Interest"). Do not include the site name.
- `description`: 120 to 165 characters, says what the visitor gets. `intro`: one or two sentences shown under the H1.
- `aliases`: other names people search for (used by on-site search).
- `formula`: plain text, shown in a monospace box. Include when there is one.
- `sections`: 3 to 5 sections, 300 to 600 words in total. Useful ones: how to use it, how the math works, a worked
  example whose numbers match the calculator's defaults (verify by running the calculator), a reference table,
  practical guidance. HTML allowed inside: p, ul, ol, li, table, strong, em, a. No headings inside a section.
- `faqs`: 4 to 6 real questions people search for, each answered directly in 1 to 3 sentences with a specific
  number or rule. Link to related calculators with `<a href="/slug/">` where natural.
- `related`: 4 to 6 slugs of related calculators (see the full planned list in your brief).
- `updated`: '2026-12-30'. `sources`: official references when the page relies on published figures or formulas.
- Writing style: plain, direct, specific. Short sentences. No filler ("in today's world", "it's important to
  note", "whether you're a ... or a ..."), no em-dash asides, no exclamation marks, no emoji, no marketing tone,
  no keyword stuffing. Never invent statistics; if you are not sure of a figure, leave it out. Health pages name the
  published formula used and never give medical advice. Finance pages give estimates, not advice.

## Checking your work

```bash
npm test -- <part-of-slug>     # schema, defaults, every select option, content length
npx tsc --noEmit               # types (only fix errors in files you wrote)
```

Do not run `astro build` or `astro dev` while other people are working in the repo.
Verify the math of each calculator against a hand calculation or a known published example.
