// 出演交渉を1年の4回に分ける（企画書16.12。docs/api.md 12.12。docs/backlog.md「T-734 の完了条件」の 1〜3・5〜10。候補 R1〜R5 の総当たりは round-rows-*.test.mjs と rounds-t734.test.mjs）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { toMay, mayPrint } = require('../helpers/seasons.js');

const D = loadEngine();
const E = D.engine;
const config = D.config;
const B = config.booking;
const plain = (v) => JSON.parse(JSON.stringify(v));
const SEASON_ROUNDS = { booking: ['ootori', 'tori', 'midpoint'], summer: ['openers'], trend: ['feature'] };
const HOW = [['balanced'], ['popular'], ['balanced', 'mainButton']];
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
const next = (s, how = HOW[2], X = D) => X.engine.apply(s, X.sim.decide(s, ...how)).state;

// 今年の回 key の出演交渉（選ぶ場面）まで進む。来ないまま年が終わったら null
function toRound(seed, key, { how = HOW[2], X = D, state } = {}) {
  let s = state || X.engine.create({ seed });
  while (!(s.phase === 'booking' && s.booking.round === key && s.booking.stage === 'pick')) {
    if (s.phase === 'result') return null;
    s = next(s, how, X);
  }
  return s;
}
const cardsOf = (s) => s.booking.rows.flatMap((r) => r.cards.map((c) => Object.assign({ row: r.key }, c)));
const singer = (s, id) => s.singers.find((x) => x.id === id);
const byPhase = (s) => (s.phase === 'booking' ? s.booking.round : s.phase);

test('(1) 出演交渉は 5/26・8/25・9/20 の3回、打診は 10/10。行・done・next.key・event.scheduled が回ごとに合い、1年が最後まで進む（seed 1〜300 × 2つの AI × 主ボタンだけ）', () => {
  const dates = Object.fromEntries(D.calendar.eventDays().map((e) => [e.key, D.calendar.dateLabel(e.day)]));
  assert.deepEqual([dates.booking, dates.summer, dates.trend, dates.offer], ['5月26日', '8月25日', '9月20日', '10月10日']);
  assert.deepEqual(plain(B.rounds.map((r) => [r.key, r.rows])), Object.entries(SEASON_ROUNDS));
  const order = plain(config.events.map((e) => e.key));
  let years = 0;
  for (const how of HOW) {
    for (let seed = 1; seed <= 300; seed += 1) {
      let s = E.create({ seed });
      const label = `${how.join('/')} seed ${seed}`;
      const opened = [];
      let steps = 0;
      while (s.phase !== 'result') {
        steps += 1;
        assert.ok(steps < 400, `${label}：終わらない`);
        const { state, events } = E.apply(s, D.sim.decide(s, ...how));
        for (const ev of events) {
          assert.notEqual(ev.type, 'rejected', label);
          if (ev.type === 'eventOpened' && !ev.random && ev.key !== 'cut') opened.push(ev.scheduled || ev.key);
          assert.equal(ev.key === 'booking' && ev.type === 'eventOpened', ev.scheduled !== undefined, label);
        }
        if (state.phase === 'booking') {
          const key = state.booking.round;
          assert.equal(state.event.key, 'booking');
          assert.equal(state.event.scheduled, key);
          assert.deepEqual(plain(state.booking.rows.map((r) => r.key)), SEASON_ROUNDS[key]);
          assert.ok(!state.done.includes(key));
          assert.equal(E.view(state).next.key, order[order.indexOf(key) + 1], label);
        }
        s = state;
      }
      assert.deepEqual(opened, order, label);
      assert.deepEqual(plain(s.done), order, label);
      years += 1;
    }
  }
  assert.equal(years, 900);
});

test('(2) お金：回ごとに閉じるときに声がけ料と残りが動き、合計が bookings と合う。0を割れば、その回のすぐあとにケチ進行', () => {
  const cuts = {};
  for (let seed = 1; seed <= 40; seed += 1) {
    for (const poor of [false, true]) {
      let s = E.create({ seed });
      let bookings = [];
      while (s.phase !== 'offer') {
        // 予算を削って、0を割る年も作る（スポンサーなし・はじめの回で残りを 0.5 億円に）
        if (poor && s.phase === 'booking' && s.booking.stage === 'pick' && s.booking.rows.every((r) => !r.picks.length)) {
          for (const r of s.booking.rows) for (const c of r.cards.slice(0, B.rows.find((x) => x.key === r.key).slots.length)) s = E.apply(s, { type: 'toggleCandidate', singerId: c.singerId }).state;
        }
        const a = E.actions(s)[0];
        const closing = s.phase === 'booking' && (s.booking.stage === 'spun' || !D.booking.spinners(s).length);
        const before = D.money.left(s.money);
        const want = closing ? E.view(s).booking : null;
        let { state, events } = E.apply(s, a);
        if (closing) {
          const ev = events.find((x) => x.type === 'bookingClosed');
          assert.equal(ev.round, s.booking.round);
          const fresh = state.bookings.filter((b) => ev.picks.some((p) => p.singerId === b.singerId));
          assert.equal(state.bookings.length, bookings.length + ev.picks.length);
          for (const b of fresh) {
            const q = D.booking.quote(singer(s, b.singerId));
            assert.deepEqual([b.base, b.deposit, b.rest], [singer(s, b.singerId).fee, q.deposit, q.rest], 'その日の相場');
          }
          assert.deepEqual([ev.deposit, ev.rest], [round(fresh.reduce((x, b) => x + b.deposit, 0)), round(fresh.reduce((x, b) => x + b.rest, 0))]);
          const broken = events.filter((x) => x.type === 'sponsorBroken').reduce((x, b) => x + b.amount, 0);
          assert.equal(D.money.left(state.money), round(before - ev.deposit - ev.rest - broken));
          assert.equal(want.leftAfterBreaks, D.money.left(state.money));
          const paid = (key) => round(state.money.spend.filter((x) => x.key === key).reduce((x, y) => x + y.value, 0));
          if (!state.suspended.length) assert.equal(paid('booking'), round(state.bookings.reduce((x, b) => x + b.deposit, 0))); // 活動自粛の歌手の声がけ料は戻らない
          assert.equal(paid('bookingRest'), round(state.bookings.reduce((x, b) => x + b.rest, 0)));
          assert.equal(state.phase, D.money.left(state.money) < 0 ? 'cut' : 'year');
          if (state.phase === 'cut') cuts[ev.round] = (cuts[ev.round] || 0) + 1;
        }
        bookings = state.bookings;
        if (poor && state.phase === 'booking' && s.phase !== 'booking') {
          state = plain(state);
          state.money.spend.push({ key: 'host', id: 'x', label: '足場', value: round(D.money.left(state.money) - 0.5) });
        }
        s = state;
      }
      assert.ok(s.bookings.every((b, i, l) => !i || B.slots.findIndex((x) => x.key === l[i - 1].slot) < B.slots.findIndex((x) => x.key === b.slot)), '枠の並び');
    }
  }
  assert.ok(['booking', 'summer', 'trend'].every((k) => cuts[k] >= 5), JSON.stringify(cuts));
});

test('(2) 急上昇した歌手は、先に声がけしていれば額が動かず、あとの回では高い', () => {
  const seen = { booked: 0, later: 0 };
  for (let seed = 1; seed <= 120; seed += 1) {
    let s = toRound(seed, 'booking');
    const may = new Map(s.singers.map((x) => [x.id, D.booking.quote(x)]));
    const held = {};
    while (s.phase !== 'offer') {
      s = next(s);
      for (const b of s.bookings) {
        const row = [b.base, b.deposit, b.rest].join();
        assert.equal(held[b.singerId] || row, row, `seed ${seed}：約束の額が動いた`);
        if (held[b.singerId] && s.surged.includes(b.singerId)) seen.booked += 1;
        held[b.singerId] = row;
      }
      if (s.phase === 'booking' && s.booking.round !== 'booking' && s.booking.stage === 'pick') {
        for (const c of E.view(s).booking.rows.flatMap((r) => r.cards)) {
          const was = may.get(c.singerId);
          assert.equal(c.cost, round(D.booking.quote(singer(s, c.singerId)).deposit + D.booking.quote(singer(s, c.singerId)).rest));
          if (!s.surged.includes(c.singerId)) assert.equal(c.cost, round(was.deposit + was.rest));
          else if (c.cost > was.deposit + was.rest) seen.later += 1;
        }
      }
    }
  }
  assert.ok(seen.booked > 20 && seen.later > 20, JSON.stringify(seen));
});

test('(3) 空けた枠は次の回に出ず、10月の行になる。3回とも全部空けた年は8行', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    for (const empty of [['booking'], ['summer'], ['trend'], ['booking', 'summer', 'trend']]) {
      let s = E.create({ seed });
      const kept = [];
      while (s.phase !== 'offer') {
        if (s.phase === 'booking' && s.booking.stage === 'pick' && empty.includes(s.booking.round)) {
          for (const r of s.booking.rows) for (const id of r.picks.slice()) s = E.apply(s, { type: 'toggleCandidate', singerId: id }).state;
          assert.ok(s.booking.rows.every((r) => SEASON_ROUNDS[s.booking.round].includes(r.key)));
          const { state, events } = E.apply(s, { type: 'proceed' });
          assert.ok(!events.some((e) => e.type === 'bookingSpun') && events.some((e) => e.type === 'bookingClosed' && !e.picks.length));
          s = state;
          continue;
        }
        if (s.phase === 'booking' && s.booking.stage === 'spun') kept.push(...D.booking.entriesOf(s).map((b) => b.slot));
        s = next(s);
      }
      const rows = plain(s.offers.rows.map((r) => r.key));
      const taken = s.bookings.map((b) => b.slot);
      const want = ['opener1', 'opener2', 'pos3', 'midpoint', 'pos5', 'feature', 'tori', 'ootori'].filter((k) => !taken.includes(k));
      assert.deepEqual(rows, want, `seed ${seed} ${empty}`);
      if (empty.length === 3) assert.equal(rows.length, 8);
    }
  }
});

test('(5) 指名は s2 だけで、8月の札にだけ出る。8月を閉じたときに判定し、5月・9月を閉じても破ったことにならない。8月より前に引退を宣言しない', () => {
  assert.deepEqual(plain(config.sponsor.options.filter((x) => x.binds.some((b) => b.key === 'nominate')).map((x) => x.id)), ['s2']);
  // うわさの歌手がかならず宣言し、日も8月の前後にばらける config で見る
  const X = loadEngine();
  X.config.growth.farewell.announce.rate = 1;
  const seen = { summer: 0, broken: 0, hinted: 0, after: 0 };
  for (let seed = 1; seed <= 150; seed += 1) {
    for (const drop of [false, true]) {
      let s = X.engine.create({ seed });
      while (s.phase !== 'sponsor') s = next(s, HOW[2], X);
      const id = s.binds.find((b) => b.sponsorId === 's2').singerId;
      s.farewellHints = [id];
      for (const sp of ['s1', 's2', 's3', 's4']) if (s.draft.sponsors.includes(sp) && !['s2', 's4'].includes(sp)) s = X.engine.apply(s, { type: 'toggleSponsor', sponsor: sp }).state;
      for (const sp of ['s2', 's4']) if (!s.draft.sponsors.includes(sp)) s = X.engine.apply(s, { type: 'toggleSponsor', sponsor: sp }).state;
      let scandal = false;
      while (s.phase !== 'announce') {
        if (s.phase === 'booking' && s.booking.stage === 'pick' && !scandal) {
          const cards = cardsOf(s).map((c) => c.singerId);
          assert.equal(cards.includes(id), s.booking.round === 'summer', `seed ${seed} ${s.booking.round}`);
          if (s.booking.round === 'summer') {
            seen.summer += 1;
            assert.ok(!X.growth.isRetiring(s, id));
            assert.ok(s.booking.rows[0].picks.includes(id), 'おすすめに入る');
            if (drop) s = X.engine.apply(s, { type: 'toggleCandidate', singerId: id }).state;
          }
        }
        const was = s;
        const { state, events } = X.engine.apply(s, X.engine.actions(s)[0]);
        scandal = scandal || !state.choices.sponsors.includes('s2');
        const broken = events.filter((e) => e.type === 'sponsorBroken' && e.sponsorId === 's2');
        const judged = was.phase === 'booking' && was.booking.round === 'summer' && events.some((e) => e.type === 'bookingClosed');
        assert.equal(broken.length, judged && drop && was.choices.sponsors.includes('s2') ? 1 : 0, `seed ${seed} ${was.phase}`);
        if (broken.length) seen.broken += 1;
        if (events.some((e) => e.type === 'retireAnnounced' && e.singerId === id)) {
          assert.ok(state.done.includes('summer') || scandal);
          seen.after += 1;
        }
        s = state;
      }
      seen.hinted += 1;
    }
  }
  assert.ok(seen.summer > 200 && seen.broken > 100 && seen.after > 30, JSON.stringify(seen));
});

test('(5) 指名の歌手が、声がけのあとに活動自粛・引退で来なくても、破ったことにしない', () => {
  const X = loadEngine();
  X.config.trouble.suspension.rate = 0.9;
  X.config.trouble.suspension.from = { month: 9, day: 1 };
  X.config.trouble.suspension.to = { month: 10, day: 5 };
  let away = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = toRound(seed, 'summer', { X });
    const nominee = s.binds.find((b) => b.key === 'nominate');
    while (s.phase !== 'stage') {
      const { state, events } = X.engine.apply(s, X.engine.actions(s)[0]);
      assert.ok(!events.some((e) => e.type === 'sponsorBroken' && e.bindKey === 'nominate'));
      if (nominee && events.some((e) => e.type === 'suspended' && e.singerId === nominee.singerId)) away += 1;
      s = state;
    }
  }
  assert.ok(away >= 5, String(away));
});

test('(6) 夏フェス：8月の3枚が1〜3位で、動員は順位ごとの幅の中。1位の当たりの確率だけ2倍（上限 0.95。企画の決まりと掛け合わせる）。勢いの高い人が1位になりやすい', () => {
  const { crowd, prob } = config.season.fest;
  let top = 0;
  let n = 0;
  const firsts = { capped: 0, doubled: 0, back: 0 };
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = toRound(seed, 'summer');
    const cards = cardsOf(s);
    assert.equal(cards.length, 3);
    assert.deepEqual(s.season.fest.map((x) => x.singerId).sort(), cards.map((c) => c.singerId).sort());
    s.season.fest.forEach((x, i) => assert.ok(x.crowd >= crowd[i][0] && x.crowd <= crowd[i][1] && round(x.crowd) === x.crowd, `${x.crowd}`));
    assert.ok(s.season.fest[0].crowd > s.season.fest[1].crowd && s.season.fest[1].crowd > s.season.fest[2].crowd);
    const best = Math.max(...cards.map((c) => singer(s, c.singerId).buzz));
    n += 1;
    if (singer(s, s.season.fest[0].singerId).buzz === best) top += 1;
    const off = Object.assign({}, s, { season: { fest: null, trend: null } });
    for (const c of E.view(s).booking.rows[0].cards) {
      const tier = B.tiers.find((t) => t.key === c.tier);
      const rank = s.season.fest.findIndex((x) => x.singerId === c.singerId) + 1;
      assert.deepEqual(plain(c.fest), { rank, crowd: s.season.fest[rank - 1].crowd });
      const plainOdds = D.plan.odds(off, singer(s, c.singerId), 'openers', tier); // 企画の決まりだけ
      if (rank > 1) assert.deepEqual([c.prob, c.value], [plainOdds.prob, plainOdds.value]);
      else if (plainOdds.prob === 0) {
        // 当たりなしの企画でも、1位は当たりが戻る（もとの段の数 × 2）
        assert.ok(c.prob >= Math.min(0.95, tier.prob * prob) - 1e-9 && c.value >= tier.value);
        firsts.back += 1;
      } else {
        assert.equal(c.value, plainOdds.value);
        assert.ok(Math.abs(c.prob - Math.min(0.95, (plainOdds.prob >= 0.95 ? 1 : plainOdds.prob) * prob)) < 1e-9, `${c.prob} ${plainOdds.prob}`);
        firsts[c.prob === 0.95 ? 'capped' : 'doubled'] += 1;
      }
    }
  }
  assert.ok(top / n >= 0.4 && top / n <= 0.75, `勢いのいちばんの人が1位 ${top}/${n}`);
  assert.ok(Object.values(firsts).every((x) => x > 10), JSON.stringify(firsts));
});

// 素の数から見た、流行り kind に合う歌手か（曲のジャンルか、その世代への届き方が strongAt 以上）
const inTrend = (kind, x) => (kind.who.genres ? kind.who.genres.includes(x.genre) : kind.who.gens.some((g) => x.reach[config.generations.findIndex((y) => y.key === g)] >= config.show.fatigue.strongAt));

test('(7) 流行り：8つがどれも出る。去年と同じにならない（避けられない年を除く）。合う人が毎年1〜2枚で、上乗せだけ2倍。企画の相手と同じジャンルはなるべく避ける。イベント枠の効き目は流行りに合う人に付く', () => {
  const kinds = config.season.trend.kinds;
  const seen = {};
  const count = { repeat: 0, years: 0, theme: 0, back: 0, feature: 0 };
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = E.create({ seed });
    let last = null;
    while (s.phase !== 'ending' && s.year <= 3) {
      if (s.phase === 'booking' && s.booking.round === 'trend' && s.booking.stage === 'pick') {
        const kind = kinds.find((k) => k.key === s.season.trend);
        seen[kind.key] = (seen[kind.key] || 0) + 1;
        count.years += 1;
        if (kind.key === last) count.repeat += 1;
        last = kind.key;
        const theme = D.plan.themeOf(s);
        if (theme.who && (kind.who.genres || []).some((g) => (theme.who.genres || []).includes(g))) count.theme += 1;
        const v = E.view(s);
        assert.deepEqual(plain(v.trend), plain({ key: kind.key, title: kind.title, who: kind.who }));
        const fits = v.booking.rows[0].cards.filter((c) => inTrend(kind, singer(s, c.singerId)));
        assert.ok(fits.length >= 1 && fits.length <= 2, `seed ${seed} ${s.year}年目：合う人 ${fits.length}`);
        const off = Object.assign({}, s, { season: { fest: s.season.fest, trend: null } });
        for (const c of v.booking.rows[0].cards) {
          const tier = B.tiers.find((t) => t.key === c.tier);
          const o = D.plan.odds(off, singer(s, c.singerId), 'feature', tier);
          if (!fits.includes(c)) assert.deepEqual([c.prob, c.value], [o.prob, o.value]);
          else if (o.prob === 0) {
            assert.deepEqual([c.prob, c.value], [tier.prob, tier.value * 2]);
            count.back += 1;
          } else assert.deepEqual([c.prob, c.value], [o.prob, o.value * 2]);
        }
      }
      if (s.phase === 'order') {
        const v = E.view(s).order;
        const at = singer(s, s.order[v.featureIndex]);
        assert.equal(v.featureFit, inTrend(kinds.find((k) => k.key === s.season.trend), at));
        if (v.featureFit) count.feature += 1;
      }
      if (s.phase === 'result') assert.equal(s.history[s.history.length - 1].trend, s.season.trend);
      s = next(s);
    }
  }
  assert.deepEqual(Object.keys(seen).sort(), plain(kinds.map((k) => k.key)).sort());
  assert.ok(Object.values(seen).every((x) => x >= 10), JSON.stringify(seen));
  assert.ok(count.repeat <= count.years * 0.02 && count.theme <= count.years * 0.02 && count.back > 5 && count.feature > 50, JSON.stringify(count));
});

test('(7) 流行りの引き方：合う人のいる種類だけから。去年と同じもの・企画の相手と同じジャンルを避け、残らなければ順に緩める', () => {
  const kinds = config.season.trend.kinds;
  const base = toRound(1, 'trend');
  const with_ = (theme, trend) => Object.assign({}, base, { choices: Object.assign({}, base.choices, { theme }), history: trend ? [{ year: base.year - 1, trend }] : [] });
  const only = (genres) => base.singers.map((x) => Object.assign({}, x, { genre: genres[0], reach: x.reach.map(() => 0) })).slice(0, 2);
  for (let seed = 1; seed <= 60; seed += 1) {
    const draw = (s, pool) => kinds.find((k) => k.key === D.season.drawTrend(Object.assign({}, s, { seed }), pool));
    assert.ok(draw(with_('all'), only(['enka'])).key === 'cafe'); // 演歌に合うのは1つだけ
    assert.ok(['hum', 'cafe'].includes(draw(with_('all'), only(['kayo'])).key));
    assert.equal(draw(with_('all', 'cafe'), only(['kayo'])).key, 'hum');
    assert.equal(draw(with_('tear', 'cafe'), only(['kayo'])).key, 'hum'); // 企画の相手と同じジャンルしか残らなければ、去年と同じもの以外
    assert.equal(draw(with_('all', 'cafe'), only(['enka'])).key, 'cafe'); // 合うのが去年と同じものだけなら、それ
    const far = draw(with_('heisei'), base.singers);
    assert.ok(!(far.who.genres || []).some((g) => ['y90', 'y00', 'y10'].includes(g)), far.key);
  }
});

test('(8) 本筋の乱数：1年目は 5/26 の proceed の前まで、T-730 の終わりと同じ state（足した項目・替えた文のほか）。夏フェス・流行り・候補を決めても、本筋の位置が動かない', () => {
  const want = JSON.parse(readFileSync(new URL('./fixtures/t730-may.json', import.meta.url), 'utf8')); // 57cf1a2（T-730 の終わり）で、同じ歩き方をして取った
  const old = loadEngine(); // 値だけ T-730 の終わりに戻したエンジン（T-739 で変えた、5/26 までの state に入る値）
  old.config.producer.targetStart = 34;
  old.config.sponsor.options.find((o) => o.id === 's1').binds[0].value = 2;
  for (const [seed, print] of Object.entries(want)) assert.deepEqual(plain(mayPrint(old, toMay(old, Number(seed)))), print, `seed ${seed}`);
  // その日に入る前と後で乱数の位置が同じ：前の日から1歩で開くように日だけを進めた state で見る
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'offer') {
      const day = D.calendar.eventDays().find((e) => ['summer', 'trend'].includes(e.key) && !s.done.includes(e.key));
      if (s.phase === 'year' && s.done.includes('booking') && day) {
        const eve = Object.assign({}, s, { day: day.day - 1 });
        const { state } = E.apply(eve, { type: 'advance' });
        assert.equal(state.booking.round, day.key);
        assert.equal(state.rng, eve.rng, day.key);
      }
      s = next(s);
    }
  }
});

test('(9) 履歴：夏フェスと流行りが、その日の主な話で1行ずつ（どちらも kind world）。世の中の動きの文は、流行り・夏フェスと食いちがわない（行の数は8つのまま）', () => {
  assert.equal(config.ambient.world.length, 8);
  for (const text of config.ambient.world) assert.ok(!/フェス|ブーム|はや|流行|年代/.test(text), text);
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'result') s = next(s);
    const rows = s.feed.filter((x) => x.kind === 'world' && x.major);
    assert.deepEqual(plain(rows.map((x) => x.dateLabel)), ['8月25日', '9月20日']);
    for (const x of s.season.fest) assert.ok(rows[0].text.includes(singer(s, x.singerId).name) && rows[0].text.includes(String(x.crowd)));
    const kind = config.season.trend.kinds.find((k) => k.key === s.season.trend);
    assert.ok(rows[1].text.includes(kind.title) && rows[1].text.includes(kind.text));
    for (const x of rows) assert.ok(!/[{}]/.test(x.text) && !x.alert, x.text);
  }
  // イベントの中身にも同じものが入る
  let s = toRound(3, 'booking');
  const opened = {};
  while (s.phase !== 'offer') {
    const { state, events } = E.apply(s, E.actions(s)[0]);
    for (const e of events) if (e.type === 'eventOpened' && e.key === 'booking') opened[e.scheduled] = [plain(e.detail), plain(state.season)];
    s = state;
  }
  assert.deepEqual(opened.summer[0], { fest: opened.summer[1].fest });
  assert.deepEqual(opened.trend[0], { trend: opened.trend[1].trend });
});

test('(10) 作戦（pickTactic・tactics）はない。おすすめは 推し → 要る人 → ★ → 予想の高い人 で、果たせる約束を守り、残りで払える（seed 1〜150 × 1〜3年目）', () => {
  assert.equal(D.forecast.tactics, undefined);
  assert.equal(config.forecast.tactics, undefined);
  const seen = { stars: 0, opened: 0, needed: 0, skipped: 0 };
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'ending' && s.year <= 3) {
      if (s.phase === 'booking' && s.booking.stage === 'pick') {
        const label = `seed ${seed} ${s.year}年目 ${s.booking.round}`;
        assert.ok(!E.actions(s).some((a) => a.type === 'pickTactic') && E.apply(s, { type: 'pickTactic', tactic: 'rec' }).events[0].type === 'rejected');
        const v = E.view(s).booking;
        assert.equal(v.tactics, undefined);
        assert.deepEqual(plain(v.recommended), { picks: plain(s.booking.rec) });
        assert.deepEqual(plain(Object.fromEntries(s.booking.rows.map((r) => [r.key, r.picks]))), plain(s.booking.rec), label);
        const picked = cardsOf(s).filter((c) => s.booking.rec[c.row].includes(c.singerId));
        const nominee = cardsOf(s).filter((c) => D.binds.nominatedBy(s, c.singerId));
        for (const c of nominee) assert.ok(picked.some((x) => x.singerId === c.singerId), label);
        if (!nominee.length) assert.ok(v.leftAfter >= 0, `${label}：残り ${v.leftAfter}`);
        const goal = D.binds.demands(s, s.singers.filter((x) => D.booking.isBooked(s, x.id))).filter((x) => x.ok).length;
        assert.ok(v.demands.filter((x) => x.ok).length >= goal, label);
        seen.opened += 1;
        if (picked.some((c) => c.needed)) seen.needed += 1;
        for (const r of s.booking.rows) {
          const stars = r.cards.filter((c) => c.star);
          if (!stars.length) continue;
          if (r.cards.some((c) => c.star && s.booking.rec[r.key].includes(c.singerId))) seen.stars += 1;
          else seen.skipped += 1; // 約束に要る人・払える人を先にした行
        }
      }
      s = next(s);
    }
  }
  assert.ok(seen.stars > seen.skipped * 10 && seen.needed > 0, JSON.stringify(seen));
});

test('(10) ★：5月は企画ごとの決まり、8月は1位と推し、9月は流行りに合う人', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 200; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'plan') s = next(s);
    for (const id of s.air.themes) {
      const t = toRound(seed, 'booking', { state: E.apply(s, { type: 'pickTheme', theme: id }).state });
      const theme = D.plan.theme(id);
      kinds.add(id);
      for (const r of E.view(t).booking.rows) {
        const list = r.cards.map((c) => Object.assign({}, c, { s: singer(t, c.singerId) }));
        const max = (of) => (l) => (l.length ? [l.reduce((a, b) => (of(b) > of(a) ? b : a))] : []);
        const want = {
          tear: (l) => l.filter((c) => ['enka', 'kayo'].includes(c.s.genre)),
          heisei: (l) => l.filter((c) => ['y90', 'y00', 'y10'].includes(c.s.genre)),
          next: (l) => l.filter((c) => c.s.appearances < config.tiers[1].minAppearances),
          finale: (l) => max((c) => c.value)(l.filter((c) => r.key === 'ootori' && c.prob >= 0.5)),
          longshot: (l) => l.filter((c) => c.tier === 'longshot'),
          open: max((c) => c.prob), // T-739：いちばん安い札 → いちばん当たりやすい札
          all: max((c) => c.prob),
          rivalry: max((c) => c.s.stability),
          set: (l) => l.filter((c) => ['enka', 'kayo', 'y20', 'now'].includes(c.s.genre)).slice(0, 1),
        }[theme.id](list);
        const stars = t.booking.rows.find((x) => x.key === r.key).cards.filter((c) => c.star).map((c) => c.singerId);
        assert.deepEqual(plain(stars), plain(want.map((c) => c.singerId)), `seed ${seed} ${id} ${r.key}`);
      }
    }
  }
  assert.equal(kinds.size, 9);
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = toRound(seed, 'summer');
    for (const c of cardsOf(s)) assert.equal(c.star, s.season.fest[0].singerId === c.singerId || D.binds.nominatedBy(s, c.singerId) !== null);
    const t = toRound(seed, 'trend', { state: s });
    for (const c of cardsOf(t)) assert.equal(c.star, inTrend(config.season.trend.kinds.find((k) => k.key === t.season.trend), singer(t, c.singerId)));
  }
});

test('○組以上：3回の当たりの合計で数える。now はいままでの数、got は9月を回し終わるまで null（先に届けば true）。回した回数は bookingRounds に入り、知らせの待ちは回した回数だけ', () => {
  const seen = { early: 0, late: 0, miss: 0 };
  for (let seed = 1; seed <= 200; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'plan') s = next(s);
    if (!s.air.themes.includes('all')) continue;
    s = E.apply(s, { type: 'pickTheme', theme: 'all' }).state;
    let total = 0;
    let rounds = 0;
    while (s.phase !== 'offer') {
      const was = s;
      const { state, events } = E.apply(s, E.actions(s)[0]);
      s = state;
      if (s.phase === 'booking') {
        const spun = events.find((e) => e.type === 'bookingSpun');
        if (spun) {
          total += spun.spins.filter((x) => x.hit).length;
          rounds += 1;
          assert.equal(spun.round, s.booking.round);
        }
        const last = s.booking.round === 'trend' && s.booking.stage === 'spun';
        const { need, value } = { need: 4, value: 1.5 };
        assert.deepEqual(plain(E.view(s).booking.bonus), { need, value, now: total, got: total >= need ? true : last ? false : null }, `seed ${seed}`);
        if (last) seen[total < need ? 'miss' : was.hitCount >= need ? 'early' : 'late'] += 1;
      }
    }
    assert.equal(s.hitCount, total);
    assert.equal(s.counts.spins.bookingRounds, rounds);
    const more = Object.assign({}, s, { counts: Object.assign({}, s.counts, { spins: Object.assign({}, s.counts.spins, { bookingRounds: rounds + 1 }) }) });
    assert.ok(Math.abs(E.yearSeconds(more) - E.yearSeconds(s) - config.timing.noticeHold) < 1e-9);
  }
  assert.ok(Object.values(seen).every((x) => x > 0), JSON.stringify(seen));
});

test('保存：年の始めの state は season・shown が空、bookingRounds が 0。前の版（回534 の形）の年の始めから、新しい暦で1年続けられ、次の年も保存できる', () => {
  const s = E.create({ seed: 5 });
  assert.deepEqual(plain([s.season, s.shown, s.counts.spins.bookingRounds]), [{ fest: null, trend: null }, [], 0]);
  const old = JSON.parse(readFileSync(new URL('../flow/fixtures/r534-save.json', import.meta.url), 'utf8'));
  const made = plain(D.save.toRun(s));
  delete made.season;
  delete made.shown;
  delete made.counts.spins.bookingRounds;
  for (const run of Object.values(old).map((text) => D.save.parse(text).run).concat(made)) {
    assert.ok(!('season' in run) && !('shown' in run) && !('bookingRounds' in run.counts.spins));
    let t = D.save.resume(run);
    assert.ok(t, '読めない');
    const year = t.year;
    const opened = [];
    while (t.year === year && t.phase !== 'ending') {
      const { state, events } = E.apply(t, E.actions(t)[0]);
      for (const e of events) if (e.type === 'eventOpened' && e.scheduled) opened.push(e.scheduled);
      t = state;
    }
    assert.deepEqual(opened, ['booking', 'summer', 'trend']);
    if (t.phase !== 'ending') assert.deepEqual(plain(D.save.resume(D.save.toRun(t))), plain(t));
  }
  for (const [key, bad] of [['season', null], ['season', { fest: 1, trend: null }], ['season', { fest: null, trend: 3 }], ['shown', [1]]]) assert.equal(D.save.resume(Object.assign(plain(D.save.toRun(s)), { [key]: bad })), null, key);
});

test('出演交渉の回を開いた state は、もとの state を書き換えず、同じ state なら同じ候補・順位・流行り', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    for (const key of Object.keys(SEASON_ROUNDS)) {
      const s = toRound(seed, key);
      const copy = JSON.stringify(s);
      assert.equal(JSON.stringify(toRound(seed, key)), copy);
      E.view(s);
      E.board(s);
      assert.equal(JSON.stringify(s), copy);
      assert.equal(byPhase(s), key);
    }
  }
});
