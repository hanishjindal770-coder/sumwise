import type { CalcLogic, CalcPage, ResultItem, Values } from '../lib/types';
import { num, pct, usd0 } from '../lib/format';

function clean(rows: Values[], fallback: string) {
  return (rows ?? [])
    .map((r, i) => ({ name: String(r.name ?? '').trim() || `${fallback} ${i + 1}`, value: Number(r.value) || 0 }))
    .filter((r) => r.value > 0);
}

const signed = (n: number) => (n < 0 ? '−' : '') + usd0(Math.abs(n));

export const calc: CalcLogic = {
  fields: [
    {
      id: 'assets',
      label: 'Assets (what you own)',
      type: 'rows',
      addLabel: 'Add asset',
      maxRows: 25,
      columns: [
        { id: 'name', label: 'Asset', type: 'text', default: '', placeholder: 'e.g. Brokerage account' },
        { id: 'value', label: 'Current value', type: 'number', default: 0, min: 0, max: 1000000000000, prefix: '$', optional: true },
      ],
      default: [
        { name: 'Home', value: 400000 },
        { name: 'Retirement accounts', value: 95000 },
        { name: 'Cash and savings', value: 18000 },
        { name: 'Vehicles', value: 22000 },
        { name: 'Other investments', value: 12000 },
      ],
    },
    {
      id: 'debts',
      label: 'Liabilities (what you owe)',
      type: 'rows',
      addLabel: 'Add liability',
      maxRows: 25,
      columns: [
        { id: 'name', label: 'Liability', type: 'text', default: '', placeholder: 'e.g. Student loan' },
        { id: 'value', label: 'Balance owed', type: 'number', default: 0, min: 0, max: 1000000000000, prefix: '$', optional: true },
      ],
      default: [
        { name: 'Mortgage', value: 290000 },
        { name: 'Auto loan', value: 14000 },
        { name: 'Student loans', value: 21000 },
        { name: 'Credit cards', value: 3500 },
      ],
    },
  ],
  compute(v) {
    const assets = clean(v.assets as Values[], 'Asset');
    const debts = clean(v.debts as Values[], 'Liability');
    if (!assets.length && !debts.length) return { error: 'Enter the value of at least one asset or the balance of at least one liability.' };
    const totalA = assets.reduce((a, r) => a + r.value, 0);
    const totalD = debts.reduce((a, r) => a + r.value, 0);
    const net = totalA - totalD;
    const ratio = totalA > 0 ? (totalD / totalA) * 100 : 0;
    const biggestA = assets.slice().sort((a, b) => b.value - a.value)[0];
    const biggestD = debts.slice().sort((a, b) => b.value - a.value)[0];
    const tone = net > 0 ? 'good' : net < 0 ? 'bad' : 'neutral';

    const items: ResultItem[] = [
      { label: 'Total assets', value: usd0(totalA), hint: `${num(assets.length)} ${assets.length === 1 ? 'item' : 'items'}` },
      { label: 'Total liabilities', value: usd0(totalD), hint: `${num(debts.length)} ${debts.length === 1 ? 'item' : 'items'}` },
    ];
    if (totalA > 0) {
      items.push({
        label: 'Debt-to-asset ratio',
        value: pct(ratio, 1),
        hint: ratio <= 100 ? `You owe ${num(ratio, 0)} cents for every dollar you own` : 'You owe more than you own',
        tone: ratio < 50 ? 'good' : ratio <= 100 ? 'warn' : 'bad',
      });
    }
    if (biggestA) items.push({ label: 'Largest asset', value: biggestA.name, hint: `${usd0(biggestA.value)}, ${pct((biggestA.value / totalA) * 100, 0)} of assets` });
    if (biggestD) items.push({ label: 'Largest liability', value: biggestD.name, hint: `${usd0(biggestD.value)}, ${pct((biggestD.value / totalD) * 100, 0)} of debt` });

    const list = (rows: { name: string; value: number }[]) => rows.map((r) => usd0(r.value)).join(' + ');
    return {
      primary: {
        label: 'Net worth',
        value: signed(net),
        n: net,
        fmt: 'usd0',
        tone,
        sub: `${usd0(totalA)} in assets − ${usd0(totalD)} in liabilities`,
      },
      summary:
        net >= 0
          ? `You own ${usd0(totalA)} and owe ${usd0(totalD)}, so your net worth is ${usd0(net)}.`
          : `You owe ${usd0(totalD)} and own ${usd0(totalA)}, so your net worth is negative by ${usd0(-net)}.`,
      items,
      chart: {
        type: 'bars',
        format: 'usd0',
        bars: [
          { label: 'Assets', value: totalA },
          { label: 'Liabilities', value: totalD },
          { label: 'Net worth', value: net, display: signed(net) },
        ],
      },
      chartTitle: 'Assets, liabilities and net worth',
      chart2: assets.length > 1 ? { type: 'donut', format: 'usd0', segments: assets.slice(0, 25).map((r) => ({ label: r.name, value: r.value })) } : undefined,
      chart2Title: 'What your assets are made of',
      table: {
        title: 'Balance sheet',
        columns: ['Item', 'Type', 'Amount', 'Share of its total'],
        rows: [
          ...assets.map((r) => [r.name, 'Asset', usd0(r.value), pct((r.value / totalA) * 100, 1)]),
          ...debts.map((r) => [r.name, 'Liability', '−' + usd0(r.value), pct((r.value / totalD) * 100, 1)]),
          ['Net worth', '', signed(net), ''],
        ],
      },
      steps: [
        `Total assets = ${assets.length ? list(assets) : '$0'} = ${usd0(totalA)}`,
        `Total liabilities = ${debts.length ? list(debts) : '$0'} = ${usd0(totalD)}`,
        `Net worth = ${usd0(totalA)} − ${usd0(totalD)} = ${signed(net)}`,
        ...(totalA > 0 ? [`Debt-to-asset ratio = ${usd0(totalD)} ÷ ${usd0(totalA)} = ${pct(ratio, 1)}`] : []),
      ],
    };
  },
};

export const page: CalcPage = {
  slug: 'net-worth-calculator',
  name: 'Net Worth Calculator',
  category: 'investing',
  title: 'Net Worth Calculator: Add Up Assets and Liabilities',
  description:
    'Calculate your net worth by listing what you own and what you owe. See total assets, total liabilities, your debt-to-asset ratio and a personal balance sheet.',
  intro: 'List your assets and debts to see your net worth, how your assets are split, and how much of what you own is financed by debt.',
  aliases: ['personal net worth', 'assets minus liabilities', 'personal balance sheet', 'net worth tracker', 'what is my net worth'],
  formula: 'Net worth = Total assets − Total liabilities\n\nDebt-to-asset ratio = Total liabilities ÷ Total assets × 100',
  sections: [
    {
      heading: 'How to calculate your net worth',
      html: `<ol>
<li><strong>List your assets at today’s value.</strong> Use what each item would sell for now, not what you paid. Add or remove rows to fit your situation.</li>
<li><strong>List your liabilities at the payoff balance.</strong> Use the current amount owed from your latest statement, not the original loan amount or the monthly payment.</li>
<li><strong>Subtract.</strong> Assets minus liabilities is your net worth.</li>
</ol>
<p>Rows left at zero are ignored. Nothing you type is sent anywhere; the calculation runs in your browser.</p>`,
    },
    {
      heading: 'What to include',
      html: `<table>
<tr><th>Assets</th><th>Liabilities</th></tr>
<tr><td>Checking, savings, CDs and cash</td><td>Mortgage and home equity loans</td></tr>
<tr><td>Retirement accounts: 401(k), 403(b), IRA, pension cash value</td><td>Auto loans</td></tr>
<tr><td>Brokerage accounts, stocks, bonds, funds, crypto</td><td>Student loans</td></tr>
<tr><td>Home and other real estate at market value</td><td>Credit card balances</td></tr>
<tr><td>Vehicles at resale value</td><td>Personal loans and medical debt</td></tr>
<tr><td>Business ownership, cash-value life insurance, HSA balance</td><td>Unpaid taxes and money owed to family</td></tr>
</table>
<p>Leave out income, since it is not something you own yet, and everyday belongings unless they have real resale value. Be consistent between one check and the next so the trend means something.</p>`,
    },
    {
      heading: 'Worked example',
      html: `<p>A household owns a $400,000 home, $95,000 in retirement accounts, $18,000 in cash, vehicles worth $22,000 and $12,000 in other investments.</p>
<ul>
<li>Total assets = 400,000 + 95,000 + 18,000 + 22,000 + 12,000 = <strong>$547,000</strong></li>
<li>They owe $290,000 on the mortgage, $14,000 on a car, $21,000 in student loans and $3,500 on credit cards. Total liabilities = <strong>$328,500</strong></li>
<li>Net worth = 547,000 − 328,500 = <strong>$218,500</strong></li>
<li>Debt-to-asset ratio = 328,500 ÷ 547,000 = 60.1%</li>
</ul>
<p>The home is 73% of assets, and home equity ($110,000) is half of the net worth. That is common, and it is worth knowing: equity cannot pay bills without selling or borrowing.</p>`,
    },
    {
      heading: 'How to use the number',
      html: `<ul>
<li><strong>Track the trend.</strong> One reading matters less than the direction. Recalculating every three to twelve months shows whether you are moving forward.</li>
<li><strong>Negative is normal early on.</strong> Recent graduates with student loans often start below zero. What matters is that the figure rises as debts are paid down and savings build.</li>
<li><strong>Two levers.</strong> Net worth rises when you add assets (saving, investing, appreciation) or reduce debts. Paying $500 off a loan raises net worth by exactly as much as saving $500.</li>
<li><strong>Look at liquidity too.</strong> A high net worth held mostly in a house or a retirement account does not replace an emergency fund in cash.</li>
</ul>
<p>To plan the debt side, see the <a href="/debt-payoff-calculator/">debt payoff calculator</a>. To project the asset side, see the <a href="/investment-calculator/">investment calculator</a>.</p>`,
    },
  ],
  faqs: [
    {
      q: 'What is net worth?',
      a: 'Net worth is everything you own minus everything you owe. If your assets total $250,000 and your debts total $180,000, your net worth is $70,000.',
    },
    {
      q: 'Does my home count toward net worth?',
      a: 'Yes. List the home at its current market value as an asset and the mortgage balance as a liability. The difference between them is your home equity.',
    },
    {
      q: 'Should I include my 401(k) and IRA?',
      a: 'Yes, at the current balance. Keep in mind that traditional 401(k) and IRA withdrawals are taxed as income, so the spendable value is lower than the balance shown.',
    },
    {
      q: 'Is it bad to have a negative net worth?',
      a: 'It means you owe more than you own, which is common for people with student loans or a new mortgage. It becomes a concern when it keeps falling or is driven by high-interest debt such as credit cards.',
    },
    {
      q: 'How often should I calculate my net worth?',
      a: 'Once or twice a year is enough for most people. Checking more often mostly shows short-term market swings in investment and home values.',
    },
    {
      q: 'Is net worth the same as income?',
      a: 'No. Income is what you earn over a period. Net worth is what you have accumulated at a point in time. A high earner who spends everything can have a lower net worth than a moderate earner who saves steadily.',
    },
  ],
  related: ['debt-payoff-calculator', 'debt-to-income-calculator', 'investment-calculator', 'retirement-calculator', 'savings-goal-calculator', 'mortgage-calculator'],
  updated: '2026-12-30',
};
