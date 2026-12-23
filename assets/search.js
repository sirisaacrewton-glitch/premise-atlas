/* サイト内検索。Summa Mathematica の検索から、読みがなでの一致・語の現れ方による段・あいまい検索を受け継いだもの。
   Node からも読み込める（tools/test-search.js）。 */
(function (g) {
  'use strict';
  // 全角半角・大文字小文字・カタカナとひらがなの違いをなくす
  const fold = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s+/g, ' ').trim();
  // かなをそろえない形。本文で「デマ」が「…までまっすぐ」に当たるのを防ぐ
  const plain = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const kata = s => s.replace(/[\u3041-\u3096]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const isKana = s => /^[\u3041-\u309fー]+$/.test(s);
  let rows, words;
  function prepare(data) {
    words = data.words.map(w => w.map(fold));
    rows = data.rows.map((e, i) => ({ e, i, h: fold(e.h), k: fold(e.k), x: fold(e.x), y: plain(e.x), p: fold(e.p + ' ' + (e.in || '')) }));
  }
  // 語 → [その語, 同じ組の言い換え…]。ひらがなは 2 文字から読みの前方一致でも引く
  function alts(t) {
    const out = new Set([t]);
    for (const w of words) if (w.some(v => v === t || (isKana(t) && t.length > 1 && isKana(v) && v.startsWith(t)))) w.forEach(v => isKana(v) || out.add(v)); // 読みは入力との照合だけに使う（「のう」が「…のうち」に当たるのを防ぐ）
    return [...out];
  }
  const grams = s => { const o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; };
  function dice(a, b) { if (!a.size || !b.size) return 0; let n = 0; a.forEach(x => b.has(x) && n++); return 2 * n / (a.size + b.size); }
  const ORDER = { page: 3, sec: 2, math: 1, src: 0 };
  function search(q, type) {
    const terms = fold(q).split(' ').filter(Boolean);
    if (!terms.length) return { hits: [], count: {}, fuzzy: false, marks: [] };
    const T = terms.map(alts), whole = fold(q), typed = plain(q).split(' ').filter(Boolean);
    // 本文での一致：かなだけの語は、入力したとおりの形かカタカナの形だけを数える
    const inBody = (r, t, i) => !isKana(t) ? r.x.includes(t) : r.y.includes(typed[i]) || r.y.includes(kata(t));
    const near = r => T.flat().reduce((n, v) => n + (isKana(v) ? 0 : r.x.split(v).length - 1), 0);
    // exact: 入力した語そのもの、any: 言い換えも含む
    const exact = s => terms.every(t => s.includes(t)), any = s => T.every(a => a.some(v => s.includes(v)));
    let hits = [], fuzzy = false;
    for (const r of rows) {
      const names = r.h + ' ' + r.k, allText = names + ' ' + r.p + ' ' + r.x;
      let s = 0;
      if (r.h === whole) s = 60;                                  // 題と一致
      else if (exact(r.h)) s = 50 + 5 * whole.length / r.h.length; // 題が語を含む
      else if (any(r.h)) s = 42;                                   // 題の言い換え
      else if (any(names)) s = 40;                                 // 別名
      else if (terms.every((t, i) => inBody(r, t, i))) s = 20 + Math.min(5, r.x.split(terms[0]).length - 1);
      else if (terms.every((t, i) => (names + ' ' + r.p).includes(t) || inBody(r, t, i))) s = 12;
      else if (T.every((a, i) => a.some(v => v === terms[i] ? (names + ' ' + r.p).includes(v) || inBody(r, v, i) : allText.includes(v)))) s = 8 + Math.min(3, near(r) / 2);
      if (s && r.e.t === 'src') s = Math.min(s, 10);              // 典拠は本文の後に出す
      if (s) hits.push({ r, s: s + ORDER[r.e.t] });
    }
    if (!hits.length && whole.length > 2) {
      fuzzy = true;
      const a = grams(whole);
      for (const r of rows) {
        const d = Math.max(dice(a, grams(r.h)), ...(r.k ? r.k.split(' ').map(k => dice(a, grams(k))) : [0]), ...words.filter(w => dice(a, grams(w[0])) > .45 || w.some(v => dice(a, grams(v)) > .6)).map(w => w.some(v => r.h.includes(v)) ? .6 : 0));
        if (d > .3) hits.push({ r, s: d * 10 + ORDER[r.e.t] / 10 });
      }
    }
    const count = {};
    hits.forEach(h => count[h.r.e.t] = (count[h.r.e.t] || 0) + 1);
    if (type) hits = hits.filter(h => h.r.e.t === type);
    hits.sort((a, b) => b.s - a.s || a.r.i - b.r.i);
    return { hits: hits.map(h => h.r.e), count, fuzzy, marks: [...new Set(T.flat())].sort((a, b) => b.length - a.length) };
  }
  // 元の文字列の中の一致箇所 [始まり, 終わり]。1 文字ずつ正規化して位置を対応させる
  function spans(text, marks) {
    let f = '', pos = [];
    [...text].reduce((i, ch) => { for (const c of fold(ch) || ' ') { f += c; pos.push([i, i + ch.length]); } return i + ch.length; }, 0);
    const out = [];
    for (let i = 0; i < f.length;) {
      const m = marks.find(m => f.startsWith(m, i));
      if (m) { out.push([pos[i][0], pos[i + m.length - 1][1]]); i += m.length; } else i++;
    }
    return out;
  }
  g.PASearch = { prepare, search, spans, fold };
  if (typeof module === 'object') module.exports = g.PASearch;
})(typeof window === 'object' ? window : globalThis);
