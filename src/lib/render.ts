// HTML rendering shared by the build (first paint) and the browser (live updates),
// so results look identical before and after JavaScript loads.
import type { Chart, ColumnField, Field, Result, ResultTable, RowsField, Values } from './types';
import { byFmt, compact, num } from './format';
import { isVisible } from './engine';

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------- Form fields ----------

export function displayNumber(v: unknown, noGroup?: boolean): string {
  if (v === '' || v === null || v === undefined) return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (noGroup) return String(n);
  return n.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

function control(f: ColumnField | Field, value: unknown, idAttr: string, nameAttr: string, extra = ''): string {
  if (f.type === 'number') {
    const pre = f.prefix ? `<span class="affix">${esc(f.prefix)}</span>` : '';
    const suf = f.suffix ? `<span class="affix">${esc(f.suffix)}</span>` : '';
    return `<div class="input">${pre}<input ${idAttr} ${nameAttr} type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-type="number"${f.noGroup ? ' data-nogroup' : ''} value="${esc(displayNumber(value, f.noGroup))}" ${extra}>${suf}</div>`;
  }
  if (f.type === 'select') {
    const opts = f.options
      .map((o) => `<option value="${esc(o.value)}"${o.value === value ? ' selected' : ''}>${esc(o.label)}</option>`)
      .join('');
    return `<div class="input select"><select ${idAttr} ${nameAttr} data-type="select" ${extra}>${opts}</select></div>`;
  }
  if (f.type === 'date') {
    return `<div class="input"><input ${idAttr} ${nameAttr} type="date" data-type="date" value="${esc(value)}" ${extra}></div>`;
  }
  if (f.type === 'time') {
    return `<div class="input"><input ${idAttr} ${nameAttr} type="time" data-type="time" value="${esc(value)}" ${extra}></div>`;
  }
  if (f.type === 'text') {
    if (f.multiline) {
      return `<div class="input"><textarea ${idAttr} ${nameAttr} rows="3" data-type="text" placeholder="${esc(f.placeholder ?? '')}" spellcheck="false" ${extra}>${esc(value)}</textarea></div>`;
    }
    return `<div class="input"><input ${idAttr} ${nameAttr} type="text" data-type="text" autocomplete="off" placeholder="${esc(f.placeholder ?? '')}" value="${esc(value)}" ${extra}></div>`;
  }
  return '';
}

export function renderRow(f: RowsField, row: Values): string {
  const cells = f.columns
    .map((c) => `<div class="cell" data-col="${esc(c.id)}">${control(c, row?.[c.id] ?? c.default, '', '', `aria-label="${esc(c.label)}"`)}</div>`)
    .join('');
  return `<div class="row">${cells}<button type="button" class="row-del" aria-label="Remove row" title="Remove row"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div>`;
}

function rowsTemplate(f: RowsField): string {
  return f.columns.map((c) => (c.type === 'text' ? 'minmax(0,1.5fr)' : c.type === 'time' ? 'minmax(102px,1.1fr)' : c.type === 'number' ? 'minmax(0,0.9fr)' : 'minmax(0,1fr)')).join(' ') + ' 32px';
}

export function renderField(f: Field, value: unknown, hidden = false): string {
  const showIf = hidden ? ' hidden' : '';
  const half = f.half ? ' half' : '';
  const help = f.help ? `<p class="help">${esc(f.help)}</p>` : '';
  const id = `f-${f.id}`;

  if (f.type === 'rows') {
    const rows = (Array.isArray(value) ? value : f.default).map((r: Values) => renderRow(f, r)).join('');
    const head = f.columns.map((c) => `<span>${esc(c.label)}</span>`).join('') + '<span></span>';
    return `<div class="field rows" data-field="${esc(f.id)}" data-kind="rows"${showIf} style="--row-cols:${rowsTemplate(f)}">
<div class="label">${esc(f.label)}</div>${help}
<div class="rows-head" aria-hidden="true">${head}</div>
<div class="rows-body">${rows}</div>
<button type="button" class="btn btn-quiet rows-add">+ ${esc(f.addLabel ?? 'Add row')}</button>
<p class="err" hidden></p></div>`;
  }

  if (f.type === 'select' && f.segmented) {
    const opts = f.options
      .map(
        (o) =>
          `<label><input type="radio" name="${esc(f.id)}" value="${esc(o.value)}"${o.value === value ? ' checked' : ''}><span>${esc(o.label)}</span></label>`,
      )
      .join('');
    return `<fieldset class="field${half}" data-field="${esc(f.id)}" data-kind="segmented"${showIf}><legend class="label">${esc(f.label)}</legend><div class="seg">${opts}</div>${help}</fieldset>`;
  }

  return `<div class="field${half}" data-field="${esc(f.id)}" data-kind="${f.type}"${showIf}><label class="label" for="${id}">${esc(f.label)}</label>${control(f, value, `id="${id}"`, `name="${esc(f.id)}"`)}${help}<p class="err" hidden></p></div>`;
}

export function renderFields(fields: Field[], values: Values): string {
  return fields.map((f) => renderField(f, values[f.id], !isVisible(f, values))).join('\n');
}

// ---------- Charts ----------

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 8 ? 8 : 10;
  return nice * exp;
}

function legend(items: { label: string; value?: string; share?: string }[]): string {
  return `<ul class="legend">${items
    .map(
      (it, i) =>
        `<li><span class="sw s${(i % 5) + 1}"></span><span class="lg-label">${esc(it.label)}</span>${it.value ? `<span class="lg-val">${esc(it.value)}</span>` : ''}${it.share ? `<span class="lg-share">${esc(it.share)}</span>` : ''}</li>`,
    )
    .join('')}</ul>`;
}

function donut(c: Extract<Chart, { type: 'donut' }>): string {
  const segs = c.segments.filter((s) => s.value > 0);
  const total = segs.reduce((a, s) => a + s.value, 0);
  if (total <= 0) return '';
  const r = 54;
  const C = 2 * Math.PI * r;
  let offset = 0;
  const arcs = c.segments
    .map((s, i) => {
      if (s.value <= 0) return '';
      const len = (s.value / total) * C;
      const gap = segs.length > 1 ? 1.5 : 0;
      const el = `<circle class="s${(i % 5) + 1}" cx="70" cy="70" r="${r}" fill="none" stroke-width="20" stroke-dasharray="${Math.max(len - gap, 0.5).toFixed(2)} ${(C - Math.max(len - gap, 0.5)).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
      offset += len;
      return el;
    })
    .join('');
  const desc = c.segments.map((s) => `${s.label}: ${byFmt(s.value, c.format)}`).join(', ');
  return `<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(desc)}"><g transform="rotate(-90 70 70)">${arcs}</g></svg>${legend(
    c.segments.map((s) => ({ label: s.label, value: byFmt(s.value, c.format), share: num((s.value / total) * 100, 1) + '%' })),
  )}</div>`;
}

function line(c: Extract<Chart, { type: 'line' }>): string {
  const n = c.xLabels.length;
  if (n < 2 || !c.series.length) return '';
  const W = 640;
  const H = 260;
  const L = 52;
  const R = 10;
  const T = 10;
  const B = 26;
  // Build drawn values (cumulative when stacked).
  const drawn: number[][] = [];
  c.series.forEach((s, i) => {
    drawn.push(s.values.map((v, j) => (c.stacked && i > 0 ? drawn[i - 1][j] + v : v)));
  });
  const all = drawn.flat().filter(Number.isFinite);
  const max = niceMax(Math.max(...all, 0));
  const rawMin = Math.min(...all, 0);
  const min = rawMin < 0 ? -niceMax(-rawMin) : 0;
  const x = (j: number) => L + (j / (n - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = 4;
  let grid = '';
  for (let t = 0; t <= ticks; t++) {
    const v = min + ((max - min) * t) / ticks;
    const yy = y(v).toFixed(1);
    grid += `<line class="grid${v === 0 ? ' zero' : ''}" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="tick" x="${L - 8}" y="${yy}" dy="0.32em" text-anchor="end">${esc(compact(v, c.format))}</text>`;
  }
  const maxLabels = 6;
  const stepX = Math.max(1, Math.ceil((n - 1) / maxLabels));
  let xl = '';
  for (let j = 0; j < n; j += stepX) {
    const anchor = j === 0 ? 'start' : j >= n - 1 ? 'end' : 'middle';
    xl += `<text class="tick" x="${x(j).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}">${esc(c.xLabels[j])}</text>`;
  }
  const path = (vals: number[]) => vals.map((v, j) => `${j ? 'L' : 'M'}${x(j).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  let marks = '';
  for (let i = drawn.length - 1; i >= 0; i--) {
    const cls = `s${(i % 5) + 1}`;
    const top = drawn[i];
    if (c.stacked) {
      const base = i > 0 ? drawn[i - 1] : top.map(() => 0);
      const area = path(top) + base.map((v, j) => `L${x(n - 1 - j).toFixed(1)} ${y(base[n - 1 - j]).toFixed(1)}`).join('') + 'Z';
      marks += `<path class="area ${cls}" d="${area}"/>`;
    } else if (i === 0 && drawn.length === 1) {
      marks += `<path class="area soft ${cls}" d="${path(top)}L${x(n - 1).toFixed(1)} ${y(Math.max(min, 0)).toFixed(1)}L${x(0).toFixed(1)} ${y(Math.max(min, 0)).toFixed(1)}Z"/>`;
    }
    marks += `<path class="ln ${cls}" d="${path(top)}"/>`;
    if (!c.stacked || i === drawn.length - 1) {
      marks += `<circle class="dot ${cls}" cx="${x(n - 1).toFixed(1)}" cy="${y(top[n - 1]).toFixed(1)}" r="3.5"/>`;
    }
  }
  const desc = c.series.map((s) => `${s.label}: ${byFmt(s.values[0], c.format)} to ${byFmt(s.values[n - 1], c.format)}`).join('; ');
  const data = esc(JSON.stringify({ x: c.xLabels, s: c.series.map((s) => ({ l: s.label, v: s.values.map((v) => byFmt(v, c.format)) })), L, R, W }));
  return `<div class="linechart" data-chart="${data}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}">${grid}${xl}${marks}<line class="cursor" y1="${T}" y2="${H - B}" x1="0" x2="0" hidden/></svg><div class="tip" hidden></div>${
    c.series.length > 1 || c.stacked ? legend(c.series.map((s) => ({ label: s.label, value: byFmt(s.values[n - 1], c.format) }))) : ''
  }</div>`;
}

function bars(c: Extract<Chart, { type: 'bars' }>): string {
  const max = Math.max(...c.bars.map((b) => Math.abs(b.value)), 0);
  if (max <= 0) return '';
  return `<div class="bars">${c.bars
    .map(
      (b, i) =>
        `<div class="bar-row"><span class="bar-label">${esc(b.label)}</span><span class="bar-track"><span class="bar-fill s${(i % 5) + 1}" style="width:${Math.max((Math.abs(b.value) / max) * 100, 0.5).toFixed(1)}%"></span></span><span class="bar-val">${esc(b.display ?? byFmt(b.value, c.format))}</span></div>`,
    )
    .join('')}</div>`;
}

function gauge(c: Extract<Chart, { type: 'gauge' }>): string {
  const span = c.max - c.min;
  if (span <= 0) return '';
  let from = c.min;
  const bands = c.bands
    .map((b) => {
      const to = Math.min(b.to, c.max);
      const w = ((to - from) / span) * 100;
      const el = `<span class="band tone-${b.tone}" style="width:${w.toFixed(2)}%"><span class="band-label">${esc(b.label)}</span></span>`;
      from = to;
      return el;
    })
    .join('');
  const pos = Math.min(Math.max((c.value - c.min) / span, 0), 1) * 100;
  return `<div class="gauge" role="img" aria-label="Value ${esc(num(c.value, 1))} on a scale from ${esc(num(c.min))} to ${esc(num(c.max))}"><div class="gauge-track">${bands}<span class="gauge-mark" style="left:${pos.toFixed(2)}%"></span></div></div>`;
}

export function renderChart(c?: Chart): string {
  if (!c) return '';
  if (c.type === 'donut') return donut(c);
  if (c.type === 'line') return line(c);
  if (c.type === 'bars') return bars(c);
  if (c.type === 'gauge') return gauge(c);
  return '';
}

// ---------- Results ----------

export function renderResult(r: Result): string {
  if ('error' in r) {
    return `<div class="res-error" role="alert"><strong>Check your inputs</strong><p>${esc(r.error)}</p></div>`;
  }
  const tone = r.primary.tone ? ` tone-${r.primary.tone}` : '';
  let html = `<div class="res-primary${tone}"><div class="res-label">${esc(r.primary.label)}</div><div class="res-value">${esc(r.primary.value)}</div>${
    r.primary.sub ? `<div class="res-sub">${esc(r.primary.sub)}</div>` : ''
  }</div>`;
  if (r.summary) html += `<p class="res-summary">${esc(r.summary)}</p>`;
  const chart = renderChart(r.chart);
  if (chart && r.chart?.type === 'gauge') html += chart;
  if (r.items?.length) {
    html += `<dl class="res-items">${r.items
      .map(
        (it) =>
          `<div${it.tone ? ` class="tone-${it.tone}"` : ''}><dt>${esc(it.label)}${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</dt><dd>${esc(it.value)}</dd></div>`,
      )
      .join('')}</dl>`;
  }
  if (chart && r.chart?.type !== 'gauge') {
    html += `<figure class="chart">${r.chartTitle ? `<figcaption>${esc(r.chartTitle)}</figcaption>` : ''}${chart}</figure>`;
  }
  const chart2 = renderChart(r.chart2);
  if (chart2) html += `<figure class="chart">${r.chart2Title ? `<figcaption>${esc(r.chart2Title)}</figcaption>` : ''}${chart2}</figure>`;
  if (r.notes?.length) html += `<ul class="res-notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
  return html;
}

export const TABLE_PREVIEW_ROWS = 12;

export function renderTable(t: ResultTable | undefined, showAll: boolean): string {
  if (!t || !t.rows.length) return '';
  const rows = showAll ? t.rows : t.rows.slice(0, TABLE_PREVIEW_ROWS);
  const more = t.rows.length - rows.length;
  return `<div class="sec-head"><h2>${esc(t.title)}</h2><button type="button" class="btn btn-quiet" data-act="csv"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 2v8m0 0L5 7m3 3l3-3M3 13h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg> Download CSV</button></div>
<div class="table-wrap"><table class="data"><thead><tr>${t.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map((c, i) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`)
    .join('')}</tbody></table></div>${
    more > 0 ? `<button type="button" class="btn btn-quiet table-more" data-act="table-all">Show all ${t.rows.length} rows</button>` : ''
  }${t.note ? `<p class="table-note">${esc(t.note)}</p>` : ''}`;
}

export function renderSteps(steps?: string[]): string {
  if (!steps?.length) return '';
  return `<details class="steps" open><summary><h2>Show the math</h2><span class="steps-hint">with your numbers</span></summary><ol>${steps
    .map((s) => `<li>${esc(s)}</li>`)
    .join('')}</ol></details>`;
}

export interface WhatIfRow {
  label: string;
  value: string;
  delta?: string;
  tone?: 'good' | 'bad' | 'neutral';
}

export function renderWhatIf(rows: WhatIfRow[], headline: string): string {
  if (!rows.length) return '';
  return `<div class="sec-head"><h2>What if…</h2><span class="sec-sub">How ${esc(headline.toLowerCase())} changes</span></div><div class="whatif">${rows
    .map(
      (r) =>
        `<div class="wi"><span class="wi-label">${esc(r.label)}</span><span class="wi-val">${esc(r.value)}</span>${
          r.delta ? `<span class="wi-delta tone-${r.tone ?? 'neutral'}">${esc(r.delta)}</span>` : '<span class="wi-delta"></span>'
        }</div>`,
    )
    .join('')}</div>`;
}
