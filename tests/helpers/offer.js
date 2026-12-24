'use strict';
// 打診の画面（phase offer。企画書16.8。T-717）で、足場の札を作る道具。頼めるのは札の歌手だけなので、「この歌手に頼む」を足場にするテストは
// withCard で札に入れてから、ふつうの操作（offer など）で頼む。札の決まりそのもの（F1〜F4）は autumn-rows.js が見る。

const plain = (v) => JSON.parse(JSON.stringify(v));

// view の札の全部（行・札の並び）
const cardsOf = (v) => v.offer.rows.flatMap((r) => r.cards);

// view の中の、その歌手の札（なければ undefined）
const cardOf = (v, id) => cardsOf(v).find((c) => c.singerId === id);

// 頼める札（free・held）
const askable = (v) => cardsOf(v).filter((c) => c.state === 'free' || c.state === 'held');

// ids の歌手の札がある state。札にいない人は、決まっていない行の（ids のほかの）札と入れかえる。いれば state をそのまま返す
function withCard(D, state, ids) {
  const list = [].concat(ids);
  const has = (s, id) => s.offers.rows.some((r) => r.filledBy === null && r.cards.includes(id));
  if (list.every((id) => has(state, id))) return state;
  const s = plain(state);
  const open = s.offers.rows.filter((r) => r.filledBy === null);
  const free = D.casting.available(s).map((x) => x.id);
  for (const id of list) {
    if (has(s, id)) continue;
    const spare = (r) => r.cards.filter((x) => !list.includes(x));
    const room = open.filter((r) => r.cards.length < 3 || spare(r).length);
    // 頼める札が残る行を先に（ids の歌手を1人ずつ別の行に置ける）
    const row = room.sort((a, b) => a.cards.filter((x) => list.includes(x)).length - b.cards.filter((x) => list.includes(x)).length)[0];
    if (row.cards.length < 3) row.cards.push(id);
    else row.cards[row.cards.indexOf(spare(row).find((x) => !free.includes(x)) || spare(row).slice(-1)[0])] = id;
  }
  return s;
}

// state を手で書き換えたあと（断った歌手・顔ぶれ・スポンサーなど）、打診の札を配り直した state
function deal(D, state) {
  const s = plain(state);
  for (const r of s.offers.rows) if (r.filledBy === null) r.cards = [];
  D.cards.settle(s);
  return s;
}

// T-717 より前の打診（どの頼める歌手にも頼める。札の行の位置 place も付けない）に戻したエンジン。乱数の固定の値（T-105〜T-109 のエンジンで測った値）を
// 確かめるテストが使う：頼む相手の範囲が違うと、返事のスロットを回す回数＝引く乱数の数が変わるため。このエンジンで固定の値と同じなら、T-717 は
// 乱数の引く順を変えていない
function beforeCards(D) {
  D.cards.asks = (state) => D.casting.available(state);
  D.cards.fill = (state, id) => {
    const r = state.offers.rows.find((x) => x.filledBy === null);
    Object.assign(r, { filledBy: id, cards: [id] });
    return undefined;
  };
  return D;
}

module.exports = { beforeCards, cardsOf, cardOf, askable, withCard, deal };
