'use strict';
// config.js の形のテスト。数値はすべて config に置く（CLAUDE.md）。ここでは形と整合だけを見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig, loadEngine } = require('../helpers/engine.js');

const config = loadConfig();
const Dopa = loadEngine(); // T-606：Dopa.engine.noticeWhens（知らせだけの画面の when の名前）を読む
const plain = (v) => JSON.parse(JSON.stringify(v));

test('モードの最初は通常', () => {
  assert.equal(config.modes[0].key, 'normal');
});

// ===========================================================================
// ドパ歌の節（T-101 で企画書 0.2 に組み直した）。期待するキーとラベルは docs/api.md 3節「名前の約束」の表から写す
// （config から読まない。config と api.md が食い違ったら、ここが落ちて知らせる）。
// ===========================================================================

// docs/api.md 3節の表の並び。ジャンルと勢い・人気の上下は「M1 で増減してよい」なので、増減したらここも直す
const NAMES = {
  teams: [['shu', '朱組'], ['gin', '銀組']],
  generations: [['g10', '10代'], ['g20', '20代'], ['g30', '30代'], ['g40', '40代'], ['g50', '50代'], ['g60', '60代'], ['g70', '70代']],
  tiers: [['rookie', '初出場'], ['regular', '常連'], ['veteran', '大御所']],
  genres: [
    ['enka', '演歌'], ['kayo', '歌謡曲'], ['y90', 'J-POP 90年代'], ['y00', 'J-POP 2000年代'],
    ['y10', 'J-POP 2010年代'], ['y20', 'J-POP 2020年代'], ['now', 'J-POP 今年'],
  ],
  periods: [['month', '月ごとに進む'], ['week', '週ごとに進む'], ['day', '日ごとに進む']],
  // T-701（企画書16.1。D-073）から8個（前の期待：11個。育成スピンの3つがあった）
  events: [
    ['budget', '予算会議'], ['plan', '企画会議'], ['sponsor', 'スポンサー営業'], ['booking', '出演交渉'], ['summer', '夏の出演交渉'], ['trend', '秋の出演交渉'], ['offer', '歌手の打診'],
    ['stage', '演出の発注'], ['announce', '出場歌手の発表'], ['order', '曲順の発表'], ['show', '大晦日 本番'],
  ],
  randomEvents: [['news', 'スポンサーのニュース'], ['guest', '急な話'], ['trouble', 'トラブル']],
  newsKinds: [['boom', '好調'], ['scandal', '不祥事']],
  momentumKinds: [['hit', '新曲のヒット'], ['drama', 'ドラマの主題歌'], ['slump', 'ツアーの不調'], ['duet', '共演で話題'], ['surge', '急上昇']],
  feedKinds: [
    ['month', '月の見出し'], ['world', '他局・世の中の動き'], ['singer', '歌手の勢い・人気'],
    ['money', 'お金の動き'], ['event', 'イベント'], ['trouble', 'トラブル'],
  ],
  'trouble.levels': [['light', '軽いトラブル'], ['heavy', '降板']],
  'trouble.kinds.light': [['tabloid', '週刊誌の報道'], ['agency', '事務所とのトラブル']],
  'trouble.kinds.heavy': [['health', '体調不良'], ['throat', '喉の不調'], ['suspension', '活動自粛']], // suspension は T-706（docs/api.md 12.4 (x1)。D-074 (b10)）
  'trouble.remedies': [['shrink', '枠を詰める'], ['substitute', '代役を立てる']],
  // T-521（D-061）：代役の候補の枠（docs/api.md 3.1節の trouble.substitute.kinds。先頭は cheap＝下のテスト）
  'trouble.substitute.kinds': [['cheap', '安く済む人'], ['popular', '人気のある人'], ['fill', '穴を埋める人']],
  'offer.fees': [['low', '相場より安く'], ['standard', '相場どおり'], ['high', '上乗せ']],
  'offer.answers': [['accept', '承諾'], ['hold', '保留'], ['decline', 'お断り']],
  'cut.kinds': [
    ['host', '司会を局アナに替える'], ['singer', '歌手を安い歌手に替える'], ['stage', '演出をとりやめる'],
    ['guest', '急な話をとりやめる'], ['reuseSet', 'セットを去年の使い回しにする'], ['borrow', '局から前借りする'],
  ],
  grades: [['flop', '失敗'], ['normal', '普通'], ['good', '好演'], ['great', '名演'], ['legend', '伝説の名演']],
  finalRanks: [['S', 'S'], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D']],
  verdicts: [['continue', '続投'], ['warned', '目標に届かず'], ['fired', '更迭']],
  endings: [['fired', '更迭'], ['retired', '勇退']],
};

// 'trouble.kinds.light' のような道筋で config の中を引く
function listOf(name) {
  return name.split('.').reduce((obj, k) => (obj == null ? undefined : obj[k]), config);
}

for (const [name, expected] of Object.entries(NAMES)) {
  test(`ドパ歌：${name} のキーとラベルは docs/api.md 3節と同じ並び`, () => {
    const list = listOf(name);
    assert.ok(Array.isArray(list), `${name} が配列でない`);
    assert.deepEqual(list.map((x) => [x.key, x.label]), expected);
  });
}

test('ドパ歌：0.2 で不要になったものは config にない（docs/decisions.md「0.2 で不要になったもの」）', () => {
  for (const key of ['seasons', 'seasonRoles', 'year', 'stages']) assert.equal(config[key], undefined, key);
  assert.equal(config.cast.budget, undefined, 'cast.budget');
  assert.ok(!config.trouble.levels.some((x) => x.key === 'none'), 'trouble.levels の none');
  for (const x of config.trouble.levels) assert.equal(x.prob, undefined, `trouble.levels.${x.key} の12月の確率`);
  for (const key of ['spin', 'autoCast', 'confirmCast', 'drawTrouble', 'shrink', 'startShow']) {
    assert.equal(config.timing[key], undefined, `timing.${key}`);
  }
});

test('ドパ歌：続投の判定の説明（verdictNotes）は判定のキーにだけ置き、目標に届かずに「あと1年」', () => {
  const keys = new Set(['continue', 'warned', 'fired']);
  for (const [k, v] of Object.entries(config.verdictNotes)) {
    assert.ok(keys.has(k), `verdictNotes.${k} は判定のキーでない`);
    assert.ok(typeof v === 'string' && v.length > 0, `verdictNotes.${k}`);
  }
  assert.equal(config.verdictNotes.warned, 'あと1年');
});

test('ドパ歌：確率を置いたところは、どれも 0〜1 で合計1', () => {
  const lists = {
    'trouble.kinds.light': config.trouble.kinds.light,
    'trouble.kinds.heavy': config.trouble.kinds.heavy,
    grades: config.grades,
  };
  for (const [name, list] of Object.entries(lists)) {
    for (const x of list) assert.ok(x.prob >= 0 && x.prob <= 1, `${name}.${x.key} の prob ${x.prob}`);
    const sum = list.reduce((a, x) => a + x.prob, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${name} の合計 ${sum}`);
  }
});

// T-701（企画書16.1。docs/api.md 12.1。D-073）：育成スピンの config はどこにもない（前の期待：役の確率は合計1・上がる幅は 0 以上・季節は events と1つずつ）
test('T-701 ドパ歌：config に育成スピンの値・キー・文がない', () => {
  assert.equal(config.train, undefined);
  const json = JSON.stringify(config);
  assert.ok(!/train/i.test(json), 'キーや値に train がない');
  assert.ok(!json.includes('育成'), '文に「育成」がない');
});

test('ドパ歌：ギャラの提示の倍率は、安く < 相場どおり（1）< 上乗せ', () => {
  const rate = Object.fromEntries(config.offer.fees.map((f) => [f.key, f.rate]));
  assert.ok(rate.low > 0 && rate.low < 1, `low ${rate.low}`);
  assert.equal(rate.standard, 1);
  assert.ok(rate.high > 1, `high ${rate.high}`);
});

test('ドパ歌：歌手の格は初出場が出場0回から始まり、境目の出場回数が増える順', () => {
  assert.equal(config.tiers[0].minAppearances, 0);
  for (let i = 1; i < config.tiers.length; i += 1) {
    assert.ok(Number.isInteger(config.tiers[i].minAppearances));
    assert.ok(config.tiers[i].minAppearances > config.tiers[i - 1].minAppearances, config.tiers[i].key);
  }
});

test('ドパ歌：軽いトラブルの話題性の幅は min ≤ max', () => {
  const [lo, hi] = config.trouble.lightBuzzDelta;
  assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi);
});

// T-602（企画書15.1。D-066）：前は「出場者は各組6組（企画書「MVPのスコープ」）」で perTeam 6。15.1 で各組4組・計8組
test('ドパ歌：出場者は各組4組・計8組（企画書15.1。D-066）', () => {
  assert.equal(config.cast.perTeam, 4);
  assert.equal(config.cast.perTeam * config.teams.length, 8);
});

// T-602（企画書15.1「顔ぶれは16組。ジャンルごとの内訳は古いジャンルに寄せる」。D-066。docs/backlog.md「T-602 の完了条件」の1）
test('ドパ歌：顔ぶれは16組で、各ジャンル2組以上、古いジャンル寄り（演歌・歌謡曲・90年代の合計が 2020年代・今年の合計より多い）。年の始めの人数の幅は16組をはさみ、下限は出場の数より多い', () => {
  const per = config.singer.roster.perGenre;
  assert.deepEqual(Object.keys(per), config.genres.map((g) => g.key));
  assert.equal(Object.values(per).reduce((a, n) => a + n, 0), 16);
  for (const g of config.genres) assert.ok(per[g.key] >= 2, `${g.key} は2組以上`);
  assert.ok(per.enka + per.kayo + per.y90 > per.y20 + per.now, '古いジャンル寄り');
  const r = config.growth.roster;
  assert.ok(r.min <= 16 && 16 <= r.max, `年の始めの人数の幅 ${r.min}〜${r.max} が16組をはさむ`);
  assert.ok(r.min > config.cast.perTeam * 2, '下限は出場の数（perTeam × 2）より多い');
  // デビューで内訳が新しいジャンルへ戻っていかない：足りないジャンルがないときの重み（genreBase）が、新しいジャンルほど大きくない
  const base = config.genres.map((g) => config.growth.debut.genreBase[g.key]);
  for (let i = 1; i < base.length; i += 1) assert.ok(base[i] <= base[0], `${config.genres[i].key} のデビューの重みが演歌より大きくない`);
});

// T-617（企画書15.2a「16組のジャンルの内訳は 15.1（T-602 で決めた内訳）に合わせる」。docs/backlog.md「T-617 の完了条件」の1回目の1）
test('ドパ歌：名物歌手（singer.stars）は16組で、ジャンルの数は顔ぶれの内訳（roster.perGenre）と同じ。持ち味は8種（企画書15.2a の表）', () => {
  const stars = config.singer.stars;
  assert.equal(stars.length, 16);
  const byGenre = Object.fromEntries(config.genres.map((g) => [g.key, 0]));
  for (const s of stars) byGenre[s.genre] += 1;
  assert.deepEqual(byGenre, config.singer.roster.perGenre);
  assert.equal(config.singer.traits.length, 8);
  const keys = config.singer.traits.map((t) => t.key);
  for (const s of stars) assert.ok(keys.includes(s.trait), `${s.key} の持ち味 ${s.trait}`);
});

// T-602（docs/backlog.md「T-602 の完了条件」の3 (b)）：世代の取りこぼしの need は出場の数に比例（2.0 × 出場の数 ÷ 12 の ±0.15）
test('ドパ歌：世代の取りこぼしの need は 2.0 × 出場の数 ÷ 12 の ±0.15（8組なら 1.18〜1.48）。strength・floor は T-601 までと同じ', () => {
  const center = (2.0 * config.cast.perTeam * 2) / 12;
  const need = config.show.shortfall.need;
  assert.ok(need >= Math.round((center - 0.15) * 100) / 100 && need <= Math.round((center + 0.15) * 100) / 100, `need ${need}（真ん中 ${center}）`);
  assert.equal(config.show.shortfall.strength, 1.4);
  assert.equal(config.show.shortfall.floor, 0.5);
});

// ---------------------------------------------------------------------------
// 暦（docs/api.md 3節「暦」）。月の長さは暦どおり、day は4月1日を0、12月31日が274
// ---------------------------------------------------------------------------

const MONTH_DAYS = [[4, 30], [5, 31], [6, 30], [7, 31], [8, 31], [9, 30], [10, 31], [11, 30], [12, 31]];

// { month, day } を、4月1日を0とする通し番号にする（テストの側で数える。config の months は使わない）
function dayIndex({ month, day }) {
  let n = 0;
  for (const [m, len] of MONTH_DAYS) {
    if (m === month) {
      assert.ok(Number.isInteger(day) && day >= 1 && day <= len, `${month}月${day}日 はない`);
      return n + day - 1;
    }
    n += len;
  }
  assert.fail(`${month}月 は4月〜12月の中にない`);
  return -1;
}

test('ドパ歌：暦は4月〜12月で、月の長さは暦どおり（12月31日が day 274）', () => {
  assert.deepEqual(config.calendar.months.map((m) => [m.month, m.days]), MONTH_DAYS);
  for (const m of config.calendar.months) assert.equal(m.label, `${m.month}月`);
  const total = config.calendar.months.reduce((a, m) => a + m.days, 0);
  assert.equal(total - 1, 274);
  assert.equal(dayIndex({ month: 12, day: 31 }), 274);
});

// T-701（企画書16.1。D-073）：11 → 8つ（育成スピンの3つをなくした。5月26日・8月20日・10月5日には予定のイベントがない）
// T-703（企画書16.2・D-074 (b3)）：8 → 9つ（声がけ会議 5月26日。スポンサー営業は 6月2日 → 5月19日）
// T-734（企画書16.12・D-094 (f6)）：9 → 11（出演交渉が 5月26日・8月25日・9月20日の3回になり、打診は 9月5日 → 10月10日）
test('ドパ歌：予定のイベントの日は events と同じ11で、同じ並び、日付の昇順', () => {
  const keys = ['budget', 'plan', 'sponsor', 'booking', 'summer', 'trend', 'offer', 'stage', 'announce', 'order', 'show'];
  assert.deepEqual(Object.keys(config.calendar.eventDates), keys);
  assert.deepEqual(['summer', 'trend', 'offer'].map((k) => config.calendar.eventDates[k]), [{ month: 8, day: 25 }, { month: 9, day: 20 }, { month: 10, day: 10 }], '企画書16.12');
  const days = keys.map((k) => dayIndex(config.calendar.eventDates[k]));
  for (let i = 1; i < days.length; i += 1) assert.ok(days[i] > days[i - 1], `${keys[i]} が ${keys[i - 1]} より前か同じ日`);
  assert.ok(days[0] >= 0);
  assert.deepEqual([config.calendar.eventDates.plan, config.calendar.eventDates.sponsor, config.calendar.eventDates.booking], [{ month: 5, day: 12 }, { month: 5, day: 19 }, { month: 5, day: 26 }], '企画書16.2');
});

test('ドパ歌：本番は12月31日、曲順の発表は12月24日以前', () => {
  assert.deepEqual(config.calendar.eventDates.show, { month: 12, day: 31 });
  assert.ok(dayIndex(config.calendar.eventDates.order) <= dayIndex({ month: 12, day: 24 }));
});

test('ドパ歌：週ごとは出場歌手の発表の翌日から、日ごとは12月25日から（D-014）', () => {
  const { week, day } = config.calendar.periodStarts;
  assert.equal(dayIndex(week), dayIndex(config.calendar.eventDates.announce) + 1);
  assert.deepEqual(day, { month: 12, day: 25 });
  assert.ok(dayIndex(week) < dayIndex(day));
});

test('ドパ歌：12月25日〜31日に、1日1つずつ日ごとの文がある', () => {
  const notes = config.calendar.dailyNotes;
  assert.deepEqual(notes.map((n) => [n.month, n.day]), [25, 26, 27, 28, 29, 30, 31].map((d) => [12, d]));
  for (const n of notes) assert.ok(typeof n.text === 'string' && n.text.length > 0, `${n.month}月${n.day}日`);
});

// ---------------------------------------------------------------------------
// 秒数（docs/api.md 9.5節「秒数の数え方」）
// ---------------------------------------------------------------------------

test('ドパ歌：秒数は docs/api.md 9.5節「秒数の数え方」のキーで、どれも正の数', () => {
  // T-701（企画書16.1）：育成スピンのスロットの trainSpin をなくした（前の期待：searchSpin と showOpen のあいだに trainSpin）
  const keys = ['month', 'week', 'day', 'eventFlash', 'budgetSpin', 'offerSpin', 'searchSpin', 'bookingSpin', 'bookingReach', 'bookingGap', 'showOpen', 'perform', 'result'];
  // M4（T-401。docs/api.md 3.1節の M4 の行）：倍率2つ・演出のキーの一覧・演出の秒数2つ。effectKeys のほかは正の数（tests/engine/view-t401.test.mjs）
  const m4 = ['fastForward', 'reducedMotion', 'effectKeys', 'reelStagger', 'gradeSpin'];
  // M6（T-606。docs/api.md 11.3 (r2)）：知らせだけの画面で自分で戻るまでの秒数（前の期待：m4 で終わり）
  const m6 = ['noticeHold'];
  assert.deepEqual(Object.keys(config.timing), keys.concat(m4, m6));
  for (const k of keys.concat(m6)) assert.ok(Number.isFinite(config.timing[k]) && config.timing[k] > 0, `${k}=${config.timing[k]}`);
  assert.ok(!config.timing.effectKeys.includes('noticeHold'), 'noticeHold は待ちで、演出ではない（動きを減らす設定の倍率を掛けない）');
});

// T-409（宿題 H-046 (1)）：秒数の値を固定する。I5（1年 5分以内）の測りと画面の演出の待ち（docs/api.md 9節 FX2・9.5節）が読む値なので、
// 知らずに変わると I5 と画面の待ちが黙って動く。M4 の仕上げ（T-409）では、実機の返事（docs/qa/device-check.md）がまだないので値を変えていない。
// 値を変えるタスクは、ここも直して I5 を測り直す（変えた値と前と後の I5 を報告に書く）
test('T-409 ドパ歌：秒数（config.timing）の値は M4 の仕上げの値のまま（変えたら I5 を測り直す）', () => {
  assert.deepEqual(config.timing, {
    month: 1.1,
    week: 0.8,
    day: 0.65,
    eventFlash: 1.0,
    budgetSpin: 1.0,
    offerSpin: 0.7,
    searchSpin: 0.8,
    bookingSpin: 1.2, // T-716（企画書16.8）：出演交渉のスロット1組。仮
    bookingReach: 0.8, // はじめの2つがそろった組（当たり・リーチ）で延びる分。仮
    bookingGap: 0.28, // 回504-1：組と組のあいだ（画面の値と同じ）
    showOpen: 1.8,
    perform: 4.2,
    result: 5,
    fastForward: 3,
    reducedMotion: 0.25,
    effectKeys: ['eventFlash', 'budgetSpin', 'offerSpin', 'searchSpin', 'bookingSpin', 'bookingReach', 'bookingGap', 'gradeSpin', 'reelStagger'], // T-701：trainSpin をなくした
    reelStagger: 0.28,
    gradeSpin: 1.2,
    // T-606（企画書15.3。PO の判断 (4) の案 2.5秒）：前の期待にはなかったキー。I5 は sim で測り直した（docs/backlog.md 回321 の報告）
    noticeHold: 2.5,
  });
});

// T-606（企画書15.3。docs/api.md 11.3 (r1)(r1')(r2)）：おすすめの決まりの値と文、知らせだけの画面の phase。
// おすすめの決まりは config.sim を使わない（PO の判断 (2)。回301 の推奨）ので、recommend のキーに sim の値の名前が入らないことも見る
test('T-606 ドパ歌：おすすめ（config.recommend）と知らせだけの画面（config.notice）の形', () => {
  const r = config.recommend;
  assert.deepEqual(Object.keys(r), ['preselect', 'host', 'sponsor', 'stage', 'texts']); // T-708：sponsor（人気の低い指名の見方）を足した。T-721：theme（くじの流れの名前）をなくした
  // T-703（企画書16.2 の最後の行）：声がけ会議も（前の期待：plan・sponsor・stage の3つ）
  assert.deepEqual(r.preselect, ['plan', 'sponsor', 'booking', 'stage'], '企画書15.3：企画会議・スポンサー営業・演出の発注（曲順は最初の並びがおすすめ）。16.2：声がけ会議');
  for (const k of ['host', 'stage']) assert.ok(r[k].share > 0 && r[k].share <= 1, `${k}.share ${r[k].share}`);
  assert.deepEqual(Object.keys(r.texts), ['plan', 'planCheap', 'sponsor', 'stage', 'stageNone']); // T-701：train・trainCast をなくした。T-708：sponsorTop（テーマに合う会社がないとき）をなくした
  assert.ok(r.sponsor.weakFrom > 0 && r.sponsor.weakFrom < 1 && r.sponsor.weakCost > 0, 'T-708：人気の低い指名の見方');
  for (const [k, t] of Object.entries(r.texts)) {
    assert.ok(typeof t === 'string' && t.length > 0 && !/[{}]/.test(t), `texts.${k}`);
    assert.ok(Array.from(t).length <= 40, `texts.${k} は40字まで（${Array.from(t).length}）`);
  }
  const json = JSON.stringify(r);
  for (const k of Object.keys(config.sim)) assert.ok(!json.includes(`"${k}"`), `recommend に sim のキー ${k} がない`);
  // notice：phase は docs/api.md 4節の phase、when は uta.js の NOTICE_WHEN の名前（Dopa.engine.noticeWhens）
  const n = config.notice;
  assert.deepEqual(plain(n.phases), [
    { phase: 'budget', when: 'spun' },
    { phase: 'booking', when: 'spun' }, // T-716（企画書16.8。docs/api.md 12.9）：出演交渉のスロットの結果
    // T-701（企画書16.1）：{ phase: 'train', when: 'spun' } をなくした
    { phase: 'news', when: 'boom' },
    // T-619（11.3 (r3)。D-072 (k2)）：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあと（前の期待：上の3行だけ）
    { phase: 'offer', when: 'full' },
    { phase: 'show', when: 'done' },
    { phase: 'cut', when: 'recovered' },
  ]);
  const whens = Array.from(Dopa.engine.noticeWhens);
  for (const row of n.phases) assert.ok(whens.includes(row.when), `when ${row.when}`);
});

test('ドパ歌：プロデューサーは2年続けて下回ると更迭。目標と勇退の条件は数で置かれている', () => {
  const p = config.producer;
  assert.equal(p.missLimit, 2);
  assert.ok(p.targetStart > 0 && p.targetStart < 100, `targetStart ${p.targetStart}`);
  assert.ok(p.targetStep >= 0, `targetStep ${p.targetStep}`);
  assert.ok(Number.isInteger(p.retireMinYears) && p.retireMinYears >= 1);
  assert.equal(typeof p.retireNeedsBest, 'boolean');
  assert.equal(typeof p.retireNeedsMet, 'boolean'); // D-042（T-151）：その年に目標に届いたことが要るか
  assert.ok(Number.isInteger(config.rating.decimals) && config.rating.decimals >= 0);
});

test('ドパ歌：sim の打ち切りの年数は1以上の整数', () => {
  assert.ok(Number.isInteger(config.sim.yearCap) && config.sim.yearCap >= 1);
});

test('T-201：見本のゲームの値は消え、version は 0.2（企画書1節）、modes は通常だけ（企画書8節、D-011）', () => {
  for (const key of ['abilities', 'abilityKeys', 'ranks', 'player', 'reel', 'game']) {
    assert.equal(config[key], undefined, `見本のゲームの ${key} が残っている`);
  }
  assert.equal(config.version, '0.2');
  assert.deepEqual(config.modes.map((m) => m.key), ['normal']);
  assert.equal(config.storage.key, 'dopautagassen.v1');
});

test('T-521：代役の候補の枠の先頭は cheap（actions() の先頭の代役が T-521 より前の1人目と同じ人。D-063）。spare の字があり、人数と提示は変えない', () => {
  const sub = config.trouble.substitute;
  assert.equal(sub.kinds[0].key, 'cheap');
  assert.equal(new Set(sub.kinds.map((k) => k.key)).size, sub.kinds.length, 'kinds のキーが重ならない');
  assert.ok(!sub.kinds.some((k) => k.key === 'spare'), 'spare は kinds に入れない（埋めの枠）');
  assert.equal(sub.spareLabel, 'ほかに頼める人');
  assert.equal(sub.candidates, 3);
  assert.equal(sub.fee, 'standard');
});

// T-603（企画書15.2・15.5。docs/api.md 11.2 (q1)・(q3)・(q5)・(q6)）：歌手の見せ方とテーマの文の config の形（中身は tests/engine/view-t603.test.mjs）
test('T-603：genres[].short・singer.blurbs・plan.policyTexts・plan.hosts[].short がある', () => {
  for (const g of config.genres) assert.ok(typeof g.short === 'string' && g.short.length > 0 && Array.from(g.short).length <= 2, g.key);
  const b = config.singer.blurbs;
  for (const k of ['main', 'withLow', 'statOrder', 'highMin', 'lowMax', 'high', 'plain', 'low', 'genre', 'tier']) assert.ok(b[k] !== undefined, `blurbs.${k}`);
  assert.ok(Number.isInteger(config.singer.blurbMax) && config.singer.blurbMax > 0);
  for (const k of ['theme', 'none', 'host', 'target', 'sep']) assert.ok(typeof config.plan.policyTexts[k] === 'string', `policyTexts.${k}`);
  for (const h of config.plan.hosts) assert.ok(typeof h.short === 'string' && h.short.length > 0, h.id);
});
