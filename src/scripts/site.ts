// Site-wide behavior: theme switch, search dialog, pinned calculators on the home page.
const html = document.documentElement;
// Empty on a normal domain; '/repo' when the site is hosted in a subfolder.
const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');

document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
  const dark = html.dataset.theme ? html.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  html.dataset.theme = dark ? 'light' : 'dark';
  try {
    localStorage.setItem('sw:theme', html.dataset.theme);
  } catch {}
});

// ----- search -----
interface Item { n: string; u: string; c: string; k: string }
const dialog = document.querySelector<HTMLDialogElement>('#search-dialog');
const input = dialog?.querySelector<HTMLInputElement>('input');
const list = dialog?.querySelector<HTMLElement>('.search-results');
let items: Item[] | null = null;
let shown: Item[] = [];
let active = 0;

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function score(it: Item, words: string[]): number {
  const name = it.n.toLowerCase();
  let total = 0;
  for (const w of words) {
    if (name.startsWith(w)) total += 6;
    else if (name.includes(' ' + w)) total += 4;
    else if (name.includes(w)) total += 3;
    else if (it.k.includes(w)) total += 1;
    else return 0;
  }
  return total;
}

function paint() {
  if (!list || !items || !input) return;
  const q = input.value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  shown = words.length
    ? items.map((it) => ({ it, s: score(it, words) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 12).map((x) => x.it)
    : items.filter((it) => it.k.includes('*popular')).slice(0, 10);
  active = 0;
  list.innerHTML = shown.length
    ? shown.map((it, i) => `<li role="option"><a href="${it.u}" aria-selected="${i === 0}">${escHtml(it.n)}<small>${escHtml(it.c)}</small></a></li>`).join('')
    : `<li class="search-empty">No calculator matches “${escHtml(q)}”. Try a shorter word, such as “loan” or “percent”.</li>`;
}

async function openSearch() {
  if (!dialog || dialog.open) return;
  dialog.showModal();
  if (input) {
    input.value = '';
    input.focus();
  }
  if (!items) {
    try {
      items = await (await fetch(`${BASE}/search.json`)).json();
    } catch {
      items = [];
    }
  }
  paint();
}

document.querySelectorAll('[data-search-open]').forEach((b) => b.addEventListener('click', openSearch));
document.addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
    e.preventDefault();
    openSearch();
  }
});
input?.addEventListener('input', paint);
input?.addEventListener('keydown', (e) => {
  if (!list || !shown.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
    list.querySelectorAll('a').forEach((a, i) => {
      a.setAttribute('aria-selected', String(i === active));
      if (i === active) a.scrollIntoView({ block: 'nearest' });
    });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    location.href = shown[active].u;
  }
});
dialog?.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close();
});
document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => (b.closest('dialog') as HTMLDialogElement).close()));

// ----- pinned + recent calculators on the home page -----
const mine = document.querySelector<HTMLElement>('#mine');
if (mine) {
  const get = (k: string): { slug: string; name: string }[] => {
    try {
      return JSON.parse(localStorage.getItem(k) ?? '[]');
    } catch {
      return [];
    }
  };
  const pins = get('sw:pins');
  const recent = get('sw:recent').filter((r) => !pins.some((p) => p.slug === r.slug)).slice(0, 6);
  const all = [...pins, ...recent];
  if (all.length) {
    mine.querySelector('.pins')!.innerHTML = all
      .map((r) => `<a class="btn" href="${BASE}/${encodeURIComponent(r.slug)}/">${escHtml(r.name)}</a>`)
      .join('');
    mine.hidden = false;
  }
}
