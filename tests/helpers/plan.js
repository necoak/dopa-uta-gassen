'use strict';
// 毎年ちがう企画会議（企画書16.9。docs/api.md 12.10。T-721）を、テストの足場で決まった形にする道具。
// 出し方そのもの（A1〜A5）は plan-t721.test.mjs が見る。

const plain = (v) => JSON.parse(JSON.stringify(v));

// 企画3つ・司会3人を決めた state（写し）。省けば T-720 までの3つずつ（空気は「涙と感動の名曲」が合うもの）
const BEFORE = { key: 'showa', themes: ['tear', 'heisei', 'next'], hosts: ['big', 'pop', 'ana'] };
function offerPlan(state, air) {
  return Object.assign({}, state, { air: plain(Object.assign({}, BEFORE, air)) });
}

// 毎年その企画がかならず出て、いちばん空気に合う（おすすめと sim の balanced が選ぶ）ようにする（config を書き換える）
function pinTheme(c, id) {
  for (const a of c.plan.airs) a.themes = [id];
  c.plan.themes.find((t) => t.id === id).need = 0;
  c.plan.bonus.repeat = 0;
  c.sim.balanced.themeWorth = {}; // T-723：sim の balanced が、企画ごとの強さ（表の数）でほかの企画を選ばないように
  return c;
}

// 毎年同じ企画で、決まりは何もない（企画の決まりに関わらないことだけを見るテスト。合う相手は「平成リバイバル」のまま）
function noRules(c) {
  c.plan.themes.find((t) => t.id === 'heisei').rules = [];
  return pinTheme(c, 'heisei');
}

// T-720 までの形の保存の run に、読んだときに埋まる3つのキーを足す。run を書き換えて返す
function withPlan(D, run) {
  Object.assign(run, { lastPlan: null, hitCount: 0 });
  run.air = plain(D.plan.draw(run));
  return run;
}

// T-720 までに測った state の固定の値と比べるために、T-721・T-734 で足したキー（どれも、本筋の乱数を引かずに決まるか、年の始めは空）を外す（state を書き換える）
function dropPlan(state) {
  for (const k of ['air', 'lastPlan', 'hitCount', 'season', 'shown']) delete state[k];
  delete state.counts.spins.bookingRounds;
}

// 今年の空気・去年と同じ・裏番組の分（T-722）をなくす（それに関わらない数字だけを見るテスト・T-721 までに測った固定の値と比べるテスト）
function noAir(c) {
  c.plan.bonus = { air: 0, repeat: 0 };
  for (const r of c.show.rivals) r.ura.drain = 0;
  return c;
}

module.exports = { offerPlan, pinTheme, noRules, noAir, withPlan, dropPlan };
