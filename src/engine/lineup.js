'use strict';
// 歌手ガチャの8組の、ポジション・向き・1組ごとの上乗せ（企画書17.7。docs/api.md 13.3・13.7。T-805）。Dopa.lineup。
// 純粋な関数：state・config を書き換えず、state.rng を引かない。数値と文は config.gacha（positions・abilities・power・fit・pickup）から読む。
//
// 1組の上乗せ（%ポイント。show.js のつなぎ口 actBoost）＝ 珍しさの力 × 企画の倍率 × 向き × ポジションの重さ ＋ 能力 ＋ 夏フェス ＋ 司会・演出・特別ゲスト
//   企画の倍率は plan.powerTimes（決まり power がなければ 1）、夏フェスは state.gacha.festId の歌手だけ、司会・演出・特別ゲストは plan.actAdd（決まり act。なければ 0）
// 番組全体に効くもの（能力の all、企画・司会・演出の決まり all・without、スポンサーの約束を守れなかった分）は、show.js の programItems に1つずつ項目で渡す
//
// 運のある能力（effect の luck）の当たり外れは、「流れの名前:シード:年:歌手の id」から作る別の乱数の流れで決める（1人に chance を1回）。
// だから、だれと出ても・何番目に歌っても・出来が何でも同じ。本番で歌うまでは期待値だけを見せる（forecast）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const lineup = {};

  const cfg = () => Dopa.config.gacha;

  // 歌う順の i 番目（0 から。n 組のうち）のポジション。最後の2組はいつもトリと大トリ（ふつうの8組なら positions の i 番目）
  lineup.positionAt = function (i, n) {
    const list = cfg().positions;
    const fromEnd = n - i;
    return fromEnd <= 2 ? list[list.length - fromEnd] : list[Math.min(i, list.length - 3)];
  };

  // ポジションの決まり rule（config.gacha の頭の注）に、歌手が当たるか
  function matches(rule, singer) {
    if (!rule) return false;
    const { rarityOf } = Dopa.singers;
    return (
      (!rule.genres || rule.genres.includes(singer.genre)) &&
      (rule.minAppearances === undefined || singer.appearances >= rule.minAppearances) &&
      (rule.maxAppearances === undefined || singer.appearances <= rule.maxAppearances) &&
      (!rule.below || !Dopa.gacha.isAtLeast(rarityOf(singer), rule.below))
    );
  }

  // 向き：2 合う・1 どちらでもない・0 合わない。能力の fit（どの場所でも合う）があれば、それ
  lineup.fitOf = function (singer, position) {
    const ability = Dopa.singers.abilityOf(singer);
    if (ability && ability.effect.fit !== undefined) return ability.effect.fit;
    if (matches(position.good, singer)) return 2;
    return matches(position.bad, singer) ? 0 : 1;
  };

  // 合わない理由の短い言葉（「初出場」「演歌」。合わない人でなければ null）：ジャンルで合わない場所なら歌手のジャンル、ほかは決まりの言い方
  lineup.whyBad = function (singer, position) {
    if (lineup.fitOf(singer, position) !== 0) return null;
    return position.bad.genres ? Dopa.util.find(Dopa.config.genres, singer.genre).card : position.bad.label;
  };

  const luckEffect = (singer) => (Dopa.singers.abilityOf(singer) || { effect: {} }).effect.luck || null;

  // 運のある能力の、今年の当たり外れ { won, value }（頭の注）。運のない歌手は null
  lineup.luckOf = function (state, singer) {
    const luck = luckEffect(singer);
    if (!luck) return null;
    const rng = Dopa.rng.create(Dopa.rng.toSeed([cfg().luckStream, Number(state.seed) >>> 0, state.year, singer.id].join(':')));
    const won = rng.chance(luck.prob);
    return { won, value: won ? luck.hit : luck.miss };
  };

  // 能力が、その組の時間に足す分。forecast が true なら、運は期待値
  function abilityPower(state, singer, position, forecast) {
    const luck = luckEffect(singer);
    if (luck) return forecast ? luck.prob * luck.hit + (1 - luck.prob) * luck.miss : lineup.luckOf(state, singer).value;
    const ability = Dopa.singers.abilityOf(singer);
    return ability && ability.effect.at && ability.effect.at.includes(position.key) ? ability.effect.add : 0;
  }

  // 1組ごとの上乗せ（頭の注の式）→ (singer, i, n) => %ポイント。rating.decimals の桁に丸める＝見せた数がそのまま効く
  lineup.boost = function (state, forecast) {
    const c = cfg();
    const [times, acts] = ['power', 'act'].map((kind) => Dopa.plan.rules(state, kind));
    return (singer, i, n) => {
      const position = lineup.positionAt(i, n);
      const base = c.power[c.rarities.indexOf(Dopa.singers.rarityOf(singer))];
      const power = base * Dopa.plan.powerTimes(state, singer, times) * c.fit[lineup.fitOf(singer, position)] * position.weight;
      const fest = state.gacha && state.gacha.festId === singer.id ? c.pickup.power : 0;
      return Dopa.util.round(power + abilityPower(state, singer, position, forecast) + fest + Dopa.plan.actAdd(state, singer, position.key, acts), Dopa.config.rating.decimals);
    };
  };

  // 今年の出場者（歌う順の歌手の並び。引く前は空）
  lineup.castOf = (state) => state.cast.map((c) => state.singers.find((s) => s.id === c.id)).filter(Boolean);

  // 今年のスポンサーの約束 { label, need, now, sponsor }（now はいまの8組のうち相手に合う組の数）。約束がなければ null
  lineup.promiseOf = function (state) {
    const sponsor = cfg().sponsors.find((x) => x.id === (state.choices || {}).sponsor);
    if (!sponsor || !sponsor.promise) return null;
    const { who, need } = sponsor.promise;
    return { label: who.label, need, now: lineup.castOf(state).filter((s) => Dopa.singers.fits(s, who)).length, sponsor: sponsor.name };
  };

  // 番組全体に効く分の項目（show.js の programItems）：[{ kind, value, name?, label? }]。並びは 企画 → 司会 → 能力（歌う順）→ 演出・特別ゲスト → 約束。
  // 出場者で決まるもの（without・能力・約束）は、8組が決まる前は入れない
  lineup.programItems = function (state) {
    const singers = lineup.castOf(state);
    const KIND = { theme: 'theme', host: 'hostAll', stage: 'stage', guest: 'stage' };
    const holds = (r) => r.kind === 'all' || (r.kind === 'without' && singers.length > 0 && !singers.some((s) => Dopa.singers.rarityOf(s) === r.rarity));
    const of = (...kinds) =>
      Dopa.plan
        .picked(state)
        .filter((x) => kinds.includes(x.kind))
        .flatMap(({ kind, item }) => item.rules.filter(holds).map((r) => ({ kind: KIND[kind], value: r.value, name: item.short || item.name })));
    const abilities = singers.flatMap((s) => {
      const ability = Dopa.singers.abilityOf(s);
      return ability && ability.effect.all ? [{ kind: 'ability', value: ability.effect.all, name: s.name, label: ability.label }] : [];
    });
    const promise = singers.length ? lineup.promiseOf(state) : null;
    const broken = promise && promise.now < promise.need ? [{ kind: 'promise', value: cfg().promise.broken, name: promise.sponsor }] : [];
    return of('theme', 'host').concat(abilities, of('stage', 'guest'), broken);
  };

  // ポジションの見せ方（8つ。並びは歌う順。docs/api.md 13.6 の lineup.rows のポジションの欄と「ポジションの見方」）：
  // { key, label, note, text, good, bad }。good・bad は 合う人・合わない人の言い方か null。文の {…} は重みと good・bad の言い方で埋める
  lineup.positionViews = () =>
    cfg().positions.map((p) => {
      const good = p.good ? p.good.label : null;
      const bad = p.bad ? p.bad.label : null;
      const fill = (text) => Dopa.calendar.fill(text, { weight: p.weight, good, bad });
      return { key: p.key, label: p.label, note: fill(p.note), text: fill(p.text), good, bad };
    });

  Dopa.lineup = lineup;
})(typeof globalThis !== 'undefined' ? globalThis : this);
