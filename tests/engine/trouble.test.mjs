// 勝手に起きるトラブルと降板の手当てのテスト（T-107。企画書2節「勝手に起きるもの」・3節「安定度」・5節・10節「権利」、D-013・D-020、
// docs/api.md 4.3節・4.4節・5節〜7節の trouble）。
// 期待する決まり（起きうる期間、操作、イベントの並び、view の項目、発表の前の降板の扱い）は docs/api.md と backlog の T-107 の完了条件から写す。
// 確率と額は config の仮の値なので、値そのものより決まりを見る。確率を書き換えた別のエンジン（loadEngine で読み直して config を書き換えたもの）で、
// 起きる日と中身を決めて確かめる。state は JSON の素の値なので、途中までトラブルの起きないエンジンで進め、そこから別のエンジンで1歩進めて
// 決まった日に降板を起こす。共通の完了条件 C6（純粋）・C7（actions は断られない）も、phase trouble についてここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noBooking, noBinds } = require('../helpers/engine.js');
const { expectedCandidates } = require('../helpers/substitute.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）

const dayOf = (key) => C.dayIndex(config.calendar.eventDates[key]);
const OFFER_DAY = dayOf('offer');
const ANNOUNCE_DAY = dayOf('announce');
const ORDER_DAY = dayOf('order');
const SHOW_DAY = dayOf('show');
const EVENT_DAYS = Object.values(config.calendar.eventDates).map((x) => C.dayIndex(x));
const NEED = config.cast.perTeam * 2;
// docs/api.md 3節「トラブルの重さ」「トラブルの中身」「降板の手当て」。企画書10節：言い方はここまで
const LIGHT = [['tabloid', '週刊誌の報道'], ['agency', '事務所とのトラブル']];
const HEAVY_KINDS = [['health', '体調不良'], ['throat', '喉の不調']];
// T-706（企画書16.7。D-074 (b10)）：打診のあとの活動自粛も降板の画面。ここは重いトラブルの抽選とは別（くわしくは suspend-t706.test.mjs）
const SUSPENSION = ['suspension', '活動自粛'];
const ALLOWED_WORDS = ['週刊誌の報道', '事務所とのトラブル', '体調不良', '喉の不調'];
const SUB_RATE = config.offer.fees.find((f) => f.key === config.trouble.substitute.fee).rate;

// T-703（企画書16.2）：このファイルは、打診で呼んだ歌手の降板（出演料が返る）を見る。声がけなしの年で回す（noBooking）。
// 声がけした歌手の降板（声がけ料は戻らず、残りは払わない。企画書16.7）は booking-t703.test.mjs
function engineWith(patch) {
  const D = loadEngine();
  noBooking(D.config);
  noBinds(D.config); // T-708：会社の縛りもない（おすすめの会社が指名を出すようになり、声がけなしの年は必ず破って降りられる）
  patch(D.config);
  return D;
}

// ほかの勝手に起きるもの（ニュース・急な話）を止める
function noNews(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
}
// トラブルを止める（確率0なので乱数も引かない）
function noTrouble(c) {
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}
// 重いトラブルが毎日必ず起きる（1年に max 回まで）。軽いトラブルは止める
function alwaysHeavy(max) {
  return (c) => {
    c.trouble.light.prob = 0;
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: max });
    c.trouble.suspension.rate = 0; // T-706：活動自粛は止める（suspend-t706.test.mjs で見る）
  };
}

const QUIET = engineWith((c) => {
  noNews(c);
  noTrouble(c);
});
const HEAVY1 = engineWith((c) => {
  noNews(c);
  alwaysHeavy(1)(c);
});
const HEAVY_NOREFUND = engineWith((c) => {
  noNews(c);
  alwaysHeavy(1)(c);
  c.trouble.refundDropped = false;
});

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// 方針（policy(state, acts) → action）で、stop(state) が true になるか年が変わるまで進める。onStep(before, action, result)
function play(E, state, { policy, stop, onStep, steps = 5000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const acts = E.actions(s);
    const a = policy ? policy(s, acts) : acts[0];
    const r = E.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

function addMeeting(s, diff) {
  return Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting + diff) }) });
}

// トラブルの起きないエンジンで、予定のイベント key を閉じたあとの year まで進める（ケチ進行は先頭の削り方で抜ける）
function after(key, seed) {
  const s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.done.includes(key) && x.phase === 'year' });
  assert.equal(s.phase, 'year');
  return s;
}

// D のエンジンで1歩進め、降板を起こす（eventOpened trouble が出ること）
function openTrouble(D, s) {
  const r = D.engine.apply(s, { type: 'advance' });
  const op = r.events.find((e) => e.type === 'eventOpened');
  assert.ok(op && op.key === 'trouble', JSON.stringify(op));
  assert.equal(r.state.phase, 'trouble');
  return { r, op, s: r.state };
}

const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const castIds = (s) => s.cast.map((c) => c.id);

// ---------------------------------------------------------------------------
// 完了条件1・7：起きうる期間（打診を閉じた翌日〜12月30日）、軽いものは履歴だけ、重いものは画面 trouble。言い方
// ---------------------------------------------------------------------------

function yearTroubles(E, seed, policy) {
  const log = { heavy: [], light: [], opensPerAdvance: [], offerClosedDay: null, showCast: null };
  play(E, E.create({ seed }), {
    policy,
    onStep: (before, a, r) => {
      if (a.type === 'proceed' && before.phase === 'offer') log.offerClosedDay = before.day;
      if (r.state.phase === 'show' && log.showCast === null) log.showCast = castIds(r.state);
      if (a.type !== 'advance') return;
      const opened = r.events.filter((e) => e.type === 'eventOpened');
      log.opensPerAdvance.push(opened.length);
      for (const e of opened) if (e.key === 'trouble') log.heavy.push({ day: e.day, detail: e.detail, cast: castIds(before), teams: plain(before.cast) });
      for (const e of r.events) {
        if (e.type !== 'fed') continue;
        for (const it of e.items) if (it.kind === 'trouble' && !it.text.includes(SUSPENSION[1])) log.light.push({ day: it.day, text: it.text });
      }
    },
  });
  return log;
}

test('期間：軽い・重いトラブルは打診を閉じた翌日から12月30日まで（予定のイベントの日は抽選しない）。重いものは1年に maxPerYear 回まで。1日に開く画面は1つまで（多数のシード）', () => {
  const n = 300;
  let heavyYears = 0;
  let lightTotal = 0;
  const heavyDays = new Set();
  for (let seed = 1; seed <= n; seed += 1) {
    const log = yearTroubles(U, seed);
    assert.ok(log.opensPerAdvance.every((k) => k <= 1), `seed ${seed}`);
    assert.ok(log.heavy.length <= config.trouble.heavy.maxPerYear, `seed ${seed}：${log.heavy.length} 回`);
    for (const x of log.heavy.concat(log.light)) {
      assert.ok(x.day > log.offerClosedDay && x.day > OFFER_DAY, `seed ${seed} day ${x.day}：打診を閉じた翌日から`);
      assert.ok(x.day < SHOW_DAY, `seed ${seed} day ${x.day}：12月30日まで`);
      assert.ok(!EVENT_DAYS.includes(x.day), `seed ${seed} day ${x.day}：予定のイベントの日`);
    }
    for (const x of log.heavy) {
      assert.ok(x.cast.includes(x.detail.singerId), '出場者の誰か');
      assert.ok(HEAVY_KINDS.concat([SUSPENSION]).map((k) => k[0]).includes(x.detail.kind));
      heavyDays.add(x.day);
    }
    if (log.heavy.length) heavyYears += 1;
    lightTotal += log.light.length;
  }
  // 起きない年もあり、起きた日はばらける（予定の日に置かない。D-013）
  assert.ok(heavyYears > 0 && heavyYears < n, `重いトラブルの年 ${heavyYears}`);
  assert.ok(heavyDays.size > 20, `起きた日 ${heavyDays.size}通り`);
  assert.ok(lightTotal > n, `軽いトラブル ${lightTotal}`);
});

test('期間（確率を1にしたエンジン）：重いトラブルは打診を閉じた翌日に開き、そのあと上限の回数まで。打診の前・予定のイベントの日には起きない', () => {
  const E = engineWith((c) => {
    noNews(c);
    alwaysHeavy(2)(c);
  }).engine;
  for (const seed of [1, 2, 3]) {
    const log = yearTroubles(E, seed);
    assert.equal(log.heavy.length, 2);
    assert.equal(log.heavy[0].day, log.offerClosedDay + 1);
    assert.equal(log.heavy[0].day, OFFER_DAY + 1);
    // 先頭の操作（shrink）で詰め続けると、本番の出場者は2人減る
    assert.equal(log.showCast.length, NEED - 2);
  }
});

test('宿題 H-012 (1)：重いトラブルは12月30日（本番の前の日）にも開く（D-013）', () => {
  for (const seed of [21, 22, 23]) {
    // トラブルの起きないエンジンで12月29日まで進め、そこから毎日必ず起きるエンジンで1歩（日ごと）進める
    let s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.phase === 'year' && x.day === SHOW_DAY - 2 });
    assert.equal(s.day, SHOW_DAY - 2);
    const { op } = openTrouble(HEAVY1, s);
    assert.equal(op.day, SHOW_DAY - 1);
    assert.deepEqual(C.dateOf(op.day).month, 12);
    assert.equal(C.dateOf(op.day).dayOfMonth, 30);
    // 12月31日（本番の日）には起きない：12月30日から1歩進めると本番に入る
    s = play(QUIET.engine, s, { stop: (x) => x.phase === 'year' && x.day === SHOW_DAY - 1 });
    const r = HEAVY1.engine.apply(s, { type: 'advance' });
    assert.equal(r.state.phase, 'show');
    assert.ok(!r.events.some((e) => e.type === 'eventOpened' && e.key === 'trouble'));
  }
});

test('軽いトラブル：画面は開かず、履歴（kind trouble）だけ。週刊誌の報道は話題性が lightBuzzDelta の幅（お騒がせは ＋ effect.buzz。T-617）で上がることもある。事務所とのトラブルは数値を動かさない。その日はほかに何も流れない', () => {
  const E = engineWith((c) => {
    noNews(c);
    c.trouble.light.prob = 1;
    c.trouble.heavy.dayCap = 1; // 軽いトラブルが先に起きるので、重いトラブルは起きない（docs/api.md 4.3節の表の順）
  }).engine;
  const seen = { tabloid: 0, tabloidBuzz: 0, agency: 0 };
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let s = after('offer', seed);
    for (let i = 0; i < 40 && s.phase === 'year' && s.day < SHOW_DAY - 1; i += 1) {
      const r = E.apply(s, { type: 'advance' });
      assert.ok(!r.events.some((e) => e.type === 'eventOpened' && e.key === 'trouble'), '重いトラブルは軽いトラブルの後ろ');
      assert.ok(!r.events.some((e) => e.type === 'momentum'), 'その日は勢い・人気の上下も引かない');
      const items = (r.events.find((e) => e.type === 'fed') || { items: [] }).items;
      for (let day = s.day + 1; day <= r.state.day; day += 1) {
        if (EVENT_DAYS.includes(day)) continue;
        const lines = items.filter((it) => it.day === day && it.kind !== 'event');
        assert.equal(lines.length, 1, `day ${day}`);
        const it = lines[0];
        assert.equal(it.kind, 'trouble');
        assert.equal(it.delta, null);
        const castNames = s.cast.map((c) => singerOf(s, c.id).name);
        const who = castNames.find((nm) => it.text.startsWith(nm));
        assert.ok(who, `出場者の誰か：${it.text}`);
        const before = s.singers.find((x) => x.name === who);
        const afterS = r.state.singers.find((x) => x.name === who);
        if (it.text.includes('事務所とのトラブル')) {
          seen.agency += 1;
          assert.equal(it.text, config.trouble.texts.agency.replace('{name}', who));
        } else {
          assert.ok(it.text.includes('週刊誌の報道'));
          if (it.text === config.trouble.texts.tabloid.replace('{name}', who)) seen.tabloid += 1;
          else {
            seen.tabloidBuzz += 1;
            const m = it.text.match(/(\d+)→(\d+)/);
            const d = Number(m[2]) - Number(m[1]);
            // T-617（企画書15.2a「お騒がせ」。docs/api.md 11.7 (u3)）：お騒がせの歌手は、上がり幅に effect.buzz を足す（上限で切れることもある）
            const bonus = before.trait === 'scandal' ? config.singer.traits.find((t) => t.key === 'scandal').effect.buzz : 0;
            const top = Number(m[2]) >= config.singer.statRange.buzz[1];
            assert.ok(d <= config.trouble.lightBuzzDelta[1] + bonus, it.text);
            assert.ok(d >= (top ? 1 : config.trouble.lightBuzzDelta[0] + bonus), it.text);
          }
        }
        // 1歩の中で同じ歌手に2回起きることもあるので、数値は歩みの前後の差が幅の中に収まるかだけを見る
        assert.ok(afterS.buzz >= before.buzz);
      }
      s = r.state;
    }
  }
  assert.ok(seen.tabloid > 0 && seen.tabloidBuzz > 0 && seen.agency > 0, JSON.stringify(seen));
});

test('言い方：トラブルの中身のラベルは企画書10節の4つと活動自粛（16.7）だけ。履歴・summary の文は config にあり、4つの言い方のどれか1つを含む（ほかの言葉で中身を書かない）', () => {
  assert.deepEqual(config.trouble.kinds.light.map((k) => [k.key, k.label]), LIGHT);
  assert.deepEqual(config.trouble.kinds.heavy.map((k) => [k.key, k.label]), HEAVY_KINDS.concat([SUSPENSION]));
  assert.deepEqual(config.trouble.levels.map((k) => k.key), ['light', 'heavy']);
  assert.deepEqual(config.trouble.remedies.map((k) => [k.key, k.label]), [['shrink', '枠を詰める'], ['substitute', '代役を立てる']]);
  const texts = [];
  for (let seed = 1; seed <= 120; seed += 1) {
    const rand = lcg(seed);
    play(U, U.create({ seed }), {
      policy: (s, acts) => (s.phase === 'trouble' ? acts[Math.floor(rand() * acts.length)] : acts[0]),
      onStep: (b, a, r) => {
        for (const e of r.events) if (e.type === 'fed') for (const it of e.items) if (it.kind === 'trouble') texts.push(it.text);
      },
    });
  }
  assert.ok(texts.length > 100);
  // 活動自粛の行は、理由を書くなら10節の「週刊誌の報道」「事務所とのトラブル」まで（D-074 (b10)）
  for (const t of texts) {
    const words = ALLOWED_WORDS.filter((w) => t.includes(w));
    if (t.includes(SUSPENSION[1])) assert.ok(words.length <= 1 && words.every((w) => LIGHT.some((k) => k[1] === w)), t);
    else assert.equal(words.length, 1, t);
    assert.ok(!/謹慎|不祥事/.test(t), t);
  }
});

// ---------------------------------------------------------------------------
// 完了条件2：安定度が低いほど、勢いがあるほど起きやすい（多数のシード）。1年の上限は config
// ---------------------------------------------------------------------------

test('起きやすさの式：安定度が低いほど、話題性が高いほど risk が大きい（config.trouble.heavy の幅に収まる）', () => {
  const T = Dopa.trouble;
  const h = config.trouble.heavy;
  let prev = Infinity;
  for (let st = 10; st <= 95; st += 5) {
    const r = T.risk({ stability: st, buzz: 50 });
    assert.ok(r <= prev);
    assert.ok(r >= h.min && r <= h.max);
    prev = r;
  }
  prev = -Infinity;
  for (let bz = 5; bz <= 99; bz += 5) {
    const r = T.risk({ stability: 50, buzz: bz });
    assert.ok(r >= prev);
    prev = r;
  }
  assert.ok(T.risk({ stability: 20, buzz: 50 }) > T.risk({ stability: 80, buzz: 50 }));
  assert.ok(T.risk({ stability: 50, buzz: 90 }) > T.risk({ stability: 50, buzz: 20 }));
  assert.ok(Math.abs(T.risk({ stability: h.stability.mid, buzz: h.buzz.mid }) - h.base) < 1e-12);
  assert.ok(Number.isInteger(h.maxPerYear) && h.maxPerYear >= 1);
});

test('起きやすさ（多数のシード）：出場者の安定度を下げた年・話題性を上げた年ほど、重いトラブルが多い', () => {
  // 重いトラブルの式は本物の config のまま、上限だけ外して数える（軽いトラブル・ニュース・急な話は止める）
  const E = engineWith((c) => {
    noNews(c);
    c.trouble.light.prob = 0;
    c.trouble.heavy.maxPerYear = 99;
  }).engine;
  const base = after('offer', 41);
  const withStats = (patch) =>
    Object.assign({}, base, { singers: base.singers.map((x) => (base.cast.some((c) => c.id === x.id) ? Object.assign({}, x, patch) : x)) });
  const count = (s0) => {
    let total = 0;
    for (let k = 1; k <= 300; k += 1) {
      play(E, Object.assign({}, s0, { rng: (k * 2654435761) >>> 0 }), {
        stop: (x) => x.phase === 'show',
        onStep: (b, a, r) => {
          for (const e of r.events) if (e.type === 'eventOpened' && e.key === 'trouble') total += 1;
        },
      });
    }
    return total;
  };
  const lowStab = count(withStats({ stability: 20, buzz: 50 }));
  const highStab = count(withStats({ stability: 85, buzz: 50 }));
  assert.ok(lowStab > highStab * 1.5, `安定度 20：${lowStab}、85：${highStab}`);
  const hot = count(withStats({ stability: 50, buzz: 90 }));
  const cold = count(withStats({ stability: 50, buzz: 15 }));
  assert.ok(hot > cold * 1.5, `話題性 90：${hot}、15：${cold}`);
});

test('起きやすさ（本物の config、多数のシード）：降板した歌手は、その日の出場者の平均より安定度が低く、話題性が高い傾向', () => {
  let n = 0;
  let stabDiff = 0;
  let buzzDiff = 0;
  for (let seed = 1; seed <= 600; seed += 1) {
    play(U, U.create({ seed }), {
      onStep: (b, a, r) => {
        const op = r.events.find((e) => e.type === 'eventOpened' && e.key === 'trouble');
        if (!op) return;
        const cast = b.cast.map((c) => singerOf(r.state, c.id));
        const who = singerOf(r.state, op.detail.singerId);
        stabDiff += who.stability - cast.reduce((x, y) => x + y.stability, 0) / cast.length;
        buzzDiff += who.buzz - cast.reduce((x, y) => x + y.buzz, 0) / cast.length;
        n += 1;
      },
    });
  }
  assert.ok(n > 100, `降板 ${n} 回`);
  assert.ok(stabDiff / n < 0, `安定度の差の平均 ${stabDiff / n}`);
  assert.ok(buzzDiff / n > 0, `話題性の差の平均 ${buzzDiff / n}`);
});

// ---------------------------------------------------------------------------
// 完了条件3：trouble の画面（view・actions・イベント）と、3つの時期 × shrink・substitute
// ---------------------------------------------------------------------------

test('trouble：eventOpened（random true、detail { singerId, team, kind }）。view.trouble の形。actions は shrink（先頭）と候補ごとの substitute。候補は出場していない・断っていない歌手から性格の違う枠で config の人数（T-521。1人目はギャラのいちばん安い人のまま）', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { op, s } = openTrouble(HEAVY1, after('offer', seed));
    assert.equal(op.random, true);
    assert.deepEqual(Object.keys(op.detail).sort(), ['kind', 'singerId', 'team']);
    assert.equal(op.detail.team, null, '発表の前は組がない（docs/api.md 4.3節）');
    const v = HEAVY1.engine.view(s).trouble;
    // T-204 で countAfterShrink と candidates[].leftAfter を足した（(v5)。中身は view-t204.test.mjs）
    assert.deepEqual(Object.keys(v), ['singerId', 'team', 'kind', 'kindLabel', 'candidates', 'countAfterShrink']);
    assert.equal(v.singerId, op.detail.singerId);
    assert.equal(v.team, null);
    assert.equal(v.kind, op.detail.kind);
    assert.equal(v.kindLabel, HEAVY_KINDS.find((k) => k[0] === v.kind)[1]);
    // 候補：自分で数えた「出場していない・断っていない歌手」を額の安い順（同じなら人気の高い順、顔ぶれの並び）。
    // T-521 で候補は性格の違う枠になった（docs/api.md 5節）。1人目（cheap）は、この並びの先頭のまま
    const free = s.singers
      .map((x, i) => ({ x, i, fee: r1(x.fee * SUB_RATE) }))
      .filter(({ x }) => !s.cast.some((c) => c.id === x.id) && !s.offers.declined.includes(x.id))
      .sort((a, b) => a.fee - b.fee || b.x.popularity - a.x.popularity || a.i - b.i);
    assert.deepEqual(plain({ singerId: v.candidates[0].singerId, fee: v.candidates[0].fee, kind: v.candidates[0].kind }), { singerId: free[0].x.id, fee: free[0].fee, kind: 'cheap' });
    // 全体は、5節の文から別に数えた期待（tests/helpers/substitute.js）と同じ。人数は config の人数（もとが足りれば）、同じ人を2回並べない
    const want = expectedCandidates(s, config);
    assert.equal(want.length, Math.min(config.trouble.substitute.candidates, free.length));
    assert.deepEqual(plain(v.candidates.map(({ singerId, fee, kind }) => ({ singerId, fee, kind }))), want);
    assert.equal(new Set(v.candidates.map((c) => c.singerId)).size, v.candidates.length);
    for (const c of v.candidates) assert.ok(free.some(({ x, fee }) => x.id === c.singerId && fee === c.fee), `${c.singerId} はもとの中の人で、額は提示の額`);
    // T-521 で kind・kindLabel を足した（(o3)。いまあるキーのあと）
    for (const c of v.candidates) assert.deepEqual(Object.keys(c), ['singerId', 'fee', 'leftAfter', 'kind', 'kindLabel']);
    assert.deepEqual(plain(HEAVY1.engine.actions(s)), plain([{ type: 'shrink' }, ...want.map((c) => ({ type: 'substitute', singerId: c.singerId }))]));
    // ほかの phase の項目は null、trouble の画面では advance も proceed も出せない
    assert.equal(HEAVY1.engine.view(s).cut, null);
    for (const bad of [{ type: 'advance' }, { type: 'proceed' }]) assert.equal(HEAVY1.engine.apply(s, bad).events[0].type, 'rejected');
  }
  // trouble でない phase では view.trouble は null
  assert.equal(U.view(U.create({ seed: 1 })).trouble, null);
});

test('shrink：troubleResolved（choice shrink、subId null）→ eventClosed（key trouble、next year）→ fed（kind trouble）。降板した歌手は出場者から外れる。出演料は返る（refundDropped）', () => {
  const E = HEAVY1.engine;
  const { op, s } = openTrouble(HEAVY1, after('offer', 7));
  const out = s.cast.find((c) => c.id === op.detail.singerId);
  const name = singerOf(s, out.id).name;
  const kindLabel = HEAVY_KINDS.find((k) => k[0] === op.detail.kind)[1];
  const r = E.apply(s, { type: 'shrink' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['troubleResolved', 'eventClosed', 'fed']);
  assert.deepEqual(plain(r.events[0]), { type: 'troubleResolved', singerId: out.id, choice: 'shrink', subId: null });
  const summary = config.trouble.texts.shrink.replace('{name}', name).replace('{kind}', kindLabel);
  assert.deepEqual(plain(r.events[1]), { type: 'eventClosed', key: 'trouble', next: 'year', summary, delta: out.fee });
  assert.deepEqual(plain(r.events[2].items), [{ day: s.day, dateLabel: C.dateLabel(s.day), kind: 'trouble', text: summary, delta: out.fee, major: true, alert: true }]); // major・alert は T-609（企画書15.4：トラブル）
  const after1 = r.state;
  assert.equal(after1.phase, 'year');
  assert.equal(after1.cast.length, s.cast.length - 1);
  assert.ok(!castIds(after1).includes(out.id));
  assert.equal(E.view(after1).trouble, null);
  assert.equal(after1.trouble, null);
  assert.ok(!after1.done.includes('trouble'), '勝手に起きたものは予定の done に入れない');
  assert.equal(E.view(after1).budget.left, r1(E.view(s).budget.left + out.fee));
  assert.ok(!E.view(after1).budget.lines.some((x) => x.key === 'singer' && x.label === config.money.lineLabels.singer.replace('{name}', name)));
  assert.deepEqual(plain(after1.dropouts), [{ singerId: out.id, kind: op.detail.kind, day: s.day, choice: 'shrink', subId: null }]);
  assert.ok(after1.dropoutYears.includes(after1.year));
  assert.equal(E.view(after1).singers.find((x) => x.id === out.id).cast, false);
  assert.equal(after1.rng, s.rng, 'shrink は乱数を引かない');
});

// T-121（調整2）で予算会議の額などを動かし、シード 8 は代役のギャラで残りが0を割ってケチ進行が続く（eventOpened cut）。
// 代役を立てても残りが0以上のシード 9 に替えた（見ていること＝代役の入る位置・組・お金の行・delta は同じ）
// T-617（企画書15.2a）：最初の顔ぶれが名物歌手になり乱数の順が変わって、シード 9 も代役のギャラで残りが0を割るようになったので、シード 8 にした（足場）
test('substitute：代役は断らず、降板した歌手の並びの位置と組に入る。代役のギャラが使ったお金に入り、eventClosed の delta は 戻った出演料 − 代役のギャラ', () => {
  const E = HEAVY1.engine;
  const { op, s } = openTrouble(HEAVY1, after('offer', 8));
  const idx = s.cast.findIndex((c) => c.id === op.detail.singerId);
  const out = s.cast[idx];
  const cand = E.view(s).trouble.candidates[1];
  const sub = singerOf(s, cand.singerId);
  const r = E.apply(s, { type: 'substitute', singerId: sub.id });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['troubleResolved', 'eventClosed', 'fed']);
  assert.deepEqual(plain(r.events[0]), { type: 'troubleResolved', singerId: out.id, choice: 'substitute', subId: sub.id });
  const kindLabel = HEAVY_KINDS.find((k) => k[0] === op.detail.kind)[1];
  assert.equal(
    r.events[1].summary,
    config.trouble.texts.substitute.replace('{name}', singerOf(s, out.id).name).replace('{kind}', kindLabel).replace('{sub}', sub.name).replace('{amount}', String(cand.fee)),
  );
  assert.equal(r.events[1].delta, r1(out.fee - cand.fee));
  assert.deepEqual(plain(r.state.cast[idx]), { id: sub.id, fee: cand.fee, feeKey: config.trouble.substitute.fee, team: out.team });
  assert.equal(r.state.cast.length, s.cast.length);
  const vb = E.view(r.state).budget;
  assert.equal(vb.left, r1(E.view(s).budget.left + out.fee - cand.fee));
  assert.ok(vb.lines.some((x) => x.key === 'singer' && x.label === config.money.lineLabels.singer.replace('{name}', sub.name) && x.value === -cand.fee));
  assert.deepEqual(plain(r.state.dropouts), [{ singerId: out.id, kind: op.detail.kind, day: s.day, choice: 'substitute', subId: sub.id }]);
  assert.equal(E.view(r.state).singers.find((x) => x.id === sub.id).cast, true);
  assert.equal(r.state.rng, s.rng, 'substitute は乱数を引かない');
});

test('refundDropped が false のエンジン：降板した歌手の出演料は使ったお金に残り、代役のギャラが別にかかる（shrink の delta は 0）', () => {
  const E = HEAVY_NOREFUND.engine;
  const { op, s } = openTrouble(HEAVY_NOREFUND, after('offer', 9));
  const name = singerOf(s, op.detail.singerId).name;
  const sh = E.apply(s, { type: 'shrink' });
  assert.equal(sh.events[1].delta, 0);
  assert.equal(sh.events[2].items[0].delta, null);
  assert.equal(E.view(sh.state).budget.left, E.view(s).budget.left);
  assert.ok(E.view(sh.state).budget.lines.some((x) => x.label === config.money.lineLabels.singer.replace('{name}', name)));
  const cand = E.view(s).trouble.candidates[0];
  const su = E.apply(s, { type: 'substitute', singerId: cand.singerId });
  assert.equal(su.events[1].delta, -cand.fee);
  assert.equal(E.view(su.state).budget.left, r1(E.view(s).budget.left - cand.fee));
});

// 3つの時期：発表の前（打診を閉じたあと）・発表と曲順のあいだ・曲順のあと
const PERIODS = [
  { name: '発表の前', key: 'offer', teamNull: true },
  { name: '発表と曲順のあいだ', key: 'announce', teamNull: false },
  { name: '曲順のあと', key: 'order', teamNull: false },
];

for (const period of PERIODS) {
  for (const choice of ['shrink', 'substitute']) {
    test(`3つの時期：${period.name}の降板（${choice}）。降板した歌手は組・曲順・本番に出てこず、代役は出る`, () => {
      // T-617（企画書15.2a）：乱数の順が変わり、シード 11 の発表・曲順のあとの代役で残りが0を割り、ケチ進行の先頭の操作（安い歌手に替える）が
      // もう一方の組の歌手を替えるようになったので、どの時期でも代役のあとにケチ進行にならないシード 12・13・14 にした（足場）
      for (const seed of [12, 13, 14]) {
        const s0 = after(period.key, seed);
        // 曲順のあとの時期は、曲順の発表で作った本物の曲順（state.order：出る順の歌手の id。T-108）を、降板の手当てが直すことを見る（宿題 H-012 (5)）
        if (period.key === 'order') assert.ok(Array.isArray(s0.order) && s0.order.length === NEED, '曲順の発表で曲順ができている');
        else assert.equal(s0.order, null, '曲順の発表の前は曲順がない');
        const beforeTeams = period.teamNull ? null : plain(Dopa.casting.teams(s0));
        const { op, s } = openTrouble(HEAVY1, s0);
        const outId = op.detail.singerId;
        const out = s.cast.find((c) => c.id === outId);
        if (period.teamNull) {
          assert.equal(op.detail.team, null);
          assert.equal(HEAVY1.engine.view(s).trouble.team, null);
          assert.ok(s.cast.every((c) => c.team === null), 'D-020：発表の前は組がない');
        } else {
          assert.ok(['shu', 'gin'].includes(op.detail.team));
          assert.equal(op.detail.team, out.team);
          assert.equal(HEAVY1.engine.view(s).trouble.team, out.team);
          assert.ok(beforeTeams[out.team].includes(outId));
        }
        const subId = choice === 'substitute' ? HEAVY1.engine.view(s).trouble.candidates[0].singerId : null;
        const action = choice === 'substitute' ? { type: 'substitute', singerId: subId } : { type: 'shrink' };
        let x = HEAVY1.engine.apply(s, action).state;
        if (x.phase === 'cut') x = play(QUIET.engine, x, { stop: (y) => y.phase === 'year' });
        const teamsNow = Dopa.casting.teams(x);
        if (!period.teamNull) {
          // 組から外れ、代役はその組へ。もう一方の組は変わらない
          const other = out.team === 'shu' ? 'gin' : 'shu';
          assert.deepEqual(plain(teamsNow[other].slice().sort()), plain(beforeTeams[other].slice().sort()));
          assert.equal(teamsNow[out.team].length, beforeTeams[out.team].length - (choice === 'shrink' ? 1 : 0));
          if (subId) assert.ok(teamsNow[out.team].includes(subId));
        }
        if (period.key === 'order') {
          const ids = plain(x.order);
          assert.ok(!ids.includes(outId), '曲順から消える');
          assert.equal(ids.length, s0.order.length - (choice === 'shrink' ? 1 : 0));
          if (subId) assert.equal(ids.indexOf(subId), s0.order.indexOf(outId), '代役は曲順の同じ位置');
          // ほかの歌手の並びはそのまま（詰めたら、その枠だけが消える）
          assert.deepEqual(ids.filter((id) => id !== subId), plain(s0.order).filter((id) => id !== outId));
        }
        // 発表まで進めて組み分けを見る（発表の前の降板）。そのあと本番まで進める
        let annTeams = null;
        const end = play(QUIET.engine, x, {
          stop: (y) => y.phase === 'show',
          onStep: (b, a, r) => {
            const so = r.events.find((e) => e.type === 'slotsOpened');
            if (so && so.teams) annTeams = plain(so.teams);
          },
        });
        assert.equal(end.phase, 'show', '本番まで進める');
        // 本番の枠：出場者がちょうど1回ずつ。時刻は残りの数で 19:15〜23:45 を割り直し、トリ・大トリは最後の2組（T-108。宿題 H-012 (5)）
        const n = NEED - (choice === 'shrink' ? 1 : 0);
        assert.equal(end.order.length, n);
        assert.deepEqual(plain(end.order).slice().sort(), plain(castIds(end)).slice().sort());
        const slots = Dopa.show.slots(end);
        assert.deepEqual(plain(slots.map((x) => x.time)), Array.from({ length: n }, (_, i) => 19 * 60 + 15 + Math.round((i * 270) / n)));
        assert.equal(Dopa.show.toriIndex(n), n - 2);
        assert.equal(Dopa.show.ootoriIndex(n), n - 1);
        assert.equal(end.show.total, n);
        if (period.key !== 'order') {
          // 曲順の発表の前の降板なら、最初の曲順は残りの出場者で作る（組の数の差が1以内なら交互）
          // T-717（企画書16.8）：代役で8組のままなら、打診の歌手は行の枠の位置で、代役は空いた位置（前の期待：交互）。詰めて7組なら前と同じ
          const teams = plain(end.order).map((id) => end.cast.find((c) => c.id === id).team);
          if (choice === 'shrink') for (let i = 1; i < teams.length; i += 1) assert.notEqual(teams[i], teams[i - 1]);
          else {
            for (const c of end.cast) if (c.id !== subId) assert.equal(end.order.indexOf(c.id), Dopa.show.placeIndex(c.place, NEED));
            assert.equal(end.order.indexOf(subId), Dopa.show.placeIndex(out.place, NEED));
          }
        }
        if (period.teamNull) {
          // 最初の組み分けは残りの出場者で作る（両組の差は1まで）
          const all = annTeams.shu.concat(annTeams.gin);
          assert.equal(all.length, NEED - (choice === 'shrink' ? 1 : 0));
          assert.ok(Math.abs(annTeams.shu.length - annTeams.gin.length) <= 1);
          assert.ok(!all.includes(outId));
          if (subId) assert.ok(all.includes(subId), '代役は組なしの出場者として入り、発表で組に入る');
        }
        const showTeams = Dopa.casting.teams(end);
        const showIds = showTeams.shu.concat(showTeams.gin);
        assert.ok(!castIds(end).includes(outId) && !showIds.includes(outId), '本番に出ない');
        if (subId) assert.ok(castIds(end).includes(subId) && showIds.includes(subId), '代役は本番に出る');
        assert.equal(castIds(end).length, NEED - (choice === 'shrink' ? 1 : 0));
        assert.ok(end.cast.every((c) => c.team === 'shu' || c.team === 'gin'));
        assert.equal(end.dropouts.length, 1);
      }
    });
  }
}

test('候補がいなければ shrink だけ（view.trouble.candidates は空。substitute は断られる）', () => {
  const { s } = openTrouble(HEAVY1, after('offer', 14));
  const others = s.singers.filter((x) => !s.cast.some((c) => c.id === x.id)).map((x) => x.id);
  const none = Object.assign({}, s, { offers: Object.assign({}, s.offers, { declined: others }) });
  assert.deepEqual(plain(HEAVY1.engine.view(none).trouble.candidates), []);
  assert.deepEqual(plain(HEAVY1.engine.actions(none)), [{ type: 'shrink' }]);
  assert.equal(HEAVY1.engine.apply(none, { type: 'substitute', singerId: others[0] }).events[0].type, 'rejected');
  assert.equal(HEAVY1.engine.apply(none, { type: 'shrink' }).state.phase, 'year');
});

// ---------------------------------------------------------------------------
// 完了条件4：代役で残りが0を割ったら cut
// ---------------------------------------------------------------------------

test('代役で残りが0を割ったら cut（eventClosed next cut → fed → eventOpened cut { need }）。shrink なら year', () => {
  // 出演料が返らないエンジン：残りを0にして代役を立てる
  {
    const E = HEAVY_NOREFUND.engine;
    let { s } = openTrouble(HEAVY_NOREFUND, after('offer', 15));
    s = addMeeting(s, -E.view(s).budget.left);
    assert.equal(E.view(s).budget.left, 0);
    const cand = E.view(s).trouble.candidates[0];
    const r = E.apply(s, { type: 'substitute', singerId: cand.singerId });
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['troubleResolved', 'eventClosed', 'fed', 'eventOpened']);
    assert.equal(r.events[1].next, 'cut');
    assert.equal(r.events[3].key, 'cut');
    assert.deepEqual(plain(r.events[3].detail), { need: cand.fee });
    assert.equal(r.state.phase, 'cut');
    // ケチ進行から抜けられる（上限つき）
    let c = r.state;
    for (let i = 0; c.phase === 'cut'; i += 1) {
      assert.ok(i < 200, 'ケチ進行から抜けられない');
      c = E.apply(c, E.actions(c)[0]).state;
    }
    assert.equal(c.phase, 'year');
    assert.equal(E.apply(s, { type: 'shrink' }).state.phase, 'year');
  }
  // 出演料が返るエンジン（本物の決まり）：降板した歌手の出演料が代役のギャラより安ければ、返った分を引いても0を割る
  {
    const E = HEAVY1.engine;
    let { s } = openTrouble(HEAVY1, after('offer', 16));
    const outId = s.trouble.singerId;
    // 降板した歌手の出演料を 0.1億円にした state（安く頼んだ歌手が降板した、として作る）
    s = Object.assign({}, s, {
      cast: s.cast.map((c) => (c.id === outId ? Object.assign({}, c, { fee: 0.1 }) : c)),
      money: Object.assign({}, s.money, { spend: s.money.spend.map((x) => (x.key === 'singer' && x.id === outId ? Object.assign({}, x, { value: 0.1 }) : x)) }),
    });
    s = addMeeting(s, -E.view(s).budget.left);
    const cand = E.view(s).trouble.candidates[0];
    assert.ok(cand.fee > 0.1);
    const r = E.apply(s, { type: 'substitute', singerId: cand.singerId });
    assert.equal(r.events[1].next, 'cut');
    assert.equal(E.view(r.state).budget.left, r1(0.1 - cand.fee));
  }
});

// ---------------------------------------------------------------------------
// 完了条件5・6：降板した歌手はその年は出ない。降板の年の記録。出場者が減っても本番まで進む
// ---------------------------------------------------------------------------

test('降板した歌手は、その年はもう出ない：2回目の降板の代役の候補にも、ケチ進行の替わりの歌手にも入らない。翌年は今年の降板が空に戻り、降板の年の記録は残る', () => {
  const E2 = engineWith((c) => {
    noNews(c);
    alwaysHeavy(2)(c);
  });
  let s = after('offer', 17);
  const first = openTrouble(E2, s);
  const out1 = first.op.detail.singerId;
  s = E2.engine.apply(first.s, { type: 'shrink' }).state;
  if (s.phase === 'cut') s = play(QUIET.engine, s, { stop: (y) => y.phase === 'year' });
  const second = openTrouble(E2, s);
  assert.notEqual(second.op.detail.singerId, out1, '外れた歌手には起きない');
  const cands = E2.engine.view(second.s).trouble.candidates.map((c) => c.singerId);
  assert.ok(!cands.includes(out1), '代役の候補に入らない');
  assert.ok(!Dopa.casting.available(second.s).some((x) => x.id === out1), 'ケチ進行の替わりの歌手（頼める歌手）にも入らない');
  s = E2.engine.apply(second.s, { type: 'substitute', singerId: cands[0] }).state;
  if (s.phase === 'cut') s = play(QUIET.engine, s, { stop: (y) => y.phase === 'year' });
  assert.equal(s.dropouts.length, 2);
  assert.equal(s.happened.heavy, 2);
  // 上限に達したので、この年はもう起きない
  let more = 0;
  const end = play(E2.engine, s, {
    stop: (y) => y.phase === 'result',
    onStep: (b, a, r) => {
      if (r.events.some((e) => e.type === 'eventOpened' && e.key === 'trouble')) more += 1;
    },
  });
  assert.equal(more, 0);
  assert.ok(!castIds(end).includes(out1) && !castIds(end).includes(second.op.detail.singerId));
  assert.deepEqual(plain(end.dropoutYears), [1]);
  const y2 = E2.engine.apply(end, { type: 'nextYear' }).state;
  assert.deepEqual(plain(y2.dropouts), []);
  assert.equal(y2.happened.heavy, 0);
  assert.equal(y2.trouble, null);
  assert.deepEqual(plain(y2.dropoutYears), [1], '降板が起きた年（年をまたいで残す）');
  // 降板のない年は記録に入らない
  const quietEnd = play(QUIET.engine, y2, { stop: (y) => y.phase === 'result' });
  assert.deepEqual(plain(quietEnd.dropoutYears), [1]);
  assert.deepEqual(plain(U.create({ seed: 1 }).dropoutYears), []);
});

test('出場者が減っても本番まで進む（上限まで降板して詰め続けても、ランダムな操作でも。多数のシード）。最少は perTeam × 2 − maxPerYear', () => {
  const max = config.trouble.heavy.maxPerYear;
  const E = engineWith((c) => alwaysHeavy(max)(c)).engine;
  let minActs = Infinity;
  for (let seed = 1; seed <= 40; seed += 1) {
    const rand = lcg(seed * 13 + 1);
    for (const Eng of [E, U]) {
      let showCast = null;
      const end = play(Eng, Eng.create({ seed }), {
        policy: (s, acts) => (s.phase === 'year' ? acts[0] : seed % 2 ? acts[0] : acts[Math.floor(rand() * acts.length)]),
        onStep: (b, a, r) => {
          if (r.state.phase === 'show' && showCast === null) showCast = r.state.cast.length;
          assert.notEqual(r.events[0].type, 'rejected', `${b.phase} ${JSON.stringify(a)}`);
        },
      });
      assert.equal(end.year, 2, `seed ${seed}：1年を終えられた`);
      assert.ok(showCast >= NEED - max, `seed ${seed}：本番の出場者 ${showCast}`);
      minActs = Math.min(minActs, showCast);
    }
  }
  assert.equal(minActs, NEED - max, '上限まで降板して詰めた年は perTeam × 2 − maxPerYear 組');
});

// ---------------------------------------------------------------------------
// 乱数の順（docs/api.md 4.3節の表の順：ニュース・急な話のあとに軽いトラブル → 重いトラブル）
// ---------------------------------------------------------------------------

test('乱数の順：急な話が起きた日は、トラブルの抽選をしない（急な話が先）。打診を閉じるまでは、トラブルの確率に関係なく同じ state', () => {
  const both = engineWith((c) => {
    c.news.boom.prob = 0;
    c.news.scandal.prob = 0;
    c.guest.prob = 1;
    alwaysHeavy(2)(c);
  }).engine;
  let s = play(QUIET.engine, QUIET.engine.create({ seed: 18 }), { stop: (x) => x.done.includes('stage') && x.phase === 'year' });
  s = addMeeting(s, 10);
  const r = both.apply(s, { type: 'advance' });
  const op = r.events.find((e) => e.type === 'eventOpened');
  assert.equal(op.key, 'guest');
  assert.equal(op.day, dayOf('stage') + 1);
  // 打診を閉じるまでは、トラブルを止めたエンジンと同じ state（乱数を引かない）
  const stop = (x) => x.done.includes('offer') && x.phase === 'year';
  const heavyAll = engineWith(alwaysHeavy(2)).engine;
  const off = engineWith(noTrouble).engine;
  for (const seed of [1, 2, 3]) assert.deepEqual(plain(play(heavyAll, heavyAll.create({ seed }), { stop })), plain(play(off, off.create({ seed }), { stop })));
});

// ---------------------------------------------------------------------------
// C6・C7：trouble について、純粋・同じシードで同じ・actions は断られない・出せない操作は rejected
// ---------------------------------------------------------------------------

test('C6・C7：trouble で、出せる操作はどれも断られず、apply は state を書き換えず、JSON で往復でき、同じ操作なら同じ結果。view・actions は乱数を引かない', () => {
  const E2 = engineWith((c) => {
    c.trouble.heavy.base = 0.003; // 起きやすくして、多くの年で trouble を通る
  }).engine;
  let count = 0;
  for (const E of [U, E2]) {
    for (let seed = 1; seed <= 30; seed += 1) {
      const rand = lcg(seed * 101 + 9);
      let s = E.create({ seed });
      for (let i = 0; i < 5000 && s.year === 1; i += 1) {
        const acts = E.actions(s);
        const a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
        const json = JSON.stringify(s);
        const r = E.apply(s, a);
        if (s.phase === 'trouble') {
          count += 1;
          assert.equal(JSON.stringify(s), json, 'apply が state を書き換えた');
          for (const x of acts) assert.notEqual(E.apply(s, x).events[0].type, 'rejected', JSON.stringify(x));
          const back = JSON.parse(json);
          for (let k = 0; k < 3; k += 1) {
            E.view(back);
            E.actions(back);
          }
          assert.deepEqual(plain(E.apply(back, a)), plain(r), '同じ state と操作なら同じ結果（view・actions を挟んでも）');
          assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state));
          assert.equal(JSON.stringify(E.view(s)), JSON.stringify(E.view(JSON.parse(json))));
        }
        // advance で trouble が開く歩みも、同じ state から同じ結果
        if (a.type === 'advance' && r.events.some((e) => e.type === 'eventOpened' && e.key === 'trouble')) {
          assert.equal(JSON.stringify(s), json);
          assert.deepEqual(plain(E.apply(JSON.parse(json), a)), plain(r));
        }
        s = r.state;
      }
      assert.equal(s.year, 2);
    }
  }
  assert.ok(count > 20, `trouble ${count} 回`);
  // 同じシードと同じ操作の並びなら、同じ state と同じイベント（1年を2回）
  for (const seed of [3, 4]) {
    const runOnce = () => {
      const evs = [];
      const end = play(E2, E2.create({ seed }), { onStep: (b, a, r) => evs.push(r.events) });
      return plain({ end, evs });
    };
    assert.deepEqual(runOnce(), runOnce());
  }
});

test('C7：trouble で出せない操作は rejected（例外を投げない）', () => {
  const { s } = openTrouble(HEAVY1, after('offer', 19));
  const castOther = s.cast.find((c) => c.id !== s.trouble.singerId).id;
  const declined = Object.assign({}, s, { offers: Object.assign({}, s.offers, { declined: s.offers.declined.concat([HEAVY1.engine.view(s).trouble.candidates[0].singerId]) }) });
  const notCand = s.singers.find((x) => !s.cast.some((c) => c.id === x.id) && !HEAVY1.engine.view(s).trouble.candidates.some((c) => c.singerId === x.id));
  const cases = [
    [s, { type: 'advance' }],
    [s, { type: 'proceed' }],
    [s, { type: 'substitute' }],
    [s, { type: 'substitute', singerId: 'nobody' }],
    [s, { type: 'substitute', singerId: castOther }],
    [s, { type: 'substitute', singerId: s.trouble.singerId }],
    [declined, { type: 'substitute', singerId: s.offers.declined.concat([HEAVY1.engine.view(s).trouble.candidates[0].singerId]).slice(-1)[0] }],
    [s, { type: 'cut', id: 'reuseSet' }],
    [s, { type: 'passGuest' }],
  ];
  if (notCand) cases.push([s, { type: 'substitute', singerId: notCand.id }]);
  for (const [st, bad] of cases) {
    let r;
    assert.doesNotThrow(() => {
      r = HEAVY1.engine.apply(st, bad);
    });
    assert.equal(r.events[0].type, 'rejected', JSON.stringify(bad));
    assert.equal(r.state, st);
  }
  // trouble でない phase では shrink・substitute は断られる
  const y = after('offer', 19);
  assert.equal(U.apply(y, { type: 'shrink' }).events[0].type, 'rejected');
  assert.equal(U.apply(y, { type: 'substitute', singerId: y.singers[0].id }).events[0].type, 'rejected');
});
