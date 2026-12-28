#!/usr/bin/env node
// docs/qa/feed-count.mjs（qa 回303。T-601。企画書15.4・docs/api.md 11.4）
// 年の進行の画面の履歴に、1年に何行流れるかを数える（エンジンだけ。DOM なし。ブラウザもいらない）。
//
//   node docs/qa/feed-count.mjs                         seed 1〜200・遊び方3つ（Dopa.sim.plays）・1〜3年目（既定）
//   node docs/qa/feed-count.mjs --seeds 1-100 --years 3 --policy none
//
// 数えるもの：各プレイを AI（Dopa.sim.decide）で3年目の終わりまで（更迭ならそこまで）遊ばせ、年の終わり（phase result）の view.feed の行の数。
//   - 月の見出し（kind 'month'）は数えない
//   - feedItem.major があれば（T-609 のあと）：major が true の行を「流れる行」、false の行を「小さな動き」と数える。なければ（M6 の前）全部の行が流れる行
//   - 内訳は kind ごと（world・singer・money・event・trouble）。major があれば、流れる行の内訳も
// 最後の行は決まった形：  履歴: 1年あたり 流れる xx.x 行（全部 yy.y 行）
//   （policy 全部・seed 全部・数えた年の全部の平均。T-616 と画面のタスクの検証が読む。M6 の前と後で同じ範囲にする）
// 読み取りだけ。エンジンは tools/sim.mjs の loadEngine で読み込む（src/engine/order.json の順。vm）。外部通信なし。

import { loadEngine } from '../../tools/sim.mjs';

function parseArgs(argv) {
  const o = { from: 1, to: 200, years: 3, policies: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const val = () => argv[(i += 1)];
    if (a === '--seeds') {
      const m = /^(\d+)-(\d+)$/.exec(String(val()));
      if (!m) fail('--seeds は 1-200 の形で書く');
      o.from = Number(m[1]);
      o.to = Number(m[2]);
    } else if (a === '--years') o.years = Number(val());
    else if (a === '--policy') o.policies = String(val()).split(',');
    else fail('知らない引数 ' + a + '（使い方：node docs/qa/feed-count.mjs [--seeds 1-200] [--years 3] [--policy none,spend,save]）');
  }
  if (!(o.from >= 1 && o.to >= o.from && o.years >= 1)) fail('引数の値が正しくない');
  return o;
}
function fail(msg) {
  console.error(msg);
  process.exit(2);
}

const opts = parseArgs(process.argv.slice(2));
const D = loadEngine();
const E = D.engine;
// 遊び方の名前は Dopa.sim.plays（T-815）。知らない名前は decide が none と同じに遊ぶので、ここで断る
if (opts.policies === null) opts.policies = [...D.sim.plays];
if (opts.policies.some((p) => !D.sim.plays.includes(p))) fail('--policy は ' + D.sim.plays.join('・') + ' のどれか');
const KINDS = ['world', 'singer', 'money', 'event', 'trouble'];

// 1プレイを years 年目の終わり（更迭ならそこ）まで遊ばせ、年ごとの行の数を返す
function playFeed(seed, policy, years) {
  let state = E.create({ seed, mode: 'normal' });
  const rows = [];
  for (let step = 0; step < 100000; step += 1) {
    if (state.phase === 'ending') break;
    if (state.phase === 'result') {
      const feed = E.view(state).feed.filter((x) => x.kind !== 'month');
      const hasMajor = feed.some((x) => x.major !== undefined);
      const shown = hasMajor ? feed.filter((x) => x.major === true) : feed;
      const count = (list) => {
        const o = {};
        for (const k of KINDS) o[k] = 0;
        for (const x of list) o[x.kind] = (o[x.kind] || 0) + 1;
        return o;
      };
      rows.push({ year: state.year, all: feed.length, shown: shown.length, hasMajor, allKinds: count(feed), shownKinds: count(shown) });
      if (state.year >= years) break;
    }
    const action = D.sim.decide(state, policy);
    if (!action) throw new Error('decide が操作を返さない（seed ' + seed + '・' + policy + '・' + state.phase + '）');
    state = E.apply(state, action).state;
  }
  return rows;
}

const total = { years: 0, all: 0, shown: 0, allKinds: {}, shownKinds: {}, hasMajor: false };
const byPolicy = {};
const add = (t, r) => {
  t.years += 1;
  t.all += r.all;
  t.shown += r.shown;
  if (r.hasMajor) t.hasMajor = true;
  for (const k of Object.keys(r.allKinds)) t.allKinds[k] = (t.allKinds[k] || 0) + r.allKinds[k];
  for (const k of Object.keys(r.shownKinds)) t.shownKinds[k] = (t.shownKinds[k] || 0) + r.shownKinds[k];
};
const byYear = {};
for (const policy of opts.policies) {
  const t = { years: 0, all: 0, shown: 0, allKinds: {}, shownKinds: {}, hasMajor: false };
  for (let seed = opts.from; seed <= opts.to; seed += 1) {
    for (const r of playFeed(seed, policy, opts.years)) {
      add(t, r);
      add(total, r);
      const y = (byYear[policy + ' ' + r.year + '年目'] = byYear[policy + ' ' + r.year + '年目'] || { years: 0, all: 0, shown: 0, allKinds: {}, shownKinds: {}, hasMajor: false });
      add(y, r);
    }
  }
  byPolicy[policy] = t;
}

const f1 = (x) => x.toFixed(1);
const kinds = (o, n) => KINDS.map((k) => k + ' ' + f1((o[k] || 0) / n)).join('　');
console.log('履歴の行の数（月の見出しを除く）。seed ' + opts.from + '〜' + opts.to + '・各 ' + opts.years + ' 年目まで・policy ' + opts.policies.join('・') + '・feedItem.major ' + (total.hasMajor ? 'あり（流れる行＝major が true）' : 'なし（全部の行が流れる行）'));
const line = (name, t) => {
  console.log(name + '：' + t.years + ' 年・1年あたり 流れる ' + f1(t.shown / t.years) + ' 行（全部 ' + f1(t.all / t.years) + ' 行）・全部の内訳 ' + kinds(t.allKinds, t.years) + (t.hasMajor ? '・流れる行の内訳 ' + kinds(t.shownKinds, t.years) : ''));
};
for (const policy of opts.policies) line(policy, byPolicy[policy]);
console.log('年目ごと：');
for (const k of Object.keys(byYear)) line('  ' + k, byYear[k]);
line('全体', total);
console.log('履歴: 1年あたり 流れる ' + f1(total.shown / total.years) + ' 行（全部 ' + f1(total.all / total.years) + ' 行）');
