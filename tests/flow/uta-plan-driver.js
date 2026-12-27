'use strict';
// 企画書16.9「毎年ちがう企画会議」の通しテストが使う道具（持ち主：qa。T-724）。テストではない。
//
// 期待値の作り方：**だれの・どの枠の・どの札か**は企画書16.9 の表（と docs/api.md 12.10）から写し、**倍率と数**は config.plan から読む
// （数は sim でそろえるので、値が変わっても落ちないように）。エンジンの式（plan.js の odds・applyOdds）は呼ばない。

const assert = require('node:assert/strict');

// 16.8 の表（いつもの年の札）
const BASE = { favorite: { prob: 0.7, value: 1 }, rival: { prob: 0.4, value: 2.5 }, longshot: { prob: 0.15, value: 8 } };
const PROB_MAX = 0.95; // docs/api.md 12.10「確率の上限は 0.95」
const ROW_KEYS = ['openers', 'midpoint', 'feature', 'tori', 'ootori'];
// 企画9つ（1回目）。16.9 の表。相手（who）がある企画は3つだけ
const THEME_IDS = ['tear', 'heisei', 'next', 'finale', 'longshot', 'open', 'all', 'rivalry', 'set'];
const WHO_IDS = ['tear', 'heisei', 'next'];
// 今年の空気（8種）と、それに合う企画（docs/api.md 12.10 の表の「合う空気」を、空気の側から並べたもの）
const AIR_THEMES = {
  showa: ['tear', 'rivalry'],
  heisei: ['heisei', 'open'],
  oshi: ['next', 'open', 'all'],
  viral: ['next', 'longshot'],
  family: ['tear', 'all'],
  poor: ['longshot', 'all'],
  rich: ['finale', 'set'],
  music: ['finale', 'longshot', 'rivalry'],
};

const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;
const round6 = (v) => round(v, 6);
const round1 = (v) => round(v, 1);

const themeOf = (Dopa, id) => Dopa.config.plan.themes.find((t) => t.id === id);
const hostOf = (Dopa, id) => Dopa.config.plan.hosts.find((h) => h.id === id);
function ruleOf(item, pred, what) {
  const r = item.rules.find(pred);
  assert.ok(r, `${item.id}：${what} の決まりがない`);
  return r;
}

// 相手（16.9 の表：涙と感動の名曲＝演歌・歌謡曲、平成リバイバル＝90〜2010年代、次世代ブレイク＝初出場。ほかの6つには相手がない）
function whoOf(Dopa, id) {
  if (id === 'tear') return { genres: ['enka', 'kayo'] };
  if (id === 'heisei') return { genres: ['y90', 'y00', 'y10'] };
  if (id === 'next') return { tiers: ['rookie'] };
  return null;
}

// 歌手（view の singers の1つ：genre と tier を使う）がその企画の相手か。相手のない企画は false
function fits(Dopa, themeId, singer) {
  const who = whoOf(Dopa, themeId);
  if (!who) return false;
  return (who.genres || []).includes(singer.genre) || (who.tiers || []).includes(singer.tier);
}

// その企画の年に、その歌手がその行のその段にいるときの { prob, value }（16.9 の表を手で書いた式）。themeId が null ならいつもの年
function expectedOdds(Dopa, themeId, singer, rowKey, tierKey) {
  let { prob, value } = BASE[tierKey];
  if (themeId === 'tear' || themeId === 'heisei') {
    const r = ruleOf(themeOf(Dopa, themeId), (x) => x.kind === 'odds', '上乗せの倍');
    if (fits(Dopa, themeId, singer)) value *= r.value;
  } else if (themeId === 'next') {
    const r = ruleOf(themeOf(Dopa, themeId), (x) => x.kind === 'odds', '確率の倍');
    if (fits(Dopa, themeId, singer)) prob *= r.prob;
  } else if (themeId === 'finale') {
    const r = ruleOf(themeOf(Dopa, themeId), (x) => x.kind === 'odds' && x.value !== undefined, '大トリの倍');
    if (rowKey === 'ootori') { prob *= r.prob; value *= r.value; } else prob = 0;
  } else if (themeId === 'longshot') {
    const r = ruleOf(themeOf(Dopa, themeId), (x) => x.kind === 'odds' && x.prob > 0, '大穴の倍');
    if (tierKey === 'longshot') prob *= r.prob;
    if (tierKey === 'favorite') prob = 0;
  } else if (themeId === 'open') {
    const r = ruleOf(themeOf(Dopa, themeId), (x) => x.kind === 'odds', 'はじめの2組の倍');
    if (rowKey === 'openers') { prob *= r.prob; value *= r.value === undefined ? 1 : r.value; }
  }
  if (!(prob > 0)) return { prob: 0, value: 0 };
  return { prob: round(Math.min(PROB_MAX, prob), 6), value: round(value, 1) };
}

// 今年の流行りに合うか（企画書16.12。view の trend.who：曲のジャンルか、強く届く世代）。届き方は view の歌手の reach、「強く」の線は config
function fitsTrend(Dopa, trend, singer) {
  const { genres, gens } = trend.who;
  if (genres) return genres.includes(singer.genre);
  const keys = Dopa.config.generations.map((g) => g.key);
  return gens.some((g) => singer.reach[keys.indexOf(g)] >= Dopa.config.show.fatigue.strongAt);
}

// 8月の1位と9月の流行りを掛けた札の数（企画書16.12「1位は当たりの確率2倍」「流行りに合えば上乗せ2倍」「『当たりなし』になる企画の年も、フェス1位と
// 流行りに合う人は当たりが戻る」）。企画の決まりを入れた数（expectedOdds）に掛け合わせる。当たりなしにされた札は、段の元の数に戻してから掛ける。
// view は出演交渉を開いているときの view（booking.round・booking.eye.fest・trend を読む）
function seasonOdds(Dopa, themeId, singer, rowKey, tierKey, view) {
  const want = expectedOdds(Dopa, themeId, singer, rowKey, tierKey);
  const round = view.booking.round;
  const first = round === 'summer' && view.booking.eye.fest[0].singerId === singer.id;
  const fit = round === 'trend' && fitsTrend(Dopa, view.trend, singer);
  if (!first && !fit) return want;
  const base = want.prob > 0 ? want : BASE[tierKey];
  return { prob: round6(Math.min(PROB_MAX, base.prob * (first ? 2 : 1))), value: round1(base.value * (fit ? 2 : 1)) };
}

// 16.9「裏番組：当たった歌手の時間は取られない」：裏がドラマ一挙放送（r3。21時まで、全世代）の年は、当たった歌手の時間は、ほかの歌手なら取られる分
// （%ポイント。世代の重みの合計 × drain。世代の取りこぼしの係数の前）だけ高いまま。戻り：当たりの歌手と当たっていない歌手の差に足る分
function hitKeepsUra(Dopa, rivalKey, minute) {
  if (rivalKey !== 'r3' || minute >= 21 * 60) return 0;
  const c = Dopa.config.show;
  const weights = Object.values(c.generationWeights).reduce((a, b) => a + b, 0);
  return weights * c.rivals.find((r) => r.key === 'r3').ura.drain;
}

// 企画会議で theme（と host）を選んで閉じる（遊ぶ人ができる操作だけ）。s は企画会議の state。戻り：閉じたあとの state
function closePlan(E, s, themeId, hostId) {
  assert.equal(s.phase, 'plan', '企画会議でない');
  let t = s;
  const act = (a) => {
    const r = E.apply(t, a);
    assert.ok(!(r.events.length === 1 && r.events[0].type === 'rejected'), `${a.type} が断られた（${r.events[0] && r.events[0].reason}）`);
    t = r.state;
  };
  if (themeId) act({ type: 'pickTheme', theme: themeId });
  if (hostId) act({ type: 'pickHost', host: hostId });
  act({ type: 'proceed' });
  return t;
}

const offeredThemes = (E, s) => Array.from(E.view(s).plan.themes, (t) => t.id);

module.exports = { BASE, PROB_MAX, ROW_KEYS, THEME_IDS, WHO_IDS, AIR_THEMES, round, themeOf, hostOf, ruleOf, whoOf, fits, expectedOdds, fitsTrend, seasonOdds, hitKeepsUra, closePlan, offeredThemes };
