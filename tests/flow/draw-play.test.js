'use strict';
// ルーレットの回り方と、抽選の演出の「演出中 → 終わり」の仕組み（T-808。src/ui/draw.js。持ち主：qa。回589）。
//
// 期待は T-808 の完了条件と見本（docs/mock/gacha-3.html）から決める（実装の式は写さない）：
//   1. 円の区切りの大きさが、一覧の % と合う
//   2. 回って、エンジンが決めた1つの上で止まる（どれが当たりでも、区切りのどこで止まっても、どの向きから回っても）。戻らない
//   3. 「止める」・動きを減らす設定・裏に回す・画面を離れるで、止まったままにならない。終わりの知らせは多くて1回。こまが来ない端末でも終わる
//   4. 年表・本番の早送りは、抽選の演出に効かない（D-121。回592）
// 玉のめくり（T-809。ui.draw.flip。回592）：
//   5. 8連は1組ずつ歌う順に開き、大トリが最後。こまが飛んでも抜けない
//   6. 玉の始めの色は、最後の珍しさより上にならない（下でも1つまで）
//   7. 途中で終えたときに鳴らす分は、まだ鳴らしていない中でいちばん強い珍しさ
// 画面の見た目・二度押し・結果が漏れないことは、ブラウザの自己テスト（src/ui/selftest-draw.js）が見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadEngine, ROOT } = require('../helpers/engine.js');

const SRC = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'draw.js'), 'utf8');
const norm = (deg) => ((deg % 360) + 360) % 360;

// draw.js を、作り物の時計・画面で読む
function load() {
  const env = { now: 0, seq: 0, timers: new Map(), frames: new Map(), listeners: {}, hidden: false, active: true, reduced: false, fast: false, ended: [], sounds: [] };
  const on = (type, fn) => (env.listeners[type] = env.listeners[type] || []).push(fn);
  const ui = {
    el: () => ({}),
    singerInfo: { panel() {} },
    motion: {
      active: () => env.active,
      reduced: () => env.reduced,
      begin: (name, key, root, ms) => ({ name, ms }),
      end: (entry, skipped) => env.ended.push({ name: entry.name, skipped }),
    },
    pace: { fast: () => env.fast },
    notice: { now: () => env.now },
    sound: { cue: (name) => env.sounds.push(name) },
    vibe: { tick: () => {}, buzz: () => {} },
  };
  const sandbox = {
    Dopa: { ui, config: { gacha: { rarities: loadEngine().config.gacha.rarities } } },
    document: { addEventListener: on, get visibilityState() { return env.hidden ? 'hidden' : 'visible'; } },
    addEventListener: on,
    setTimeout: (fn, ms) => { env.timers.set(++env.seq, { fn, at: env.now + ms }); return env.seq; },
    clearTimeout: (id) => env.timers.delete(id),
    requestAnimationFrame: (fn) => { env.frames.set(++env.seq, fn); return env.seq; },
    cancelAnimationFrame: (id) => env.frames.delete(id),
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: 'src/ui/draw.js' });
  // 時計を進める。frames が false なら、こま（requestAnimationFrame）は一度も来ない
  env.pass = (ms, frames = true) => {
    const end = env.now + ms;
    while (env.now < end) {
      env.now = Math.min(end, env.now + 16);
      if (frames) for (const [id, fn] of [...env.frames]) { env.frames.delete(id); fn(); }
      for (const [id, t] of [...env.timers]) if (t.at <= env.now) { env.timers.delete(id); t.fn(); }
    }
  };
  env.fire = (type) => (env.listeners[type] || []).forEach((fn) => fn({ type }));
  return { draw: sandbox.Dopa.ui.draw, env };
}

// エンジンを本物の操作で進めて、企画・スポンサーを引いたあとの view.wheel.options を集める
function wheels(seeds) {
  const out = [];
  const { engine: E } = loadEngine();
  for (let seed = 1; seed <= seeds; seed++) {
    let state = E.create({ seed });
    const seen = new Set();
    for (let n = 0; n < 200 && seen.size < 2; n++) {
      const acts = E.actions(state);
      if ((state.phase === 'plan' || state.phase === 'sponsor') && !seen.has(state.phase)) {
        const r = E.apply(state, acts.find((a) => a.type === 'draw'));
        state = r.state;
        const drawn = r.events.find((e) => e.type === 'drawn');
        const options = E.view(state).wheel.options;
        assert.equal(options.find((x) => x.hit).id, drawn.items[0].id, `seed ${seed}：一覧の当たりが drawn と違う`);
        out.push({ seed, phase: state.phase, options: JSON.parse(JSON.stringify(options)) });
        seen.add(state.phase);
      } else {
        state = E.apply(state, acts.find((a) => a.type === 'advance' || a.type === 'proceed')).state;
      }
    }
    assert.equal(seen.size, 2, `seed ${seed}：企画とスポンサーを引けていない`);
  }
  return out;
}

const WHEELS = wheels(30);

test('円の区切りは、一覧の % の割合で、すき間なく1周になる（完了条件1）', () => {
  const { draw } = load();
  for (const w of WHEELS) {
    const parts = draw.angles(w.options);
    const sum = w.options.reduce((a, x) => a + x.chance, 0);
    assert.equal(sum, 100, `seed ${w.seed} ${w.phase}：% の合計 ${sum}（docs/api.md 13.6）`);
    let at = 0;
    parts.forEach((p, i) => {
      assert.ok(Math.abs(p.from - at) < 1e-9, `seed ${w.seed} ${w.phase}：区切りにすき間`);
      assert.ok(Math.abs(p.size - (360 * w.options[i].chance) / sum) < 1e-9, `seed ${w.seed} ${w.phase} ${w.options[i].id}：大きさが % と違う`);
      at += p.size;
    });
    assert.ok(Math.abs(at - 360) < 1e-9);
  }
});

test('どれが当たりでも、区切りのどこでも、どの向きから回っても、印の下が当たりで止まり、戻らない（完了条件2）', () => {
  const { draw } = load();
  let n = 0;
  for (const w of WHEELS) {
    const parts = draw.angles(w.options);
    for (let hit = 0; hit < w.options.length; hit++) {
      const options = w.options.map((x, i) => Object.assign({}, x, { hit: i === hit }));
      for (const lean of [-0.499, -0.35, 0, 0.35, 0.499]) {
        const turn = draw.turnOf(options, lean);
        for (const from of [0, -17.3, -200, -359.99, 41]) {
          const r = draw.roll(options, from, turn);
          assert.equal(r.at(0), from);
          let last = from;
          for (let ms = 0; ms <= r.ms + 100; ms += 25) {
            assert.ok(r.at(ms) >= last - 1e-9, '逆に回る');
            last = r.at(ms);
          }
          assert.ok(r.at(r.ms) - from >= 360 * 4, `回る量が少ない（${r.at(r.ms) - from} 度）`);
          assert.ok(Math.abs(r.at(r.ms) - r.at(r.ms - 200)) < 1e-9, '結果を出す瞬間に、まだ動いている');
          const pin = norm(-r.at(r.ms)); // 円を右へ deg 回すと、真上の印の下に来るのは、円の -deg の所
          assert.ok(pin > parts[hit].from && pin < parts[hit].from + parts[hit].size, `seed ${w.seed} ${w.phase}：当たり ${w.options[hit].id} でない所で止まる（${pin.toFixed(2)} 度）`);
          n++;
        }
      }
    }
  }
  assert.ok(n > 5000, `確かめた数 ${n}`);
});

const start = (draw, got, extra) =>
  draw.play.start(Object.assign({ name: 'draw:plan', ms: 3650, root: {}, frame: () => {}, done: (how) => got.push(how) }, extra));

test('演出は、こまが1度も来なくても、決めた長さで1回だけ終わる（完了条件3）', () => {
  for (const frames of [true, false]) {
    const { draw, env } = load();
    const got = [];
    start(draw, got);
    env.pass(3600, frames);
    assert.equal(got.length, 0, '早く終わる');
    assert.equal(draw.play.on(), true);
    env.pass(100, frames);
    assert.deepEqual(got.map((h) => [h.skipped, h.silent]), [[false, false]]);
    env.pass(10000, frames);
    assert.equal(got.length, 1);
    assert.equal(draw.play.on(), false);
    assert.equal(env.frames.size, 0, 'こまの予約が残る');
    assert.equal(env.timers.size, 0, 'タイマーが残る');
  }
});

test('「止める」はすぐ1回だけ終える。二度押ししても、あとからタイマーが来ても、もう終わりは知らせない', () => {
  const { draw, env } = load();
  const got = [];
  start(draw, got);
  env.pass(100);
  assert.equal(draw.play.stop(), true);
  assert.equal(draw.play.stop(), false);
  env.pass(10000);
  assert.deepEqual(got.map((h) => [h.skipped, h.silent]), [[true, false]]);
});

test('裏に回す（visibilitychange・pagehide）と、その場で音なしで終える。表に出たままの知らせは何もしない', () => {
  for (const type of ['visibilitychange', 'pagehide']) {
    const { draw, env } = load();
    const got = [];
    start(draw, got);
    env.fire('visibilitychange'); // 表のまま
    assert.equal(draw.play.on(), true);
    env.hidden = true;
    env.fire(type);
    assert.deepEqual(got.map((h) => [h.skipped, h.silent]), [[true, true]], type);
    env.pass(10000);
    env.fire(type);
    assert.equal(got.length, 1);
    assert.equal(draw.play.on(), false);
  }
});

test('画面を離れる（cancel）と、終わりは知らせず、タイマーもこまも残らない。始め直すと前の演出は捨てる', () => {
  const { draw, env } = load();
  const a = [];
  const b = [];
  start(draw, a);
  start(draw, b);
  env.pass(100);
  assert.equal(env.timers.size, 1);
  draw.play.cancel();
  env.pass(10000);
  assert.deepEqual([a.length, b.length, env.timers.size, env.frames.size, draw.play.on()], [0, 0, 0, 0, false]);
});

test('動きを減らす設定・見本（motion が動かない）・裏に回っているときは、演出を見せない', () => {
  const { draw, env } = load();
  assert.equal(draw.play.can(), true);
  for (const [key, value] of [['reduced', true], ['active', false], ['hidden', true]]) {
    const before = env[key];
    env[key] = value;
    assert.equal(draw.play.can(), false, key);
    env[key] = before;
  }
});

test('年表・本番の早送りが入っていても、抽選の演出は見せる。長さも変わらない（D-121）', () => {
  const { draw, env } = load();
  env.fast = true;
  assert.equal(draw.play.can(), true, '早送りが抽選の演出に効いている');
  const got = [];
  start(draw, got);
  env.pass(3600);
  assert.equal(got.length, 0, '早送りで短くなっている');
  env.pass(100);
  assert.equal(got.length, 1);
});

const RARITIES = ['N', 'R', 'SR', 'SSR']; // 弱い順（企画書17.7）
const rankOf = (k) => RARITIES.indexOf(k);

test('玉の始めの色は、最後の珍しさより上にならず、下でも1つまで（T-809）', () => {
  const { draw } = load();
  let lower = 0;
  for (const key of RARITIES) {
    for (const chance of [0, 0.35, 0.5, 1]) {
      for (let i = 0; i < 200; i++) {
        const from = draw.firstColor(key, i / 200, chance);
        assert.ok(rankOf(from) >= 0, `知らない色 ${from}`);
        assert.ok(rankOf(from) <= rankOf(key) && rankOf(key) - rankOf(from) <= 1, `${key} の玉が ${from} から始まる`);
        if (from !== key) lower++;
      }
    }
  }
  assert.ok(lower > 0, '昇格（下の色から始まる玉）が1つもない');
});

// 8組の演出を作って、起きた順を記録する。cut は長さ（0 ならカットインなし）
function flipOf(draw, rarities, cutOf) {
  const events = [];
  const items = rarities.map((rarity, i) => ({ rarity, from: draw.firstColor(rarity, 0, 1), cut: cutOf(rarity, i) }));
  const on = {};
  for (const name of ['line', 'shake', 'up', 'cut', 'open']) on[name] = (i) => events.push(name === 'line' ? name : `${name}${i}`);
  return { f: draw.flip({ items, turn: true, on }), events, items };
}

const LINEUPS = [
  ['N', 'N', 'N', 'N', 'N', 'N', 'N', 'SR'],
  ['SSR', 'SSR', 'SSR', 'SSR', 'SSR', 'SSR', 'SSR', 'SSR'],
  ['R', 'SR', 'N', 'SSR', 'N', 'R', 'SR', 'N'],
];

test('8連は1組ずつ歌う順に開き、大トリが最後。こまが飛んでも、同じ順で1回ずつ起きる（T-809 完了条件1）', () => {
  const { draw } = load();
  const cutOf = (r, i) => (i === 7 || r === 'SR' ? 900 : r === 'SSR' ? 1900 : 0);
  for (const rarities of LINEUPS) {
    let want = null;
    for (const step of [16, 333, 100000]) {
      const { f, events } = flipOf(draw, rarities, cutOf);
      for (let ms = 0; ms < f.ms + step; ms += step) f.frame(Math.min(ms, f.ms));
      const opens = events.filter((e) => e.startsWith('open'));
      assert.deepEqual(opens, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `open${i}`), '開く順');
      assert.equal(events[events.length - 1], 'open7', '大トリが最後でない');
      for (let i = 0; i < 8; i++) {
        const k = (name) => events.indexOf(`${name}${i}`);
        assert.ok(k('shake') < k('open'), `${i}：揺れる前に開く`);
        if (cutOf(rarities[i], i)) assert.ok(k('shake') < k('cut') && k('cut') < k('open'), `${i}：カットインは開く前`);
        else assert.equal(k('cut'), -1);
        assert.ok(i === 0 || events.indexOf(`open${i - 1}`) < k('shake'), `${i}：前の組が開く前に次が揺れる`);
      }
      if (want === null) want = events.join();
      else assert.equal(events.join(), want, `こまの間 ${step}ms で順が変わる`);
      assert.equal(f.rest(), null, '全部開いたあとに鳴らす分が残る');
    }
  }
});

test('8連のいちばん長い形でも 25秒を超えない（docs/qa/min-play.tpl.js が待つ上限と同じ）', () => {
  const { draw } = load();
  const { f } = flipOf(draw, LINEUPS[1], (r, i) => draw.cutMs.many[r]);
  assert.ok(f.ms <= 25000, `${f.ms}ms`);
});

test('途中で終えたときに鳴らす分は、まだ鳴らしていない中でいちばん強い珍しさ（T-809）', () => {
  const { draw } = load();
  const { f } = flipOf(draw, LINEUPS[2], () => 0);
  assert.equal(f.rest(), 'SSR');
  // 4組目（SSR）が開いたあとは、残りの中のいちばん強いもの
  for (let ms = 0; ms <= f.at.open[3]; ms += 16) f.frame(ms);
  f.frame(f.at.open[3]);
  assert.equal(f.rest(), 'SR');
  f.frame(f.at.open[6]);
  assert.equal(f.rest(), 'N');
  f.frame(f.ms);
  assert.equal(f.rest(), null);
});

// 司会と、演出とゲスト（T-810。回595）：どちらも玉のめくり（flip）を使う。いちばん長い形（昇格つきの SSR）でも、
// docs/qa/min-play.tpl.js が待つ上限（司会 6秒・演出 13秒）に収まる。特別ゲストは3枚目で、長く揺れる
test('司会と演出の演出は、いちばん長い形でも min-play の待つ上限に収まる。3枚は順に開き、ゲストは長く揺れる（T-810）', () => {
  const { draw } = load();
  const noop = () => {};
  const on = { line: noop, shake: noop, up: noop, cut: noop, open: noop };
  const host = draw.flip({ items: [{ rarity: 'SSR', from: 'SR', cut: draw.cutMs.one.SSR }], turn: true, one: true, on });
  assert.ok(host.ms <= 6000, `司会 ${host.ms}ms`);

  const events = [];
  const item = (shake) => ({ rarity: 'SSR', from: 'SR', cut: draw.cutMs.many.SSR, shake });
  const rec = { line: noop, shake: (i) => events.push(`shake${i}`), up: noop, cut: noop, open: (i) => events.push(`open${i}`) };
  const long = draw.flip({ items: [item(), item(), item(1000)], turn: true, on: rec });
  const short = draw.flip({ items: [item(), item(), item()], turn: true, on });
  assert.ok(long.ms > short.ms, 'shake の長さが効かない');
  assert.ok(long.ms <= 13000, `演出 ${long.ms}ms`);
  long.frame(long.ms);
  assert.deepEqual(events, ['shake0', 'open0', 'shake1', 'open1', 'shake2', 'open2']);
});
