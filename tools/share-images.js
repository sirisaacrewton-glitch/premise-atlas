// SNS 用の画像（1200×630）を作る：node tools/share-images.js
const fs = require('fs'), path = require('path');
const { root, pages } = require('./lib.js');
const { chromium } = require('playwright');
const site = JSON.parse(fs.readFileSync(path.join(root, 'data/site.json'), 'utf8')), icon = fs.readFileSync(path.join(root, 'assets/icon.svg'), 'utf8').replace('<svg ', '<svg class="icon" ');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pillar = (x, name, fill, ink) => `<g><path fill="${fill}" d="M${x - 36} 0h72v230h-72zM${x - 46} 0h92v18h-92zM${x - 46} 212h92v18h-92z"/><path d="M${x + 14} 18h22v194h-22z" opacity=".13"/><g fill="${ink}" text-anchor="middle" font-size="34">${[...name].map((c, i, a) => `<text x="${x}" y="${127 + (i - (a.length - 1) / 2) * 42}">${esc(c)}</text>`).join('')}</g></g>`;
const page = (lines, slab, names) => `<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=block"><style>*{margin:0}body{width:1200px;height:630px;background:#f0f0ee;color:#17161a;font-family:"Dela Gothic One";position:relative;overflow:hidden}h1{position:absolute;left:64px;top:56px;font-size:62px;line-height:1.4;font-weight:400}p{position:absolute;left:122px;bottom:22px;font-size:26px;color:#fff}svg{position:absolute;inset:0}.icon{inset:auto auto 9px 48px;width:64px;height:64px}</style><h1>${lines.map(esc).join('<br>')}</h1><svg viewBox="0 0 1200 630" font-family="Dela Gothic One"><path fill="#17161a" d="M0 548h1200v82H0z"/><g transform="translate(0 318)">${pillar(850, names[1], '#c9c8c3', '#17161a')}${pillar(1040, names[2], '#c9c8c3', '#17161a')}</g><g transform="translate(400 594) rotate(-90)">${pillar(92, names[0], '#c9341a', '#fff')}</g><path fill="#17161a" d="M690 248h440v70H690z"/><text x="910" y="294" fill="#fff" font-size="31" text-anchor="middle">${esc(slab)}</text></svg>${icon}<p>${esc(site.name)}</p></html>`;
(async () => {
  const b = await chromium.launch(), dir = path.join(root, 'assets/share');
  fs.mkdirSync(dir, { recursive: true });
  const all = pages().filter(p => p.meta.share && p.meta.grounds);
  const one = async (name, lines, m) => {
    const t = await b.newPage({ viewport: { width: 1200, height: 630 } });
    await t.setContent(page(lines, m.short, m.grounds.map(g => g.name)), { waitUntil: 'networkidle' });
    if (!await t.evaluate(async () => (await document.fonts.load('40px "Dela Gothic One"', document.body.innerText)).length)) throw new Error('フォントを読み込めない');
    await t.evaluate(() => document.fonts.ready);
    await t.screenshot({ path: path.join(dir, name + '.png') });
    console.log(name + '.png');
  };
  for (const p of all) await one(path.basename(p.id), p.meta.share, p.meta);
  if (all[0]) await one('index', ['その「正しい」、', '何に支えられてる？'], all[0].meta);
  await b.close();
})();
