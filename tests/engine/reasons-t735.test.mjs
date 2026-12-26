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

const askable = (s) => (c) => s.phase === 'booking' || c.state === 'free' || c.state === 'held';

test('(1) steps・eye・items：4つの帯が回ごとに進み、見出しに金色の字がある。{…} は残らない。札の行は回ごとの並び', () => {
  const themes = new Set();
  const seen = { pact: 0, plain: 0, weak: 0, full: 0 };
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
      if (!weak.length) assert.deepEqual([e.title, e.strong], ['全世代に届く！ あとは好みで', '全世代に届く！']);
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

// ★の札の文と光る項目が、視点（企画・夏フェスと推し・流行り・足りない世代）か約束のとおりか
function isStarTrue(s, c, key, eye) {
  const r = c.reason;
  const x = singer(s, c.singerId);
  const mine = strongOf(x).map((g) => GENS[g]);
  const base = { needed: ['約束向き', '約束'], theme: ['企画向き', '企画'], trend: ['流行り', '流行'] }[r.key];
  const demands = D.binds.active(s).filter((b) => b.key === 'castCount' && D.binds.counts(b, x));
  if (r.key === 'needed') assert.ok(key === 'offer' ? demands.length : c.needed);
  if (base && r.text === `${base[0]}で安い`) return r.lit.includes('cost');
  if (base && [`${base[0]}で堅い`, `${base[0]}の大穴`].includes(r.text)) return r.lit.includes('hit') && (!r.text.endsWith('大穴') || c.tier === 'longshot');
  if (base && r.text === `${base[1]}＋大当たり`) return r.lit.includes('hit');
  if (base && r.text === `${base[0]}で快諾`) return r.lit.includes('reply');
  if (base && r.text.startsWith(`${base[1]}＋`)) return r.lit.includes('gens') && mine.some((g) => r.text === `${base[1]}＋${g}代`);
  if (r.key === 'needed') return r.text === '約束に要る人' && String(r.lit) === (demands.some((b) => b.genres.length) ? 'genre' : '');
  if (key === 'summer') {
    if (r.key === 'fest') return r.text === 'フェスで1位！' && s.season.fest[0].singerId === x.id && String(r.lit) === (c.pact ? 'fest,hit,pact' : 'fest,hit');
    return r.key === 'pact' && r.text === 'スポンサー推し' && !!c.pact && String(r.lit) === 'pact';
  }
  if (key === 'trend') {
    const kind = config.season.trend.kinds.find((k) => k.key === s.season.trend);
    return r.text === '流行りど真ん中' && String(r.lit) === `${kind.who.genres ? 'genre' : 'gens'},hit`;
  }
  if (key === 'offer') {
    const weak = eye.gens.filter((g) => g.state !== 'ok' && mine.includes(g.label)).map((g) => g.label);
    const said = r.text.match(/^([\d・]+)代(に届く|向きで安い|向きで快諾)$/);
    return r.key === 'gens' && r.lit[0] === 'gens' && !!said && said[1].split('・').every((g) => weak.includes(g)) && String(r.lit) === { に届く: 'gens', 向きで安い: 'gens,cost', 向きで快諾: 'gens,reply' }[said[2]];
  }
  const theme = {
    tear: ['企画に合う！', 'genre,hit'], heisei: ['企画に合う！', 'genre,hit'], next: ['企画に合う！', 'hit'], finale: ['大勝負の切り札', 'hit'], longshot: ['大穴の年！', 'hit'],
    open: ['8月のため節約', 'cost'], all: ['当たりやすい！', 'hit'], rivalry: ['接戦に強い', 'rating'], set: ['演出が映える', 'genre'],
  }[s.choices.theme];
  return r.key === 'theme' && r.text === theme[0] && String(r.lit) === theme[1];
}

test('(2) 理由：どの札にも1つ、本当のことだけ。光るのは札の行にある項目だけ。★は視点に合う札と約束に要る札。同じ行に同じ文はなく、同じ画面に同じ理由は2枚まで。7字まで（seed 1〜300 × 1〜3年目）', () => {
  const seen = new Set();
  const count = {};
  const n = visit(1, 300, 3, (s, x, label) => {
    const key = keyOf(s);
    const shown = {};
    const weak = key === 'offer' && x.eye.gens.some((g) => g.state !== 'ok');
    for (const row of x.rows) {
      const list = row.cards.filter(askable(s));
      const texts = list.map((c) => c.reason.text);
      assert.equal(new Set(texts).size, texts.length, `${label} ${row.key}：${texts}`);
      for (const c of list) {
        const r = c.reason;
        const where = `${label} ${row.key} ${c.singerId} ${r.text}`;
        assert.deepEqual(Object.keys(r), ['key', 'text', 'star', 'lit']);
        assert.ok(width(r.text) <= 7 && !/[{}]/.test(r.text), where);
        assert.ok(new Set(r.lit).size === r.lit.length && r.lit.every((i) => x.items.includes(i)), where);
        if (key !== 'offer') assert.equal(r.star, s.booking.rows.find((y) => y.key === row.key).cards.some((y) => y.singerId === c.singerId && (y.star || y.needed)), where);
        assert.ok(r.star ? isStarTrue(s, c, key, x.eye) : isTrue(s, r, c, list, key), where);
        if (!r.star) shown[r.text] = (shown[r.text] || 0) + 1;
        else if (key === 'offer' && r.key === 'gens') assert.ok(weak);
        seen.add(`${r.star ? '★' : ''}${r.key}`);
        count[key] = (count[key] || 0) + 1;
      }
      assert.ok(list.filter((c) => c.reason.key === 'gens').length <= 2, label);
    }
    for (const t of Object.keys(shown)) assert.ok(shown[t] <= (t.startsWith('約束の') ? 1 : 2), `${label} ${t} ${shown[t]}`);
  }, true);
  assert.ok(n > 2000, String(n));
  assert.deepEqual(['★needed', '★theme', '★fest', '★pact', '★trend', '★gens', ...B.reasons.filter((r) => !r.star).map((r) => r.key)].filter((k) => !seen.has(k)), []);
});

test('(2) 理由の順：config の並びで先にある本当の理由は、同じ行のほかの札が使っているか、画面の上限に届いている', () => {
  const plainReasons = B.reasons.filter((r) => !r.star);
  visit(301, 400, 2, (s, x, label) => {
    const key = keyOf(s);
    const cards = x.rows.flatMap((row) => row.cards.filter(askable(s)));
    const times = (text) => cards.filter((c) => !c.reason.star && c.reason.text === text).length;
    for (const row of x.rows) {
      const list = row.cards.filter(askable(s));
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
      assert.equal(E.view(t).booking.later, 8 - s.bookings.length - E.view(t).booking.slots.filter((y) => y.singerId).length);
    }
    const spun = E.apply(s, { type: 'proceed' }).state;
    if (spun.phase === 'booking') assert.deepEqual(read(spun), first, label);
  });
});

test('(3) 打診：頼んだあと・取り消したあとに決め直す。断られた・決まった札の理由は残る。おまかせのあとも、どの札にも理由がある', () => {
  const seen = { changed: 0, declined: 0, cast: 0, released: 0 };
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
  });
  assert.ok(Object.values(seen).every((v) => v > 5), JSON.stringify(seen));
});

test('理由と視点を決めるのに本筋の乱数を引かず、年の始めの state（保存）に残らない', () => {
  const X = loadEngine();
  X.reasons.noteOffer = () => {};
  for (let seed = 1; seed <= 10; seed += 1) {
    let a = E.create({ seed });
    let b = X.engine.create({ seed });
    for (let i = 0; i < 2000 && a.year < 3 && a.phase !== 'ending'; i += 1) {
      a = next(a);
      b = X.engine.apply(b, X.engine.actions(b)[0]).state;
      const bare = plain(a);
      delete bare.offers.notes;
      if (a.phase !== 'year' || a.day === 0) assert.deepEqual(bare, plain(b), `seed ${seed}`);
      if (a.day === 0 && a.phase === 'year') assert.deepEqual(Object.keys(a.offers), ['declined', 'holds', 'last']);
    }
  }
});

test('(5) おすすめ：推しが入り、約束を守れ、残りを超えない。枠を埋め、あとの席のお金を残せる選び方の中で、★の枚数がいちばん多い（seed 1〜300 × 1〜3年目。全部の選び方と比べる）', () => {
  const seen = { full: 0, starRow: 0, starPicked: 0 };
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
      }
    }
    for (const r of x.rows) {
      if (!r.cards.some((c) => c.reason.star)) continue;
      seen.starRow += 1;
      if (r.cards.some((c) => c.reason.star && c.picked)) seen.starPicked += 1;
    }
  }, true);
  assert.ok(seen.full > 1000 && seen.starPicked > seen.starRow * 0.97, JSON.stringify(seen));
});
