'use strict';
// 持ち味は名前どおりに効く（企画書15.2a「持ち味」の表の8種。持ち主：qa。T-617。docs/backlog.md「T-617 の完了条件」の「tests/flow で確かめること」）。
//
// ここは企画書15.2a の表の「効き目」の文から期待を書く。式（実装）は読まない。比べるのは、通しプレイの数：
//   同じ状態から、持ち味だけを変えて（歌手の trait を書き換えて）本番・日々の抽選・打診・発表を同じ乱数の列で遊び、結果の数を比べる。
//   「持ち味のない」歌手は、trait を表にないキー（'none'）にして作る（効き目なし）。
//   数は deterministic（シード固定）。向きが名前どおりで、偶然では説明しにくい差（z 値 3 以上）かどうかを見る。
//   差の大きさの目安は T-617 の完了条件（(a)）の PM の目安：持ち味のない同じ歌手の 1.1倍以上か、2ポイント以上の差
//   （確率は 0.02、数値は 2）。企画書15.2a は大きさを決めていない（sim で決める）ので、「効かないほど小さい」をここで落とす。
//
// 表（企画書15.2a。効き目の列）：
//   本番で化ける   本番の出来が上に振れやすい（名演が出やすい）
//   ムラがある     出来の振れ幅が大きい（伝説の名演も失敗も出やすい）
//   お騒がせ       軽いトラブル（週刊誌の報道）が起きやすいが、そのたびに話題性が上がる
//   若者に刺さる   10代・20代に強く届く
//   お茶の間の顔   届く世代が広い（どの世代にも少しずつ）
//   堅実で安い     ギャラが相場より安く、安定度が高い（降板しにくい）
//   大トリの貫禄   トリ・大トリのとき出来が上に振れる
//   引く手あまた   忙しくて断りやすいが、出れば話題性が大きく上がる

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const P = require('./uta-pick-driver.js');

const { Dopa, E } = D.load();
const NONE = 'none'; // 表にないキー＝持ち味なし（効き目なし）
const stars = Dopa.config.singer.stars;
const CAST = Dopa.config.cast.perTeam * 2;
const GOOD = ['great', 'legend']; // 名演以上（config.grades のキー。docs/api.md 6節の performed.grade）

// 差の大きさの目安（PM）：比べる値 a が、持ち味のない値 b の 1.1倍以上か、point 以上の差
const visible = (a, b, point) => a >= b * 1.1 || a - b >= point;
// 2つの割合の差（k1/n1 − k2/n2）の z 値（合わせた割合での標準誤差。独立として見る＝同じ乱数の列の組にしているぶん、実際より厳しい）
function zDiff(k1, n1, k2, n2) {
  const p = (k1 + k2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)) || 1e-9;
  return (k1 / n1 - k2 / n2) / se;
}
// 同じ乱数の列で遊んだ2つ（a：持ち味なし、b：持ち味あり）の対の比べ：b だけが条件を満たした数 − a だけが満たした数 を、符号検定の z 値にする
// （同じ乱数の列なので、持ち味が効くなら b だけが満たす対が出て、a だけが満たす対はほとんど出ない。どちらも出なければ 0）
function zPaired(only1, only2) {
  return only1 + only2 === 0 ? 0 : (only1 - only2) / Math.sqrt(only1 + only2);
}
const DEBUG = !!process.env.UTA_TRAITS_DEBUG;
const note = (...args) => { if (DEBUG) console.log(...args); };
const pct = (k, n) => `${((k / n) * 100).toFixed(1)}%（${k}/${n}）`;

// ---------------------------------------------------------------------------
// 状態の用意
// ---------------------------------------------------------------------------

// いちばん先の操作で phase に着くまで進める。phase に着いた state の写しを返す（降板は代役を立てる）
function advanceTo(state, phase) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    if (n > D.STEP_CAP) return null;
    const acts = E.actions(s);
    if (!acts.length) return null;
    const a = s.phase === 'trouble' ? acts.find((x) => x.type === 'substitute') || acts[0] : acts[0];
    s = E.apply(s, a).state;
  }
  return D.plain(s);
}

// いちばん先の操作を1歩（降板は代役を立てる）
function stepFirst(state) {
  const acts = E.actions(state);
  const a = state.phase === 'trouble' ? acts.find((x) => x.type === 'substitute') || acts[0] : acts[0];
  return D.plain(E.apply(state, a).state);
}

// 出場者（state.cast）の全員の持ち味を trait にした写し。flagged（id の集合）を渡すと、その歌手だけを trait、ほかは NONE にする
function withTraits(state, trait, flagged) {
  const s = D.plain(state);
  for (const x of s.singers) x.trait = flagged ? (flagged.has(x.id) ? trait : NONE) : trait;
  return s;
}

// 本番の phase（show）に着いた state を seed ごとに作っておく（持ち味は変えない＝名物歌手の持ち味のまま。比べるときに全員を書き換える）
const SHOW_SEEDS = 40;
const SHOW_REPS = 20; // 同じ state を、乱数だけ変えて遊ぶ回数
const showStates = [];
for (let seed = 1; seed <= SHOW_SEEDS; seed += 1) {
  const s = advanceTo(E.create({ seed }), 'show');
  assert.ok(s, `seed ${seed}：本番に着かない`);
  showStates.push(s);
}

// 本番を1回遊ぶ（乱数 rng）。performed の列を返す
function performShow(state, rng) {
  let s = D.plain(state);
  s.rng = rng;
  const out = [];
  for (let n = 0; n < 40; n += 1) {
    const a = E.actions(s)[0];
    if (!a || a.type !== 'perform') break;
    const r = E.apply(s, a);
    s = r.state;
    for (const e of r.events) if (e.type === 'performed') out.push(e);
  }
  return out;
}

// 全員を trait にした本番を、全 state × 全乱数で遊んだ結果を数える
// 数えるもの：{ n（出番）, flop, good（名演以上）, legend, tori（トリ・大トリの出番）, toriGood, early（それ以外）, earlyGood }
function countShows(trait) {
  const c = { n: 0, flop: 0, good: 0, legend: 0, tori: 0, toriGood: 0, early: 0, earlyGood: 0, grades: [], tori_: [] };
  showStates.forEach((st, i) => {
    const base = withTraits(st, trait);
    for (let r = 1; r <= SHOW_REPS; r += 1) {
      for (const e of performShow(base, (i * 7919 + r * 104729) >>> 0)) {
        c.n += 1;
        c.grades.push(e.grade);
        c.tori_.push(e.index >= CAST - 2);
        if (e.grade === 'flop') c.flop += 1;
        const good = GOOD.includes(e.grade);
        if (good) c.good += 1;
        if (e.grade === 'legend') c.legend += 1;
        if (e.index >= CAST - 2) { c.tori += 1; if (good) c.toriGood += 1; } else { c.early += 1; if (good) c.earlyGood += 1; }
      }
    }
  });
  return c;
}

const base = countShows(NONE);

// 同じ乱数の列の対（c：持ち味あり、base：持ち味なし。出番の並びは同じ）で、pred(grade, tori) を c だけが満たす数と base だけが満たす数
function pairs(c, pred, only) {
  assert.equal(c.grades.length, base.grades.length, '出番の数が違う（同じ乱数の列で比べられない）');
  let a = 0;
  let b = 0;
  c.grades.forEach((g, i) => {
    if (only && !only(c.tori_[i])) return;
    const x = pred(g);
    const y = pred(base.grades[i]);
    if (x && !y) a += 1;
    if (!x && y) b += 1;
  });
  return [a, b];
}
// 偶然でない差かの z 値。独立した2つの割合の差と、同じ乱数の列の対の比べの、大きいほう（対にならない遊び方になっても、独立の比べで見られる）
const zBest = (indep, pairedPair) => Math.max(indep, zPaired(pairedPair[0], pairedPair[1]));

test('土台：持ち味のない全員の本番で、出来は失敗〜名演まで出る（比べる土台が動いている）', () => {
  assert.ok(base.n >= SHOW_SEEDS * SHOW_REPS * CAST * 0.9, `出番 ${base.n}`);
  assert.ok(base.flop > 0 && base.good > 0, `失敗 ${base.flop}・名演以上 ${base.good}`);
  assert.ok(base.tori >= base.n / 5 && base.early > base.tori, `トリ・大トリの出番 ${base.tori}／全体 ${base.n}`);
});

// ---------------------------------------------------------------------------
// 本番の出来：本番で化ける・ムラがある・大トリの貫禄
// ---------------------------------------------------------------------------

test('15.2a 本番で化ける：持ち味のない同じ歌手より、名演以上が出やすい（失敗は増えない）', () => {
  const c = countShows('clutch');
  const z = zBest(zDiff(c.good, c.n, base.good, base.n), pairs(c, (g) => GOOD.includes(g)));
  note('clutch', pct(c.good, c.n), pct(base.good, base.n), z.toFixed(1));
  assert.ok(z >= 3, `名演以上 ${pct(c.good, c.n)} ／ なし ${pct(base.good, base.n)}（z ${z.toFixed(1)}）`);
  assert.ok(visible(c.good / c.n, base.good / base.n, 0.02), `差が小さすぎる ${pct(c.good, c.n)} ／ なし ${pct(base.good, base.n)}`);
  assert.ok(c.flop / c.n <= base.flop / base.n, `失敗が増えた ${pct(c.flop, c.n)} ／ なし ${pct(base.flop, base.n)}`);
});

test('15.2a ムラがある：持ち味のない同じ歌手より、失敗も伝説の名演も出やすい（出来の振れ幅が大きい）', () => {
  const c = countShows('erratic');
  const zFlop = zBest(zDiff(c.flop, c.n, base.flop, base.n), pairs(c, (g) => g === 'flop'));
  note('erratic flop', pct(c.flop, c.n), pct(base.flop, base.n), zFlop.toFixed(1), 'legend', pct(c.legend, c.n), pct(base.legend, base.n));
  assert.ok(zFlop >= 3, `失敗 ${pct(c.flop, c.n)} ／ なし ${pct(base.flop, base.n)}（z ${zFlop.toFixed(1)}）`);
  assert.ok(visible(c.flop / c.n, base.flop / base.n, 0.02), `失敗の差が小さすぎる ${pct(c.flop, c.n)} ／ なし ${pct(base.flop, base.n)}`);
  // 伝説の名演は出る数が少ない（約1%）ので、増えたこと（同じ乱数の列で減らない）と、割合の差が偶然でない（z 2 以上）ことを見る
  const zLegend = zBest(zDiff(c.legend, c.n, base.legend, base.n), pairs(c, (g) => g === 'legend'));
  assert.ok(c.legend > base.legend, `伝説の名演 ${pct(c.legend, c.n)} ／ なし ${pct(base.legend, base.n)}`);
  assert.ok(zLegend >= 2, `伝説の名演 ${pct(c.legend, c.n)} ／ なし ${pct(base.legend, base.n)}（z ${zLegend.toFixed(1)}）`);
});

test('15.2a 大トリの貫禄：トリ・大トリの出番だけ、名演以上が出やすい。それ以外の出番は変わらない', () => {
  const c = countShows('closer');
  const z = zBest(zDiff(c.toriGood, c.tori, base.toriGood, base.tori), pairs(c, (g) => GOOD.includes(g), (tori) => tori));
  assert.ok(z >= 3, `トリ・大トリの名演以上 ${pct(c.toriGood, c.tori)} ／ なし ${pct(base.toriGood, base.tori)}（z ${z.toFixed(1)}）`);
  assert.ok(visible(c.toriGood / c.tori, base.toriGood / base.tori, 0.02), `差が小さすぎる ${pct(c.toriGood, c.tori)} ／ なし ${pct(base.toriGood, base.tori)}`);
  note('closer tori', pct(c.toriGood, c.tori), pct(base.toriGood, base.tori), z.toFixed(1));
  const zEarly = Math.max(Math.abs(zDiff(c.earlyGood, c.early, base.earlyGood, base.early)), Math.abs(zPaired(...pairs(c, (g) => GOOD.includes(g), (tori) => !tori))));
  assert.ok(zEarly < 3, `トリ・大トリ以外の名演以上が変わった ${pct(c.earlyGood, c.early)} ／ なし ${pct(base.earlyGood, base.early)}（z ${zEarly.toFixed(1)}）`);
});

// ---------------------------------------------------------------------------
// 日々の抽選：お騒がせ（週刊誌の報道）
// ---------------------------------------------------------------------------

// 打診を閉じたあと（演出の発注の phase）から本番まで、乱数 rng で遊ぶ。履歴の「週刊誌の報道」の行を集める
const TABLOID = '週刊誌の報道';
function runDays(state, rng) {
  let s = D.plain(state);
  s.rng = rng;
  const items = [];
  for (let n = 0; s.phase !== 'show'; n += 1) {
    if (n > D.STEP_CAP) throw new Error('本番に着かない');
    const acts = E.actions(s);
    if (!acts.length) break;
    const a = s.phase === 'trouble' ? acts.find((x) => x.type === 'substitute') || acts[0] : acts[0];
    const r = E.apply(s, a);
    s = r.state;
    for (const e of r.events) if (e.type === 'fed') for (const it of e.items) if (String(it.text).includes(TABLOID)) items.push(it.text);
  }
  return items;
}

const REPS_SCANDAL = 20; // 同じ state を、乱数だけ変えて遊ぶ回数
const REPS_BUZZ = 10;
const stageStates = [];
for (let seed = 1; seed <= 40; seed += 1) {
  const s = advanceTo(E.create({ seed }), 'stage');
  assert.ok(s, `seed ${seed}：演出の発注に着かない`);
  stageStates.push(s);
}

test('15.2a お騒がせ：出場者の半分（お騒がせ）に、軽いトラブル（週刊誌の報道）が偏って起きる（持ち味のない半分より起きやすい）', () => {
  let flaggedHits = 0;
  let events = 0;
  let expected = 0;
  let variance = 0;
  stageStates.forEach((st, i) => {
    const castIds = st.cast.map((c) => c.id);
    for (let r = 1; r <= REPS_SCANDAL; r += 1) {
      // 出場者の半分（毎回ずらして）をお騒がせ、あとの半分を持ち味なしにする（同じ半分が選ばれやすい人気の偏りを打ち消す）
      const k = (i + r) % 2;
      const flagged = new Set(castIds.filter((_, j) => j % 2 === k));
      const items = runDays(withTraits(st, 'scandal', flagged), (i * 6007 + r * 104729) >>> 0);
      // 「{name}に週刊誌の報道…」の行から、誰に起きたかを名前で引く
      for (const text of items) {
        const target = st.singers.find((x) => text.startsWith(x.name) && castIds.includes(x.id));
        if (!target) continue;
        const p = flagged.size / castIds.length;
        events += 1;
        expected += p;
        variance += p * (1 - p);
        if (flagged.has(target.id)) flaggedHits += 1;
      }
    }
  });
  assert.ok(events >= 100, `見た週刊誌の報道 ${events}`);
  const z = (flaggedHits - expected) / Math.sqrt(variance);
  note('scandal share', flaggedHits, events, expected.toFixed(0), z.toFixed(1));
  assert.ok(z >= 3, `お騒がせに起きた ${flaggedHits}/${events}（偏りがなければ約 ${expected.toFixed(0)}。z ${z.toFixed(1)}）`);
  assert.ok(visible(flaggedHits / events, expected / events, 0.02), `差が小さすぎる ${flaggedHits}/${events}（偏りがなければ約 ${expected.toFixed(0)}）`);
});

// 「勢い 40→45」の形の文から、話題性の上がり幅を読む（なければ 0）
function buzzGain(text) {
  const m = /勢い\s*(\d+)\s*→\s*(\d+)/.exec(text);
  return m ? Number(m[2]) - Number(m[1]) : 0;
}

test('15.2a お騒がせ：週刊誌の報道が起きるたびに話題性が上がり、持ち味のない同じ歌手より上がり幅が大きい', () => {
  let nA = 0;
  let nB = 0;
  let sumA = 0;
  let sumB = 0;
  stageStates.forEach((st, i) => {
    for (let r = 1; r <= REPS_BUZZ; r += 1) {
      const rng = (i * 6007 + r * 104729) >>> 0;
      for (const text of runDays(withTraits(st, NONE), rng)) { nA += 1; sumA += buzzGain(text); }
      for (const text of runDays(withTraits(st, 'scandal'), rng)) { nB += 1; sumB += buzzGain(text); }
    }
  });
  assert.ok(nA >= 60 && nB >= 60, `見た週刊誌の報道 ${nA}・${nB}`);
  const meanA = sumA / nA;
  const meanB = sumB / nB;
  note('scandal buzz', nA, nB, meanB.toFixed(2), meanA.toFixed(2));
  assert.ok(meanB > meanA, `上がり幅 ${meanB.toFixed(2)} ／ なし ${meanA.toFixed(2)}`);
  assert.ok(meanB - meanA >= 2, `上がり幅の差が小さすぎる ${meanB.toFixed(2)} ／ なし ${meanA.toFixed(2)}（2ポイント以上）`);
});

// ---------------------------------------------------------------------------
// 打診と発表：引く手あまた
// ---------------------------------------------------------------------------

const offerStates = [];
for (let seed = 1; seed <= 40; seed += 1) {
  const s = advanceTo(E.create({ seed }), 'offer');
  assert.ok(s, `seed ${seed}：打診に着かない`);
  offerStates.push(s);
}

test('15.2a 引く手あまた：持ち味のない同じ歌手より、断られる確率が高い（打診の画面に出る確率）', () => {
  let rows = 0;
  let sumGap = 0;
  let down = 0;
  for (const st of offerStates) {
    // 16.8：打診の画面の数は札にある（札は開いたときに state に入るので、持ち味を付け替えても同じ歌手の同じ並び）
    const a = P.offerCards(E, withTraits(st, NONE));
    const b = P.offerCards(E, withTraits(st, 'soughtAfter'));
    assert.equal(a.length, b.length);
    a.forEach((ra, k) => {
      const rb = b[k];
      assert.equal(ra.singerId, rb.singerId);
      if (ra.state === 'cast') return; // 打診の済んだ歌手は確率を見ない
      const pa = ra.refusal.standard.p;
      const pb = rb.refusal.standard.p;
      rows += 1;
      sumGap += pb - pa;
      if (pb < pa - 1e-9) down += 1;
    });
  }
  assert.ok(rows >= 100, `比べた歌手 ${rows}`);
  assert.equal(down, 0, `引く手あまたで断られる確率が下がった歌手が ${down} 人`);
  note('soughtAfter refusal', rows, (sumGap / rows).toFixed(3));
  assert.ok(sumGap / rows >= 0.02, `断られる確率の差の平均 ${(sumGap / rows).toFixed(3)}（2ポイント以上。表の「断りやすい」）`);
});

test('15.2a 引く手あまた：出れば話題性が大きく上がる（発表で出場者の話題性が、持ち味のない同じ歌手より上がる）', () => {
  let n = 0;
  let sumGap = 0;
  let neg = 0;
  stageStates.forEach((st) => {
    // 発表の phase に入る1歩（出場者の話題性が動く）の前の state。演出の発注のあと、先頭の操作で announce に入る
    let s = D.plain(st);
    let prev = null;
    for (let k = 0; s.phase !== 'announce'; k += 1) {
      if (k > D.STEP_CAP) throw new Error('発表に着かない');
      prev = D.plain(s);
      s = stepFirst(s);
    }
    // 発表に入る1歩には、そこまでの日々の勢いの上下（momentum）も入る。持ち味は急上昇の相手の抽選にも効くので（T-734 で暦が変わり、この1歩に
    // 急上昇が入る年ができた）、上下の分を引いて、発表で動いた分だけを比べる
    const announceGain = (trait) => {
      const from = withTraits(prev, trait);
      const acts = E.actions(from);
      const r = E.apply(from, acts.find((x) => x.type === 'substitute') || acts[0]);
      if (r.state.phase !== 'announce') return null;
      const moved = {};
      for (const e of r.events) if (e.type === 'momentum' && e.field === 'buzz') moved[e.singerId] = (moved[e.singerId] || 0) + (e.after - e.before);
      const gain = new Map(r.state.singers.map((x) => [x.id, x.buzz - (from.singers.find((y) => y.id === x.id).buzz + (moved[x.id] || 0))]));
      return { cast: r.state.cast.map((c) => c.id), gain };
    };
    const A = announceGain(NONE);
    const B = announceGain('soughtAfter');
    if (!A || !B) return; // 発表に入る1歩ではなかった（まれ）
    for (const id of A.cast) {
      const gap = B.gain.get(id) - A.gain.get(id);
      n += 1;
      sumGap += gap;
      if (gap < 0) neg += 1;
    }
  });
  assert.ok(n >= 100, `比べた出場者 ${n}`);
  assert.equal(neg, 0, `引く手あまたで話題性が下がった出場者が ${neg} 人`);
  note('soughtAfter buzz', n, (sumGap / n).toFixed(2));
  assert.ok(sumGap / n >= 2, `発表の話題性の上がりの差の平均 ${(sumGap / n).toFixed(2)}（2ポイント以上。表の「話題性が大きく上がる」）`);
});

// ---------------------------------------------------------------------------
// 生まれのときの数値：若者に刺さる・お茶の間の顔・堅実で安い（名物歌手の顔ぶれで、持ち味だけを変えて作る）
// ---------------------------------------------------------------------------

// 名物歌手の持ち味を、全員 trait にして seed の顔ぶれを作る（config の一覧を一時的に書き換える。終わったら戻す）
function rosterWith(trait, seed) {
  const orig = stars.map((x) => x.trait);
  try {
    stars.forEach((x) => { x.trait = trait; });
    return D.plain(E.create({ seed }).singers);
  } finally {
    stars.forEach((x, i) => { x.trait = orig[i]; });
  }
}

const GEN_KEYS = Dopa.config.generations.map((g) => g.key);
const YOUNG = [GEN_KEYS.indexOf('g10'), GEN_KEYS.indexOf('g20')]; // 10代・20代（docs/api.md 3節の世代のキー）

test('15.2a 若者に刺さる：持ち味のない同じ歌手より、10代・20代に強く届く（ほかの世代は弱くならない）', () => {
  assert.ok(YOUNG.every((i) => i >= 0), '世代のキー');
  let n = 0;
  let gain = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const a = rosterWith(NONE, seed);
    const b = rosterWith('youth', seed);
    a.forEach((x, i) => {
      const y = b[i];
      assert.equal(y.name, x.name);
      const ra = YOUNG.reduce((t, g) => t + x.reach[g], 0) / YOUNG.length;
      const rb = YOUNG.reduce((t, g) => t + y.reach[g], 0) / YOUNG.length;
      assert.ok(rb >= ra, `${x.name}：10代・20代への届き方が下がった ${ra} → ${rb}`);
      x.reach.forEach((v, g) => assert.ok(y.reach[g] >= v - 1e-9, `${x.name}：世代 ${g} が弱くなった ${v} → ${y.reach[g]}`));
      n += 1;
      gain += rb - ra;
    });
  }
  note('youth', n, (gain / n).toFixed(3));
  assert.ok(gain / n >= 0.02, `10代・20代への届き方の増えの平均 ${(gain / n).toFixed(3)}（2ポイント以上）`);
});

test('15.2a お茶の間の顔：持ち味のない同じ歌手より、届く世代が広い（どの世代も弱くならず、いちばん弱い世代が強くなる）', () => {
  let n = 0;
  let gain = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const a = rosterWith(NONE, seed);
    const b = rosterWith('broad', seed);
    a.forEach((x, i) => {
      const y = b[i];
      x.reach.forEach((v, g) => assert.ok(y.reach[g] >= v - 1e-9, `${x.name}：世代 ${g} が弱くなった ${v} → ${y.reach[g]}`));
      const minA = Math.min(...x.reach);
      const minB = Math.min(...y.reach);
      assert.ok(minB >= minA, `${x.name}：いちばん弱い世代 ${minA} → ${minB}`);
      n += 1;
      gain += minB - minA;
    });
  }
  note('broad', n, (gain / n).toFixed(3));
  assert.ok(gain / n >= 0.02, `いちばん弱い世代の届き方の増えの平均 ${(gain / n).toFixed(3)}（2ポイント以上）`);
});

test('15.2a 堅実で安い：持ち味のない同じ歌手より、ギャラの相場が安く、安定度が高い', () => {
  let n = 0;
  let stabilityGain = 0;
  let feeNone = 0;
  let feeThrifty = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const a = rosterWith(NONE, seed);
    const b = rosterWith('thrifty', seed);
    a.forEach((x, i) => {
      const y = b[i];
      assert.ok(y.fee <= x.fee + 1e-9, `${x.name}：ギャラが高くなった ${x.fee} → ${y.fee}`);
      assert.ok(y.stability >= x.stability, `${x.name}：安定度が低くなった ${x.stability} → ${y.stability}`);
      feeNone += x.fee;
      feeThrifty += y.fee;
      stabilityGain += y.stability - x.stability;
      n += 1;
    });
  }
  note('thrifty', n, feeNone.toFixed(1), feeThrifty.toFixed(1), (stabilityGain / n).toFixed(2));
  assert.ok(feeNone >= feeThrifty * 1.1, `ギャラの合計 ${feeThrifty.toFixed(1)} ／ なし ${feeNone.toFixed(1)}（1.1倍以上の差）`);
  assert.ok(stabilityGain / n >= 2, `安定度の増えの平均 ${(stabilityGain / n).toFixed(2)}（2ポイント以上）`);
});
