// A small, safe math expression evaluator for the scientific calculator (no eval).
// Supports + - × ÷ ^ ( ) ! %, functions, constants π and e, and implicit multiplication such as 2π or 3(4+1).

export type AngleMode = 'deg' | 'rad';

const FUNCS: Record<string, (x: number, mode: AngleMode) => number> = {
  sin: (x, m) => Math.sin(m === 'deg' ? (x * Math.PI) / 180 : x),
  cos: (x, m) => Math.cos(m === 'deg' ? (x * Math.PI) / 180 : x),
  tan: (x, m) => Math.tan(m === 'deg' ? (x * Math.PI) / 180 : x),
  asin: (x, m) => (m === 'deg' ? (Math.asin(x) * 180) / Math.PI : Math.asin(x)),
  acos: (x, m) => (m === 'deg' ? (Math.acos(x) * 180) / Math.PI : Math.acos(x)),
  atan: (x, m) => (m === 'deg' ? (Math.atan(x) * 180) / Math.PI : Math.atan(x)),
  ln: (x) => Math.log(x),
  log: (x) => Math.log10(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  exp: (x) => Math.exp(x),
};

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new Error('Factorial needs a whole number that is 0 or more');
  if (n > 170) throw new Error('That factorial is too large to display');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

type Token = { t: 'num'; v: number } | { t: 'op'; v: string } | { t: 'fn'; v: string } | { t: 'lp' } | { t: 'rp' };

function tokenize(src: string, ans: number): Token[] {
  const s = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt').toLowerCase();
  const out: Token[] = [];
  let i = 0;
  const push = (tok: Token) => {
    // Implicit multiplication: 2π, 3(…), (…)(…), 2sin(…)
    const prev = out[out.length - 1];
    const startsValue = tok.t === 'num' || tok.t === 'fn' || tok.t === 'lp';
    const endsValue = prev && (prev.t === 'num' || prev.t === 'rp' || (prev.t === 'op' && (prev.v === '!' || prev.v === '%')));
    if (startsValue && endsValue) out.push({ t: 'op', v: '*' });
    out.push(tok);
  };
  while (i < s.length) {
    const rest = s.slice(i);
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/.exec(rest);
    if (num) {
      push({ t: 'num', v: parseFloat(num[0]) });
      i += num[0].length;
      continue;
    }
    const word = /^[a-zπ]+/.exec(rest);
    if (word) {
      const w = word[0];
      if (w === 'pi' || w === 'π') push({ t: 'num', v: Math.PI });
      else if (w === 'e') push({ t: 'num', v: Math.E });
      else if (w === 'ans') push({ t: 'num', v: ans });
      else if (FUNCS[w]) push({ t: 'fn', v: w });
      else throw new Error(`Unknown name “${w}”`);
      i += w.length;
      continue;
    }
    const c = s[i];
    if (c === '(') push({ t: 'lp' });
    else if (c === ')') out.push({ t: 'rp' });
    else if ('+-*/^!%'.includes(c)) out.push({ t: 'op', v: c });
    else throw new Error(`Unexpected “${c}”`);
    i++;
  }
  return out;
}

export function evaluateExpression(src: string, mode: AngleMode = 'deg', ans = 0): number {
  const toks = tokenize(src, ans);
  if (!toks.length) throw new Error('Enter a calculation');
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && (peek() as { v: string }).v === v;

  function primary(): number {
    const tok = toks[p++];
    if (!tok) throw new Error('The calculation is incomplete');
    if (tok.t === 'num') return tok.v;
    if (tok.t === 'fn') {
      if (peek()?.t !== 'lp') throw new Error(`Put parentheses after ${tok.v}`);
      p++;
      const arg = expr();
      if (peek()?.t === 'rp') p++;
      return FUNCS[tok.v](arg, mode);
    }
    if (tok.t === 'lp') {
      const v = expr();
      if (peek()?.t === 'rp') p++; // a missing closing parenthesis is forgiven
      return v;
    }
    throw new Error('The calculation is incomplete');
  }
  function postfix(): number {
    let v = primary();
    for (;;) {
      if (isOp('!')) { p++; v = factorial(v); }
      else if (isOp('%')) { p++; v = v / 100; }
      else return v;
    }
  }
  function power(): number {
    const base = postfix();
    if (isOp('^')) { p++; return Math.pow(base, unary()); } // right-associative
    return base;
  }
  function unary(): number {
    if (isOp('-')) { p++; return -unary(); }
    if (isOp('+')) { p++; return unary(); }
    return power();
  }
  function term(): number {
    let v = unary();
    while (isOp('*') || isOp('/')) {
      const op = (toks[p++] as { v: string }).v;
      const r = unary();
      if (op === '/' && r === 0) throw new Error('Cannot divide by zero');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as { v: string }).v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const result = expr();
  if (p < toks.length) throw new Error('Check the parentheses and operators');
  if (Number.isNaN(result)) throw new Error('That is not defined for real numbers');
  if (!Number.isFinite(result)) throw new Error('The result is too large to display');
  return result;
}

/** 12 significant digits, floating-point noise removed, exponent form for very large or small numbers. */
export function formatResult(n: number): string {
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-9) return n.toExponential(9).replace(/\.?0+e/, 'e').replace('e+', 'e');
  const r = Number(n.toPrecision(12));
  return r.toLocaleString('en-US', { maximumFractionDigits: 12 });
}
