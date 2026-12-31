// Runs after every build. Does nothing unless BASE_PATH is set (subfolder hosting such as a GitHub Pages trial).
// Astro prefixes its own assets with the base; this prefixes the site's hand-written root-relative links too.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = (process.env.BASE_PATH || '').replace(/\/+$/, '');
if (!base) process.exit(0);
const origin = new URL(process.env.SITE_URL || 'http://localhost').origin;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const name = base.slice(1);
const attr = new RegExp(`\\b(href|src|action)="/(?!/|${esc(name)}(?:/|"))`, 'g');
const absolute = new RegExp(`${esc(origin)}/(?!${esc(name)}(?:/|"|$))`, 'g');
let changed = 0;

(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.(html|xml|txt|json|webmanifest)$/.test(f)) continue;
    const before = readFileSync(p, 'utf8');
    let s = before.replace(absolute, `${origin}${base}/`);
    if (f.endsWith('.html')) s = s.replace(attr, `$1="${base}/`);
    if (f === 'search.json') s = s.replace(/"u":"\//g, `"u":"${base}/`);
    if (f.endsWith('.webmanifest')) s = s.replace(/"(start_url|src)":"\//g, `"$1":"${base}/`);
    if (s !== before) { writeFileSync(p, s); changed++; }
  }
})('dist');
console.log(`apply-base: prefixed links with ${base} in ${changed} files`);
