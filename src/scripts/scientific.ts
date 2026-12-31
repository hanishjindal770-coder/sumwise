import { evaluateExpression, formatResult, type AngleMode } from '../lib/expression';

const root = document.querySelector<HTMLElement>('[data-sci]');
if (root) {
  const input = root.querySelector<HTMLInputElement>('#sci-input')!;
  const preview = root.querySelector<HTMLElement>('#sci-preview')!;
  const tape = root.querySelector<HTMLElement>('#sci-tape')!;
  const modeBtn = root.querySelector<HTMLButtonElement>('[data-key="mode"]')!;
  let mode: AngleMode = 'deg';
  let ans = 0;
  let memory = 0;
  let justEvaluated = false;
  type Line = { expr: string; result: string };
  let history: Line[] = [];
  try {
    history = JSON.parse(localStorage.getItem('sw:sci') ?? '[]');
  } catch {}

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function paintTape() {
    tape.innerHTML = history.length
      ? history.map((h, i) => `<li><button type="button" data-recall="${i}" title="Reuse this result"><span>${esc(h.expr)}</span><strong>${esc(h.result)}</strong></button></li>`).join('')
      : '<li class="sci-empty">Your calculations appear here. Click one to reuse its result.</li>';
    tape.scrollTop = tape.scrollHeight;
  }
  function livePreview() {
    if (!input.value.trim()) {
      preview.textContent = '';
      preview.classList.remove('err');
      return;
    }
    try {
      preview.textContent = '= ' + formatResult(evaluateExpression(input.value, mode, ans));
      preview.classList.remove('err');
    } catch {
      preview.textContent = '';
    }
  }
  function insert(text: string) {
    if (justEvaluated && /^[\d.(πe]|^(sin|cos|tan|asin|acos|atan|ln|log|sqrt|abs)/.test(text)) input.value = '';
    justEvaluated = false;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    const pos = start + text.length;
    input.setSelectionRange(pos, pos);
    livePreview();
  }
  function equals() {
    const expr = input.value.trim();
    if (!expr) return;
    try {
      const value = evaluateExpression(expr, mode, ans);
      const result = formatResult(value);
      ans = value;
      history.push({ expr, result });
      history = history.slice(-30);
      try {
        localStorage.setItem('sw:sci', JSON.stringify(history));
      } catch {}
      paintTape();
      input.value = String(Number(value.toPrecision(12)));
      preview.textContent = '';
      justEvaluated = true;
    } catch (e) {
      preview.textContent = (e as Error).message;
      preview.classList.add('err');
    }
  }
  const current = () => {
    try {
      return evaluateExpression(input.value || '0', mode, ans);
    } catch {
      return 0;
    }
  };

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const recall = t.closest<HTMLElement>('[data-recall]');
    if (recall) {
      justEvaluated = false;
      insert(history[Number(recall.dataset.recall)].result.replace(/,/g, ''));
      input.focus({ preventScroll: true });
      return;
    }
    const key = t.closest<HTMLElement>('[data-key]')?.dataset.key;
    if (!key) return;
    if (key === '=') equals();
    else if (key === 'ac') {
      input.value = '';
      preview.textContent = '';
      justEvaluated = false;
    } else if (key === 'del') {
      justEvaluated = false;
      const pos = input.selectionStart ?? input.value.length;
      if (pos > 0) {
        input.value = input.value.slice(0, pos - 1) + input.value.slice(pos);
        input.setSelectionRange(pos - 1, pos - 1);
      }
      livePreview();
    } else if (key === 'mode') {
      mode = mode === 'deg' ? 'rad' : 'deg';
      modeBtn.textContent = mode.toUpperCase();
      modeBtn.setAttribute('aria-label', `Angle mode: ${mode === 'deg' ? 'degrees' : 'radians'}. Click to switch.`);
      livePreview();
    } else if (key === 'mc') memory = 0;
    else if (key === 'm+') memory += current();
    else if (key === 'm-') memory -= current();
    else if (key === 'mr') insert(String(Number(memory.toPrecision(12))));
    else if (key === 'clear-tape') {
      history = [];
      try {
        localStorage.removeItem('sw:sci');
      } catch {}
      paintTape();
    } else insert(key);
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  });
  input.addEventListener('input', () => {
    justEvaluated = false;
    livePreview();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      equals();
    } else if (e.key === 'Escape') {
      input.value = '';
      preview.textContent = '';
    } else if (justEvaluated && /^[\d.(]$/.test(e.key)) {
      input.value = '';
      justEvaluated = false;
    } else justEvaluated = false;
  });
  paintTape();
}
