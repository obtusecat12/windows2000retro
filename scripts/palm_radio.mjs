// Printed AM/FM tuning window and acoustic grille, physical dimensions in mm.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const dial = [];
const tick = (x, y, l, c) => dial.push(`<path d="M${x} ${y}v${l}" fill="none" stroke="${c}" stroke-width=".25"/>`);
const label = (x, y, s, t, c = '#ece6cc') =>
  dial.push(`<text x="${x}" y="${y}" font-family="DejaVu Sans" font-size="${s}" fill="${c}">${t}</text>`);
async function write(name, w, h, parts) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 8}" height="${h * 8}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`;
  const page = await browser.newPage({ viewport: { width: w * 8, height: h * 8 } });
  await page.setContent('<style>body{margin:0}</style>' + svg);
  await page.screenshot({ omitBackground: true, path: 'public/palm/' + name + '.png' });
  await page.close();
}
dial.push('<rect width="95" height="36" fill="#213c42"/>');
for (let i = 0; i <= 80; i++) {
  tick(10 + i, 7, i % 5 === 0 ? 5 : 2, '#fff9d0');
  tick(10 + i, 18, i % 10 === 0 ? -4 : -2, '#ed9653');
}
for (let i = 0; i < 6; i++) label(8 + 15.4 * i, 5.9, 4, 88 + i * 4);
for (const [x, n] of [
  [8, 53],
  [26, 60],
  [42, 80],
  [59, 100],
  [72, 130],
  [84, 160],
])
  label(x, 23, 3.65, n, '#f3b768');
label(1, 11, 4, 'FM');
label(1, 18, 4, 'AM', '#f3b768');
label(3, 32, 5, 'WAVE   •   207');
label(57, 31.6, 3.2, 'SPLASH   RESISTANT');
await write('tuner', 95, 36, dial);
const holes = ['<rect width="112" height="112" fill="#c6c6af"/>'];
for (let j = 0; j < 43; j++)
  for (let i = 0; i < 43; i++) {
    const x = i * 2.55 + 1.7 + (j % 2) * 1.28,
      y = 2.1 + j * 2.55;
    if (Math.hypot(x - 56, y - 56) < 53) holes.push(`<circle cx="${x}" cy="${y}" r=".91" fill="#313737"/>`);
  }
await write('grille', 112, 112, holes);
dial.length = 0;
label(9, 7, 6, 'VOLUME', '#314844');
label(61, 7, 6, 'TUNING', '#314844');
dial.push('<path d="M0 4h6m31 0h20m31 0h9" fill="none" stroke="#47625b" stroke-width=".55"/>');
await write('dial-legend', 97, 9, dial);
await browser.close();
