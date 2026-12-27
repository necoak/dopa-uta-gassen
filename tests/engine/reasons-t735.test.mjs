// 今回の視点・札の理由のひと言・光らせる項目・おすすめ（企画書16.12。docs/api.md 12.12。docs/backlog.md「T-735 の完了条件」の 1〜3・5。T-735 の1回目）。
// 理由は、実装の関数（Dopa.reasons）を使わずに、view と state の素の数から数え直す
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const D = loadEngine();
const E = D.engine;
const config = D.config;
const B = config.booking;
const plain = (v) => JSON.parse(JSON.stringify(v));
const singer = (s, id) => s.singers.find((x) => x.id === id);
const next = (s) => E.apply(s, E.actions(s)[0]).state;
const width = (t) => [...t].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.5 : 1), 0);
const STRONG = config.show.fatigue.strongAt;
const GENS = plain(config.generations.map((g) => g.key.slice(1)));
const strongOf = (x) => x.reach.flatMap((v, g) => (v >= STRONG ? [g] : []));
const NAMES = { enka: '演歌', kayo: '歌謡曲', y90: '90年代', y00: '2000年代', y10: '2010年代', y20: '2020年代', now: '今年の曲' };
const DEMAND = { s1: () => 'J-POP', s3: () => '初出場', s4: (x) => NAMES[x.genre] };

const isPick = (s) => (s.phase === 'booking' && s.booking.stage === 'pick') || s.phase === 'offer';
const keyOf = (s) => (s.phase === 'offer' ? 'offer' : s.booking.round);
// 開いたばかりの4回の画面を、seed ごとに years 年目まで順に見る（1年に4つ）
function visit(from, to, years, fn, theme) {
  let n = 0;
  for (let seed = from; seed <= to; seed += 1) {
    let s = E.create({ seed });
    let last = '';
    while (s.phase !== 'ending' && s.year <= years) {
      if (theme && s.phase === 'plan') s = E.apply(s, { type: 'pickTheme', theme: s.air.themes[(seed + s.year) % s.air.themes.length] }).state;
      if (isPick(s) && last !== `${s.year}${keyOf(s)}`) {
        last = `${s.year}${keyOf(s)}`;
        const v = E.view(s);
        fn(s, v[s.phase], `seed ${seed} ${s.year}年目 ${keyOf(s)}`, v);
        n += 1;
      }
      s = next(s);
    }
  }
  return n;
}

const starable = (s, list) => {
  const others = list.filter((c) => !s.retiring.some((y) => y.singerId === c.singerId));
  return others.length ? others : list;
};
const askable = (s) => (c) => s.phase === 'booking' || c.state === 'free' || c.state === 'held';

test('(1) steps・eye・items：4つの帯が回ごとに進み、見出しに金色の字がある。{…} は残らない。札の行は回ごとの並び', () => {
  const themes = new Set();
  const seen = { pact: 0, plain: 0, weak: 0, full: 0, pledge: 0, kept: 0 };
  const keys = ['booking', 'summer', 'trend', 'offer'];
  visit(1, 150, 3, (s, x, label, v) => {
    const key = keyOf(s);
    const at = keys.indexOf(key);
    assert.deepEqual(plain(v.steps.map((y) => [y.key, y.month, y.state])), keys.map((k, i) => [k, ['5月', '8月', '9月', '10月'][i], i < at ? 'done' : i === at ? 'now' : 'later']), label);
    assert.deepEqual(plain(v.steps.map((y) => y.label)), ['トリ・中締め', '歌い出し', 'イベント枠', key === 'offer' ? `残り${s.offers.rows.length}組` : v.steps[3].label]);
    const e = x.eye;
    assert.equal(e.key, { booking: 'theme', summer: 'summer', trend: 'trend', offer: 'gens' }[key]);
    assert.ok(e.title.includes(e.strong) && e.strong && e.lead, label);
    for (const t of [e.lead, e.title, e.strong, e.text, ...v.steps.map((y) => y.label)]) assert.ok(!/[{}]|undefined|null/.test(t), `${label} ${t}`);
    assert.ok(width(e.title) <= 16 && width(e.lead) <= 26 && width(e.text) <= 36, `${label} ${e.title}／${e.lead}／${e.text}`);
    assert.deepEqual([e.fest !== null, e.gens !== null], [key === 'summer', key === 'offer']);
    const pact = key === 'summer' && s.booking.rows[0].cards.some((c) => D.binds.nominatedBy(s, c.singerId));
    const want = { booking: [], summer: pact ? ['fest', 'pact'] : ['fest'], trend: [], offer: [] }[key].concat('genre', 'gens', 'cost', 'rating', key === 'offer' ? 'reply' : 'hit');
    assert.deepEqual(plain(x.items), want, label);
    if (key === 'booking') {
      const theme = D.plan.themeOf(s);
      themes.add(theme.id);
      if (theme.id === 'open') assert.deepEqual([e.lead, e.title, e.strong], ['今年の企画は「歌い出し勝負」', '勝負は8月。ここは堅く', '勝負は8月']);
      else assert.deepEqual([e.lead, e.title], ['今年の企画は', theme.name]);
      assert.equal(e.text, D.plan.textOf(theme, 'text'));
    } else if (key === 'summer') {
      assert.deepEqual(plain(e.fest), plain(s.season.fest.map((f, i) => ({ rank: i + 1, singerId: f.singerId, crowd: f.crowd }))));
      assert.equal(e.text, pact ? 'ひかり自動車の推しを外すと、協賛が4億円減る' : '');
      seen[pact ? 'pact' : 'plain'] += 1;
    } else if (key === 'offer') {
      assert.deepEqual(plain(e.gens), plain(E.board(s).gens), label);
      const weak = e.gens.filter((g) => g.state !== 'ok').map((g) => g.label);
      // 引退を宣言した歌手は、ほかに頼める人のいる行では★にしない（特別な頼み方が要る）
      const reached = x.rows.flatMap((r) => starable(s, r.cards.filter(askable(s)))).flatMap((c) => strongOf(singer(s, c.singerId)).map((g) => GENS[g]));
      // 約束がまだ足りなければ、短く1行（D-096 (2)）
      const lacks = D.binds.lacks(s).map((y) => `${{ s1: 'J-POP', s3: '初出場', s4: '演歌・歌謡曲' }[y.bind.sponsorId]} ${y.lack}組`);
      assert.equal(e.text, lacks.length ? `約束：あと ${lacks.join('、')}` : '', label);
      seen[lacks.length ? 'pledge' : 'kept'] += 1;
      if (!weak.length) assert.deepEqual([e.title, e.strong], ['全世代に届く！ あとは数字で', '全世代に届く！']);
      else if (!weak.some((g) => reached.includes(g))) assert.deepEqual([e.title, e.strong], ['あとは数字で選ぼう', '数字で'], label);
      else {
        assert.equal(e.title, `${e.strong}に届く人`);
        const named = e.strong.replace('代', '').split('・');
        assert.ok(named.length === Math.min(3, weak.length) && named.every((g) => weak.includes(g)), label);
      }
      seen[weak.length ? 'weak' : 'full'] += 1;
    }
  }, true);
  assert.equal(themes.size, 9);
  assert.ok(Object.values(seen).every((n) => n > 20), JSON.stringify(seen));
  assert.deepEqual([E.view(E.create({ seed: 1 })).steps], [null]);
});

test('(1) 9つの企画・8つの流行りの全部で、見出しと文に {…} が残らない', () => {
  let may;
  let sep;
  visit(3, 3, 1, (s) => {
    if (keyOf(s) === 'booking') may = s;
    if (keyOf(s) === 'trend') sep = s;
  });
  const texts = [];
  for (const t of config.plan.themes) texts.push(E.view(Object.assign(plain(may), { choices: Object.assign(plain(may.choices), { theme: t.id }) })).booking.eye);
  for (const k of config.season.trend.kinds) {
    const e = E.view(Object.assign(plain(sep), { season: Object.assign(plain(sep.season), { trend: k.key }) })).booking.eye;
    assert.deepEqual([e.title, e.strong], [k.title, k.title]);
    const who = k.who.genres ? `「${k.who.genres.map((g) => NAMES[g]).join('・')}」の` : `${k.who.gens.map((g) => g.slice(1)).join('・')}代に強い`;
    assert.equal(e.text, `${who}歌手は、当たりの上乗せが2倍`);
    texts.push(e);
  }
  assert.equal(texts.length, 17);
  for (const e of texts) assert.ok(!/[{}]|undefined/.test(e.lead + e.title + e.strong + e.text), e.title);
});

// 理由が本当か（view の札 c と、同じ行の頼める札 list・state から）。戻り：その文が言っていることが正しいか
function isTrue(s, r, c, list, key) {
  const x = singer(s, c.singerId);
  const mine = strongOf(x).map((g) => GENS[g]);
  const cost = (y) => (key === 'offer' ? y.refusal.standard.amount : y.cost);
  const most = (of) => list.every((y) => of(y) <= of(c)) && list.some((y) => of(y) < of(c));
  const lacks = D.binds.lacks(s, s.singers.filter((y) => s.bookings.some((b) => b.singerId === y.id))).filter((y) => D.binds.counts(y.bind, x));
  const m = r.text;
  switch (r.key) {
    case 'afford': return m === '残りで払える' && key === 'offer' && isAfford(s, c, list);
    case 'needed': return m === '約束に要る人' && lacks.length > 0 && (key === 'offer' ? list.demand : c.needed);
    case 'surged': return m === 'いま急上昇' && s.surged.includes(x.id);
    case 'demand': return lacks.some((y) => m === `約束の${DEMAND[y.bind.sponsorId](x)}`);
    case 'hint': return m === '最後の舞台かも' && key !== 'offer' && s.farewellHints.includes(x.id);
    case 'retiring': return m === '最後の舞台' && key === 'offer' && s.retiring.some((y) => y.singerId === x.id);
    case 'fit': {
      if (key === 'offer') return false;
      const t = B.tiers.find((y) => y.key === c.tier);
      return m === '企画に合う' && key !== 'booking' && (c.prob > t.prob || c.value > t.value);
    }
    case 'top': return m === '数字はいちばん' && most((y) => y.rating);
    case 'big': return key !== 'offer' && m === '当たれば大きい' && c.prob > 0 && most((y) => y.value);
    case 'broad': return m === '幅広い世代に' && mine.length >= 4;
    case 'edge': return ['10代に強い', '70代に強い'].includes(m) && mine.some((g) => m === `${g}代に強い`);
    case 'cheap': return m === 'いちばん安い' && most((y) => -cost(y));
    case 'easy': return key === 'offer' && m === '受けてくれそう' && c.reply >= 80 && list.every((y) => y.reply <= c.reply);
    case 'sure': return key !== 'offer' && m === '当たりやすい' && c.prob >= 0.7;
    case 'solid': return m === '手堅い数字' && list.some((y) => y.rating < c.rating);
    case 'strong': return mine.some((g) => m === `${g}代に強い`);
    default: return false;
  }
}

// 「残りで払える」（D-098 (2)）が本当か：c はその行のおすすめで★でなく、おすすめの全員は残りで払え、行のどの★の人に替えても残りを超える
function isAfford(s, c, list) {
  const v = E.view(s);
  const rows = v.offer.rows.filter((r) => !r.filledBy);
  if (c.reason.star || !rows.some((r) => r.recommended === c.singerId)) return false;
  const amount = (id) => rows.flatMap((r) => r.cards).find((y) => y.singerId === id).refusal.standard.amount;
  const others = rows.map((r) => r.recommended).filter((id) => id !== c.singerId);
  const over = (id) => Math.round((others.concat(id).reduce((a, y) => a + amount(y), 0) - v.budget.left) * 10) > 0;
  // 替えると約束が果たせなくなる人は、お金のせいではない
  const kept = (id) => D.binds.promises(s, others.concat(id).map((y) => singer(s, y))).filter((y) => y.ok).length;
  const stars = list.filter((y) => y.reason.star);
  return !over(c.singerId) && stars.length > 0 && stars.every((y) => over(y.singerId) && kept(y.singerId) >= kept(c.singerId));
}

// ★の札の文と光る項目が、視点（企画・夏フェスと推し・流行り・足りない世代）のとおりか
function isStarTrue(s, c, key, eye, list) {
  const r = c.reason;
  const x = singer(s, c.singerId);
  const mine = strongOf(x).map((g) => GENS[g]);
  const lit = (want) => String(r.lit) === want; // 視点の根拠と、文に出ている言葉の項目だけ。約束にも合う人の、約束の曲は光らない（D-098）
  // 引退を宣言した人のほうが高い行では「数字が高い」（T-739）
  if (r.key === 'best') return r.text === (list.some((y) => y.rating > c.rating) ? '数字が高い' : '数字はいちばん') && lit('rating') && key === 'offer';
  const base = { theme: ['企画向き', '企画'], trend: ['流行り', '流行'] }[r.key];
  if (base && r.text === `${base[0]}で安い`) return r.lit.includes('cost');
  if (base && [`${base[0]}で堅い`, `${base[0]}の一発`].includes(r.text)) return r.lit.includes('hit') && (!r.text.endsWith('一発') || c.tier === 'longshot');
  if (base && r.text === `${base[1]}＋大当たり`) return r.lit.includes('hit');
  if (base && r.text === `${base[0]}で快諾`) return r.lit.includes('reply');
  if (base && r.text.startsWith(`${base[1]}＋`)) return r.lit.includes('gens') && mine.some((g) => r.text === `${base[1]}＋${g}代`);
  if (key === 'summer') {
    if (r.key === 'fest') return r.text === 'フェスで1位！' && s.season.fest[0].singerId === x.id && lit(c.pact ? 'fest,pact' : 'fest,hit');
    return r.key === 'pact' && r.text === 'スポンサー推し' && !!c.pact && lit('pact');
  }
  if (key === 'trend') {
    const kind = config.season.trend.kinds.find((k) => k.key === s.season.trend);
    return r.text === '流行りど真ん中' && lit(`${kind.who.genres ? 'genre' : 'gens'},hit`);
  }
  if (key === 'offer') {
    const weak = eye.gens.filter((g) => g.state !== 'ok' && mine.includes(g.label)).map((g) => g.label);
    const said = r.text.match(/^([\d・]+)代(に届く|向きで安い|向きで快諾)$/);
    return r.key === 'gens' && r.lit[0] === 'gens' && !!said && said[1].split('・').every((g) => weak.includes(g)) && lit({ に届く: 'gens', 向きで安い: 'gens,cost', 向きで快諾: 'gens,reply' }[said[2]]);
  }
  const theme = {
    tear: ['企画に合う！', 'genre,hit'], heisei: ['企画に合う！', 'genre,hit'], next: ['企画に合う！', 'rookie,hit'], finale: ['大勝負の切り札', 'hit'], longshot: ['大穴の年！', 'hit'],
    open: ['8月まで堅く', 'hit'], all: ['当たりやすい！', 'hit'], rivalry: ['接戦に強い', 'rating'], set: ['演出が映える', 'genre'],
  }[s.choices.theme];
  return r.key === 'theme' && r.text === theme[0] && lit(theme[1]);
}

test('(2) 理由：どの札にも1つ、本当のことだけ。光るのは札の行にある項目だけ。★は今回の視点に合う札だけ（約束に要る人は、ほかの理由の先頭。D-096 (1)）。同じ行に同じ文はなく、同じ画面に同じ理由は2枚まで。7字まで（seed 1〜300 × 1〜3年目）', () => {
  const seen = new Set();
  const count = {};
  const look = (s, x, label) => {
    const key = keyOf(s);
    const shown = {};
    const weak = key === 'offer' && x.eye.gens.some((g) => g.state !== 'ok');
    // 10月は、どの年も★の札がある（D-095 (1)）。足りない世代に届く人がいなければ、行ごとに予想のいちばん高い人
    if (key === 'offer') {
      const stars = x.rows.map((row) => row.cards.filter((c) => askable(s)(c) && c.reason.star));
      assert.ok(stars.flat().length > 0, label);
      const best = x.rows.map((row) => row.cards.filter((c) => c.reason.key === 'best'));
      if (best.flat().length) {
        assert.ok(['全世代に届く！ あとは数字で', 'あとは数字で選ぼう'].includes(x.eye.title), label);
        x.rows.forEach((row, i) => {
          const list = starable(s, row.cards.filter(askable(s)));
          assert.ok(best[i].length === 1 && best[i][0].rating === Math.max(...list.map((c) => c.rating)), label);
        });
      } else assert.ok(weak, label);
    }
    for (const row of x.rows) {
      const list = Object.assign(row.cards.filter(askable(s)), { demand: row.demand });
      const texts = list.map((c) => c.reason.text);
      assert.equal(new Set(texts).size, texts.length, `${label} ${row.key}：${texts}`);
      for (const c of list) {
        const r = c.reason;
        const where = `${label} ${row.key} ${c.singerId} ${r.text}`;
        assert.deepEqual(Object.keys(r), ['key', 'text', 'star', 'lit']);
        assert.equal(c.rookie, singer(s, c.singerId).appearances === 0, where); // 初出場の印（D-095 (2)）
        if (r.lit.includes('rookie')) assert.ok(c.rookie, where);
        assert.ok(r.lit.filter((i) => i !== 'rookie').length <= 2, where); // D-098 (1)
        assert.ok(width(r.text) <= 7 && !/[{}]/.test(r.text), where);
        assert.ok(new Set(r.lit).size === r.lit.length && r.lit.every((i) => i === 'rookie' || x.items.includes(i)), where);
        if (key !== 'offer') assert.equal(r.star, s.booking.rows.find((y) => y.key === row.key).cards.some((y) => y.singerId === c.singerId && y.star), where);
        assert.ok(r.star ? isStarTrue(s, c, key, x.eye, list) : isTrue(s, r, c, list, key), where);
        if (!r.star) shown[r.text] = (shown[r.text] || 0) + 1;
        else if (key === 'offer' && r.key === 'gens') assert.ok(weak);
        seen.add(`${r.star ? '★' : ''}${r.key}`);
        count[key] = (count[key] || 0) + 1;
      }
      assert.ok(list.filter((c) => c.reason.key === 'gens').length <= 2, label);
    }
    for (const t of Object.keys(shown)) assert.ok(shown[t] <= (t.startsWith('約束の') ? 1 : 2), `${label} ${t} ${shown[t]}`);
  };
  const n = visit(1, 300, 3, look, true);
  visit(894, 894, 2, look); // 「幅広い世代に」はめったに出ない（約束と「いちばん」が先に決まる）
  assert.ok(n > 2000, String(n));
  assert.deepEqual(['★theme', '★fest', '★pact', '★trend', '★gens', '★best', ...B.reasons.filter((r) => !r.star && r.key !== 'afford').map((r) => r.key)].filter((k) => !seen.has(k)), []); // afford は下のテスト
});

test('(2) お金が足りずに★の人を選べなかった行は、おすすめの人の理由が「残りで払える」（光るのは値段だけ。D-098 (2)）。おすすめと★は変わらない。画面に2枚まで', () => {
  const seen = { rows: 0, afford: 0, full: 0, two: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    let s0 = E.create({ seed });
    while (s0.phase !== 'offer') s0 = next(s0);
    for (const left of [0.8, 1.1, 1.4, 1.7, 2.0]) {
      const s = plain(s0);
      s.money.meeting = Math.round((s.money.meeting - E.view(s).budget.left + left) * 10) / 10;
      if (seed % 3 === 0) {
        Object.assign(s, { cast: [], bookings: [] }); // 8行の年
        D.cards.open(s);
      }
      delete s.offers.notes;
      D.reasons.noteOffer(s);
      const rows = E.view(s).offer.rows;
      let shown = 0;
      for (const row of rows) {
        const list = Object.assign(row.cards.filter(askable(s)), { demand: row.demand });
        for (const c of list) {
          const label = `seed ${seed} 残り${left} ${row.key} ${c.singerId} ${c.reason.text}`;
          seen.rows += 1;
          if (c.reason.key === 'afford') {
            shown += 1;
            assert.ok(isTrue(s, c.reason, c, list, 'offer') && String(c.reason.lit) === 'cost' && !c.reason.star, label);
          } else if (isAfford(s, c, list)) {
            assert.equal(rows.flatMap((y) => y.cards).filter((y) => y.reason.key === 'afford').length, 2, label);
            seen.full += 1;
          }
        }
      }
      assert.ok(shown <= 2);
      seen.afford += shown;
      if (shown === 2) seen.two += 1;
      // もう一度決めても同じ。おすすめは、★の印だけから決まる
      const again = plain(s);
      D.reasons.noteOffer(again);
      assert.deepEqual(plain(again.offers.notes), plain(s.offers.notes));
      assert.deepEqual(plain(D.casting.offerPlan(s, s.offers.notes.cards)), plain(s.offers.notes.rec));
    }
  }
  assert.ok(seen.afford > 30, JSON.stringify(seen));
  if (process.env.SEEN) console.log(seen);
});

test('(2) 理由の順：config の並びで先にある本当の理由は、同じ行のほかの札が使っているか、画面の上限に届いている', () => {
  const plainReasons = B.reasons.filter((r) => !r.star);
  visit(301, 400, 2, (s, x, label) => {
    const key = keyOf(s);
    const cards = x.rows.flatMap((row) => row.cards.filter(askable(s)));
    const times = (text) => cards.filter((c) => !c.reason.star && c.reason.text === text).length;
    for (const row of x.rows) {
      const list = Object.assign(row.cards.filter(askable(s)), { demand: row.demand });
      for (const c of list) {
        if (c.reason.star) continue;
        const at = plainReasons.findIndex((r) => r.key === c.reason.key);
        for (const r of plainReasons.slice(0, at)) {
          if (r.text.includes('{') || !isTrue(s, { key: r.key, text: r.text }, c, list, key)) continue;
          if (r.key === 'fit' && list.every((y) => isTrue(s, { key: 'fit', text: r.text }, y, list, key))) continue; // 行の全員に効く年は使わない
          if (r.key === 'cheap' || r.key === 'top' || r.key === 'big' || r.key === 'easy') {
            const tie = { cheap: (y) => (key === 'offer' ? y.refusal.standard.amount : y.cost), top: (y) => y.rating, big: (y) => y.value, easy: (y) => y.reply }[r.key];
            if (list.some((y) => y !== c && tie(y) === tie(c))) continue; // 同じ数なら前の札だけ
          }
          assert.ok(list.some((y) => y !== c && y.reason.text === r.text) || times(r.text) >= (r.max || B.reasonMax), `${label} ${row.key} ${c.singerId}：${c.reason.text} より ${r.text}`);
        }
      }
    }
  });
});

test('(3) 理由と予想は開いたときに1回だけ決まる：札を押しても・回しても変わらない。view は state を書き換えない', () => {
  visit(1, 40, 1, (s, x, label) => {
    if (s.phase !== 'booking') return;
    const read = (t) => plain(E.view(t).booking.rows.map((r) => r.cards.map((c) => [c.singerId, c.reason, c.rating])));
    const before = JSON.stringify(s);
    const first = read(s);
    assert.equal(JSON.stringify(s), before);
    let t = s;
    for (const c of x.rows.flatMap((r) => r.cards)) {
      t = E.apply(t, { type: 'toggleCandidate', singerId: c.singerId }).state;
      assert.deepEqual(read(t), first, label);
      assert.equal(E.view(t).booking.later, 8 - s.bookings.length - E.view(t).booking.rows.flatMap((r) => r.cards).filter((y) => y.picked).length);
    }
    const spun = E.apply(s, { type: 'proceed' }).state;
    if (spun.phase === 'booking') assert.deepEqual(read(spun), first, label);
  });
});

test('(3) 打診：頼んだあと・取り消したあとに決め直す。断られた・決まった札の理由は残る。おまかせのあとも、どの札にも理由がある', () => {
  const seen = { changed: 0, declined: 0, cast: 0, released: 0, passed: 0 };
  visit(1, 80, 2, (s, x, label) => {
    if (s.phase !== 'offer') return;
    const all = (t) => {
      for (const c of E.view(t).offer.rows.flatMap((r) => r.cards)) {
        assert.ok(c.reason && c.rating > 0, `${label} ${c.singerId}`);
        assert.equal(c.reply, Math.round((1 - c.refusal.standard.p) * 100));
      }
      // いまの state から、はじめから決め直しても同じ（頼める札）
      const u = plain(t);
      D.reasons.noteOffer(u);
      assert.deepEqual(plain(u.offers.notes), plain(t.offers.notes), label);
    };
    all(s);
    const notes = plain(s.offers.notes.cards);
    const id = x.rows[0].recommended;
    const t = E.apply(s, { type: 'offer', singerId: id, fee: 'standard' }).state;
    all(t);
    assert.equal(t.rng === s.rng, false);
    const mine = E.view(t).offer.rows.flatMap((r) => r.cards).find((c) => c.singerId === id);
    if (mine && ['declined', 'cast'].includes(mine.state)) {
      assert.deepEqual(plain(mine.reason), notes[id].reason);
      seen[mine.state] += 1;
    }
    if (Object.keys(notes).some((k) => k !== id && t.offers.notes.cards[k] && JSON.stringify(t.offers.notes.cards[k]) !== JSON.stringify(notes[k]))) seen.changed += 1;
    const back = E.actions(s).find((a) => a.type === 'releaseBooking');
    if (back) {
      const u = E.apply(s, back).state;
      all(u);
      seen.released += 1;
    }
    const auto = E.apply(s, { type: 'autoOffer' }).state;
    all(auto);
    assert.equal(E.view(auto).offer.eye.title, '出場者がそろった！');
    // 決まった行も、選ばなかった札を残す（D-096 (4)）：同じ並びで、state は 'passed'（押せない）。ほかの行の札になった人は、そちらだけに出る
    for (const [before, after] of [[s, t], [s, auto]]) {
      const [v, w] = [before, after].map((y) => E.view(y).offer.rows);
      const ids = w.flatMap((r) => r.cards.map((c) => c.singerId));
      assert.equal(new Set(ids).size, ids.length, `${label}：同じ歌手が2枚`);
      for (const r of w) {
        for (const c of r.cards) assert.equal(c.state === 'passed', !!r.filledBy && !['cast', 'declined'].includes(c.state), label);
        if (!r.filledBy) continue;
        seen.passed += r.cards.filter((c) => c.state === 'passed').length;
        const old = v.find((q) => q.key === r.key).cards.map((c) => c.singerId);
        const kept = r.cards.map((c) => c.singerId).filter((id) => old.includes(id));
        assert.deepEqual(plain(kept), plain(old.filter((id) => kept.includes(id))), `${label}：並び`);
        for (const c of r.cards) if (c.state === 'passed') assert.ok(!E.actions(after).some((a) => a.singerId === c.singerId), label);
      }
    }
  });
  assert.ok(Object.values(seen).every((v) => v > 5), JSON.stringify(seen));
});

test('理由と視点を決めるのに本筋の乱数を引かず、年の始めの state（保存）に残らない', () => {
  const X = loadEngine();
  // もう一度決め直しても、乱数も中身も動かない
  const { noteOffer } = X.reasons;
  X.reasons.noteOffer = (s, quick) => {
    const { rng } = s;
    noteOffer(s, quick);
    const once = plain(s.offers);
    noteOffer(s, quick);
    assert.deepEqual([plain(s.rng), plain(s.offers)], [plain(rng), once]);
  };
  for (let seed = 1; seed <= 10; seed += 1) {
    let a = E.create({ seed });
    let b = X.engine.create({ seed });
    for (let i = 0; i < 2000 && a.year < 3 && a.phase !== 'ending'; i += 1) {
      a = next(a);
      b = X.engine.apply(b, X.engine.actions(b)[0]).state;
      if (a.phase !== 'year' || a.day === 0) assert.deepEqual(plain(a), plain(b), `seed ${seed}`);
      if (a.day === 0 && a.phase === 'year') assert.deepEqual(Object.keys(a.offers), ['declined', 'holds', 'last']);
    }
  }
});

test('(5) おすすめ：推しが入り、約束を守れ、残りを超えない。枠を埋め、あとの席のお金を残せる選び方の中で、★の枚数がいちばん多く、その中で約束の余りがあり、見込みがいちばん高い（seed 1〜300 × 1〜3年目。全部の選び方と比べる）', () => {
  const seen = { full: 0, starRow: 0, starPicked: 0, looked: 0 };
  const cent = (v) => Math.round(v * 100) / 100;
  visit(1, 300, 3, (s, x, label) => {
    if (s.phase !== 'booking') return;
    const cards = x.rows.flatMap((r) => r.cards.map((c) => Object.assign({ row: r.key, take: r.take }, c)));
    const booked = s.singers.filter((y) => s.bookings.some((b) => b.singerId === y.id));
    const left = D.money.left(s.money);
    const usual = s.singers.reduce((a, y) => a + D.casting.amountOf(y, 'standard'), 0) / s.singers.length;
    const judge = (ids) => {
      const list = cards.filter((c) => ids.includes(c.singerId));
      const cost = cent(list.reduce((a, c) => a + c.cost, 0));
      const chosen = booked.concat(list.map((c) => singer(s, c.singerId)));
      return {
        ids,
        room: chosen.length < 8 ? D.binds.promises(s, chosen, chosen.length + 1).filter((y) => y.ok).length : 0, // あとの席の1つが要求に当てはまらない人でも果たせる数（D-095 (3)）
        pact: list.filter((c) => c.pact).length,
        kept: D.binds.demands(s, chosen).filter((d) => d.ok).length,
        over: cost > left,
        n: list.length,
        spare: left - cost - usual * (8 - chosen.length) > -1e-6,
        stars: list.filter((c) => c.reason.star).length,
      };
    };
    const rec = judge(Object.values(x.recommended.picks).flat());
    const ways = [];
    for (let m = 0; m < 1 << cards.length; m += 1) {
      const list = cards.filter((c, i) => (m >> i) & 1);
      if (x.rows.every((r) => list.filter((c) => c.row === r.key).length <= r.take)) ways.push(judge(list.map((c) => c.singerId)));
    }
    assert.equal(rec.pact, cards.filter((c) => c.pact).length, label);
    let able = ways.filter((w) => w.pact === rec.pact);
    assert.equal(rec.kept, Math.max(...able.map((w) => w.kept)), label);
    able = able.filter((w) => w.kept === rec.kept);
    if (able.some((w) => !w.over)) {
      assert.ok(!rec.over, label);
      able = able.filter((w) => !w.over);
      assert.equal(rec.n, Math.max(...able.map((w) => w.n)), label);
      able = able.filter((w) => w.n === rec.n && w.spare);
      if (able.length) {
        assert.ok(rec.spare, label);
        assert.equal(rec.stars, Math.max(...able.map((w) => w.stars)), label);
        seen.full += 1;
        able = able.filter((w) => w.stars === rec.stars);
        assert.equal(rec.room, Math.max(...able.map((w) => w.room)), label);
        able = able.filter((w) => w.room === rec.room);
        // 見込みを数えるのは recheck 組まで（それより多い年は、軽い点の上から）
        if (able.length > 1 && able.length <= B.recheck && s.seed % 3 === 0) {
          const look = (w) => D.forecast.lookOf(s, Object.fromEntries(x.rows.map((r) => [r.key, w.ids.filter((id) => r.cards.some((c) => c.singerId === id))]))).chance;
          assert.equal(look(rec), Math.max(...able.map(look)), label);
          seen.looked += 1;
        }
      }
    }
    for (const r of x.rows) {
      if (!r.cards.some((c) => c.reason.star)) continue;
      seen.starRow += 1;
      if (r.cards.some((c) => c.reason.star && c.picked)) seen.starPicked += 1;
    }
  }, true);
  assert.ok(seen.full > 1000 && seen.looked > 40 && seen.starPicked > seen.starRow * 0.97, JSON.stringify(seen));
});
