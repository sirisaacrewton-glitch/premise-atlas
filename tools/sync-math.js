// 数学サイト（summa-mathematica）から、原稿が引用している定理を data/math.json に写す：node tools/sync-math.js
// 隣に summa-mathematica の clone が要る。引用しているラベルだけを取り出し、前回との違いを表示する。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { root, site, pages, MATH_INLINE, MATH_BLOCK } = require('./lib.js');
const M = path.resolve(root, site.math);
const Core = require(path.join(M, 'site-core.js')), C = require(path.join(M, 'config.js'));
const L = JSON.parse(fs.readFileSync(path.join(M, 'labels.json'), 'utf8')).labels;
const want = new Set();
for (const p of pages()) for (const re of [MATH_INLINE, MATH_BLOCK]) for (const m of p.body.matchAll(re)) want.add(m[1]);

const text = n => (n.children || []).filter(c => c.kind === 'md').map(c => c.text).join('\n\n').trim();
// 数学サイトの参照は、名前か「定理 2.3」の形の文字にする
const plain = s => s.replace(/\\label\{[^}]*\}/g, '')
  .replace(/\\(?:ref|see|eqref|nameref|fullref|tref|numref)(?:\[([^\]]*)\])?\{([^}]+)\}/g, (_, name, l) => {
    const d = L[l] || L[l.replace(/\.[^.]*$/, '')];
    if (name) return name;
    if (!d) throw new Error('数学サイトにない参照: ' + l);
    return d.title || ((C.ENVIRONMENTS[d.type] || {}).name || '') + ' ' + d.num;
  });
const cache = {};
function tree(page) {
  return cache[page] ||= Core.parseBlocks(fs.readFileSync(path.join(M, page), 'utf8')
    .match(/<script type="text\/markdown" id="source">\n([\s\S]*?)<\/script>/)[1]);
}
const items = {};
for (const label of [...want].sort()) {
  const d = L[label];
  if (!d || d.status !== 'defined') throw new Error('数学サイトに定義のないラベル: ' + label);
  const t = tree(d.page), kids = t.children;
  let statement = '', plainWords = '';
  if (d.type === 'page') plainWords = kids[0].text.trim().split('\n\n')[0];
  else {
    const i = kids.findIndex(n => n.label === label);
    if (i < 0) throw new Error(label + ': 環境が見つからない（節の見出しは引用できない）');
    statement = text(kids[i]);
    // 直後の「意図・直感」を使う（間にあってよいのは証明・例だけ）
    for (let j = i + 1; j < kids.length; j++) {
      const n = kids[j];
      if (n.kind === 'md') { if (n.text.trim()) break; continue; }
      if (n.type === 'intuition') { plainWords = text(n); break; }
      if (n.type !== 'proof' && n.type !== 'example') break;
    }
  }
  items[label] = {
    type: d.type === 'page' ? '記事' : C.ENVIRONMENTS[d.type].name, num: d.num || '', title: d.title,
    page: t.page.title, url: d.page + '#' + label, statement: plain(statement), plain: plain(plainWords)
  };
}
const out = path.join(root, 'data/math.json');
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { items: {} };
for (const k of new Set([...Object.keys(items), ...Object.keys(old.items)])) {
  const a = JSON.stringify(old.items[k]), b = JSON.stringify(items[k]);
  if (a !== b) console.log(!a ? '追加' : !b ? '削除' : '変更（本文の説明と食い違わないか確かめる）', k);
}
const used = Object.values(items).map(i => i.statement + i.plain).join(' ');
const macros = Object.fromEntries(Object.entries(C.KATEX_MACROS).filter(([k]) => used.includes(k)));
const commit = cp.execSync('git rev-parse --short HEAD', { cwd: M }).toString().trim();
fs.writeFileSync(out, JSON.stringify({ commit, macros, items }, null, 2) + '\n');
console.log(`${Object.keys(items).length} 件（summa-mathematica ${commit}）`);
