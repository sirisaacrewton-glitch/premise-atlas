// 原稿を読む共通部品（build.js と sync-math.js が使う）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const site = JSON.parse(read('data/site.json'));
function pages() {
  return Object.keys(site.kinds).flatMap(kind => {
    const dir = path.join(root, kind);
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort().map(f => {
      const raw = read(kind + '/' + f), m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
      if (!m) throw new Error(`${kind}/${f}: 先頭に --- で囲んだ JSON の設定がない`);
      return { kind, id: kind + '/' + f.slice(0, -3), meta: JSON.parse(m[1]), body: m[2] };
    });
  });
}
const MATH_INLINE = /\{\{math:([a-z]+:[a-z0-9-]+)(?:\|([^}]+))?\}\}/g;
const MATH_BLOCK = /^:::math ([a-z]+:[a-z0-9-]+)$/gm;
module.exports = { root, read, site, pages, MATH_INLINE, MATH_BLOCK };
