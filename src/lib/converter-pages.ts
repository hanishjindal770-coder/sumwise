// Builds the page content for each unit converter from a little hand-written copy plus generated reference tables.
import type { CalcPage, Faq, Section } from './types';
import { GROUPS, PAIRS, convert, fmtUnit, pairSlug } from './units';

interface Copy {
  slug: string;
  name: string;
  title: string;
  description: string;
  intro: string;
  aliases: string[];
  about: Section[];
  faqs: Faq[];
  related: string[];
  popular?: boolean;
}

export function converterPage(groupId: string, c: Copy): CalcPage {
  const g = GROUPS[groupId];
  const pairs = PAIRS.filter((p) => p[0] === groupId);
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const pairList = `<ul>${pairs
    .map(([, a, b]) => {
      const from = g.units.find((x) => x.id === a)!;
      const to = g.units.find((x) => x.id === b)!;
      return `<li><a href="/convert/${pairSlug(g, a, b)}/">${cap(from.plural)} to ${to.plural}</a>: 1 ${from.symbol} = ${fmtUnit(convert(g, 1, a, b))} ${to.symbol}</li>`;
    })
    .join('')}</ul>`;
  const [dFrom] = g.defaults;
  const base = g.units.find((x) => x.id === dFrom)!;
  const table =
    groupId === 'temperature'
      ? ''
      : `<table><thead><tr><th>Unit</th><th>Equals</th></tr></thead><tbody>${g.units
          .filter((x) => x.id !== base.id)
          .map((x) => `<tr><td>1 ${x.name}</td><td>${fmtUnit(convert(g, 1, x.id, base.id))} ${base.symbol}</td></tr>`)
          .join('')}</tbody></table>`;
  return {
    slug: c.slug,
    name: c.name,
    category: 'conversions',
    title: c.title,
    description: c.description,
    intro: c.intro,
    aliases: c.aliases,
    popular: c.popular,
    sections: [
      ...c.about,
      ...(table ? [{ heading: `${g.name} units compared`, html: `<p>Every unit below expressed in ${base.plural}:</p>${table}` }] : []),
      { heading: `Popular ${g.name.toLowerCase()} conversions`, html: `<p>Each of these has its own page with a conversion table:</p>${pairList}` },
    ],
    faqs: c.faqs,
    related: c.related,
    updated: '2026-12-30',
    sources: [{ label: 'NIST: Unit conversion (Special Publication 811, Appendix B)', url: 'https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors' }],
  };
}
