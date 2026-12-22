// 年をまたぐ育ちのテスト（T-110。企画書3節「歌手は年をまたいで育つ」、docs/api.md 6節の yearStarted.farewell・debuted、
// 7節の singer.farewellHint・tier・appearances）。宿題 H-008 (2)（勢い・人気の平均が年ごとに上がり続けない）もここで見る。
// 期待する決まり（出場した歌手の出場回数が増え格が境目で変わる、初出場は話題性が高く大御所は人気と歌唱力が安定、引退の前の年にほのめかし、
// デビューの名前は顔ぶれの中で重ならない、顔ぶれの数が打診で perTeam × 2 組（T-602 から8組）そろう範囲）は企画書・docs/api.md・docs/backlog.md「T-110 の完了条件」から写す。
// 確率・幅・人数は config の仮の値なので、値そのものではなく「config の幅の中か」「向きが合うか」を見る。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、nextYear についてここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noBooking } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const G = Dopa.growth;
const S = Dopa.singers;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const c = config.singer;
const g = config.growth;
const NEED = config.cast.perTeam * 2; // 打診でそろえる組の数（docs/api.md 4節）
const FIELDS = ['popularity', 'skill', 'buzz', 'stability'];

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

const NB = engineWith(noBooking); // 声がけなし（T-703）

// ---------------------------------------------------------------------------
// 道具
// ---------------------------------------------------------------------------

// actions の先頭で年を進め、結果に着くたびに onResult(state)。更迭の年も続けて見るため、結果の判定を「目標に届かず」に書き換えて nextYear を出す
// （更迭までで終わると何十年も見られないので。書き換えるのは judged.verdict と missStreak だけで、育ちの決まりには関わらない）。
// onNextYear(before, result)：nextYear の前の state と apply の戻り。onStep(before, action, result)：それ以外の操作
function playYears(E, seed, years, { onResult, onNextYear, onStep } = {}) {
  let s = E.create({ seed });
  for (let i = 0; i < 200000 && s.year <= years; i += 1) {
    if (s.phase === 'result') {
      if (onResult) onResult(s);
      if (s.year === years) return s;
      const x = plain(s);
      if (x.judged.verdict === 'fired') {
        x.judged.verdict = 'warned';
        x.missStreak = 1;
      }
      const r = E.apply(x, { type: 'nextYear' });
      assert.notEqual(r.events[0].type, 'rejected', JSON.stringify(r.events[0]));
      if (onNextYear) onNextYear(x, r);
      s = r.state;
      continue;
    }
    const acts = E.actions(s);
    assert.ok(acts.length, `${s.phase} で操作がない`);
    const r = E.apply(s, acts[0]);
    assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(r.events[0])}`);
    if (onStep) onStep(s, acts[0], r);
    s = r.state;
  }
  return s;
}

// 年の進行を回さずに、育ちだけを何年も回す（growth.nextYear を直に呼ぶ。今年の本番で歌ったのは、顔ぶれから乱数で選んだ NEED 組）。
// 1年のうちの勢い・人気の上下は入らないので、数値の平均ではなく、人数・名前・範囲・相性の決まりを見るのに使う
function growYears(seed, years, onYear) {
  const rng = Dopa.rng.create(seed * 7919 + 1);
  const pick = Dopa.rng.create(seed + 100003);
  const roster = S.createRoster(rng);
  let state = { year: 1, singers: roster.singers, relations: roster.relations, nextSingerId: roster.nextId, farewellHints: [], farewells: [], show: null };
  for (let y = 1; y < years; y += 1) {
    const ids = pick.shuffle(state.singers.map((s) => s.id)).slice(0, NEED);
    const before = plain(state);
    state = plain(state);
    state.show = { results: ids.map((id) => ({ singerId: id })) };
    state.year += 1;
    const out = G.nextYear(state, rng);
    state.show = null;
    onYear(before, state, out, ids);
  }
}

function checkRoster(state, label) {
  const ids = state.singers.map((s) => s.id);
  const names = state.singers.map((s) => s.name);
  assert.equal(new Set(ids).size, ids.length, `${label}：id が重ならない`);
  assert.equal(new Set(names).size, names.length, `${label}：名前が重ならない`);
  assert.ok(state.singers.length >= g.roster.min && state.singers.length <= g.roster.max, `${label}：人数 ${state.singers.length}`);
  assert.ok(g.roster.min > NEED, `下限は ${NEED} 組（perTeam × 2）より多い`);
  for (const s of state.singers) {
    for (const f of FIELDS) {
      assert.ok(Number.isInteger(s[f]) && s[f] >= c.statRange[f][0] && s[f] <= c.statRange[f][1], `${label}：${s.id} ${f}=${s[f]}`);
    }
    assert.ok(s.fee >= c.fee.range[0] && s.fee <= c.fee.range[1], `${label}：${s.id} fee=${s.fee}`);
    assert.ok(Math.abs(s.fee * 10 ** c.fee.decimals - Math.round(s.fee * 10 ** c.fee.decimals)) < 1e-9, `${label}：ギャラの刻み ${s.fee}`);
    assert.ok(Number.isInteger(s.appearances) && s.appearances >= 0);
    assert.equal(s.reach.length, config.generations.length);
    assert.ok(config.genres.some((x) => x.key === s.genre));
  }
  // 相性：顔ぶれの中の2人、同じ2人に2つ以上ない、1人 maxPerSinger まで、数は config まで
  const pairs = new Set();
  const count = {};
  for (const rel of state.relations) {
    assert.ok(ids.includes(rel.a) && ids.includes(rel.b), `${label}：相性は顔ぶれの中の2人（${rel.a}・${rel.b}）`);
    assert.notEqual(rel.a, rel.b);
    const key = [rel.a, rel.b].sort().join('|');
    assert.ok(!pairs.has(key), `${label}：同じ2人 ${key}`);
    pairs.add(key);
    for (const id of [rel.a, rel.b]) count[id] = (count[id] || 0) + 1;
  }
  for (const n of Object.values(count)) assert.ok(n <= c.relations.maxPerSinger);
  for (const kind of ['like', 'dislike']) assert.ok(state.relations.filter((x) => x.kind === kind).length <= c.relations[kind]);
}

// ---------------------------------------------------------------------------
// 完了条件1：出場回数と格。初出場は話題性が高く、大御所は人気と歌唱力が安定
// ---------------------------------------------------------------------------

test('出場回数：今年の本番で歌った歌手だけ 1 増え、格（tier）は config.tiers の境目で変わる', () => {
  let crossed = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    playYears(U, seed, 3, {
      onNextYear: (before, r) => {
        const sang = new Set(before.show.results.map((x) => x.singerId));
        assert.equal(sang.size, before.show.results.length);
        const after = Object.fromEntries(r.state.singers.map((s) => [s.id, s]));
        for (const s of before.singers) {
          const a = after[s.id];
          if (!a) continue; // 引退した
          assert.equal(a.appearances, s.appearances + (sang.has(s.id) ? 1 : 0), `${s.id}`);
          const was = S.tierOf(s.appearances);
          const now = S.tierOf(a.appearances);
          const v = r.state.singers.length && U.view(r.state).singers.find((x) => x.id === s.id);
          assert.equal(v.tier, now);
          assert.equal(v.appearances, a.appearances);
          if (was !== now) {
            crossed += 1;
            const t = config.tiers.find((x) => x.key === now);
            assert.equal(a.appearances, t.minAppearances, '境目ちょうどで変わる');
          }
        }
      },
    });
  }
  assert.ok(crossed > 0, '格の変わる歌手がいる');
});

test('出場回数：降板した歌手（歌っていない）は増えず、代役で歌った歌手は増える', () => {
  // 重いトラブルを必ず起こす（1日の確率を上げる）エンジンで、降板のある年を作る
  const E = engineWith((x) => {
    x.trouble.heavy.dayCap = 1;
    x.trouble.heavy.base = 1;
  }).engine;
  let seen = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    playYears(E, seed, 2, {
      onNextYear: (before, r) => {
        const sang = new Set(before.show.results.map((x) => x.singerId));
        const after = Object.fromEntries(r.state.singers.map((s) => [s.id, s]));
        for (const d of before.dropouts) {
          seen += 1;
          assert.ok(!sang.has(d.singerId), '降板した歌手は歌っていない');
          const b = before.singers.find((s) => s.id === d.singerId);
          assert.equal(after[d.singerId].appearances, b.appearances, `${d.singerId} は増えない`);
          if (d.subId) assert.equal(after[d.subId].appearances, before.singers.find((s) => s.id === d.subId).appearances + 1, '代役は増える');
        }
      },
    });
  }
  assert.ok(seen > 0, '降板のある年を作れた');
});

test('初出場は話題性が高い：デビューした歌手は出場回数 0（格 rookie）で、話題性の平均がほかの歌手より高い（企画書3節）', () => {
  let rookie = 0;
  let rookieN = 0;
  let others = 0;
  let othersN = 0;
  for (let seed = 1; seed <= 120; seed += 1) {
    growYears(seed, 6, (before, after, out) => {
      for (const s of after.singers) {
        if (out.debuted.includes(s.id)) {
          assert.equal(s.appearances, 0);
          assert.equal(S.tierOf(s.appearances), 'rookie');
          rookie += s.buzz;
          rookieN += 1;
        } else {
          others += s.buzz;
          othersN += 1;
        }
      }
    });
  }
  assert.ok(rookieN > 100, `デビュー ${rookieN} 人`);
  assert.ok(rookie / rookieN > others / othersN + 5, `新人 ${rookie / rookieN} > ほか ${others / othersN}`);
});

test('大御所は人気と歌唱力が安定：年ごとの人気・歌唱力の動きの大きさは、大御所のほうが常連より小さく、平均は大御所のほうが高い（企画書3節）', () => {
  const sum = { veteran: { move: 0, n: 0, pop: 0, skill: 0 }, regular: { move: 0, n: 0, pop: 0, skill: 0 } };
  for (let seed = 1; seed <= 120; seed += 1) {
    growYears(seed, 8, (before, after) => {
      const b = Object.fromEntries(before.singers.map((s) => [s.id, s]));
      for (const s of after.singers) {
        const p = b[s.id];
        if (!p) continue;
        const tier = S.tierOf(p.appearances);
        if (tier !== S.tierOf(s.appearances) || !sum[tier]) continue; // 格が変わった年は除く
        const x = sum[tier];
        // 目安へ戻る分を除いた「ぶれ」を見るため、目安との差の動きではなく、前の年との差の大きさで比べる
        x.move += Math.abs(s.popularity - p.popularity) + Math.abs(s.skill - p.skill);
        x.n += 1;
        x.pop += s.popularity;
        x.skill += s.skill;
      }
    });
  }
  const v = sum.veteran;
  const r = sum.regular;
  assert.ok(v.n > 200 && r.n > 200, `${v.n} ${r.n}`);
  assert.ok(v.move / v.n < r.move / r.n, `動き：大御所 ${v.move / v.n} < 常連 ${r.move / r.n}`);
  assert.ok(v.pop / v.n > r.pop / r.n, '人気の平均');
  assert.ok(v.skill / v.n > r.skill / r.n, '歌唱力の平均');
});

// ---------------------------------------------------------------------------
// 完了条件2：引退（farewell）と、その前の年のほのめかし（farewellHint）
// ---------------------------------------------------------------------------

test('引退：yearStarted.farewell の歌手は、前の年の view で farewellHint が立っていた。引退した歌手は顔ぶれ・相性から消え、ほのめかしは新人に立たない', () => {
  let farewells = 0;
  let hints = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let firstYear = true;
    playYears(U, seed, 8, {
      onResult: (s) => {
        const v = U.view(s);
        const hinted = plain(v.singers.filter((x) => x.farewellHint).map((x) => x.id));
        if (firstYear) assert.deepEqual(hinted, [], '1年目の顔ぶれにはほのめかしを立てない');
        firstYear = false;
        assert.ok(hinted.length <= g.farewell.maxPerYear);
        hints += hinted.length;
      },
      onNextYear: (before, r) => {
        const hinted = plain(U.view(before).singers.filter((x) => x.farewellHint).map((x) => x.id));
        const ys = r.events[0];
        assert.equal(ys.type, 'yearStarted');
        for (const id of ys.farewell) assert.ok(hinted.includes(id), `${id} は前の年にほのめかしがあった`);
        if (g.farewell.followThrough >= 1) assert.deepEqual(plain(ys.farewell).sort(), hinted.slice().sort(), 'followThrough が 1 なら、ほのめかしの立った歌手はみな引退');
        farewells += ys.farewell.length;
        const ids = r.state.singers.map((s) => s.id);
        for (const id of ys.farewell) {
          assert.ok(!ids.includes(id), `${id} は顔ぶれにいない`);
          assert.ok(!r.state.relations.some((rel) => rel.a === id || rel.b === id), `${id} の相性は消える`);
          assert.ok(!U.view(r.state).singers.some((x) => x.id === id), 'view の singers にもいない（docs/api.md 7節）');
          assert.ok(r.state.farewells.some((f) => f.id === id && f.year === before.year), '引退した歌手の記録');
        }
        // 新人にはほのめかしが立たない
        const debut = r.events.find((e) => e.type === 'debuted');
        const nextHints = U.view(r.state).singers.filter((x) => x.farewellHint).map((x) => x.id);
        if (debut) for (const id of debut.singerIds) assert.ok(!nextHints.includes(id));
      },
    });
  }
  assert.ok(farewells > 0 && hints > 0, `引退 ${farewells}・ほのめかし ${hints}`);
});

test('引退：followThrough が 1 未満なら、ほのめかしの立った歌手が引退しないこともある（引退するのは、ほのめかしの立った歌手だけ）', () => {
  const D = engineWith((x) => {
    x.growth.farewell.followThrough = 0.5;
  });
  let stayed = 0;
  let left = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    playYears(D.engine, seed, 6, {
      onNextYear: (before, r) => {
        const hinted = before.farewellHints;
        for (const id of r.events[0].farewell) assert.ok(hinted.includes(id));
        for (const id of hinted) (r.events[0].farewell.includes(id) ? (left += 1) : (stayed += 1));
      },
    });
  }
  assert.ok(stayed > 0 && left > 0, `残った ${stayed}・引退 ${left}`);
});

test('引退のほのめかしの確率：格・出場回数・人気で決まり、config の max を超えない（大御所・出場の多い人・人気の低い人ほど高い）', () => {
  const f = g.farewell;
  const base = { genre: 'kayo', popularity: 60 };
  const p = (app, pop) => G.hintChance(Object.assign({}, base, { appearances: app, popularity: pop === undefined ? 60 : pop }));
  const vet = config.tiers.find((t) => t.key === 'veteran').minAppearances;
  assert.ok(p(vet) > p(1) && p(1) > 0, '大御所 > 常連');
  assert.ok(p(vet + 5) >= p(vet), '出場が多いほど');
  assert.ok(p(1, f.lowPopularity.below - 1) > p(1), '人気が低いほど');
  assert.ok(p(200, 0) <= f.max);
  assert.ok(Math.abs(p(1) - Math.min(f.max, f.hint.regular + f.perAppearance)) < 1e-12, '式のとおり');
});

// ---------------------------------------------------------------------------
// 完了条件3：デビュー（debuted）
// ---------------------------------------------------------------------------

test('デビュー：debuted は yearStarted の直後に新人がいるときだけ出て、新人は新しい id・出場回数 0・顔ぶれと引退した歌手に重ならない名前（T-102 の部品）', () => {
  const parts = config.names;
  const fromParts = (name) => {
    for (const pool of Object.values(parts.solo)) for (const fa of pool.family) for (const gi of pool.given) if (name === `${fa}${gi}` || name === `${fa}${parts.space}${gi}`) return true;
    for (const pt of parts.group.patterns) for (const h of parts.group.head) for (const t of parts.group.tail) if (name === pt.replace('{h}', h).replace('{t}', t)) return true;
    return false;
  };
  let debuts = 0;
  let none = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    playYears(U, seed, 8, {
      onNextYear: (before, r) => {
        const types = r.events.map((e) => e.type);
        const d = r.events.find((e) => e.type === 'debuted');
        if (!d) {
          none += 1;
          assert.deepEqual(plain(types), ['yearStarted']);
          return;
        }
        assert.deepEqual(plain(types), ['yearStarted', 'debuted']);
        assert.ok(d.singerIds.length > 0);
        const oldIds = before.singers.map((s) => s.id);
        const pastNames = before.farewells.map((x) => x.name).concat(before.singers.map((s) => s.name));
        let next = before.nextSingerId;
        for (const id of d.singerIds) {
          debuts += 1;
          assert.equal(id, S.idOf(next), '番号の順');
          next += 1;
          assert.ok(!oldIds.includes(id));
          const s = r.state.singers.find((x) => x.id === id);
          assert.ok(s, '顔ぶれに入る');
          assert.equal(s.appearances, 0);
          assert.ok(fromParts(s.name), s.name);
          assert.ok(!pastNames.includes(s.name), `${s.name} は顔ぶれ・引退した歌手と重ならない`);
          assert.equal(U.view(r.state).singers.find((x) => x.id === id).tier, 'rookie');
        }
        assert.equal(r.state.nextSingerId, next);
      },
    });
  }
  assert.ok(debuts > 0, `デビュー ${debuts}・なし ${none}`);
});

test('デビュー：ジャンルは、config の人数より少ないジャンルに寄る（何十年たっても、どのジャンルも顔ぶれから消えにくい）', () => {
  const total = {};
  let n = 0;
  for (let seed = 1; seed <= 80; seed += 1) {
    growYears(seed, 40, (before, after, out, ids) => {
      if (after.year !== 40) return;
      n += 1;
      for (const s of after.singers) total[s.genre] = (total[s.genre] || 0) + 1;
    });
  }
  for (const x of config.genres) {
    const avg = (total[x.key] || 0) / n;
    assert.ok(avg >= c.roster.perGenre[x.key] * 0.5, `${x.key}：40年目の平均 ${avg}（はじめ ${c.roster.perGenre[x.key]}）`);
  }
});

// ---------------------------------------------------------------------------
// 完了条件5：何年回しても、人数が下限を割らない・名前が重ならない・数値が範囲の中
// ---------------------------------------------------------------------------

test('何十年も（育ちだけを直に回す。200 シード × 60 年）：人数は config の幅の中で下限を割らず、id・名前が重ならず、数値と相性が範囲の中', () => {
  const sizes = [];
  for (let seed = 1; seed <= 200; seed += 1) {
    const everNames = new Map();
    growYears(seed, 60, (before, after, out) => {
      checkRoster(after, `seed ${seed} ${after.year}年`);
      sizes.push(after.singers.length);
      // 名前はプレイの中で使い回さない（引退した歌手の名前も）
      for (const s of after.singers) {
        const id = everNames.get(s.name);
        assert.ok(id === undefined || id === s.id, `seed ${seed}：${s.name} を ${id} と ${s.id} が使う`);
        everNames.set(s.name, s.id);
      }
      // 引退した歌手の記録とデビューは、戻りと state が合う
      for (const id of out.farewell) assert.ok(after.farewells.some((f) => f.id === id));
      for (const id of out.debuted) assert.ok(after.singers.some((s) => s.id === id));
      assert.equal(after.singers.length, before.singers.length - out.farewell.length + out.debuted.length);
    });
  }
  assert.ok(Math.min(...sizes) >= g.roster.min);
});

test('何年も（年の進行ごと回す。12 シード × 15 年）：毎年、打診で perTeam × 2 組（T-602 から8組、前は12組）そろい、顔ぶれは幅の中、名前が重ならず、数値が範囲の中', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    playYears(U, seed, 15, {
      onStep: (before, a, r) => {
        if (before.phase === 'offer' && r.state.phase !== 'offer') assert.equal(r.state.cast.length, NEED, `seed ${seed} ${before.year}年：打診でそろう`);
      },
      onNextYear: (before, r) => checkRoster(r.state, `seed ${seed} ${r.state.year}年`),
      onResult: (s) => checkRoster(s, `seed ${seed} ${s.year}年の結果`),
    });
  }
});

// ---------------------------------------------------------------------------
// 完了条件4：相性は年をまたいで変わる（T-110 の案。config.growth.relations）
// ---------------------------------------------------------------------------

test('相性：残った2人の相性が年をまたいで消えることがあり（fade）、足りない分は足される。足された相性の理由は、そのときの2人に合う', () => {
  let faded = 0;
  let added = 0;
  let full = 0;
  let years = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    growYears(seed, 10, (before, after) => {
      years += 1;
      const key = (rel) => [rel.a, rel.b].sort().join('|');
      const was = new Set(before.relations.map(key));
      const now = new Set(after.relations.map(key));
      const ids = new Set(after.singers.map((s) => s.id));
      for (const rel of before.relations) if (ids.has(rel.a) && ids.has(rel.b) && !now.has(key(rel))) faded += 1;
      const of = Object.fromEntries(after.singers.map((s) => [s.id, s]));
      for (const rel of after.relations) {
        if (was.has(key(rel))) continue;
        added += 1;
        const reason = c.relations.reasons[rel.kind].find((x) => x.text === rel.reason);
        assert.ok(reason, rel.reason);
        assert.ok(S.fitsReason(reason.needs, of[rel.a], of[rel.b]), `${rel.reason}：${of[rel.a].genre}・${of[rel.a].appearances} と ${of[rel.b].genre}・${of[rel.b].appearances}`);
      }
      const like = after.relations.filter((x) => x.kind === 'like').length;
      const dislike = after.relations.filter((x) => x.kind === 'dislike').length;
      if (like === c.relations.like && dislike === c.relations.dislike) full += 1;
    });
  }
  assert.ok(faded > 0 && added > 0, `消えた ${faded}・足した ${added}`);
  assert.ok(full / years > 0.95, `数がそろった年 ${full}/${years}`);
});

test('相性：fade が 0 なら、残った2人の相性は消えない（引退とデビューのときだけ変わる）', () => {
  const D = engineWith((x) => {
    x.growth.relations.fade = 0;
  });
  const rng = D.rng.create(5);
  const roster = D.singers.createRoster(rng);
  const state = plain({ year: 2, singers: roster.singers, relations: roster.relations, nextSingerId: roster.nextId, farewellHints: [], farewells: [], show: { results: [] } });
  const before = plain(state.relations);
  D.growth.nextYear(state, rng);
  const key = (rel) => `${rel.a}|${rel.b}|${rel.kind}|${rel.reason}`;
  const now = new Set(state.relations.map(key));
  for (const rel of before) assert.ok(now.has(key(rel)), key(rel));
});

// ---------------------------------------------------------------------------
// 宿題 H-008 (2)：勢い・人気の平均が年ごとに上がり続けない
// ---------------------------------------------------------------------------

// T-703（企画書16.2）：声がけなしの年で回す（noBooking。前と同じ組み方で、年をまたぐ育ちの式の平均への戻りを見る）。おすすめの声がけのまま回すと、
// テーマに合う歌手が毎年続けて出て発表の話題性（テーマの effect.buzz）が積み上がり、7年目の話題性の平均が1年目 ＋3.45 になる（T-703 の報告。目安の 3 は変えない）
test('H-008 (2)：年の進行ごと何年回しても、顔ぶれの人気・話題性の平均（結果のとき）は1年目から大きく離れない（30 シード × 10 年）', () => {
  const sum = {};
  for (let seed = 1; seed <= 30; seed += 1) {
    playYears(NB.engine, seed, 10, {
      onResult: (s) => {
        const x = (sum[s.year] = sum[s.year] || { pop: 0, buzz: 0, n: 0 });
        x.pop += s.singers.reduce((a, b) => a + b.popularity, 0) / s.singers.length;
        x.buzz += s.singers.reduce((a, b) => a + b.buzz, 0) / s.singers.length;
        x.n += 1;
      },
    });
  }
  const avg = (y, k) => sum[y][k] / sum[y].n;
  // T-109 まで（平均へ戻りがなかった）は、10年目に人気 約 +9、話題性 約 +21 上がっていた
  for (let y = 2; y <= 10; y += 1) {
    assert.ok(Math.abs(avg(y, 'pop') - avg(1, 'pop')) < 3, `${y}年目の人気 ${avg(y, 'pop')}（1年目 ${avg(1, 'pop')}）`);
    assert.ok(Math.abs(avg(y, 'buzz') - avg(1, 'buzz')) < 3, `${y}年目の話題性 ${avg(y, 'buzz')}（1年目 ${avg(1, 'buzz')}）`);
  }
});

test('H-008 (2)：数値の目安は、生まれの幅の真ん中 ＋ 格の上乗せ ＋ shift（config.growth.drift）', () => {
  const s = { genre: 'now', appearances: 0 };
  const mid = (r) => (r[0] + r[1]) / 2;
  assert.equal(G.anchorOf(s, 'buzz'), mid(c.genres.now.buzz) + c.tierMods.rookie.buzz + g.drift.buzz.shift);
  const v = { genre: 'enka', appearances: config.tiers.find((t) => t.key === 'veteran').minAppearances };
  assert.equal(G.anchorOf(v, 'popularity'), mid(c.base.popularity) + c.tierMods.veteran.popularity + g.drift.popularity.shift);
  assert.equal(G.anchorOf(v, 'skill'), mid(c.base.skill) + c.tierMods.veteran.skill + g.drift.skill.shift);
});

// ---------------------------------------------------------------------------
// C6・C7（nextYear）
// ---------------------------------------------------------------------------

test('C6・C7：nextYear は断られず、渡した state を書き換えず、同じ state なら同じ結果、JSON で往復できる。view・actions は乱数を引かない', () => {
  for (const seed of [3, 4]) {
    let checked = 0;
    playYears(U, seed, 5, {
      onNextYear: (before, r) => {
        const json = JSON.stringify(before);
        const again = U.apply(JSON.parse(json), { type: 'nextYear' });
        assert.equal(JSON.stringify(before), json, '渡した state を書き換えない');
        assert.deepEqual(plain(again), plain(r), '同じ操作なら同じ結果');
        assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state), 'JSON で往復できる');
        const s = r.state;
        const sj = JSON.stringify(s);
        for (let i = 0; i < 2; i += 1) {
          U.view(s);
          U.actions(s);
        }
        assert.equal(JSON.stringify(s), sj, 'view・actions は state を変えない');
        for (const a of U.actions(s)) assert.notEqual(U.apply(s, a).events[0].type, 'rejected');
        checked += 1;
      },
    });
    assert.ok(checked >= 3);
  }
});

test('乱数の順：1年目の結果までは T-109 と同じ（nextYear より前に乱数を足していない）。2年目の始めの乱数は growth.nextYear の分だけ', () => {
  // 1年目の結果までの state.rng の固定の値は result.test.mjs（RNG_AT_43A2F5F）と events.test.mjs（RNG_AT_98B0BA9）が見る。
  // ここでは、nextYear の乱数が growth.nextYear と同じ（ほかで引いていない）ことを見る
  for (const seed of [7, 8]) {
    playYears(U, seed, 2, {
      onNextYear: (before, r) => {
        const x = plain(before);
        x.year += 1;
        const rng = Dopa.rng.create(before.rng);
        const out = G.nextYear(x, rng);
        assert.equal(r.state.rng, rng.save());
        assert.deepEqual(plain(r.events[0].farewell), plain(out.farewell));
        assert.deepEqual(plain(r.state.singers), plain(x.singers));
        assert.deepEqual(plain(r.state.relations), plain(x.relations));
        assert.deepEqual(plain(r.state.farewellHints), plain(x.farewellHints));
      },
    });
  }
});
