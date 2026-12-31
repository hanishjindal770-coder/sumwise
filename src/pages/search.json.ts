// Search index fetched the first time the search dialog opens.
import { LINKS } from '../lib/registry';
import { CATEGORY_BY_ID } from '../lib/categories';

export function GET() {
  const items = LINKS.map((page) => ({
    n: page.name,
    u: `/${page.slug}/`,
    c: CATEGORY_BY_ID[page.category].nav,
    k: [page.slug.replace(/-/g, ' '), ...(page.aliases ?? []), page.popular ? '*popular' : ''].join(' ').toLowerCase(),
  }));
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } });
}
