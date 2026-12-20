// 画面のための view の書き足しと longNames のテスト（T-204。D-048 (5)(6)。docs/api.md 2節「T-204 の部品」・3節「longNames の決まり」・
// 7節「view の書き足し（T-204）」、docs/backlog.md「T-204 の完了条件」4）。
// (v1) singer.dropped、(v2) train.rows、(v3) offer の refusal.<fee>.leftAfter・over、(v4) news.leftAfter・toCut、
// (v5) trouble.candidates[].leftAfter・countAfterShrink、(v6) cut.options[].leftAfter、(v7) create の longNames。
// (v3)〜(v6) は「実際にその操作をしたあとの budget.left・出場者の数・phase と同じ」で確かめる（式を写すだけにしない）。
// (v2) の rankUp.p は、手計算の値と、Dopa.train.spin を引きうるすべての乱数で回して数えた値の両方と比べる。
// 共通の完了条件 C6（view・actions は乱数を引かず、何度呼んでもあとの結果が変わらない）と C7（actions は断られない）も、足した項目について見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）
const FEES = config.offer.fees.map((f) => f.key);
const FIELDS = ['popularity', 'buzz'];
const RANGE = config.singer.statRange;

// 確率などを書き換えた別のエンジン（このテストの中だけ。本物の config は変えない）
function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
function noNews(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
}
function noTrouble(c) {
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
}
// 重いトラブルが毎日必ず起きる（1年に1回まで）。軽いトラブルは止める
function heavyOnce(c) {
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
}

// 方針（policy(state, acts) → action）で、stop(state) が true になるか年が変わるまで進める
function play(E, state, { policy, stop, steps = 5000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const acts = E.actions(s);
    if (!acts.length) break;
    const a = policy ? policy(s, acts) : acts[0];
    s = E.apply(s, a).state;
  }
  return s;
}

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// 予算会議を閉じたあとの残りを動かす（予算会議の額を書き換える）
function addMeeting(s, diff) {
  return Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting + diff) }) });
}
const withRng = (s, rng) => Object.assign({}, s, { rng });
const leftOf = (E, s) => E.view(s).budget.left;

// ---------------------------------------------------------------------------
// (v1) singer.dropped
// ---------------------------------------------------------------------------

const QUIET = engineWith((c) => {
  noNews(c);
  noTrouble(c);
});
const HEAVY1 = engineWith((c) => {
  noNews(c);
  heavyOnce(c);
});

// トラブルの起きないエンジンで打診を閉じたあとまで進め、毎日必ず起きるエンジンで1歩進めて降板を開く
function openTrouble(D, seed, quiet = QUIET) {
  const s = play(quiet.engine, quiet.engine.create({ seed }), { stop: (x) => x.done.includes('offer') && x.phase === 'year' });
  assert.equal(s.phase, 'year');
  const r = D.engine.apply(s, { type: 'advance' });
  assert.equal(r.state.phase, 'trouble');
  return r.state;
}

test('(v1) singer.dropped：今年降板した歌手（shrink・substitute を決めたもの）だけ true で、そのとき cast は false。手当ての前（phase trouble）はまだ false。年をまたぐと false に戻る', () => {
  let seen = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    for (const choice of ['shrink', 'substitute']) {
      const E = HEAVY1.engine;
      const s = openTrouble(HEAVY1, seed);
      const out = s.trouble.singerId;
      const v = E.view(s);
      assert.ok(v.singers.every((x) => x.dropped === false), '手当ての前は誰も降板していない');
      assert.equal(v.singers.find((x) => x.id === out).cast, true, '手当ての前は降板する歌手もまだ出場者');
      const act = choice === 'shrink' ? { type: 'shrink' } : E.actions(s).find((a) => a.type === 'substitute');
      if (!act) continue;
      const after = E.apply(s, act).state;
      const va = E.view(after);
      assert.deepEqual(plain(va.singers.filter((x) => x.dropped).map((x) => x.id)), [out]);
      const o = va.singers.find((x) => x.id === out);
      assert.equal(o.cast, false);
      assert.equal(o.team, null);
      if (choice === 'substitute') {
        const sub = va.singers.find((x) => x.id === act.singerId);
        assert.equal(sub.cast, true);
        assert.equal(sub.dropped, false, '代役は降板していない');
      }
      // 断った歌手・打診していない歌手（どれも cast false）は dropped false
      for (const x of va.singers) if (x.id !== out) assert.equal(x.dropped, false);
      // どの phase でも入る：同じ年の後ろの phase でも true のまま
      const later = play(QUIET.engine, after, { stop: (x) => x.phase === 'order' });
      assert.equal(later.phase, 'order');
      assert.equal(QUIET.engine.view(later).singers.find((x) => x.id === out).dropped, true);
      // 年をまたぐと state.dropouts が空になり、false に戻る
      const next = play(QUIET.engine, later, { stop: (x) => x.phase === 'ending' });
      if (next.year === 2) {
        const vn = QUIET.engine.view(next);
        assert.ok(vn.singers.every((x) => x.dropped === false));
        seen += 1;
      }
    }
  }
  assert.ok(seen >= 6, `2年目まで見られたのは ${seen} 回`);
});

// ---------------------------------------------------------------------------
// (v2) train.rows：rankUp.p（数え上げ）と capped
// ---------------------------------------------------------------------------

// 育成スピンを開いたところ（回す前）
function toTrain(E, seed) {
  const s = play(E, E.create({ seed }), { stop: (x) => x.phase === 'train' && !x.train.spun });
  assert.equal(s.phase, 'train');
  return s;
}

// state の歌手 id の数値を書き換えた state（新しいオブジェクト）
function withStats(s, id, stats) {
  const t = structuredClone(s);
  Object.assign(t.singers.find((x) => x.id === id), stats);
  return t;
}

function rowOf(E, s, id) {
  return E.view(s).train.rows.find((r) => r.singerId === id);
}

// Dopa.train.spin を「引きうるすべての乱数」で回し、ランクが上がった場合の確率を足す（役 × 人気の幅の整数 × 話題性の幅の整数）。
// spin が引くのは weighted（役）→ next（人気の幅）→ next（話題性の幅）の3つ（train.js の頭の注）。式を写さずに本物の spin で数える
function bruteRankUp(D, state, id) {
  const outs = D.config.train.outcomes;
  const total = outs.reduce((a, o) => a + o.prob, 0);
  let p = 0;
  for (const o of outs) {
    if (!(o.prob > 0)) continue;
    const n = (w) => Math.max(w[0], w[1]) - w[0] + 1;
    const np = n(o.popularity);
    const nb = n(o.buzz);
    for (let i = 0; i < np; i += 1) {
      for (let j = 0; j < nb; j += 1) {
        const draws = [(i + 0.5) / np, (j + 0.5) / nb];
        const fake = { weighted: () => o, next: () => draws.shift() };
        const t = structuredClone(state);
        const res = D.train.spin(t, fake, id);
        if (res.changes.some((c) => D.train.rankedUp(c))) p += o.prob / total / (np * nb);
      }
    }
  }
  return p;
}

test('(v2) train.rows：並びは view の singers と同じ（顔ぶれの全員）。行は { singerId, rankUp: { p, pLabel }, capped }。pLabel は「{pct}%」', () => {
  for (const seed of [1, 2, 3]) {
    const s = toTrain(U, seed);
    const v = U.view(s);
    assert.deepEqual(v.train.rows.map((r) => r.singerId), v.singers.map((x) => x.id));
    for (const r of v.train.rows) {
      assert.deepEqual(Object.keys(r), ['singerId', 'rankUp', 'capped']);
      assert.deepEqual(Object.keys(r.rankUp), ['p', 'pLabel']);
      assert.ok(r.rankUp.p >= 0 && r.rankUp.p <= 1);
      assert.equal(r.rankUp.pLabel, `${Math.round(r.rankUp.p * 100)}%`);
    }
    // train でない phase では view.train は null（rows もない）
    assert.equal(U.view(U.create({ seed })).train, null);
  }
});

test('(v2) rankUp.p：手計算と同じ（境目のすぐ下・上限に届いた歌手・はずれだけの config・人気と話題性を別々に引く合わせ方）', () => {
  const s = toTrain(U, 1);
  const id = s.singers[0].id;
  // いまの config の役（大当たり 0.1 人気+9〜13 勢い+4〜8／当たり 0.3 +4〜7 +2〜4／小当たり 0.4 +2〜4 +1〜2／はずれ 0.2）と、
  // ランクの境目（S 85・A 75・B 65・C 55 …）、上限（人気 95・話題性 99）で手で数える
  assert.deepEqual(config.train.outcomes.map((o) => [o.prob, o.popularity, o.buzz]), [[0.1, [9, 13], [4, 8]], [0.3, [4, 7], [2, 4]], [0.4, [2, 4], [1, 2]], [0.2, [0, 0], [0, 0]]]);
  const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-12, `${msg}：${a} と ${b}`);
  // 人気 84（S のすぐ下）・話題性 99（上限）：人気は当たりの役ならどれも上がる、話題性は上がらない → 0.1 + 0.3 + 0.4 = 0.8
  let r = rowOf(U, withStats(s, id, { popularity: 84, buzz: 99 }), id);
  near(r.rankUp.p, 0.8, '人気 84・話題性 99');
  assert.equal(r.rankUp.pLabel, '80%');
  assert.deepEqual(plain(r.capped), ['buzz']);
  // 人気 82・話題性 99：小当たり +2〜4 → 84・85・86 のうち 2つ → 0.1 + 0.3 + 0.4 × 2/3
  r = rowOf(U, withStats(s, id, { popularity: 82, buzz: 99 }), id);
  near(r.rankUp.p, 0.1 + 0.3 + (0.4 * 2) / 3, '人気 82・話題性 99');
  assert.equal(r.rankUp.pLabel, '67%');
  // 人気 95（上限。S）・話題性 99（上限。S）：何も上がらない
  r = rowOf(U, withStats(s, id, { popularity: 95, buzz: 99 }), id);
  assert.equal(r.rankUp.p, 0);
  assert.equal(r.rankUp.pLabel, '0%');
  assert.deepEqual(plain(r.capped), ['popularity', 'buzz']);
  // 人気 90（S。上限の手前）・話題性 60（C）：人気は S のままで上がらない。話題性は大当たり +4〜8 → 64〜68 のうち 4つ、当たり +2〜4 → 62〜64 は上がらない
  r = rowOf(U, withStats(s, id, { popularity: 90, buzz: 60 }), id);
  near(r.rankUp.p, (0.1 * 4) / 5, '人気 90・話題性 60');
  assert.deepEqual(plain(r.capped), []);
  // 人気 70（B）・話題性 60：大当たりは人気で必ず上がる、当たりは人気 74〜77 のうち 3つ、小当たりは 72〜74 で上がらない → 0.1 + 0.3 × 3/4
  r = rowOf(U, withStats(s, id, { popularity: 70, buzz: 60 }), id);
  near(r.rankUp.p, 0.1 + (0.3 * 3) / 4, '人気 70・話題性 60');

  // はずれだけの config：誰でも 0
  const MISS = engineWith((c) => {
    for (const o of c.train.outcomes) o.prob = o.key === 'miss' ? 1 : 0;
  });
  for (const row of MISS.engine.view(toTrain(MISS.engine, 1)).train.rows) assert.equal(row.rankUp.p, 0);

  // 人気と話題性を別々に引く合わせ方：役が1つ（人気 +0〜1・話題性 +0〜1）で、人気 64・話題性 64（どちらも B のすぐ下）なら
  // 1 −（1 − 1/2）（1 − 1/2）＝ 0.75（足すと 1、大きいほうだけなら 0.5 になる）
  const HALF = engineWith((c) => {
    c.train.outcomes = [{ key: 'only', label: '一つ', prob: 1, popularity: [0, 1], buzz: [0, 1] }];
  });
  const h = toTrain(HALF.engine, 1);
  const hid = h.singers[0].id;
  r = rowOf(HALF.engine, withStats(h, hid, { popularity: 64, buzz: 64 }), hid);
  assert.equal(r.rankUp.p, 0.75);
  assert.equal(r.rankUp.pLabel, '75%');
  // 上限で止まる：statRange の上が S の境目より下（84）なら、人気 83 から +0〜3（83・84・84・84）はどれも S に届かない → 0
  const CAP = engineWith((c) => {
    c.singer.statRange.popularity = [20, 84];
    c.train.outcomes = [{ key: 'only', label: '一つ', prob: 1, popularity: [0, 3], buzz: [0, 0] }];
  });
  const cp = toTrain(CAP.engine, 1);
  const cid = cp.singers[0].id;
  r = rowOf(CAP.engine, withStats(cp, cid, { popularity: 83, buzz: 50 }), cid);
  assert.equal(r.rankUp.p, 0);
  assert.equal(bruteRankUp(CAP, withStats(cp, cid, { popularity: 83, buzz: 50 }), cid), 0);
  assert.deepEqual(plain(rowOf(CAP.engine, withStats(cp, cid, { popularity: 84, buzz: 50 }), cid).capped), ['popularity']);
  // 役の確率の合計が 1 でなくても、spin の weighted と同じく合計で割る（0.5 だけの役は確率 1）
  const SCALED = engineWith((c) => {
    c.train.outcomes = [{ key: 'only', label: '一つ', prob: 0.5, popularity: [0, 1], buzz: [0, 1] }];
  });
  const sc = toTrain(SCALED.engine, 1);
  assert.equal(rowOf(SCALED.engine, withStats(sc, sc.singers[0].id, { popularity: 64, buzz: 64 }), sc.singers[0].id).rankUp.p, 0.75);
});

test('(v2) rankUp.p は、Dopa.train.spin を引きうるすべての乱数で回して数えた確率と同じ（いまの config。多数の歌手と数値）', () => {
  let checked = 0;
  // T-602（15.1）：顔ぶれが24 → 16組になり、1シードの歌手の数が減ったので、シードを4つ → 6つにした（数える歌手の数を前と同じくらいに保つ）
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = toTrain(U, seed);
    for (const row of U.view(s).train.rows) {
      const p = bruteRankUp(Dopa, s, row.singerId);
      assert.ok(Math.abs(row.rankUp.p - p) < 1e-12, `seed ${seed} ${row.singerId}：${row.rankUp.p} と ${p}`);
      checked += 1;
    }
  }
  // 境目のまわりと上限のまわりの数値を全部
  const s = toTrain(U, 5);
  const id = s.singers[0].id;
  for (let pop = RANGE.popularity[0]; pop <= RANGE.popularity[1]; pop += 1) {
    const buzz = RANGE.buzz[0] + ((pop * 7) % (RANGE.buzz[1] - RANGE.buzz[0] + 1));
    const t = withStats(s, id, { popularity: pop, buzz });
    const row = rowOf(U, t, id);
    const p = bruteRankUp(Dopa, t, id);
    assert.ok(Math.abs(row.rankUp.p - p) < 1e-12, `人気 ${pop} 話題性 ${buzz}：${row.rankUp.p} と ${p}`);
    assert.deepEqual(plain(row.capped), FIELDS.filter((f) => t.singers[0][f] >= RANGE[f][1]));
    checked += 1;
  }
  assert.ok(checked > 150);
});

test('(v2) capped は上限に届いた数値だけ（人気 → 話題性の並び）。showRanks が false なら rankUp は null で、capped はそのまま。回したあとも、回したあとの数値で出す', () => {
  const s = toTrain(U, 2);
  const id = s.singers[0].id;
  assert.deepEqual(plain(rowOf(U, withStats(s, id, { popularity: 95, buzz: 50 }), id).capped), ['popularity']);
  assert.deepEqual(plain(rowOf(U, withStats(s, id, { popularity: 94, buzz: 98 }), id).capped), []);
  assert.deepEqual(plain(rowOf(U, withStats(s, id, { popularity: 50, buzz: 99 }), id).capped), ['buzz']);
  const NORANK = engineWith((c) => {
    c.singer.showRanks = false;
  });
  const n = toTrain(NORANK.engine, 2);
  const nid = n.singers[0].id;
  const rows = NORANK.engine.view(withStats(n, nid, { popularity: 95, buzz: 99 })).train.rows;
  for (const r of rows) assert.equal(r.rankUp, null);
  assert.deepEqual(plain(rows.find((r) => r.singerId === nid).capped), ['popularity', 'buzz']);
  // 回したあと：rows は回したあとの数値（view の singers と同じ人気の高い順に並び直る）
  const spun = U.apply(s, { type: 'spinTrain', singerId: id }).state;
  const v = U.view(spun);
  assert.equal(v.train.spun, true);
  assert.deepEqual(v.train.rows.map((r) => r.singerId), v.singers.map((x) => x.id));
  const me = spun.singers.find((x) => x.id === id);
  const r = v.train.rows.find((x) => x.singerId === id);
  assert.ok(Math.abs(r.rankUp.p - bruteRankUp(Dopa, spun, id)) < 1e-12);
  assert.deepEqual(plain(r.capped), FIELDS.filter((f) => me[f] >= RANGE[f][1]));
});

// ---------------------------------------------------------------------------
// (v3) offer の refusal.<fee>.leftAfter・over
// ---------------------------------------------------------------------------

function toOffer(E, seed) {
  const s = play(E, E.create({ seed }), { stop: (x) => x.phase === 'offer' });
  assert.equal(s.phase, 'offer');
  return s;
}

// 返事が answer になる乱数の状態を探して打診する
function offerWith(E, s, singerId, fee, answer) {
  for (let k = 1; k < 5000; k += 1) {
    const r = E.apply(withRng(s, k), { type: 'offer', singerId, fee });
    if (r.events[0].answer === answer) return r;
  }
  throw new Error(`${singerId} の ${answer} が見つからない`);
}

test('(v3) offer：leftAfter ＝ いまの残り − 提示の額（提示ごとに額が違う）、over は 0 を割るときだけ。承諾したあとの budget.left と同じ。保留・お断りでは残りは動かない', () => {
  let overs = 0;
  let accepted = 0;
  let distinct = 0;
  for (const seed of [1, 2, 3, 4]) {
    let s = toOffer(QUIET.engine, seed);
    for (let round = 0; round < 3; round += 1) {
      const v = U.view(s);
      const left = v.budget.left;
      for (const row of v.offer.rows) {
        // 提示ごとの額（安く ≤ 相場どおり ≤ 上乗せ。ギャラの安い歌手は丸めで同じ額になることがある）と、それぞれの leftAfter
        const amounts = FEES.map((f) => row.refusal[f].amount);
        for (let k = 1; k < amounts.length; k += 1) assert.ok(amounts[k - 1] <= amounts[k], `${row.singerId}：${amounts}`);
        if (new Set(amounts).size === FEES.length) {
          assert.equal(new Set(FEES.map((f) => row.refusal[f].leftAfter)).size, FEES.length, '額が違えば leftAfter も違う');
          distinct += 1;
        }
        for (const f of FEES) {
          const ref = row.refusal[f];
          assert.equal(ref.leftAfter, r1(left - ref.amount));
          assert.equal(ref.over, ref.leftAfter < 0);
          if (ref.over) overs += 1;
        }
      }
      // 頼める歌手の何人かに、3つの提示で承諾させて、残りが leftAfter になることを見る
      const free = v.offer.rows.filter((r) => r.state === 'free' || r.state === 'held');
      for (const row of free.slice(0, 3)) {
        for (const f of FEES) {
          const acc = offerWith(U, s, row.singerId, f, 'accept');
          assert.equal(leftOf(U, acc.state), row.refusal[f].leftAfter, `seed ${seed} ${row.singerId} ${f}`);
          accepted += 1;
          for (const answer of ['hold', 'decline']) {
            const r = offerWith(U, s, row.singerId, f, answer);
            assert.equal(leftOf(U, r.state), left, `${answer} では引かれない`);
          }
        }
      }
      // 残りを小さくして、0 を割る提示が出るようにする
      s = addMeeting(s, -left + 1);
    }
  }
  assert.ok(overs > 0, 'over が true の提示がある');
  assert.ok(distinct > 100, `3つの額が違う行 ${distinct}`);
  assert.ok(accepted >= 36);
});

// ---------------------------------------------------------------------------
// (v4) news.leftAfter・toCut
// ---------------------------------------------------------------------------

function newsEngine(kind, searchProb) {
  return engineWith((c) => {
    c.news.boom.prob = kind === 'boom' ? 1 : 0;
    c.news.scandal.prob = kind === 'scandal' ? 1 : 0;
    c.guest.prob = 0;
    if (searchProb !== undefined) c.news.search.prob = searchProb;
    noTrouble(c);
  });
}
const BOOM = newsEngine('boom');
const SCANDAL_FOUND = newsEngine('scandal', 1);
const SCANDAL_LOST = newsEngine('scandal', 0);

// スポンサー営業で先頭から2社を選び、ニュースが開いたところ
function toNews(E, seed) {
  const s = play(E, E.create({ seed }), {
    policy: (x, acts) => {
      if (x.phase === 'sponsor' && x.draft.sponsors.length < 2) return acts.find((a) => a.type === 'toggleSponsor' && !x.draft.sponsors.includes(a.sponsor));
      return acts[0];
    },
    stop: (x) => x.phase === 'news',
  });
  assert.equal(s.phase, 'news');
  return s;
}

function checkNews(E, s, label) {
  const v = E.view(s).news;
  assert.equal(typeof v.leftAfter, 'number');
  assert.equal(v.toCut, v.leftAfter < 0);
  const r = E.apply(s, { type: 'proceed' });
  assert.equal(leftOf(E, r.state), v.leftAfter, `${label}：proceed したあとの残り`);
  assert.equal(r.state.phase, v.toCut ? 'cut' : 'year', `${label}：proceed で cut に入るか`);
  return v;
}

test('(v4) news：好調・不祥事（代わり探しの前・見つかった後・見つからなかった後）で、leftAfter と toCut が proceed したあとの budget.left と phase に合う', () => {
  const seen = { boom: 0, scandal: 0, found: 0, lost: 0, toCut: 0, notCut: 0 };
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const shift of [null, 'tight']) {
      // 好調
      let s = toNews(BOOM.engine, seed);
      if (shift) s = addMeeting(s, -leftOf(BOOM.engine, s) - config.news.boom.add - 0.5);
      let v = checkNews(BOOM.engine, s, `boom seed ${seed}`);
      assert.equal(v.leftAfter, r1(leftOf(BOOM.engine, s) + config.news.boom.add));
      seen.boom += 1;
      seen[v.toCut ? 'toCut' : 'notCut'] += 1;
      // 不祥事（代わり探しの前）
      s = toNews(SCANDAL_FOUND.engine, seed);
      if (shift) s = addMeeting(s, -leftOf(SCANDAL_FOUND.engine, s) + 0.5);
      v = checkNews(SCANDAL_FOUND.engine, s, `scandal seed ${seed}`);
      assert.equal(v.leftAfter, r1(leftOf(SCANDAL_FOUND.engine, s) + SCANDAL_FOUND.engine.view(s).news.delta));
      seen.scandal += 1;
      seen[v.toCut ? 'toCut' : 'notCut'] += 1;
      // 代わりが見つかった後：代わりの協賛を足した数
      const found = SCANDAL_FOUND.engine.apply(s, { type: 'searchSponsor' }).state;
      v = checkNews(SCANDAL_FOUND.engine, found, `found seed ${seed}`);
      const fv = SCANDAL_FOUND.engine.view(found).news;
      assert.equal(fv.found, true);
      assert.equal(v.leftAfter, r1(leftOf(SCANDAL_FOUND.engine, found) + fv.delta + fv.replacement.add));
      seen.found += 1;
      seen[v.toCut ? 'toCut' : 'notCut'] += 1;
      // 見つからなかった後：撤退の額だけ
      const lost = SCANDAL_LOST.engine.apply(toNewsWithMeeting(SCANDAL_LOST.engine, seed, shift), { type: 'searchSponsor' }).state;
      const lv = SCANDAL_LOST.engine.view(lost).news;
      assert.equal(lv.found, false);
      v = checkNews(SCANDAL_LOST.engine, lost, `lost seed ${seed}`);
      assert.equal(v.leftAfter, r1(leftOf(SCANDAL_LOST.engine, lost) + lv.delta));
      seen.lost += 1;
      seen[v.toCut ? 'toCut' : 'notCut'] += 1;
    }
  }
  assert.ok(seen.toCut > 0 && seen.notCut > 0, JSON.stringify(seen));
});

function toNewsWithMeeting(E, seed, shift) {
  const s = toNews(E, seed);
  return shift ? addMeeting(s, -leftOf(E, s) + 0.5) : s;
}

// ---------------------------------------------------------------------------
// (v5) trouble.candidates[].leftAfter・countAfterShrink
// ---------------------------------------------------------------------------

const HEAVY1_NOREFUND = engineWith((c) => {
  noNews(c);
  heavyOnce(c);
  c.trouble.refundDropped = false;
});

test('(v5) trouble：candidates[].leftAfter はその候補で substitute したあとの budget.left、countAfterShrink は shrink したあとの出場者の数（refundDropped の true・false とも）', () => {
  let subs = 0;
  for (const D of [HEAVY1, HEAVY1_NOREFUND]) {
    const E = D.engine;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = openTrouble(D, seed);
      const v = E.view(s).trouble;
      const entry = s.cast.find((x) => x.id === s.trouble.singerId);
      const left = leftOf(E, s);
      assert.equal(v.countAfterShrink, s.cast.length - 1);
      const shr = E.apply(s, { type: 'shrink' }).state;
      assert.equal(shr.cast.length, v.countAfterShrink);
      for (const c of v.candidates) {
        // docs/api.md 7節 (v5) の式：いまの残り ＋（refundDropped なら降板した歌手の出演料）− 候補の fee
        assert.equal(c.leftAfter, r1(left + (D.config.trouble.refundDropped ? entry.fee : 0) - c.fee));
        const r = E.apply(s, { type: 'substitute', singerId: c.singerId });
        assert.equal(leftOf(E, r.state), c.leftAfter, `seed ${seed} ${c.singerId}`);
        assert.equal(r.state.cast.length, s.cast.length, '代役なら出場者の数は変わらない');
        subs += 1;
      }
    }
  }
  assert.ok(subs >= 30, `${subs} 通り`);
});

test('(v5) trouble：出場歌手の発表のあと（組があるとき）と、残りが0を割るときも合う（substitute で cut に入るなら leftAfter < 0）', () => {
  let cuts = 0;
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    const s0 = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.done.includes('announce') && x.phase === 'year' });
    const r0 = HEAVY1.engine.apply(s0, { type: 'advance' });
    assert.equal(r0.state.phase, 'trouble');
    for (const tight of [false, true]) {
      const s = tight ? addMeeting(r0.state, -leftOf(HEAVY1.engine, r0.state)) : r0.state;
      const v = HEAVY1.engine.view(s).trouble;
      assert.ok(v.team !== null);
      for (const c of v.candidates) {
        const r = HEAVY1.engine.apply(s, { type: 'substitute', singerId: c.singerId });
        assert.equal(leftOf(HEAVY1.engine, r.state), c.leftAfter);
        assert.equal(r.state.phase, c.leftAfter < 0 ? 'cut' : 'year');
        if (c.leftAfter < 0) cuts += 1;
      }
      assert.equal(HEAVY1.engine.apply(s, { type: 'shrink' }).state.cast.length, v.countAfterShrink);
    }
  }
  assert.ok(cuts > 0);
});

// ---------------------------------------------------------------------------
// (v6) cut.options[].leftAfter
// ---------------------------------------------------------------------------

test('(v6) cut：options[].leftAfter ＝ cut.left ＋ gain で、その削り方をしたあとの budget.left と同じ（borrow なら 0）。ランダムな操作で多数のケチ進行', () => {
  const kinds = {};
  for (let seed = 1; seed <= 80; seed += 1) {
    const rand = lcg(seed * 131 + 5);
    let s = U.create({ seed });
    for (let i = 0; i < 4000 && s.year === 1; i += 1) {
      const acts = U.actions(s);
      if (s.phase === 'cut') {
        const v = U.view(s).cut;
        for (const o of v.options) {
          assert.equal(o.leftAfter, r1(v.left + o.gain));
          const r = U.apply(s, { type: 'cut', id: o.id });
          assert.notEqual(r.events[0].type, 'rejected');
          assert.equal(leftOf(U, r.state), o.leftAfter, `seed ${seed} ${o.id}`);
          if (o.kind === 'borrow') assert.equal(o.leftAfter, 0);
          kinds[o.kind] = (kinds[o.kind] || 0) + 1;
        }
      }
      let a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
      if (s.phase === 'stage' && rand() < 0.7) a = acts.find((x) => x.type === 'toggleStage' && !s.draft.stage.includes(x.stage)) || a;
      const r = U.apply(s, a);
      s = r.state;
      if (a.type === 'proceed' && r.events[0].key === 'budget') s = addMeeting(s, -(seed % 4) * 2);
    }
  }
  for (const k of ['host', 'singer', 'stage', 'reuseSet']) assert.ok(kinds[k] > 0, `${k}：${JSON.stringify(kinds)}`);
});

// ---------------------------------------------------------------------------
// (v7) create の longNames
// ---------------------------------------------------------------------------

// config.names の部品で作れる名前をすべて（テストの中で作る。エンジンの関数を使わない）
function allPartNames() {
  const n = config.names;
  const out = new Set();
  for (const pool of Object.values(n.solo)) {
    for (const f of pool.family) for (const g of pool.given) out.add(`${f}${/^[㐀-鿿]/.test(g) ? n.space : ''}${g}`);
  }
  for (const pt of n.group.patterns) for (const h of n.group.head) for (const t of n.group.tail) out.add(pt.replace('{h}', h).replace('{t}', t));
  return out;
}
const PARTS = allPartNames();
const len = (name) => Array.from(name).length;
const withoutNames = (s) => {
  const t = plain(s);
  for (const x of t.singers) delete x.name;
  return t;
};

test('(v7) longNames：同じシードなら名前のほかの state（数値・相性・ギャラ・個人差・rng・並び）は longNames なしと同じで、キーも同じ。名前はどれも短くならない', () => {
  const maxLen = Math.max(...[...PARTS].map(len));
  let longer = 0;
  for (let seed = 1; seed <= 2000; seed += 1) {
    const a = U.create({ seed });
    const b = U.create({ seed, longNames: true });
    assert.deepEqual(withoutNames(b), withoutNames(a), `seed ${seed}`);
    assert.deepEqual(Object.keys(b), Object.keys(a));
    assert.equal(b.rng, a.rng, '本流の乱数は同じだけ引く');
    const names = b.singers.map((x) => x.name);
    assert.equal(new Set(names).size, names.length, `seed ${seed}：顔ぶれの中で重ならない`);
    b.singers.forEach((x, i) => {
      assert.ok(PARTS.has(x.name), `seed ${seed}：${x.name} は部品で作れる名前`);
      assert.ok(len(x.name) >= len(a.singers[i].name), `seed ${seed}：${x.name} が ${a.singers[i].name} より短い`);
      if (len(x.name) > len(a.singers[i].name)) longer += 1;
    });
    if (seed <= 50) assert.equal(Math.max(...names.map(len)), maxLen, 'いちばん長い名前が入る');
  }
  assert.ok(longer > 2000 * 10, `長くなった歌手 ${longer}`);
  // 省けば false（ふつうの名前）。longNames: false も同じ
  assert.deepEqual(plain(U.create({ seed: 3, longNames: false })), plain(U.create({ seed: 3 })));
});

test('(v7) longNames：同じ操作の並びなら、名前のほかは longNames なしと同じ結果（1年目の終わりまで。名前の入る文を除く）', () => {
  for (const seed of [1, 2, 3]) {
    let a = U.create({ seed });
    let b = U.create({ seed, longNames: true });
    for (let i = 0; i < 4000 && a.year === 1; i += 1) {
      const act = U.actions(a)[0];
      assert.deepEqual(plain(U.actions(b)[0]), plain(act));
      a = U.apply(a, act).state;
      b = U.apply(b, act).state;
      assert.equal(b.rng, a.rng);
      assert.equal(b.phase, a.phase);
      assert.equal(b.day, a.day);
      assert.deepEqual(withoutNames(b).singers, withoutNames(a).singers);
      assert.equal(leftOf(U, b), leftOf(U, a));
    }
    assert.equal(a.year, 2);
    // 年をまたいでデビューする歌手（4節 nextYear の (5)）の名前は、ふつうの引き方のまま
    const debutA = a.singers.filter((x) => !U.create({ seed }).singers.some((y) => y.id === x.id));
    const debutB = b.singers.filter((x) => !U.create({ seed }).singers.some((y) => y.id === x.id));
    assert.deepEqual(debutB.map((x) => x.name), debutA.map((x) => x.name));
  }
});

// ---------------------------------------------------------------------------
// C6・C7：足した項目について
// ---------------------------------------------------------------------------

test('C6・C7：train・offer・news・trouble・cut と、どの phase の singers でも、view・actions を何度呼んでも state（rng）とあとの結果が変わらない。actions は断られない', () => {
  const seenPhases = new Set();
  const engines = [U, HEAVY1.engine, SCANDAL_FOUND.engine, BOOM.engine];
  for (const E of engines) {
    for (let seed = 1; seed <= 6; seed += 1) {
      const rand = lcg(seed * 17 + 3);
      let s = E.create({ seed, longNames: seed % 2 === 0 });
      for (let i = 0; i < 4000 && s.year === 1; i += 1) {
        const json = JSON.stringify(s);
        const v1 = plain(E.view(s));
        const acts = E.actions(s);
        const v2 = plain(E.view(s));
        assert.deepEqual(v2, v1);
        assert.deepEqual(plain(E.actions(s)), plain(acts));
        assert.equal(JSON.stringify(s), json, 'view・actions は state を書き換えない');
        if (['train', 'offer', 'news', 'trouble', 'cut'].includes(s.phase)) seenPhases.add(s.phase);
        const a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
        const r = E.apply(s, a);
        assert.notEqual(r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
        // view を呼ばずに同じ操作をしたのと同じ結果
        const fresh = E.apply(JSON.parse(json), a);
        assert.deepEqual(plain(r.state), plain(fresh.state));
        s = r.state;
        if (a.type === 'proceed' && r.events[0].key === 'budget') s = addMeeting(s, -(seed % 3) * 2);
      }
    }
  }
  for (const p of ['train', 'offer', 'news', 'trouble', 'cut']) assert.ok(seenPhases.has(p), `${p} を通った`);
});
