import { SITE } from '../../site.config.mjs';

export function GET() {
  // NOINDEX=1 keeps a trial deployment out of search engines.
  if (process.env.NOINDEX) return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
  const body = `User-agent: *\nAllow: /\nDisallow: /embed/\n\nSitemap: ${new URL('/sitemap-index.xml', SITE.url).href}\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
}
