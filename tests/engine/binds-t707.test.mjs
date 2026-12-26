// スポンサーの縛りの形と指名のテスト（T-707 の1回目。企画書15.6・16.6・16.7「スポンサーの縛り」、D-065 (6)(9)(13)・D-074 (b3)(b4)、
// docs/api.md 12.5・11.5、docs/backlog.md「T-707 の完了条件」の1〜7）。期待する決まりは企画書の文から写す。どの社に何が付くか・値は仮なので config から読む。
// (1) 縛りの形　(2) 出演の要求の上限　(3) 指名の抽選　(4) 声がけ会議　(5) 演出の禁止　(6) 翌年の予算は減らない　(7) お金の行の歌手の id　(8) 純粋・乱数　(9) 保存
// (10) 宿題 H-074 (1)：同じ歩みの中の引退宣言と活動自粛
// 縛りを破ったときのその場の判定（撤退と予算の差し引き）と守り方は breaks-t707.test.mjs。結果で判定する条件をなくしたことは result.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { withSpins, draftOf, unpick, pickAt, closeBooking } = require('../helpers/booking.js');
const { noRules, withPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const M6 = require('./fixtures/m6-save.json');
const T706 = require('./fixtures/t706-save.json'); // T-706 の版（23683ec）で書いた保存（binds なし。seed 2 の1年目・balanced の3年目の始めと、seed 1・popular で条件を落とした年の次の年の始め）

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10 + 1e-6) / 10 + 0;
const SP = config.sponsor;
const VISIBLE = SP.options.filter((x) => !x.spare);
const NOMINATING = VISIBLE.filter((x) => x.binds.some((b) => b.key === 'nominate')).map((x) => x.id);
const SLOTS = config.booking.slots.map((x) => x.key);
const d = (month, day) => Dopa.calendar.dayIndex({ month, day });
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const tierOf = (x) => Dopa.singers.tierOf(x.appearances);

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
// 勝手に起きるもの（ニュース・急な話・トラブル・引退宣言・活動自粛）を止めたエンジン
function quiet(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 0, min: 0, max: 0, dayCap: 0 });
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
}
const QUIET = engineWith(quiet);

function step(E, s, a) {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)} ${JSON.stringify(r.events[0])}`);
  return r;
}
function run(E, state, stop, pick = (s, acts) => acts[0]) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) s = step(E, s, pick(s, E.actions(s))).state;
  assert.ok(stop(s), `着かない（${s.phase} ${s.year}年目）`);
  return s;
}
const toPhase = (E, s, phase) => run(E, s, (x) => x.phase === phase);
// スポンサー営業で、この会社だけを選ぶ
function choose(E, s, ids) {
  let x = s;
  for (const o of E.view(x).sponsor.options) if (o.picked && !ids.includes(o.id)) x = step(E, x, { type: 'toggleSponsor', sponsor: o.id }).state;
  for (const id of ids) if (!E.view(x).sponsor.options.find((o) => o.id === id).picked) x = step(E, x, { type: 'toggleSponsor', sponsor: id }).state;
  return x;
}
// この会社と契約して、スポンサー営業を閉じたところ
const contract = (D, seed, ids) => step(D.engine, choose(D.engine, toPhase(D.engine, D.engine.create({ seed }), 'sponsor'), ids), { type: 'proceed' }).state;
const optionOf = (E, s, id) => E.view(s).sponsor.options.find((o) => o.id === id);
const slotOf = (E, s, key) => E.view(s).booking.slots.find((x) => x.key === key);

// ---------------------------------------------------------------------------
// (1) 縛りの形（企画書16.7「縛りは3種類」・15.6「協賛が大きいほどきつい」）
// ---------------------------------------------------------------------------

test('(1) 縛りは3種類（指名・出演の要求・演出の禁止）で、どれもどこかの会社に付いている。トリ・大トリを求める指名は、協賛のいちばん大きい会社だけ。急ぎの代わりは縛りなし', () => {
  const all = SP.options.flatMap((x) => x.binds.map((b) => ({ id: x.id, ...b })));
  assert.deepEqual([...new Set(all.map((b) => b.key))].sort(), ['castCount', 'nominate', 'stageBan']);
  const top = VISIBLE.reduce((a, x) => (x.add > a.add ? x : a));
  assert.deepEqual(all.filter((b) => b.key === 'nominate' && b.slots).map((b) => [b.id, plain(b.slots)]), [[top.id, ['tori', 'ootori']]]);
  assert.deepEqual(SP.options.filter((x) => x.spare).map((x) => x.binds.length), [0]);
  // 協賛の大きい順に並べると、縛りの数は減ることはあっても増えない
  const counts = VISIBLE.slice().sort((a, b) => b.add - a.add).map((x) => x.binds.length);
  counts.forEach((n, i) => assert.ok(i === 0 || n <= counts[i - 1], counts.join()));
  assert.ok(!('missPenaltyRate' in SP) && SP.options.every((x) => !('condition' in x)));
});

test('(1) スポンサー営業の画面：協賛と縛りの文、指名の歌手と枠が、契約の前に全社ぶん見える', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = toPhase(U, U.create({ seed }), 'sponsor');
    for (const o of VISIBLE) {
      const v = plain(optionOf(U, s, o.id));
      assert.deepEqual(v.binds.map((b) => b.key), o.binds.map((b) => b.key));
      const texts = o.binds.map((b) => {
        if (b.key === 'castCount') return `${b.label}を${b.value}組以上`;
        if (b.key === 'stageBan') return `${config.stage.options.find((x) => x.id === b.stage).name}は使わない`;
        const name = singerOf(s, v.nominee.singerId).name;
        return v.nominee.slot ? `${name}を${config.booking.slots.find((x) => x.key === v.nominee.slot).label}に声がけ` : `${name}に声がけ（枠は自由）`;
      });
      assert.deepEqual(v.binds.map((b) => b.text), texts);
      assert.equal(v.nominee !== null, NOMINATING.includes(o.id));
      assert.equal(v.condition, texts.join('・'));
    }
  }
});

// ---------------------------------------------------------------------------
// (2) 出演の要求の上限（docs/api.md 11.5「castCount の値の上限」）
// ---------------------------------------------------------------------------

test('(2) 出演の要求は、いまの顔ぶれで当てはまる歌手の人数 − 1 まで下がる。0 以下になる年は、その縛りを付けない（文にも出ない）', () => {
  const D = QUIET;
  const E = D.engine;
  for (const [id, away, make] of [
    ['s4', (x) => (x.genre = 'y00'), (x) => (x.genre = 'enka')],
    ['s3', (x) => (x.appearances = 3), (x) => (x.appearances = 0)],
  ]) {
    const want = SP.options.find((x) => x.id === id).binds.find((b) => b.key === 'castCount');
    for (let n = 0; n <= want.value + 3; n += 1) {
      const s = run(E, E.create({ seed: 5 }), (x) => x.done.includes('plan') && x.phase === 'year');
      s.singers.forEach(away);
      s.singers.slice(0, n).forEach(make);
      const o = plain(optionOf(E, toPhase(E, s, 'sponsor'), id));
      const value = Math.min(want.value, n - 1);
      assert.deepEqual(o.binds, value > 0 ? [{ key: 'castCount', text: `${want.label}を${value}組以上` }] : [], `${id} ${n}人`);
      if (value <= 0) assert.equal(o.condition, 'なし');
    }
  }
});

// ---------------------------------------------------------------------------
// (3) 指名の抽選（企画書15.6。D-065 (13)）
// ---------------------------------------------------------------------------

test('(3) 指名の歌手は業種に合いそうな歌手から決まる。同じ人を2社に出さず、枠が付くのは協賛のいちばん大きい会社だけ（トリと大トリの両方が出る）。1〜3年目', () => {
  const slots = {};
  const who = {};
  let years = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = U.create({ seed });
    let counted = 0; // もう数えた年（スポンサーを選び直しているあいだは数えない）
    while (s.phase !== 'ending' && s.year <= 3) {
      if (s.phase === 'sponsor' && counted < s.year) {
        counted = s.year;
        years += 1;
        const got = NOMINATING.map((id) => ({ id, n: optionOf(U, s, id).nominee }));
        assert.equal(new Set(got.map((x) => x.n.singerId)).size, got.length, `seed ${seed} ${s.year}年目：同じ人が2社に出た`);
        for (const { id, n } of got) {
          const x = singerOf(s, n.singerId);
          const sp = SP.options.find((o) => o.id === id);
          const fit = SP.industryFit[sp.industry];
          assert.ok(fit.genres.includes(x.genre) || fit.tiers.includes(tierOf(x)), `seed ${seed} ${id} ${x.genre}`);
          const allowed = sp.binds.find((b) => b.key === 'nominate').slots;
          assert.ok(allowed ? allowed.includes(n.slot) : n.slot === null);
          slots[n.slot] = (slots[n.slot] || 0) + 1;
          (who[id] = who[id] || new Set()).add(n.singerId);
        }
      }
      s = step(U, s, s.phase === 'result' ? U.actions(s)[0] : Dopa.sim.decide(s, 'popular')).state;
    }
  }
  assert.ok(years > 300 && slots.tori > years * 0.35 && slots.ootori > years * 0.35, JSON.stringify({ years, slots }));
  for (const id of NOMINATING) assert.ok(who[id].size >= 5, `${id} ${who[id].size}`);
});

test('(3) 合う歌手や枠が重なる会社どうしでも、同じ人・同じ枠を2社に出さない（全社がトリか大トリを求め、同じ業種の合い方をする config で）', () => {
  const D = engineWith((c) => {
    noRules(c); // 大トリ一本勝負の年は、大トリを指名に選ばない（T-721。spring-rows・plan-t721.test.mjs）
    c.sponsor.options.forEach((x) => (x.binds = x.spare ? [] : [{ key: 'nominate', slots: ['tori', 'ootori'] }]));
    for (const k of Object.keys(c.sponsor.industryFit)) c.sponsor.industryFit[k] = { genres: ['enka', 'kayo'], tiers: [] };
  });
  for (let seed = 1; seed <= 60; seed += 1) {
    const rows = plain(toPhase(D.engine, D.engine.create({ seed }), 'sponsor').binds);
    assert.equal(rows.length, VISIBLE.length);
    assert.equal(new Set(rows.map((b) => b.singerId)).size, rows.length, `seed ${seed}`);
    assert.deepEqual(rows.map((b) => b.slot).filter(Boolean).sort(), ['ootori', 'tori'], '枠が尽きたら、枠を問わない指名になる');
  }
});

test('(3) ギャラが高い人・安定度が低い人ほど指名されやすい（使うと損もある）。合う歌手がいなければ全員から選ぶ', () => {
  const x = { fee: 0.5, stability: 60 };
  assert.ok(Dopa.binds.weightOf({ ...x, fee: 0.9 }) > Dopa.binds.weightOf(x));
  assert.ok(Dopa.binds.weightOf({ ...x, stability: 30 }) > Dopa.binds.weightOf(x));
  // 候補の平均より、指名された人の平均のほうが、重みが高い（1000シードの1年目）
  let picked = 0;
  let base = 0;
  const s = toPhase(U, U.create({ seed: 1 }), 'sponsor');
  const pool = s.singers.filter((y) => Dopa.binds.fitsIndustry(y, SP.options.find((o) => o.id === 's2').industry));
  for (let seed = 1; seed <= 1000; seed += 1) {
    const b = Dopa.binds.draw(Object.assign({}, s, { seed })).find((y) => y.sponsorId === 's2' && y.key === 'nominate');
    picked += Dopa.binds.weightOf(singerOf(s, b.singerId));
    base += pool.reduce((a, y) => a + Dopa.binds.weightOf(y), 0) / pool.length;
  }
  assert.ok(picked > base * 1.02, `${picked / 1000} ${base / 1000}`);
  const none = plain(s);
  none.singers.forEach((y) => Object.assign(y, { genre: 'kayo', appearances: 3 }));
  assert.ok(singerOf(none, Dopa.binds.draw(none).find((y) => y.sponsorId === 's2').singerId));
});

test('(3) 指名の歌手は少し損（企画書15.6「使うと損もある」）：指名のあるスポンサーと契約した1年目は、指名だけを外した同じ年より、曲順までの視聴率の見込みが平均で低い（balanced）', () => {
  const D = QUIET;
  const E = D.engine;
  const end = (s) => {
    let x = s;
    while (x.phase !== 'show') {
      const a = D.sim.decide(x, 'balanced');
      if (x.phase === 'order' && a.type === 'proceed') break;
      x = step(E, x, a).state;
    }
    return D.show.expectedAvg(x);
  };
  for (const id of NOMINATING) {
    let sum = 0;
    const n = 150;
    for (let seed = 1; seed <= n; seed += 1) {
      const s = toPhase(E, contract(D, seed, [id, 's4']), 'booking');
      const free = plain(s);
      free.binds = free.binds.filter((b) => b.key !== 'nominate');
      free.booking = plain(D.booking.open(free, true));
      sum += end(s) - end(free);
    }
    assert.ok(sum / n < 0, `${id} ${sum / n}`);
  }
});

test('(3) 声がけで選べない歌手（去年の約束を破られた人）は指名しない＝守れない指名を出さない（企画書15.6「プレイヤーのせいでないとき」）', () => {
  const s = toPhase(U, U.create({ seed: 1 }), 'sponsor');
  const id = Dopa.binds.nomineeOf(s, 's1').singerId;
  const x = Object.assign(plain(s), { grudges: [{ singerId: id, year: s.year - 1 }] });
  assert.notEqual(Dopa.binds.draw(x).find((b) => b.sponsorId === 's1' && b.key === 'nominate').singerId, id);
});

test('(3) 契約しなかった会社の指名は消える。不祥事で撤退した会社の縛りも、その場で消える', () => {
  const D = QUIET;
  const E = D.engine;
  const s = contract(D, 3, ['s2']);
  assert.deepEqual([...new Set(s.binds.map((b) => b.sponsorId))], ['s2']);
  assert.deepEqual(plain(E.view(s).singers.filter((x) => x.nominatedBy).map((x) => x.nominatedBy)), ['s2']);
  assert.deepEqual(plain(contract(D, 3, []).binds), []);
  const news = Object.assign(plain(s), { phase: 'news', event: { key: 'news', day: s.day, random: true }, news: { kind: 'scandal', sponsorId: 's2', delta: -4, searched: false, found: null, replacementId: null } });
  const after = step(E, news, { type: 'proceed' }).state;
  assert.deepEqual([plain(after.binds), E.view(after).singers.filter((x) => x.nominatedBy).length], [[], 0]);
  assert.deepEqual(plain(D.binds.nominations(after)), []);
});

// ---------------------------------------------------------------------------
// (4) 声がけ会議（企画書16.6「この歌手をこの枠に声がけしろ」。docs/api.md 12.5「おすすめより先」）
// ---------------------------------------------------------------------------

test('(4) 声がけ会議を開くと、契約した会社の指名の歌手が、求められた枠に入っている（枠を問わない指名もどこかの枠に）。だれの指名かが見える（枠にも札にも）。おすすめ（recommended）と同じで、払える', () => {
  const E = QUIET.engine;
  const reached = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    const ids = [['s1', 's2'], ['s1', 's4'], ['s2', 's3']][seed % 3];
    const signed = contract(QUIET, seed, ids);
    const want = ids.filter((id) => NOMINATING.includes(id)).map((id) => ({ id, ...QUIET.binds.nomineeOf(signed, id) }));
    const s = toPhase(E, signed, 'booking');
    const v = E.view(s).booking;
    for (const w of want) {
      const at = v.slots.filter((x) => x.singerId === w.singerId);
      assert.equal(at.length, 1, `seed ${seed} ${w.id}`);
      assert.equal(at[0].nominatedBy, w.id);
      assert.equal(v.rows.flatMap((r) => r.cards).find((c) => c.singerId === w.singerId).nominatedBy, w.id);
      if (w.slot) assert.equal(at[0].key, w.slot);
      reached.add(at[0].key);
    }
    assert.equal(v.slots.filter((x) => x.nominatedBy).length, want.length);
    assert.deepEqual(plain(v.recommended.picks), Object.fromEntries(s.booking.rows.filter((r) => r.picks.length).map((r) => [r.key, plain(r.picks)])));
    assert.equal(v.recommended.reason, config.booking.texts.recommendNominee);
    assert.equal(new Set(Object.values(draftOf(E, s))).size, 6, '1人は1つの枠');
    assert.ok(v.leftAfter >= 0, `seed ${seed}：${v.leftAfter}`);
    assert.deepEqual(plain(E.actions(s)[0]), { type: 'proceed' });
    // 指名の歌手を外す・動かすのは自由（何が起きるかは breaks-t707.test.mjs）
    const { key, singerId } = v.slots.find((x) => x.nominatedBy);
    assert.notEqual(slotOf(E, unpick(E, s, [singerId]), key).singerId, singerId);
  }
  // T-708：枠を問わない指名が入る枠の先頭は config.sponsor.nominate.place から読む（中締め → はじめの2組目）
  assert.ok(['tori', 'ootori', SP.nominate.place[0], 'feature'].every((k) => reached.has(k)), [...reached].join());
});

test('(4) 指名の表（契約した社 → 歌手 → 枠）は nominations の1か所：枠がぶつからず、テーマに合う人はイベント枠、ほかは config の順の空いている枠', () => {
  const s = toPhase(QUIET.engine, contract(QUIET, 2, ['s1', 's2']), 'booking');
  const theme = config.plan.themes.find((t) => t.id === s.choices.theme);
  const [a, b, c] = s.singers.filter((x) => Dopa.singers.themeFit(x, theme)).map((x) => x.id);
  const no = s.singers.filter((x) => !Dopa.singers.themeFit(x, theme)).map((x) => x.id);
  const at = (rows) => plain(Dopa.binds.nominations(Object.assign({}, s, { binds: rows.map(([sponsorId, singerId, slot]) => ({ sponsorId, key: 'nominate', singerId, slot })) }))).map((x) => [x.sponsorId, x.singerId, x.slot, x.place]);
  const place = SP.nominate.place;
  assert.deepEqual(place.slice().sort(), SLOTS.slice().sort(), 'どの枠も1回ずつ');
  assert.deepEqual(at([['s1', a, 'tori'], ['s2', b, null]]), [['s1', a, 'tori', 'tori'], ['s2', b, null, 'feature']]);
  assert.deepEqual(at([['s1', a, null], ['s2', b, null]]), [['s1', a, null, 'feature'], ['s2', b, null, place[0]]]);
  assert.deepEqual(at([['s1', no[0], null], ['s2', no[1], place[0]]]), [['s1', no[0], null, place[1]], ['s2', no[1], place[0], place[0]]]);
  assert.deepEqual(at([['s3', c, null]]), [], '契約していない会社の分は出ない');
});

test('(4) 指名の歌手が高くて使える額（booking.share）と予算の残りに収まらなくても、指名は入れ、ほかの枠は空ける。スポンサーのない年は見送る', () => {
  const D = engineWith((c) => {
    quiet(c);
    c.booking.share = 0.001;
  });
  // T-716（企画書16.8）：使える額に収まる人がいない行は、いちばん安い人が予算の残りに収まればその人になるので、残りもなくしてから開く
  const broke = (ids) => {
    const x = plain(contract(D, 4, ids));
    x.money.meeting = r1(x.money.meeting - D.engine.view(x).budget.left);
    return toPhase(D.engine, x, 'booking');
  };
  const s = broke(['s1', 's2']);
  assert.equal(Object.keys(draftOf(D.engine, s)).length, 2);
  assert.deepEqual(plain(D.engine.view(s).booking.slots.filter((x) => x.singerId).map((x) => x.nominatedBy)).sort(), ['s1', 's2']);
  const none = broke([]);
  assert.deepEqual(draftOf(D.engine, none), {});
  assert.equal(D.engine.view(none).booking.recommended.reason, config.booking.texts.recommendNone);
});

// ---------------------------------------------------------------------------
// (5) 演出の禁止（企画書15.6「その演出は選べない（理由を出す）。破りようのない縛り」）
// ---------------------------------------------------------------------------

test('(5) 禁止の演出は選べない（理由が出る・操作に出ない・断られる・おすすめに入らない・AI も選ばず、ほかの演出は選べる）。撤退すれば選べる', () => {
  const E = QUIET.engine;
  const [sp, stage] = SP.options.flatMap((x) => x.binds.filter((b) => b.key === 'stageBan').map((b) => [x, b.stage]))[0];
  let bought = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = toPhase(E, contract(QUIET, seed, [sp.id]), 'stage');
    s.money.meeting = r1(s.money.meeting + 20); // どれも買える残り
    const v = E.view(s).stage;
    for (const o of v.options) assert.deepEqual([o.banned, o.canPick, o.banReason], o.id === stage ? [true, false, `${sp.name}との約束で使えない`] : [false, true, null], o.id);
    assert.ok(!E.actions(s).some((a) => a.stage === stage));
    assert.equal(E.apply(s, { type: 'toggleStage', stage }).events[0].type, 'rejected');
    assert.ok(!s.draft.stage.includes(stage) && !v.recommended.ids.includes(stage));
    for (const policy of ['balanced', 'popular']) {
      const x = run(E, s, (y) => y.phase !== 'stage', (y) => QUIET.sim.decide(y, policy));
      assert.ok(!x.choices.stage.includes(stage));
      bought += x.choices.stage.length;
    }
    const free = Object.assign(plain(s), { binds: [] });
    assert.ok(E.view(free).stage.options.every((o) => !o.banned && o.canPick));
  }
  assert.ok(bought >= 12 * 2 * 2, `ほかの演出 ${bought}`);
});

// ---------------------------------------------------------------------------
// (6) 罰
// ---------------------------------------------------------------------------

test('(6) 縛りを破った罰はその年のうち（撤退と協賛の差し引き）だけで、翌年の予算は減らない（前借りの分だけ。企画書15.6）', () => {
  const E = QUIET.engine;
  let s = toPhase(E, contract(QUIET, 6, ['s1', 's4']), 'booking');
  s = unpick(E, s);
  const left = E.view(s).budget.left;
  s = step(E, s, { type: 'proceed' }).state;
  assert.deepEqual([E.view(s).budget.left, plain(s.choices.sponsors)], [r1(left - SP.options.find((x) => x.id === 's1').add), ['s4']]);
  const end = run(E, s, (x) => x.phase === 'result');
  assert.ok(end.broken.some((b) => b.sponsorId === 's1') && !end.choices.sponsors.includes('s1'));
  assert.equal(E.view(end).result.nextBudgetPenalty, r1(end.borrow));
});

// ---------------------------------------------------------------------------
// (7) お金の行の歌手の id
// ---------------------------------------------------------------------------

test('(7) budget.lines と結果の spending：歌手ごとの行（声がけ料・残り・出演料・調整費・違約金・特別なセット）だけに singerId が付き、見出しの名前と同じ人', () => {
  const KEYS = ['singer', 'booking', 'bookingRest', 'adjust', 'bookingPenalty', 'farewellStage'];
  const seen = new Set();
  const check = (s, lines) => {
    for (const x of lines) {
      assert.equal('singerId' in x, KEYS.includes(x.key), x.key);
      if (!x.singerId) continue;
      seen.add(x.key);
      assert.ok(x.label.includes(singerOf(s, x.singerId).name), x.label);
    }
  };
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = U.create({ seed });
    let released = false;
    while (s.phase !== 'ending' && s.year <= 3) {
      if (s.phase === 'result') check(s, U.view(s).result.spending);
      check(s, U.view(s).budget.lines);
      const acts = U.actions(s);
      let a = Dopa.sim.decide(s, 'balanced');
      const special = acts.find((x) => x.type === 'offerFarewellStage') || (!released && seed % 2 === 0 && acts.find((x) => x.type === 'releaseBooking'));
      if (special) a = special;
      if (a.type === 'releaseBooking') released = true;
      if (s.phase === 'year') released = false;
      s = step(U, s, a).state;
    }
  }
  assert.deepEqual([...seen].sort(), KEYS.slice().sort());
});

// ---------------------------------------------------------------------------
// (8) 純粋・乱数
// ---------------------------------------------------------------------------

test('(8) 本筋の乱数を引かない：指名の抽選の重み・別の流れの名前を変えても、スポンサーなしで歩いた1年は同じ state。同じシードなら同じ指名、年が変われば変わる', () => {
  const noSponsor = (s, acts) => (s.phase === 'sponsor' && s.draft.sponsors.length ? { type: 'toggleSponsor', sponsor: s.draft.sponsors[0] } : acts[0]);
  const X = engineWith((c) => {
    c.sponsor.nominate.stream = 'other';
    c.sponsor.nominate.weights = { fee: 0, instability: 1 };
  }).engine;
  let differ = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const at = (E) => run(E, E.create({ seed }), (s) => s.phase === 'sponsor');
    const [a, b] = [at(U), at(X)];
    assert.equal(a.rng, b.rng);
    assert.deepEqual(plain(at(U).binds), plain(a.binds));
    if (JSON.stringify(a.binds) !== JSON.stringify(b.binds)) differ += 1;
    const end = (E) => run(E, E.create({ seed }), (s) => s.phase === 'result', noSponsor);
    assert.deepEqual(plain(end(X)), plain(end(U)), `seed ${seed}`);
  }
  assert.ok(differ >= 4, `${differ}`);
  const s = toPhase(U, U.create({ seed: 1 }), 'sponsor');
  const names = new Set();
  for (let year = 1; year <= 12; year += 1) names.add(Dopa.binds.draw(Object.assign({}, s, { year })).find((x) => x.key === 'nominate').singerId);
  assert.ok(names.size >= 3);
});

test('(8) 指名を引く関数・view・actions は state を書き換えない。渡した state は apply のあとも同じ', () => {
  const s = toPhase(U, U.create({ seed: 9 }), 'sponsor');
  const json = JSON.stringify(s);
  Dopa.binds.draw(s);
  Dopa.binds.nominations(s);
  U.view(s);
  U.actions(s);
  U.apply(s, { type: 'proceed' });
  assert.equal(JSON.stringify(s), json);
});

// ---------------------------------------------------------------------------
// (9) 保存（docs/api.md 12.6。7E4）
// ---------------------------------------------------------------------------

test('(9) M6・T-706 の形の保存（binds なし）は空で埋めて読み、ほかは変わらない。1年遊べて次の年も保存できる。条件を落とした年の差し引きは、そのまま予算会議で引く（D-065 (9)）', () => {
  let next = 0;
  for (const [name, data] of [['M6', M6], ['T-706', T706]]) {
    for (const key of Object.keys(data).filter((k) => /^(year|penalty)/.test(k))) {
      const parsed = Dopa.save.parse(data[key]);
      assert.equal(parsed.broken, false);
      assert.ok(!('binds' in parsed.run), `足場：${name} の形に binds はない`);
      const s = Dopa.save.resume(parsed.run);
      assert.ok(s, `${name} ${key}`);
      assert.deepEqual([plain(s.binds), s.v], [[], 1]);
      if (name === 'T-706') assert.deepEqual(plain(s), withPlan(Dopa, withSpins(Object.assign(plain(parsed.run), { binds: [], broken: [] }))), 'ほかは変わらない');
      for (const way of ['first', 'balanced', 'popular']) {
        const x = run(U, s, (q) => q.year > s.year || q.phase === 'ending', (q, acts) => (way === 'first' ? acts[0] : Dopa.sim.decide(q, way)));
        if (x.phase === 'ending') continue;
        assert.deepEqual(plain(x.binds), []);
        assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(x))), plain(x));
        next += 1;
      }
    }
  }
  assert.ok(next >= 8, `${next}`);
  const owed = Dopa.save.resume(Dopa.save.parse(T706.penalty).run);
  assert.ok(owed.budgetPenalty > 0 && owed.year === 2, '足場：前の版で条件を落とした年の次の年');
  const s = run(U, owed, (x) => x.done.includes('budget') && x.phase !== 'budget');
  assert.deepEqual(plain(U.view(s).budget.lines.find((x) => x.key === 'penalty')).value, -owed.budgetPenalty);
  assert.equal(s.budgetPenalty, 0);
});

test('(9) 壊れた binds は読まない', () => {
  const s = plain(U.create({ seed: 3 }));
  assert.deepEqual(s.binds, []);
  assert.ok(Dopa.save.resume(plain(s)));
  for (const bad of [null, {}, 'x', [1], ['s1'], [{ sponsorId: 1, key: 'nominate' }], [{ sponsorId: 's1' }]]) assert.equal(Dopa.save.resume(Object.assign(plain(s), { binds: bad })), null, JSON.stringify(bad));
});

// ---------------------------------------------------------------------------
// (10) 宿題 H-074 (1)（企画書16.5。D-083 (3)）
// ---------------------------------------------------------------------------

test('(10) 同じ歩みの中で、引退を宣言した歌手がそのあと活動自粛になったら、知らせは活動自粛だけ（「ラストステージになる」と「出られない」が並ばない）。その歌手は次の年の始めに引退する', () => {
  const at = (say, out) =>
    engineWith((c) => {
      quiet(c);
      Object.assign(c.growth.farewell.announce, { rate: 1, lastStageBooked: 1, from: say, to: say });
      Object.assign(c.trouble.suspension, { rate: 1, from: out, to: out });
    });
  // 声がけした1人だけに引退のうわさを立てる。その歌手だけが声がけ済み（活動自粛になるのは声がけした歌手だけ）
  const start = (D, seed) => {
    const E = D.engine;
    let s = toPhase(E, E.create({ seed }), 'booking');
    s = pickAt(E, s, { tori: draftOf(E, s).tori });
    s = closeBooking(E, s).state;
    const id = s.bookings[0].singerId;
    s.farewellHints = [id];
    return [s, id];
  };
  const events = (E, s) => {
    const out = [];
    const alerts = [];
    const x = run(E, s, (q) => q.phase === 'offer', (q, acts) => {
      const r = E.apply(q, acts[0]);
      out.push(...r.events.filter((e) => ['retireAnnounced', 'suspended'].includes(e.type)).map((e) => e.type));
      alerts.push(...r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items).filter((i) => i.alert && i.kind !== 'money').map((i) => i.text));
      return acts[0];
    });
    return { x, out, alerts };
  };
  for (let seed = 1; seed <= 5; seed += 1) {
    // 同じ月（年の進行の1歩）
    const D = at({ month: 6, day: 10 }, { month: 6, day: 20 });
    const [s, id] = start(D, seed);
    const name = singerOf(s, id).name;
    const { x, out, alerts } = events(D.engine, s);
    assert.deepEqual(out, ['suspended'], `seed ${seed}`);
    assert.equal(alerts.length, 1);
    assert.ok(alerts[0].includes(name) && alerts[0].includes('活動自粛'), alerts[0]);
    assert.ok(!x.feed.some((i) => i.text.includes('今年で引退')), '履歴にも残さない');
    assert.deepEqual([plain(x.retiring), x.suspended.length], [[], 1]);
    const v = D.engine.view(x).singers.find((q) => q.id === id);
    assert.deepEqual([v.retiring, v.lastStage, v.suspended, v.farewellHint], [false, false, true, true]);
    const next = run(D.engine, x, (q) => q.year > 1);
    assert.ok(!singerOf(next, id) && next.farewells.some((f) => f.id === id), 'うわさのとおり、次の年の始めに引退する');
    // 違う月なら、前の月に宣言が流れている（あとから消さない）
    const D2 = at({ month: 6, day: 10 }, { month: 7, day: 20 });
    const [s2] = start(D2, seed);
    const far = events(D2.engine, s2);
    assert.deepEqual(far.out, ['retireAnnounced', 'suspended']);
    assert.equal(far.x.retiring.length, 1);
  }
});
