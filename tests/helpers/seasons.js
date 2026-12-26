'use strict';
// 出演交渉を1年の4回に分けた形（企画書16.12。docs/api.md 12.12。T-734）を歩く道具（tests/engine/seasons-t734.test.mjs）。

const plain = (v) => JSON.parse(JSON.stringify(v));

// 1年目の5月の出演交渉を開いたところまで歩く。スポンサーは指名のない2社（s3・s4）と契約し、ほかは actions の先頭（T-734 で指名の決まりが変わったので、それによらない歩き方）
function toMay(D, seed) {
  const E = D.engine;
  let s = E.create({ seed });
  const want = ['s3', 's4'];
  while (s.phase !== 'booking') {
    const flip = s.phase === 'sponsor' ? D.config.sponsor.options.map((x) => x.id).find((id) => want.includes(id) !== s.draft.sponsors.includes(id) && (want.includes(id) ? s.draft.sponsors.length < 2 : true)) : null;
    s = E.apply(s, flip ? { type: 'toggleSponsor', sponsor: flip } : E.actions(s)[0]).state;
  }
  return s;
}

// T-730 の終わりの state と比べるために、T-734 で足した項目・替えた世の中の文・その回の候補を除いた state の [乱数の位置, 残り全部の要約（FNV-1a）]
function mayPrint(D, state) {
  const s = plain(state);
  for (const key of ['season', 'shown', 'booking']) delete s[key];
  delete s.event.scheduled;
  delete s.counts.spins.bookingRounds;
  for (const x of s.feed) if (D.config.ambient.world.includes(x.text)) x.text = D.config.ambient.world.indexOf(x.text);
  let h = 2166136261;
  for (const ch of JSON.stringify(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return [s.rng, h];
}

module.exports = { toMay, mayPrint };
