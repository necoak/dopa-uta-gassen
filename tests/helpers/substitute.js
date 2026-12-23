'use strict';
// 代役の候補の期待（T-521。D-061〜D-063）。エンジンのコード（src/engine/trouble.js）を読まずに、docs/api.md 5節「代役の候補（M5。T-521）」と
// docs/backlog.md「T-521 の完了条件」の 1 の文から書いた、テストのための別の数え方。state（JSON の素の値）と config から、
// [{ singerId, fee, kind }] を返す（枠の順）。
//
// - もと：出場していない・断っていない・今年降板していない・今年引退を宣言していない歌手（顔ぶれの並び）
// - 額：相場 × substitute.fee の提示の倍率を 0.1億円で丸める
// - cheap：額の安い順（同じなら人気の高い順、顔ぶれの並び）の先頭。popular：人気の高い順（同じなら額の安い順、顔ぶれの並び）の先頭。
//   その人が先の枠ですでに選ばれていたら spare
// - fill：まだ選ばれていない人で、降板した歌手と「いちばん強く届く世代」（reach の最大。同じなら若い世代）が同じ人か、ジャンルが同じ人。
//   世代が同じ人が先 → ジャンルも同じ人が先 → 降板した歌手のその世代への reach の大きい順 → cheap と同じ並び。いなければ spare
// - spare：まだ選ばれていない人のうち cheap と同じ並びの先頭。いなければそこで終わり
// - 数は substitute.candidates。kinds より多い枠は spare

const r1 = (v) => Math.round(v * 10) / 10 + 0;

function strongestGen(reach) {
  let best = 0;
  reach.forEach((r, g) => {
    if (r > reach[best]) best = g;
  });
  return best;
}

function expectedCandidates(state, config) {
  const sub = config.trouble.substitute;
  const rate = config.offer.fees.find((f) => f.key === sub.fee).rate;
  const castIds = state.cast.map((c) => c.id);
  const droppedIds = (state.dropouts || []).map((d) => d.singerId);
  // T-617（D-069 (1)）：ケチ進行の「安い歌手に替える」で外した歌手（offers.cutOut）は、その年は代役の候補に戻らない
  const cutOut = state.offers.cutOut || [];
  // T-705（企画書16.5）：引退を宣言した歌手は、代役（相場どおりで必ず受ける）にはならない
  const retiring = (state.retiring || []).map((r) => r.singerId);
  // T-706（企画書16.5）：今年、活動自粛になった歌手は、もう出ない
  const suspended = (state.suspended || []).map((r) => r.singerId);
  const pool = state.singers
    .map((x, i) => ({ x, i, fee: r1(x.fee * rate) }))
    .filter(({ x }) => !castIds.includes(x.id) && !state.offers.declined.includes(x.id) && !droppedIds.includes(x.id) && !cutOut.includes(x.id) && !retiring.includes(x.id) && !suspended.includes(x.id));
  const cheapSort = (a, b) => a.fee - b.fee || b.x.popularity - a.x.popularity || a.i - b.i;
  const cheapList = pool.slice().sort(cheapSort);
  const popList = pool.slice().sort((a, b) => b.x.popularity - a.x.popularity || a.fee - b.fee || a.i - b.i);
  const out = state.trouble ? state.singers.find((x) => x.id === state.trouble.singerId) : null;
  const chosen = [];
  const isChosen = (c) => chosen.some((y) => y.singerId === c.x.id);
  for (let n = 0; n < sub.candidates; n += 1) {
    const key = sub.kinds[n] ? sub.kinds[n].key : null;
    let c = null;
    if (key === 'cheap' && cheapList.length && !isChosen(cheapList[0])) c = cheapList[0];
    if (key === 'popular' && popList.length && !isChosen(popList[0])) c = popList[0];
    if (key === 'fill' && out) {
      const g = strongestGen(out.reach);
      const gen = (y) => (strongestGen(y.x.reach) === g ? 1 : 0);
      const genre = (y) => (y.x.genre === out.genre ? 1 : 0);
      const fits = pool.filter((y) => !isChosen(y) && (gen(y) || genre(y)));
      fits.sort((a, b) => gen(b) - gen(a) || genre(b) - genre(a) || b.x.reach[g] - a.x.reach[g] || cheapSort(a, b));
      c = fits[0] || null;
    }
    let kind = key;
    if (!c) {
      c = cheapList.find((y) => !isChosen(y)) || null;
      kind = 'spare';
    }
    if (!c) break;
    chosen.push({ singerId: c.x.id, fee: c.fee, kind });
  }
  return chosen;
}

module.exports = { expectedCandidates, strongestGen };
