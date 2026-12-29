// 毎年ちがう企画（T-721。企画書16.9、D-088、docs/api.md 12.10・13.7、docs/backlog.md「T-721 の完了条件」）。
// 期待する決まりは企画書の表と 12.10 の文から写す。数は仮なので、文と同じこと・そのとおり効くことを見る。
// 企画と司会の表は、T-806 で見本（docs/mock/gacha-3.html）のものになった（決め方と、1つずつの効き目は draw-t806.test.mjs）。M8 の T-802b で、企画会議で選ぶこと・出演交渉の札の数（odds・hits）・演出の代金（stagePrice）の項目は仕組みごと消した。残るのは、
// (1) 空気・裏番組の決まり方　(2) 企画と司会の決まりと文　(6) close（接戦の上乗せ）　(10) 空気に合う・去年と同じの数

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, ENGINE_DIR } = require('../helpers/engine.js');
const { withChoices, drawn } = require('../helpers/choices.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const P = config.plan;
const plain = (v) => JSON.parse(JSON.stringify(v));
const themeOf = (id) => P.themes.find((t) => t.id === id);
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
const step = (E, s, a) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
};
function run(E, s, stop) {
  let x = s;
  for (let i = 0; i < 20000 && !stop(x); i += 1) x = step(E, x, E.actions(x)[0]).state;
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}

// ---------------------------------------------------------------------------
// (1) 空気・裏番組（企画書16.9「毎年、年の始めに1つ決まる（8種ほど）」「裏番組も毎年ちがう」）
// ---------------------------------------------------------------------------

test('(1) 同じシードなら同じ年の空気。決めるのに本筋の乱数を引かず、state を書き換えない', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = U.create({ seed });
    assert.deepEqual(plain(s.air), plain(U.create({ seed }).air));
    const json = JSON.stringify(s);
    assert.deepEqual(plain(Dopa.plan.draw(s)), plain(s.air));
    U.view(s);
    assert.equal(JSON.stringify(s), json);
  }
});

test('(1) 空気：8つが8年で1回ずつ、40年続けても同じ空気が2年続かない。シードで並びが変わる。view にはいつも（4月1日から）出る', () => {
  assert.equal(P.airs.length, 8);
  const orders = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = plain(U.create({ seed }));
    const keys = [];
    for (let year = 1; year <= 40; year += 1) keys.push(Dopa.plan.draw(Object.assign(s, { year })).key);
    for (let k = 0; k < 40; k += 8) assert.equal(new Set(keys.slice(k, k + 8)).size, 8, `seed ${seed}`);
    for (let i = 1; i < 40; i += 1) assert.notEqual(keys[i], keys[i - 1], `seed ${seed} ${i + 1}年目`);
    orders.add(keys.slice(0, 8).join());
  }
  assert.ok(orders.size > 290);
  let s = U.create({ seed: 5 });
  const phases = new Set();
  while (s.phase !== 'result') {
    const v = U.view(s).air;
    const a = P.airs.find((x) => x.key === s.air.key);
    assert.deepEqual(Object.keys(v), ['key', 'label', 'text', 'rival']);
    assert.deepEqual([v.key, v.label, v.text], [a.key, a.label, a.text]);
    phases.add(s.phase);
    s = step(U, s, U.actions(s)[0]).state;
  }
  assert.deepEqual([...phases], ['year', 'plan', 'sponsor', 'host', 'cast', 'stage', 'show']);
});

test('(1) 裏番組：目玉はその年いちばん強い局（本番の他局の強さと食いちがわない）。強い局のない年だけ、半分ほどが「静かな年」。文の数は config の数（効き目を止めているあいだ＝drain が 0 は、文を出さない。D-110）', () => {
  const D = engineWith((c) => c.show.rivals.forEach((r, i) => (r.ura.drain = [1.5, 3, 1.5][i])));
  const seen = { null: 0, r1: 0, r2: 0, r3: 0 };
  let calm = 0;
  const max = Math.max(...config.show.rivalYear.levels.map((l) => l.shift));
  for (let seed = 1; seed <= 2000; seed += 1) {
    for (const year of [1, 2]) {
      const rival = D.plan.rivalOf({ seed, year });
      const off = Dopa.plan.rivalOf({ seed, year });
      assert.deepEqual([off.key, off.label], [rival.key, rival.label], '効き目を止めても、どの局か・見出しは同じ');
      const strength = Dopa.show.rivalYear(seed, year);
      const top = Math.max(...Object.values(strength));
      const strong = near(top, config.show.rivalYear.lift + max);
      seen[rival.key] += 1;
      if (!strong) calm += 1;
      if (rival.key === null) {
        assert.ok(!strong, `seed ${seed}：強い局がある年に静か`);
        assert.equal(rival.label, '裏は静かな年');
      } else {
        assert.equal(strength[rival.key], top, `seed ${seed}：いちばん強い局でない`);
        const ura = D.config.show.rivals.find((r) => r.key === rival.key).ura;
        assert.equal(rival.label, ura.label);
        assert.equal(off.text, '');
        assert.ok(rival.text.includes(`−${ura.drain}`) && !/[{}]/.test(rival.text), rival.text);
        if (ura.until) assert.ok(rival.text.includes(`${ura.until / 60}時`));
      }
    }
  }
  assert.ok(near(seen.null / calm, config.show.rivalYear.quiet.rate, 0.05), `静かな年 ${seen.null}/${calm}`);
  for (const k of ['r1', 'r2', 'r3']) assert.ok(seen[k] > 4000 * 0.2, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (2) 企画の決まりと文（企画書16.9 の表。完了条件2）
// ---------------------------------------------------------------------------

test('(2) 企画9つ・司会12人の文は、決まりの数と同じ（数を2か所に書かない）。どの空気にも、相手のいない企画がある', () => {
  const text = (list, key) => Object.fromEntries(list.map((x) => [x.id, Dopa.plan.textOf(x, key)]));
  // T-806：見本の表の数（企画の決まりがそろった。前は朱銀ガチ対決だけ）
  assert.deepEqual(text(P.themes, 'big'), {
    tear: '演歌・歌謡曲×1.5', heisei: '平成の歌×1.3', next: '初出場×1.8', finale: '大トリSSR', longshot: 'SSRが4倍', open: '歌い出しSR', all: '8組全員', rivalry: '接戦×1.5', set: '豪華セット',
  });
  assert.deepEqual(text(P.themes, 'text'), {
    tear: '演歌・歌謡曲が3倍出て、力も1.5倍', heisei: '90〜2010年代が2倍出て、力も1.3倍', next: '初出場の歌手は、力が1.8倍', finale: '大トリはSSRが確定', longshot: 'SSRの出る確率が4倍',
    open: 'はじめの2組はSR以上が確定', all: 'Nが1組もいなければ、番組全体に +3', rivalry: '朱組と銀組の接戦の上乗せが1.5倍', set: '演出とゲストのガチャが、全部SR以上',
  });
  assert.deepEqual(text(P.hosts, 'text'), {
    big: '番組全体 +2.5', diva: 'トリ・大トリに +10', laugh: 'NとRの歌手に +4', idol: '歌い出しの2組とイベントに +5', actress: '演歌・歌謡曲に +5', doku: '50%で番組全体 +4、外すと −1',
    pop: '番組全体 +0.7', twin: '前半の山・つなぎに +4', captain: '初出場の歌手に +3', ana: '能力なし', anchor: '能力なし', weather: '能力なし',
  });
  // config の文には数字を書かない（{…} だけ）。年代の字と組の数の字だけは名前
  for (const x of P.themes.concat(P.hosts.map((h) => ({ id: h.id, big: '', text: h.text })))) for (const k of ['big', 'text']) assert.ok(!/\d/.test(x[k].replace(/90〜2010年代|(はじめ|歌い出し)の2組|8組|1組/g, '')), `${x.id} ${k}：${x[k]}`);
  // 数を変えれば文も変わる
  const D = engineWith((c) => {
    c.plan.themes.find((t) => t.id === 'rivalry').rules[0].times = 3;
    c.plan.hosts.find((h) => h.id === 'doku').rules[0].prob = 0.4;
    c.plan.hosts.find((h) => h.id === 'big').rules[0].value = 2;
  });
  const T = (id) => D.config.plan.themes.concat(D.config.plan.hosts).find((t) => t.id === id);
  assert.deepEqual([D.plan.textOf(T('rivalry'), 'big'), D.plan.textOf(T('rivalry'), 'text'), D.plan.textOf(T('big'), 'text')], ['接戦×3', '朱組と銀組の接戦の上乗せが3倍', '番組全体 +2']);
  assert.ok(D.plan.textOf(T('doku'), 'text').startsWith('40%で'));
  // 空気と企画の表
  for (const a of P.airs) {
    assert.ok(a.themes.length >= 2 && a.themes.every(themeOf), a.key);
    assert.ok(a.themes.some((id) => !themeOf(id).who), a.key);
  }
  assert.deepEqual(P.themes.filter((t) => t.who).map((t) => t.id), ['tear', 'heisei', 'next']);
  for (const t of P.themes) {
    assert.ok(P.airs.some((a) => a.themes.includes(t.id)), `${t.id} に合う空気がない`);
    for (const r of t.rules) assert.ok(['rating', 'gens', 'close', 'roll', 'power', 'act', 'all', 'without', 'lure', 'rate', 'sure', 'sureStage'].includes(r.kind), t.id);
  }
  for (const h of P.hosts) for (const r of h.rules) assert.ok(['rating', 'gens', 'close', 'roll', 'power', 'act', 'all', 'without', 'lure', 'rate', 'sure', 'sureStage'].includes(r.kind), h.id);
});

test('(2) 企画の id で分ける式がない：エンジンの式（config のほか）に、企画と空気の id の字が出ない', () => {
  // open・next・all・set・longshot は、ほかの意味でも使う字（行の空き・次・全体・集合・札の段）なので、企画の id との比べ（theme === '…'）だけを見る
  const own = ['tear', 'heisei', 'finale', 'rivalry', 'showa', 'oshi', 'viral'];
  for (const f of readdirSync(ENGINE_DIR).filter((x) => x.endsWith('.js') && x !== 'config.js')) {
    const code = readFileSync(`${ENGINE_DIR}/${f}`, 'utf8').split('\n').map((x) => x.replace(/(^|\s)\/\/.*$/, '')).join('\n');
    for (const id of own) assert.ok(!new RegExp(`['"\`]${id}['"\`]`).test(code), `${f}：${id}`);
    assert.ok(!/theme(\.id)?\s*[!=]==\s*['"]/.test(code), `${f}：企画の id と比べている`);
    // 完了条件9：なくしたもの（世代・出来・話題性の効き目、くじ）を読む式が残っていない
    for (const gone of [/effectTexts/, /theme\.effect/, /themeBuzz/, /\.boost - anchor/, /\.memo\b/]) assert.ok(!gone.test(code), `${f}：${gone}`);
  }
});

// ---------------------------------------------------------------------------
// (6) close：朱銀ガチ対決（企画書16.9。完了条件5）
// ---------------------------------------------------------------------------

test('(6) 朱銀ガチ対決：接戦ボーナスが1.5倍。接戦の決まりを持つ司会がいれば、さらに掛ける（いまの表にはいないので、足場で持たせる）', () => {
  const E = engineWith((c) => c.plan.hosts.find((h) => h.id === 'twin').rules.push({ kind: 'close', times: 1.25 })).engine;
  let some = 0;
  const { range, per } = config.show.close;
  for (let seed = 1; seed <= 8; seed += 1) {
    const show = run(E, E.create({ seed }), (x) => x.phase === 'show');
    for (const [theme, host, times] of [['rivalry', 'pop', 1.5], ['rivalry', 'twin', 1.875], ['heisei', 'twin', 1.25], [null, null, 1]]) {
      let s = withChoices(show, theme, host);
      const n = s.order.length;
      for (let i = 0; i < n; i += 1) {
        const r = step(E, s, { type: 'perform' });
        const e = r.events[0];
        const diff = Math.abs(e.scores.shu - e.scores.gin);
        assert.ok(near(e.closeBonus, Math.max(0, range - diff) * per * times * ((i + 1) / n), 0.051), `seed ${seed} ${theme} ${host} ${i}`);
        if (e.closeBonus > 0) some += 1;
        s = r.state;
      }
    }
  }
  assert.ok(some > 50);
});

// ---------------------------------------------------------------------------
// (10) 空気に合う・去年と同じ
// ---------------------------------------------------------------------------

test('(10) 去年と同じ企画には repeat、空気に合う企画には air の数（bonusFor・view の policy.theme）。lastPlan は去年の企画', () => {
  const { bonus } = P;
  assert.deepEqual(bonus, { air: 1, repeat: 0 }, '見本の値。去年と同じ企画は、いまは数字に効かない（T-806。前は −1）');
  const D = engineWith((c) => (c.plan.bonus.repeat = -1)); // 式は残しているので、効く数を入れて見る
  const [E, B] = [D.engine, D.config.plan.bonus];
  const seen = { air: 0, repeat: 0, both: 0, none: 0 };
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = E.create({ seed });
    assert.equal(s.lastPlan, null);
    for (let year = 1; year <= 2; year += 1) {
      const good = P.airs.find((a) => a.key === s.air.key).themes;
      for (const t of P.themes) {
        const want = { air: good.includes(t.id) ? B.air : 0, repeat: s.lastPlan && s.lastPlan.theme === t.id ? B.repeat : 0 };
        assert.deepEqual(plain(D.plan.bonusFor(s, t.id)), want);
        const v = E.view(withChoices(s, t.id, null)).policy.theme;
        assert.deepEqual([v.air, v.repeat], [want.air, want.repeat]);
        seen[want.air && want.repeat ? 'both' : want.air ? 'air' : want.repeat ? 'repeat' : 'none'] += 1;
      }
      if (year === 2) break;
      // 今年の企画を決めて次の年へ
      const mine = P.themes[seed % P.themes.length].id;
      const end = run(E, withChoices(run(E, s, drawn), mine, null), (x) => x.phase === 'result');
      s = step(E, end, { type: 'nextYear' }).state;
      assert.deepEqual(plain(s.lastPlan), { theme: mine });
      assert.deepEqual(plain(s.choices), { theme: null, sponsor: null, host: null, stage: null }, '年が変わると決まる前に戻る');
    }
  }
  assert.ok(seen.air > 0 && seen.repeat > 0 && seen.none > 0, JSON.stringify(seen));
});
