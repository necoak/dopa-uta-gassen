'use strict';
// 春・夏・秋の育成スピン（企画書2節・5節・11節。D-041。持ち主：qa。T-153・回94）。
//
// ここは `docs/game-design.md`（2節「1年の流れ」、5節「スロットの役」、11節「画面一覧」）と D-041 の文章から期待値を書く。
// 実装（src/engine/）の中身には合わせない。企画書の文：
//   2節  5月下旬 春の育成スピン「注目する歌手を1組選んで**スロット**を回す。当たると勢い・人気が上がり、ランク（G〜S）が上がることもある」
//        8月 夏の育成スピン「春と同じ」／10月上旬 秋の育成スピン「春と同じ。出場が決まった歌手も選べる」
//        勢い・人気の上下は「春・夏・秋の育成スピンとは別に、裏側で動く」
//   5節  育成スピンの役は「大当たり・当たり・小当たり・はずれ」。「春・夏・秋に1回ずつ。選んだ歌手の勢い・人気が上がる。はずれでも下がらない」
//   3節  ギャラの相場は年をまたぐときだけ動く（D-043。年の途中の育成スピンでは動かない）
// 数値（確率・上がる幅・ランクの境目・人気と話題性の上限）は企画書にない（T-154 で決める・Q3）ので、ここでは数を決め打たず、規則（下がらない・幅の中・境目で決まる）と
// 「空回りでないこと」（実際に回した数、役が出た数、ランクが上がった数の下限）だけを見る。下限は、測った値の半分以下に置いた（下げて通すためではない）。
// 画面に出す言葉と phase・操作・イベントの名前は docs/api.md のキー（phase `train`、操作 `spinTrain`、イベント `trainSpun`、役 `jackpot`・`win`・`small`・`miss`）。
// 乱数はテスト側のシード付き。エンジンは Dopa.engine。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const { Dopa, E } = D.load();

const OUTCOMES = ['jackpot', 'win', 'small', 'miss']; // 5節：大当たり・当たり・小当たり・はずれ（api.md 3節の役のキー）
const OUTCOME_LABELS = { jackpot: '大当たり', win: '当たり', small: '小当たり', miss: 'はずれ' };
const SEASONS = ['spring', 'summer', 'autumn']; // 春・夏・秋
const SEASON_LABELS = { spring: '春の育成スピン', summer: '夏の育成スピン', autumn: '秋の育成スピン' }; // 2節の表のイベント名
const FIELDS = ['popularity', 'buzz']; // 勢い（話題性）・人気（api.md の field）
const DERIVED = ['ranks', 'rank', 'blurb']; // 数値（人気・勢い）から決まる view の項目（企画書15.2。回310-1）

// 通し番号 → { month, dayOfMonth }（4月1日が 0）
function dateOf(day) {
  let d = day;
  for (let m = 4; m <= 12; m += 1) {
    if (d < D.MONTH_DAYS[m]) return { month: m, dayOfMonth: d + 1 };
    d -= D.MONTH_DAYS[m];
  }
  throw new Error('日付の外 ' + day);
}

const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 歌手の id → ギャラ（view の singers は人気の高い順で、スピンで並びが変わるので、id の順にそろえて比べる）
const feeMap = (singers) => singers.map((s) => [s.id, s.fee]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

// ---------------------------------------------------------------------------
// 通しプレイから、育成スピンの1回ごとの記録を集める（読み取りだけ）
// ---------------------------------------------------------------------------
// chooser：育成スピンの歌手は、秋は7割で「出場が決まった歌手」から選ぶ（秋に出場者を選べることを通しで確かめるため）。ほかの操作は uta-driver.js の重みどおり
function makeChooser(Eng) {
  return (state, actions, rnd) => {
    if (state.phase === 'train') {
      const spins = actions.filter((a) => a.type === 'spinTrain');
      if (spins.length) {
        const v = Eng.view(state);
        if (v.train.season === 'autumn' && rnd() < 0.7) {
          const cast = spins.filter((a) => v.singers.find((s) => s.id === a.singerId).cast);
          if (cast.length) return cast[Math.floor(rnd() * cast.length)];
        }
        return spins[Math.floor(rnd() * spins.length)];
      }
    }
    return D.pickAction(actions, rnd);
  };
}

function newAcc() {
  return {
    runs: 0, years: 0, opened: 0, spins: 0, closed: 0,
    bySeason: { spring: 0, summer: 0, autumn: 0 },
    outcome: { jackpot: 0, win: 0, small: 0, miss: 0 },
    gainSum: { jackpot: 0, win: 0, small: 0, miss: 0 },
    fieldGainSum: { jackpot: [0, 0], win: [0, 0], small: [0, 0], miss: [0, 0] },
    rankUps: 0, rankUpBySeason: { spring: 0, summer: 0, autumn: 0 }, rankUpViewTrue: 0,
    autumnWithCast: 0, autumnCastPicked: 0, autumnCastPickedUp: 0, castStayed: 0,
    feedChecked: 0, feedMissing: [], nonCastSpins: 0,
    rejectedChecked: 0, feeChecked: 0, othersChecked: 0, capped: 0,
    yearly: [], // { seed, year, opened: [{ season, date }], spun: [season] }
    problems: [],
  };
}

function collectTrain(Eng, Cfg, seeds, opts, acc) {
  const o = opts || {};
  const range = Cfg.singer.statRange;
  const ranks = Cfg.singer.ranks;
  const chooser = makeChooser(Eng);
  for (const seed of seeds) {
    let Y = null;
    let pending = null; // 直前の spinTrain の記録（proceed で履歴を見る）
    const startYear = (n) => { Y = { seed, year: n, opened: [], spun: [], closed: [] }; acc.yearly.push(Y); };
    startYear(1);
    D.playOne(Eng, {
      seed,
      yearCap: o.yearCap,
      weights: o.weights,
      maxSteps: o.yearCap ? D.STEP_CAP_LONG : D.STEP_CAP,
      chooser,
      onStep({ before, action, result }) {
        const after = result.state;
        const where = `seed ${seed}・${before.year}年・${before.phase}→${after.phase}・${action.type}`;
        const bad = (msg) => acc.problems.push(`${where}：${msg}`);
        const types = result.events.map((e) => e.type);

        // 開いたとき（eventOpened key train）：春・夏・秋、まだ回していない、操作は全員の spinTrain
        for (const e of result.events) {
          if (e.type !== 'eventOpened' || e.key !== 'train') continue;
          const v = Eng.view(after);
          acc.opened += 1;
          Y.opened.push({ season: v.train.season, date: dateOf(e.day), day: e.day });
          acc.bySeason[v.train.season] = (acc.bySeason[v.train.season] || 0) + 1;
          if (e.random) bad('育成スピンは予定のイベント（random でない）');
          if (v.train.spun !== false || v.train.canProceed !== false) bad('開いたときにもう回してある');
          if (v.train.label !== SEASON_LABELS[v.train.season]) bad(`ラベル ${v.train.label}`);
          const acts = Eng.actions(after);
          if (!acts.length || !acts.every((a) => a.type === 'spinTrain')) bad(`回す前の操作が spinTrain だけでない ${JSON.stringify(acts.map((a) => a.type))}`);
          // 注目する歌手を1組選ぶ：顔ぶれの全員。秋は出場が決まった歌手も入る
          const ids = acts.map((a) => a.singerId).sort();
          const vids = v.singers.map((s) => s.id).sort();
          if (!eq(ids, vids)) bad('選べる歌手が顔ぶれ（view.singers）の全員と違う');
          if (new Set(ids).size !== ids.length) bad('同じ歌手の spinTrain が重なっている');
          if (v.train.season === 'autumn') {
            const cast = v.singers.filter((s) => s.cast);
            if (cast.length) {
              acc.autumnWithCast += 1;
              for (const c of cast) if (!ids.includes(c.id)) bad(`秋に出場が決まった歌手 ${c.id} を選べない`);
            }
          }
        }

        if (before.phase === 'train' && action.type === 'spinTrain') {
          const vb = Eng.view(before);
          const va = Eng.view(after);
          acc.spins += 1;
          if (!eq(types, ['trainSpun'])) { bad(`spinTrain のイベントが trainSpun だけでない ${JSON.stringify(types)}`); return; }
          const e = result.events[0];
          const sb = vb.singers.find((s) => s.id === action.singerId);
          const sa = va.singers.find((s) => s.id === action.singerId);
          if (!sb || !sa) { bad('選んだ歌手が view にいない'); return; }
          if (e.singerId !== action.singerId) bad('trainSpun の歌手が選んだ歌手と違う');
          if (e.season !== vb.train.season) bad('trainSpun の季節が今の育成スピンと違う');
          if (!OUTCOMES.includes(e.outcome)) { bad(`知らない役 ${e.outcome}`); return; }
          if (vb.train.odds.find((x) => x.key === e.outcome) === undefined) bad('出た役が odds（役の目安）にない');
          // 勢い・人気の両方の行が出る。before は回す前の値、after は回したあとの view の値
          const byField = Object.fromEntries(e.changes.map((c) => [c.field, c]));
          for (const f of FIELDS) if (!byField[f]) bad(`changes に ${f} がない`);
          let total = 0;
          let rankUp = false;
          let allCapped = true;
          const fieldGain = [0, 0];
          FIELDS.forEach((f, i) => {
            const c = byField[f];
            if (!c) return;
            if (c.before !== sb[f]) bad(`${f} の before ${c.before} が回す前の値 ${sb[f]} と違う`);
            if (c.after !== sa[f]) bad(`${f} の after ${c.after} が回したあとの view の値 ${sa[f]} と違う`);
            // 下がらない（はずれでも）。数値の幅の中
            if (c.after < c.before) bad(`${f} が下がった ${c.before}→${c.after}（役 ${e.outcome}）`);
            if (!(c.after >= range[f][0] && c.after <= range[f][1])) bad(`${f}=${c.after} が幅 ${range[f]} の外`);
            if (c.before < range[f][1]) allCapped = false;
            // ランクは数値から決まる（境目は config.singer.ranks）。下がらない。view の ranks は回したあとの値
            if (c.rankBefore !== D.rankLetter(ranks, c.before)) bad(`${f} の rankBefore ${c.rankBefore} が数値 ${c.before} と合わない`);
            if (c.rankAfter !== D.rankLetter(ranks, c.after)) bad(`${f} の rankAfter ${c.rankAfter} が数値 ${c.after} と合わない`);
            if (sa.ranks[f] !== c.rankAfter) bad(`view の ${f} のランク ${sa.ranks[f]} が rankAfter ${c.rankAfter} と違う`);
            const ri = ranks.findIndex((r) => r.rank === c.rankBefore);
            const rj = ranks.findIndex((r) => r.rank === c.rankAfter);
            if (rj > ri) bad(`${f} のランクが下がった ${c.rankBefore}→${c.rankAfter}`); // ranks は上（S）から並ぶので、添字が大きいほど下
            if (rj < ri) rankUp = true;
            fieldGain[i] = c.after - c.before;
            total += c.after - c.before;
          });
          acc.outcome[e.outcome] += 1;
          acc.gainSum[e.outcome] += total;
          acc.fieldGainSum[e.outcome][0] += fieldGain[0];
          acc.fieldGainSum[e.outcome][1] += fieldGain[1];
          if (e.outcome === 'miss') {
            // はずれは変わらない（5節：はずれでも下がらない。上がりもしない）
            if (total !== 0) bad(`はずれなのに数値が動いた ${JSON.stringify(e.changes)}`);
          } else if (allCapped) {
            acc.capped += 1;
          } else if (!(total > 0)) {
            bad(`${e.outcome}（当たり）なのに勢い・人気が上がらなかった ${JSON.stringify(e.changes)}`);
          }
          if (rankUp) { acc.rankUps += 1; acc.rankUpBySeason[e.season] += 1; }
          if (va.train.result && va.train.result.rankUp === true) acc.rankUpViewTrue += 1;
          if (!va.train.result || va.train.result.rankUp !== rankUp) bad(`view.train.result.rankUp ${va.train.result && va.train.result.rankUp} がランクの上がり ${rankUp} と違う`);
          if (!va.train.result || va.train.result.outcome !== e.outcome) bad('view.train.result.outcome が出た役と違う');
          if (va.train.spun !== true || va.train.canProceed !== true) bad('回したあとなのに spun・canProceed が true でない');
          // ほかの数値・ほかの歌手・お金は動かさない（歌唱力・安定度・ギャラ・届く世代・相性・出場回数・出場が決まったか）
          for (const k of Object.keys(sb)) {
            // 数値から決まる項目（ranks・rank・blurb）は、人気・勢いが動けば変わってよい。ほかは動かさない
            if (FIELDS.includes(k) || DERIVED.includes(k)) continue;
            if (!eq(sb[k], sa[k])) bad(`選んだ歌手の ${k} が動いた ${JSON.stringify(sb[k])}→${JSON.stringify(sa[k])}`);
          }
          // rank（人気のランク）は ranks.popularity と同じ値（数値から決まっている）。blurb は文字列のまま
          if (sa.rank !== sa.ranks.popularity) bad(`view の rank ${sa.rank} が ranks.popularity ${sa.ranks.popularity} と違う`);
          if (sb.rank !== sb.ranks.popularity) bad(`回す前の rank ${sb.rank} が ranks.popularity ${sb.ranks.popularity} と違う`);
          if (typeof sa.blurb !== 'string' || sa.blurb === '') bad('回したあとの blurb が文になっていない');
          if (sb.fee !== sa.fee) bad('ギャラが動いた（年の途中では動かさない）');
          acc.feeChecked += 1;
          for (const s of vb.singers) {
            if (s.id === action.singerId) continue;
            const t = va.singers.find((x) => x.id === s.id);
            acc.othersChecked += 1;
            if (!t || !eq(s, t)) bad(`選ばなかった歌手 ${s.id} が動いた`);
          }
          if (vb.singers.length !== va.singers.length) bad('顔ぶれの数が変わった');
          if (!eq(vb.budget, va.budget)) bad('お金（予算）が動いた');
          if (sb.cast) {
            if (sb.cast !== sa.cast || sb.team !== sa.team) bad('出場が決まった歌手の出場・組が変わった');
            acc.castStayed += 1;
          }
          if (vb.train.season === 'autumn' && sb.cast) {
            acc.autumnCastPicked += 1;
            if (total > 0) acc.autumnCastPickedUp += 1;
          }
          if (!sb.cast) acc.nonCastSpins += 1;
          // 1回だけ：回したあとは proceed だけ。2回目の spinTrain は断られる。回す前の proceed は断られる
          const actsAfter = Eng.actions(after);
          if (!eq(actsAfter.map((a) => a.type), ['proceed'])) bad(`回したあとの操作が proceed だけでない ${JSON.stringify(actsAfter.map((a) => a.type))}`);
          const again = Eng.apply(after, { type: 'spinTrain', singerId: action.singerId });
          if (!isRejected(again) || !eq(again.state, after)) bad('2回目の spinTrain が断られない／state が変わった');
          const early = Eng.apply(before, { type: 'proceed' });
          if (!isRejected(early) || !eq(early.state, before)) bad('回す前の proceed が断られない／state が変わった');
          acc.rejectedChecked += 1;
          Y.spun.push(e.season);
          pending = { name: sb.name, day: Y.opened[Y.opened.length - 1].day, outcome: e.outcome, singerId: e.singerId, feeBefore: feeMap(vb.singers), budget: vb.budget };
        } else if (before.phase === 'train' && action.type === 'proceed') {
          acc.closed += 1;
          if (!eq(types, ['eventClosed', 'fed'])) bad(`proceed のイベントが eventClosed→fed でない ${JSON.stringify(types)}`);
          const closed = result.events.find((x) => x.type === 'eventClosed');
          if (closed && (closed.key !== 'train' || closed.delta !== 0)) bad(`eventClosed ${JSON.stringify(closed)}（お金は動かない）`);
          if (after.phase !== 'year') bad(`育成スピンを閉じたあとが年の進行でない（${after.phase}）`);
          Y.closed.push(true);
          // 履歴に流れる（2節：イベントのあとの履歴）：歌手の名前が入った行が、その日付で増える
          if (pending) {
            const va = Eng.view(after);
            acc.feedChecked += 1;
            const row = va.feed.find((f) => f.kind === 'singer' && f.text.includes(pending.name) && f.day === pending.day);
            if (!row) { acc.feedMissing.push(where); bad('履歴に、育成スピンの日付で歌手の名前が入った行（kind singer）が流れない'); }
            if (!eq(feeMap(va.singers), pending.feeBefore)) bad('育成スピンを閉じるときにギャラが動いた');
            if (!eq(va.budget, pending.budget)) bad('育成スピンを閉じるときにお金が動いた');
            pending = null;
          }
        } else if (before.phase === 'train') {
          bad('phase train で spinTrain・proceed 以外の操作が通った');
        }

        if (action.type === 'nextYear') startYear(after.year);
      },
    });
    acc.runs += 1;
  }
  acc.years = acc.yearly.length;
}

// 毎年、育成スピンが春・夏・秋の順に1回ずつ開き、1回ずつ回して閉じる（結果の年だけでなく、ending までのすべての年。ending は結果のあとなので、どの年も本番まで通っている）
function assertYears(acc, label) {
  for (const Y of acc.yearly) {
    const w = `${label} seed ${Y.seed}・${Y.year}年目`;
    assert.deepEqual(D.plain(Y.opened.map((x) => x.season)), SEASONS, `${w}：育成スピンは春・夏・秋の順に1回ずつ開く`);
    assert.deepEqual(Y.spun, SEASONS, `${w}：1回ずつ回す`);
    assert.equal(Y.closed.length, 3, `${w}：1回ずつ閉じる`);
    const [sp, su, au] = Y.opened.map((x) => x.date);
    assert.equal(sp.month, 5, `${w}：春は5月`);
    assert.ok(sp.dayOfMonth >= 21, `${w}：春は5月下旬（${sp.dayOfMonth}日）`);
    assert.equal(su.month, 8, `${w}：夏は8月`);
    assert.equal(au.month, 10, `${w}：秋は10月`);
    assert.ok(au.dayOfMonth <= 10, `${w}：秋は10月上旬（${au.dayOfMonth}日）`);
  }
}

// 役ごとの平均の上がり方：大当たり ≥ 当たり ≥ 小当たり ≥ はずれ（0）。名前の強さの順（5節）。人気・話題性のそれぞれでも、当たりなら平均で上がっている
function assertOutcomeStrength(acc, label) {
  const mean = (k) => acc.gainSum[k] / Math.max(1, acc.outcome[k]);
  assert.equal(mean('miss'), 0, `${label}：はずれは平均 0（変わらない）`);
  assert.ok(mean('small') > 0, `${label}：小当たりの平均 ${mean('small')}`);
  assert.ok(mean('win') > mean('small'), `${label}：当たり ${mean('win')} は小当たり ${mean('small')} より大きい`);
  assert.ok(mean('jackpot') > mean('win'), `${label}：大当たり ${mean('jackpot')} は当たり ${mean('win')} より大きい`);
  for (const k of ['jackpot', 'win', 'small']) {
    assert.ok(acc.fieldGainSum[k][0] > 0 && acc.fieldGainSum[k][1] > 0, `${label}：${OUTCOME_LABELS[k]}の勢い・人気は、どちらも平均では上がる ${JSON.stringify(acc.fieldGainSum[k])}`);
  }
}

// ---------------------------------------------------------------------------
// 通常の config のランダムな操作
// ---------------------------------------------------------------------------
let normalAcc = null;
let normalFail = null;
function getNormal() {
  if (normalFail) throw normalFail;
  if (!normalAcc) {
    try {
      const { Dopa: ND, E: NE } = D.load();
      normalAcc = newAcc();
      collectTrain(NE, ND.config, Array.from({ length: 300 }, (_, i) => 61000 + i), {}, normalAcc);
    } catch (e) { normalFail = e; throw e; }
  }
  return normalAcc;
}

let longAcc = null;
let longFail = null;
function getLong() {
  if (longFail) throw longFail;
  if (!longAcc) {
    try {
      const { Dopa: LD, E: LE } = D.load();
      LD.config.producer.targetStart = 5; // 足場：更迭されずに何年も続ける（uta-spec・uta-play と同じ）
      longAcc = newAcc();
      collectTrain(LE, LD.config, Array.from({ length: 30 }, (_, i) => 71000 + i), { yearCap: 9, weights: { retire: 0 } }, longAcc);
    } catch (e) { longFail = e; throw e; }
  }
  return longAcc;
}

test('2節 育成スピン：毎年、春（5月下旬）・夏（8月）・秋（10月上旬）に1回ずつ開き、1回ずつ回して閉じる（通常の config・ランダムな操作300回。毎年3回）', () => {
  const acc = getNormal();
  assert.deepEqual(acc.problems.slice(0, 5), [], `見つかった食い違い ${acc.problems.length} 件`);
  assertYears(acc, '通常');
  // 空回りでない
  assert.ok(acc.runs === 300 && acc.years >= 600, `年数 ${acc.years}`);
  assert.equal(acc.opened, acc.years * 3, '開いた回数 ＝ 年数 × 3');
  assert.equal(acc.spins, acc.years * 3, '回した回数 ＝ 年数 × 3');
  assert.equal(acc.closed, acc.years * 3, '閉じた回数 ＝ 年数 × 3');
  assert.ok(acc.bySeason.spring === acc.years && acc.bySeason.summer === acc.years && acc.bySeason.autumn === acc.years, JSON.stringify(acc.bySeason));
  console.log('uta-train 通常：', JSON.stringify({ runs: acc.runs, years: acc.years, spins: acc.spins, 役: acc.outcome, ランクが上がった: acc.rankUps, 秋に出場者: acc.autumnWithCast, 秋に出場者を選んだ: acc.autumnCastPicked, 上限で止まった: acc.capped }));
});

test('2節 育成スピン：注目する歌手を1組選ぶ。回すと勢い・人気が当たりの役で上がり、はずれでも下がらない（ほかの数値・ほかの歌手・ギャラ・お金は動かない）。役は4つとも出る', () => {
  const acc = getNormal();
  assert.deepEqual(acc.problems.slice(0, 5), [], `見つかった食い違い ${acc.problems.length} 件`);
  // 4つの役がどれも実際に出ている（空回りでない）。確率は企画書にないので、出方の割合は決め打たない
  for (const k of OUTCOMES) assert.ok(acc.outcome[k] >= 30, `${OUTCOME_LABELS[k]}が ${acc.outcome[k]} 回（役の出方 ${JSON.stringify(acc.outcome)}）`);
  assert.ok(acc.capped <= acc.spins * 0.1, `上限で止まった当たりが ${acc.capped} 回（多すぎると上がることが確かめられない）`);
  assertOutcomeStrength(acc, '通常');
  // 確かめた数：選んだ歌手以外の歌手 othersChecked、ギャラ feeChecked、2回目・早すぎる proceed の断り rejectedChecked
  assert.ok(acc.feeChecked === acc.spins && acc.rejectedChecked === acc.spins, `ギャラ ${acc.feeChecked}・断り ${acc.rejectedChecked}・スピン ${acc.spins}`);
  // 1回のスピンで、選ばなかった歌手の全員を見る。顔ぶれの数は config（singer.roster.perGenre の合計。15.1 で24→16）から読み、
  // 引退・デビューで揺れる分の余裕（もとの 24 組のときの 23−20 と同じ 3 人）を引く。1回あたり 12 人（実測は約 15.8 人）
  const rosterTotal = Object.values(Dopa.config.singer.roster.perGenre).reduce((a, b) => a + b, 0);
  const othersPerSpin = rosterTotal - 1 - 3;
  assert.ok(acc.othersChecked >= acc.spins * othersPerSpin, `選ばなかった歌手の確認 ${acc.othersChecked} 人（1スピンあたり ${othersPerSpin} 人以上）`);
  assert.ok(acc.feedMissing.length === 0 && acc.feedChecked === acc.spins, `履歴の確認 ${acc.feedChecked}（欠け ${acc.feedMissing.length}）`);
});

test('2節 育成スピン：ランクが上がるスピンがある（企画書「ランク（G〜S）が上がることもある」）。ランクは数値の境目で決まり下がらない。view のランク表示とも合う', () => {
  const acc = getNormal();
  assert.deepEqual(acc.problems.slice(0, 5), [], `見つかった食い違い ${acc.problems.length} 件`);
  assert.ok(acc.rankUps >= 100, `ランクが上がったスピンが ${acc.rankUps} 回（全 ${acc.spins} 回）`);
  assert.ok(acc.rankUps < acc.spins, '毎回ランクが上がる（それは「上がることもある」ではない）');
  assert.equal(acc.rankUpViewTrue, acc.rankUps, 'view.train.result.rankUp が true の回数がランクの上がった回数と合う');
  for (const s of SEASONS) assert.ok(acc.rankUpBySeason[s] >= 20, `${s}でランクが上がったスピンが ${acc.rankUpBySeason[s]} 回`);
});

test('2節 秋の育成スピン：出場が決まった歌手も選べる。選ぶと数値が上がるが、出場・組は変わらない（春・夏は顔ぶれの全員から選ぶ）', () => {
  const acc = getNormal();
  assert.deepEqual(acc.problems.slice(0, 5), [], `見つかった食い違い ${acc.problems.length} 件`);
  assert.ok(acc.autumnWithCast >= 100, `秋に出場が決まった歌手がいた年が ${acc.autumnWithCast}`);
  assert.ok(acc.autumnCastPicked >= 100, `秋に出場が決まった歌手を選んで回したスピンが ${acc.autumnCastPicked}`);
  assert.ok(acc.autumnCastPickedUp >= acc.autumnCastPicked * 0.5, `そのうち数値が上がったのが ${acc.autumnCastPickedUp}`);
  assert.ok(acc.castStayed >= acc.autumnCastPicked, `出場者を選んだあとも出場・組が変わらないことを ${acc.castStayed} 回確かめた`);
  assert.ok(acc.nonCastSpins >= 1000, `出場者でない歌手を選んだスピン ${acc.nonCastSpins}（春・夏と、秋の出場者以外）`);
});

test('2節 育成スピン（長く続けた通しプレイ。9年まで）：どの年も春・夏・秋に3回、1回ずつ。下がらず、役もランクも出る。通しで終わりに着く', () => {
  const acc = getLong();
  assert.deepEqual(acc.problems.slice(0, 5), [], `見つかった食い違い ${acc.problems.length} 件`);
  assertYears(acc, '長期');
  assert.ok(acc.years >= 120, `見た年が ${acc.years}`);
  assert.ok(acc.yearly.some((Y) => Y.year >= 6), '6年目以降まで続いた');
  assert.equal(acc.opened, acc.years * 3);
  assert.equal(acc.spins, acc.years * 3);
  assert.equal(acc.closed, acc.years * 3);
  for (const k of OUTCOMES) assert.ok(acc.outcome[k] >= 10, `${OUTCOME_LABELS[k]}が ${acc.outcome[k]} 回`);
  assertOutcomeStrength(acc, '長期');
  assert.ok(acc.rankUps >= 40, `ランクが上がったスピンが ${acc.rankUps} 回`);
  assert.ok(acc.autumnCastPicked >= 30, `秋に出場者を選んだ ${acc.autumnCastPicked}`);
  console.log('uta-train 長期：', JSON.stringify({ runs: acc.runs, years: acc.years, spins: acc.spins, 役: acc.outcome, ランクが上がった: acc.rankUps, 秋に出場者を選んだ: acc.autumnCastPicked }));
});

// ---------------------------------------------------------------------------
// 1回の育成スピンを手で動かす（回す前・回したあと・断り）と、年の進行の「次の予定」
// ---------------------------------------------------------------------------
function reachTrain(state, season) {
  let s = state;
  for (let n = 0; n < 3000; n += 1) {
    if (s.phase === 'train' && E.view(s).train.season === season) return s;
    const acts = E.actions(s);
    // 春・夏・秋の別の育成スピンは、回して閉じて先へ進む（actions の先頭）
    s = E.apply(s, acts[0]).state;
  }
  throw new Error(`${season} の育成スピンに着かない`);
}

test('5節 育成スピンは1つにつき1回だけ：回す前の proceed、2回目の spinTrain、顔ぶれにいない歌手、年の進行での spinTrain は断られ、state は変わらない', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const season of SEASONS) {
      const s = reachTrain(E.create({ seed }), season);
      const v = E.view(s);
      assert.equal(v.train.season, season);
      assert.equal(v.train.spun, false);
      assert.equal(v.train.canProceed, false);
      assert.ok(v.train.blockers.length >= 1, '回す前は進めない理由（blockers）が出る');
      const acts = E.actions(s);
      assert.ok(acts.length >= 12 && acts.every((a) => a.type === 'spinTrain'), `回す前は spinTrain だけ（${acts.length} 件）`);
      for (const bad of [{ type: 'proceed' }, { type: 'spinTrain', singerId: 'no-such-singer' }, { type: 'spinTrain' }, { type: 'nextYear' }, { type: 'advance' }]) {
        const r = E.apply(s, bad);
        assert.ok(isRejected(r), `seed ${seed}・${season}：${JSON.stringify(bad)} が断られない`);
        assert.ok(eq(r.state, s), `seed ${seed}・${season}：断られたのに state が変わった`);
      }
      const spun = E.apply(s, acts[0]);
      assert.deepEqual(D.plain(spun.events.map((e) => e.type)), ['trainSpun']);
      assert.deepEqual(D.plain(E.actions(spun.state).map((a) => a.type)), ['proceed']);
      const again = E.apply(spun.state, acts[1]);
      assert.ok(isRejected(again), `seed ${seed}・${season}：2回目の spinTrain が断られない`);
      assert.ok(eq(again.state, spun.state));
      const closed = E.apply(spun.state, { type: 'proceed' });
      assert.equal(closed.state.phase, 'year', '閉じると年の進行に戻る');
    }
  }
  // 年の進行・予算会議では spinTrain は断られる（育成スピンの日でないときは回せない）
  const s0 = E.create({ seed: 9 });
  const r = E.apply(s0, { type: 'spinTrain', singerId: E.view(s0).singers[0].id });
  assert.ok(isRejected(r) && eq(r.state, s0), '年の進行で spinTrain が通った');
});

test('2節 年の進行の「次の予定」：春の育成スピン→スポンサー営業→夏の育成スピン→歌手の打診→秋の育成スピン→演出の発注の順に出る（企画会議のあとが春、秋は打診のあと）', () => {
  for (const seed of [11, 12, 13]) {
    let s = E.create({ seed });
    const seen = [];
    for (let n = 0; s.phase !== 'result' && n < 3000; n += 1) {
      if (s.phase === 'year') {
        const nx = E.view(s).next;
        const label = nx && nx.label;
        if (seen[seen.length - 1] !== label) seen.push(label);
      }
      s = E.apply(s, E.actions(s)[0]).state;
    }
    assert.equal(s.phase, 'result', `seed ${seed}：結果まで進めた`);
    const order = ['企画会議', '春の育成スピン', 'スポンサー営業', '夏の育成スピン', '歌手の打診', '秋の育成スピン', '演出の発注'];
    const pos = order.map((l) => seen.indexOf(l));
    assert.ok(pos.every((p) => p >= 0), `seed ${seed}：次の予定に出ないものがある ${JSON.stringify(seen)}`);
    assert.deepEqual([...pos].sort((a, b) => a - b), pos, `seed ${seed}：次の予定の並び ${JSON.stringify(seen)}`);
    // 育成スピンの行きで、同じ予定の次の予定が出続けることはない（育成スピンの日に年の進行が戻らない）
    assert.equal(seen.filter((l) => /育成スピン/.test(l || '')).length, 3, `seed ${seed}：育成スピンの予定が3つ ${JSON.stringify(seen)}`);
  }
});

test('2節 勢い・人気の上下は、育成スピンとは別に裏側で動く：通しプレイで勢い・人気の上下（履歴の行）が育成スピンのほかに流れ、育成スピンのスピンでは起きない', () => {
  let momentum = 0;
  let trainMomentum = 0;
  let spins = 0;
  const { E: ME } = D.load();
  for (let i = 0; i < 60; i += 1) {
    D.playOne(ME, {
      seed: 62000 + i,
      chooser: makeChooser(ME),
      onStep({ before, action, result }) {
        for (const e of result.events) if (e.type === 'momentum') momentum += 1;
        if (before.phase === 'train') {
          spins += action.type === 'spinTrain' ? 1 : 0;
          for (const e of result.events) if (e.type === 'momentum') trainMomentum += 1;
        }
      },
    });
  }
  assert.ok(spins >= 300, `育成スピンが ${spins} 回`);
  assert.ok(momentum >= 200, `勢い・人気の上下が ${momentum} 回（育成スピンのほかにも流れる）`);
  assert.equal(trainMomentum, 0, '育成スピンの操作で momentum（勢い・人気の上下の行）は出ない');
});
