'use strict';
// 引く部品（企画書17.7。docs/api.md 13節。T-801）。Dopa.gacha。数値は config.gacha から読む。
//
// どれも純粋な関数：state も config も受け取った候補も書き換えない。乱数は渡された rng（Dopa.rng.create）だけを進める。
// 候補は { id, rarity } を持つもの（rarity は config.gacha.rarities のキー）。画面に出す % も、引くときと同じ重さ（rates・wheelRates）から作る。
//
// opts（どれも省ける）：floor この珍しさ以上だけ／times 珍しさごとの倍率 { SSR: 4 }／weightOf 同じ珍しさの中での出やすさ（1 が普通、0 は出ない）／not 出さない id の配列

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const gacha = {};

  const cfg = () => Dopa.config.gacha;
  const sum = (list) => list.reduce((a, b) => a + b, 0);

  // 珍しさの強さ（N が 0。知らない・ないキーも 0）
  const levelOf = (rarity) => Math.max(0, cfg().rarities.indexOf(rarity));
  gacha.isAtLeast = (rarity, floor) => levelOf(rarity) >= levelOf(floor);

  const without = (list, not) => list.filter((x) => !(not || []).includes(x.id));
  const weightIn = (opts) => opts.weightOf || (() => 1);

  // 重さのあるものだけから1つ引いて、番号を返す（端数の誤差で重さ0のものに当たらないように、先に除く）
  function pickIndex(rng, weights) {
    return rng.weighted(weights.map((w, i) => ({ w, i })).filter((x) => x.w > 0), (x) => x.w).i;
  }

  // 重さ → 画面に出す %（整数。合計は必ず100。端数の大きいものから1ずつ足す）
  gacha.percents = function (weights) {
    const total = sum(weights);
    if (total <= 0) return weights.map(() => 0);
    const raw = weights.map((w) => (w * 100) / total);
    const out = raw.map(Math.floor);
    const order = raw.map((v, i) => i).sort((a, b) => raw[b] - out[b] - (raw[a] - out[a]) || a - b);
    for (const i of order.slice(0, 100 - sum(out))) out[i] += 1;
    return out;
  };

  // 珍しさごとの、いまの重さ（config.gacha.rarities の順）。kind は config.gacha.odds のキー。
  // 候補のない珍しさは0にする＝残りの珍しさに、重さの割合のまま割りふる。floor 以上の候補が尽きていれば、出せるまで floor を1つずつ下げる
  gacha.rates = function (kind, list, opts = {}) {
    const { rarities, odds } = cfg();
    const weightOf = weightIn(opts);
    const alive = without(list, opts.not).filter((x) => weightOf(x) > 0);
    const weights = rarities.map((r, k) => (alive.some((x) => levelOf(x.rarity) === k) ? odds[kind][k] * ((opts.times || {})[r] || 1) : 0));
    let floor = levelOf(opts.floor);
    while (floor > 0 && !weights.some((w, k) => k >= floor && w > 0)) floor -= 1;
    return weights.map((w, k) => (k < floor ? 0 : w));
  };

  // 1つ引く（珍しさのくじ → その珍しさの候補から1つ）。出せるものがなければ、乱数を引かずに null
  gacha.draw = function (rng, kind, list, opts = {}) {
    const rates = gacha.rates(kind, list, opts);
    if (sum(rates) <= 0) return null;
    const level = pickIndex(rng, rates);
    const pool = without(list, opts.not).filter((x) => levelOf(x.rarity) === level);
    return pool[pickIndex(rng, pool.map(weightIn(opts)))];
  };

  // draw で1つ引いたときの、候補1つずつの出る確率 [{ item, p }]（出るものだけ。p の合計は1。出せるものがなければ空）。乱数を引かない
  gacha.chances = function (kind, list, opts = {}) {
    const rates = gacha.rates(kind, list, opts);
    const total = sum(rates);
    const weightOf = weightIn(opts);
    const alive = without(list, opts.not);
    return rates.flatMap((rate, k) => {
      if (rate <= 0) return [];
      const pool = alive.filter((x) => levelOf(x.rarity) === k).map((item) => ({ item, w: weightOf(item) })).filter((x) => x.w > 0);
      const all = sum(pool.map((x) => x.w));
      return pool.map(({ item, w }) => ({ item, p: (rate / total) * (w / all) }));
    });
  };

  // まとめて引く（同じものは出ない）。floors は1つずつの floor（null なら決まりなし。長さが引く数）。
  // sureAt を渡すと「SR 以上が1つ確定」：SR 以上（config.gacha.pity.floor）が1つもなければ、その番号だけを SR 以上で引き直す
  gacha.drawSet = function (rng, kind, list, floors, opts = {}, sureAt = null) {
    const out = floors.map(() => null);
    const drawAt = (at, floor) => {
      out[at] = null;
      const not = (opts.not || []).concat(out.filter(Boolean).map((x) => x.id));
      out[at] = gacha.draw(rng, kind, list, { ...opts, floor, not });
    };
    floors.forEach((floor, at) => drawAt(at, floor));
    const sure = cfg().pity.floor;
    if (sureAt !== null && !out.some((x) => x && gacha.isAtLeast(x.rarity, sure))) drawAt(sureAt, sure);
    return out;
  };

  // 天井。count は、SR 以上が出ていない引き直しの続いた回数（state に入れる整数。始めは 0）
  // あと何回の引き直しのうちに、必ず出るか（1 なら次で必ず）
  gacha.pityLeft = (count) => Math.max(1, cfg().pity.times - count);
  // 次の引き直しの floor（floor は、ほかの決まりの floor。強いほうを取る）
  gacha.pityFloor = function (count, floor) {
    const sure = cfg().pity.floor;
    return gacha.pityLeft(count) > 1 || gacha.isAtLeast(floor, sure) ? floor : sure;
  };
  // 天井つきの引き直し → { item, pity }（pity は次の count）。引けなければ item は null で、数えない
  gacha.redraw = function (rng, kind, list, opts, count) {
    const item = gacha.draw(rng, kind, list, { ...opts, floor: gacha.pityFloor(count, (opts || {}).floor) });
    if (!item) return { item, pity: count };
    return { item, pity: gacha.isAtLeast(item.rarity, cfg().pity.floor) ? 0 : count + 1 };
  };

  // ルーレットの幅（options と同じ並び。not の id は0）。画面の % は percents(wheelRates(…))
  gacha.wheelRates = (options, not) => options.map((x) => ((not || []).includes(x.id) ? 0 : cfg().wheel[levelOf(x.rarity)]));
  // ルーレットの1つを引く。出せるものがなければ、乱数を引かずに null
  gacha.wheelPick = function (rng, options, not) {
    const rates = gacha.wheelRates(options, not);
    return sum(rates) > 0 ? options[pickIndex(rng, rates)] : null;
  };

  Dopa.gacha = gacha;
})(typeof globalThis !== 'undefined' ? globalThis : this);
