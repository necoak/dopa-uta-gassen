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

test('ui.fmt.money：負の数は「−」（U+2212）、0 は「0.0億円」、正の数は符号なし（D-054 (3)）', () => {
  const { ui } = load();
  assert.equal(ui.fmt.money(-1.5), `${MINUS}1.5億円`, '負の数のマイナスが U+2212 でない（ASCII の - に戻っていないか）');
  assert.equal(ui.fmt.money(-0.2), `${MINUS}0.2億円`);
  assert.equal(ui.fmt.money(-10), `${MINUS}10.0億円`);
  assert.equal(ui.fmt.money(0), '0.0億円', '0 の見え方（符号が付かない）');
  assert.equal(ui.fmt.money(-0), '0.0億円', '-0 でも符号が付かない');
  assert.equal(ui.fmt.money(1.5), '1.5億円');
  assert.equal(ui.fmt.money(0.2), '0.2億円');
  assert.equal(ui.fmt.money(12), '12.0億円');
});

test('ui.fmt.money：どの負の数にも ASCII の「-」が混ざらない（桁は config.money.decimals）', () => {
  const { ui, Dopa } = load();
  const d = Dopa.config.money.decimals;
  for (let k = 1; k <= 400; k++) {
    const v = -k / 10 ** d;
    const s = ui.fmt.money(v);
    assert.ok(!s.includes(ASCII_HYPHEN), `${v} → 「${s}」に ASCII の - がある`);
    assert.ok(s.startsWith(MINUS), `${v} → 「${s}」の先頭が U+2212 でない`);
    assert.ok(s.endsWith('億円'));
  }
});

// 宿題 H-045（T-402 で直した）：丸めると 0 になる負の数は符号を付けない。期待の字は、この書き方で別に決める（ui.fmt を使って作らない）。
// 丸めの桁は config.money.decimals（いまは1桁）。境目は 0.05（0.05 は 0.1 に丸まる＝符号が付く）。
test('ui.fmt.money：丸めると 0 になる負の数は符号なし（H-045。-0.04 →「0.0億円」）。丸めて 0 でなければ符号が付く（-0.05 →「−0.1億円」）', () => {
  const { ui, Dopa } = load();
  assert.equal(Dopa.config.money.decimals, 1, '桁が変わった（この見張りの境目 0.04／0.05 を見直す）');
  assert.equal(ui.fmt.money(-0.04), '0.0億円', '-0.04 は丸めると 0.0 → 符号なし（「−0.0億円」は出さない）');
  assert.equal(ui.fmt.money(-0.01), '0.0億円');
  assert.equal(ui.fmt.money(-0.049), '0.0億円');
  assert.equal(ui.fmt.money(-0.0001), '0.0億円');
  assert.equal(ui.fmt.money(-Number.MIN_VALUE), '0.0億円');
  assert.equal(ui.fmt.money(-0), '0.0億円');
  assert.equal(ui.fmt.money(0), '0.0億円');
  assert.equal(ui.fmt.money(-0.05), `${MINUS}0.1億円`, '-0.05 は丸めて 0.1 → 符号が付く');
  assert.equal(ui.fmt.money(-0.06), `${MINUS}0.1億円`);
  assert.equal(ui.fmt.money(-0.1), `${MINUS}0.1億円`);
  assert.equal(ui.fmt.money(-0.5), `${MINUS}0.5億円`);
  assert.equal(ui.fmt.money(0.04), '0.0億円');
  assert.equal(ui.fmt.money(0.05), '0.1億円');
});

test('ui.fmt.money：どんな数でも「−0.0」「-0.0」「−0」の形は出ない（符号のある 0 がない）。小さな負の数を細かく振る', () => {
  const { ui } = load();
  const bad = /^[−-]0(\.0*)?億円$/; // 符号つきの 0
  const seen = new Set();
  for (let k = 0; k <= 2000; k++) {
    const v = -k / 10000; // 0 〜 -0.2 を 0.0001 刻み
    const s = ui.fmt.money(v);
    seen.add(s);
    assert.ok(!bad.test(s), `${v} → 「${s}」符号のある 0`);
    assert.ok(!s.includes(ASCII_HYPHEN), `${v} → 「${s}」に ASCII の - がある`);
  }
  // 0.0 のほかに「−0.1億円」「−0.2億円」まで出る（丸めの境目だけで切りかわる）
  assert.ok(seen.has('0.0億円') && seen.has(`${MINUS}0.1億円`) && seen.has(`${MINUS}0.2億円`), `出た字: ${[...seen].join(' ')}`);
  // delta・points は符号の作りが違う（「±0.0億円」）。money の直しで変わらない
  assert.equal(ui.fmt.delta(0), '±0.0億円');
  assert.equal(ui.fmt.delta(-1.5), `${MINUS}1.5億円`);
});

test('ui.fmt.money・delta・points：負の数のマイナスは同じ字（U+2212）にそろっている', () => {
  const { ui } = load();
  const m = ui.fmt.money(-1.5)[0];
  const dl = ui.fmt.delta(-1.5)[0];
  const p = ui.fmt.points(-1.5)[0];
  assert.equal(m, MINUS);
  assert.equal(dl, MINUS, 'delta のマイナス');
  assert.equal(p, MINUS, 'points のマイナス');
  assert.equal(ui.fmt.delta(1.5), '+1.5億円');
  assert.equal(ui.fmt.delta(0), '±0.0億円');
  assert.equal(ui.fmt.delta(-1.5), `${MINUS}1.5億円`);
});

// ---- 文の区切り（ui.phraseParts。T-307） ----

// 本物の文：司会の効き目・企画の大きい字と決まりと一言（T-721 で司会の説明 memo がなくなり、数を埋めた文になった）、スポンサー名、知らせの見出し（スポンサーごと）
function realTexts(Dopa) {
  const C = Dopa.config;
  const out = [];
  for (const h of C.plan.hosts) out.push({ kind: 'host', text: Dopa.plan.textOf(h, 'text') });
  for (const t of C.plan.themes) for (const k of ['big', 'text', 'note']) out.push({ kind: `theme:${k}`, text: Dopa.plan.textOf(t, k) });
  for (const t of out) assert.ok(typeof t.text === 'string' && t.text.length > 0 && !/[{}]/.test(t.text), `${t.kind}：数が埋まっていない文「${t.text}」`);
  for (const o of C.sponsor.options) {
    for (const kind of Object.keys(C.news.headlines)) {
      out.push({ kind: `news:${kind}`, text: Dopa.calendar.fill(C.news.headlines[kind], { name: o.name }), name: o.name });
    }
  }
  return out;
}

const isKana = (ch) => ch >= 'ぁ' && ch <= 'ゟ'; // ひらがな
const SMALL_OR_CLOSE = '。、！？・）」』ー々ぁぃぅぇぉっゃゅょゎ'; // 行の頭に来てはいけない字（句読点・閉じ・小書き・伸ばす）

test('ui.phraseParts：つなげると元の文と同じ（本物の司会の効き目・企画の文・知らせの見出し・スポンサー名の全部）', () => {
  const { ui, Dopa } = load();
  const texts = realTexts(Dopa);
  assert.ok(texts.length >= 13, `本物の文を集められていない（${texts.length}件）`);
  for (const t of texts) {
    const parts = ui.phraseParts(t.text);
    assert.equal(parts.join(''), t.text, `${t.kind}「${t.text}」をつなげても元の文にならない`);
    assert.ok(parts.every((p) => p.length > 0), `${t.kind}「${t.text}」に空の区切りがある`);
  }
  // 空・1字・記号だけでも壊れない（例外を投げず、つなげると同じ）
  for (const s of ['', 'あ', '。', 'ヒット', 'ABC', '１．５', '大ヒット！']) assert.equal(ui.phraseParts(s).join(''), s);
});

test('ui.phraseParts：区切りは句読点・漢字カタカナの後の助詞のあとだけ。語の途中・かなの途中・行頭禁則の字の前では切らない', () => {
  const { ui, Dopa } = load();
  for (const t of realTexts(Dopa)) {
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
    // スポンサー名は、名前の途中で切れない（名前＋助詞が最初の区切りに入る）
    if (t.name) assert.ok(parts[0].startsWith(t.name), `${t.kind}：最初の区切り「${parts[0]}」にスポンサー名「${t.name}」が入らない`);
  }
});

test('ui.phraseParts：見たい区切りの形（本物の文）', () => {
  const { ui } = load(); // vm の中の配列なので Array.from で包んで比べる
  assert.deepEqual(Array.from(ui.phraseParts('全体の視聴率 ＋1.5。ギャラが高い')), ['全体の', '視聴率 ＋1.5。', 'ギャラが', '高い']);
  assert.deepEqual(Array.from(ui.phraseParts('こがね食品の新商品が大ヒット！')), ['こがね食品の', '新商品が', '大ヒット！']);
  assert.deepEqual(Array.from(ui.phraseParts('ミナト飲料で不祥事が発覚')), ['ミナト飲料で', '不祥事が', '発覚']);
});
