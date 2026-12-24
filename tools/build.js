// 原稿（Markdown）からサイトを作る：node tools/build.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { root, read, site, pages, MATH_INLINE, MATH_BLOCK } = require('./lib.js');
const { marked } = require(path.join(root, 'vendor/marked.min.js'));
const katex = require(path.join(root, 'vendor/katex/katex.min.js'));
const math = JSON.parse(read('data/math.json'));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const strip = h => h.replace(/<math[\s\S]*?<\/math>/g, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const ver = f => crypto.createHash('md5').update(read(f)).digest('hex').slice(0, 8);

// Markdown → HTML。数式と引用は先に置き換えて守り、最後に戻す
function md(src, extra = s => s) {
  const box = [], keep = h => `@@${box.push(h) - 1}@@`;
  const tex = (t, displayMode) => keep(katex.renderToString(t.trim(), { displayMode, throwOnError: true, macros: { ...math.macros } }));
  src = extra(src, keep)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => tex(t, true))
    .replace(/\$([^$\n]+)\$/g, (_, t) => tex(t, false));
  let h = marked.parse(src);
  while (/@@\d+@@/.test(h)) h = h.replace(/<p>@@(\d+)@@<\/p>|@@(\d+)@@/g, (_, a, b) => box[a ?? b]);
  // 表：スマホでは 1 行を 1 枚のカードにするので、各セルに見出しを付ける
  return h.replace(/<table>([\s\S]*?)<\/table>/g, (_, t) => {
    const heads = [...t.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map(m => esc(strip(m[1])));
    let i = 0;
    return `<div class="tbl"><table>${t.replace(/<td/g, () => `<td data-l="${heads[i++ % heads.length]}"`)}</table></div>`;
  });
}
const quote = l => { if (!math.items[l]) throw new Error(`data/math.json にない引用: ${l}（node tools/sync-math.js を実行）`); return math.items[l]; };
const mathName = q => `${q.type}${q.num ? ' ' + q.num : ''}`;
function mathBlock(l) {
  const q = quote(l);
  return `<figure class="mq" id="q-${l.replace(':', '-')}"><figcaption><span>数学サイトから引用</span><strong>${esc(q.title)}</strong></figcaption>
${q.plain ? md(q.plain) : ''}${q.statement ? `<details><summary>正確な主張（${mathName(q)}）</summary>${md(q.statement)}</details>` : ''}
<a class="go" href="${esc(site.mathUrl + q.url)}">証明を読む</a></figure>`;
}

// テーマ別の一覧：メニュー・トップページ・記事の末尾で使う（並びは data/site.json の themes）
const all = pages(), byId = Object.fromEntries(all.map(p => [p.id, p]));
const listed = site.themes.flatMap(t => t.pages);
for (const id of listed) if (!byId[id]) throw new Error('data/site.json の themes にある原稿がない: ' + id);
for (const p of all) if (listed.filter(x => x === p.id).length !== 1) throw new Error('data/site.json の themes に、ちょうど一回書く: ' + p.id);
const row = (id, up, here) => `<a href="${up}${id}.html"${here ? ' aria-current="page"' : ''}><strong>${esc(byId[id].meta.title)}</strong><span>「${esc(byId[id].meta.short)}」</span></a>`;
function menu(up, cur, secs) {
  return `<dialog class="drawer" id="menu" aria-labelledby="menu-t"><div class="slide"><nav class="sheet" aria-labelledby="menu-t"><div class="mhead"><h2 id="menu-t">メニュー</h2><button type="button" id="menu-x" autofocus>閉じる</button></div>
<a class="top" href="${up}index.html"${cur === 'index' ? ' aria-current="page"' : ''}>トップページ</a>
${site.themes.map(t => `<h3>${esc(t.name)}</h3><ul>${t.pages.map(id => `<li><a href="${up}${id}.html"${id === cur ? ' aria-current="page"' : ''}>${esc(byId[id].meta.title)}</a>${id === cur && secs ? `<details class="msec"><summary>このページの中</summary><div>${secs}</div></details>` : ''}</li>`).join('')}</ul>`).join('')}</nav></div></dialog>`;
}
// 記事の末尾：同じテーマの記事と、次に読む記事
function related(p) {
  const t = site.themes.find(t => t.pages.includes(p.id)), next = listed[(listed.indexOf(p.id) + 1) % listed.length];
  const rest = t.pages.filter(id => id !== p.id && id !== next);
  return `<nav class="rel" aria-label="続けて読む"><h2>続けて読む</h2><p>次の記事</p><ul class="rows"><li class="next">${row(next, '../')}</li></ul>${rest.length ? `<p>「${esc(t.name)}」のほかの記事</p><ul class="rows">${rest.map(id => `<li>${row(id, '../')}</li>`).join('')}</ul>` : ''}</nav>`;
}

const index = [], cards = {};
function renderPage(p) {
  const up = '../', [main, srcPart = ''] = p.body.split(/^## 典拠.*$/m);
  const sources = {};
  let conf = '';
  for (const line of srcPart.split('\n')) {
    const m = line.match(/^- \[([A-D])(\d+)\] (.+)$/);
    if (m) sources[m[1] + m[2]] = { c: m[1], html: md(m[3]).replace(/^<p>|<\/p>\s*$/g, '') };
    else if (line.trim() && !/^\*\*[A-D]：/.test(line)) conf += line + '\n';
  }
  const usedSrc = new Set();
  const refs = s => s.replace(/\[([A-D]\d+)\](?!\()([。、）]?)/g, (_, k, end) => {
    if (!sources[k]) throw new Error(`${p.id}: 典拠 ${k} がない`);
    usedSrc.add(k);
    return `<span class="nb"><a class="src c${k[0]}" href="#src-${k}" data-card="src-${k}" aria-label="典拠 ${k}">${k}</a>${end}</span>`;
  });
  const extra = (s, keep) => s
    .replace(MATH_BLOCK, (_, l) => '\n' + keep(mathBlock(l)) + '\n')
    .replace(MATH_INLINE, (_, l, t) => { const q = quote(l); return keep(`<a class="ml" href="${esc(site.mathUrl + q.url)}" data-card="math-${l.replace(':', '-')}">${esc(t || q.title)}</a>`); });
  // 見出しで区切る（検索の単位）
  const secs = [{ id: '', title: '', text: '' }];
  for (const line of main.trim().split('\n')) {
    const h = line.match(/^(##+) (.+?)(?: \{#([a-z0-9-]+)\})?$/);
    if (h) secs.push({ level: h[1].length, title: h[2], id: h[3] || 's' + secs.length, text: '' });
    else secs[secs.length - 1].text += line + '\n';
  }
  let html = '', parent = '';
  for (const s of secs) {
    const body = refs(md(s.text, extra));
    if (s.level) html += `<h${s.level} id="${s.id}">${esc(s.title)}</h${s.level}>\n`;
    html += body;
    if (s.level === 2) parent = s.title;
    if (strip(body)) index.push({ t: 'sec', h: s.title || p.meta.title, in: s.level === 3 ? parent : '', p: p.meta.title, u: p.id + '.html' + (s.id ? '#' + s.id : ''), x: strip(body) });
  }
  for (const k of Object.keys(sources)) if (!usedSrc.has(k)) throw new Error(`${p.id}: 使われていない典拠 ${k}`);
  for (const m of p.body.matchAll(MATH_BLOCK)) quote(m[1]);
  const labels = new Set([...p.body.matchAll(MATH_INLINE), ...p.body.matchAll(MATH_BLOCK)].map(m => m[1]));
  const local = {};
  for (const l of labels) {
    const q = quote(l);
    local['math-' + l.replace(':', '-')] = `<p class="k">数学サイト・${esc(mathName(q))}</p><h2>${esc(q.title)}</h2>${md(q.plain || q.statement)}<a class="go" href="${esc(site.mathUrl + q.url)}">証明を読む</a>`;
    if (!cards[l]) { cards[l] = 1; index.push({ t: 'math', h: q.title, p: '数学サイト', u: site.mathUrl + q.url, x: strip(md(q.plain || q.statement)), from: p.id + '.html' }); }
  }
  const list = Object.entries(sources).map(([k, s]) => {
    local['src-' + k] = `<p class="k"><b class="src c${s.c}">${k}</b> ${esc(site.confidence[s.c])}</p><p>${s.html}</p>`;
    index.push({ t: 'src', h: strip(s.html).slice(0, 90), p: p.meta.title, u: `${p.id}.html#src-${k}`, x: strip(s.html), c: s.c });
    return `<li id="src-${k}"><b class="src c${s.c}">${k}</b><div>${s.html}</div></li>`;
  }).join('\n');
  index.push({ t: 'page', h: p.meta.title, p: site.kinds[p.kind].name, u: p.id + '.html', x: p.meta.hook, k: (p.meta.keywords || []).join(' ') });
  const nav = secs.filter(s => s.level === 2).map(s => `<a href="#${s.id}">${esc(p.meta.nav?.[s.id] || s.title)}</a>`).join('');
  const n = Object.values(sources).reduce((a, s) => (a[s.c] = (a[s.c] || 0) + 1, a), {});
  const count = Object.keys(site.confidence).map(c => `<li><b class="src c${c}">${c}</b>${esc(site.confidence[c])}<strong>${n[c] || 0}件</strong></li>`).join('');
  return shell({
    up, secs: nav + '<a href="#sources">典拠</a>', id: p.id, title: p.meta.title, desc: p.meta.hook, body: `
<header class="hero"><div class="wrap split"><div><p class="kind">${site.kinds[p.kind].name}</p><h1>${heading(p.meta)}</h1><p class="hook">${esc(p.meta.hook)}</p>${p.meta.notice ? `<p class="notice">${esc(p.meta.notice)}</p>` : ''}</div>${tower(p)}</div></header>
<nav class="toc" aria-label="目次"><div class="scroll">${nav}<a href="#sources">典拠</a></div></nav>
<main class="prose">${html}
<h2 id="sources">典拠</h2><ul class="conf">${count}</ul>${md(conf)}<ol class="srcs">${list}</ol></main>
${related(p)}`,
    data: { cards: local }
  });
}
const heading = m => (m.lines || [m.title]).map(l => `<span>${esc(l)}</span>`).join('');

// 柱の塔：根拠を柱、信念を上の板として描く。崩れる条件を選ぶと柱が倒れる
function tower(p) {
  const g = p.meta.grounds;
  if (!g) return '';
  if (g.length !== 3) throw new Error(p.id + ': 塔の柱は 3 本');
  const X = [92, 210, 328];
  const pillars = g.map((x, i) => {
    const ch = [...x.name], y0 = 196 - (ch.length - 1) * 17;
    return `<g class="pillar p${i}" data-i="${i}"><rect x="${X[i] - 32}" y="112" width="64" height="180"/><path d="M${X[i] + 14} 112h18v180h-18z" class="shade"/><path d="M${X[i] - 40} 276h80v16h-80zM${X[i] - 40} 112h80v14h-80z"/><text text-anchor="middle">${ch.map((c, j) => `<tspan x="${X[i]}" y="${y0 + j * 34 + 12}">${esc(c)}</tspan>`).join('')}</text></g>`;
  }).join('');
  const opts = g.map((x, i) => `<fieldset class="p${i}"><legend>${esc(x.claim)}</legend>${x.breaks.map((b, j) => `<label><input type="checkbox" data-i="${i}" id="brk-${i}-${j}"><span>${esc(b)}</span></label>`).join('')}</fieldset>`).join('');
  return `<section class="tower" aria-label="前提の塔" data-names="${esc(JSON.stringify(g.map(x => x.name)))}"${p.meta.say ? ` data-say="${esc(JSON.stringify(p.meta.say))}"` : ''}>
<svg viewBox="0 0 420 330" role="img" aria-label="「${esc(p.meta.title)}」という板を、${g.map(x => x.name).join('・')}の 3 本の柱が支える図">${pillars}<path class="ground" d="M-900 292h2220v38H-900z"/><g class="slab"><rect x="24" y="52" width="372" height="60"/><path class="shade" d="M24 98h372v14H24z"/><text x="210" y="86" text-anchor="middle">${esc(p.meta.short)}</text></g></svg>
<div class="ctl"><p class="ask">こうなると、どの柱が倒れる？</p>${opts}<p class="say" role="status">3 本とも立っている。条件を選んでみよう。</p></div></section>`;
}

function shell({ up, title, desc, body, secs = '', id = 'index', data = {} }) {
  const img = `assets/share/${path.basename(id)}.png`, hasImg = fs.existsSync(path.join(root, img));
  const imgHash = hasImg && crypto.createHash('md5').update(fs.readFileSync(path.join(root, img))).digest('hex').slice(0, 8);
  const full = title === site.name ? `${title}　${site.tagline}` : `${title} | ${site.name}`;
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="${id === 'index' ? 'website' : 'article'}"><meta property="og:site_name" content="${esc(site.name)}"><meta property="og:url" content="${site.url}${id === 'index' ? '' : id + '.html'}">${hasImg ? `<meta property="og:image" content="${site.url}${img}?v=${imgHash}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#17161a" media="(prefers-color-scheme:dark)">
<link rel="icon" href="${up}assets/icon.svg?v=${ver('assets/icon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@400;700;900&display=swap">
<link rel="stylesheet" href="${up}vendor/katex/katex.min.css"><link rel="stylesheet" href="${up}assets/style.css?v=${ver('assets/style.css')}">
</head><body data-up="${up}">
<div class="bar"><div class="wrap"><button type="button" class="menu" id="menu-open" aria-haspopup="dialog" aria-expanded="false" aria-controls="menu"><i aria-hidden="true"></i>メニュー</button><a class="brand" href="${up}index.html"><img src="${up}assets/icon.svg?v=${ver('assets/icon.svg')}" alt="" width="28" height="28">${esc(site.name)}</a><button type="button" class="find" id="find">さがす<kbd>/</kbd></button></div></div>
${body}
<footer><div class="wrap"><p>「${esc(site.name)}」は、ふだん意識せずに使っている判断の近道や、社会の仕組みが「何を前提にしているか」を調べるノートです。</p><p>論証が崩れることと、結論が誤りであることは別です。数学の証明は<a href="${site.mathUrl}">Summa Mathematica</a>にあります。</p></div></footer>
${menu(up, id, secs)}
<div id="card" class="card" popover="auto"></div>
<dialog id="search" aria-labelledby="search-t" closedby="any"><h1 id="search-t" class="sr">サイト内をさがす</h1>
<form method="dialog"><input type="search" id="q" autocomplete="off" enterkeyhint="search" placeholder="例：たすうけつ、同調、3分の2" aria-label="さがす言葉" aria-controls="hits"><button aria-label="閉じる">閉じる</button></form>
<div class="types" role="group" aria-label="種類でしぼる"></div><p id="info" role="status"></p><ol id="hits"></ol><p id="more"></p></dialog>
<script>window.PA=${JSON.stringify({ mathUrl: site.mathUrl, ...data }).replace(/</g, '\\u003c')}</script>
<script src="${up}assets/search.js?v=${ver('assets/search.js')}"></script><script src="${up}assets/site.js?v=${ver('assets/site.js')}"></script>
</body></html>
`;
}

for (const p of all) { fs.writeFileSync(path.join(root, p.id + '.html'), renderPage(p)); console.log(p.id + '.html'); }
const feat = all.find(p => p.id === site.featured);
const chips = site.themes.map(t => `<a href="#${t.id}">${esc(t.name)}<span>${t.pages.length}</span></a>`).join('');
const shelf = site.themes.map(t => `<section id="${t.id}"><h2>${esc(t.name)}</h2><ul class="rows">${t.pages.map(id => `<li>${row(id, '')}</li>`).join('')}</ul></section>`).join('')
  + (site.planned.length ? `<section><h2>準備中</h2><ul class="rows soon">${site.planned.map(x => `<li>${esc(x.title)}</li>`).join('')}</ul></section>` : '');
fs.writeFileSync(path.join(root, 'index.html'), shell({
  up: '', title: site.name, desc: 'ふだん意識せずに使っている判断の近道や、当たり前に動く社会の仕組みが、何を前提にしていて、何が起こると崩れるのかを調べるノート。', body: `
<header class="hero"><div class="wrap split"><div><h1><span>その「正しい」、</span><span>柱を抜いても</span><span>立っていられる？</span></h1><p class="hook">「みんなが賛成したから」「選挙で決まったから」。私たちは毎日、考える手間を省く近道を使っている。近道はたいてい役に立つが、前提が崩れると行き先を間違える。塔の柱を倒して試してみよう。</p><a class="btn" href="${feat.id}.html">「${esc(feat.meta.title)}」を読む</a></div>${tower(feat)}</div></header>
<main><div class="wrap"><nav class="chips" aria-label="テーマから選ぶ"><p>記事は ${all.length} 本。気になるテーマから</p><div>${chips}</div></nav><div class="shelf">${shelf}</div></div>
<section class="how"><div class="wrap"><h2>どこまで確かめたかを、隠さない</h2><p>本文の印は典拠の確認度です。押すと、出どころと確かめ方が見られます。</p><ul class="conf">${Object.entries(site.confidence).map(([c, t]) => `<li><b class="src c${c}">${c}</b>${esc(t)}</li>`).join('')}</ul></div></section></main>` }));
console.log('index.html');
fs.writeFileSync(path.join(root, 'assets/search-index.js'), 'window.PA_INDEX=' + JSON.stringify({ words: JSON.parse(read('data/words.json')), rows: index }) + ';\n');
console.log(`検索の項目 ${index.length} 件`);
