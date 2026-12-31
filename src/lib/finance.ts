// Loan and time-value-of-money helpers shared by the finance calculators.

/** Level payment for a fully amortizing loan. `ratePct` is the annual rate in percent. */
export function payment(principal: number, ratePct: number, months: number): number {
  if (months <= 0) return 0;
  const r = ratePct / 100 / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export interface AmortRow {
  month: number;
  payment: number;
  principal: number;
  interest: number;
  extra: number;
  balance: number;
}

export interface Amortization {
  rows: AmortRow[];
  payment: number;
  totalInterest: number;
  totalPaid: number;
  months: number;
}

/** Month-by-month schedule. `extra` is an additional principal payment made every month. */
export function amortize(principal: number, ratePct: number, months: number, extra = 0): Amortization {
  const r = ratePct / 100 / 12;
  const pmt = payment(principal, ratePct, months);
  const rows: AmortRow[] = [];
  let balance = principal;
  let totalInterest = 0;
  let totalPaid = 0;
  for (let m = 1; m <= months && balance > 0.005; m++) {
    const interest = balance * r;
    let princ = pmt - interest;
    let ex = extra;
    if (princ + ex > balance) {
      princ = Math.min(princ, balance);
      ex = Math.max(0, balance - princ);
    }
    balance -= princ + ex;
    if (balance < 0.005) balance = 0;
    totalInterest += interest;
    totalPaid += interest + princ + ex;
    rows.push({ month: m, payment: interest + princ, principal: princ, interest, extra: ex, balance });
  }
  return { rows, payment: pmt, totalInterest, totalPaid, months: rows.length };
}

/** Roll a monthly schedule up into years. */
export function byYear(rows: AmortRow[]): { year: number; principal: number; interest: number; extra: number; balance: number }[] {
  const out: { year: number; principal: number; interest: number; extra: number; balance: number }[] = [];
  for (const row of rows) {
    const y = Math.ceil(row.month / 12);
    let cur = out[y - 1];
    if (!cur) {
      cur = { year: y, principal: 0, interest: 0, extra: 0, balance: 0 };
      out.push(cur);
    }
    cur.principal += row.principal;
    cur.interest += row.interest;
    cur.extra += row.extra;
    cur.balance = row.balance;
  }
  return out;
}

/**
 * Future value with regular deposits.
 * @param start       starting balance
 * @param deposit     deposit made every period
 * @param ratePct     annual rate in percent
 * @param years       number of years
 * @param perYear     deposits and compounding periods per year (12 = monthly)
 * @param atStart     deposits made at the start of each period
 */
export function futureValue(start: number, deposit: number, ratePct: number, years: number, perYear = 12, atStart = false): number {
  const n = Math.round(years * perYear);
  const r = ratePct / 100 / perYear;
  if (r === 0) return start + deposit * n;
  const growth = Math.pow(1 + r, n);
  return start * growth + deposit * ((growth - 1) / r) * (atStart ? 1 + r : 1);
}

/** Months needed to pay off `balance` at `ratePct` with a fixed monthly `pay`. Infinity if the payment never covers interest. */
export function monthsToPayoff(balance: number, ratePct: number, pay: number): number {
  const r = ratePct / 100 / 12;
  if (balance <= 0) return 0;
  if (r === 0) return balance / pay;
  if (pay <= balance * r) return Infinity;
  return -Math.log(1 - (balance * r) / pay) / Math.log(1 + r);
}

/** Solve for the periodic rate that makes f(rate) = 0, by bisection. Returns NaN if no sign change. */
export function solveRate(f: (r: number) => number, lo = 0, hi = 1): number {
  let flo = f(lo);
  let fhi = f(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return NaN;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (flo * fm <= 0) {
      hi = mid;
      fhi = fm;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}
