// JSON-LD structured data builders.
import { SITE } from '../../site.config.mjs';
import type { CalcPage, Faq } from './types';
import { CATEGORY_BY_ID } from './categories';

const abs = (path: string) => new URL(path, SITE.url).href;
const strip = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export const organization = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': abs('/#org'),
  name: SITE.name,
  url: abs('/'),
  logo: abs('/icon-512.png'),
});

export const website = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': abs('/#site'),
  name: SITE.name,
  url: abs('/'),
  description: SITE.description,
  publisher: { '@id': abs('/#org') },
  inLanguage: 'en-US',
});

export const breadcrumbs = (trail: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: abs(t.path) })),
});

export const faqPage = (faqs: Faq[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: strip(f.a) } })),
});

const APP_CATEGORY: Record<string, string> = {
  loans: 'FinanceApplication',
  investing: 'FinanceApplication',
  'tax-pay': 'FinanceApplication',
  health: 'HealthApplication',
  math: 'EducationalApplication',
};

export const webApp = (p: { name: string; description: string; path: string; category?: string; updated?: string }) => ({
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: p.name,
  url: abs(p.path),
  description: p.description,
  applicationCategory: APP_CATEGORY[p.category ?? ''] ?? 'UtilitiesApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires JavaScript',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  ...(p.updated ? { dateModified: p.updated } : {}),
  publisher: { '@id': abs('/#org') },
  inLanguage: 'en-US',
});

export function calculatorSchema(page: CalcPage): object[] {
  const cat = CATEGORY_BY_ID[page.category];
  return [
    webApp({ name: page.name, description: page.description, path: `/${page.slug}/`, category: page.category, updated: page.updated }),
    breadcrumbs([
      { name: 'Home', path: '/' },
      { name: cat.name, path: `/${cat.id}/` },
      { name: page.name, path: `/${page.slug}/` },
    ]),
    ...(page.faqs.length ? [faqPage(page.faqs)] : []),
  ];
}

export const itemList = (items: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, url: abs(it.path) })),
});
