'use strict';
// 企画書16.10「見込みの数は、エンジンが実際の本番の式から出し、実際に届いた割合と合っているかを sim で確かめる」（16.12「下に目標に届く見込み」）を、
// tools/sim.mjs の --forecast を使わずに、遊ぶ人と同じ操作で測り直す（持ち主：qa。T-733 の分を T-740 で 5月と10月に直した）。
//
// 数え方（docs/decisions.md D-091 (e2)：見込みは「このあとをおすすめのまま進めたとき」の数）：5月の出演交渉で選んだあと、回す前の見込みを書きとめ、
// あとは主ボタンだけで結果まで進めて、目標に届いたか（result の met）を数える。10月の打診を開いたところの見込み（おまかせで埋めたら）も同じように数える。
// 5月の選び方は、おすすめのままと、行ごとにくじの2とおりを半分ずつ。エンジンの見込みの式（Dopa.forecast）は呼ばず、board と view だけを読む。
// seed は、sim や ほかのテストと重ならないように 40001 から。
//
// T-740 の完了条件 2 は「200人ほど」だが、同じ人の年どうしは顔ぶれが似て結果が固まり、200人では 60〜100件の区切りの届いた割合が大きくぶれる
// （回545 で測った：200人のまとまり4つのうち、いちばん離れた区切りは最大 20 ポイント。600人のまとまり4つでは最大 11）。
// 幅（±15）と区切りの件数（60）はそのままに、人数を 600 にしている

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');

const { D, plain, load, apply, stepAction } = M;

const PEOPLE = 600;
const YEARS = 4;
const STYLES = ['rec', 'random'];
const MIN_BUCKET = 60;
const LIMIT = 15;

const mean = (list) => list.reduce((a, v) => a + v, 0) / list.length;

// 5月の選び方：おすすめのまま、または行ごとにくじで（選べる数だけ）
function choose(E, s, style, rnd) {
  if (style === 'rec') return s;
  const ids = plain(E.view(s).booking.rows).flatMap((r) => {
    const list = r.cards.map((c) => c.singerId);
    const out = [];
    while (out.length < r.take && list.length) out.push(list.splice(Math.floor(rnd() * list.length), 1)[0]);
    return out;
  });
  return P.choose(E, s, ids);
}

// PEOPLE 人 × YEARS 年まで。戻り：{ may: [{ style, chance, met }], october: [{ chance, met }] }
function play() {
  const { E } = load();
  const out = { may: [], october: [] };
  for (let p = 0; p < PEOPLE; p += 1) {
    const style = STYLES[p % STYLES.length];
    const rnd = D.mulberry32(40001 + p);
    let s = E.create({ seed: 40001 + p });
    for (let year = 1; year <= YEARS; year += 1) {
      let may = null;
      let october = null;
      for (let n = 0; s.phase !== 'result'; n += 1) {
        assert.ok(n <= D.STEP_CAP, `seed ${40001 + p}：結果に着かない（${s.phase}）`);
        if (s.phase === 'booking' && s.booking.round === 'booking' && s.booking.stage === 'pick') {
          s = choose(E, s, style, rnd);
          may = { style, chance: E.board(s).chance };
        }
        if (s.phase === 'offer' && !october) october = { chance: E.board(s, []).chance };
        s = apply(E, s, stepAction(E, s)).state;
      }
      const met = E.view(s).result.met ? 1 : 0;
      if (may) out.may.push(Object.assign({ met }, may));
      if (october) out.october.push(Object.assign({ met }, october));
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  return out;
}

// 10% ごとの区切り：[{ from, n, said（出した見込みの平均）, got（届いた割合） }]
function table(list) {
  const by = new Map();
  for (const x of list) {
    const k = Math.floor(x.chance / 10);
    by.set(k, (by.get(k) || []).concat(x));
  }
  return [...by.keys()].sort((a, b) => a - b).map((k) => ({ from: k * 10, n: by.get(k).length, said: mean(by.get(k).map((x) => x.chance)), got: 100 * mean(by.get(k).map((x) => x.met)) }));
}
const line = (rows) => rows.map((r) => `${r.from}%台 ${r.n}件 ${r.said.toFixed(0)}→${r.got.toFixed(0)}`).join('、');

test(`16.10・16.12 見込みは実際に届いた割合と合う（${PEOPLE}人・${YEARS}年まで。${MIN_BUCKET}件以上の区切りで ±${LIMIT}）：5月の出演交渉で回す前の見込みと、10月の打診を開いたところの見込み`, (t) => {
  const { may, october } = play();
  assert.ok(may.length >= 500 && october.length >= 500, `年が足りない ${may.length}・${october.length}`);
  for (const [name, list] of [['5月', may], ['10月', october]]) {
    const rows = table(list);
    t.diagnostic(`${name}（${list.length}件）：${line(rows)}`);
    const big = rows.filter((r) => r.n >= MIN_BUCKET);
    const off = big.filter((r) => Math.abs(r.said - r.got) > LIMIT);
    assert.deepEqual(off, [], `${name}：出した見込みと届いた割合が ${LIMIT} ポイントより離れた区切り（${line(off)}）`);
    // 大きい区切りが少なすぎると、何も確かめていないのと同じ
    assert.ok(big.length >= 3 && big.reduce((a, r) => a + r.n, 0) >= list.length / 2, `${name}：${MIN_BUCKET}件以上の区切りが少ない（${line(rows)}）`);
  }
  for (const style of STYLES) t.diagnostic(`5月・${style}：${line(table(may.filter((x) => x.style === style)))}`);
});
