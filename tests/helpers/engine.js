'use strict';
// エンジンのファイルを、ビルドと同じ順（src/engine/order.json）で読み込む道具。
// エンジンはモジュールではなく globalThis.Dopa に登録する普通のスクリプトなので、
// vm で1つのコンテキストに同じ順に読み込む（docs/dev-plan.md 8節）。

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');
const ENGINE_DIR = path.join(ROOT, 'src', 'engine');

function engineFiles() {
  const order = JSON.parse(fs.readFileSync(path.join(ENGINE_DIR, 'order.json'), 'utf8'));
  return order.map((name) => path.join(ENGINE_DIR, name));
}

// エンジンを読み込んで globalThis.Dopa を返す。呼ぶたびに新しいコンテキストを作る
function loadEngine() {
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  for (const file of engineFiles()) {
    const code = fs.readFileSync(file, 'utf8');
    vm.runInContext(code, context, { filename: path.relative(ROOT, file) });
  }
  if (!sandbox.Dopa) throw new Error('エンジンを読み込んでも globalThis.Dopa がありません');
  return sandbox.Dopa;
}

// config だけを、このテストの世界（realm）の素のオブジェクトとして返す。
// vm の中で作られた配列は別の realm の Array なので、そのまま assert.deepStrictEqual に
// かけるとプロトタイプ違いで落ちる。structuredClone でこちら側に写して使う。
function loadConfig() {
  return structuredClone(loadEngine().config);
}

// T-602（企画書15.1。D-066）で動かした値と T-617（企画書15.2a）の名物歌手・持ち味の効き目を、T-601 まで（M5 の終わり）の値に戻す（config を書き換える。呼んだ側が自分のエンジンの config を渡す）。
// 乱数の固定の値（T-151・T-153・98b0ba9・43a2f5f で測った値）を確かめるテストは、この値のエンジンで回す：顔ぶれの人数が変わると
// create で引く乱数の数と打診の数が変わるので、固定の値は今の値では再現しない。M5 の値のエンジンで固定の値と同じなら、
// T-602 が乱数の引く順（式）を変えていない（変えたのは値だけ）ことになる。M5 の形の保存から続けるテスト（6E4）の保存づくりにも使う
const M5_VALUES = {
  perGenre: { enka: 3, kayo: 3, y90: 3, y00: 3, y10: 4, y20: 4, now: 4 },
  growthRoster: { min: 20, max: 28 },
  debut: { count: [1, 3], genreBase: { enka: 0.2, kayo: 0.2, y90: 0.2, y00: 0.2, y10: 0.5, y20: 1, now: 2 }, deficit: 3 },
  perTeam: 6,
  shortfallNeed: 2.0,
  budgetAmounts: [4, 5, 6, 7, 8],
  jackpotFrom: 8,
  heavyBase: 0.0004,
  // T-617（企画書15.2a）：名物歌手なし（最初の顔ぶれは T-616 までの抽選。乱数の引く順も T-616 と同じ。持ち味は名前の流れで名前のあとに引く）
  stars: [],
  // T-617 の2回目（企画書15.2a。docs/api.md 11.7 (u3)）：持ち味の効き目なし（M5 には効き目がなかった）。traits の effect を {} にする
  // （効き目の式は、effect にその項目がなければ何もしない。乱数の引く数と順は効き目があってもなくても同じ）
  traitEffects: false,
  // T-606（企画書15.3。docs/api.md 11.3 (r1')）：企画会議・スポンサー営業・演出の発注を、おすすめを選ばずに（何も選んでいない draft で）開く。
  // actions()[0] で歩くテストの選び方（テーマは先頭・司会は払える先頭・スポンサー0社・演出なし）が M5 と同じになる
  recommendPreselect: [],
  // T-703（企画書16.2。D-074 (b3)）：声がけ会議のない暦（スポンサー営業は6月2日）。乱数を引く日が T-701 までと同じになる
  sponsorDate: { month: 6, day: 2 },
  // T-734（企画書16.12）：打診は9月5日（10月10日に動かした）
  offerDate: { month: 9, day: 5 },
  // T-705（企画書16.5）：引退宣言なし（ほのめかしの立った歌手は、次の年の始めに引退するだけ）
  announceRate: 0,
  // T-706（企画書16.5）：活動自粛なし
  suspendRate: 0,
  // T-708（12節）：1年目の目標（31.5 → 33.0 に上げた）
  targetStart: 31.5,
};
function m5Values(c) {
  const v = structuredClone(M5_VALUES);
  c.singer.roster.perGenre = v.perGenre;
  c.growth.roster = v.growthRoster;
  c.growth.debut = v.debut;
  c.cast.perTeam = v.perTeam;
  c.show.shortfall.need = v.shortfallNeed;
  c.budgetMeeting.amounts = v.budgetAmounts;
  c.budgetMeeting.jackpotFrom = v.jackpotFrom;
  c.trouble.heavy.base = v.heavyBase;
  c.singer.stars = v.stars;
  if (!v.traitEffects) for (const t of c.singer.traits) t.effect = {};
  c.booking.feature = {}; // T-703：イベント枠の効き目（企画書16.2）は M5 になかった
  c.recommend.preselect = v.recommendPreselect;
  c.growth.farewell.announce.rate = v.announceRate;
  c.trouble.suspension.rate = v.suspendRate;
  c.producer.targetStart = v.targetStart;
  beforeBooking(c);
  return c;
}

// T-703：声がけ会議のない T-701 までの暦に戻す（config を書き換える）。固定の値（乱数の順）を測ったときの暦で回すテストが使う。
// この暦のエンジンで固定の値と同じなら、T-703 が乱数の引く順（1日の中・操作の中）を変えていないことになる（変えたのは暦だけ）
function beforeBooking(c) {
  const rounds = c.booking.rounds.map((r) => r.key); // T-734：出演交渉は1年に3回（予定のイベントは booking・summer・trend）
  c.events.splice(0, c.events.length, ...c.events.filter((e) => !rounds.includes(e.key)));
  for (const key of rounds) delete c.calendar.eventDates[key];
  c.calendar.eventDates.sponsor = structuredClone(M5_VALUES.sponsorDate);
  c.calendar.eventDates.offer = structuredClone(M5_VALUES.offerDate);
  return c;
}

// T-703：声がけ会議だけ、おすすめを選ばずに開く（config を書き換える）。actions()[0] で歩くと声がけなしの年になり、出場者はみな打診で決まる
// （T-701 までと同じ組み方。sim の2つの AI は開いたときの選択を見ずに声がけをするので、AI で歩くと声がけなしにはならない）。
// 打診で呼んだ歌手の降板・替えるを足場にするテストが使う（声がけそのものは booking-t703.test.mjs・booking-ai-t703.test.mjs）
function noBooking(c) {
  c.recommend.preselect = c.recommend.preselect.filter((k) => k !== 'booking');
  return c;
}

// T-606：おすすめを選ばずに開く（T-605 までの開き方）だけを戻す（config を書き換える。呼んだ側が自分のエンジンの config を渡す）。
// actions()[0] で歩いて、T-605 までに決めたシードの場面（降板のある年・ケチ進行の年など）や固定の値を使うテストが使う。
// おすすめそのもの（view の recommended）は残る
function noPreselect(c) {
  c.recommend.preselect = [];
  return c;
}

// T-708：どの会社にも縛りがない（config を書き換える）。actions()[0] で歩くと、おすすめの会社（T-708 から、指名を出す会社も選ぶ）と契約するので、
// 約束を破る・外す・動かすときの調整費や違約金だけを見るテストが、会社の撤退と混ざらないように使う（縛りそのものは binds-t707・breaks-t707 のテスト）
function noBinds(c) {
  for (const x of c.sponsor.options) x.binds = [];
  return c;
}

module.exports = { loadEngine, loadConfig, engineFiles, ROOT, ENGINE_DIR, M5_VALUES, m5Values, noPreselect, noBooking, beforeBooking, noBinds };
