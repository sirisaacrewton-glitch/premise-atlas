// Markdown を同じ場所の HTML にする：node tools/build.js（README.md は index.html になる）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const { marked } = require(path.join(root, 'vendor/marked.min.js'));
const katex = require(path.join(root, 'vendor/katex/katex.min.js'));
const SKIP = new Set(['vendor', 'tools', '.git']);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const css = `:root{color-scheme:light dark;--bg:#fff;--fg:#1f2328;--sub:#59636e;--line:#d8dee4;--head:#f3f5f7;--link:#0b5cad}
@media(prefers-color-scheme:dark){:root{--bg:#15181c;--fg:#e4e7ea;--sub:#a0a8b1;--line:#363c43;--head:#1f242a;--link:#7db7f5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.9 "Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif}
main,nav{max-width:46rem;margin:0 auto;padding:0 1rem}nav{padding-top:1rem;font-size:.9rem}main{padding-bottom:4rem;overflow-wrap:anywhere}
h1{font-size:1.7rem;line-height:1.4}h2{font-size:1.3rem;margin-top:3rem;border-bottom:1px solid var(--line);padding-bottom:.3rem}h3{font-size:1.08rem;margin-top:2rem}
a{color:var(--link)}blockquote{margin:1rem 0;padding:.1rem 1rem;background:var(--head);color:var(--sub);font-size:.92rem}
.tbl{overflow-x:auto;margin:1.2rem 0}table{border-collapse:collapse;width:100%;font-size:.92rem;line-height:1.65}th,td{border:1px solid var(--line);padding:.5rem .65rem;text-align:left;vertical-align:top;min-width:6.5rem}th{background:var(--head)}
.katex-display{overflow-x:auto;overflow-y:hidden}`;
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    SKIP.has(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) :
    e.name.endsWith('.md') && e.name !== 'CLAUDE.md' ? [path.join(d, e.name)] : []);
}
for (const f of walk(root)) {
  const src = fs.readFileSync(f, 'utf8'), maths = [];
  const keep = (tex, displayMode) => `@@M${maths.push(katex.renderToString(tex.trim(), { displayMode, throwOnError: true })) - 1}@@`;
  let html = marked.parse(src
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => keep(t, true))
    .replace(/\$([^$\n]+)\$/g, (_, t) => keep(t, false)));
  html = html.replace(/@@M(\d+)@@/g, (_, i) => maths[i])
    .replace(/href="(?!https?:)([^"]+)\.md"/g, (_, p) => `href="${p === 'README' ? 'index' : p}.html"`)
    .replace(/<table>/g, '<div class="tbl"><table>').replace(/<\/table>/g, '</table></div>');
  const out = f.replace(/README\.md$/, 'index.md').replace(/\.md$/, '.html');
  const up = path.relative(path.dirname(f), root) || '.';
  const title = src.match(/^# (.+)$/m)[1];
  fs.writeFileSync(out, `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="stylesheet" href="${up}/vendor/katex/katex.min.css"><style>${css}</style></head>
<body><nav><a href="${up}/index.html">前提の地図</a></nav><main>
${html}</main></body></html>
`);
  console.log(path.relative(root, out));
}
