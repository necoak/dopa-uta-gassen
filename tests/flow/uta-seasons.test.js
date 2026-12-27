'use strict';
// 企画書16.12「歌手選びを1年に分ける」（D-093。PO の決定 D-094・D-095・D-096・D-097）の文から書いたテスト（持ち主：qa。T-740）。
//
// 期待値は企画書16.12 の表と箇条書き、D-093〜D-096、docs/api.md 12.12（4回のつながり・★の付け方の表）から決めた。実装の出力は写していない。
// 読むのは view・board・actions・events と、歌手の素の数（届き方 reach。view の singers）。config は数（世代の「強く」の線・演出の効くジャンル・
// 動員の幅・当たりの段）を読むだけ。config を書き換えるのは足場（起きる回数を変える・当たりの確率を 1 にする・流行りの倍率を 1 にした写しと比べる）だけ。
//
// ここで見るもの：1年の4回の月・枠・視点／★は視点に合う人だけ／1枚に理由1つ／開いたときのおすすめ／1位の確率2倍・流行りの上乗せ2倍（回した結果と
// 本番の数字）／推しは8月／夏フェスと流行りが毎年変わる／約束はかならず果たせる／空けた枠は10月／回534の保存から1年。
// 札の段ごとの確率・上乗せの数は uta-pick.test.js・uta-plan.test.js、指名を破る・撤退は uta-binds.test.js、お金は uta-booking.test.js が見る。
// 見込みが実際の届き方と合うかは uta-forecast.test.js。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');
const PL = require('./uta-plan-driver.js');

const { D, plain, byType, load, scaffold, apply, stepAction, reach } = M;

const CAST = 8;
const COMBOS = [[], ['s1', 's2'], ['s1', 's3'], ['s1', 's4'], ['s2', 's3'], ['s2', 's4'], ['s3', 's4']];
// 企画書16.12 の表（時期・決める枠・視点）
const ROUNDS = [
  { key: 'booking', month: 5, rows: ['ootori', 'tori', 'midpoint'], take: [1, 1, 1], eye: 'theme' },
  { key: 'summer', month: 8, rows: ['openers'], take: [2], eye: 'summer' },
  { key: 'trend', month: 9, rows: ['feature'], take: [1], eye: 'trend' },
];
const OFFER = { key: 'offer', month: 10, eye: 'gens' };
const PACT = 's2'; // 指名を出すのはこの1社だけ（16.12・D-094）

// ---------------------------------------------------------------------------
// 道具
// ---------------------------------------------------------------------------
// スポンサー営業で契約を want にそろえながら、主ボタン（打診はおまかせ）で phase まで進める
function go(E, state, phase, want) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}・${s.year}年目）`);
    if (s.phase === 'sponsor' && want) {
      for (const picked of [true, false]) {
        for (const o of E.view(s).sponsor.options) if (!!o.picked === picked && want.includes(o.id) !== picked) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
      }
    }
    s = apply(E, s, stepAction(E, s)).state;
  }
  return s;
}

// seeds × years 年。出演交渉の回を開くたびに onRound(state, round, where)（返した state で閉じる。なければそのまま）、打診を開いたところで
// onOffer(state, where)
function eachYear(x, seeds, years, opts) {
  const { E } = x;
  for (let seed = 1; seed <= seeds; seed += 1) {
    const want = COMBOS[seed % COMBOS.length];
    let s = E.create({ seed });
    for (let year = 1; year <= years; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      s = go(E, s, 'booking', want);
      const through = P.toOffer(E, s, {
        pick: (t, round) => (opts.onRound ? opts.onRound(t, round, `${where} ${round}`, seed) : t),
        onStep: opts.onStep,
      });
      s = through.state;
      assert.deepEqual(through.rounds, ROUNDS.map((r) => r.key), `${where}：出演交渉の回`);
      if (opts.onOffer) opts.onOffer(s, `${where} 打診`, seed);
      s = go(E, s, 'result', want);
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
}

const singersOf = (E, s) => new Map(plain(E.view(s).singers).map((q) => [q.id, q]));
const nomineesOf = (E, s) => plain(E.view(s).policy.binds).filter((b) => b.key === 'nominate' && !b.off).map((b) => b.singerId);
// 強く届く世代か（届き方の素の数と、config の線）
const strongIn = (Dopa, singer, gen) => singer.reach[Dopa.config.generations.findIndex((g) => g.key === gen)] >= Dopa.config.show.fatigue.strongAt;
// 全角は1、半角は 0.5
const widthOf = (text) => Array.from(text).reduce((a, c) => a + (c.charCodeAt(0) < 0x80 ? 0.5 : 1), 0);

// 5月の視点（今年の企画）に合う札（docs/api.md 12.12 の★の表）。戻り：{ fit: そのまま合う札の id, oneOfRow: true なら行に1枚だけ★ }
function fitMay(Dopa, view, row, singers) {
  const theme = view.policy.theme.id;
  const cards = row.cards;
  const best = (list, f) => { const m = Math.max(...list.map(f)); return list.filter((c) => f(c) === m).map((c) => c.singerId); };
  if (PL.WHO_IDS.includes(theme)) return { fit: cards.filter((c) => PL.fits(Dopa, theme, singers.get(c.singerId))).map((c) => c.singerId), all: true };
  if (theme === 'finale') {
    const sure = cards.filter((c) => c.prob >= 0.5);
    return { fit: row.key === 'ootori' && sure.length ? best(sure, (c) => c.value) : [], all: false };
  }
  if (theme === 'longshot') return { fit: cards.filter((c) => c.tier === 'longshot').map((c) => c.singerId), all: false };
  if (theme === 'all') return { fit: best(cards, (c) => c.prob), all: false };
  if (theme === 'rivalry') return { fit: best(cards, (c) => singers.get(c.singerId).stability), all: false };
  // 歌い出し勝負：★はいちばん当たりやすい札（T-739 で「いちばん安い札」から替えた。PO の指示＝回562-1。文は「8月まで堅く」、光るのは当たり）
  if (theme === 'open') return { fit: best(cards, (c) => c.prob), all: false };
  assert.equal(theme, 'set', `知らない企画 ${theme}`);
  const genres = Dopa.config.stage.options.filter((o) => o.effect.target === 'genres').flatMap((o) => o.effect.genres);
  return { fit: cards.filter((c) => genres.includes(singers.get(c.singerId).genre)).map((c) => c.singerId), all: false };
}

// 理由の形（1枚に1つ・光る行は札の行の中・7字まで）。初出場の札は、札の「初出場」の印（'rookie'）も光る所になる（D-095 (2)）
function checkReason(card, items, where) {
  const r = card.reason;
  assert.ok(r && typeof r.text === 'string' && r.text.length > 0, `${where}：理由がない`);
  assert.ok(widthOf(r.text) <= 7, `${where}：理由が7字をこえる「${r.text}」`);
  assert.equal(typeof r.star, 'boolean', `${where}：★の印`);
  assert.ok(Array.isArray(r.lit) && r.lit.length >= 1, `${where}「${r.text}」：光る行がない`);
  for (const k of r.lit) assert.ok(items.includes(k) || (k === 'rookie' && card.rookie), `${where}「${r.text}」：札にない行 ${k} を光らせる`);
}

// ---------------------------------------------------------------------------
// 1年の4回
// ---------------------------------------------------------------------------

test('16.12 歌手選びは1年に4回：5月は大トリ・トリ・中締め（視点＝今年の企画）、8月ははじめの2組（3組から2組。夏フェスの結果）、9月はイベント枠（3人から1人。流行り）、10月は残り（まだ届いていない世代）。画面の上の4つの段は、いまの回が「いま」', () => {
  const x = load(scaffold.keepGoing);
  const seen = { rounds: 0, offers: 0, two: 0 };
  eachYear(x, 30, 3, {
    onRound: (s, round, where) => {
      const at = ROUNDS.findIndex((r) => r.key === round);
      const def = ROUNDS[at];
      const v = x.E.view(s);
      assert.equal(v.date.month, def.month, `${where}：月`);
      assert.equal(v.booking.eye.key, def.eye, `${where}：視点`);
      assert.ok(v.booking.eye.title && !/[{}]/.test(`${v.booking.eye.lead}${v.booking.eye.title}${v.booking.eye.text}`), `${where}：視点の文に埋め残し`);
      assert.deepEqual(plain(v.booking.rows.map((r) => [r.key, r.take])), def.rows.map((k, i) => [k, def.take[i]]), `${where}：決める枠`);
      for (const r of v.booking.rows) assert.ok(r.cards.length >= 1 && r.cards.length <= 3, `${where}：1行 ${r.cards.length}枚`);
      assert.deepEqual(plain(v.steps.map((q) => [q.month, q.state])), ['5月', '8月', '9月', '10月'].map((m, i) => [m, i < at ? 'done' : i === at ? 'now' : 'later']), `${where}：4つの段`);
      if (round === 'summer') {
        const fest = plain(v.booking.eye.fest);
        assert.deepEqual(fest.map((q) => q.rank), [1, 2, 3].slice(0, fest.length), `${where}：順位`);
        assert.equal(v.booking.rows[0].cards.length, 3, `${where}：はじめの2組は3組から`);
      }
      seen.rounds += 1;
      return s;
    },
    onOffer: (s, where) => {
      const v = x.E.view(s);
      assert.equal(v.date.month, OFFER.month, `${where}：月`);
      assert.equal(v.offer.eye.key, OFFER.eye, `${where}：視点`);
      assert.equal(plain(v.offer.eye.gens).length, x.Dopa.config.generations.length, `${where}：7つの世代`);
      assert.deepEqual(plain(v.steps.map((q) => q.state)), ['done', 'done', 'done', 'now'], `${where}：4つの段`);
      const booked = v.singers.filter((q) => q.booked && q.cast).length;
      assert.equal(v.offer.rows.length, CAST - booked, `${where}：残りの枠の数だけ行`);
      seen.offers += 1;
      if (v.offer.rows.length === 2) seen.two += 1;
    },
  });
  assert.ok(seen.rounds >= 240 && seen.offers >= 80 && seen.two / seen.offers >= 0.8, `ふつうの年の10月は2行 ${JSON.stringify(seen)}`);
});

// ---------------------------------------------------------------------------
// ★（今回の視点に合う札）
// ---------------------------------------------------------------------------

let stars = null;
function scanStars() {
  if (stars) return stars;
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const out = { bad: [], missing: [], needed: 0, neededBad: [], noStar: [], themes: new Set(), may: 0, summer: 0, trend: 0, offerRows: 0, offerGap: 0, offerAll: 0, unreachable: 0, allBad: [], allTitle: [], cards: 0, litOver: [], open: 0, openBad: [], retiringBad: [], retiringTop: 0, onlyRetiring: 0 };
  // D-098「札で光らせる項目は2つまで（初出場の印は数えない）」
  const litCount = (c, where) => { if (c.reason && c.reason.lit.filter((k) => k !== 'rookie').length > 2) out.litOver.push(`${where} ${c.singerId}「${c.reason.text}」${c.reason.lit}`); };
  const rnd = D.mulberry32(77);
  const onRound = (s, round, where) => {
    // 半分は札をでたらめに押してから閉じる（あとの回の「約束に要る人」と、10月の足りない世代を作る）
    const v = E.view(s);
    const singers = singersOf(E, s);
    const items = plain(v.booking.items);
    const theme = v.policy.theme.id;
    out.themes.add(theme);
    const nominees = nomineesOf(E, s);
    let starsHere = 0;
    for (const row of plain(v.booking.rows)) {
      let fit;
      let every = true;
      if (round === 'booking') { const f = fitMay(Dopa, v, row, singers); fit = f.fit; every = f.all; out.may += 1; }
      else if (round === 'summer') { fit = row.cards.filter((c) => c.singerId === v.booking.eye.fest[0].singerId || nominees.includes(c.singerId)).map((c) => c.singerId); out.summer += 1; }
      else { fit = row.cards.filter((c) => PL.fitsTrend(Dopa, plain(v.trend), singers.get(c.singerId))).map((c) => c.singerId); out.trend += 1; }
      for (const c of row.cards) {
        checkReason(c, items, `${where} ${c.singerId}`);
        litCount(c, where);
        out.cards += 1;
        if (c.needed) out.needed += 1;
        if (c.reason.star) {
          starsHere += 1;
          if (!fit.includes(c.singerId)) out.bad.push(`${where}（${theme}） ${c.singerId}「${c.reason.text}」${c.needed ? '（約束に要る人）' : ''}`);
          if (round === 'booking' && theme === 'open') {
            out.open += 1;
            if (c.reason.text !== '8月まで堅く' || !c.reason.lit.includes('hit')) out.openBad.push(`${where} ${c.singerId}「${c.reason.text}」${c.reason.lit}`);
          }
        }
      }
      const starred = row.cards.filter((c) => c.reason.star).map((c) => c.singerId);
      // 視点に合う札には★（行に1枚だけの企画は、合う札のどれか1枚）
      if (fit.length && (every ? fit.some((id) => !starred.includes(id)) : !fit.some((id) => starred.includes(id)))) out.missing.push(`${where}（${theme}） ${row.key}：合う ${fit} ★ ${starred}`);
    }
    const hasWho = PL.WHO_IDS.includes(theme);
    // ★のある回：8月の1位はいつもいる。9月は流行りに合う人が毎年いる。5月は相手のいる企画なら、顔ぶれにいるかぎり（docs/api.md 12.12 の R4）
    if (!starsHere && (round !== 'booking' || (hasWho && v.singers.some((q) => !q.booked && !q.retiring && !nominees.includes(q.id) && PL.fits(Dopa, theme, q))))) out.noStar.push(`${where}（${theme}）`);
    let t = s;
    if (rnd() < 0.5) for (const c of P.bookingCards(E, t)) if (rnd() < 0.35) t = P.toggle(E, t, c.singerId);
    return t;
  };
  const onOffer = (s, where) => {
    const v = E.view(s);
    const singers = singersOf(E, s);
    const items = plain(v.offer.items);
    const gaps = plain(v.offer.eye.gens).filter((g) => g.state !== 'ok').map((g) => g.key);
    const rows = plain(v.offer.rows).filter((r) => !r.filledBy);
    if (!rows.length) return;
    // 不合格の文に、引退を宣言した歌手がからむかを出す（原因を追いやすくするため。合否は変えない）
    const ret = (ids) => (ids.some((id) => singers.get(id).retiring) ? `（引退を宣言：${ids.filter((id) => singers.get(id).retiring)}）` : '');
    // 視点が「数字」になるのは、全世代に届いた年（D-095）と、足りない世代があってもどの行の頼める札も届かない年（D-097「あとは数字で選ぼう」）
    // 引退を宣言した人は、ほかに頼める人のいる行では、★にも「届く人」にも数えない（PO の判断E）
    const openCards = rows.flatMap((r) => {
      const list = r.cards.filter((c) => c.state === 'free' || c.state === 'held');
      const calm = list.filter((c) => !singers.get(c.singerId).retiring);
      return calm.length ? calm : list;
    });
    const byNumber = !openCards.some((c) => gaps.some((g) => strongIn(Dopa, singers.get(c.singerId), g)));
    if (byNumber) {
      if (gaps.length) out.unreachable += 1;
      else out.offerAll += 1;
      if (!v.offer.eye.title.includes('あとは数字で')) out.allTitle.push(`${where}：「${v.offer.eye.title}」`);
    }
    for (const row of rows) {
      const cards = row.cards.filter((c) => c.state === 'free' || c.state === 'held');
      if (!cards.length) continue;
      out.offerRows += 1;
      for (const c of row.cards) {
        if (!c.reason) { out.bad.push(`${where} ${c.singerId}：理由がない`); continue; }
        checkReason(c, items, `${where} ${c.singerId}`);
        litCount(c, where);
        if (c.needed) out.needed += 1;
      }
      const starred = cards.filter((c) => c.reason.star);
      // 引退を宣言した人は★にしない（PO の判断E。T-739）。行の頼める札がみな引退を宣言した人のときだけは別（数を out.onlyRetiring に出す）
      const calm = cards.filter((c) => !singers.get(c.singerId).retiring);
      const pool = calm.length ? calm : cards;
      if (!calm.length) out.onlyRetiring += 1;
      else for (const c of starred) if (singers.get(c.singerId).retiring) out.retiringBad.push(`${where} ${row.key} ${c.singerId}「${c.reason.text}」`);
      if (!byNumber) {
        const fit = pool.filter((c) => gaps.some((g) => strongIn(Dopa, singers.get(c.singerId), g))).map((c) => c.singerId);
        for (const c of starred) if (!fit.includes(c.singerId)) out.bad.push(`${where}（足りない ${gaps}・視点「${v.offer.eye.title}」） ${c.singerId}「${c.reason.text}」`);
        assert.ok(starred.length <= 2, `${where}：10月の1行に★が${starred.length}枚`);
        if (fit.length) { out.offerGap += 1; if (!starred.length) out.missing.push(`${where} ${row.key}：足りない世代に届く ${fit} に★がない${ret(fit)}`); }
      } else {
        // D-095：全世代に届いた年は、行の中で数字（予想）がいちばんの人が★。引退を宣言した人は★にしないので、その人の数字がいちばんの行は、
        // ほかの人の中のいちばんが★で、文は「数字が高い」（「いちばん」と言わない）。そうでない行は「数字はいちばん」（PO の判断E）
        const top = Math.max(...pool.map((c) => c.rating));
        const higher = cards.some((c) => c.rating > top);
        if (higher) out.retiringTop += 1;
        const text = higher ? '数字が高い' : '数字はいちばん';
        if (!starred.length || starred.some((c) => c.rating !== top || c.reason.text !== text)) out.allBad.push(`${where} ${row.key}：予想 ${cards.map((c) => c.rating)} ★ ${starred.map((c) => `${c.singerId}「${c.reason.text}」`)}（求める文「${text}」）${ret(cards.map((c) => c.singerId))}`);
      }
    }
  };
  eachYear(x, 160, 3, { onRound, onOffer });
  stars = out;
  return out;
}

test('16.12・D-096 ★は今回の視点に合う人だけ：5月は企画に合う人、8月はフェス1位とスポンサーの推し、9月は流行りに合う人、10月はまだ届いていない世代に強く届く人。約束に要る人は、視点に合わなければ★にしない', (t) => {
  const s = scanStars();
  t.diagnostic(`歌い出し勝負の★ ${s.open}・引退を宣言した人の数字がいちばんの行 ${s.retiringTop}・頼める人がみな引退を宣言した人の行 ${s.onlyRetiring}`);
  assert.ok(s.cards >= 4000 && s.may >= 1000 && s.summer >= 400 && s.trend >= 400 && s.offerRows >= 600 && s.offerGap >= 100 && s.needed >= 20, JSON.stringify({ cards: s.cards, may: s.may, summer: s.summer, trend: s.trend, offerRows: s.offerRows, offerGap: s.offerGap, needed: s.needed }));
  assert.equal(s.themes.size, PL.THEME_IDS.length, `見た企画 ${[...s.themes]}`);
  assert.equal(s.bad.length, 0, `視点に合わない札に★ ${s.bad.length}：${s.bad.slice(0, 3).join(' ／ ')}`);
  assert.ok(s.open >= 50, `歌い出し勝負の★ ${s.open}`);
  assert.equal(s.openBad.length, 0, `歌い出し勝負の★の文か光る所が違う ${s.openBad.length}：${s.openBad.slice(0, 3).join(' ／ ')}`);
  assert.equal(s.retiringBad.length, 0, `引退を宣言した人に★ ${s.retiringBad.length}：${s.retiringBad.slice(0, 3).join(' ／ ')}`);
});

test('16.12 視点に合う札には★が付く（どの回にも光る札がある：8月の1位・9月の流行り・相手のいる5月の企画・10月の足りない世代）', () => {
  const s = scanStars();
  assert.equal(s.missing.length, 0, `合うのに★がない ${s.missing.length}：${s.missing.slice(0, 3).join(' ／ ')}`);
  assert.equal(s.noStar.length, 0, `光る札のない回 ${s.noStar.length}：${s.noStar.slice(0, 3).join(' ／ ')}`);
});

test('D-098 札で光らせる項目は2つまで（初出場の印は数えない）', () => {
  const s = scanStars();
  assert.ok(s.cards >= 4000, `見た札 ${s.cards}`);
  assert.equal(s.litOver.length, 0, `3つ以上光る札 ${s.litOver.length}：${s.litOver.slice(0, 3).join(' ／ ')}`);
});

test('D-095 10月にもう全世代に届いている年は、視点が「あとは数字で」になり、行の中で数字がいちばんの人が★', () => {
  const s = scanStars();
  assert.ok(s.offerAll >= 30, `全世代に届いた10月 ${s.offerAll}`);
  assert.ok(s.retiringTop >= 10, `引退を宣言した人の数字がいちばんの行 ${s.retiringTop}`);
  assert.equal(s.allTitle.length, 0, `見出し ${s.allTitle.length}：${s.allTitle[0]}`);
  assert.equal(s.allBad.length, 0, `★が数字のいちばんでない ${s.allBad.length}：${s.allBad.slice(0, 3).join(' ／ ')}`);
});

test('D-095 (2) 初出場の歌手の札にだけ「初出場」の印がある（出演交渉の3回と打診）', () => {
  const x = load(scaffold.keepGoing);
  const seen = { rookie: 0, other: 0 };
  const check = (s, cards, where) => {
    const singers = singersOf(x.E, s);
    for (const c of cards) {
      const is = singers.get(c.singerId).tier === 'rookie';
      assert.equal(!!c.rookie, is, `${where} ${c.singerId}：初出場の印`);
      seen[is ? 'rookie' : 'other'] += 1;
    }
  };
  eachYear(x, 20, 2, {
    onRound: (s, round, where) => { check(s, P.bookingCards(x.E, s), where); return s; },
    onOffer: (s, where) => check(s, P.offerCards(x.E, s), where),
  });
  assert.ok(seen.rookie >= 50 && seen.other >= 200, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 開いたときのおすすめ
// ---------------------------------------------------------------------------

// 出演交渉の1回の選び方の全部（行ごとに 0〜選べる数）
function allSets(rows) {
  const subsets = (list, max) => list.reduce((out, c) => out.concat(out.filter((q) => q.length < max).map((q) => q.concat(c))), [[]]);
  return rows.reduce((out, row) => out.flatMap((a) => subsets(row.cards, row.take).map((w) => a.concat(w))), [[]]);
}
const shape = (v) => ({
  stars: v.booking.rows.flatMap((r) => r.cards).filter((c) => c.picked && c.reason.star).length,
  cost: v.booking.rows.flatMap((r) => r.cards).filter((c) => c.picked).reduce((a, c) => a + c.cost, 0),
  breaks: v.booking.breaks.map((b) => b.sponsorId),
  ok: v.booking.demands.filter((d) => d.ok).map((d) => d.sponsorId),
});

test('16.12・D-094・D-096 開いたときは、視点に合う人（★）がおすすめとして選ばれている：推しは入り、同じ数以上の席を埋めて、同じかそれより安く、約束を同じだけ守れる選び方の中に、★の枚数がおすすめより多いものはない。主ボタン1回で進める', () => {
  const x = load(scaffold.keepGoing);
  const { E } = x;
  const seen = { screens: 0, sets: 0, stars: 0, nominee: 0 };
  const worse = [];
  eachYear(x, 45, 3, {
    onRound: (s, round, where) => {
      const v = plain(E.view(s));
      assert.deepEqual(plain(E.actions(s)[0]), { type: 'proceed' }, `${where}：主ボタン`);
      const picked = v.booking.rows.flatMap((r) => r.cards).filter((c) => c.picked);
      for (const id of nomineesOf(E, s)) if (v.booking.rows.some((r) => r.cards.some((c) => c.singerId === id))) { assert.ok(picked.some((c) => c.singerId === id), `${where}：推しが選ばれていない`); seen.nominee += 1; }
      const rec = shape(v);
      for (const set of allSets(v.booking.rows)) {
        const ids = set.map((c) => c.singerId);
        // ★が多く、安いか同じ組だけを、実際に選んで確かめる
        if (set.filter((c) => c.reason.star).length <= rec.stars || set.length < picked.length || set.reduce((a, c) => a + c.cost, 0) > rec.cost + 1e-9) continue;
        const alt = shape(plain(E.view(P.choose(E, s, ids))));
        seen.sets += 1;
        if (alt.breaks.every((id) => rec.breaks.includes(id)) && rec.ok.every((id) => alt.ok.includes(id))) worse.push(`${where}：おすすめ ${picked.map((c) => c.singerId)}（★${rec.stars}・${rec.cost.toFixed(1)}億）より ${ids}（★${alt.stars}・${alt.cost.toFixed(1)}億）`);
      }
      seen.screens += 1;
      seen.stars += rec.stars;
      return s;
    },
  });
  assert.ok(seen.screens >= 300 && seen.stars >= 300 && seen.nominee >= 30, JSON.stringify(seen));
  assert.equal(worse.length, 0, `★の多い選び方がある ${worse.length}：${worse.slice(0, 3).join(' ／ ')}`);
});

// 世代の埋まり方（7世代の升の元の数）：決まった組の届き方の合計を、足りる線で頭打ちにした数。線は show.shortfall.need ×（組数。6より少なければ 6）÷ 8
// （docs/api.md 12.11「世代の升」）
function fillOf(Dopa, singers, ids) {
  const line = (Dopa.config.show.shortfall.need * Math.max(ids.length, 6)) / CAST;
  return Dopa.config.generations.map((g, i) => {
    const sum = ids.reduce((a, id) => a + singers.get(id).reach[i], 0);
    return { key: g.key, capped: Math.min(sum, line), ok: sum >= line - 1e-9 };
  });
}
const okCount = (fill) => fill.filter((g) => g.ok).length;
// どの世代の埋まりも a 以上
const atLeastAs = (b, a) => a.every((g, i) => b[i].capped >= g.capped - 1e-9);

// 10月の打診を開いたところを歩いて、おすすめ（orow.recommended）と、札のほかの頼み方の全部を比べる
let october = null;
function scanOctober() {
  if (october) return october;
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const out = { opens: 0, sets: 0, same: 0, tight: 0, gap: 0, worse: [], over: [], fillWorse: [], notAsked: [], eyeBad: [], recRetiring: [], pledge: [] };
  const match = (b, q) => (!b.genres.length || b.genres.includes(q.genre)) && (!b.tiers.length || b.tiers.includes(q.tier));
  eachYear(x, 140, 2, {
    onOffer: (s, where) => {
      const v = E.view(s);
      const rows = plain(v.offer.rows).filter((r) => !r.filledBy);
      if (!rows.length || rows.length > 4) return;
      const singers = singersOf(E, s);
      const binds = plain(v.policy.binds).filter((b) => b.key === 'castCount');
      const lacks = plain(v.offer.demands).filter((d) => d.lack > 0).map((d) => ({ lack: d.lack, bind: binds.find((b) => b.sponsorId === d.sponsorId) }));
      const card = (row, id) => row.cards.find((c) => c.singerId === id);
      const rec = rows.map((r) => r.recommended);
      assert.ok(rec.every((id, i) => id && card(rows[i], id)), `${where}：おすすめが行の札にない ${rec}`);
      assert.equal(new Set(rec).size, rec.length, `${where}：おすすめが重なる`);
      const cast = plain(v.singers).filter((q) => q.cast).map((q) => q.id);
      // 足場の確かめ：この数え方の升が、画面の視点の升と同じ
      const shown = plain(v.offer.eye.gens).map((g) => g.state === 'ok');
      if (fillOf(Dopa, singers, cast).some((g, i) => g.ok !== shown[i])) out.eyeBad.push(`${where}：視点の升 ${shown}`);
      const value = (ids) => ({
        stars: ids.filter((id, i) => card(rows[i], id).reason && card(rows[i], id).reason.star).length,
        cost: ids.reduce((a, id, i) => a + card(rows[i], id).refusal.standard.amount, 0),
        met: lacks.map((l) => Math.min(l.lack, ids.filter((id) => match(l.bind, singers.get(id))).length)),
        fill: fillOf(Dopa, singers, cast.concat(ids)),
      });
      const base = value(rec);
      const left = v.budget.left;
      // 引退を宣言した人は、ほかに頼める人のいる行ではおすすめにしない（特別な頼み方が要る。T-705・PO の判断E）ので、比べる頼み方にも入れない
      const open = (r) => r.cards.filter((c) => c.state === 'free' || c.state === 'held');
      const askable = (r) => { const calm = open(r).filter((c) => !singers.get(c.singerId).retiring); return calm.length ? calm : open(r); };
      for (const [i, r] of rows.entries()) {
        const id = rec[i];
        if (singers.get(id).retiring && open(r).some((c) => !singers.get(c.singerId).retiring)) out.recRetiring.push(`${where} ${r.key}：${id}`);
      }
      const sets = rows.reduce((list, r) => list.flatMap((a) => askable(r).filter((c) => !a.includes(c.singerId)).map((c) => a.concat(c.singerId))), [[]]);
      const kept = (a) => a.met.filter((n, i) => n >= lacks[i].lack).length;
      const metAs = (a) => a.met.every((n, i) => n >= base.met[i]);
      const said = (ids, a) => `${where}：おすすめ ${rec}（★${base.stars}・届く世代 ${okCount(base.fill)}・${base.cost.toFixed(1)}億・残り ${left}億）より ${ids}（★${a.stars}・届く世代 ${okCount(a.fill)}・${a.cost.toFixed(1)}億）`;
      let over = null;
      let star = null;
      let fill = null;
      let pledge = null;
      for (const ids of sets) {
        const alt = value(ids);
        out.sets += 1;
        // D-097 の順の1番目「約束」：おすすめより多くの会社の約束を果たせる頼み方はない
        if (kept(alt) > kept(base)) pledge = pledge || said(ids, alt);
        if (!metAs(alt) || alt.cost > left + 1e-9) continue;
        // 「約束 → 払える」：約束を全部満たしてお金が足りる頼み方があるなら、おすすめも足りる
        if (base.cost > left + 1e-9) over = over || said(ids, alt);
        // D-097「足りない世代の埋まりがいちばんよい → ★の枚数」：どの世代の埋まりもおすすめ以上で、届く世代が多い頼み方はない
        else if (atLeastAs(alt.fill, base.fill) && okCount(alt.fill) > okCount(base.fill)) fill = fill || said(ids, alt);
        // 埋まりが同じかそれ以上の中では、★がおすすめより多いものはない
        else if (alt.stars > base.stars && atLeastAs(alt.fill, base.fill) && alt.cost <= base.cost + 1e-9) star = star || said(ids, alt);
      }
      if (base.cost > left + 1e-9) out.tight += 1;
      if (okCount(base.fill) < base.fill.length) out.gap += 1;
      if (over) out.over.push(over);
      if (pledge) out.pledge.push(pledge);
      if (star) out.worse.push(star);
      if (fill) out.fillWorse.push(fill);
      out.opens += 1;
      const r = apply(E, s, { type: 'autoOffer' });
      if (!r.events.some((e) => e.type === 'offered' && e.answer !== 'accept')) {
        const now = plain(E.view(r.state).singers).filter((q) => q.cast).map((q) => q.id);
        const missed = rec.filter((id) => !now.includes(id));
        if (missed.length) out.notAsked.push(`${where}：おすすめ ${rec} のうち ${missed} を呼ばず、${now.filter((id) => !cast.includes(id))} を呼んだ`);
        out.same += 1;
      }
    },
  });
  october = out;
  return out;
}
const some = (list) => `${list.length}：${list.slice(0, 3).join(' ／ ')}`;

test('D-096・D-097 10月のおすすめは「約束 → 払える → …」：約束を満たしてお金が足りる頼み方があれば、おすすめも足りる。世代の埋まりが同じかそれ以上の頼み方の中に、★がおすすめより多いものはない', () => {
  const o = scanOctober();
  assert.ok(o.opens >= 200 && o.sets >= 1000 && o.gap >= 20, JSON.stringify({ opens: o.opens, sets: o.sets, gap: o.gap, tight: o.tight }));
  assert.equal(o.eyeBad.length, 0, `足場：升の数え方が画面と違う ${some(o.eyeBad)}`);
  assert.equal(o.pledge.length, 0, `約束をもっと果たせる頼み方がある ${some(o.pledge)}`);
  assert.equal(o.recRetiring.length, 0, `ほかに頼める人がいるのに、おすすめが引退を宣言した人 ${some(o.recRetiring)}`);
  assert.equal(o.over.length, 0, `払える頼み方があるのに、足りないおすすめ ${some(o.over)}`);
  assert.equal(o.worse.length, 0, `★の多い頼み方がある ${some(o.worse)}`);
});

test('D-097 10月のおすすめは、★の枚数より先に、足りない世代がいちばん埋まる頼み方（約束を守ってお金が足りる中で）', () => {
  const o = scanOctober();
  assert.ok(o.opens >= 200 && o.gap >= 20, JSON.stringify({ opens: o.opens, gap: o.gap }));
  assert.equal(o.fillWorse.length, 0, `世代がもっと埋まる頼み方がある ${some(o.fillWorse)}`);
});

test('16.12 主ボタン1回は、画面で選ばれて見えている人（おすすめ）に頼む：だれも断らなければ、おまかせはおすすめの全員を呼ぶ', () => {
  const o = scanOctober();
  assert.ok(o.same >= 20, JSON.stringify({ same: o.same }));
  assert.equal(o.notAsked.length, 0, `おすすめと違う人を呼んだ ${some(o.notAsked)}`);
});

// おまかせが頼んだ相手と順（D-096 (3)・D-100・T-739 の不具合A の直し）。上の確かめは、だれも断らなかった年だけを見るので、断り・保留のある年と、先の人が受けて
// 札が入れかわる年（1つずつの打診に写せない年）をここで見る。頼んだ相手は、押したときに画面で選ばれていた人（おすすめ）か、断られた・保留になった
// あとに決め直したおすすめの中の人（決め直したおすすめは、おまかせの中で決まるので view に出ない。おすすめを決める casting.offerPlan の戻りを横で控える）。
// 頼む順は、押したときのおすすめを engine.askOrder で1回だけ並べた順（D-100。断られる・保留になるまで）。順が違ってよいのは2つだけ（PO＝回562-1 の指示）：
// 約束がまだ足りないのに次が約束の人でないときの決め直し、引退を宣言した人をほかに頼める人がいるあいだ頼まないこと（順の確かめから外すだけで、相手の確かめは外さない）
test('16.12・D-096 (3)・D-100 おまかせが頼む相手は、押したときのおすすめか、断られた・保留になったあとに決め直したおすすめの中の人（断られるまでは、おすすめの全員に、engine.askOrder の順で頼む）', (t) => {
  const seen = { presses: 0, asks: 0, missed: 0, unwritable: 0, redecided: 0 };
  const outside = [];
  const skipped = [];
  const order = [];
  // おまかせ1回（打診を開いたところ）を見る。x は読み込んだエンジン
  const watch = (x) => {
    const { E, Dopa } = x;
    let decided = [];
    const offerPlan = Dopa.casting.offerPlan;
    Dopa.casting.offerPlan = (state, notes) => { const rec = offerPlan(state, notes); decided.push(...Object.values(rec).filter(Boolean)); return rec; };
    return (s, where) => {
      if (!E.actions(s).some((a) => a.type === 'autoOffer')) return;
      const view = plain(E.view(s));
      const pressed = view.offer.rows.filter((r) => !r.filledBy).map((r) => r.recommended).filter(Boolean);
      const retiring = pressed.filter((id) => view.singers.find((q) => q.id === id).retiring);
      const want = plain(E.askOrder(s, pressed.map((id) => ({ type: 'offer', singerId: id, fee: 'standard' })))).map((a) => a.singerId);
      decided = [];
      const r = apply(E, s, { type: 'autoOffer' });
      const later = decided.slice();
      const asks = byType(r.events, 'offered');
      const said = () => `${where}：おすすめ ${pressed}${retiring.length ? `（引退を宣言 ${retiring}）` : ''}・打診 ${asks.map((q) => `${q.singerId}:${q.answer}`)}`;
      seen.presses += 1;
      // 断られる・保留になるまで（その返事の打診も含む）は、並べた順の頭から
      const firstMiss = asks.findIndex((e) => e.answer !== 'accept');
      const head = (firstMiss < 0 ? asks : asks.slice(0, firstMiss + 1)).map((e) => e.singerId);
      const at = head.findIndex((id, i) => id !== want[i]);
      if (at >= 0) {
        const singers = new Map(view.singers.map((q) => [q.id, q]));
        const binds = view.policy.binds.filter((b) => b.key === 'castCount');
        const match = (b, q) => (!b.genres.length || b.genres.includes(q.genre)) && (!b.tiers.length || b.tiers.includes(q.tier));
        // at 人目を頼む前に残っている約束と、並べた順で次の人
        const left = view.offer.demands.map((d) => ({ bind: binds.find((b) => b.sponsorId === d.sponsorId), lack: d.lack }))
          .filter((d) => d.lack - head.slice(0, at).filter((id) => match(d.bind, singers.get(id))).length > 0);
        const next = singers.get(want[at]);
        if (next && (next.retiring || (left.length && !left.some((d) => match(d.bind, next))))) seen.redecided += 1;
        else order.push(`${said()}・askOrder の順 ${want}`);
      }
      let missed = false;
      let t2 = s;
      let written = true;
      for (const e of asks) {
        seen.asks += 1;
        if (!(missed ? pressed.concat(later) : pressed).includes(e.singerId)) outside.push(`${said()}・外の人 ${e.singerId}${missed ? '（断り・保留のあと）' : '（断り・保留の前）'}`);
        if (e.answer !== 'accept') missed = true;
        if (written) {
          const q = E.apply(t2, e.farewellStage ? { type: 'offerFarewellStage', singerId: e.singerId } : { type: 'offer', singerId: e.singerId, fee: e.fee });
          if (M.isRejected(q)) written = false;
          else t2 = q.state;
        }
      }
      if (missed) seen.missed += 1;
      else for (const id of pressed) if (!asks.some((e) => e.singerId === id)) skipped.push(`${said()}・頼まれない ${id}`);
      if (!written) seen.unwritable += 1;
    };
  };
  // (1) スポンサーを選び替えて、更迭なしで3年
  const picked = load(scaffold.keepGoing);
  eachYear(picked, 500, 3, { onOffer: watch(picked) });
  // (2) 足場なし・主ボタンだけ（実際の遊び。おすすめのスポンサーのまま）で3年まで
  const real = load();
  const look = watch(real);
  for (let seed = 1; seed <= 800; seed += 1) {
    let s = real.E.create({ seed });
    for (let year = 1; s && year <= 3; year += 1) {
      s = reach(real.E, s, 'offer');
      look(s, `主ボタンだけ seed ${seed} ${year}年目 打診`);
      s = M.nextYear(real.E, s);
    }
  }
  const pct = ((100 * seen.unwritable) / seen.presses).toFixed(1);
  t.diagnostic(`おまかせ ${seen.presses}回（打診 ${seen.asks}回・断り/保留のある回 ${seen.missed}）。1つずつの打診に写せない回 ${seen.unwritable}（${pct}%）。決め直し・引退の宣言で askOrder の順と違ってよい回 ${seen.redecided}`);
  assert.ok(seen.presses >= 800 && seen.missed >= 200 && seen.unwritable >= 40, JSON.stringify(seen));
  for (const [kind, list] of [['頼まない', skipped], ['外の人', outside], ['順', order]]) for (const line of list.slice(0, 8)) t.diagnostic(`${kind}：${line}`);
  // 3つは1つの落ち方でまとめて出す（先の1つで止まると、あとの2つが見えない）
  const bad = [
    skipped.length ? `だれも断らないのに、おすすめの人に頼んでいない ${some(skipped)}` : '',
    outside.length ? `おすすめの外の人に頼んだ ${some(outside)}` : '',
    order.length ? `おすすめを engine.askOrder で並べた順に頼んでいない ${some(order)}` : '',
  ].filter(Boolean);
  assert.equal(skipped.length + outside.length + order.length, 0, bad.join(' ｜ '));
});

// ---------------------------------------------------------------------------
// 1位は当たりの確率2倍・流行りに合えば上乗せ2倍（回した結果と本番の数字）
// ---------------------------------------------------------------------------

test('16.12 フェス1位は当たりの確率が2倍（上限 95%）：8月に回すと、1位の歌手はいつもの段の2倍の割合で当たる（2位・3位はいつもの割合）', () => {
  // 企画の当たりの決まりが混ざらないように、当たりの数を変えない企画（全員が主役・接戦必至・豪華セット）の年だけを数える
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E } = x;
  const BASE = PL.BASE;
  const count = { first: { n: 0, hit: 0, want: 0, base: 0 }, other: { n: 0, hit: 0, want: 0, base: 0 } };
  for (let seed = 1; seed <= 1500 && count.first.n < 400; seed += 1) {
    let s = reach(E, E.create({ seed }), 'booking');
    if (!['all', 'rivalry', 'set'].includes(E.view(s).policy.theme.id)) continue;
    s = P.closeBooking(E, s).state;
    s = reach(E, s, 'booking');
    const first = E.view(s).booking.eye.fest[0].singerId;
    // 1位と、もう1人（2位・3位のどちらか）を選んで回す
    const cards = P.bookingCards(E, s);
    const other = cards.filter((c) => c.singerId !== first)[seed % 2] || cards.find((c) => c.singerId !== first);
    const t = P.choose(E, s, [first, other.singerId]);
    const spun = byType(apply(E, t, { type: 'proceed' }).events, 'bookingSpun')[0];
    for (const q of spun.spins) {
      const k = q.singerId === first ? count.first : count.other;
      const want = q.singerId === first ? Math.min(PL.PROB_MAX, BASE[q.tier].prob * 2) : BASE[q.tier].prob;
      assert.ok(Math.abs(q.prob - want) < 1e-9, `seed ${seed} ${q.tier}${q.singerId === first ? '（1位）' : ''}：確率 ${q.prob}（${want}）`);
      k.n += 1;
      k.want += want;
      k.base += BASE[q.tier].prob;
      if (q.hit) k.hit += 1;
    }
  }
  for (const k of Object.values(count)) {
    const rate = k.hit / k.n;
    const want = k.want / k.n;
    assert.ok(k.n >= 300 && Math.abs(rate - want) <= 4 * Math.sqrt((want * (1 - want)) / k.n), `当たった割合 ${rate.toFixed(3)}（札の平均 ${want.toFixed(3)}・${k.n}回）`);
  }
  assert.ok(count.first.hit / count.first.n > (count.first.base / count.first.n) * 1.3, `1位の当たりが増えていない ${count.first.hit}/${count.first.n}（いつもなら ${(count.first.base / count.first.n).toFixed(2)}）`);
});

test('16.12 今年の流行りに合う歌手は当たりの上乗せが2倍：9月に選んで当たると、本番のその歌手の時間の視聴率が、段の数の2倍上がる（倍率を1にした写しと比べる。合わない歌手は段の数）', () => {
  const sure = (c) => { for (const t of c.booking.tiers) t.prob = 1; c.plan.probMax = 1; c.season.fest.prob = 1; };
  const on = load(scaffold.quiet, scaffold.keepGoing, sure);
  const off = load(scaffold.quiet, scaffold.keepGoing, sure, (c) => { c.season.trend.value = 1; });
  const top = on.Dopa.config.show.clamp[1];
  const seen = { fit: 0, other: 0, points: 0 };
  for (let seed = 1; seed <= 300 && (seen.fit < 40 || seen.other < 15); seed += 1) {
    let a = reach(on.E, on.E.create({ seed }), 'booking');
    let b = reach(off.E, off.E.create({ seed }), 'booking');
    if (!['all', 'rivalry', 'set'].includes(on.E.view(a).policy.theme.id)) continue; // 当たりの数を変えない企画の年
    let chosen = null;
    let fit = false;
    while (a.phase !== 'show') {
      assert.equal(a.phase, b.phase, `seed ${seed}：2つの流れが分かれた`);
      if (a.phase === 'booking' && a.booking.stage === 'pick') {
        const singers = singersOf(on.E, a);
        if (a.booking.round === 'trend') {
          // 9月：seed で、流行りに合う人か合わない人を選ぶ
          const trend = plain(on.E.view(a).trend);
          const cards = P.bookingCards(on.E, a);
          const card = cards.find((c) => PL.fitsTrend(on.Dopa, trend, singers.get(c.singerId)) === (seed % 3 !== 0)) || cards[0];
          chosen = card.singerId;
          fit = PL.fitsTrend(on.Dopa, trend, singers.get(chosen));
          a = P.choose(on.E, a, [chosen]);
          assert.equal(P.bookingCard(on.E, a, chosen).value, PL.round(PL.BASE[card.tier].value * (fit ? 2 : 1), 1), `seed ${seed}：札の上乗せ`);
        }
        b = P.choose(off.E, b, P.pickedIds(on.E, a));
      }
      [a, b] = P.mirror(on.E, off.E, a, b, stepAction(on.E, a));
    }
    while (on.E.actions(a).some((q) => q.type === 'perform')) {
      const ra = apply(on.E, a, { type: 'perform' });
      const rb = apply(off.E, b, { type: 'perform' });
      const p = byType(ra.events, 'performed')[0];
      const q = byType(rb.events, 'performed')[0];
      if (p.singerId === chosen) {
        const extra = p.hitBoost - q.hitBoost;
        assert.ok(Math.abs(p.hitBoost - q.hitBoost * (fit ? 2 : 1)) < 1e-9 && q.hitBoost > 0, `seed ${seed}：本番の上乗せ ${p.hitBoost}（倍率1なら ${q.hitBoost}。流行りに${fit ? '合う' : '合わない'}）`);
        p.curve.forEach((point, i) => {
          if (point.us >= top - 0.05) return;
          const diff = point.us - q.curve[i].us;
          // 上乗せの差の分だけ高い。裏番組に取られない分は、当たりがあれば両方にある。世代の取りこぼしの係数は1以下
          assert.ok(diff <= extra + 0.1 + 1e-6 && diff >= (fit ? extra - 0.1 - 1e-6 : -1e-6), `seed ${seed}：時間の数字の差 ${diff.toFixed(2)}（上乗せの差 ${extra}）`);
          seen.points += 1;
        });
        seen[fit ? 'fit' : 'other'] += 1;
      }
      a = ra.state;
      b = rb.state;
    }
  }
  assert.ok(seen.fit >= 40 && seen.other >= 15 && seen.points >= 100, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 推しは8月
// ---------------------------------------------------------------------------

test('16.12・D-094 指名を出すのは1社だけで、指名の歌手（推し）は8月の札にだけ出る：★で、協賛の行（外すと減る額＝その社の協賛）があり、選ばれて開く。ほかの回・ほかの歌手に協賛の行はない', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  assert.deepEqual(plain(Dopa.config.sponsor.options.filter((o) => o.binds.some((b) => b.key === 'nominate')).map((o) => o.id)), [PACT]);
  const add = Dopa.config.sponsor.options.find((o) => o.id === PACT).add;
  const seen = { summer: 0, without: 0 };
  eachYear(x, 60, 3, {
    onRound: (s, round, where) => {
      const v = E.view(s).booking;
      const nominees = nomineesOf(E, s);
      const cards = P.bookingCards(E, s);
      const pacts = cards.filter((c) => c.pact);
      if (round !== 'summer') {
        assert.equal(pacts.length, 0, `${where}：8月でない回に協賛の行`);
        assert.ok(!cards.some((c) => nominees.includes(c.singerId)), `${where}：指名の歌手が8月でない回の札にいる`);
        assert.ok(!v.items.includes('pact') && !v.items.includes('fest'), `${where}：札の行 ${v.items}`);
        return s;
      }
      assert.ok(v.items.includes('fest'), `${where}：フェスの行がない`);
      assert.equal(v.items.includes('pact'), nominees.length > 0, `${where}：協賛の行は推しのいる年だけ`);
      if (!nominees.length) { seen.without += 1; assert.equal(pacts.length, 0, where); return s; }
      assert.deepEqual(plain(pacts.map((c) => c.singerId)), nominees, `${where}：推しの札`);
      const c = pacts[0];
      assert.deepEqual(plain(c.pact), { sponsorId: PACT, add }, `${where}：外すと減る額`);
      assert.ok(c.reason.star && c.picked, `${where}：推しが★でない・選ばれていない「${c.reason.text}」`);
      seen.summer += 1;
      return s;
    },
    onOffer: (s, where) => assert.ok(P.offerCards(E, s).every((c) => !c.pact), `${where}：打診の札に協賛の行`),
  });
  assert.ok(seen.summer >= 40 && seen.without >= 40, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 夏フェスと流行りは毎年変わる
// ---------------------------------------------------------------------------

test('16.12 夏フェスの順位（1〜3位と動員）と今年の流行りは毎年変わる：8つの流行りがどれも出て、去年と同じにならない。フェスは8月の3組が1〜3位で、動員は順位ごとの幅の中。流行りに合う人が9月の札にいる', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const kinds = plain(Dopa.config.season.trend.kinds);
  assert.equal(kinds.length, 8);
  const crowd = plain(Dopa.config.season.fest.crowd);
  const got = { kinds: new Set(), repeat: [], years: 0, firsts: new Set(), crowds: new Set() };
  const last = {};
  eachYear(x, 60, 4, {
    onRound: (s, round, where, seed) => {
      if (round === 'booking') assert.equal(E.view(s).trend, null, `${where}：5月に流行りが決まっている`);
      if (round === 'summer') {
        const fest = plain(E.view(s).booking.eye.fest);
        assert.deepEqual(fest.map((q) => q.singerId).sort(), P.bookingCards(E, s).map((c) => c.singerId).sort(), `${where}：順位の3組と札の3組`);
        fest.forEach((q, i) => {
          assert.ok(q.crowd >= crowd[i][0] - 1e-9 && q.crowd <= crowd[i][1] + 1e-9, `${where}：${i + 1}位の動員 ${q.crowd}`);
          if (i) assert.ok(q.crowd < fest[i - 1].crowd, `${where}：動員が順位の順でない`);
        });
        got.firsts.add(fest[0].singerId);
        got.crowds.add(fest.map((q) => q.crowd).join());
      }
      if (round === 'trend') {
        const v = E.view(s);
        const key = v.trend.key;
        assert.ok(kinds.some((k) => k.key === key), `${where}：知らない流行り ${key}`);
        assert.ok(v.booking.eye.title.includes(kinds.find((k) => k.key === key).title), `${where}：視点に流行りの名前がない`);
        const singers = singersOf(E, s);
        assert.ok(P.bookingCards(E, s).some((c) => PL.fitsTrend(Dopa, plain(v.trend), singers.get(c.singerId))), `${where}：流行りに合う人が札にいない`);
        if (last[seed] && last[seed].year === v.year - 1 && last[seed].key === key) got.repeat.push(where);
        last[seed] = { year: v.year, key };
        got.kinds.add(key);
        got.years += 1;
      }
      return s;
    },
  });
  assert.equal(got.kinds.size, 8, `出た流行り ${[...got.kinds]}`);
  assert.equal(got.repeat.length, 0, `去年と同じ流行り：${got.repeat.slice(0, 5)}`);
  assert.ok(got.years >= 200 && got.firsts.size >= 8 && got.crowds.size >= got.years * 0.8, `年 ${got.years}・1位になった歌手 ${got.firsts.size}・動員の組 ${got.crowds.size}`);
});

// ---------------------------------------------------------------------------
// 約束はかならず果たせる
// ---------------------------------------------------------------------------

test('16.8・16.12 出演の要求はかならず果たせる：各回で「このままでは足りなくなる」にならない選び方のうち、当てはまる歌手をいちばん少なく選んで先へ送っても、次の回と10月に当てはまる歌手が出て、おまかせで埋めると、どの社も出演の要求で降りない', () => {
  // 足場：声がけのあとで来られなくなる歌手（活動自粛・ほかの場での引退）と、勝手に起きるもの（不祥事の撤退・急な話）をなくす
  const x = load(scaffold.quiet, scaffold.keepGoing, scaffold.alwaysComes);
  const { E } = x;
  const seen = { years: 0, demand: 0, needed: 0, two: 0, cut: 0 };
  const stuck = [];
  const rnd = D.mulberry32(31);
  for (let seed = 1; seed <= 200; seed += 1) {
    const want = [['s4'], ['s1', 's4'], ['s3', 's4'], ['s1', 's3'], ['s2', 's4'], ['s1', 's2']][seed % 6];
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      s = go(E, s, 'booking', want);
      let failed = false;
      const through = P.toOffer(E, s, {
        pick: (t, round) => {
          if (!E.view(t).booking.demands.length) return t;
          const rows = plain(E.view(t).booking.rows);
          let best = null;
          for (const set of allSets(rows)) {
            const u = P.choose(E, t, set.map((c) => c.singerId));
            if (!E.view(u).booking.demands.every((d) => d.ok)) continue;
            const score = set.filter((c) => c.demandedBy.length).length + rnd() * 0.5;
            if (!best || score < best.score) best = { score, u };
          }
          if (!best) { if (!failed) stuck.push(`${where} ${round}：どう選んでも足りなくなる（${plain(E.view(t).booking.demands).map((d) => `${d.text} いま${d.count}`)}）`); failed = true; return t; }
          if (rows.some((r) => r.cards.some((c) => c.needed))) seen.needed += 1;
          return best.u;
        },
      });
      s = through.state;
      const demands = plain(E.view(s).offer.demands);
      if (demands.length) {
        seen.demand += 1;
        if (demands.length === 2) seen.two += 1;
        if (demands.some((d) => !d.ok) && !failed) stuck.push(`${where}：打診を開いたら足りない（${demands.map((d) => `${d.text} いま${d.count}`)}）`);
      }
      for (let n = 0; s.phase !== 'order'; n += 1) {
        assert.ok(n <= D.STEP_CAP, `${where}：曲順に着かない（${s.phase}）`);
        // ケチ進行は画面の「おまかせで削る」（autoCut）。約束に要る人を替える削り方は、おまかせでは選ばない（T-739 の不具合C の直し）
        const auto = E.actions(s).find((q) => q.type === 'autoCut');
        if (auto) seen.cut += 1;
        const r = apply(E, s, auto || stepAction(E, s));
        for (const e of byType(r.events, 'sponsorBroken')) if (e.bindKey === 'castCount' && !failed) { stuck.push(`${where} ${s.phase}：出演の要求で降りた（${e.text}）`); failed = true; }
        s = r.state;
      }
      seen.years += 1;
      s = go(E, s, 'result', want);
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.years >= 350 && seen.demand >= 250 && seen.two >= 30 && seen.needed >= 20, JSON.stringify(seen));
  assert.equal(stuck.length, 0, `果たせない ${stuck.length}：${stuck.slice(0, 3).join(' ／ ')}`);
});

// ---------------------------------------------------------------------------
// 空けた枠は10月
// ---------------------------------------------------------------------------

// 主ボタンだけで遊んだときの出演の要求（T-739 の不具合B）。主ボタン＝先頭の操作（打診はおまかせ）。ケチ進行は「おまかせで削る」（autoCut）。会社が出演の約束で降りる年は0件が線
test('16.12・16.8 主ボタンだけで遊ぶと、出演の約束が果たせずに会社が降りる年はない（おすすめのスポンサーのまま5年／スポンサーを選び替えて5年と、更迭なしで3年）', (t) => {
  const seen = { years: 0, promised: 0, cut: 0 };
  const broken = [];
  const play = (x, seeds, years, combos) => {
    const { E } = x;
    for (const seed of Array.isArray(seeds) ? seeds : Array.from({ length: seeds }, (_, i) => i + 1)) {
      const want = combos ? COMBOS[seed % COMBOS.length] : null;
      let s = E.create({ seed });
      for (let year = 1; s && year <= years; year += 1) {
        let promised = false;
        for (let n = 0; s.phase !== 'result'; n += 1) {
          assert.ok(n <= D.STEP_CAP, `seed ${seed}：結果に着かない（${s.phase}）`);
          if (s.phase === 'sponsor' && want) {
            for (const picked of [true, false]) {
              for (const o of E.view(s).sponsor.options) if (!!o.picked === picked && want.includes(o.id) !== picked) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
            }
          }
          if (s.phase === 'offer' && E.view(s).offer.demands.length) promised = true;
          if (s.phase === 'cut') seen.cut += 1;
          const acts = E.actions(s);
          const r = apply(E, s, acts.find((a) => a.type === 'autoCut') || acts[0]);
          for (const e of byType(r.events, 'sponsorBroken')) if (e.bindKey === 'castCount') broken.push(`seed ${seed} ${year}年目 ${s.phase} ${e.sponsorId}${want ? `（スポンサー ${want}）` : ''}`);
          s = r.state;
        }
        seen.years += 1;
        if (promised) seen.promised += 1;
        s = E.actions(s).some((a) => a.type === 'nextYear') ? apply(E, s, { type: 'nextYear' }).state : null;
      }
    }
  };
  play(load(), 700, 5, false);
  play(load(), 500, 5, true); // 足場なし（実際の遊び）で、スポンサーだけ選び替える
  play(load(), [1423, 2032], 5, true); // 同じ通し方で seed 1〜2100 まで広げて見つけた年（回562-1。1423 は断られたあとの打診、2032 はおまかせで削る）
  play(load(scaffold.keepGoing), 420, 3, true);
  t.diagnostic(`見た年 ${seen.years}（出演の約束のある年 ${seen.promised}・ケチ進行の手 ${seen.cut}）`);
  assert.ok(seen.years >= 2000 && seen.promised >= 1000, JSON.stringify(seen));
  assert.equal(broken.length, 0, `出演の約束で降りた ${some(broken)}`);
});

test('16.12・D-093 どの回で枠を空けても、次の回には出ず、10月の打診の行になる（3回とも全部空けると8行）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E } = x;
  const slotsOfRound = { booking: ['ootori', 'tori', 'midpoint'], summer: ['opener1', 'opener2'], trend: ['feature'] };
  for (let seed = 1; seed <= 12; seed += 1) {
    const start = reach(E, E.create({ seed }), 'booking');
    for (const target of ['booking', 'summer', 'trend']) {
      let kept = 0;
      const offer = P.toOffer(E, start, {
        pick: (s, round) => {
          const t = round === target ? P.clearPicks(E, s) : s;
          kept += P.pickedIds(E, t).length;
          return t;
        },
      }).state;
      const keys = plain(E.view(offer).offer.rows).map((r) => r.key);
      assert.equal(keys.length, CAST - kept, `seed ${seed} ${target}を空ける：行の数`);
      for (const k of slotsOfRound[target]) assert.ok(keys.includes(k), `seed ${seed}：空けた枠 ${k} の行がない（${keys}）`);
    }
    const none = P.toOffer(E, start, { pick: (s) => P.clearPicks(E, s) }).state;
    assert.equal(plain(E.view(none).offer.rows).length, CAST, `seed ${seed}：3回とも空けると8行`);
  }
});

// ---------------------------------------------------------------------------
// 見込み（16.10 の計算。16.12 で4回とも出す）
// ---------------------------------------------------------------------------

test('16.12 下の1行の見込み：5月・8月・9月（回す前と回したあと）と10月で、目標に届く見込み（1〜99 の整数）と7つの世代が出る。ほかの場面では null。作戦の操作はない', () => {
  const x = load(scaffold.quiet);
  const { E, Dopa } = x;
  const gens = Dopa.config.generations.length;
  const seen = { booking: 0, spun: 0, offer: 0, none: 0, keys: new Set() };
  for (let seed = 1; seed <= 6; seed += 1) {
    let s = E.create({ seed });
    for (let n = 0; s.phase !== 'result'; n += 1) {
      assert.ok(n <= D.STEP_CAP);
      const where = `seed ${seed} ${s.phase}`;
      const b = E.board(s);
      assert.ok(!E.actions(s).some((a) => a.type === 'pickTactic' || a.type === 'pickTier'), `${where}：まとめて選ぶ操作`);
      if (s.phase === 'booking' || (s.phase === 'offer' && E.view(s).offer.count < CAST)) {
        assert.ok(b, `${where}${s.phase === 'booking' ? ` ${s.booking.stage}` : ''}：見込みがない`);
        assert.ok(Number.isInteger(b.chance) && b.chance >= 1 && b.chance <= 99, `${where}：見込み ${b.chance}`);
        assert.equal(plain(b.gens).length, gens, where);
        seen[s.phase === 'offer' ? 'offer' : s.booking.stage === 'spun' ? 'spun' : 'booking'] += 1;
        Object.keys(plain(b)).forEach((k) => seen.keys.add(k));
      } else if (s.phase !== 'offer') { assert.equal(b, null, `${where}：見込みの出る場面でない`); seen.none += 1; }
      s = apply(E, s, stepAction(E, s)).state;
    }
  }
  assert.ok(seen.booking >= 18 && seen.spun >= 10 && seen.offer >= 6 && seen.none >= 200, JSON.stringify(seen, (k, v) => (v instanceof Set ? [...v] : v)));
  // docs/api.md 12.12：board が返すのは見込みと世代だけ（前の上の板の数は消す）
  assert.deepEqual([...seen.keys].sort(), ['chance', 'gens']);
});

// ---------------------------------------------------------------------------
// 前の版の保存
// ---------------------------------------------------------------------------

// fixtures/r534-save.json：回534 で公開した版（コミット c0f7bfc。T-721〜T-726）のエンジンが作った、年の始めの保存の文字列。
// year1（1年目）・year3（3年目）・grudge（声がけを取り消した記録のある年）・long（4年目。企画の記録が3年分）
const OLD = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'r534-save.json'), 'utf8'));

test('16.12 前の版（回534。出演交渉が年1回）の保存から、新しい暦で1年遊べる：5月・8月・9月の出演交渉と10月の打診があり、本番は平均が出て結果まで行き、次の年の保存ができる', () => {
  const x = load();
  const { E, Dopa } = x;
  assert.deepEqual(Object.keys(OLD).sort(), ['grudge', 'long', 'year1', 'year3']);
  for (const [name, text] of Object.entries(OLD)) {
    const parsed = Dopa.save.parse(text);
    assert.ok(!parsed.broken && parsed.run, `${name}：読めない`);
    let s = Dopa.save.resume(parsed.run);
    assert.ok(s, `${name}：続きから始められない`);
    const year = s.year;
    assert.equal(E.view(s).year, parsed.run.year);
    s = go(E, s, 'booking');
    const months = [];
    s = P.toOffer(E, s, { pick: (t) => { months.push(E.view(t).date.month); assert.ok(E.board(t).chance >= 1, name); return t; } }).state;
    assert.deepEqual(months, [5, 8, 9], `${name}：出演交渉の月`);
    assert.equal(E.view(s).date.month, 10, `${name}：打診の月`);
    assert.ok(E.board(s, []).chance >= 1, `${name}：打診の見込み`);
    assert.ok(plain(E.view(s).offer.rows).every((r) => r.filledBy || r.recommended), `${name}：打診のおすすめ`);
    s = go(E, s, 'show');
    assert.equal(E.view(s).show.avg, null, `${name}：はじめの組の前は平均なし`);
    let last = null;
    while (E.actions(s).some((a) => a.type === 'perform')) {
      const r = apply(E, s, { type: 'perform' });
      last = byType(r.events, 'performed')[0].avgAfter;
      s = r.state;
      assert.equal(E.view(s).show.avg, last, `${name}：ここまでの平均`);
    }
    s = go(E, s, 'result');
    assert.equal(E.view(s).result.avgRating, last, `${name}：最後の組のあとの平均が結果と違う`);
    if (E.actions(s).some((a) => a.type === 'nextYear')) {
      const next = apply(E, s, { type: 'nextYear' }).state;
      assert.equal(next.year, year + 1);
      assert.ok(Dopa.save.toRun(next), `${name}：次の年の保存ができない`);
    }
  }
});
