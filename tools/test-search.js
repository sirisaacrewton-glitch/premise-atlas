// 検索の確かめ：node tools/test-search.js（[入力, 上位 3 件のどれかの題に含まれるべき語]）
const S = require('../assets/search.js');
global.window = {}; require('../assets/search-index.js'); S.prepare(window.PA_INDEX);
const cases = [['多数決', '多数決で決めたこと'], ['たすうけつ', '多数決で決めたこと'], ['タスウ', '多数決で決めたこと'], ['ＡＳＣＨ', '人間の側の事情'], ['いっき', '日本：'], ['アンケート', '本当に、そう'], ['ギリシャ', '古代ギリシア'], ['陪審', '陪審定理'], ['ばいしんていり', '陪審定理'],
  ['アローの不可能性', 'アロー'], ['教皇', '標準になった'], ['同調 報酬', '人間の側'], ['脳', '人間の側'], ['くじ', '柱 2'], ['多数結で決める', '多数決'], ['おかね', 'お金'], ['ハイパーインフレ', 'ハイパーインフレへ'], ['仮想通貨', '立ち止まるための問い'], ['えりぜに', '標準'], ['預金封鎖', '買えるもの'], ['カスケード', '連鎖'], ['空気を読む', '本音'], ['デマ', '事実'], ['バズる', '事実'], ['せいけんこうたい', '選挙民主制'], ['かいげんれい', '壊れた例'], ['ヒトラー', '壊れた例'], ['司法', '柱 3'], ['ルソー', '標準になった']];
let bad = 0;
for (const [q, want] of cases) {
  const r = S.search(q), top = r.hits.slice(0, 3).map(h => h.h + (h.in ? `（${h.in}）` : ''));
  const ok = top.some(t => t.includes(want)); if (!ok) bad++;
  console.log(ok ? 'OK ' : 'NG ', q, '→', top.map(t => t.slice(0, 28)).join(' ｜ '), r.fuzzy ? '[近いもの]' : '');
}
const none = S.search('ぬぬぬぬ').hits.length; if (none) bad++;
console.log(none ? 'NG' : 'OK ', '無関係な語 →', none, '件');
process.exit(bad ? 1 : 0);
