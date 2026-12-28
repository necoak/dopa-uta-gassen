'use strict';
// 遊び方の文（src/ui/screen-title.js の HOWTO）が企画書の言い方と合っていることの見張り（持ち主：qa。T-404 の回198。宿題 H-048 の (1)）。
//
// 背景：T-403 の遊び方に「最後の組がトリと大トリです」と書かれ、企画書（docs/game-design.md 2節の「最後の2組がトリと大トリ」）と
// 違って、組（朱組・銀組）とも1組ずつの出番とも読めた。T-404 で直したが、画像では見えない所（遊び方の箱の下のほう）の文なので、
// 画像の比較（e2e・shot）は戻っても気づけない。文字で見張る。
// 画面（DOM）は読まず、ソースの文字を読む（HOWTO は screen-title.js の中の配列。画面の登録のあとでないと取り出せないため）。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const TITLE = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'screen-title.js'), 'utf8');
const DESIGN = fs.readFileSync(path.join(ROOT, 'docs', 'game-design.md'), 'utf8');

function howtoBlock() {
  const start = TITLE.indexOf('var HOWTO = [');
  assert.ok(start >= 0, 'screen-title.js に var HOWTO = [ がない（置き場所を変えたら、この見張りも直す）');
  const end = TITLE.indexOf('\n  ];', start);
  assert.ok(end > start, 'HOWTO の終わりが見つからない');
  return TITLE.slice(start, end);
}

test('遊び方：トリと大トリは「最後の2組」（企画書 2節と同じ。「最後の組がトリと大トリ」に戻らない）', () => {
  const block = howtoBlock();
  assert.match(DESIGN, /最後の2組がトリと大トリ/, '企画書の言い方が変わった（この見張りの正を見直す）');
  assert.ok(block.includes('最後の2組がトリと大トリです'), '遊び方に「最後の2組がトリと大トリです」がない');
  assert.ok(!/最後の組がトリ/.test(block), '「最後の組がトリ」と書いている（企画書は最後の2組。組＝朱組・銀組とも1組ずつの出番とも読める）');
});

test('遊び方：数値（確率・年数・社数・額）を書かない（変わるので。企画書のあとで config が動いても嘘にならない）', () => {
  const block = howtoBlock();
  // 「2つの組」「最後の2組」「1組ずつ」「3回」のような言い回しの数は許し、%・億円・年目・秒の数は許さない
  assert.ok(!/[0-9０-９]+\s*(%|％|億円|年目|秒|社)/.test(block), '遊び方に確率・額・年・秒・社の数が入っている');
});

// 遊び方の「ボタン」の段落と、本番の最後の組の動きが合っていること（T-501 の回226。D-057 (1)・宿題 H-052 (1)）。
// 背景：本番の最後の組のリールが回っているあいだも主ボタンは「結果へ」のまま（押すとリールと曲を止めて結果へ進む）。ほかのリールの「止める」と
// 違うこの1か所を、遊び方の文が書いている。文だけ前の言い方に戻っても、本番の動きだけ変わっても、画像（遊び方の箱のいちばん下は写らない）では気づけないので、文字で見張る。
function buttonParagraph() {
  const block = howtoBlock();
  const m = block.match(/\['ボタン',\s*'([^']*)'\]/);
  assert.ok(m, 'HOWTO に「ボタン」の段落がない（見出しを変えたら、この見張りも直す）');
  return m[1];
}

test('遊び方：「ボタン」の段落は「止める」と、本番の最後の組だけ「結果へ」であることを書いている（D-057 (1)）', () => {
  const p = buttonParagraph();
  assert.ok(/「止める」/.test(p), '「止める」の説明がない');
  assert.ok(/最後の組/.test(p) && /「結果へ」/.test(p), '本番の最後の組のリールのあいだは主ボタンが「結果へ」であることが書かれていない（D-057 (1)）');
});

test('本番（screen-show.js）：全員が歌ったあとの主ボタンは「結果へ」のまま（最後の組のリール中も）。変えたら遊び方の文も直す', () => {
  const show = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'screen-show.js'), 'utf8');
  assert.ok(/var showDone = view\(\)\.show\.done;/.test(show), 'showDone の決め方（view().show.done）が変わった。最後の組のリール中の主ボタンが変わったなら、遊び方「ボタン」の文（D-057 (1)）を直す');
  assert.ok(/showDone\s*\n?\s*\? ui\.primaryRow\('結果へ'/.test(show), '全員のあとの主ボタンが「結果へ」でなくなった。遊び方「ボタン」の文（D-057 (1)）を直す');
});

// M8（D-107）でなくなった仕組みの言い方が遊び方に残っていないこと（T-804 で、出演交渉4回の見張りを置き換えた。抽選の画面の文は T-810 で足す。
// そのとき新しい仕組みの言い方を見る確かめを足し、下の一覧の「スポンサー」などは使う言葉なら外す）。画像には遊び方の箱の下のほうが写らないので、文字で見張る
test('遊び方：なくなった仕組み（予算・ギャラ・声がけ・打診・ケチ進行・出演交渉・曲順の発表・降板・代役）の言い方が残っていない。1年の流れは年表→本番→結果', () => {
  const block = howtoBlock();
  for (const old of ['予算', 'ギャラ', '声がけ', '打診', 'ケチ進行', '出演交渉', '曲順', '降板', '代役', '企画会議', 'スポンサー営業', '★', '本命・対抗', '作戦']) assert.ok(!block.includes(old), `遊び方に前の版の言い方「${old}」`);
  assert.match(block, /\['1年の流れ',\s*'[^']*年表[^']*本番[^']*結果/, '1年の流れ（年表→本番→結果）');
});

// T-810（回595）：抽選の画面の言い方（企画書17.7。ルーレット・ガチャ・引き直し券は通算・ポジション・約束）が遊び方にあること
test('遊び方：抽選の流れ（ルーレット・ガチャ・引き直し券は通算・ポジション・スポンサーの約束）を書いている（T-810 完了条件4）', () => {
  const block = howtoBlock();
  for (const word of ['ルーレット', 'ガチャ', '引き直し券', '通算', 'ポジション', '約束', '出る確率']) assert.ok(block.includes(word), `遊び方に「${word}」がない`);
  assert.match(DESIGN, /引き直し券は通算/, '企画書17.7の言い方が変わった');
});

// D-107 (a2)：年表は「抽選のあと、10月〜大晦日だけ」自動で流れる。抽選と抽選のあいだは、次へを押すとすぐ次の抽選になり、年表は出ない。
// 遊び方が「抽選のあいだにも月日と年表が進む」と読める書き方になっていないこと（回595 で見つけた）
test('抽選の「次へ」は、そのまま次の抽選になる（抽選と抽選のあいだに年の進行はない）。遊び方もそう読める（T-810 完了条件4）', () => {
  const { loadEngine } = require('../helpers/engine.js');
  const E = loadEngine().engine;
  const order = ['plan', 'sponsor', 'host', 'cast', 'stage'];
  for (let seed = 1; seed <= 20; seed++) {
    let state = E.create({ seed });
    state = E.apply(state, { type: 'advance' }).state;
    for (let i = 0; i < order.length; i++) {
      assert.equal(state.phase, order[i], `seed ${seed}`);
      state = E.apply(state, { type: 'draw' }).state;
      state = E.apply(state, { type: 'proceed' }).state;
      assert.equal(state.phase, order[i + 1] || 'year', `seed ${seed}：${order[i]} の次`);
    }
  }
  const flow = howtoBlock().match(/\['1年の流れ',\s*'([^']*)'\]/);
  assert.ok(flow, '「1年の流れ」の段落がない');
  assert.ok(!/(そのあいだ|抽選のあいだ|抽選の合間)[^。]*(自動|年表)/.test(flow[1]), `遊び方は「抽選のあいだにも年表が自動で進む」と書いている（進むのは、抽選が全部終わったあとの10月〜大晦日だけ）：${flow[1]}`);
});

// D-126・D-127 (3)：券がふえる能力（effect.tickets）は、遊び方の「引き直し券」の段落にも名前を書く（遊び方の下のほうは、見本の画像に写らない）
test('遊び方：「引き直し券」の段落は、スポンサー・目標に届いた年・券がふえる能力の名前を書いている（D-126・D-127）', () => {
  const block = howtoBlock();
  const m = block.match(/\['引き直し券',\s*'([^']*)'\]/);
  assert.ok(m, 'HOWTO に「引き直し券」の段落がない（見出しを変えたら、この見張りも直す）');
  const { config } = require('../helpers/engine.js').loadEngine();
  const labels = config.gacha.abilities.filter((a) => a.effect.tickets).map((a) => a.label);
  assert.ok(labels.length >= 1, '券がふえる能力が config にない（能力の置き場所を変えたら、この見張りも直す）');
  for (const word of ['スポンサー', '目標に届いた年', ...labels]) assert.ok(m[1].includes(word), `「引き直し券」の段落に「${word}」がない：${m[1]}`);
});
