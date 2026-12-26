'use strict';
// 企画書16.8「歌手選びは1枠3人まで」（D-086・D-087）の箇条書きから書いたテスト（持ち主：qa。M7 の回506a）。
//
// 期待値は企画書16.8 の文と PO の決定から決めた。実装の出力は写していない。数は企画書から写す（5行、3人まで、本命 70%・+1、対抗 40%・+2.5、大穴 15%・+8、
// ひと言の札は2つまで、8種）。config を書き換えるのは足場（当たりの確率を0か1にする・起きる回数を変える・ほかのできごとを止める）だけ。
// 読むのは view と actions と events。state は書き換えない（読むのは、去年外した歌手の記録 grudges と、世代の取りこぼしの係数を数える所だけ。注を付けた）。
// 約束の api.md 12.9 が企画書より細かく決めている所（秋の約束の行の札の入れかえ、控えがいないときの札の移動）は、その場に注を付けた。
//
// お金と約束（声がけ料・残り・調整費・違約金・引退宣言・活動自粛・急上昇）の決まりは、uta-booking・uta-promise・uta-farewell・uta-suspend が見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');
const PL = require('./uta-plan-driver.js');

const { D, plain, r1, EPS, byType, load, scaffold, apply, stepAction, reach } = M;

// ---------------------------------------------------------------------------
// 企画書16.8 から写した数と言葉
// ---------------------------------------------------------------------------
const ROWS = [
  { key: 'openers', label: 'はじめの2組', take: 2 },
  { key: 'midpoint', label: '中締め', take: 1 },
  { key: 'feature', label: 'イベント枠', take: 1 },
  { key: 'tori', label: 'トリ', take: 1 },
  { key: 'ootori', label: '大トリ', take: 1 },
];
const TIERS = [
  { key: 'favorite', prob: 0.7, value: 1 }, // 本命
  { key: 'rival', prob: 0.4, value: 2.5 }, // 対抗
  { key: 'longshot', prob: 0.15, value: 8 }, // 大穴
];
const LABELS = ['重鎮', '企画に合う', '若者に人気', '全世代に人気', '急上昇の予感', '化けるかも', 'お騒がせ', '安定感'];
const CAST = 8;
const COMBOS = [[], ['s1', 's2'], ['s1', 's3'], ['s1', 's4'], ['s2', 's3'], ['s2', 's4'], ['s3', 's4']];

// ---------------------------------------------------------------------------
// 道具
// ---------------------------------------------------------------------------
const askable = (c) => c.state === 'free' || c.state === 'held';
const matches = (bind, q) => (!bind.genres.length || bind.genres.includes(q.genre)) && (!bind.tiers.length || bind.tiers.includes(q.tier));
const bindsOf = (E, s) => plain(E.view(s).policy.binds);
const singersOf = (E, s) => new Map(plain(E.view(s).singers).map((q) => [q.id, q]));
const offerRows = (E, s) => plain(E.view(s).offer.rows);

// スポンサー営業で契約を want にそろえながら、主ボタン（打診はおまかせ）で phase まで進める
function go(E, state, phase, want, onStep) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}）`);
    if (s.phase === 'sponsor' && want) {
      // 2社までなので、外してから足す
      for (const picked of [true, false]) {
        for (const o of E.view(s).sponsor.options) if (!!o.picked === picked && want.includes(o.id) !== picked) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
      }
    }
    const a = stepAction(E, s);
    const r = apply(E, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// seeds × years 年の、出演交渉を開いたところを fn に渡す
function eachBooking(x, seeds, years, fn, onStep) {
  const { E } = x;
  for (let seed = 1; seed <= seeds; seed += 1) {
    const want = COMBOS[seed % COMBOS.length];
    let s = E.create({ seed });
    for (let year = 1; year <= years; year += 1) {
      s = go(E, s, 'booking', want, onStep);
      fn(s, `seed ${seed} ${year}年目`, seed);
      s = go(E, s, 'result', want, onStep);
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
}

// seats 人までを pool から選んで、足りない組数 lacks（[{ bind, lack }]）を全部埋められるか（選ぶ・選ばないを全部たどる。1人は当てはまる要求の全部に数える）
function canFill(lacks, pool, seats) {
  let at = new Set([`${lacks.map((x) => x.lack).join()}|${seats}`]);
  for (const q of pool) {
    const hit = lacks.map((x) => (matches(x.bind, q) ? 1 : 0));
    if (!hit.includes(1)) continue;
    for (const key of [...at]) {
      const [l, n] = key.split('|');
      if (Number(n) === 0) continue;
      at.add(`${l.split(',').map((v, i) => Math.max(0, Number(v) - hit[i])).join()}|${Number(n) - 1}`);
    }
  }
  return [...at].some((key) => key.split('|')[0].split(',').every((v) => Number(v) === 0));
}

// ---------------------------------------------------------------------------
// 春：出演交渉
// ---------------------------------------------------------------------------

test('16.8・16.9 春は5行（はじめの2組は3人から2人、中締め・イベント枠・トリ・大トリは3人から1人）。行の中は人気の高い順に本命・対抗・大穴、1人は1行だけ、札の確率と上乗せは 70%・+1／40%・+2.5／15%・+8 に今年の企画の決まりを入れた数', () => {
  const x = load(scaffold.keepGoing);
  const seen = { years: 0, short: 0, full: 0, themes: new Set() };
  eachBooking(x, 120, 3, (s, where) => {
    const v = x.E.view(s);
    const rows = plain(v.booking.rows);
    assert.deepEqual(rows.map((r) => [r.key, r.label, r.take]), ROWS.map((r) => [r.key, r.label, r.take]), where);
    const singers = singersOf(x.E, s);
    const theme = v.policy.theme.id;
    seen.themes.add(theme);
    const all = [];
    for (const row of rows) {
      assert.ok(row.cards.length >= 1 && row.cards.length <= 3, `${where} ${row.label}：${row.cards.length}人`);
      assert.ok(row.cards.length >= row.take, `${where} ${row.label}：選べる数より札が少ない`);
      row.cards.forEach((c, i) => {
        all.push(c.singerId);
        const want = PL.expectedOdds(x.Dopa, theme, singers.get(c.singerId), row.key, TIERS[i].key); // 16.9：企画の決まりを入れたあとの数
        assert.deepEqual([c.tier, c.prob, c.value], [TIERS[i].key, want.prob, want.value], `${where} ${theme} ${row.label} ${i + 1}枚目の段と数`);
        if (i) assert.ok(singers.get(row.cards[i - 1].singerId).popularity >= singers.get(c.singerId).popularity, `${where} ${row.label}：人気の高い順でない`);
        assert.ok(c.labels.length >= 1 && c.labels.length <= 2, `${where}：ひと言の札が ${c.labels.length} 個`);
        for (const l of c.labels) assert.ok(LABELS.includes(l.label), `${where}：知らない札 ${l.label}`);
      });
    }
    assert.equal(new Set(all).size, all.length, `${where}：1人が2つの行にいる`);
    // 「顔ぶれが足りない年は3人より少なくてよい」：15枚に足りないのは、出せる歌手を使い切ったときだけ（去年約束を破られた歌手は出せない。16.7）
    const angry = new Set(s.grudges.filter((g) => g.year === s.year - 1).map((g) => g.singerId));
    const usable = v.singers.filter((q) => !angry.has(q.id)).length;
    assert.equal(all.length, Math.min(15, usable), `${where}：出せる歌手 ${usable} 人なのに札が ${all.length} 枚`);
    seen.years += 1;
    seen[all.length < 15 ? 'short' : 'full'] += 1;
    // 押せるのは候補の札だけ（歌手の一覧から探す操作はない）
    for (const a of x.E.actions(s)) {
      assert.ok(['proceed', 'toggleCandidate', 'pickTier'].includes(a.type), `${where}：${a.type}`);
      if (a.type === 'toggleCandidate') assert.ok(all.includes(a.singerId), `${where}：札にない歌手を押せる`);
    }
  });
  assert.ok(seen.years >= 300 && seen.short >= 1 && seen.full >= 300 && seen.themes.size === PL.THEME_IDS.length, `${JSON.stringify(seen)} 企画 ${[...seen.themes]}`);
});

test('16.8・16.9 ひと言の札の意味：「企画に合う」は今年の企画の相手の歌手、「重鎮」は大御所か大トリの貫禄、「お騒がせ」はお騒がせの持ち味にだけ付き、8種の札はどれも使われる', () => {
  const x = load();
  const used = new Set();
  const seen = { theme: 0, veteran: 0, scandal: 0 };
  eachBooking(x, 240, 1, (s, where) => {
    const singers = singersOf(x.E, s);
    const theme = x.E.view(s).policy.theme.id;
    for (const c of P.bookingCards(x.E, s)) {
      const q = singers.get(c.singerId);
      for (const l of c.labels) {
        used.add(l.label);
        const trait = q.trait ? q.trait.key : null;
        if (l.label === '企画に合う') { assert.ok(q.themeFit && PL.fits(x.Dopa, theme, q), `${where} ${theme} ${q.name}：企画に合わないのに札`); seen.theme += 1; }
        if (l.label === '重鎮') { assert.ok(q.tier === 'veteran' || trait === 'closer', `${where} ${q.name}：重鎮`); seen.veteran += 1; }
        if (l.label === 'お騒がせ') { assert.equal(trait, 'scandal', `${where} ${q.name}：お騒がせ`); seen.scandal += 1; }
      }
    }
  });
  assert.deepEqual([...used].sort(), LABELS.slice().sort());
  assert.ok(seen.theme >= 50 && seen.veteran >= 30 && seen.scandal >= 20, JSON.stringify(seen));
});

test('16.8 開いたときにおすすめが選ばれている。選んだ札をもう一度押すと空き（9月に探す）になり、秋の打診にその枠の行ができる', () => {
  const x = load(scaffold.quiet);
  const SLOT_KEYS = ['opener1', 'opener2', 'midpoint', 'feature', 'tori', 'ootori'];
  let one = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = go(x.E, x.E.create({ seed }), 'booking');
    const picked = P.pickedIds(x.E, s);
    assert.ok(picked.length >= 1, `seed ${seed}：おすすめが選ばれていない`);
    // 1人だけ空ける
    const id = picked[seed % picked.length];
    const slot = x.E.view(s).booking.slots.find((q) => q.singerId === id).key;
    const t = P.toggle(x.E, s, id);
    assert.deepEqual(P.pickedIds(x.E, t).sort(), picked.filter((q) => q !== id).sort(), `seed ${seed}：もう一度押しても空かない`);
    const offer = go(x.E, P.closeBooking(x.E, t).state, 'offer');
    const keys = offerRows(x.E, offer).map((r) => r.key);
    assert.equal(keys.length, CAST - (picked.length - 1), `seed ${seed}`);
    // はじめの2組の片方を空けると、残った1人は1組目に入るので、空く枠は2組目（api.md 12.9）
    const want = slot.startsWith('opener') && picked.length >= 2 ? 'opener2' : slot;
    assert.ok(keys.includes(want), `seed ${seed}：空けた枠 ${want} の行がない（${keys}）`);
    one += 1;
    // 全部空ける：6つの枠と、枠でない2つの位置で8行
    const none = go(x.E, P.closeBooking(x.E, P.clearPicks(x.E, s)).state, 'offer');
    const all = offerRows(x.E, none).map((r) => r.key);
    assert.equal(all.length, CAST, `seed ${seed}`);
    for (const k of SLOT_KEYS) assert.ok(all.includes(k), `seed ${seed}：${k} の行がない`);
  }
  assert.equal(one, 40);
});

test('16.8 列の見出し（本命・対抗・大穴）を押すと、その列でまとめて選ぶ。指名の枠はそのまま', () => {
  const x = load(scaffold.keepGoing);
  const seen = { rows: 0, nominee: 0 };
  eachBooking(x, 70, 2, (s, where) => {
    let t = s;
    for (const [at, tier] of [TIERS[2], TIERS[0], TIERS[1], TIERS[2]].entries()) {
      t = apply(x.E, t, { type: 'pickTier', tier: tier.key }).state;
      for (const row of plain(x.E.view(t).booking.rows)) {
        const picked = row.cards.filter((c) => c.picked);
        const nominee = row.cards.filter((c) => c.nominatedBy);
        assert.equal(picked.length, row.take, `${where} ${row.label}：列で選んだあとの数（${at}）`);
        for (const n of nominee) assert.ok(n.picked, `${where} ${row.label}：列を押したら指名が外れた`);
        if (nominee.length) { seen.nominee += 1; continue; }
        const card = row.cards.find((c) => c.tier === tier.key);
        if (!card) continue; // その段の札がない行（顔ぶれが足りない年）
        assert.ok(card.picked, `${where} ${row.label}：${tier.key} の札が選ばれていない`);
        seen.rows += 1;
      }
    }
  });
  assert.ok(seen.rows >= 1500 && seen.nominee >= 100, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 出演交渉のスロット
// ---------------------------------------------------------------------------

test('16.8・16.9 「回す」は選んだ歌手のうち当たりのある札の分だけ、1人に1回（連チャンはない。当たりなしの札は回さないが、出演は決まる）。当たりと確率・上乗せは札の数字のまま。結果を見せてから次へ進み、結果の段は proceed だけの知らせ（タップを増やさない）', () => {
  const x = load();
  const { E, Dopa } = x;
  const seen = { spins: 0, hit: 0, miss: 0, none: 0, offOnly: 0, offCard: 0 };
  // 16.9：当たりなしの札は回らないので、回る数が減った分シードを 80 → 160 に（下限はそのまま）
  for (let seed = 1; seed <= 160; seed += 1) {
    let s = go(E, E.create({ seed }), 'booking');
    const rnd = D.mulberry32(seed);
    for (const c of P.bookingCards(E, s)) if (rnd() < 0.2) s = P.toggle(E, s, c.singerId);
    if (seed % 9 === 0) s = P.clearPicks(E, s);
    const cards = P.bookingCards(E, s);
    const picked = cards.filter((c) => c.picked);
    const before = plain(E.view(s).budget);
    const spinning = picked.filter((c) => c.prob > 0); // 16.9：当たりなしの札は回さない
    seen.offCard += picked.length - spinning.length;
    const r = apply(E, s, { type: 'proceed' });
    if (!spinning.length) {
      assert.equal(byType(r.events, 'bookingSpun').length, 0, `seed ${seed}：当たりのある札を選んでいないのに回った`);
      assert.notEqual(r.state.phase, 'booking', `seed ${seed}：回す札がなければ、そのまま閉じる`);
      // 当たりなしでも出演は決まる
      const closed = byType(r.events, 'bookingClosed');
      assert.deepEqual(plain(closed.flatMap((e) => e.picks)).map((p) => p.singerId).sort(), picked.map((c) => c.singerId).sort(), `seed ${seed}：当たりなしの歌手の出演が決まっていない`);
      seen[picked.length ? 'offOnly' : 'none'] += 1;
      continue;
    }
    const spun = byType(r.events, 'bookingSpun');
    assert.equal(spun.length, 1, `seed ${seed}`);
    const spins = plain(spun[0].spins);
    assert.deepEqual(spins.map((q) => q.singerId).sort(), spinning.map((c) => c.singerId).sort(), `seed ${seed}：当たりのある札の歌手と回した歌手が違う`);
    for (const q of spins) {
      const c = spinning.find((p) => p.singerId === q.singerId);
      assert.deepEqual([q.prob, q.value], [c.prob, c.value], `seed ${seed}：札の数と違う`);
      assert.equal(q.hit, new Set(q.reels).size === 1, `seed ${seed}：当たりは3つそろう ${q.reels}`);
      seen.spins += 1;
      seen[q.hit ? 'hit' : 'miss'] += 1;
    }
    assert.equal(r.state.phase, 'booking', `seed ${seed}：結果を見せていない`);
    const v = E.view(r.state);
    assert.deepEqual(plain(v.booking.spins), spins, `seed ${seed}：view の結果`);
    assert.deepEqual(plain(E.actions(r.state)), [{ type: 'proceed' }], `seed ${seed}：回したあとに選び直せる`);
    assert.deepEqual(plain(v.notice), { only: true, holdSec: Dopa.config.timing.noticeHold }, `seed ${seed}：知らせだけの画面でない`);
    assert.deepEqual(plain(v.budget), before, `seed ${seed}：回しただけでお金が動いた`);
    const end = apply(E, r.state, { type: 'proceed' });
    assert.equal(byType(end.events, 'bookingSpun').length, 0, `seed ${seed}：もう一度回った`);
    assert.notEqual(end.state.phase, 'booking', `seed ${seed}`);
    assert.deepEqual(plain(byType(end.events, 'bookingClosed')[0].picks).map((p) => p.singerId).sort(), picked.map((c) => c.singerId).sort(), `seed ${seed}：出演が決まった歌手`);
  }
  assert.ok(seen.spins >= 300 && seen.hit >= 50 && seen.miss >= 50 && seen.none >= 5 && seen.offCard >= 30, JSON.stringify(seen));
});

test('16.8・16.9 当たる割合は札の確率のとおり（いつもの数は本命 70%・対抗 40%・大穴 15%。企画で変わった札は、変わった確率のとおり）', () => {
  const x = load();
  // 段と札の確率ごとに数える（16.9：企画の決まりで確率が変わる。当たりなしの札は回らない）
  const count = new Map();
  // 指名の歌手は列でまとめて選ぶときも残る。指名を出す会社が開いたときに選ばれる年が増えた（T-708）ので 500 → 700、
  // 企画で確率が変わる年の分が分かれるので（16.9）700 → 1100（下限はそのまま）
  for (let seed = 1; seed <= 1100; seed += 1) {
    const s = go(x.E, x.E.create({ seed }), 'booking');
    for (const t of TIERS) {
      const picked = apply(x.E, s, { type: 'pickTier', tier: t.key }).state;
      const events = apply(x.E, picked, { type: 'proceed' }).events;
      for (const q of byType(events, 'bookingSpun').flatMap((e) => Array.from(e.spins))) {
        if (q.tier !== t.key) continue;
        const key = `${t.key}|${q.prob}`;
        const c = count.get(key) || { tier: t.key, prob: q.prob, n: 0, hit: 0 };
        c.n += 1;
        if (q.hit) c.hit += 1;
        count.set(key, c);
      }
    }
  }
  for (const c of count.values()) {
    assert.ok(c.prob > 0, `当たりなしの札が回った（${c.tier}）`);
    const rate = c.hit / c.n;
    const bound = 4 * Math.sqrt((c.prob * (1 - c.prob)) / c.n);
    if (c.n >= 100) assert.ok(Math.abs(rate - c.prob) <= bound, `${c.tier} ${c.prob}：${rate.toFixed(3)}（±${bound.toFixed(3)}・${c.n}回）`);
  }
  for (const t of TIERS) {
    const base = count.get(`${t.key}|${t.prob}`);
    assert.ok(base && base.n >= 2500, `${t.key} のいつもの数の札 ${base && base.n}`);
  }
  const changed = [...count.values()].filter((c) => c.prob !== PL.BASE[c.tier].prob && c.n >= 100);
  assert.ok(changed.length >= 3, `確率の変わった札を確かめた組 ${changed.length}`);
});

// 同じ操作で、当たりの確率だけを 1（全部当たり）とほぼ 0（全部外れ）にした2つのエンジン（乱数を引く数は同じ）。
// 16.9 から、確率 0 の札は「当たりなし」で回らない（乱数も引かない）ので、外れの側は 0 でなく、まず当たらない小さな数にする。
// 確率の上限（0.95）も外さないと、全部当たりにならない。企画の決まりで当たりなしになる札（大トリ以外など）は、どちらの側でも回らない
const sureHit = (c) => { for (const t of c.booking.tiers) t.prob = 1; c.plan.probMax = 1; };
const sureMiss = (c) => { for (const t of c.booking.tiers) t.prob = 1e-5; }; // 札の確率は小数6桁に丸めるので、0 にならない小さな数

test('16.8・16.9 外れても損はなく出演は決まる。当たれば本番のその歌手の時間の視聴率が札の数字どおり上がる（世代の取りこぼしで減らさない）。出来とほかの歌手の時間は変わらない（「○組以上当たると」の年だけは、番組全体にその分が足る）', () => {
  const on = load(scaffold.quiet, sureHit);
  const off = load(scaffold.quiet, sureMiss);
  const top = on.Dopa.config.show.clamp[1];
  const seen = { acts: 0, shortfall: 0, longshot: 0, clamped: 0, off: 0, bonus: 0, ura: 0 };
  // 16.9：当たりなしの札と当たりなしの年があるので 60 → 90（下限はそのまま）
  for (let seed = 1; seed <= 90; seed += 1) {
    let a = go(on.E, on.E.create({ seed }), 'booking');
    let b = go(off.E, off.E.create({ seed }), 'booking');
    const theme = on.E.view(a).policy.theme.id;
    const rival = on.E.view(a).air.rival.key;
    const tier = TIERS[seed % 3];
    a = apply(on.E, a, { type: 'pickTier', tier: tier.key }).state;
    b = apply(off.E, b, { type: 'pickTier', tier: tier.key }).state;
    const cards = new Map(P.bookingCards(on.E, a).filter((c) => c.picked).map((c) => [c.singerId, c]));
    a = P.closeBooking(on.E, a).state;
    b = P.closeBooking(off.E, b).state;
    // 本番の前まで、お金も出場者も同じ
    while (a.phase !== 'show') {
      assert.equal(a.phase, b.phase, `seed ${seed}`);
      assert.deepEqual(plain(on.E.view(a).budget), plain(off.E.view(b).budget), `seed ${seed} ${a.phase}：外れで損をした`);
      const act = stepAction(on.E, a);
      a = apply(on.E, a, act).state;
      b = apply(off.E, b, act).state;
    }
    const va = plain(on.E.view(a).show.slots);
    const factor = on.Dopa.show.shortfallFactor(a); // 世代の取りこぼしの係数（数えるためだけに読む）
    for (const [id, c] of cards) {
      const hit = va.find((q) => q.singerId === id);
      const miss = plain(off.E.view(b).show.slots).find((q) => q.singerId === id);
      assert.ok(hit && miss, `seed ${seed}：出演交渉の歌手が本番にいない`);
      assert.equal(hit.hitBoost, c.value, `seed ${seed}：本番の行の上乗せ`);
      assert.equal(miss.hitBoost, 0);
      if (c.value === 0) seen.off += 1;
    }
    const winners = [...cards].filter(([, c]) => c.value > 0).map(([id]) => id);
    const lines = plain(on.E.view(a).show.extras).filter((t) => t.includes('出演交渉の当たり'));
    assert.equal(lines.length, winners.length ? 1 : 0, `seed ${seed}：当たりの知らせ`);
    for (const id of winners) assert.ok(lines[0].includes(M.singerOf(on.E, a, id).name), `seed ${seed}：当たりの名前`);
    // 16.9「全員が主役」：当たった組が決まりの数以上なら、番組全体にも足る
    const hits = theme === 'all' ? PL.ruleOf(PL.themeOf(on.Dopa, 'all'), (r) => r.kind === 'hits', '○組以上') : null;
    const bonus = hits && winners.length >= hits.atLeast ? hits.value : 0;
    if (bonus) seen.bonus += 1;
    while (on.E.actions(a).some((q) => q.type === 'perform')) {
      const ra = apply(on.E, a, { type: 'perform' });
      const rb = apply(off.E, b, { type: 'perform' });
      const p = byType(ra.events, 'performed')[0];
      const q = byType(rb.events, 'performed')[0];
      assert.deepEqual([p.singerId, p.grade, p.score], [q.singerId, q.grade, q.score], `seed ${seed}：当たりで出来が変わった`);
      const c = cards.get(p.singerId);
      assert.equal(p.hitBoost, c ? c.value : 0, `seed ${seed}`);
      p.curve.forEach((point, i) => {
        const diff = point.us - q.curve[i].us;
        // 裏がドラマ一挙放送の年は、当たった歌手の時間は取られない分も足る（16.9）
        const kept = c && c.value > 0 ? PL.hitKeepsUra(on.Dopa, rival, point.minute) * factor : 0;
        if (kept) seen.ura += 1;
        const want = (c ? c.value : 0) + bonus + kept;
        if (!want) assert.ok(Math.abs(diff) < EPS, `seed ${seed}：当たっていない歌手の時間が変わった ${diff}`);
        else if (point.us >= top - 0.05) seen.clamped += 1; // 視聴率の上の端
        else assert.ok(Math.abs(diff - want) <= 0.1 + 1e-6, `seed ${seed} ${theme}：+${want.toFixed(2)} のはずが ${diff.toFixed(2)}（取りこぼしの係数 ${factor}）`);
      });
      if (c && c.value > 0) {
        seen.acts += 1;
        if (factor < 1 - 1e-6) seen.shortfall += 1;
        if (c.tier === 'longshot') seen.longshot += 1;
      }
      a = ra.state;
      b = rb.state;
    }
  }
  assert.ok(seen.acts >= 250 && seen.shortfall >= 20 && seen.longshot >= 60 && seen.off >= 20 && seen.bonus >= 2 && seen.ura >= 20, JSON.stringify(seen));
});

test('16.8 上乗せは今年だけ。取り消し・活動自粛・ほかの場での引退・降板で来られなくなったら消える（代役に引き継がない）。曲順で枠を動かしただけなら残る', () => {
  const seen = { release: 0, suspend: 0, away: 0, substitute: 0, shrink: 0, moved: 0, next: 0 };
  // 本番を最後まで歌わせて、singerId → 上乗せ
  const boosts = (E, state) => {
    let s = state;
    const out = new Map();
    while (E.actions(s).some((a) => a.type === 'perform')) {
      const r = apply(E, s, { type: 'perform' });
      for (const e of byType(r.events, 'performed')) out.set(e.singerId, e.hitBoost);
      s = r.state;
    }
    return { out, state: s };
  };
  const hitOf = (E, s, id) => { const q = M.singerOf(E, s, id); return q ? q.hit : null; };
  const cases = [
    { name: 'release', x: load(scaffold.quiet, scaffold.keepGoing, sureHit) },
    { name: 'suspend', x: load(scaffold.quiet, scaffold.keepGoing, sureHit, scaffold.alwaysSuspend, (c) => { c.trouble.suspension.to = { month: 9, day: 4 }; }) },
    { name: 'away', x: load(scaffold.quiet, scaffold.keepGoing, sureHit, scaffold.allAnnounce, scaffold.neverComes) },
    { name: 'trouble', x: load(scaffold.keepGoing, sureHit, scaffold.manyTroubles, scaffold.noSuspend) },
  ];
  for (const { name, x } of cases) {
    // 16.9：当たりなしの札の年があるので 60 → 90（下限はそのまま）
    for (let seed = 1; seed <= 90; seed += 1) {
      let s = name === 'away' ? M.yearStart(x.E, seed, 2) : x.E.create({ seed });
      if (!s) continue;
      s = reach(x.E, s, 'booking');
      if (name === 'away') s = M.bookHinted(x.E, s, seed);
      const booked = new Map(P.bookingCards(x.E, s).filter((c) => c.picked).map((c) => [c.singerId, c.value]));
      s = P.closeBooking(x.E, s).state;
      const gone = new Set();
      const subs = new Set();
      const note = (before, a, r) => {
        for (const e of byType(r.events, 'suspended')) if (booked.has(e.singerId)) { gone.add(e.singerId); seen.suspend += 1; }
        for (const e of byType(r.events, 'retireAnnounced')) if (e.away && booked.has(e.singerId)) { gone.add(e.singerId); seen.away += 1; }
        for (const e of byType(r.events, 'troubleResolved')) {
          if (e.subId) subs.add(e.subId);
          if (booked.has(e.singerId)) { gone.add(e.singerId); seen[e.subId ? 'substitute' : 'shrink'] += 1; }
        }
      };
      // 降板の手当ては、年の番号で詰める・代役を交互に選ぶ
      const go2 = (from, phase) => {
        let t = from;
        for (let n = 0; t.phase !== phase; n += 1) {
          assert.ok(n <= D.STEP_CAP);
          const a = (t.phase === 'trouble' && seed % 2 && x.E.actions(t).find((q) => q.type === 'substitute')) || stepAction(x.E, t);
          const r = apply(x.E, t, a);
          note(t, a, r);
          t = r.state;
        }
        return t;
      };
      s = go2(s, 'offer');
      if (name === 'release') {
        const id = [...booked.keys()].find((q) => booked.get(q) > 0 && x.E.actions(s).some((a) => a.type === 'releaseBooking' && a.singerId === q)); // 当たりのある札の歌手（16.9）
        if (!id) continue;
        assert.ok(hitOf(x.E, s, id), `seed ${seed}：当たりの印がない`);
        s = apply(x.E, s, { type: 'releaseBooking', singerId: id }).state;
        gone.add(id);
        seen.release += 1;
      }
      s = go2(s, 'order');
      // 枠を1つ動かす（降りた・来ない歌手でない2人）
      const ids = plain(x.E.view(s).order.slots).map((q) => q.singerId);
      const at = ids.findIndex((id) => booked.has(id) && !gone.has(id));
      if (seed % 2 && at >= 0) {
        const to = (at + 1) % ids.length;
        s = apply(x.E, s, { type: 'swap', a: Math.min(at, to), b: Math.max(at, to) }).state;
        seen.moved += 1;
      }
      s = go2(s, 'show');
      for (const id of gone) {
        const q = M.singerOf(x.E, s, id);
        if (q) assert.equal(q.hit, null, `seed ${seed} ${name}：来られなくなったのに当たりの印が残った`);
      }
      const lines = plain(x.E.view(s).show.extras).filter((t) => t.includes('出演交渉の当たり')).join();
      for (const id of gone) assert.ok(!lines.includes(M.singerOf(x.E, s, id) ? M.singerOf(x.E, s, id).name : `\u0000${id}`), `seed ${seed} ${name}：知らせに名前が残った`);
      const end = boosts(x.E, s);
      for (const id of gone) assert.ok(!end.out.has(id), `seed ${seed} ${name}：来られない歌手が歌った`);
      for (const [id, v] of end.out) {
        const want = booked.has(id) && !gone.has(id) && !subs.has(id) ? booked.get(id) : 0;
        assert.equal(v, want, `seed ${seed} ${name}：本番の上乗せ（${subs.has(id) ? '代役' : '出場者'}）`);
      }
      const after = reach(x.E, end.state, 'result');
      if (x.E.actions(after).some((a) => a.type === 'nextYear')) {
        const next = apply(x.E, after, { type: 'nextYear' }).state;
        for (const q of x.E.view(next).singers) assert.equal(q.hit, null, `seed ${seed}：翌年に当たりの印が残った`);
        seen.next += 1;
      }
    }
  }
  assert.ok(seen.release >= 40 && seen.suspend >= 40 && seen.away >= 3 && seen.substitute >= 10 && seen.shrink >= 3 && seen.moved >= 80 && seen.next >= 150, JSON.stringify(seen));
});

test('16.8 「急上昇の予感」の札が付いた歌手は、本当に急上昇しやすい（急上昇の起きる回数は変えない）', (t) => {
  // 足場：急上昇を少し増やして数を集める。比べる相手は、札の付いた歌手の重みをなくした（1倍）エンジン
  const more = (c) => { c.momentumKinds.find((k) => k.key === 'surge').weight = 2; };
  const run = (configure) => {
    const x = load(scaffold.quiet, more, configure);
    const n = { marked: 0, markedHit: 0, other: 0, otherHit: 0, total: 0, years: 0 };
    for (let seed = 1; seed <= 400; seed += 1) {
      let s = go(x.E, x.E.create({ seed }), 'booking');
      const cards = P.bookingCards(x.E, s);
      const hit = new Set();
      s = go(x.E, P.closeBooking(x.E, s).state, 'result', null, (b, a, r) => byType(r.events, 'surged').forEach((e) => { hit.add(e.singerId); n.total += 1; }));
      n.years += 1;
      for (const c of cards) {
        const k = c.labels.some((l) => l.label === '急上昇の予感') ? 'marked' : 'other';
        n[k] += 1;
        if (hit.has(c.singerId)) n[`${k}Hit`] += 1;
      }
    }
    return n;
  };
  const real = run(() => {});
  const flat = run((c) => { c.momentumKinds.find((k) => k.key === 'surge').likely = 1; });
  const ratio = (n) => (n.markedHit / n.marked) / (n.otherHit / n.other);
  t.diagnostic(`急上昇の割合（札あり／なし）${ratio(real).toFixed(2)} 倍（重みなしなら ${ratio(flat).toFixed(2)} 倍）。1年の回数 ${(real.total / real.years).toFixed(2)}／${(flat.total / flat.years).toFixed(2)}`);
  assert.ok(real.marked >= 1000 && real.markedHit >= 100, JSON.stringify(real));
  assert.ok(ratio(real) >= 1.8, `札の付いた歌手が急上昇しやすくない ${ratio(real)}`);
  assert.ok(ratio(flat) < 1.4, `足場：重みがなければ差は小さいはず ${ratio(flat)}`);
  const count = (real.total / real.years) / (flat.total / flat.years);
  assert.ok(count > 0.95 && count < 1.05, `急上昇の回数が変わった ${count}`);
});

// ---------------------------------------------------------------------------
// スポンサーの縛り
// ---------------------------------------------------------------------------

test('16.8 指名の歌手は必ずその枠の候補に入り（枠が自由な指名も、どれかの行に）、出演の要求は候補の中から選んで必ず果たせる。当てはまる札には約束の印', () => {
  const x = load(scaffold.keepGoing);
  const seen = { slot: 0, free: 0, demand: 0, two: 0 };
  eachBooking(x, 200, 3, (s, where) => {
    const singers = singersOf(x.E, s);
    const rows = plain(x.E.view(s).booking.rows);
    const binds = bindsOf(x.E, s);
    const nominees = [];
    for (const b of binds.filter((q) => q.key === 'nominate' && !q.off)) {
      const row = rows.find((r) => r.cards.some((c) => c.singerId === b.singerId));
      if (!row) { assert.ok(s.grudges.some((g) => g.singerId === b.singerId), `${where}：指名の歌手が候補にいない`); continue; }
      nominees.push(b.singerId);
      assert.ok(row.cards.find((c) => c.singerId === b.singerId).nominatedBy, `${where}：指名の印がない`);
      if (b.slot) { assert.equal(row.key, b.slot, `${where}：指名の枠と違う行`); seen.slot += 1; } else seen.free += 1;
    }
    const demands = binds.filter((q) => q.key === 'castCount');
    if (!demands.length) return;
    for (const c of P.bookingCards(x.E, s)) {
      const want = demands.filter((b) => matches(b, singers.get(c.singerId))).map((b) => b.sponsorId);
      assert.deepEqual(plain(c.demandedBy).sort(), want.sort(), `${where}：約束の印`);
    }
    // 行ごとの選び方（指名は外さない）の全部の組み合わせに、要求を全部果たせるものがある
    let reach = new Set([demands.map(() => 0).join()]);
    for (const r of rows) {
      const ids = r.cards.map((c) => c.singerId);
      const must = ids.filter((id) => nominees.includes(id));
      const ways = [];
      for (let mask = 0; mask < 1 << ids.length; mask += 1) {
        const pick = ids.filter((id, i) => mask & (1 << i));
        const take = ROWS.find((q) => q.key === r.key).take;
        if (pick.length <= take && must.every((id) => pick.includes(id))) ways.push(demands.map((b) => pick.filter((id) => matches(b, singers.get(id))).length));
      }
      const next = new Set();
      for (const a of reach) for (const w of ways) next.add(a.split(',').map((v, i) => Number(v) + w[i]).join());
      reach = next;
    }
    assert.ok([...reach].some((key) => demands.every((b, i) => Number(key.split(',')[i]) >= b.value)), `${where}：候補の中から要求を果たせない ${JSON.stringify(demands)}`);
    seen.demand += 1;
    if (demands.length === 2) seen.two += 1;
  });
  assert.ok(seen.slot >= 100 && seen.free >= 50 && seen.demand >= 200 && seen.two >= 20, JSON.stringify(seen));
});

// 出演交渉の選び方をでたらめに変えて、「このままでは足りなくなる」（demands の ok が false）と、実際に秋の空きで足りるかを比べる
let alarms = null;
function scanAlarms() {
  if (alarms) return alarms;
  const x = load(scaffold.keepGoing);
  const out = { n: 0, short: 0, enough: 0, missed: [], extra: [] };
  const rnd = D.mulberry32(5);
  eachBooking(x, 200, 2, (s0, where, seed) => {
    const demands = bindsOf(x.E, s0).filter((q) => q.key === 'castCount');
    if (!demands.length) return;
    for (let k = 0; k < 12; k += 1) {
      let s = P.clearPicks(x.E, s0);
      for (const c of P.bookingCards(x.E, s)) if (rnd() < 0.5) s = P.toggle(x.E, s, c.singerId);
      const v = x.E.view(s);
      const singers = plain(v.singers);
      const picked = P.pickedIds(x.E, s);
      const lacks = demands.map((bind) => ({ bind, lack: Math.max(0, bind.value - singers.filter((q) => picked.includes(q.id) && matches(bind, q)).length) }));
      // 秋に呼べる歌手（選んでいない歌手。去年約束を破られた歌手は断りやすいだけで呼べる）
      const can = canFill(lacks, singers.filter((q) => !picked.includes(q.id)), CAST - picked.length);
      const warned = plain(v.booking.demands).some((d) => !d.ok);
      out.n += 1;
      out[can ? 'enough' : 'short'] += 1;
      const at = `${where}（seed ${seed}、契約 ${COMBOS[seed % COMBOS.length]}）選んだ ${picked.join()} 秋の空き ${CAST - picked.length} 足りない数 ${lacks.map((q) => q.lack).join('と')}`;
      if (!can && !warned) out.missed.push(at);
      if (can && warned) out.extra.push(at);
    }
  });
  alarms = out;
  return out;
}

test('16.8 春に約束の歌手を選ばず、秋の空きだけでは足りなくなるときは、その場で知らせる（選ぶことはできる）', () => {
  const a = scanAlarms();
  assert.ok(a.n >= 2000 && a.short >= 50, `${a.n}・足りなくなる ${a.short}`);
  assert.equal(a.missed.length, 0, `知らせない例 ${a.missed.length}：${a.missed[0]}`);
});

test('16.8 秋の空きで足りるときは「足りなくなる」と知らせない（1人が2社の要求に当てはまる数え方も含めて）', () => {
  const a = scanAlarms();
  assert.ok(a.enough >= 2000, `${a.enough}`);
  assert.equal(a.extra.length, 0, `足りるのに知らせた例 ${a.extra.length}／${a.enough}：${a.extra[0]}`);
});

test('16.8 秋に足りない数ぎりぎりになった歌手は断らない：安く頼んで断られ続けても、打診を開いたときに果たせた約束は果たせる', () => {
  const x = load(scaffold.quiet);
  const seen = { walks: 0, declined: 0, tight: 0 };
  for (let seed = 1; seed <= 300; seed += 1) {
    const want = [['s4'], ['s3', 's4'], ['s1', 's3'], ['s2', 's4']][seed % 4];
    let s = go(x.E, x.E.create({ seed }), 'booking', want);
    s = go(x.E, P.closeBooking(x.E, P.clearPicks(x.E, s)).state, 'offer');
    const demands = bindsOf(x.E, s).filter((q) => q.key === 'castCount');
    if (!demands.length) continue;
    const all = plain(x.E.view(s).singers);
    if (!canFill(demands.map((bind) => ({ bind, lack: bind.value })), all.filter((q) => !q.suspended && !q.retireAway && !q.retiring), CAST)) continue;
    const rnd = D.mulberry32(seed);
    seen.walks += 1;
    for (let n = 0; n < 200; n += 1) {
      const v = x.E.view(s);
      const need = plain(v.offer.demands).filter((d) => d.lack > 0);
      if (!need.length) break;
      assert.ok(need.every((d) => d.ok), `seed ${seed}：果たせたはずの約束が果たせなくなった`);
      const cards = P.offerCards(x.E, s).filter((c) => askable(c) && c.demandedBy.length);
      assert.ok(cards.length, `seed ${seed}：足りないのに、当てはまる札がない（足りない ${JSON.stringify(need)}）`);
      const singers = singersOf(x.E, s);
      for (const d of need) {
        const bind = demands.find((b) => b.sponsorId === d.sponsorId);
        // まだ頼める当てはまる歌手（断った歌手は state の記録で数える）
        const left = [...singers.values()].filter((q) => matches(bind, q) && !q.cast && !q.suspended && !q.retireAway && !s.offers.declined.includes(q.id));
        const open = cards.filter((c) => matches(bind, singers.get(c.singerId)));
        // 当てはまる歌手の残りが足りない組数以下なら、その札は断る確率がなく、頼めば必ず受ける（保留もない）
        if (left.length <= d.lack) {
          for (const c of open) {
            seen.tight += 1;
            for (const f of Object.keys(c.refusal)) assert.equal(c.refusal[f].p, 0, `seed ${seed}：ぎりぎりの歌手が断る（${c.singerId} ${f}）`);
            assert.equal(byType(apply(x.E, s, { type: 'offer', singerId: c.singerId, fee: 'low' }).events, 'offered')[0].answer, 'accept', `seed ${seed}：ぎりぎりの歌手が受けない`);
          }
        }
      }
      const c = cards[Math.floor(rnd() * cards.length)];
      const r = apply(x.E, s, { type: 'offer', singerId: c.singerId, fee: 'low' });
      if (byType(r.events, 'offered')[0].answer === 'decline') seen.declined += 1;
      s = r.state;
    }
    for (const d of plain(x.E.view(s).offer.demands)) assert.equal(d.lack, 0, `seed ${seed}：約束が果たせなかった ${JSON.stringify(d)}`);
  }
  assert.ok(seen.walks >= 200 && seen.declined >= 200 && seen.tight >= 10, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 秋：打診
// ---------------------------------------------------------------------------

test('16.8 秋は空いている枠ごとに1行・3人まで（ふつうは2行）。声がけ済みの歌手は行の外の顔。頼めるのは札の歌手だけで、当たりの上乗せはなく、相場と断られる確率を見せる', () => {
  const x = load(scaffold.keepGoing);
  const seen = { opens: 0, two: 0, auto: 0 };
  for (let seed = 1; seed <= 100; seed += 1) {
    const want = COMBOS[seed % COMBOS.length];
    let s = x.E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      s = go(x.E, s, 'offer', want);
      const where = `seed ${seed} ${year}年目`;
      const v = x.E.view(s);
      const rows = plain(v.offer.rows);
      const booked = plain(v.singers).filter((q) => q.booked && q.cast).map((q) => q.id);
      assert.equal(rows.length, CAST - booked.length, `${where}：行の数`);
      assert.deepEqual(plain(v.offer.booked).map((b) => b.singerId).sort(), booked.slice().sort(), `${where}：声がけ済みの顔`);
      const ids = rows.flatMap((r) => r.cards.map((c) => c.singerId));
      assert.equal(new Set(ids).size, ids.length, `${where}：1人が2枚`);
      assert.ok(!ids.some((id) => booked.includes(id)), `${where}：声がけ済みの歌手が札にいる`);
      const singers = singersOf(x.E, s);
      for (const row of rows) {
        assert.ok(row.cards.length >= 1 && row.cards.length <= 3, `${where} ${row.label}：${row.cards.length}人`);
        assert.ok(row.cards.some(askable), `${where} ${row.label}：頼める人がいない`);
        for (const c of row.cards) {
          assert.ok(!('prob' in c) && !('value' in c) && !('tier' in c), `${where}：秋の札に当たりの確率・上乗せ`);
          assert.equal(c.refusal.standard.amount, singers.get(c.singerId).fee, `${where}：相場`);
          assert.ok(c.refusal.standard.p >= 0 && c.refusal.standard.p <= 1);
          assert.equal(c.boost !== null, !!singers.get(c.singerId).surged, `${where}：上乗せの数は今年の話題の歌手だけ`);
        }
      }
      const open = new Set(P.offerCards(x.E, s).filter(askable).map((c) => c.singerId));
      for (const a of x.E.actions(s)) if (a.singerId && a.type !== 'releaseBooking') assert.ok(open.has(a.singerId), `${where}：札にない歌手に ${a.type}`);
      for (const q of v.singers) {
        if (ids.includes(q.id)) continue;
        assert.ok(M.isRejected(x.E.apply(s, { type: 'offer', singerId: q.id, fee: 'high' })), `${where}：札にない ${q.name} に頼めた`);
      }
      seen.opens += 1;
      if (rows.length === 2) seen.two += 1;
      // おまかせで残りを埋める：決まった歌手は、その行の札の歌手
      const full = apply(x.E, s, { type: 'autoOffer' }).state;
      const after = offerRows(x.E, full);
      assert.equal(x.E.view(full).offer.count, CAST, `${where}：おまかせでそろわない`);
      for (const r of after) {
        assert.ok(r.filledBy && r.cards.some((c) => c.singerId === r.filledBy), `${where}：行の歌手`);
        assert.ok(r.cards.length <= 3, `${where}`);
        seen.auto += 1;
      }
      s = go(x.E, full, 'result', want);
      if (!x.E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(x.E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.opens >= 180 && seen.two / seen.opens >= 0.8, `ふつうは2行 ${JSON.stringify(seen)}`);
});

test('16.8 秋の候補の優先順：引退を宣言した歌手と今年急上昇した歌手は、ほかの歌手より先に札に出る（約束が足りない年は除いて見る）', (t) => {
  // 足場は更迭をなくすだけ（起きる回数はそのまま）。優先の歌手が札の枠（行×3）より少ない年は、全員が札に出るはず
  const x = load(scaffold.keepGoing);
  const seen = { opens: 0, retiring: 0, surged: 0 };
  const missing = [];
  for (let seed = 1; seed <= 1000; seed += 1) {
    let s = M.yearStart(x.E, seed, 2);
    if (!s) continue;
    s = reach(x.E, s, 'booking');
    s = reach(x.E, P.closeBooking(x.E, s).state, 'offer');
    const v = x.E.view(s);
    if (plain(v.offer.demands).some((d) => d.lack > 0)) continue;
    const cards = P.offerCards(x.E, s);
    const first = plain(v.singers).filter((q) => !q.cast && !q.booked && !q.suspended && !q.retireAway && (q.retiring || q.surged));
    if (first.length > v.offer.rows.length * 3) continue;
    seen.opens += 1;
    for (const q of first) {
      seen[q.retiring ? 'retiring' : 'surged'] += 1;
      if (!cards.some((c) => c.singerId === q.id)) missing.push(`seed ${seed} 2年目：${q.retiring ? '引退を宣言した' : '今年急上昇した'} ${q.id}（優先の歌手 ${first.map((p) => p.id)}。行 ${v.offer.rows.length}・札 ${cards.map((c) => c.singerId)}）`);
    }
  }
  t.diagnostic(`見た打診 ${seen.opens}、引退を宣言 ${seen.retiring}、今年の話題 ${seen.surged}、札に出ない ${missing.length}`);
  assert.ok(seen.opens >= 500 && seen.retiring >= 100 && seen.surged >= 100, JSON.stringify(seen));
  assert.equal(missing.length, 0, `優先の歌手が札にいない ${missing.length}：${missing[0]}`);
});

test('16.8 約束が足りない行には、当てはまる歌手を2人以上出す（いるだけ）。当てはまる札には約束の印', () => {
  const x = load(scaffold.keepGoing);
  const seen = { rows: 0, two: 0, opens: 0 };
  for (let seed = 1; seed <= 300; seed += 1) {
    const want = [['s4'], ['s3', 's4'], ['s1', 's3'], ['s2', 's4'], ['s1', 's4']][seed % 5];
    let s = go(x.E, x.E.create({ seed }), 'booking', want);
    // 半分は全部空け、半分はおすすめのうち当てはまる歌手を外す（どちらも遊ぶ人ができる選び方）
    const demands0 = bindsOf(x.E, s).filter((q) => q.key === 'castCount');
    if (seed % 2) s = P.clearPicks(x.E, s);
    else for (const c of P.bookingCards(x.E, s)) if (c.picked && c.demandedBy.length && !c.nominatedBy) s = P.toggle(x.E, s, c.singerId);
    if (!demands0.length) continue;
    s = go(x.E, P.closeBooking(x.E, s).state, 'offer');
    const v = x.E.view(s);
    const lacking = plain(v.offer.demands).filter((d) => d.lack > 0);
    if (!lacking.length) continue;
    seen.opens += 1;
    const demands = bindsOf(x.E, s).filter((q) => q.key === 'castCount');
    const singers = singersOf(x.E, s);
    const cards = P.offerCards(x.E, s);
    const shown = new Set(cards.map((c) => c.singerId));
    // まだ札に出ていない、呼べる歌手
    const hidden = [...singers.values()].filter((q) => !q.cast && !q.suspended && !q.retireAway && !shown.has(q.id));
    const rows = offerRows(x.E, s);
    assert.ok(rows.some((r) => r.demand), `seed ${seed}：約束が足りないのに、約束の行がない`);
    for (const row of rows.filter((r) => r.demand)) {
      const hits = (bind) => row.cards.filter((c) => matches(bind, singers.get(c.singerId))).length;
      const best = lacking.map((d) => demands.find((b) => b.sponsorId === d.sponsorId)).filter((b) => hits(b) >= 1);
      assert.ok(best.length, `seed ${seed} ${row.label}：約束の行に当てはまる歌手がいない`);
      seen.rows += 1;
      const ok = best.some((b) => hits(b) >= 2 || !hidden.some((q) => matches(b, q)));
      assert.ok(ok, `seed ${seed} ${row.label}：当てはまる歌手が1人だけ（札にまだ出ていない当てはまる歌手がいる）`);
      if (best.some((b) => hits(b) >= 2)) seen.two += 1;
    }
  }
  assert.ok(seen.opens >= 150 && seen.rows >= 200 && seen.two >= 150, JSON.stringify(seen));
});

// 打診の画面を、安い提示ででたらめに頼んで歩き、1手ごとに札の動きを集める
let walked = null;
function walkCards() {
  if (walked) return walked;
  const x = load(scaffold.quiet);
  const out = { offers: 0, declined: 0, held: 0, stayed: 0, demandSwap: 0, refill: 0, moved: [], refillBad: [], heldBad: [] };
  const rnd = D.mulberry32(9);
  for (let seed = 1; seed <= 600; seed += 1) {
    const want = COMBOS[seed % COMBOS.length];
    let s = go(x.E, x.E.create({ seed }), 'booking', want);
    if (seed % 2) s = P.clearPicks(x.E, s);
    s = go(x.E, P.closeBooking(x.E, s).state, 'offer');
    for (let k = 0; k < 60 && x.E.view(s).offer.count < CAST; k += 1) {
      const acts = x.E.actions(s).filter((a) => a.type === 'offer' && a.fee === 'low');
      if (!acts.length) break;
      const a = acts[Math.floor(rnd() * acts.length)];
      const before = offerRows(x.E, s);
      const r = apply(x.E, s, a);
      const answer = byType(r.events, 'offered')[0].answer;
      const after = offerRows(x.E, r.state);
      out.offers += 1;
      if (answer === 'decline') out.declined += 1;
      for (const old of before) {
        const now = after.find((q) => q.key === old.key);
        if (now.filledBy) continue;
        const at = `seed ${seed} 契約 ${want} ${old.label} ${k + 1}手目（${a.singerId} に ${answer}）：${old.cards.map((c) => `${c.singerId}:${c.state}`)} → ${now.cards.map((c) => `${c.singerId}:${c.state}`)}`;
        const gone = (c) => c.singerId === a.singerId && answer === 'decline';
        const others = old.cards.filter((c) => askable(c) && !(c.singerId === a.singerId && answer !== 'hold'));
        if (answer === 'hold') {
          const i = old.cards.findIndex((c) => c.singerId === a.singerId);
          if (i >= 0) {
            out.held += 1;
            if (!now.cards[i] || now.cards[i].singerId !== a.singerId || now.cards[i].state !== 'held') out.heldBad.push(at);
          }
        }
        if (!others.length) {
          // 行に頼める歌手がいなくなった：次の3人に入れかわる
          if (!old.cards.some(askable)) continue;
          out.refill += 1;
          if (!now.cards.length || now.cards.length > 3 || now.cards.some((c) => !askable(c))) out.refillBad.push(at);
          continue;
        }
        old.cards.forEach((c, i) => {
          if (c.state !== 'declined' && !gone(c)) return;
          if (now.cards[i] && now.cards[i].singerId === c.singerId && now.cards[i].state === 'declined') { out.stayed += 1; return; }
          // 例外（api.md 12.9 の F3）：約束の行は、当てはまる頼める札がなくなると、断られた札を次の当てはまる歌手に替える（「約束が足りない行には2人以上」と
          // 両立しないため。札が3枚で埋まっている行だけ起きる）
          if (now.demand && now.cards[i] && now.cards[i].demandedBy.length) { out.demandSwap += 1; return; }
          // 例外（F2 の控えがいないとき）：頼める歌手がみんな札にいて、ほかの行の札を移した
          const shown = new Set(after.flatMap((q) => q.cards.map((z) => z.singerId)));
          const hidden = plain(x.E.view(r.state).singers).filter((q) => !q.cast && !q.booked && !q.suspended && !q.retireAway && !shown.has(q.id) && !r.state.offers.declined.includes(q.id));
          if (!hidden.length) return;
          out.moved.push(at);
        });
      }
      s = r.state;
    }
  }
  walked = out;
  return out;
}

test('16.8 保留の歌手の札はその場に残ってもう一度頼める。行に頼める歌手がいなくなったら、次の3人（頼める歌手）に入れかわる', () => {
  const w = walkCards();
  assert.ok(w.held >= 100 && w.refill >= 100, `保留 ${w.held}・入れかえ ${w.refill}`);
  assert.equal(w.heldBad.length, 0, `保留の札が動いた ${w.heldBad.length}：${w.heldBad[0]}`);
  assert.equal(w.refillBad.length, 0, `入れかえがおかしい ${w.refillBad.length}：${w.refillBad[0]}`);
});

test('16.8 断られた歌手の札はその場に残して「断られた」と出す（位置を動かさない。行に頼める歌手がいるあいだ）', () => {
  const w = walkCards();
  assert.ok(w.declined >= 1000 && w.stayed >= 500, `お断り ${w.declined}・残った ${w.stayed}`);
  assert.equal(w.moved.length, 0, `断られた札が消えた・動いた ${w.moved.length}（お断り ${w.declined} 回。約束の行の入れかえ ${w.demandSwap} は除く）：${w.moved[0]}`);
});

test('16.8 秋に決まった歌手は、最初の曲順でその枠の位置にいる。約束ではないので、動かしても調整費はない', () => {
  const x = load(scaffold.quiet);
  const seen = { placed: 0, pos: 0, swapped: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = go(x.E, x.E.create({ seed }), 'booking');
    if (seed % 2) for (const id of P.pickedIds(x.E, s).slice(0, 3)) s = P.toggle(x.E, s, id);
    const slotAt = Object.fromEntries(plain(x.E.view(s).booking.slots).map((q) => [q.key, q.index]));
    s = go(x.E, P.closeBooking(x.E, s).state, 'offer');
    s = apply(x.E, s, { type: 'autoOffer' }).state;
    const rows = offerRows(x.E, s);
    s = go(x.E, s, 'order');
    const order = plain(x.E.view(s).order.slots);
    assert.equal(order.length, CAST, `seed ${seed}`);
    for (const r of rows) {
      const index = slotAt[r.key] || Number(r.label.replace('番目', ''));
      assert.ok(index >= 1 && index <= CAST, `seed ${seed}：${r.key} の位置が分からない`);
      if (!slotAt[r.key]) seen.pos += 1;
      if (order[index - 1].singerId !== r.filledBy) {
        // ラストステージの歌手は大トリを求める（16.7）
        assert.ok(order.some((q) => M.singerOf(x.E, s, q.singerId).lastStage), `seed ${seed}：${r.label} の歌手が ${index} 番目にいない`);
        continue;
      }
      seen.placed += 1;
    }
    const free = rows.map((r) => order.findIndex((q) => q.singerId === r.filledBy));
    if (free.length >= 2) {
      const t = apply(x.E, s, { type: 'swap', a: Math.min(free[0], free[1]), b: Math.max(free[0], free[1]) }).state;
      assert.deepEqual(plain(x.E.view(t).order.adjust), [], `seed ${seed}：打診の歌手を動かして調整費`);
      assert.equal(x.E.view(t).order.adjustCost, 0);
      seen.swapped += 1;
    }
  }
  assert.ok(seen.placed >= 150 && seen.pos >= 60 && seen.swapped >= 50, JSON.stringify(seen));
});

test('16.8 ほかの画面も歌手を選ばせるときは3人まで：代役の候補も、ケチ進行の「安い歌手に替える」の相手も3人まで（同じ歌手は1度だけ）', () => {
  // 足場：降板を増やし、打診は高い提示でそろえてケチ進行を作る
  const x = load(scaffold.keepGoing, scaffold.manyTroubles);
  const seen = { trouble: 0, cut: 0, pairs: 0 };
  for (let seed = 1; seed <= 250; seed += 1) {
    let s = x.E.create({ seed });
    for (let n = 0; s.phase !== 'result'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      const v = x.E.view(s);
      if (s.phase === 'trouble') {
        const ids = plain(v.trouble.candidates).map((c) => c.singerId);
        assert.ok(ids.length <= 3 && new Set(ids).size === ids.length, `seed ${seed}：代役 ${ids}`);
        assert.ok(x.E.actions(s).filter((a) => a.type === 'substitute').length <= 3, `seed ${seed}`);
        seen.trouble += 1;
      }
      if (s.phase === 'cut') {
        const opts = plain(v.cut.options).filter((o) => o.kind === 'singer').map((o) => String(o.id).split(':').slice(1));
        assert.ok(opts.length <= 3, `seed ${seed}：安い歌手に替える ${opts.length} 組`);
        for (const k of [0, 1]) assert.equal(new Set(opts.map((o) => o[k])).size, opts.length, `seed ${seed}：同じ歌手が2回`);
        if (opts.length) { seen.cut += 1; seen.pairs += opts.length; }
      }
      let a = stepAction(x.E, s);
      if (s.phase === 'offer' && v.offer.count < CAST) {
        const high = x.E.actions(s).filter((q) => q.type === 'offer' && q.fee === 'high');
        const fee = new Map(v.singers.map((q) => [q.id, q.fee]));
        high.sort((p, q) => fee.get(q.singerId) - fee.get(p.singerId));
        a = high[0] || a;
      }
      s = apply(x.E, s, a).state;
    }
  }
  assert.ok(seen.trouble >= 100 && seen.cut >= 30 && seen.pairs >= 40, JSON.stringify(seen));
});
