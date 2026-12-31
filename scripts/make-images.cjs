// Generates og.png and the app icons into public/. Run once, or again after changing the brand: node scripts/make-images.cjs
const { chromium } = require('playwright');
const path = require('path');
const name = process.argv[2] || 'PrudentCalc';
(async () => {
  const b = await chromium.launch();
  const shot = async (html, w, h, file) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(html);
    await p.screenshot({ path: path.join(__dirname, '../public', file) });
    await p.close();
  };
  const mark = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 26 26"><rect width="26" height="26" rx="6" fill="#0d6b4a"/><path d="M7.5 10.25h11M7.5 15.75h11" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>`;
  await shot(
    `<body style="margin:0;width:1200px;height:630px;background:#fff;font-family:system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;display:flex;flex-direction:column;justify-content:space-between;padding:72px 80px;box-sizing:border-box;border-top:14px solid #0d6b4a">
      <div style="display:flex;align-items:center;gap:20px;font-size:44px;font-weight:800;letter-spacing:-1.5px;color:#15201b">${mark(64)}${name}</div>
      <div><div style="font-size:84px;font-weight:800;letter-spacing:-3.5px;line-height:1.04;color:#15201b">Free calculators<br>that show their work</div>
      <div style="margin-top:28px;font-size:32px;color:#47554e">Money · Taxes · Health · Math · Dates · Home projects</div></div></body>`,
    1200, 630, 'og.png');
  const icon = (s) => `<body style="margin:0;background:#0d6b4a"><svg width="${s}" height="${s}" viewBox="0 0 26 26"><rect width="26" height="26" fill="#0d6b4a"/><path d="M7.5 10.25h11M7.5 15.75h11" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg></body>`;
  await shot(icon(512), 512, 512, 'icon-512.png');
  await shot(icon(192), 192, 192, 'icon-192.png');
  await shot(icon(180), 180, 180, 'apple-touch-icon.png');
  await b.close();
})();
