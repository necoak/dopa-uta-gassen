// 新しい1年の流れとつなぎ口（T-802b。docs/api.md 13.1・13.4・13.7・13.8、docs/backlog.md「M8 の計画」T-802b の完了条件1・2、D-107・D-110）。
// 企画書17.7・13節の文 → 見ること：
//   「phase は year・抽選の5つ・show・result・ending」「先頭の操作だけで最後まで歩き、例外も行き止まりもない」 → (歩き)。抽選の中身（T-806）は draw-t806.test.mjs
//   「cast の並びが歌う順。朱組・銀組は交互」 → (8組)　「出場者発表は年表の1行」 → (発表)
//   「1組ごとは (singer, i, n) を受ける形、番組全体は項目の並び」 → (つなぎ口)　「裏番組は、式は残し、効き目を config で0にする」 → (裏番組)
//   「なくなった仕組みの言葉と state のキーが残っていない」（T-802b の完了条件4） → (消した)
// 本番の式そのもの（数字）は show-formula-t802.test.mjs が見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, engineFiles, ENGINE_DIR } = require('../helpers/engine.js');
const { withChoices } = require('../helpers/choices.js');

const Dopa = loadEngine();
const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage'];
const PHASES = ['year', ...DRAWS, 'show', 'result', 'ending'];
const TEAMS = ['shu', 'gin'];
const plain = (v) => JSON.parse(JSON.stringify(v));

// 先頭の操作を1つ。断られたら落とす
function step(E, s) {
  const a = E.actions(s)[0];
  const r = E.apply(s, a);
  assert.notEqual(r.events[0].type, 'rejected', `${s.phase} の ${JSON.stringify(a)}：${r.events[0].reason}`);
  return r;
}

// 先頭の操作だけで、stop になるか操作がなくなるまで歩く。1年の操作は多くても60（大晦日まで約25歩と本番の10）なので、years 年ぶんで止まらなければ無限の輪
function walk(E, s, { stop = () => false, years = 60, see = () => {} } = {}) {
  for (let i = 0; i < years * 60; i += 1) {
    if (stop(s) || !E.actions(s).length) return s;
    const r = step(E, s);
    see(s, r);
    s = r.state;
  }
  return assert.fail(`シード ${s.seed}：${s.year}年目の ${s.phase} から先へ進まない`);
}
// 本番の始め。(つなぎ口)・(裏番組) は、企画・司会・演出・約束の効き目（T-806）を外して見る
const bareShow = (D, seed) => withChoices(toShow(D, seed), null, null);
const toShow = (D, seed) => walk(D.engine, D.engine.create({ seed }), { stop: (s) => s.phase === 'show' });

// 目標がとても低い（更迭されない）エンジン
function easyEngine() {
  const D = loadEngine();
  Object.assign(D.config.producer, { targetStart: 0, targetStep: 0, targetFollow: 0 });
  return D;
}

test('(歩き) シード1〜50：先頭の操作だけで、例外も行き止まりもなく終わりまで進む。phase は9つだけで、view はどこでも作れる', () => {
  const E = Dopa.engine;
  for (let seed = 1; seed <= 50; seed += 1) {
    const seen = new Set();
    const end = walk(E, E.create({ seed }), {
      see: (s, r) => {
        seen.add(s.phase);
        const before = JSON.stringify(s);
        const v = E.view(s);
        assert.equal(v.phase, s.phase);
        for (const k of ['show', 'result', 'ending']) assert.equal(!!v[k], k === s.phase, `シード ${seed} の ${s.phase} の view.${k}`);
        assert.equal(JSON.stringify(s), before, 'view は state を書き換えない');
        for (const e of r.events) if (e.type === 'eventOpened') assert.ok(DRAWS.concat('show').includes(e.key));
      },
    });
    seen.add(end.phase);
    assert.deepEqual([...seen], PHASES, `シード ${seed}`);
    assert.ok(end.finished && end.phase === 'ending' && end.history.length === end.year, `シード ${seed}`);
    assert.deepEqual([...E.actions(end)], []);
  }
});

test('(歩き) 更迭されなければ何年でも続く：シード1〜8を20年。state は JSON の素の値だけで、年の始めの保存から続けても同じ', () => {
  const D = easyEngine();
  const E = D.engine;
  for (let seed = 1; seed <= 8; seed += 1) {
    const s = walk(E, E.create({ seed }), { stop: (x) => x.year === 20 && x.phase === 'year' });
    assert.deepEqual(plain(s.history.map((h) => h.year)), Array.from({ length: 19 }, (_, i) => i + 1));
    assert.equal(JSON.stringify(plain(s)), JSON.stringify(s));
    const again = D.save.resume(D.save.toRun(s));
    assert.ok(again, '続きを読める');
    assert.equal(again.rng, s.rng, 'resume は乱数を進めない');
    const stop = (x) => x.phase === 'result';
    assert.equal(JSON.stringify(walk(E, again, { stop })), JSON.stringify(walk(E, s, { stop })));
    // 勇退も選べる
    const end = walk(E, E.apply(walk(E, s, { stop }), { type: 'retire' }).state);
    assert.deepEqual([end.phase, end.ending.reason, end.finished], ['ending', 'retired', true]);
  }
});

test('(8組) 歌手ガチャで決まるまで空で、決まった8組は重ならず、朱組・銀組が交互。そのまま歌う順で、本番まで変わらない', () => {
  const E = easyEngine().engine;
  const lineups = new Set();
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 4; year += 1) {
      assert.deepEqual([s.phase, s.day, s.cast.length, E.view(s).singers.filter((x) => x.cast).length], ['year', 0, 0, 0]);
      s = walk(E, s, { stop: (x) => x.phase === 'stage', see: (x) => assert.ok(x.phase === 'cast' || !x.cast.length) });
      const cast = plain(s.cast);
      assert.equal(cast.length, 8);
      assert.equal(new Set(cast.map((c) => c.id)).size, 8);
      assert.ok(cast.every((c) => s.singers.some((x) => x.id === c.id)), '顔ぶれにいる歌手だけ');
      assert.deepEqual(cast.map((c) => c.team), cast.map((c, i) => TEAMS[i % 2]));
      assert.deepEqual(plain(E.view(s).singers.filter((x) => x.cast).map((x) => x.id)).sort(), cast.map((c) => c.id).sort());
      lineups.add(cast.map((c) => c.id).join());
      s = walk(E, s, { stop: (x) => x.phase === 'result' });
      assert.deepEqual(plain(s.cast), cast);
      assert.deepEqual(plain(s.show.results.map((x) => ({ id: x.singerId, team: x.team }))), cast);
      s = step(E, s).state;
    }
  }
  assert.ok(lineups.size > 40, `48年でちがう組み合わせが ${lineups.size}`);
});

test('(年の始め) 空気・企画ルーレットの並び・夏フェス1位は、同じシードなら同じで、本筋の乱数（state.rng）を進めない', () => {
  for (const seed of [1, 7, 90210]) {
    const s = Dopa.engine.create({ seed });
    assert.equal(JSON.stringify(Dopa.engine.create({ seed })), JSON.stringify(s));
    const rng = Dopa.rng.create(seed);
    Dopa.singers.createRoster(rng, {});
    assert.equal(s.rng, rng.save());
  }
});

test('(保存) 前の版（v 1）の続きと、壊れた続き（出場者がもういる・歌手の id・企画・空気）は読まない（null）。例外を投げない', () => {
  const run = plain(Dopa.save.toRun(Dopa.engine.create({ seed: 4 })));
  assert.equal(run.v, 2);
  assert.ok(Dopa.save.resume(run));
  const bad = {
    '版1': (x) => (x.v = 1),
    '出場者がもういる': (x) => x.cast.push({ id: x.singers[0].id, team: 'shu' }),
    '歌手の id がない': (x) => delete x.singers[40].id,
    '歌手の id が重なる': (x) => (x.singers[41].id = x.singers[40].id),
    '企画が数': (x) => (x.choices.theme = 3),
    '空気がない': (x) => delete x.air.key,
  };
  for (const [name, breakIt] of Object.entries(bad)) {
    const x = plain(run);
    breakIt(x);
    assert.equal(Dopa.save.resume(x), null, name);
  }
});

test('(発表) 出場歌手の発表は、11月20日の年表の1行だけ（主な話）。画面は開かない', () => {
  for (const seed of [1, 2, 3]) {
    const rows = toShow(Dopa, seed).feed.filter((x) => x.text.includes('出場歌手'));
    assert.deepEqual(plain(rows.map((x) => [x.dateLabel, x.text, x.major])), [['11月20日', '出場歌手8組を発表した', true]]);
  }
});

// つなぎ口を差しかえた本番の、組ごとの点（自局の数字）
const pointsOf = (D, s) => {
  const out = [];
  walk(D.engine, s, { stop: (x) => x.phase === 'result', see: (x, r) => r.events.forEach((e) => e.type === 'performed' && out.push(e)) });
  return out;
};

test('(つなぎ口) 1組ごと actBoost：(singer, i, n) を受け、その組の時間の点だけに、係数を掛けずに足す。performed.boost と view の slots[].boost に出る', () => {
  const D = loadEngine();
  const s = bareShow(D, 5);
  D.show.actBoost = () => () => 0; // 本物の上乗せ（T-805）は lineup-t805.test.mjs が見る。ここは、つなぎ口だけ
  const base = pointsOf(D, s);
  const calls = [];
  D.show.actBoost = (state, forecast) => (singer, i, n) => {
    calls.push([singer.id, i, n, !!forecast]);
    return i === 3 ? 4 : 0;
  };
  const got = pointsOf(D, s);
  got.forEach((p, i) => {
    assert.equal(p.boost, i === 3 ? 4 : 0);
    p.curve.forEach((x, k) => assert.ok(Math.abs(x.us - base[i].curve[k].us - (i === 3 ? 4 : 0)) < 0.11, `${i + 1}組目 ${x.minute}`));
  });
  assert.ok(calls.length && calls.every(([id, i, n, forecast]) => s.order[i] === id && n === 8 && !forecast), '歌う順の位置と組の数を渡し、本番では見込みの数を使わない');
  assert.deepEqual(plain(D.engine.view(s).show.slots.map((x) => x.boost)), [0, 0, 0, 4, 0, 0, 0, 0]);
  calls.length = 0;
  D.show.expectedAvg(s);
  assert.ok(calls.length && calls.every((x) => x[3]), '本番の前の見込みでは forecast が true');
});

test('(つなぎ口) 番組全体 programItems：inside は係数の前（gens があればその世代だけ）、ほかは係数のあと。inside でない項目は、効き目の文に1つずつ出る', () => {
  const D = loadEngine();
  D.config.show.shortfall.strength = 1.4; // 係数の式は残してある（T-805 から config では 0 で、いつも 1）。効く値を入れて、
  // 係数が効いている（1 でも下限でもない）8組で見る
  const s = Array.from({ length: 20 }, (_, i) => bareShow(D, i + 1)).find((x) => D.show.shortfallFactor(x) > 0.6 && D.show.shortfallFactor(x) < 0.9);
  const k = D.show.shortfallFactor(s);
  const base = pointsOf(D, s);
  const w = D.config.show.generationWeights;
  const check = (items, want) => {
    D.show.programItems = () => items;
    pointsOf(D, s).forEach((p, i) => p.curve.forEach((x, j) => assert.ok(Math.abs(x.us - base[i].curve[j].us - want) < 0.11, `${JSON.stringify(items)}：${x.us} と ${base[i].curve[j].us} の差は ${want} のはず`)));
  };
  check([{ kind: 'air', value: 3 }], 3);
  check([{ kind: 'air', value: 3 }, { kind: 'repeat', value: -1 }], 2);
  check([{ kind: 'rule', value: 3, inside: true }], 3 * k);
  check([{ kind: 'rule', value: 6, inside: true, gens: ['g60', 'g70'] }], 6 * (w.g60 + w.g70) * k);
  D.show.programItems = () => [{ kind: 'air', value: 3 }, { kind: 'rule', value: 6, inside: true }, { kind: 'repeat', value: -1 }];
  assert.deepEqual(plain(D.show.extraItems(s).map((x) => [x.kind, x.value])), [['air', 3], ['repeat', -1]]);
  assert.deepEqual(plain(D.show.start(plain(s)).extras), [{ kind: 'air', id: null }, { kind: 'repeat', id: null }]);
});

test('(裏番組) 区切りAでは config の drain がどれも 0 で、効き目の文にも出ない。drain を戻すと、数字が下がり文も出る（式は残っている）', () => {
  assert.deepEqual(plain(Dopa.config.show.rivals.map((r) => r.ura.drain)), [0, 0, 0]);
  const D = loadEngine();
  for (const r of D.config.show.rivals) r.ura.drain = 5;
  // 1組ごとの上乗せ（T-805 からどの組にもある）は止める：r3 は「上乗せのある歌手の時間は取られない」ので、あると取っていかない
  const none = loadEngine();
  for (const X of [D, none]) X.show.actBoost = () => () => 0;
  const ura = (list) => plain(list).filter((x) => x.kind !== 'ability'); // 番組全体に効く能力（T-805）は、ほかの項目
  let seen = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = bareShow(Dopa, seed);
    assert.deepEqual(ura(Dopa.show.extraItems(s)), []);
    const { key, text } = Dopa.plan.rivalOf(s);
    if (key) assert.equal(text, '', '取っていく分の文を出さない');
    const on = bareShow(D, seed);
    assert.deepEqual(ura(D.show.extraItems(on)).map((x) => x.kind), key ? ['ura'] : []);
    if (!key) continue;
    seen += 1;
    const us = (list) => list.flatMap((p) => p.curve.map((x) => x.us));
    const [off, low] = [us(pointsOf(none, s)), us(pointsOf(D, on))];
    assert.ok(low.every((v, i) => v <= off[i]) && low.some((v, i) => v < off[i]), `シード ${seed}`);
  }
  assert.ok(seen >= 3, '目玉のある年を見ている');
});

// ---------------------------------------------------------------------------
// (消した) なくなった仕組みが残っていない（T-802b の完了条件4）
// ---------------------------------------------------------------------------

test('(消した) src/engine/ のどのファイルにも、お金・出演交渉・節約の場面の言葉と、その API・config の名前がない（コメントも）。読み込む一覧とファイルが1対1', () => {
  const files = readdirSync(ENGINE_DIR).filter((f) => f.endsWith('.js')).sort();
  assert.deepEqual(engineFiles().map((f) => f.slice(ENGINE_DIR.length + 1)).sort(), files);
  assert.equal(files.length, 16); // T-805 で lineup.js、T-806 で draws.js を足した
  const words = /予算|ギャラ|声がけ|打診|ケチ進行|予備費|借入|育成|\btrain/;
  const names = /Dopa\.(money|binds|booking|casting|cards|season|forecast|reasons)\b|config\.(money|budgetMeeting|sponsor|binds|booking|offer|stage|cut|recommend|season|randomEvents|newsKinds)\b/;
  for (const f of files) {
    readFileSync(`${ENGINE_DIR}/${f}`, 'utf8').split('\n').forEach((line, i) => assert.ok(!words.test(line) && !names.test(line), `${f}:${i + 1} ${line.trim()}`));
  }
  for (const k of ['money', 'binds', 'booking', 'casting', 'cards', 'season', 'forecast', 'reasons']) assert.equal(Dopa[k], undefined, k);
  for (const k of ['budgetMeeting', 'sponsor', 'booking', 'offer', 'stage', 'cut', 'recommend', 'season']) assert.equal(Dopa.config[k], undefined, `config.${k}`);
});

test('(消した) state のキーは決まったものだけで、どの局面でも同じ（お金・契約・交渉のキーがない）。歌手にもお金の項目がない', () => {
  const KEYS = ['v', 'game', 'seed', 'rng', 'mode', 'year', 'target', 'missStreak', 'singers', 'relations', 'nextSingerId', 'farewellHints', 'farewells', 'history', 'ending', 'finished', 'lastPlan', 'phase', 'day', 'done', 'event', 'choices', 'order', 'show', 'judged', 'feed', 'counts', 'air', 'cast', 'tickets', 'gacha', 'guest']; // 終わりの3つは T-806（13.4）
  const D = easyEngine();
  for (const [E, years] of [[Dopa.engine, 60], [D.engine, 5]]) {
    const phases = new Set();
    const see = (s) => {
      phases.add(s.phase);
      assert.deepEqual(Object.keys(s).sort(), KEYS.slice().sort(), `${s.year}年目 ${s.phase}`);
      for (const x of s.singers) for (const k of ['fee', 'feeJitter', 'contract', 'booked']) assert.ok(!(k in x), `${x.id} ${k}`);
      assert.deepEqual(Object.keys(s.choices).sort(), ['host', 'sponsor', 'stage', 'theme']);
      assert.deepEqual(Object.keys(s.gacha).sort(), ['festId', 'pity', 'seen', 'stage', 'wheel']);
    };
    see(walk(E, E.create({ seed: 3 }), { stop: (s) => s.year > years, see }));
    assert.deepEqual([...phases].filter((p) => p !== 'ending').sort(), [...DRAWS, 'result', 'show', 'year'].sort());
  }
});
