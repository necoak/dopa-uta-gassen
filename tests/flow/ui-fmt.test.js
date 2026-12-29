'use strict';
// 画面の数の見せ方（src/ui/app.js の ui.fmt）と文の区切り（ui.phraseParts）の見張り（持ち主：qa。T-307 の完了条件10・D-054 (3)）。
//
// 背景：T-306 で ui.fmt.money の負の数を「−」（U+2212。delta・points と同じ字）にしたが、ASCII の「-」に戻しても
// どのテストも落ちなかった（自己テストが ui.fmt.money で期待を作るので、同じ字で通る）。見張りのない約束は、戻っても気づけない。
// そこで、期待の字を **この書き方で別に決めて** 比べる（ui.fmt を使って期待を作らない）。
// - 負の数は「−」（U+2212）。0 は「0.0億円」（符号なし）。正の数は符号なし
// - どの負の数にも ASCII の「-」（U+002D）が混ざらない
// - 文の区切り（ui.phraseParts）：つなげると元の文と同じ。本物の司会の説明・スポンサー名・知らせの見出しが、変なところ
//   （句読点・助詞の前、かなの途中）で切れない
// 画面（DOM）は読まず、エンジンと app.js を vm に読む（tests/flow/save-driver.js の loadApp）。

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./save-driver.js');

const MINUS = '−'; // 「−」（U+2212 MINUS SIGN）
const ASCII_HYPHEN = '-'; // U+002D

function load() {
  return S.loadApp(S.makeStorage('normal'));
}

// T-804：お金の仕組みがなくなり、ui.fmt.money・delta はなくなった（docs/qa/m8-removed.md の T-804 の節）。残る符号つきの数は ui.fmt.points（結果の他局トップとの差）
test('ui.fmt.points：負の数は「−」（U+2212）で ASCII の「-」が混ざらない。0 は「±0.0pt」、正の数は「+」（D-054 (3)）', () => {
  const { ui, Dopa } = load();
  const d = Dopa.config.rating.decimals;
  assert.equal(ui.fmt.points(-1.5), `${MINUS}1.5pt`, '負の数のマイナスが U+2212 でない（ASCII の - に戻っていないか）');
  assert.equal(ui.fmt.points(0), '±0.0pt');
  assert.equal(ui.fmt.points(-0), '±0.0pt', '-0 でも符号は ±');
  assert.equal(ui.fmt.points(1.5), '+1.5pt');
  for (let k = 1; k <= 400; k++) {
    const v = -k / 10 ** d;
    const s = ui.fmt.points(v);
    assert.ok(!s.includes(ASCII_HYPHEN), `${v} → 「${s}」に ASCII の - がある`);
    assert.ok(s.startsWith(MINUS) && s.endsWith('pt'), `${v} → 「${s}」`);
  }
});

// ---- 文の区切り（ui.phraseParts。T-307） ----

// 本物の文：司会の効き目・企画の名前と大きい字と決まりと一言（T-721 で司会の説明 memo がなくなり、数を埋めた文になった）と、
// 通しで遊んで出た履歴の文（歌手の名前が入る文を含む）。T-804 でスポンサーの知らせはなくなった
function realTexts(A) {
  const { Dopa, E } = A;
  const C = Dopa.config;
  const out = [];
  for (const h of C.plan.hosts) out.push({ kind: 'host', text: Dopa.plan.textOf(h, 'text') });
  for (const t of C.plan.themes) for (const k of ['big', 'text', 'note']) out.push({ kind: `theme:${k}`, text: Dopa.plan.textOf(t, k) });
  for (const t of out) assert.ok(typeof t.text === 'string' && t.text.length > 0 && !/[{}]/.test(t.text), `${t.kind}：数が埋まっていない文「${t.text}」`);
  const feed = new Set();
  const names = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    let st = E.create({ seed });
    for (const x of st.singers) names.add(x.name);
    for (let n = 0; n < 20000; n += 1) {
      const acts = E.actions(st);
      if (!acts.length) break;
      st = E.apply(st, acts[0]).state;
      for (const row of st.feed) feed.add(row.text);
    }
    for (const x of st.singers) names.add(x.name);
  }
  assert.ok(feed.size >= 50, `履歴の文を集められていない（${feed.size}件）`);
  for (const text of feed) out.push({ kind: 'feed', text });
  return { texts: out, names: [...names] };
}

const isKana = (ch) => ch >= 'ぁ' && ch <= 'ゟ'; // ひらがな
const SMALL_OR_CLOSE = '。、！？・）」』ー々ぁぃぅぇぉっゃゅょゎ'; // 行の頭に来てはいけない字（句読点・閉じ・小書き・伸ばす）

test('ui.phraseParts：つなげると元の文と同じ（本物の司会の効き目・企画の文・履歴の文の全部）', () => {
  const A = load();
  const { ui } = A;
  const { texts } = realTexts(A);
  assert.ok(texts.length >= 13, `本物の文を集められていない（${texts.length}件）`);
  for (const t of texts) {
    const parts = ui.phraseParts(t.text);
    assert.equal(parts.join(''), t.text, `${t.kind}「${t.text}」をつなげても元の文にならない`);
    assert.ok(parts.every((p) => p.length > 0), `${t.kind}「${t.text}」に空の区切りがある`);
  }
  // 空・1字・記号だけでも壊れない（例外を投げず、つなげると同じ）
  for (const s of ['', 'あ', '。', 'ヒット', 'ABC', '１．５', '大ヒット！']) assert.equal(ui.phraseParts(s).join(''), s);
});

test('ui.phraseParts：区切りは句読点・漢字カタカナの後の助詞のあとだけ。語の途中・かなの途中・行頭禁則の字の前・歌手の名前の途中では切らない', () => {
  const A = load();
  const { ui } = A;
  const { texts, names } = realTexts(A);
  let named = 0;
  for (const t of texts) {
    const parts = ui.phraseParts(t.text);
    for (let i = 1; i < parts.length; i++) {
      const prev = parts[i - 1];
      const head = parts[i][0];
      const last = prev[prev.length - 1];
      assert.ok(!SMALL_OR_CLOSE.includes(head), `${t.kind}「${t.text}」：区切り「${parts[i]}」が行頭に来てはいけない字（${head}）で始まる`);
      const afterPunct = '。、！？・）'.includes(last);
      const afterParticle = 'のがでをにはともへ'.includes(last) && !isKana(prev[prev.length - 2] || 'あ');
      assert.ok(afterPunct || afterParticle, `${t.kind}「${t.text}」：「${prev}」の終わり（${last}）で切れている`);
      // 次の区切りの頭が、ひらがなの続き（語の途中）でない
      assert.ok(!isKana(head) || afterPunct, `${t.kind}「${t.text}」：「${prev}」のあと、ひらがな（${head}）の途中で切っている`);
    }
    // 歌手の名前は、名前の途中で切れない。名前の中に区切ってよい場所（「・」や、漢字・カタカナにはさまれた助詞）がある名前は、
    // そこで折れてもふつうの行分けなので除く（「硝子・／天文台」「真夜中の／図書館」）
    for (const name of names.filter((n) => !n.includes('・') && !/[^ぁ-ゟ][のがでをにはともへ][^ぁ-ゟ]/.test(n))) {
      const at = t.text.indexOf(name);
      if (at < 0) continue;
      let pos = 0;
      for (const p of parts.slice(0, -1)) {
        pos += p.length;
        assert.ok(pos <= at || pos >= at + name.length, `${t.kind}「${t.text}」：名前「${name}」の途中で切っている`);
      }
      named += 1;
    }
  }
  assert.ok(named >= 20, `歌手の名前が入る文 ${named}`);
});

test('ui.phraseParts：見たい区切りの形（本物の文）', () => {
  const { ui } = load(); // vm の中の配列なので Array.from で包んで比べる
  assert.deepEqual(Array.from(ui.phraseParts('全体の視聴率 ＋1.5。ギャラが高い')), ['全体の', '視聴率 ＋1.5。', 'ギャラが', '高い']);
  assert.deepEqual(Array.from(ui.phraseParts('こがね食品の新商品が大ヒット！')), ['こがね食品の', '新商品が', '大ヒット！']);
  assert.deepEqual(Array.from(ui.phraseParts('ミナト飲料で不祥事が発覚')), ['ミナト飲料で', '不祥事が', '発覚']);
});
