import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { SITE } from './site.config.mjs';

// BASE_PATH is only for hosting in a subfolder (e.g. a GitHub Pages trial at user.github.io/repo/).
// Leave it unset on a real domain.
const base = (process.env.BASE_PATH || '').replace(/\/+$/, '');

export default defineConfig({
  site: SITE.url,
  ...(base ? { base } : {}),
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'always' },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/embed/') && !page.includes('/404'),
    }),
  ],
});
