'use strict';
// 企画書16.9「毎年ちがう企画会議」（D-088）の箇条書きから書いたテスト（持ち主：qa。T-724）。
//
// 期待値は企画書16.9 の文と docs/api.md 12.10 の約束（合う空気の表・「必ず守ること」A1〜A5・裏番組の表・司会の性格）から決めた。
// **倍率・上乗せ・代金・取っていく数は config.plan・config.show から読む**（数は sim でそろえるので、値が変わっても落ちないように）。
// 実装（plan.js・show.js）の式は呼ばない。だれの・どの札かの式は uta-plan-driver.js に企画書から写してある。
// エンジンの内部で読むのは、世代の取りこぼしの係数（Dopa.show.shortfallFactor）と他局の年の強さ（Dopa.show.rivalLevels）だけ（数えるため）。
// config を書き換えるのは足場（効き目を消した写しと比べる・当たりを確かめる・起きる回数を変える）だけ。state を書き換える足場は、その場に注を付けた。
//
// 16.9 の箇条書きと、下のテストの対応：
//   今年の空気／3つの企画から1つ／1つは空気に合う／去年と同じ／司会は毎年ちがう3人 → (1)
//   空気に合うと上乗せ・去年と同じは損                                           → (2)
//   企画は決まりを変える（9つ）：札の数                                          → (3)、本番の上乗せ → (4)、当たる割合 → (5)、演出の代金 → (6)、接戦 → (7)、
//     ○組以上 → (3)(4)(8)、相手のない企画 → (9)、文の数と効き目が同じ              → (10)
//   司会の性格（手堅い・当たり外れ・世代・接戦）                                  → (11)、当たり外れは本番まで見せない → (12)
//   裏番組も毎年ちがう・取られない時間                                            → (13)
//   タップは増やさない（おすすめが選ばれている。主ボタン1回）                      → (14)
//   スポンサーの縛りとの組み合わせ                                                → (15)、古い保存 → (16)
//   大トリ一本勝負の年は、おすすめも大トリで勝負に出る                            → (17)、去年までの企画と本番の効き目の記録（回525-1） → (18)

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');
const PL = require('./uta-plan-driver.js');

const { D, plain, EPS, byType, clone, load, scaffold, apply, stepAction, reach } = M;
const { THEME_IDS, WHO_IDS, AIR_THEMES, BASE } = PL;
const GEN_KEYS = ['g10', 'g20', 'g30', 'g40', 'g50', 'g60', 'g70']; // reach の並び（10代〜70代）

// ---------------------------------------------------------------------------
// 道具
// ---------------------------------------------------------------------------
const toPlan = (E, seed) => reach(E, E.create({ seed }), 'plan');
const planView = (E, s) => plain(E.view(s).plan);

// その企画（司会）が今年の3つ（3人）に出ている、1年目の企画会議の state を want 個
const caches = new WeakMap(); // 足場（目標など）がエンジンごとに違うので、エンジンごとに覚える
function planStates(x, kind, id, want) {
  const cache = caches.get(x) || new Map();
  caches.set(x, cache);
  const out = [];
  for (let seed = 1; out.length < want; seed += 1) {
    assert.ok(seed <= 600, `${id} が出る年が足りない`);
    if (!cache.has(seed)) cache.set(seed, JSON.stringify(toPlan(x.E, seed)));
    const s = JSON.parse(cache.get(seed));
    const v = x.E.view(s).plan;
    const item = v[kind].find((t) => t.id === id);
    if (item && (kind === 'themes' || item.canPick)) out.push({ seed, s });
  }
  return out;
}

// 2つのエンジンに、同じ操作（a の主ボタン）を phase まで出す。戻り：[a, b]
function both(on, off, s, t, phase) {
  let a = s;
  let b = t;
  for (let n = 0; a.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（${a.phase}）`);
    assert.equal(a.phase, b.phase, '比べる2つの流れが分かれた');
    // 出演交渉のおすすめは、当たりの数が違うエンジンでは違う歌手になりうる（★の中の見込みの順）。同じ出場者を比べるため、a と同じ札にそろえる
    if (a.phase === 'booking' && a.booking.stage === 'pick') b = P.choose(off.E, b, P.pickedIds(on.E, a));
    [a, b] = P.mirror(on.E, off.E, a, b, stepAction(on.E, a));
  }
  return [a, b];
}

// 本番の数字だけを替える足場（空気の上乗せ・裏番組の取っていく数）で使う：on で phase まで進め、同じ state を両方のエンジンで歌わせる。途中まで
// 別々に進めると、おすすめ（見込みの順）が2つのエンジンで分かれて、10月のおまかせが別の歌手を呼ぶ（16.12 で打診のおすすめが見込みを見るようになった）
function sameState(on, a, phase) {
  let s = a;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（${s.phase}）`);
    s = apply(on.E, s, stepAction(on.E, s)).state;
  }
  return [s, clone(s)];
}

// 本番を最後まで。組ごとの [a の performed, b の performed, その組の前の a]
function performBoth(on, off, a, b) {
  const out = [];
  let x = a;
  let y = b;
  while (on.E.actions(x).some((q) => q.type === 'perform')) {
    const ra = apply(on.E, x, { type: 'perform' });
    const rb = apply(off.E, y, { type: 'perform' });
    out.push([byType(ra.events, 'performed')[0], byType(rb.events, 'performed')[0], x]);
    x = ra.state;
    y = rb.state;
  }
  return out;
}

// その歌手の view（genre・tier）
const singerView = (E, s) => new Map(plain(E.view(s).singers).map((q) => [q.id, q]));

// ---------------------------------------------------------------------------
// (1) 毎年の出し方
// ---------------------------------------------------------------------------

test('(1) 16.9 今年の空気・3つの企画・3人の司会は年の始めに決まる：空気は8年で1回ずつ、空気に合う企画が1つか2つ、去年と同じ3つの組は出ない、局アナと安い司会がいる（40シード×9年）', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const C = Dopa.config.plan;
  assert.deepEqual(plain(C.airs.map((a) => a.key)).sort(), Object.keys(AIR_THEMES).sort(), '空気は8種（16.9「8種ほど」）');
  for (const a of C.airs) assert.deepEqual(plain(a.themes).sort(), AIR_THEMES[a.key].slice().sort(), `${a.key} に合う企画（docs/api.md 12.10 の表）`);
  const anchor = C.hosts.find((h) => h.anchor);
  assert.ok(C.hosts.filter((h) => h.anchor).length === 1 && C.hosts.every((h) => h === anchor || h.cost > anchor.cost), '安い局アナは1人で、いちばん安い');
  assert.equal(C.hosts.length, 7, '司会は7人（16.9「7人ほど」）');
  const seen = { airs: new Set(), themes: new Set(), hosts: new Set(), years: 0, repeats: 0, two: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    const rnd = D.mulberry32(seed * 13 + 1);
    let s = E.create({ seed });
    let last = null; // { theme, themes, hosts, air }
    const airs = [];
    for (let year = 1; year <= 9; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      const april = plain(E.view(s).air); // 4月1日から見える
      assert.ok(april && april.label && april.text && april.rival.label && april.rival.text, `${where}：4月1日に今年の空気と裏番組がない`);
      s = reach(E, s, 'plan');
      const v = planView(E, s);
      const air = E.view(s).air.key;
      assert.equal(air, april.key, `${where}：年の途中で空気が変わった`);
      airs.push(air);
      seen.airs.add(air);
      const ids = v.themes.map((t) => t.id);
      const fits = ids.filter((id) => AIR_THEMES[air].includes(id));
      assert.equal(new Set(ids).size, 3, `${where}：企画が3つでない ${ids}`);
      for (const id of ids) assert.ok(THEME_IDS.includes(id), `${where}：知らない企画 ${id}`);
      assert.ok(fits.length >= 1 && fits.length <= 2, `${where} ${air}：空気に合う企画が ${fits.length} 個（${ids}）`);
      if (fits.length === 2) seen.two += 1;
      const able = (id) => (s.singers.filter((q) => PL.fits(Dopa, id, { genre: q.genre, tier: q.appearances >= 6 ? 'veteran' : q.appearances >= 1 ? 'regular' : 'rookie' })).length >= PL.themeOf(Dopa, id).need);
      for (const t of v.themes) {
        seen.themes.add(t.id);
        assert.equal(t.air, AIR_THEMES[air].includes(t.id) ? C.bonus.air : 0, `${where} ${t.id}：空気に合う上乗せの札`);
        assert.equal(t.repeat, last && last.theme === t.id ? C.bonus.repeat : 0, `${where} ${t.id}：去年と同じの札`);
        if (PL.themeOf(Dopa, t.id).need > 0) assert.ok(able(t.id), `${where} ${t.id}：相手の人数が足りない企画が出た`);
      }
      if (last) {
        assert.notEqual(air, last.air, `${where}：2年続けて同じ空気`);
        assert.notEqual(ids.slice().sort().join(), last.themes.slice().sort().join(), `${where}：去年と同じ3つの企画`);
        if (fits.every((id) => id === last.theme)) assert.deepEqual(AIR_THEMES[air].filter((id) => id !== last.theme && able(id)), [], `${where}：空気に合うのが去年の企画だけ`);
      }
      const hosts = v.hosts.map((h) => h.id);
      for (const h of hosts) seen.hosts.add(h);
      assert.equal(new Set(hosts).size, 3, `${where}：司会が3人でない ${hosts}`);
      assert.ok(hosts.includes(anchor.id), `${where}：局アナがいない`);
      const others = hosts.filter((h) => h !== anchor.id);
      assert.ok(others.some((id) => PL.hostOf(Dopa, id).cost <= 1.1 + EPS), `${where}：安い司会がもう1人いない ${hosts}`);
      if (last) assert.notEqual(others.slice().sort().join(), last.hosts.filter((h) => h !== anchor.id).sort().join(), `${where}：局アナのほかが去年と同じ2人`);
      // 遊ぶ人の選び方はでたらめ（去年と同じも混ぜる）
      const theme = last && ids.includes(last.theme) && rnd() < 0.4 ? last.theme : ids[Math.floor(rnd() * 3)];
      if (last && theme === last.theme) seen.repeats += 1;
      const ok = v.hosts.filter((h) => h.canPick);
      s = PL.closePlan(E, s, theme, ok[Math.floor(rnd() * ok.length)].id);
      last = { theme, themes: ids, hosts, air };
      seen.years += 1;
      s = reach(E, s, 'result');
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
    // 8年で8つの空気が1回ずつ（1巡目）
    if (airs.length >= 8) assert.equal(new Set(airs.slice(0, 8)).size, 8, `seed ${seed}：8年で同じ空気が2回 ${airs}`);
  }
  assert.ok(seen.years >= 250 && seen.airs.size === 8 && seen.themes.size === 9 && seen.hosts.size === 7 && seen.repeats >= 20 && seen.two >= 20, `年 ${seen.years}・空気 ${seen.airs.size}・企画 ${seen.themes.size}・司会 ${seen.hosts.size}・去年と同じを選んだ ${seen.repeats}・合う2つ ${seen.two}`);
});

// ---------------------------------------------------------------------------
// (2) 空気に合う上乗せ・去年と同じの損
// ---------------------------------------------------------------------------

test('(2) 16.9 空気に合う企画は番組全体に上乗せ、去年と同じ企画は損：本番のどの時間の数字も、札の数のとおりに変わる（取りこぼしの係数で目減りしない）', () => {
  const on = load(scaffold.keepGoing);
  const off = load(scaffold.keepGoing, (c) => { c.plan.bonus = { air: 0, repeat: 0 }; });
  const top = on.Dopa.config.show.clamp[1];
  const B = on.Dopa.config.plan.bonus;
  assert.ok(B.air > 0 && B.repeat < 0, `上乗せの向き ${JSON.stringify(plain(B))}`);
  const seen = { air: 0, repeat: 0, both: 0, none: 0, points: 0, shortfall: 0 };
  for (let seed = 1; seed <= 36; seed += 1) {
    let a = toPlan(on.E, seed);
    let lastTheme = null;
    for (let year = 1; year <= 3; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      const ids = PL.offeredThemes(on.E, a);
      const theme = lastTheme && ids.includes(lastTheme) && seed % 2 ? lastTheme : ids[(seed + year) % 3];
      const air = AIR_THEMES[on.E.view(a).air.key].includes(theme) ? B.air : 0;
      const repeat = theme === lastTheme ? B.repeat : 0;
      seen[air && repeat ? 'both' : air ? 'air' : repeat ? 'repeat' : 'none'] += 1;
      // 本番まで進めた同じ state を、上乗せのある・ないの2つのエンジンで歌わせて比べる
      let b;
      [a, b] = sameState(on, PL.closePlan(on.E, a, theme), 'show');
      const kinds = [];
      for (const t of plain(on.E.view(a).show.extras)) {
        if (/空気/.test(t)) kinds.push('air');
        if (/去年と同じ/.test(t)) kinds.push('repeat');
      }
      assert.deepEqual(kinds.sort(), [air ? 'air' : null, repeat ? 'repeat' : null].filter(Boolean), `${where} ${theme}：本番の効き目の文`);
      const factor = on.Dopa.show.shortfallFactor(a);
      const runs = performBoth(on, off, a, b);
      for (const [p, q] of runs) {
        p.curve.forEach((point, i) => {
          if (point.us >= top - 0.05) return;
          const diff = point.us - q.curve[i].us;
          assert.ok(Math.abs(diff - (air + repeat)) <= 0.1 + 1e-6, `${where} ${theme}：空気 ${air}・去年と同じ ${repeat} のはずが ${diff.toFixed(2)}（係数 ${factor}）`);
          seen.points += 1;
          if (factor < 1 - 1e-6) seen.shortfall += 1;
        });
      }
      lastTheme = theme;
      let z = a;
      while (on.E.actions(z).some((q) => q.type === 'perform')) z = apply(on.E, z, { type: 'perform' }).state;
      z = reach(on.E, z, 'result');
      if (!on.E.actions(z).some((q) => q.type === 'nextYear')) break;
      a = reach(on.E, apply(on.E, z, { type: 'nextYear' }).state, 'plan');
    }
  }
  assert.ok(seen.air >= 10 && seen.repeat >= 5 && seen.both >= 3 && seen.none >= 10 && seen.points >= 2000 && seen.shortfall >= 100, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (3)(4) 企画9つ：出演交渉の表と札と本番
// ---------------------------------------------------------------------------

// 「この企画の年の出演交渉」の表が見せる相手（決まりの効く歌手・行）
const panelWho = (Dopa, id) => ({ genre: id === 'tear' ? 'enka' : id === 'heisei' ? 'y90' : 'now', tier: id === 'next' ? 'rookie' : 'veteran' });
const panelRow = (id) => (id === 'finale' ? 'ootori' : id === 'open' ? 'openers' : 'tori');

test('(3) 16.9 企画は決まりを変える（9つ）：企画会議の「この企画の年の出演交渉」と、出演交渉の札・回した結果が、決まりを入れたあとの数。当たりなしの札は回らないが選べて、出演は決まる', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E, Dopa } = x;
  const seen = {};
  for (const id of THEME_IDS) {
    const n = { cards: 0, changed: 0, off: 0, spins: 0, got: 0, missed: 0 };
    for (const { seed, s } of planStates(x, 'themes', id, 8)) {
      const where = `${id} seed ${seed}`;
      // 企画会議の表：企画を押すと、その企画の数に替わる
      const picked = apply(E, s, { type: 'pickTheme', theme: id }).state;
      const odds = planView(E, picked).odds;
      assert.deepEqual(odds.tiers.map((t) => t.key), ['favorite', 'rival', 'longshot'], where);
      for (const t of odds.tiers) {
        const want = PL.expectedOdds(Dopa, id, panelWho(Dopa, id), panelRow(id), t.key);
        assert.deepEqual([t.prob, t.value], [want.prob, want.value], `${where} 表の ${t.key}`);
        assert.equal(t.changed, want.prob !== BASE[t.key].prob || want.value !== BASE[t.key].value, `${where} 表の ${t.key} の印`);
      }
      if (odds.tiers.some((t) => t.changed)) assert.ok(odds.note.length > 0, `${where}：だれの数かの一言がない`);
      // 出演交渉の札（5月・8月・9月の3回。16.12）。8月の1位と9月の流行りは、企画の数にさらに掛かる
      const bonus = id === 'all' ? PL.ruleOf(PL.themeOf(Dopa, 'all'), (r) => r.kind === 'hits', '○組以上') : null;
      let hits = 0; // その年の当たりの組数（3回の合計。本命の列の形で閉じていく）
      const b0 = reach(E, PL.closePlan(E, picked), 'booking');
      const rounds = [];
      P.toOffer(E, b0, {
        pick: (b, round) => {
          rounds.push(round);
          const v = E.view(b).booking;
          const singers = singerView(E, b);
          assert.deepEqual(plain(v.bonus && [v.bonus.need, v.bonus.value]), bonus ? [bonus.atLeast, bonus.value] : null, `${where}：○組以上の行`);
          const season = plain({ booking: { round, eye: v.eye }, trend: E.view(b).trend });
          for (const c of P.bookingCards(E, b)) {
            const want = PL.seasonOdds(Dopa, id, singers.get(c.singerId), c.row, c.tier, season);
            assert.deepEqual([c.prob, c.value], [want.prob, want.value], `${where} ${round} ${c.row} ${c.tier}`);
            n.cards += 1;
            if (c.prob !== BASE[c.tier].prob || c.value !== BASE[c.tier].value) {
              const theme = PL.expectedOdds(Dopa, id, singers.get(c.singerId), c.row, c.tier);
              if (theme.prob !== BASE[c.tier].prob || theme.value !== BASE[c.tier].value) n.changed += 1; // 企画で変わった分
            }
            if (c.prob === 0) n.off += 1;
          }
          // 列ごとに回す
          let next = null;
          let got = 0;
          for (const tier of ['favorite', 'rival', 'longshot']) {
            const t = P.pickColumn(E, b, tier);
            const chosen = P.bookingCards(E, t).filter((c) => c.picked);
            const r = apply(E, t, { type: 'proceed' });
            const spins = plain(byType(r.events, 'bookingSpun').flatMap((e) => Array.from(e.spins)));
            assert.deepEqual(spins.map((q) => q.singerId).sort(), chosen.filter((c) => c.prob > 0).map((c) => c.singerId).sort(), `${where} ${round} ${tier}：回る歌手`);
            for (const q of spins) {
              const c = chosen.find((k) => k.singerId === q.singerId);
              assert.deepEqual([q.prob, q.value], [c.prob, c.value], `${where}：回した数が札の数と違う`);
            }
            n.spins += spins.length;
            const won = spins.filter((q) => q.hit).length;
            if (bonus && spins.length && r.state.phase === 'booking') {
              // 「○組以上当たると」は3回の当たりの合計。届いたらそこで決まり、9月を回し終わるまでは、まだ届いていなければ決まらない（docs/api.md 12.12）
              const sum = hits + won;
              const got2 = E.view(r.state).booking.bonus.got;
              if (sum >= bonus.atLeast) assert.equal(got2, true, `${where} ${round}：合計 ${sum} 組なのに届いた印がない`);
              else assert.equal(got2, round === 'trend' ? false : null, `${where} ${round}：合計 ${sum} 組`);
              if (round === 'trend') n[sum >= bonus.atLeast ? 'got' : 'missed'] += 1;
            }
            // 出演は決まる
            let end = r.state;
            if (end.phase === 'booking') end = apply(E, end, { type: 'proceed' }).state;
            assert.notEqual(end.phase, 'booking', where);
            const booked = plain(E.view(end).singers.filter((q) => q.booked).map((q) => q.id));
            for (const c of chosen) assert.ok(booked.includes(c.singerId), `${where} ${round} ${tier}：当たりの有無によらず出演が決まる（${c.singerId}）`);
            if (tier === 'favorite') { next = t; got = won; } // 次の回へは、本命の列で閉じた形を持っていく
          }
          hits += got;
          return next;
        },
      });
      assert.deepEqual(rounds, ['booking', 'summer', 'trend'], `${where}：出演交渉の回`);
    }
    seen[id] = n;
    assert.ok(n.cards >= 80 && n.spins >= 8, `${id} ${JSON.stringify(n)}`);
    if (['tear', 'heisei', 'next', 'finale', 'longshot', 'open'].includes(id)) assert.ok(n.changed >= 8, `${id}：数の変わった札 ${n.changed}`);
    else assert.equal(n.changed, 0, `${id}：札の数を変えない企画で変わった`);
    if (id === 'finale' || id === 'longshot') assert.ok(n.off >= 16, `${id}：当たりなしの札 ${n.off}`);
    else assert.equal(n.off, 0, `${id}：当たりなしの札がある`);
  }
  assert.ok(seen.all.got + seen.all.missed >= 16 && seen.all.got >= 1, JSON.stringify(seen.all));
});

test('(4) 16.9 企画の上乗せは本番の数字にそのとおり効く（9つ）：当たった歌手の時間はその札の数、「○組以上当たると」は届いた年だけ番組全体に。ほかの時間と出来は変わらない', () => {
  // 足場：当たりの確率を1（全部当たり）と、ほぼ0（全部外れ）にした2つで、同じ操作を比べる（当たりなしの札はどちらでも回らない）
  const sure = (c) => { for (const t of c.booking.tiers) t.prob = 1; c.plan.probMax = 1; };
  const miss = (c) => { for (const t of c.booking.tiers) t.prob = 1e-5; };
  const on = load(scaffold.quiet, scaffold.keepGoing, sure);
  const off = load(scaffold.quiet, scaffold.keepGoing, miss);
  const plainX = load(scaffold.quiet, scaffold.keepGoing);
  const top = on.Dopa.config.show.clamp[1];
  for (const id of THEME_IDS) {
    let acts = 0;
    let bonused = 0;
    for (const { seed, s } of planStates(plainX, 'themes', id, 3)) {
      const where = `${id} seed ${seed}`;
      let a = reach(on.E, PL.closePlan(on.E, clone(s), id), 'booking');
      let b = reach(off.E, PL.closePlan(off.E, clone(s), id), 'booking');
      const cards = new Map();
      // 出演交渉の3回とも同じ段の形にする（16.12）
      while (a.phase !== 'offer') {
        if (a.phase === 'booking' && a.booking.stage === 'pick') {
          a = P.pickColumn(on.E, a, seed % 2 ? 'rival' : 'longshot');
          b = P.choose(off.E, b, P.pickedIds(on.E, a));
          for (const c of P.bookingCards(on.E, a).filter((q) => q.picked)) cards.set(c.singerId, c);
        }
        [a, b] = P.mirror(on.E, off.E, a, b, stepAction(on.E, a));
      }
      [a, b] = both(on, off, a, b, 'show');
      const winners = [...cards.values()].filter((c) => c.value > 0).length;
      const rule = id === 'all' ? PL.ruleOf(PL.themeOf(on.Dopa, 'all'), (r) => r.kind === 'hits', '○組以上') : null;
      const bonus = rule && winners >= rule.atLeast ? rule.value : 0;
      if (bonus) bonused += 1;
      const rival = on.E.view(a).air.rival.key;
      const factor = on.Dopa.show.shortfallFactor(a);
      for (const [p, q] of performBoth(on, off, a, b)) {
        assert.deepEqual([p.singerId, p.grade, p.score], [q.singerId, q.grade, q.score], `${where}：当たりで出来が変わった`);
        const c = cards.get(p.singerId);
        assert.equal(p.hitBoost, c ? c.value : 0, `${where}：本番の上乗せ`);
        assert.equal(q.hitBoost, 0);
        const want = (c ? c.value : 0) + bonus;
        p.curve.forEach((point, i) => {
          if (point.us >= top - 0.05) return;
          const diff = point.us - q.curve[i].us;
          const all = want + (c && c.value > 0 ? PL.hitKeepsUra(on.Dopa, rival, point.minute) * factor : 0); // 裏番組に取られない分
          assert.ok(Math.abs(diff - all) <= 0.1 + 1e-6, `${where}：+${all.toFixed(2)} のはずが ${diff.toFixed(2)}`);
        });
        if (c && c.value > 0) acts += 1;
      }
    }
    assert.ok(acts >= 3, `${id}：確かめた当たりの出番 ${acts}`);
    if (id === 'all') assert.ok(bonused >= 1, `全員が主役：届いた年がない`);
  }
});

test('(5) 16.9 当たる割合は、決まりを入れたあとの確率のとおり（確率の変わる企画：次世代ブレイク・大トリ一本勝負・大穴まつり・歌い出し勝負。札ごとに4000回）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E, Dopa } = x;
  for (const id of ['next', 'finale', 'longshot', 'open']) {
    let checked = 0;
    for (const { seed, s } of planStates(x, 'themes', id, 6)) {
      // 出演交渉の3回を順に見る（歌い出し勝負の変わる札は8月のはじめの2組）
      P.toOffer(E, reach(E, PL.closePlan(E, s, id), 'booking'), {
        pick: (opened, round) => {
          if (checked >= 3) return opened;
          const b = P.pickColumn(E, opened, 'longshot');
          const singers = singerView(E, b);
          const season = plain({ booking: { round, eye: E.view(b).booking.eye }, trend: E.view(b).trend });
          // 企画の決まりで確率が変わる札
          const changed = P.bookingCards(E, b).filter((c) => c.picked && c.prob > 0 && PL.expectedOdds(Dopa, id, singers.get(c.singerId), c.row, c.tier).prob !== BASE[c.tier].prob);
          if (!changed.length) return b;
          const count = new Map(changed.map((c) => [c.singerId, 0]));
          const N = 4000;
          // 足場：同じ出演交渉を、本筋の乱数の位置だけ替えて回す（state.rng を書き換える）
          const rnd = D.mulberry32(seed * 977 + round.length);
          for (let i = 0; i < N; i += 1) {
            const t = clone(b);
            t.rng = Math.floor(rnd() * 0x7fffffff);
            for (const q of byType(apply(E, t, { type: 'proceed' }).events, 'bookingSpun')[0].spins) if (q.hit && count.has(q.singerId)) count.set(q.singerId, count.get(q.singerId) + 1);
          }
          for (const c of changed) {
            const want = PL.seasonOdds(Dopa, id, singers.get(c.singerId), c.row, c.tier, season).prob;
            const rate = count.get(c.singerId) / N;
            assert.ok(Math.abs(rate - want) <= 4 * Math.sqrt((want * (1 - want)) / N), `${id} seed ${seed} ${round} ${c.row} ${c.tier}：${rate.toFixed(3)}（${want}）`);
            checked += 1;
          }
          return b;
        },
      });
      if (checked >= 3) break;
    }
    assert.ok(checked >= 1, `${id}：確率の変わる札を1つも確かめていない`);
  }
});

// ---------------------------------------------------------------------------
// (6) 演出の代金
// ---------------------------------------------------------------------------

test('(6) 16.9 豪華セット大作戦は演出の代金が決まりの倍（半額）：画面の代金・払う額・ケチ進行で戻る額が同じ数。演出の禁止の縛りは残り、ほかの企画の年は元の代金', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E, Dopa } = x;
  const times = PL.ruleOf(PL.themeOf(Dopa, 'set'), (r) => r.kind === 'stagePrice', '演出の代金').times;
  assert.ok(times > 0 && times < 1, `半額の倍率 ${times}`);
  const base = new Map(plain(Dopa.config.stage.options).map((o) => [o.id, o.cost]));
  const price = (id, t) => PL.round(base.get(id) * t, Dopa.config.money.decimals);
  const seen = { paid: 0, cut: 0, banned: 0, usual: 0 };
  for (const id of ['set', 'all']) {
    const t = id === 'set' ? times : 1;
    for (const { seed, s } of planStates(x, 'themes', id, 12)) {
      const where = `${id} seed ${seed}`;
      let p = PL.closePlan(E, s, id);
      // 演出の禁止の縛りがある会社（ひかり自動車）と契約する
      p = reach(E, p, 'sponsor');
      for (const o of E.view(p).sponsor.options.filter((q) => q.picked)) p = apply(E, p, { type: 'toggleSponsor', sponsor: o.id }).state;
      p = apply(E, p, { type: 'toggleSponsor', sponsor: 's2' }).state;
      p = reach(E, p, 'stage');
      for (const o of E.view(p).stage.options.filter((q) => q.picked)) p = apply(E, p, { type: 'toggleStage', stage: o.id }).state;
      const options = plain(E.view(p).stage.options);
      for (const o of options) {
        assert.equal(o.cost, price(o.id, t), `${where} ${o.id}：代金`);
        if (id === 'set') assert.equal(o.baseCost, base.get(o.id), `${where} ${o.id}：元の代金`);
        if (o.banned) { seen.banned += 1; assert.ok(!E.actions(p).some((a) => a.type === 'toggleStage' && a.stage === o.id), `${where}：禁止の演出が押せる`); }
      }
      // 選べる（予算に収まる）演出を、安いほうから2つまで
      const picks = [];
      for (const o of options.filter((q) => !q.banned).sort((q, r) => q.cost - r.cost)) {
        if (picks.length >= 2 || !E.actions(p).some((a) => a.type === 'toggleStage' && a.stage === o.id)) continue;
        p = apply(E, p, { type: 'toggleStage', stage: o.id }).state;
        picks.push(o.id);
      }
      if (!picks.length) continue;
      const before = E.view(p).budget.left;
      const sum = picks.reduce((a, stage) => a + price(stage, t), 0);
      // 足場：残りを代金より 0.1億円 少なくして、ケチ進行に入らせる（予算会議の額を書き換える）
      const poor = clone(p);
      poor.money.meeting = PL.round(poor.money.meeting - before + sum - 0.1, 1);
      const r = apply(E, p, { type: 'proceed' });
      assert.ok(Math.abs(before - E.view(r.state).budget.left - sum) < 1e-6, `${where}：払う額 ${before} → ${E.view(r.state).budget.left}（${sum}）`);
      seen[id === 'set' ? 'paid' : 'usual'] += 1;
      const c = apply(E, poor, { type: 'proceed' }).state;
      if (id !== 'set' || c.phase !== 'cut') continue;
      for (const stage of picks) {
        const action = E.actions(c).find((a) => a.type === 'cut' && a.id === `stage:${stage}`);
        if (!action) continue;
        const after = apply(E, c, action).state;
        const shown = E.view(c).cut.options.find((o) => o.id === action.id);
        assert.equal(shown.gain, price(stage, t), `${where}：ケチ進行の画面の「戻る額」が払った額でない`);
        assert.ok(Math.abs(shown.leftAfter - E.view(after).budget.left) < 1e-6, `${where}：ケチ進行の画面の「そのあとの残り」が本当と違う`);
        assert.ok(Math.abs(E.view(after).budget.left - E.view(c).budget.left - price(stage, t)) < 1e-6, `${where}：とりやめで戻る額が払った額（${price(stage, t)}）でない`);
        seen.cut += 1;
      }
    }
  }
  assert.ok(seen.paid >= 10 && seen.usual >= 10 && seen.cut >= 10 && seen.banned >= 10, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (7) 朱銀ガチ対決
// ---------------------------------------------------------------------------

test('(7) 16.9 朱銀ガチ対決は、接戦の上乗せが決まりの倍。接戦になるほど本番の数字が上がる', () => {
  const on = load(scaffold.quiet, scaffold.keepGoing);
  const off = load(scaffold.quiet, scaffold.keepGoing, (c) => { c.plan.themes.find((t) => t.id === 'rivalry').rules = [{ kind: 'close', times: 1 }]; });
  const times = PL.ruleOf(PL.themeOf(on.Dopa, 'rivalry'), (r) => r.kind === 'close', '接戦').times;
  assert.ok(times > 1, `接戦の倍率 ${times}`);
  const top = on.Dopa.config.show.clamp[1];
  let raised = 0;
  for (const { seed, s } of planStates(on, 'themes', 'rivalry', 8)) {
    const hosts = plain(on.E.view(s).plan.hosts);
    const host = hosts.find((h) => PL.hostOf(on.Dopa, h.id).anchor).id; // 司会の接戦の効き目が混ざらないように局アナ
    let a = PL.closePlan(on.E, clone(s), 'rivalry', host);
    let b = PL.closePlan(off.E, clone(s), 'rivalry', host);
    [a, b] = both(on, off, a, b, 'show');
    const factor = on.Dopa.show.shortfallFactor(a);
    for (const [p, q] of performBoth(on, off, a, b)) {
      assert.ok(Math.abs(p.closeBonus - q.closeBonus * times) <= 0.1 + 1e-6, `seed ${seed}：接戦の上乗せ ${q.closeBonus} → ${p.closeBonus}（${times}倍のはず）`);
      p.curve.forEach((point, i) => {
        if (point.us >= top - 0.05) return;
        assert.ok(Math.abs(point.us - q.curve[i].us - (p.closeBonus - q.closeBonus) * factor) <= 0.15 + 1e-6, `seed ${seed}：数字の差`);
      });
      if (p.closeBonus > q.closeBonus) raised += 1;
    }
  }
  assert.ok(raised >= 20, `接戦で上がった出番 ${raised}`);
});

// ---------------------------------------------------------------------------
// (8) ○組以上は、回した時の数
// ---------------------------------------------------------------------------

test('(8) 16.9 全員が主役：届いたあとで当たった歌手が出なくなっても（声がけの取り消し）、番組全体の上乗せは残る', () => {
  const sure = (c) => { for (const t of c.booking.tiers) t.prob = 1; c.plan.probMax = 1; };
  const x = load(scaffold.quiet, scaffold.keepGoing, sure);
  const { E } = x;
  let released = 0;
  for (const { seed, s } of planStates(x, 'themes', 'all', 10)) {
    let t = reach(E, PL.closePlan(E, s, 'all'), 'booking');
    t = P.toOffer(E, t, { pick: (u) => P.pickColumn(E, u, 'favorite') }).state;
    const rule = PL.ruleOf(PL.themeOf(x.Dopa, 'all'), (r) => r.kind === 'hits', '○組以上');
    // 届く数を割るまで取り消す
    let booked = plain(E.view(t).offer.booked).map((b) => b.singerId);
    while (booked.length >= rule.atLeast) {
      const a = E.actions(t).find((q) => q.type === 'releaseBooking' && booked.includes(q.singerId));
      if (!a) break;
      t = apply(E, t, a).state;
      booked = booked.filter((id) => id !== a.singerId);
    }
    if (booked.length >= rule.atLeast) continue;
    t = reach(E, t, 'show');
    assert.ok(plain(E.view(t).show.extras).some((q) => q.includes(`${rule.atLeast}組`)), `seed ${seed}：当たった歌手を外したら、番組全体の上乗せが消えた（${plain(E.view(t).show.extras)}）`);
    released += 1;
  }
  assert.ok(released >= 5, `取り消して確かめた年 ${released}`);
});

// ---------------------------------------------------------------------------
// (9) 相手のない企画
// ---------------------------------------------------------------------------

// イベント枠の効き目は、16.12・D-094 (f4) で企画の相手でなく今年の流行りに合う歌手に付くようになった（流行りの側は uta-seasons.test.js が見る）
test('(9) 16.9 相手のない企画（6つ）の年は、「企画に合う」の印・札がどこにも出ない（相手のある3つの年は出る）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E } = x;
  for (const id of THEME_IDS) {
    let fit = 0;
    for (const { seed, s } of planStates(x, 'themes', id, 4)) {
      const where = `${id} seed ${seed}`;
      let t = reach(E, PL.closePlan(E, s, id), 'booking');
      fit += E.view(t).singers.filter((q) => q.themeFit).length;
      const labels = P.bookingCards(E, t).flatMap((c) => c.labels.map((l) => l.label));
      if (!WHO_IDS.includes(id)) assert.ok(!labels.includes('企画に合う'), `${where}：札に「企画に合う」`);
      assert.ok(!labels.includes('テーマに合う'), `${where}：字は「企画」`);
    }
    if (WHO_IDS.includes(id)) assert.ok(fit > 0, `${id}：合う歌手 ${fit}`);
    else assert.equal(fit, 0, `${id}：相手がいないのに印`);
  }
});

// ---------------------------------------------------------------------------
// (10) 文の数と効き目が同じ
// ---------------------------------------------------------------------------

test('(10) 16.9 企画と司会の文の数は、決まりの数から作る（決まりの数を替えると、画面の文も替わる）', () => {
  // 足場：決まりの数を、ほかに出ない目印の数に替える
  const marks = { value: 7, prob: 4, times: 0.3, atLeast: 6, hit: 9, miss: -8 };
  const x = load((c) => {
    for (const item of [...c.plan.themes, ...c.plan.hosts]) {
      for (const r of item.rules) {
        for (const k of Object.keys(marks)) if (typeof r[k] === 'number' && !(k === 'prob' && r[k] === 0)) r[k] = marks[k];
        if (r.kind === 'roll') r.prob = 0.45;
      }
    }
  });
  const want = {
    tear: ['7'], heisei: ['7'], next: ['4'], finale: ['4', '7'], longshot: ['4', '60%'], open: ['4', '7'], all: ['6', '7'], rivalry: ['0.3'], set: ['7割引'],
    big: ['7'], actress: ['7'], idol: ['7'], pop: ['7'], twin: ['0.3'], doku: ['45%', '9', '8'],
  };
  const shown = {};
  for (let seed = 1; seed <= 200; seed += 1) {
    const s = toPlan(x.E, seed);
    const v = x.E.view(s).plan;
    for (const t of v.themes) shown[t.id] = `${t.big} ${t.text}`;
    for (const h of v.hosts) shown[h.id] = h.text;
    if (Object.keys(shown).length === 16) break;
  }
  assert.equal(Object.keys(shown).length, 16, `企画9つと司会7人がそろわない ${Object.keys(shown)}`);
  for (const [id, words] of Object.entries(want)) {
    for (const w of words) assert.ok(shown[id].includes(w), `${id}：「${shown[id]}」に ${w} がない（決まりの数が文に出ていない）`);
    assert.ok(!/[{}]/.test(shown[id]), `${id}：埋め残し ${shown[id]}`);
  }
});

// ---------------------------------------------------------------------------
// (11)(12) 司会
// ---------------------------------------------------------------------------

test('(11) 16.9 司会は性格がちがう（手堅い・当たり外れ・世代に強い・接戦に強い・安い局アナ）：出演料を払い、本番の数字に決まりのとおり効く（7人）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const weights = plain(x.Dopa.config.show.generationWeights);
  const rulesOf = (id) => plain(PL.hostOf(x.Dopa, id).rules);
  const kind = (id) => rulesOf(id).map((r) => r.kind).join();
  assert.deepEqual(['big', 'actress', 'idol', 'doku', 'pop', 'twin', 'ana'].map(kind), ['rating', 'gens', 'gens', 'roll', 'rating', 'close', ''], '司会の性格');
  assert.deepEqual([rulesOf('actress')[0].gens, rulesOf('idol')[0].gens], [['g50', 'g60', 'g70'], ['g10', 'g20', 'g30']]);
  assert.ok(rulesOf('doku')[0].hit > 0 && rulesOf('doku')[0].miss < 0 && rulesOf('big')[0].value > rulesOf('pop')[0].value && rulesOf('twin')[0].times > 1);
  const top = x.Dopa.config.show.clamp[1];
  const rolls = { hit: 0, miss: 0 };
  for (const { id, cost } of plain(x.Dopa.config.plan.hosts)) {
    const off = load(scaffold.quiet, scaffold.keepGoing, (c) => { c.plan.hosts.find((h) => h.id === id).rules = []; });
    let points = 0;
    for (const { seed, s } of planStates(x, 'hosts', id, 3)) {
      const where = `${id} seed ${seed}`;
      const theme = PL.offeredThemes(x.E, s).find((t) => t !== 'rivalry');
      const before = x.E.view(s).budget.left;
      let a = PL.closePlan(x.E, clone(s), theme, id);
      let b = PL.closePlan(off.E, clone(s), theme, id);
      assert.ok(Math.abs(before - x.E.view(a).budget.left - cost) < 1e-6, `${where}：出演料`);
      [a, b] = both(x, off, a, b, 'show');
      const factor = x.Dopa.show.shortfallFactor(a);
      for (const [p, q] of performBoth(x, off, a, b)) {
        p.curve.forEach((point, i) => {
          if (point.us >= top - 0.05) return;
          const diff = point.us - q.curve[i].us;
          const r = rulesOf(id)[0];
          let want = 0;
          if (r && r.kind === 'rating') want = r.value * factor;
          if (r && r.kind === 'gens') want = r.gens.reduce((m, g) => m + weights[g], 0) * r.value * factor;
          if (r && r.kind === 'close') want = (p.closeBonus - q.closeBonus) * factor;
          if (r && r.kind === 'roll') want = Math.abs(diff - r.hit) < Math.abs(diff - r.miss) ? r.hit : r.miss;
          assert.ok(Math.abs(diff - want) <= 0.15 + 1e-6, `${where}：${want.toFixed(2)} のはずが ${diff.toFixed(2)}（係数 ${factor}）`);
          if (r && r.kind === 'roll') rolls[want === r.hit ? 'hit' : 'miss'] += 1;
          points += 1;
        });
        if (id === 'twin') assert.ok(Math.abs(p.closeBonus - q.closeBonus * rulesOf(id)[0].times) <= 0.1 + 1e-6, `${where}：接戦 ${q.closeBonus} → ${p.closeBonus}`);
      }
    }
    assert.ok(points >= 100, `${id}：比べた点 ${points}`);
  }
  assert.ok(rolls.hit + rolls.miss >= 100, JSON.stringify(rolls));
});

test('(12) 16.9 毒舌芸人の当たり外れは、本番に入るまでどこにも出ない（当たりと外れを入れ替えた写しと、本番の前までの画面・出来事・state が同じ）。当たる割合は決まりのとおり', () => {
  const rigged = (hit, miss) => (c) => { const h = c.plan.hosts.find((q) => q.id === 'doku'); h.rules = [{ kind: 'roll', prob: 0.5, hit, miss }]; h.text = '当たり外れが大きい'; }; // 半々にすると、入れ替えた2つの期待値（見込みに使う数）はどちらも 0
  // 当たり外れの数を大きくして、本番の前の見込み（曲順の「高め・五分・低め」）に漏れていれば必ず字が変わるようにする（期待値はどちらも 0）
  const on = load(rigged(30, -30)); // 目標はふつうのまま（低くすると、見込みはいつも「届きそう」になって漏れが分からない）
  const off = load(rigged(-30, 30));
  const real = load(scaffold.quiet); // 目標はふつうのままの企画会議の state
  let years = 0;
  let split = 0;
  for (const { seed, s } of planStates(real, 'hosts', 'doku', 12)) {
    let a = PL.closePlan(on.E, clone(s), null, 'doku');
    let b = PL.closePlan(off.E, clone(s), null, 'doku');
    for (let n = 0; a.phase !== 'show'; n += 1) {
      assert.ok(n <= D.STEP_CAP);
      assert.equal(JSON.stringify(on.E.view(a)), JSON.stringify(off.E.view(b)), `seed ${seed} ${a.phase}：本番の前の画面に当たり外れが出ている`);
      const act = stepAction(on.E, a);
      const ra = apply(on.E, a, act);
      const rb = apply(off.E, b, act);
      if (ra.state.phase !== 'show') assert.equal(JSON.stringify(ra.events), JSON.stringify(rb.events), `seed ${seed} ${a.phase}：出来事に当たり外れが出ている`);
      a = ra.state;
      b = rb.state;
      if (a.phase !== 'show') assert.equal(JSON.stringify(a), JSON.stringify(b), `seed ${seed}：state に当たり外れが入っている`);
    }
    if (a.choices.host !== 'doku') continue; // ケチ進行で司会が局アナに替わった年は、当たり外れがない
    years += 1;
    if (JSON.stringify(on.E.view(a).show.extras) !== JSON.stringify(off.E.view(b).show.extras)) split += 1;
  }
  assert.ok(years >= 8, `比べた年 ${years}`);
  assert.equal(split, years, '本番に入ったら、当たりと外れで文が替わる');
  // 割合：本番の効き目の文が当たり（+）か外れ（−）か
  const rule = PL.ruleOf(PL.hostOf(real.Dopa, 'doku'), (r) => r.kind === 'roll', '当たり外れ');
  const quick = load(scaffold.quiet, scaffold.keepGoing);
  let n = 0;
  let hit = 0;
  for (const { s } of planStates(quick, 'hosts', 'doku', 120)) {
    const t = reach(quick.E, PL.closePlan(quick.E, s, null, 'doku'), 'show');
    if (t.choices.host !== 'doku') continue;
    const lines = plain(quick.E.view(t).show.extras).filter((q) => q.includes('黒部') && !q.startsWith('司会：'));
    assert.equal(lines.length, 1, `当たり外れの文 ${lines}`);
    n += 1;
    if (lines[0].includes(`+${rule.hit}`)) hit += 1;
    else assert.ok(lines[0].includes(`−${-rule.miss}`), lines[0]);
  }
  const rate = hit / n;
  assert.ok(Math.abs(rate - rule.prob) <= 4 * Math.sqrt((rule.prob * (1 - rule.prob)) / n), `当たる割合 ${rate.toFixed(3)}（${rule.prob}）`);
});

// ---------------------------------------------------------------------------
// (13) 裏番組
// ---------------------------------------------------------------------------

// docs/api.md 12.10 の表：局ごとの、取りに来る世代・時間と、取られない条件（数は config の drain）
const URA = {
  r1: { gens: ['g50', 'g60', 'g70'], until: null, guard: 'reach' },
  r2: { gens: ['g10', 'g20'], until: null, guard: 'reach' },
  r3: { gens: GEN_KEYS, until: 21 * 60, guard: 'hit' },
};

test('(13) 16.9 裏番組は毎年ちがう：どの世代・どの時間を取りに来るかが企画会議で見え、その世代に強く届く歌手や、当たった歌手の時間は取られない', () => {
  const on = load(scaffold.quiet, scaffold.keepGoing);
  const off = load(scaffold.quiet, scaffold.keepGoing, (c) => { for (const r of c.show.rivals) r.ura.drain = 0; });
  const C = on.Dopa.config.show;
  const weights = plain(C.generationWeights);
  const strong = C.fatigue.strongAt;
  const top = C.clamp[1];
  const seen = { r1: { taken: 0, kept: 0 }, r2: { taken: 0, kept: 0 }, r3: { taken: 0, kept: 0, late: 0 }, quiet: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = toPlan(on.E, seed);
    const air = plain(on.E.view(s).air);
    const key = air.rival.key;
    if (key) {
      const ura = C.rivals.find((r) => r.key === key).ura;
      assert.ok(air.rival.text.includes(String(ura.drain)), `seed ${seed}：裏番組の文に取っていく数がない「${air.rival.text}」`);
      // 見出しの局は、本番でその年いちばん強い
      const levels = on.Dopa.show.rivalLevels(s.seed, s.year);
      assert.equal(levels[key].shift, Math.max(...C.rivals.map((r) => levels[r.key].shift)), `seed ${seed}：目玉の局がいちばん強い局でない`);
    } else seen.quiet += 1;
    let a = PL.closePlan(on.E, clone(s));
    let b;
    const tier = ['favorite', 'rival', 'longshot'][seed % 3];
    while (a.phase !== 'offer') {
      if (a.phase === 'booking' && a.booking.stage === 'pick') a = P.pickColumn(on.E, a, tier);
      a = apply(on.E, a, stepAction(on.E, a)).state;
    }
    [a, b] = sameState(on, a, 'show');
    const factor = on.Dopa.show.shortfallFactor(a);
    for (const [p, q, state] of performBoth(on, off, a, b)) {
      const singer = state.singers.find((z) => z.id === p.singerId);
      p.curve.forEach((point, i) => {
        if (point.us >= top - 0.05) return;
        const diff = q.curve[i].us - point.us;
        let want = 0;
        if (key) {
          const u = URA[key];
          const drain = C.rivals.find((r) => r.key === key).ura.drain;
          if (u.until === null || point.minute < u.until) {
            for (const g of u.gens) {
              const keep = u.guard === 'hit' ? p.hitBoost > 0 : (singer.reach[GEN_KEYS.indexOf(g)] || 0) >= strong;
              if (!keep) want += weights[g] * drain;
              seen[key][keep ? 'kept' : 'taken'] += 1;
            }
          } else seen.r3.late += 1;
        }
        assert.ok(Math.abs(diff - want * factor) <= 0.1 + 1e-6, `seed ${seed} ${key}：取られるのは ${(want * factor).toFixed(2)} のはずが ${diff.toFixed(2)}（${singer.name}）`);
      });
    }
  }
  assert.ok(seen.quiet >= 3, `静かな年 ${seen.quiet}`);
  for (const k of ['r1', 'r2', 'r3']) assert.ok(seen[k].taken >= 100 && seen[k].kept >= 10, `${k} ${JSON.stringify(seen[k])}`);
  assert.ok(seen.r3.late >= 10, `21時からあとの点 ${seen.r3.late}`);
});

// ---------------------------------------------------------------------------
// (14) 主ボタン1回
// ---------------------------------------------------------------------------

test('(14) 16.9 タップは増やさない：企画会議はおすすめ（今年の空気に合う企画と、払える司会）が選ばれて開き、主ボタン1回で進む。毒舌芸人はおすすめにしない', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const seen = { years: 0, two: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const rnd = D.mulberry32(seed * 5 + 2);
    let s = E.create({ seed });
    let last = null;
    for (let year = 1; year <= 4; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      s = reach(E, s, 'plan');
      const v = planView(E, s);
      const theme = v.themes.find((t) => t.picked);
      const host = v.hosts.find((h) => h.picked);
      assert.ok(theme && host && v.canProceed && !v.blockers.length, `${where}：おすすめが選ばれていない`);
      assert.deepEqual(plain(E.actions(s)[0]), { type: 'proceed' }, `${where}：主ボタンが先へ進む操作でない`);
      assert.deepEqual([theme.id, host.id], [v.recommended.theme, v.recommended.host]);
      assert.ok(v.recommended.reason.length > 0);
      const air = E.view(s).air.key;
      assert.ok(AIR_THEMES[air].includes(theme.id), `${where}：おすすめ ${theme.id} が空気（${air}）に合わない`);
      const fits = v.themes.filter((t) => AIR_THEMES[air].includes(t.id));
      if (fits.length === 2) {
        seen.two += 1;
        if (fits.some((t) => t.id !== last)) assert.notEqual(theme.id, last, `${where}：去年と同じ企画をおすすめした`);
      }
      assert.ok(host.canPick && host.leftAfter >= -EPS, `${where}：おすすめの司会が払えない`);
      assert.ok(!PL.hostOf(Dopa, host.id).rules.some((r) => r.kind === 'roll'), `${where}：賭けの司会をおすすめした`);
      // 1回で閉じる
      const r = apply(E, s, { type: 'proceed' });
      assert.notEqual(r.state.phase, 'plan', `${where}：主ボタン1回で閉じない`);
      seen.years += 1;
      // 次の年の去年を作るために、ときどきおすすめと違う企画で進める
      if (rnd() < 0.5) {
        last = v.themes[Math.floor(rnd() * 3)].id;
        s = PL.closePlan(E, s, last);
      } else {
        last = theme.id;
        s = r.state;
      }
      s = reach(E, s, 'result');
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.years >= 180 && seen.two >= 30, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (15) 縛りとの組み合わせ
// ---------------------------------------------------------------------------

test('(15) 16.9・15.6・16.12 どの企画でもスポンサーの指名は8月の出演交渉の札に入って選ばれ、おすすめのままの1年で指名を破らない', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E } = x;
  // 指名を出すのは s2 だけ（16.12）なので、s2 のある組を多くする（下限の 8 はそのまま）
  const pairs = [['s1', 's2'], ['s2', 's3'], ['s1', 's4'], ['s2', 's4']];
  for (const id of THEME_IDS) {
    let nominated = 0;
    let other = 0;
    for (const [i, { seed, s }] of planStates(x, 'themes', id, 12).entries()) {
      const where = `${id} seed ${seed}`;
      let t = reach(E, PL.closePlan(E, s, id), 'sponsor');
      const want = pairs[i % pairs.length];
      for (const o of E.view(t).sponsor.options.filter((q) => q.picked && !want.includes(q.id))) t = apply(E, t, { type: 'toggleSponsor', sponsor: o.id }).state;
      for (const o of E.view(t).sponsor.options.filter((q) => !q.picked && want.includes(q.id))) t = apply(E, t, { type: 'toggleSponsor', sponsor: o.id }).state;
      t = reach(E, t, 'booking');
      for (let n = 0; t.booking.round !== 'summer'; n += 1) {
        assert.ok(n <= D.STEP_CAP);
        t = apply(E, t, stepAction(E, t)).state;
        if (t.phase !== 'booking') t = reach(E, t, 'booking');
      }
      const binds = plain(E.view(t).policy.binds).filter((b) => b.key === 'nominate' && !b.off);
      const cards = P.bookingCards(E, t);
      for (const b of binds) {
        const card = cards.find((c) => c.singerId === b.singerId);
        assert.ok(card && card.picked, `${where}：指名の歌手が出演交渉の札に選ばれていない`);
        assert.ok(!b.slot, `${where}：指名が曲順の枠を求めている`);
        nominated += 1;
      }
      t = reach(E, t, 'result', (before, a, r) => {
        for (const e of byType(r.events, 'sponsorBroken')) {
          assert.notEqual(e.bindKey, 'nominate', `${where} ${before.phase}：おすすめのまま進めて、指名を破った`);
          other += 1;
        }
      });
    }
    assert.ok(nominated >= 8, `${id}：確かめた指名 ${nominated}`);
    assert.ok(other <= 3, `${id}：指名の外で降りた ${other}/12`);
  }
});

// ---------------------------------------------------------------------------
// (16) 古い保存
// ---------------------------------------------------------------------------

test('(16) 16.9 毎年同じ企画会議だった版の保存（今年の空気・去年の企画・当たりの数がない）は、そのまま続けられる', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = E.create({ seed });
    if (seed % 2) s = apply(E, reach(E, s, 'result'), { type: 'nextYear' }).state;
    const run = plain(Dopa.save.toRun(s));
    for (const k of ['air', 'lastPlan', 'hitCount']) delete run[k];
    const back = Dopa.save.resume(run);
    assert.ok(back, `seed ${seed}：読めない`);
    assert.equal(back.lastPlan, null);
    const t = reach(E, back, 'plan');
    assert.equal(planView(E, t).themes.length, 3);
    assert.ok(planView(E, t).themes.every((q) => q.repeat === 0), `seed ${seed}：去年の企画がないのに「去年と同じ」`);
    reach(E, t, 'result');
  }
});

// ---------------------------------------------------------------------------
// (17) 大トリ一本勝負のおすすめ
// ---------------------------------------------------------------------------

test('(17) 16.9 大トリ一本勝負の年は、おすすめも大トリで勝負に出る：大トリの行のおすすめは対抗（大穴は選ばない）で、主ボタンのまま1回だけ回る', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E } = x;
  const seen = { years: 0, rival: 0, other: 0, spun: 0 };
  for (const { seed, s } of planStates(x, 'themes', 'finale', 40)) {
    const where = `seed ${seed}`;
    // 5月の回（大トリ・トリ・中締め）。指名は8月の回だけに出る（16.12）ので、スポンサーはおすすめのまま
    // （前は指名と要求の分を外すために全部外していた。外すと予算が少なく、あとの席の分を残して安い札を選ぶ年が出る）
    const t = reach(E, PL.closePlan(E, s, 'finale'), 'booking');
    const row = E.view(t).booking.rows.find((r) => r.key === 'ootori');
    const cards = plain(row.cards);
    const picked = cards.filter((c) => c.picked);
    assert.equal(picked.length, 1, `${where}：大トリがおすすめされていない`);
    assert.notEqual(picked[0].tier, 'longshot', `${where}：大穴をおすすめした`);
    const rival = cards.find((c) => c.tier === 'rival');
    if (picked[0].tier === 'rival') seen.rival += 1;
    else if (rival) {
      // 対抗でないのは、対抗が高くて収まらないときだけ（予算の範囲で）
      assert.ok(rival.deposit + rival.rest > picked[0].deposit + picked[0].rest, `${where}：対抗が収まるのに ${picked[0].tier} を選んだ`);
      seen.other += 1;
    }
    const spins = byType(apply(E, t, { type: 'proceed' }).events, 'bookingSpun').flatMap((e) => Array.from(e.spins));
    assert.equal(spins.length, 1, `${where}：回るのは1回`);
    assert.equal(spins[0].singerId, picked[0].singerId);
    seen.spun += 1;
    seen.years += 1;
  }
  assert.ok(seen.years === 40 && seen.rival >= 36, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (18) 去年までの企画と、本番の効き目の記録
// ---------------------------------------------------------------------------

test('(18) 16.9 去年までの企画が年の順に残り（名前・大きい字・その年の平均視聴率）、本番の効き目は結果でも同じ。企画のない版の保存は、去年の分だけ埋まる', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const seen = { years: 0, air: 0, repeat: 0, host: 0, old: 0 };
  for (let seed = 1; seed <= 30; seed += 1) {
    const rnd = D.mulberry32(seed * 3 + 7);
    let s = E.create({ seed });
    const past = [];
    for (let year = 1; year <= 4; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      assert.deepEqual(plain(E.view(s).planHistory), past, `${where}：去年までの企画`);
      s = reach(E, s, 'plan');
      const ids = PL.offeredThemes(E, s);
      const last = past.length ? past[past.length - 1].themeId : null;
      const theme = last && ids.includes(last) && rnd() < 0.6 ? last : ids[Math.floor(rnd() * 3)];
      const picked = apply(E, s, { type: 'pickTheme', theme }).state;
      const item = planView(E, picked).themes.find((t) => t.id === theme);
      s = PL.closePlan(E, picked);
      const policy = E.view(s).policy.theme;
      assert.deepEqual([policy.id, policy.air, policy.repeat], [theme, item.air, item.repeat], `${where}：今年の方針の上乗せ`);
      if (item.air) seen.air += 1;
      if (item.repeat) seen.repeat += 1;
      s = reach(E, s, 'show');
      while (E.actions(s).some((a) => a.type === 'perform')) s = apply(E, s, { type: 'perform' }).state;
      const show = E.view(s).show;
      assert.deepEqual(plain(show.extraItems.map((q) => q.text)), plain(show.extras), `${where}：効き目の文`);
      for (const q of show.extraItems) {
        if (q.kind === 'air') assert.equal(q.value, item.air);
        else if (q.kind === 'repeat') assert.equal(q.value, item.repeat);
        else if (q.kind === 'roll' || q.kind === 'hits') assert.ok(q.value !== 0 && q.text.includes(String(Math.abs(q.value))), `${where}：${q.kind} ${q.value}`);
        else assert.equal(q.value, null, `${where}：${q.kind} に数がある`);
        if (q.kind === 'host') seen.host += 1;
      }
      s = reach(E, s, 'result');
      const result = E.view(s).result;
      assert.deepEqual(plain(result.extras), plain(show.extras), `${where}：結果の効き目の文`);
      assert.deepEqual(plain(result.extraItems), plain(show.extraItems), `${where}：結果の効き目`);
      const t = PL.themeOf(Dopa, theme);
      past.push({ year, themeId: theme, name: t.name, big: Dopa.plan.textOf(t, 'big'), avg: result.avgRating });
      seen.years += 1;
      s = apply(E, s, { type: 'nextYear' }).state;
      // 企画のない版の保存（年の結果に theme がない）：去年の分は lastPlan から分かる
      if (year === 3) {
        const run = plain(Dopa.save.toRun(s));
        for (const h of run.history) delete h.theme;
        const back = Dopa.save.resume(run);
        assert.ok(back, `${where}：読めない`);
        assert.deepEqual(plain(E.view(back).planHistory), past.slice(-1), `${where}：去年の分だけが出る`);
        seen.old += 1;
      }
    }
  }
  assert.ok(seen.years === 120 && seen.air >= 20 && seen.repeat >= 10 && seen.host >= 40 && seen.old === 30, JSON.stringify(seen));
});
