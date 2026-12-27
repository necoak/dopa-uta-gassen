// 出演交渉の3回と10月をまたいで、契約した会社の出演の要求を果たせること（docs/api.md 12.12 の R3。docs/backlog.md「T-734 の完了条件」の4）。
// 候補の約束 R1〜R5 の全探索は round-rows-*.test.mjs。数え方は tests/helpers/rounds.js（エンジンの binds・cards の式を使わない）
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { counter, facts, fullPicks, contracts, checkRound, onward, lcg, fitsBind, TAKE, plain } = require('../helpers/rounds.js');

const D = loadEngine();
const E = D.engine;
// 勝手に起きるもの（ニュース・急な話・トラブル・引退宣言・活動自粛）を止めたエンジン
const QUIET = loadEngine();
{
  const c = QUIET.config;
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 0, min: 0, max: 0, dayCap: 0 });
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
}
const ROUNDS = ['booking', 'summer', 'trend'];
const picking = (s) => s.phase === 'booking' && s.booking.stage === 'pick';

// ids を選んで閉じる（札の picks を直に書く。操作の確かめは candidates-t716.test.mjs）
function close(X, state, ids) {
  let s = plain(state);
  for (const r of s.booking.rows) r.picks = r.cards.map((c) => c.singerId).filter((id) => ids.includes(id));
  while (s.phase === 'booking') s = X.engine.apply(s, { type: 'proceed' }).state;
  return s;
}
// 次の出演交渉か打診まで、主ボタンで進む
function onto(X, state) {
  let s = state;
  while (!picking(s) && s.phase !== 'offer') s = X.engine.apply(s, X.engine.actions(s)[0]).state;
  return s;
}
// 5月の出演交渉を、この会社の組と契約して開いたところ（お金では止まらないように、残りを増やす）
function open(X, start, sponsors) {
  let s = start;
  while (s.phase !== 'sponsor') s = X.engine.apply(s, X.engine.actions(s)[0]).state;
  const flip = () => X.config.sponsor.options.map((x) => x.id).filter((id) => s.draft.sponsors.includes(id) !== sponsors.includes(id)).sort((a, b) => sponsors.includes(a) - sponsors.includes(b))[0];
  while (flip()) s = X.engine.apply(s, { type: 'toggleSponsor', sponsor: flip() }).state;
  s = plain(s);
  s.money.meeting += 30;
  s = onto(X, X.engine.apply(s, { type: 'proceed' }).state);
  assert.deepEqual(plain(s.choices.sponsors).sort(), sponsors.slice().sort());
  return s;
}

// 指名も要求も守れる選び方だけを使って、10月まで進む道
const keeping = (s) => {
  const can = counter(QUIET, s);
  const goal = can([]);
  const { nominees } = facts(QUIET, s);
  const cards = s.booking.rows.flatMap((r) => r.cards.map((c) => c.singerId));
  return fullPicks(s.booking.rows).filter((q) => can(q) >= goal && nominees.every((id) => !cards.includes(id) || q.includes(id)));
};
// 10月に着いた state：まだ果たせて、おまかせで8組そろえれば、発表で破らない
function finish(s, label) {
  assert.equal(s.phase, 'offer', label);
  const { demands } = facts(QUIET, s);
  assert.equal(counter(QUIET, s)([]), demands.length, `${label}：10月に、もう果たせない`);
  let x = QUIET.engine.apply(s, { type: 'autoOffer' }).state;
  while (x.phase !== 'announce') x = QUIET.engine.apply(x, QUIET.engine.actions(x)[0]).state;
  for (const b of demands) {
    const n = x.cast.filter((c) => fitsBind(QUIET.config, b, x.singers.find((y) => y.id === c.id))).length;
    assert.ok(n >= b.value, `${label}：${b.label} が ${n} 組（要る組 ${b.value}）`);
  }
  assert.deepEqual(plain(QUIET.engine.view(x).announce.breaks), [], label);
}

test('R3：3回とも「守れる選び方の中で、いちばん要求に当てはまらない人たち」・くじで選んで席を全部埋めても、10月に要求を全部果たせる（契約の組み合わせの全部 × seed 1〜300）', () => {
  const combos = contracts(QUIET.config).filter((q) => q.some((id) => ['s1', 's3', 's4'].includes(id)));
  assert.equal(combos.length, 9); // s1・s3・s4 のどれかを含む組
  const seen = { needed: 0, paths: 0, none: 0 };
  for (let seed = 1; seed <= 300; seed += 1) {
    const roll = lcg(seed);
    for (const sponsors of combos) {
      const may = open(QUIET, QUIET.engine.create({ seed }), sponsors);
      for (const how of ['least', 'dice']) {
        let s = may;
        const label = `seed ${seed} 契約 ${sponsors} ${how}`;
        for (const round of ROUNDS) {
          assert.equal(s.booking.round, round, label);
          if (s.booking.rows.some((r) => r.cards.some((c) => c.needed))) seen.needed += 1;
          const list = keeping(s);
          assert.ok(list.length, `${label} ${round}：守れる選び方がない`);
          const { demands } = facts(QUIET, s);
          const worth = (q) => q.reduce((a, id) => a + demands.filter((b) => fitsBind(QUIET.config, b, s.singers.find((x) => x.id === id))).length, 0);
          const q = how === 'dice' ? list[roll(list.length)] : list.reduce((a, b) => (worth(b) < worth(a) ? b : a));
          s = onto(QUIET, close(QUIET, s, q));
        }
        assert.equal(s.bookings.length, 5 + 1, label); // 大トリ・トリ・中締め・はじめの2組・イベント枠
        finish(s, label);
        seen.paths += 1;
      }
    }
  }
  if (process.env.ROWS_LOG) console.log(JSON.stringify(seen));
  assert.ok(seen.paths === 300 * 9 * 2 && seen.needed >= 300, JSON.stringify(seen));
});

test('R3：5月・8月・9月の守れる選び方の全部（27 × 3 × 3 までの総当たり）が、どれも10月に要求を果たせる（seed 1〜12 × 要求が2つの契約）', () => {
  let paths = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    for (const sponsors of [['s1', 's3'], ['s1', 's4'], ['s3', 's4']]) {
      const walk = (s, label) => {
        if (s.phase === 'offer') {
          paths += 1;
          const { demands } = facts(QUIET, s);
          assert.equal(counter(QUIET, s)([]), demands.length, `${label}：10月に、もう果たせない`);
          return;
        }
        const list = keeping(s);
        assert.ok(list.length, `${label}：守れる選び方がない`);
        for (const q of list) walk(onto(QUIET, close(QUIET, s, q)), `${label} ${q.join('+')}`);
      };
      walk(open(QUIET, QUIET.engine.create({ seed }), sponsors), `seed ${seed} 契約 ${sponsors}`);
    }
  }
  if (process.env.ROWS_LOG) console.log(paths);
  assert.ok(paths > 3000, `${paths}`);
});

test('needed と demands：札のどの選び方（空ける選び方も）でも、画面の demands の ok の数が、別の数え方と同じ。needed をだれも選ばずに席を埋めると、どれかの ok が false になる（seed 1〜100 × 2つの AI × 3年と、needed のある回だけを seed 101〜300 × おすすめのままの balanced × 3年）', () => {
  const seen = { looks: 0, needed: 0, off: 0 };
  // needed をだれも選ばずに席を埋められる回は少ない（1人しかいない要求が多い）ので、シードの幅を広げて集める（出演の要求が2社の契約になるのは balanced。速く歩くために、出演交渉はおすすめのまま）
  for (const [policy, from, to, style] of [['balanced', 1, 100], ['popular', 1, 100], ['balanced', 101, 300, 'recommended']]) {
    for (let seed = from; seed <= to; seed += 1) {
      let s = E.create({ seed });
      for (;;) {
        if (s.phase === 'result') {
          if (s.year === 3) break;
          s = onward(E, s);
          continue;
        }
        if (picking(s) && (!style || s.booking.rows.some((r) => r.cards.some((c) => c.needed)))) {
          const { demands } = facts(D, s);
          const can = counter(D, s);
          const needed = s.booking.rows.flatMap((r) => r.cards.filter((c) => c.needed).map((c) => c.singerId));
          const full = fullPicks(s.booking.rows);
          const ways = demands.length ? full.concat([[]], s.booking.rows[0].cards.map((c) => [c.singerId])) : [];
          const come = s.singers.filter((x) => s.bookings.some((b) => b.singerId === x.id) || [...facts(D, s).away].includes(x.id));
          for (const q of ways) {
            const x = Object.assign({}, s, { booking: Object.assign({}, s.booking, { rows: s.booking.rows.map((r) => Object.assign({}, r, { picks: r.cards.map((c) => c.singerId).filter((id) => q.includes(id)) })) }) });
            const got = E.view(x).booking.demands;
            const label = `${policy} seed ${seed} ${s.year}年目 ${s.booking.round} ${q}`;
            assert.deepEqual(plain(got.map((d) => [d.sponsorId, d.value, d.count, d.lack])), plain(demands.map((b) => {
              const n = come.concat(s.singers.filter((y) => q.includes(y.id))).filter((y) => fitsBind(D.config, b, y)).length;
              return [b.sponsorId, b.value, n, Math.max(0, b.value - n)];
            })), label);
            assert.equal(got.filter((d) => d.ok).length, can(q), label);
            if (needed.length && full.includes(q) && !q.some((id) => needed.includes(id))) {
              assert.ok(got.some((d) => !d.ok), label);
              seen.off += 1;
            }
            seen.looks += 1;
          }
          if (needed.length) seen.needed += 1;
        }
        s = E.apply(s, D.sim.decide(s, policy, style)).state;
      }
    }
  }
  if (process.env.ROWS_LOG) console.log(JSON.stringify(seen));
  assert.ok(seen.looks > 5000 && seen.needed >= 20 && seen.off >= 10, JSON.stringify(seen));
});

test('R1〜R5：引退宣言・活動自粛がどの年にも起き、顔ぶれが小さくなっても（くじで選ぶ・空ける 3年 × seed 1〜80）', () => {
  const X = loadEngine();
  Object.assign(X.config.growth.farewell.announce, { rate: 1 });
  X.config.trouble.suspension.rate = 0.4;
  const seen = {};
  for (let seed = 1; seed <= 80; seed += 1) {
    const roll = lcg(seed + 5000);
    let s = X.engine.create({ seed });
    let shown = [];
    for (;;) {
      if (s.phase === 'result') {
        if (s.year === 3) break;
        s = onward(X.engine, s);
        shown = [];
        continue;
      }
      if (s.phase === 'year' && s.day < 30 && seed % 2) s = Object.assign({}, s, { farewellHints: s.singers.filter((x, i) => i % 4 === seed % 4).map((x) => x.id) });
      const acts = X.engine.actions(s);
      const r = X.engine.apply(s, picking(s) && roll(3) ? acts[roll(acts.length)] : acts[0]).state;
      if (r.phase === 'booking' && s.phase !== 'booking') {
        checkRound(X, r, shown, `seed ${seed} ${s.year}年目 ${r.booking.round}`, seen);
        shown = shown.concat(r.booking.rows.flatMap((q) => q.cards.map((c) => c.singerId)));
        if (r.retiring.length) seen.retiring = (seen.retiring || 0) + 1;
        if (r.suspended.length) seen.suspended = (seen.suspended || 0) + 1;
      }
      s = r;
    }
  }
  if (process.env.ROWS_LOG) console.log(JSON.stringify(seen));
  assert.deepEqual(seen.r2 || [], []);
  assert.ok(seen.retiring >= 50 && seen.suspended >= 50 && seen.again >= 10, JSON.stringify(seen));
  assert.equal(Object.values(TAKE).reduce((a, b) => a + b, 0), X.config.booking.slots.length);
});
