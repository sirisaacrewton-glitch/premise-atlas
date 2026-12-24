(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const up = document.body.dataset.up;

  /* 柱の塔 */
  for (const t of $$('.tower')) {
    const names = JSON.parse(t.dataset.names), tell = JSON.parse(t.dataset.say || 'null'), svg = $('svg', t), say = $('.say', t);
    const draw = () => {
      const down = names.map((_, i) => $$(`input[data-i="${i}"]`, t).some(x => x.checked));
      const left = names.filter((_, i) => !down[i]);
      $$('.pillar', t).forEach((p, i) => p.classList.toggle('down', down[i]));
      // 板：両端の片方だけが残ると傾き、全部倒れると落ちる
      svg.dataset.state = !left.length ? 'fallen' : left.length > 1 || !down[1] ? 'ok' : down[0] ? 'left' : 'right';
      const gone = names.filter((_, i) => down[i]);
      say.textContent = left.length === 3 ? '3 本とも立っている。条件を選んでみよう。'
        : tell ? (left.length ? tell[0].replace('{left}', left.join('」と「')).replace('{down}', gone.join('」と「')) : tell[1])
        : left.length ? `まだ「${left.join('」と「')}」の意味では支えられる。でも、「${gone.join('」や「')}」の意味では、そのままでは言えない。`
        : 'この場面では、3 つのどの意味でも支えられない。ただし、決まった内容が誤りだと決まるわけではない。';
    };
    t.addEventListener('change', draw); draw();
  }

  /* 引用と典拠のカード：マウスは重ねる、キーボードはフォーカス、指はタップで開く */
  const card = $('#card'), cards = window.PA.cards || {}, canPop = 'showPopover' in card;
  let timer, owner;
  const close = () => { if (canPop && card.matches(':popover-open')) card.hidePopover(); owner = null; };
  function open(a) {
    clearTimeout(timer);
    if (owner === a) return;
    close(); owner = a;
    card.innerHTML = cards[a.dataset.card]; // ビルドで作った自分のサイトの HTML
    card.showPopover();
    if (matchMedia('(max-width:640px)').matches) { card.style.cssText = ''; return; }
    const r = a.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    card.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
    card.style.top = (r.bottom + h + 12 < innerHeight || r.top < h + 12 ? Math.min(r.bottom + 8, Math.max(8, innerHeight - h - 8)) : r.top - h - 8) + 'px';
  }
  if (canPop) {
    let touch = false;
    document.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; }, true);
    for (const a of $$('a[data-card]')) {
      if (!cards[a.dataset.card]) continue;
      a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { clearTimeout(timer); timer = setTimeout(open, 250, a); } });
      a.addEventListener('pointerleave', () => { clearTimeout(timer); timer = setTimeout(close, 300); });
      a.addEventListener('focus', () => { if (a.matches(':focus-visible') && !touch) open(a); });
      a.addEventListener('click', e => { if (touch) { e.preventDefault(); owner = null; open(a); } else close(); });
    }
    card.addEventListener('pointerenter', () => clearTimeout(timer));
    card.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') timer = setTimeout(close, 300); });
    card.addEventListener('toggle', e => { if (e.newState === 'closed') owner = null; });
  }

  /* 目次の現在地 */
  const toc = $('.toc .scroll');
  if (toc) {
    const links = $$('a', toc), heads = links.map(a => document.getElementById(a.hash.slice(1)));
    let now, wait;
    const mark = () => {
      wait = 0;
      let i = heads.findLastIndex(h => h.getBoundingClientRect().top < 140);
      if (i === now) return;
      now = i;
      links.forEach((a, j) => j === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
      if (links[i]) toc.scrollTo({ left: links[i].offsetLeft - 24 });
    };
    addEventListener('scroll', () => { wait ||= requestAnimationFrame(mark); }, { passive: true }); mark();
  }

  /* メニュー：開くときは滑り込ませ、画面の外へ出きってから閉じる */
  const drawer = $('#menu'), slide = $('.slide', drawer), sheet = $('.sheet', drawer), opener = $('#menu-open');
  const away = () => slide.scrollTo({ left: slide.scrollWidth });
  let ready = false; // 開く途中の「まだ見えていない」を、閉じ終わりと取り違えない
  const io = new IntersectionObserver(es => {
    const r = es.at(-1).intersectionRatio;
    if (r > .5) ready = true;
    else if (r < .01 && ready && drawer.open) drawer.close();
  }, { root: drawer, threshold: [.01, .51, 1] });
  io.observe(sheet);
  opener.onclick = () => {
    ready = false; drawer.showModal(); opener.setAttribute('aria-expanded', 'true');
    const cur = $('a[aria-current=page]', sheet);
    const at = cur && cur.getBoundingClientRect().top - sheet.getBoundingClientRect().top + sheet.scrollTop;
    sheet.scrollTop = at > sheet.clientHeight - 200 ? at - sheet.clientHeight / 2 : 0; // 今のページが下に隠れるときだけ送る
    if (CSS.supports('scroll-initial-target', 'nearest')) return slide.scrollTo({ left: 0 });
    slide.scrollTo({ left: slide.scrollWidth, behavior: 'instant' });
    requestAnimationFrame(() => requestAnimationFrame(() => slide.scrollTo({ left: 0 })));
  };
  $('#menu-x').onclick = away;
  drawer.addEventListener('click', e => {
    if (!sheet.contains(e.target)) away();
    else if (e.target.closest('a')) drawer.close(); // 同じページの節へも、すぐ飛べるように
  });
  drawer.addEventListener('cancel', e => { if (e.cancelable) { e.preventDefault(); away(); } });
  drawer.addEventListener('close', () => opener.setAttribute('aria-expanded', 'false'));

  /* 検索 */
  const dlg = $('#search'), q = $('#q'), hits = $('#hits'), info = $('#info'), more = $('#more'), types = $('.types');
  const TYPE = { page: 'ページ', sec: '本文', math: '数学の定理', src: '典拠' };
  let state = 0, type = '';
  function load() {
    if (state) return;
    state = 1; info.textContent = '読み込んでいます…';
    const s = document.createElement('script');
    s.src = up + 'assets/search-index.js';
    s.onload = () => { state = 2; PASearch.prepare(window.PA_INDEX); run(); };
    s.onerror = () => { state = 0; s.remove(); info.textContent = '検索の準備ができませんでした。通信を確かめて、開き直してください。'; };
    document.head.append(s);
  }
  function marked(el, text, marks, from = 0, to = text.length) {
    let i = from;
    for (const [a, b] of PASearch.spans(text, marks)) {
      if (a < i || b > to) continue;
      const m = document.createElement('mark'); m.textContent = text.slice(a, b);
      el.append(text.slice(i, a), m); i = b;
    }
    el.append(text.slice(i, to));
  }
  function run() {
    if (state !== 2) return;
    const text = q.value.trim(), res = PASearch.search(text, type);
    hits.replaceChildren(); more.replaceChildren();
    const total = Object.values(res.count).reduce((a, b) => a + b, 0);
    types.replaceChildren(...(total ? ['', ...Object.keys(TYPE).filter(t => res.count[t])] : []).map(t => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-pressed', type === t);
      b.textContent = t ? `${TYPE[t]} ${res.count[t]}` : `すべて ${total}`;
      b.onclick = () => { type = t; run(); };
      return b;
    }));
    if (type && total && !res.count[type]) { type = ''; return run(); }
    info.textContent = !text ? 'ひらがなでも、言い換えでも見つかります。' : !total ? '見つかりませんでした。短い言葉で試してください。' : res.fuzzy ? 'そのままの言葉はなかったので、近いものを出しています。' : '';
    for (const e of res.hits.slice(0, 40)) {
      const li = document.createElement('li'), a = document.createElement('a'), k = document.createElement('span'), h = document.createElement('strong'), x = document.createElement('span');
      a.href = e.t === 'math' ? e.u : up + e.u;
      k.className = 'k'; k.textContent = [TYPE[e.t] + (e.c ? '・確認度 ' + e.c : ''), e.p, e.in].filter(Boolean).join(' ／ ');
      marked(h, e.h, res.marks);
      if (e.t !== 'src') {
        const at = (PASearch.spans(e.x, res.marks)[0] || [0])[0], from = Math.max(0, at - 24);
        if (from) x.append('…');
        marked(x, e.x, res.marks, from, Math.min(e.x.length, from + 96));
        if (from + 96 < e.x.length) x.append('…');
      }
      a.append(k, h, x); li.append(a); hits.append(li);
    }
    if (text) {
      const a = document.createElement('a');
      a.href = PA.mathUrl + 'search.html?q=' + encodeURIComponent(text); a.textContent = `数学サイトで「${text}」をさがす`;
      more.append(a);
    }
  }
  const show = () => { if (drawer.open) drawer.close(); if (!dlg.open) dlg.showModal(); q.focus(); q.select(); load(); if (state === 2) run(); };
  $('#find').onclick = show;
  q.addEventListener('input', run);
  // 日本語の変換を確定する Enter では動かさない
  q.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') { e.preventDefault(); $('a', hits)?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); $('a', hits)?.focus(); }
  });
  hits.addEventListener('keydown', e => {
    const li = e.target.closest('li'), to = e.key === 'ArrowDown' ? li?.nextElementSibling : e.key === 'ArrowUp' ? li?.previousElementSibling : null;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); to ? $('a', to).focus() : e.key === 'ArrowUp' && q.focus();
  });
  hits.addEventListener('click', e => { if (e.target.closest('a')) dlg.close(); });
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const out = e => { const r = dlg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    let pressed = false;
    dlg.addEventListener('pointerdown', e => { pressed = out(e); });
    dlg.addEventListener('pointerup', e => { if (pressed && out(e)) dlg.close(); });
  }
  document.addEventListener('keydown', e => {
    if ((e.key === '/' && !e.target.closest('input:not([type=checkbox]),textarea')) || (e.key === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); show(); }
  });
  const first = new URLSearchParams(location.search).get('q');
  if (first) { q.value = first; show(); }
})();
