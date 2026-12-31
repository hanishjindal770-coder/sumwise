// Browser side of every calculator page: reads the form, runs the math, renders results,
// and powers share links, saved scenarios, CSV export, print and pinning.
import type { CalcLogic, Field, ResultOk, RowsField, Values } from '../lib/types';
import { defaultValues, evaluate, isVisible, parseNumber, validate } from '../lib/engine';
import { displayNumber, esc, renderResult, renderRow, renderSteps, renderTable, renderWhatIf } from '../lib/render';

const loaders = import.meta.glob<CalcLogic>('../calculators/*.ts', { import: 'calc' });

const root = document.querySelector<HTMLElement>('[data-calc]');
if (root) init(root);

async function init(root: HTMLElement) {
  const slug = root.dataset.calc!;
  const name = root.dataset.name ?? document.title;
  const load = loaders[`../calculators/${slug}.ts`];
  if (!load) return;
  const calc = await load();
  const form = root.querySelector<HTMLFormElement>('form')!;
  const out = root.querySelector<HTMLElement>('.calc-out')!;
  const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel);
  const whatIfEl = $('#whatif');
  const stepsEl = $('#steps');
  const tableEl = $('#table');
  const scenariosEl = $('#scenarios');
  const defaults: Values = { ...defaultValues(calc.fields), ...JSON.parse(root.dataset.initial ?? '{}') };
  let showAll = false;
  let dirty = false;
  let lastSig = '';
  let last: { values: Values; result: ResultOk } | null = null;

  const fieldEl = (id: string) => form.querySelector<HTMLElement>(`[data-field="${id}"]`);

  // ----- read / write form values -----
  function readControl(el: Element | null): unknown {
    if (!el) return undefined;
    const input = el as HTMLInputElement;
    return input.dataset.type === 'number' ? parseNumber(input.value) : input.value;
  }

  function read(): Values {
    const v: Values = {};
    for (const f of calc.fields) {
      const el = fieldEl(f.id);
      if (!el) continue;
      if (f.type === 'rows') {
        v[f.id] = [...el.querySelectorAll('.row')].map((row) => {
          const o: Values = {};
          for (const c of f.columns) {
            const val = readControl(row.querySelector(`[data-col="${c.id}"] [data-type]`));
            o[c.id] = c.type === 'number' && c.optional && Number.isNaN(val) ? 0 : val;
          }
          return o;
        });
      } else if (f.type === 'select' && f.segmented) {
        v[f.id] = el.querySelector<HTMLInputElement>('input:checked')?.value ?? f.default;
      } else {
        const val = readControl(el.querySelector('[data-type]'));
        v[f.id] = f.type === 'number' && f.optional && Number.isNaN(val) ? 0 : val;
      }
    }
    return v;
  }

  function write(v: Values) {
    for (const f of calc.fields) {
      const el = fieldEl(f.id);
      if (!el || v[f.id] === undefined) continue;
      if (f.type === 'rows') {
        el.querySelector('.rows-body')!.innerHTML = (v[f.id] as Values[]).map((r) => renderRow(f, r)).join('');
      } else if (f.type === 'select' && f.segmented) {
        el.querySelectorAll<HTMLInputElement>('input').forEach((i) => (i.checked = i.value === String(v[f.id])));
      } else {
        const input = el.querySelector<HTMLInputElement>('[data-type]')!;
        input.value = f.type === 'number' ? displayNumber(v[f.id], f.noGroup) : String(v[f.id]);
      }
    }
  }

  // ----- URL state (share links) -----
  function fromUrl(): Values | null {
    const q = new URLSearchParams(location.search);
    if (![...q.keys()].length) return null;
    const v: Values = { ...defaults };
    let any = false;
    for (const f of calc.fields) {
      const raw = q.get(f.id);
      if (raw === null) continue;
      any = true;
      if (f.type === 'rows') {
        try {
          const rows = JSON.parse(raw);
          if (Array.isArray(rows)) v[f.id] = rows.slice(0, f.maxRows ?? 50);
        } catch {
          /* ignore a malformed parameter */
        }
      } else if (f.type === 'number') {
        const n = parseNumber(raw);
        if (Number.isFinite(n)) v[f.id] = n;
      } else if (f.type === 'select') {
        if (f.options.some((o) => o.value === raw)) v[f.id] = raw;
      } else {
        v[f.id] = raw;
      }
    }
    return any ? v : null;
  }

  function shareUrl(v: Values): string {
    const q = new URLSearchParams();
    for (const f of calc.fields) {
      if (!isVisible(f, v)) continue;
      const val = v[f.id];
      if (f.type === 'rows') q.set(f.id, JSON.stringify(val));
      else if (f.type === 'number') {
        if (Number.isFinite(val)) q.set(f.id, String(val));
      } else q.set(f.id, String(val));
    }
    return `${location.origin}${location.pathname}?${q}`;
  }

  let urlTimer = 0;
  function syncUrl(v: Values) {
    if (!dirty) return;
    clearTimeout(urlTimer);
    urlTimer = window.setTimeout(() => history.replaceState(null, '', shareUrl(v)), 400);
  }

  // ----- compute + render -----
  function update() {
    const v = read();
    for (const f of calc.fields) {
      const el = fieldEl(f.id);
      if (el) el.hidden = !isVisible(f, v);
    }
    const errors = validate(calc.fields, v);
    for (const f of calc.fields) {
      const el = fieldEl(f.id);
      const err = el?.querySelector<HTMLElement>('.err');
      if (!el || !err) continue;
      const msg = errors[f.id];
      // Do not nag about a field the visitor is still typing in.
      const active = el.contains(document.activeElement) && f.type !== 'rows';
      err.hidden = !msg || active;
      err.textContent = msg ?? '';
      el.classList.toggle('invalid', !!msg && !active);
    }
    if (Object.keys(errors).length) {
      out.classList.add('stale');
      return;
    }
    out.classList.remove('stale');
    // Skip the re-render when nothing changed, so buttons inside the results are not replaced mid-click.
    const sig = JSON.stringify(v) + showAll;
    if (sig === lastSig) return;
    lastSig = sig;
    const { result, whatIf } = evaluate(calc, v);
    out.innerHTML = renderResult(result);
    if ('error' in result) {
      last = null;
      if (whatIfEl) whatIfEl.innerHTML = '';
      if (stepsEl) stepsEl.innerHTML = '';
      if (tableEl) tableEl.innerHTML = '';
    } else {
      last = { values: v, result };
      const stepsOpen = stepsEl?.querySelector('details')?.open ?? true;
      if (whatIfEl) whatIfEl.innerHTML = renderWhatIf(whatIf, result.primary.label);
      if (stepsEl) {
        stepsEl.innerHTML = renderSteps(result.steps);
        const d = stepsEl.querySelector('details');
        if (d) d.open = stepsOpen;
      }
      if (tableEl) tableEl.innerHTML = renderTable(result.table, showAll);
    }
    syncUrl(v);
  }

  let timer = 0;
  const schedule = () => {
    clearTimeout(timer);
    timer = window.setTimeout(update, 80);
  };

  form.addEventListener('input', () => {
    dirty = true;
    schedule();
  });
  form.addEventListener('change', () => {
    dirty = true;
    update();
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  // Tidy number formatting when leaving a field: 350k -> 350,000
  form.addEventListener('focusout', (e) => {
    const input = e.target as HTMLInputElement;
    if (input?.dataset?.type === 'number') {
      const n = parseNumber(input.value);
      if (Number.isFinite(n)) input.value = displayNumber(n, 'nogroup' in input.dataset);
    }
    update();
  });
  form.addEventListener('focusin', (e) => {
    const input = e.target as HTMLInputElement;
    if (input?.dataset?.type === 'number') requestAnimationFrame(() => input.select());
  });

  // Repeating rows: add / remove
  form.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const add = t.closest('.rows-add');
    const del = t.closest('.row-del');
    if (!add && !del) return;
    const wrap = t.closest<HTMLElement>('[data-kind="rows"]')!;
    const f = calc.fields.find((x) => x.id === wrap.dataset.field) as RowsField;
    const body = wrap.querySelector('.rows-body')!;
    if (add) {
      if (body.children.length >= (f.maxRows ?? 30)) return;
      const blank: Values = {};
      for (const c of f.columns) blank[c.id] = c.type === 'number' ? (c.optional ? '' : c.default) : c.type === 'text' ? '' : c.default;
      body.insertAdjacentHTML('beforeend', renderRow(f, blank));
      body.lastElementChild?.querySelector<HTMLElement>('input,select')?.focus();
    } else if (del && body.children.length > 1) {
      del.closest('.row')!.remove();
    }
    dirty = true;
    update();
  });

  // ----- toasts -----
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg: string) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastEl.hidden = true), 2400);
  }

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      window.prompt('Copy this:', text);
    }
  }

  // ----- saved scenarios (stored in this browser only) -----
  interface Scenario {
    id: number;
    name: string;
    values: Values;
    headline: string;
    value: string;
    items: { label: string; value: string }[];
  }
  const KEY = `sw:scn:${location.pathname}`;
  const store = {
    get<T>(key: string, fallback: T): T {
      try {
        return JSON.parse(localStorage.getItem(key) ?? '') as T;
      } catch {
        return fallback;
      }
    },
    set(key: string, val: unknown) {
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch {
        /* storage unavailable */
      }
    },
  };

  function labelFor(f: Field, v: Values): string {
    const val = v[f.id];
    if (f.type === 'number') return `${f.prefix ?? ''}${displayNumber(val, f.noGroup)}${f.suffix ? (f.suffix === '%' ? '%' : ' ' + f.suffix) : ''}`;
    if (f.type === 'select') return f.options.find((o) => o.value === val)?.label ?? String(val);
    if (f.type === 'rows') return `${(val as Values[]).length} rows`;
    return String(val);
  }

  function renderScenarios() {
    if (!scenariosEl) return;
    const list = store.get<Scenario[]>(KEY, []);
    if (!list.length) {
      scenariosEl.innerHTML = '';
      return;
    }
    // Only show inputs that differ between scenarios, plus every result line.
    const inputs = calc.fields.filter((f) => {
      const seen = new Set(list.map((s) => JSON.stringify(s.values[f.id])));
      return list.length === 1 ? f.type !== 'rows' && f.type !== 'text' : seen.size > 1;
    });
    const itemLabels = [...new Set(list.flatMap((s) => s.items.map((i) => i.label)))];
    const head = list
      .map(
        (s) =>
          `<th scope="col"><span class="scn-name">${esc(s.name)}</span><span class="scn-acts"><button type="button" class="link" data-load="${s.id}">Load</button><button type="button" class="link" data-remove="${s.id}">Remove</button></span></th>`,
      )
      .join('');
    const row = (label: string, cells: string[], cls = '') => `<tr class="${cls}"><th scope="row">${esc(label)}</th>${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
    scenariosEl.innerHTML = `<div class="sec-head"><h2>Compare scenarios</h2><span class="sec-sub">Saved in this browser only</span></div><div class="table-wrap"><table class="data compare"><thead><tr><th></th>${head}</tr></thead><tbody>${row(
      list[0].headline,
      list.map((s) => s.value),
      'headline',
    )}${itemLabels.map((l) => row(l, list.map((s) => s.items.find((i) => i.label === l)?.value ?? '—'))).join('')}${inputs
      .map((f) => row(f.label, list.map((s) => labelFor(f, s.values)), 'input-row'))
      .join('')}</tbody></table></div>`;
  }

  scenariosEl?.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const list = store.get<Scenario[]>(KEY, []);
    if (t.dataset.load) {
      const s = list.find((x) => String(x.id) === t.dataset.load);
      if (s) {
        write(s.values);
        dirty = true;
        update();
        root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (t.dataset.remove) {
      store.set(KEY, list.filter((x) => String(x.id) !== t.dataset.remove));
      renderScenarios();
    }
  });

  // ----- pin to home page / recently used -----
  type Ref = { slug: string; name: string };
  const pinBtn = $('[data-act="pin"]');
  const isPinned = () => store.get<Ref[]>('sw:pins', []).some((p) => p.slug === slug);
  const paintPin = () => {
    if (!pinBtn) return;
    const on = isPinned();
    pinBtn.setAttribute('aria-pressed', String(on));
    pinBtn.querySelector('span')!.textContent = on ? 'Pinned' : 'Pin';
  };
  paintPin();
  const recent = store.get<Ref[]>('sw:recent', []).filter((r) => r.slug !== slug);
  recent.unshift({ slug, name });
  store.set('sw:recent', recent.slice(0, 8));

  // ----- action buttons -----
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'share') {
      copy(shareUrl(read()), 'Link copied. It opens this page with your numbers filled in.');
    } else if (act === 'copy-result' && last) {
      const r = last.result;
      const lines = [`${name}`, `${r.primary.label}: ${r.primary.value}`, ...(r.items ?? []).map((i) => `${i.label}: ${i.value}`), shareUrl(last.values)];
      copy(lines.join('\n'), 'Result copied');
    } else if (act === 'print') {
      showAll = true;
      update();
      window.print();
    } else if (act === 'reset') {
      write(defaults);
      dirty = false;
      showAll = false;
      history.replaceState(null, '', location.pathname);
      update();
    } else if (act === 'save' && last) {
      const list = store.get<Scenario[]>(KEY, []);
      if (list.length >= 4) {
        toast('You can compare up to 4 scenarios. Remove one first.');
        return;
      }
      const id = Date.now();
      list.push({
        id,
        name: `Scenario ${String.fromCharCode(65 + list.length)}`,
        values: last.values,
        headline: last.result.primary.label,
        value: last.result.primary.value,
        items: (last.result.items ?? []).map((i) => ({ label: i.label, value: i.value })),
      });
      store.set(KEY, list);
      renderScenarios();
      toast(list.length === 1 ? 'Saved. Change the inputs and save again to compare.' : 'Scenario saved');
      if (list.length > 1) scenariosEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (act === 'pin') {
      let pins = store.get<Ref[]>('sw:pins', []);
      pins = isPinned() ? pins.filter((p) => p.slug !== slug) : [{ slug, name }, ...pins].slice(0, 12);
      store.set('sw:pins', pins);
      paintPin();
      toast(isPinned() ? 'Pinned to your home page' : 'Removed from your home page');
    } else if (act === 'table-all') {
      showAll = true;
      update();
    } else if (act === 'csv' && last?.result.table) {
      const t = last.result.table;
      const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
      const csv = [t.columns, ...t.rows].map((r) => r.map(cell).join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `${slug}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } else if (act === 'embed') {
      $<HTMLDialogElement>('#embed-dialog')?.showModal();
    } else if (act === 'copy-embed') {
      copy($<HTMLTextAreaElement>('#embed-code')?.value ?? '', 'Embed code copied');
    }
  });

  // ----- chart hover readout -----
  out.addEventListener('pointermove', (e) => {
    const box = (e.target as HTMLElement).closest<HTMLElement>('.linechart');
    if (!box) return;
    const svg = box.querySelector('svg')!;
    const tip = box.querySelector<HTMLElement>('.tip')!;
    const cursor = box.querySelector<SVGLineElement>('.cursor')!;
    const d = JSON.parse(box.dataset.chart!);
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * d.W;
    const n = d.x.length;
    const j = Math.round(Math.min(Math.max((px - d.L) / (d.W - d.L - d.R), 0), 1) * (n - 1));
    const cx = d.L + (j / (n - 1)) * (d.W - d.L - d.R);
    cursor.setAttribute('x1', String(cx));
    cursor.setAttribute('x2', String(cx));
    cursor.removeAttribute('hidden');
    tip.innerHTML = `<strong>${esc(d.x[j])}</strong>${d.s.map((s: { l: string; v: string[] }, i: number) => `<span><i class="sw s${(i % 5) + 1}"></i>${esc(s.l)} <b>${esc(s.v[j])}</b></span>`).join('')}`;
    tip.hidden = false;
    const left = (cx / d.W) * rect.width;
    tip.style.left = `${Math.min(Math.max(left, 70), rect.width - 70)}px`;
  });
  out.addEventListener('pointerleave', () => {
    out.querySelectorAll<HTMLElement>('.tip').forEach((t) => (t.hidden = true));
    out.querySelectorAll('.cursor').forEach((c) => c.setAttribute('hidden', ''));
  }, true);

  // ----- start -----
  const initial = fromUrl();
  if (initial) {
    write(initial);
    dirty = true;
  }
  renderScenarios();
  update();
  root.dataset.ready = 'true';
}
