# PrudentCalc: US calculator website

A static calculator site built with [Astro](https://astro.build). Every page is plain HTML with the first
result already rendered, so it loads fast and is fully readable by search engines. The math then runs live
in the visitor's browser.

## Commands

```bash
npm install        # once
npm run dev        # local preview at http://localhost:4321
npm test           # check every calculator (schema, defaults, every menu option, content length)
npm run build      # build the site into dist/
npm run preview    # serve the built site locally
```

## Before you launch

1. **Name and domain.** The brand, domain and contact email live in `site.config.mjs` (currently PrudentCalc,
   `https://prudentcalc.com`). The `url` drives canonical tags, the sitemap and social cards. If you change the
   name, run `node scripts/make-images.cjs "New Name"` to regenerate the share image and icons, and update
   `public/site.webmanifest`.
2. **Deploy.** The `dist/` folder works on any static host. On Cloudflare Pages, Netlify or Vercel:
   build command `npm run build`, output directory `dist`. Cache headers are in `public/_headers`
   (Cloudflare/Netlify) and `vercel.json`.
3. **Search Console.** Add the site in Google Search Console and Bing Webmaster Tools, put the verification
   token in `googleSiteVerification`, and submit `https://your-domain/sitemap-index.xml`.
4. **Analytics.** Set `gaId` to a GA4 measurement ID.
5. **Ads.** Apply for AdSense once the site has some traffic, then set `adsenseClient` to your publisher ID
   and add `public/ads.txt` with the line AdSense gives you. Ad slots are already placed (one below each
   calculator) with their height reserved, so pages do not jump when ads load. The privacy policy adds its
   advertising and analytics sections automatically when those IDs are set.

## GitHub Pages

`.github/workflows/deploy.yml` publishes every push to `main`. It reads the repository's Pages settings: with a
custom domain it builds for that domain; without one it builds for `https://<user>.github.io/<repo>/` and marks
the site `noindex` so the temporary address stays out of search results. After changing the custom domain in
Settings > Pages, run the workflow again from the Actions tab.

## What is on the site

- `src/calculators/*.ts`: one file per calculator (inputs, math, and SEO content). See `docs/AUTHORING.md`.
- `src/pages/[slug].astro`: the template for every calculator page and category hub.
- `src/pages/sales-tax-calculator/[state].astro`: a sales tax page for each state.
- `src/pages/convert/[pair].astro`: a page for each popular unit conversion (list in `src/lib/units.ts`).
- `src/pages/scientific-calculator.astro`: the keypad calculator.
- `src/pages/embed/[slug].astro`: bare versions for the Embed button (not indexed).
- `src/pages/paycheck-calculator/[state].astro`: a paycheck page for each state.
- `src/data/state-income-tax.json`: each state's brackets, deduction and exemptions (full version with notes and
  sources in `docs/research/state-income-tax-full.json`). State-specific rules live in `src/lib/state-tax.ts`.
  **Update each January**; several states change rates every year.
- `src/data/us-data.json`: tax brackets, limits and rates with their sources. **Update each autumn** when the
  IRS publishes next year's figures, then update the tables quoted in the tax pages' text.

## SEO features built in

- Static HTML with the default result rendered at build time; one small font file; CSS inlined; JavaScript
  only for interaction.
- Unique title, meta description, canonical URL, Open Graph and Twitter tags on every page.
- JSON-LD structured data: WebApplication, BreadcrumbList and FAQPage on calculators; Organization and
  WebSite on the home page; ItemList on hubs.
- XML sitemap, robots.txt, breadcrumb navigation, category hubs, related-calculator links, an A to Z index
  and a footer that links every category.
- Formula, worked example, reference tables, FAQs and cited sources on each page.
- Embeddable calculators whose snippet includes a credit link back to the page (a source of backlinks).
- Share links carry the inputs in the query string while the canonical tag points at the clean URL.

## Features visitors get

Live results, "show the math" steps with their numbers, what-if comparisons, save and compare up to four
scenarios, share link with inputs, copy result, CSV download of schedules, print view, pin calculators to the
home page, site search (press `/`), dark mode, shorthand input (`350k`, `1.2m`, `1200*12`).
