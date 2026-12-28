'use strict';
// ルーレットの回り方と、抽選の演出の「演出中 → 終わり」の仕組み（T-808。src/ui/draw.js。持ち主：qa。回589）。
//
// 期待は T-808 の完了条件と見本（docs/mock/gacha-3.html）から決める（実装の式は写さない）：
//   1. 円の区切りの大きさが、一覧の % と合う
//   2. 回って、エンジンが決めた1つの上で止まる（どれが当たりでも、区切りのどこで止まっても、どの向きから回っても）。戻らない
//   3. 「止める」・動きを減らす設定・裏に回す・画面を離れるで、止まったままにならない。終わりの知らせは多くて1回。こまが来ない端末でも終わる
//   4. 年表・本番の早送りは、抽選の演出に効かない（D-121。回592）
// 順に開く演出（ui.draw.flip）と、司会の光（ui.draw.sweep）。企画書17.9 (2)〜(5)。T-822 でガチャの機械と玉はなくなった：
//   5. 8組は上から1組ずつ（歌う順に）開き、大トリが最後。こまが飛んでも抜けない。カットインは SSR だけ
//   6. 開く前の光る長さと音は、珍しさで変わらない（結果が先に漏れない。前の版の「玉の色は結果より上にならない」の代わり）
//   7. 途中で終えたときに鳴らす分は、まだ鳴らしていない中でいちばん強い珍しさ
//   8. 司会の光は、どの行が当たりでも当たりで止まり、長さは当たりによらない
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
const NOOP = () => {};

// 順に開く演出（ui.draw.flip。歌手の8組と、演出の3枚。企画書17.9 (4)(5)。T-822）を作って、起きた順と鳴った音を記録する。
// items は画面と同じ作り方：カットインの長さは draw.cutMs（SSR だけ）、光る長さの上乗せ wait は場所で決まる（大トリ・特別ゲスト）
function flipOf(draw, env, rarities, o) {
  const one = !!(o && o.one);
  const waits = (o && o.waits) || rarities.map((r, i) => (i === 7 ? 700 : 0));
  const events = [];
  let clock = 0;
  const items = rarities.map((rarity, i) => ({ rarity, cut: (one ? draw.cutMs.one : draw.cutMs.many)[rarity] || 0, shake: one ? 0 : waits[i] }));
  const on = {};
  for (const name of ['shake', 'cut', 'open']) on[name] = (i) => events.push({ name, i, ms: clock, sounds: env.sounds.length });
  const f = draw.flip({ items, one, on });
  const run = (step) => {
    for (let ms = 0; ms < f.ms + step; ms += step) {
      clock = Math.min(ms, f.ms);
      f.frame(clock);
    }
  };
  return { f, events, items, run, names: () => events.map((e) => `${e.name}${e.i}`) };
}

const LINEUPS = [
  ['N', 'N', 'N', 'N', 'N', 'N', 'N', 'SR'],
  ['SSR', 'SSR', 'SSR', 'SSR', 'SSR', 'SSR', 'SSR', 'SSR'],
  ['R', 'SR', 'N', 'SSR', 'N', 'R', 'SR', 'N'],
];
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];

test('8組は上から1組ずつ（歌う順）開き、大トリが最後。こまが飛んでも、同じ順で1回ずつ起きる（企画書17.9 (4)）', () => {
  const { draw, env } = load();
  for (const rarities of LINEUPS) {
    let want = null;
    for (const step of [16, 333, 100000]) {
      const x = flipOf(draw, env, rarities);
      x.run(step);
      const names = x.names();
      assert.deepEqual(names.filter((e) => e.startsWith('open')), EIGHT.map((i) => `open${i}`), '開く順');
      assert.equal(names[names.length - 1], 'open7', '大トリが最後でない');
      for (const i of EIGHT) {
        const k = (name) => names.indexOf(`${name}${i}`);
        assert.ok(k('shake') >= 0 && k('shake') < k('open'), `${i}：光る前に開く`);
        if (rarities[i] === 'SSR') assert.ok(k('shake') < k('cut') && k('cut') < k('open'), `${i}：SSR のカットインは開く前`);
        else assert.equal(k('cut'), -1, `${i}：SSR 以外（${rarities[i]}）にカットインがある（17.9 (2)）`);
        assert.ok(i === 0 || names.indexOf(`open${i - 1}`) < k('shake'), `${i}：前の組が開く前に次が光る`);
      }
      if (want === null) want = names.join();
      else assert.equal(names.join(), want, `こまの間 ${step}ms で順が変わる`);
      assert.equal(x.f.rest(), null, '全部開いたあとに鳴らす分が残る');
    }
  }
});

test('開く前の光り方と音は、珍しさで変わらない（当たりが出る前に、長さや音から分からない。SSR のカットインだけは別）', () => {
  const sets = [
    EIGHT.map(() => 'N'), EIGHT.map(() => 'R'), EIGHT.map(() => 'SR'), EIGHT.map(() => 'SSR'), ...LINEUPS,
  ];
  let base = null;
  for (const rarities of sets) {
    const { draw, env } = load();
    const x = flipOf(draw, env, rarities);
    x.run(16);
    const at = (name, i) => x.events.find((e) => e.name === name && e.i === i);
    // 光っている長さ（カットインか、開くまで）は、場所だけで決まる
    const lit = EIGHT.map((i) => (at('cut', i) || at('open', i)).ms - at('shake', i).ms);
    if (base === null) base = lit;
    else assert.ok(lit.every((ms, i) => Math.abs(ms - base[i]) <= 16), `光る長さが珍しさで変わる ${rarities}：${lit}（N では ${base}）`);
    // 光り始めのカチッと1回のあと、カットインか開くまでは何も鳴らない（もう1本走らせて、時刻を刻んで見る）
    const second = load();
    const y = flipOf(second.draw, second.env, rarities);
    for (const i of EIGHT) {
      y.f.frame(y.f.at.shake[i]);
      const n = second.env.sounds.length;
      assert.equal(second.env.sounds[n - 1], 'tick', `${i}（${rarities[i]}）：光り始めの音`);
      y.f.frame((rarities[i] === 'SSR' ? y.f.at.cut[i] : y.f.at.open[i]) - 1);
      assert.equal(second.env.sounds.length, n, `${i}（${rarities[i]}）：開く前に ${second.env.sounds.slice(n)} が鳴る`);
      y.f.frame(y.f.at.open[i]);
    }
    // i 組目が開く（かカットイン）前に鳴った音は、i より後ろの組の珍しさを含まない：当たりの音は、開いた数だけ
    for (const i of EIGHT) {
      const before = env.sounds.slice(0, at('shake', i).sounds).filter((s) => s !== 'tick' && s !== 'stop');
      const opened = rarities.slice(0, i);
      assert.equal(before.filter((s) => s === 'jackpot').length, opened.filter((r) => r === 'SSR').length, `${i} 組目の前の当たりの音（SSR）${rarities}`);
      assert.equal(before.filter((s) => s === 'fanfare').length, opened.filter((r) => r === 'SR').length, `${i} 組目の前の当たりの音（SR）${rarities}`);
      assert.equal(before.filter((s) => s === 'win').length, opened.filter((r) => r === 'R').length, `${i} 組目の前の当たりの音（R）${rarities}`);
    }
    // 開いた組は、必ず音が鳴る（なくした玉の音の代わりに、無音の場面ができていない）
    assert.equal(env.sounds.filter((s) => s === 'stop').length, 8, `8組が開くと、止まる音が8回 ${rarities}`);
  }
});

test('8組のいちばん長い形でも 25秒を超えない（docs/qa/min-play.tpl.js が待つ上限と同じ）', () => {
  const { draw, env } = load();
  const { f } = flipOf(draw, env, LINEUPS[1]);
  assert.ok(f.ms <= 25000, `${f.ms}ms`);
});

test('途中で終えたときに鳴らす分は、まだ鳴らしていない中でいちばん強い珍しさ', () => {
  const { draw, env } = load();
  const { f } = flipOf(draw, env, LINEUPS[2]);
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

test('1つだけの引き直しは、光ってすぐ結果（開くところは結果の画面が見せる）。SSR だけカットイン。長くても3秒', () => {
  const { draw, env } = load();
  for (const rarity of RARITIES) {
    const x = flipOf(draw, env, [rarity], { one: true });
    x.run(16);
    assert.deepEqual(x.names(), rarity === 'SSR' ? ['shake0', 'cut0'] : ['shake0'], rarity);
    assert.ok(x.f.ms <= 3000, `${rarity} ${x.f.ms}ms`);
    assert.equal(x.f.rest(), rarity === 'SSR' ? null : rarity, '終わりに鳴らす分');
  }
});

// 司会（企画書17.9 (3)）：光が12人の上を走り、当たった人で止まる
test('司会の光は、どこから走り出しても、どの行が当たりでも、当たりの行で止まる。長さは当たりによらない（17.9 (3)）', () => {
  const { draw } = load();
  let n = 0;
  for (const rows of [2, 5, 12, 13]) {
    let ms = null;
    for (let from = 0; from < rows; from++) {
      for (let to = 0; to < rows; to++) {
        const r = draw.sweep(rows, from, to);
        if (ms === null) ms = r.ms;
        assert.equal(r.ms, ms, '走る長さが当たりで変わる');
        assert.equal(r.at(0), from, `${rows}行 ${from}→${to}：走り出しの行`);
        const seen = new Set();
        let prev = from;
        for (let t = 0; t <= r.ms + 100; t += 4) {
          const at = r.at(t);
          assert.ok(Number.isInteger(at) && at >= 0 && at < rows, `行の外を光らせる ${at}`);
          assert.ok(Math.abs(at - prev) <= 1, `${rows}行 ${from}→${to}：${prev} から ${at} へ飛ぶ（${t}ms）`);
          prev = at;
          seen.add(at);
          n++;
        }
        assert.equal(r.at(r.ms), to, `${rows}行 ${from}→${to}：当たりでない行で止まる`);
        assert.equal(r.at(r.ms + 1000), to);
        assert.equal(seen.size, rows, `${rows}行 ${from}→${to}：光が通らない行がある`);
        // 終わる直前の100msは動かない（止まってから結果が出る）
        assert.equal(r.at(r.ms - 100), to, `${rows}行 ${from}→${to}：結果が出る瞬間にまだ動いている`);
      }
    }
  }
  assert.ok(n > 10000);
});

test('司会の光が走るあいだのカチッは、行が変わるたび。見本の静止画では鳴らさない', () => {
  const { draw, env } = load();
  const r = draw.sweep(12, 0, 7);
  const moves = [];
  const run = draw.sweepFrame(r, (i) => moves.push(i));
  for (let t = 0; t <= r.ms; t += 50) {
    env.now = t;
    run(t);
  }
  assert.equal(moves[moves.length - 1], 7);
  assert.ok(moves.every((m, i) => i === 0 || m !== moves[i - 1]), '同じ行で2回呼ぶ');
  assert.ok(env.sounds.length > 10 && env.sounds.every((s) => s === 'tick'), env.sounds.join());
  env.sounds.length = 0;
  const still = draw.sweepFrame(r, NOOP, true);
  for (let t = 0; t <= r.ms; t += 50) still(t);
  assert.equal(env.sounds.length, 0, '静止画で音が鳴る');
});

// 司会と、演出とゲストのいちばん長い形（docs/qa/min-play.tpl.js が待つ上限：司会 6秒・演出 13秒）
test('司会と演出の演出は、いちばん長い形でも min-play の待つ上限に収まる。3枚は順に開き、ゲストは長く光る', () => {
  const { draw, env } = load();
  const src = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'screen-draw.js'), 'utf8');
  const num = (name) => Number(new RegExp(`var ${name} = (\\d+)`).exec(src)[1]);
  assert.ok(draw.sweep(12, 0, 11).ms + num('HOST_CUT_MS') <= 6000, '司会（SSR）');
  const ssr = ['SSR', 'SSR', 'SSR'];
  const long = flipOf(draw, env, ssr, { waits: [0, 0, num('GUEST_SHAKE_MS')] });
  const short = flipOf(draw, env, ssr, { waits: [0, 0, 0] });
  assert.ok(long.f.ms > short.f.ms, 'ゲストの長い待ちが効かない');
  assert.ok(long.f.ms <= 13000, `演出 ${long.f.ms}ms`);
  long.run(16);
  assert.deepEqual(long.names().filter((n) => !n.startsWith('cut')), ['shake0', 'open0', 'shake1', 'open1', 'shake2', 'open2']);
});
