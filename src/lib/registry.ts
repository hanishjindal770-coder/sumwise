// Build-time index of every calculator file in src/calculators.
import type { CalcLogic, CalcPage, CategoryId } from './types';

export interface Entry {
  calc: CalcLogic;
  page: CalcPage;
}

const mods = import.meta.glob<Entry>('../calculators/*.ts', { eager: true });

export const CALCS: Entry[] = Object.values(mods)
  .filter((m) => m.calc && m.page)
  .map((m) => ({ calc: m.calc, page: m.page }))
  .sort((a, b) => a.page.name.localeCompare(b.page.name));

export const BY_SLUG: Record<string, Entry> = Object.fromEntries(CALCS.map((e) => [e.page.slug, e]));

export function inCategory(id: CategoryId): Entry[] {
  return CALCS.filter((e) => e.page.category === id);
}

/** Anything that appears in listings, search and related links. */
export interface PageLink {
  slug: string;
  name: string;
  category: CategoryId;
  intro: string;
  popular?: boolean;
  aliases?: string[];
}

/** Hand-built pages that are not config-driven calculators but belong in the listings. */
const EXTRA: PageLink[] = [
  {
    slug: 'scientific-calculator',
    name: 'Scientific Calculator',
    category: 'math',
    intro: 'A full scientific calculator with trig, logs, powers, memory and a running history tape. Works with your keyboard.',
    popular: true,
    aliases: ['calculator', 'online calculator', 'trig', 'sin cos tan', 'basic calculator'],
  },
];

export const LINKS: PageLink[] = [...CALCS.map((e) => e.page as PageLink), ...EXTRA].sort((a, b) => a.name.localeCompare(b.name));
export const LINK_BY_SLUG: Record<string, PageLink> = Object.fromEntries(LINKS.map((l) => [l.slug, l]));
export const linksIn = (id: CategoryId) => LINKS.filter((l) => l.category === id);

/** Related pages: the given list first, then others from the same category. */
export function relatedTo(page: { slug: string; category: CategoryId; related: string[] }, count = 6): PageLink[] {
  const picked = page.related.map((s) => LINK_BY_SLUG[s]).filter((p): p is PageLink => !!p && p.slug !== page.slug);
  for (const l of linksIn(page.category)) {
    if (picked.length >= count) break;
    if (l.slug !== page.slug && !picked.includes(l)) picked.push(l);
  }
  return picked.slice(0, count);
}
