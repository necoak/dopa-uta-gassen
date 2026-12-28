'use strict';
// 今年の空気・企画と司会の決まり・裏番組（企画書16.9・17.7、D-088。docs/api.md 12.10・13.7。T-721・T-722。決め方は draws.js の抽選）。Dopa.plan。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。本筋の乱数（state.rng）を引かない。
// 数値と文はすべて config（plan・show.rivals[].ura・show.rivalYear.quiet）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   air      = { key }            今年の空気。年の始め（create・nextYear の最後）に draw が決めて、そのまま持つ（続きから・config の直しで変わらないため）
//   lastPlan = { theme } | null   去年の企画（1年目は null。去年の企画が決まっていなければ theme が null）
//   choices  = { theme, sponsor, host, stage }  今年の抽選で決まった企画・スポンサー・司会の id と、演出2つの id の並び。まだなら null。guest は特別ゲストの id か null（draws.js）
//
// 企画書16.9の文 → 式（7E7）：
//   「今年の空気：毎年、年の始めに1つ決まる（8種ほど）」 → airKey（8年で1回ずつ。同じ空気が2年続かない）
//   「空気に合う企画は、番組全体に上乗せ」「去年と同じだと飽きられる」 → bonusFor・flatParts
//     flatParts（空気・去年と同じ・司会の当たり外れ）は、show.js の pointAt が世代の取りこぼしの係数を掛けたあとに足す＝見せた数がそのまま効く
//   「裏番組も毎年ちがう」 → rivalOf（いまの rivalYear の、いちばん強い局）
//   「企画は決まりを変える」 → rules（企画・司会・演出・特別ゲストの決まりを合わせた並び。式の側は決まりの種類 kind だけを見て、id で分けない。種類の表は config.plan の頭の注）：
//     close       → times（show.js の closeBonusOf）
//     rating・gens → show.js の programItems（取りこぼしの係数の前）
//     power・act  → powerTimes・actAdd（1組ごとの上乗せ。lineup.js）　all・without → lineup.js の programItems　lure・rate・sure・sureStage → draws.js（出方）
//     roll        → rollOf・flatParts（当たり外れはシードと年で決まっている。本番に入るまでは、見込みにも期待値だけを使い、どちらだったかを見せない）
//   「裏番組：その世代に強く届く歌手や、当たった歌手の時間は取られない」 → show.js の uraDrain（数は show.rivals[].ura。どの局かは rivalOf）
//
// 乱数の流れ：「stream:何の:シード:年」の文字から作る（空気だけは年の代わりに何巡目か）。show.rivalYear と同じ作り。
//   air：shuffle（8つの空気）　ura：静かな年になりうる年だけ chance → 目玉の候補が2局以上でも1局でも pick
//   roll：chance（当たり外れのある司会。だれが司会でも、その年のくじは同じ）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const plan = {};

  function cfg() {
    return Dopa.config.plan;
  }

  function byId(list, id) {
    return list.find((x) => x.id === id) || null;
  }

  plan.theme = (id) => byId(cfg().themes, id);
  plan.host = (id) => byId(cfg().hosts, id);

  // 今年の企画（config.plan.themes の1つか null）
  plan.themeOf = (state) => (state.choices ? plan.theme(state.choices.theme) : null);

  function streamOf(what, seed, at) {
    return Dopa.rng.create(Dopa.rng.toSeed([cfg().offer.stream, what, Number(seed) >>> 0, at].join(':')));
  }

  // 年ごとに決まるくじの、別の乱数の流れ（本筋の乱数を引かない。what は流れの名前）
  plan.streamOf = (state, what) => streamOf(what, state.seed, state.year);

  // ---------------------------------------------------------------------------
  // 今年の空気（年の始めに1回）
  // ---------------------------------------------------------------------------

  // 年 year（1から）の空気のキー。空気の数だけの年で1巡し、1巡の中では1回ずつ。巡の変わり目で同じ空気が続くときは、次の巡の1つ目と2つ目を入れかえる
  function airKey(seed, year) {
    const keys = cfg().airs.map((a) => a.key);
    const round = (k) => streamOf('air', seed, k).shuffle(keys);
    const k = Math.floor((year - 1) / keys.length);
    const order = round(k);
    if (k > 0) {
      const prev = round(k - 1); // 入れかえるのは前の2つなので、前の巡の最後は変わらない
      if (prev[prev.length - 1] === order[0]) order.splice(0, 2, order[1], order[0]);
    }
    return order[(year - 1) % keys.length];
  }

  // 今年の空気（頭の注の state.air）。state の seed・year だけで決まる。state を書き換えない
  plan.draw = (state) => ({ key: airKey(state.seed, state.year) });

  // state.air の形か：空気のキーが config にあるか（保存を読むとき。save.js）
  plan.isAir = (air) => !!air && !!Dopa.util.find(cfg().airs, air.key);

  // その企画を今年選んだときの、番組全体への上乗せ（%ポイント。なければ 0）：{ air 今年の空気に合う, repeat 去年と同じ }
  plan.bonusFor = function (state, themeId) {
    const b = cfg().bonus;
    return {
      air: Dopa.util.find(cfg().airs, state.air.key).themes.includes(themeId) ? b.air : 0,
      repeat: state.lastPlan && state.lastPlan.theme === themeId ? b.repeat : 0,
    };
  };

  // view の planHistory（どの phase でも。T-723）：去年までの企画（古い年から）[{ year, themeId, name, big, avg その年の平均視聴率 }]。
  // 名前と大きい字は、いまの config のもの。企画の決まっていない年と、config にない企画の年は入れない
  plan.historyView = function (state) {
    return state.history
      .filter((h) => h.year < state.year && plan.theme(h.theme))
      .map((h) => ({ year: h.year, themeId: h.theme, name: plan.theme(h.theme).name, big: plan.textOf(plan.theme(h.theme), 'big'), avg: h.avgRating }));
  };

  // 今年の目玉の裏番組：{ key: 局のキー | null（静かな年）, label, text }。年ごとの他局の強さ（show.rivalLevels）から、いちばん強い段の局を目玉にする
  // （同じ段ならくじ）。強い段（rivalYear.levels のいちばん強いもの）の局がない年は、quiet.rate の割合で静かな年。だから、見出しと本番の他局の強さが食いちがわない
  plan.rivalOf = function (state) {
    const c = Dopa.config.show;
    const q = c.rivalYear.quiet;
    const levels = Dopa.show.rivalLevels(state.seed, state.year);
    const shifts = c.rivals.map((r) => levels[r.key].shift);
    const top = Math.max(...shifts);
    const rng = streamOf('ura', state.seed, state.year);
    if (top < Math.max(...c.rivalYear.levels.map((l) => l.shift)) && rng.chance(q.rate)) return { key: null, label: q.label, text: q.text };
    const r = rng.pick(c.rivals.filter((x, i) => shifts[i] === top));
    const until = r.ura.until === undefined ? '' : r.ura.until / 60;
    // 効き目を止めているあいだ（drain が 0。D-110）は、取っていく分の文を出さない
    return { key: r.key, label: r.ura.label, text: r.ura.drain ? Dopa.calendar.fill(r.ura.text, { drain: r.ura.drain, until }) : '' };
  };

  // view の air（どの phase でも）
  plan.airView = function (state) {
    const a = Dopa.util.find(cfg().airs, state.air.key);
    return { key: a.key, label: a.label, text: a.text, rival: plan.rivalOf(state) };
  };

  // ---------------------------------------------------------------------------
  // 決まり（頭の注の種類）
  // ---------------------------------------------------------------------------

  // 今年の抽選で決まったもの（まだのものは入らない）：[{ kind: 'theme'|'host'|'stage'|'guest', item }]。item は config の1行
  plan.picked = function (state) {
    const { stages, guests } = Dopa.config.gacha;
    const ch = state.choices || {};
    return [{ kind: 'theme', item: plan.themeOf(state) }, { kind: 'host', item: plan.host(ch.host) }]
      .concat((ch.stage || []).map((id) => ({ kind: 'stage', item: byId(stages, id) })), { kind: 'guest', item: byId(guests, state.guest) })
      .filter((x) => x.item);
  };

  // いま効いている決まりのうち、種類が kind のもの（決まったものの rules を合わせた並び）
  plan.rules = (state, kind) => plan.picked(state).flatMap((x) => x.item.rules.filter((r) => r.kind === kind));

  // 決まりの相手 who（なければだれでも）に、歌手が当たるか
  const isFor = (rule, singer) => !rule.who || Dopa.singers.fits(singer, rule.who);

  // 「○倍」の決まり（close）の倍率を掛け合わせた数（なければ 1）
  plan.times = (state, kind) => plan.rules(state, kind).reduce((a, r) => a * r.times, 1);

  // その歌手の、珍しさの力の倍率（決まり power：{ times, who? }。who がなければだれでも。なければ 1）
  // rules は、同じ state で何人も見るときに、plan.rules(state, 'power') を1回だけ作って渡す口（省けば、ここで作る。actAdd も同じ）
  plan.powerTimes = (state, singer, rules = plan.rules(state, 'power')) => rules.reduce((a, r) => (isFor(r, singer) ? a * r.times : a), 1);

  // その歌手が場所 at（positions の key）で歌う時間に足す分（決まり act：{ add, at?, who? }。%ポイント。なければ 0）
  plan.actAdd = (state, singer, at, rules = plan.rules(state, 'act')) => rules.reduce((a, r) => (isFor(r, singer) && (!r.at || r.at.includes(at)) ? a + r.add : a), 0);

  // 今年の司会の、本番の始めのくじ（決まり roll。なければ null）：{ won, value, mean }。value は当たり外れの分、mean は期待値（%ポイント）
  function rollOf(state) {
    const r = plan.rules(state, 'roll')[0];
    if (!r) return null;
    const won = streamOf('roll', state.seed, state.year).chance(r.prob);
    return { won, value: won ? r.hit : r.miss, mean: r.prob * r.hit + (1 - r.prob) * r.miss };
  }

  // 本番で番組全体に、世代の取りこぼしの係数を掛けたあとに足すもの（%ポイント。見せた数がそのまま効く）の内訳：[{ kind, value, … }]（0 のものは入れない）。
  //   kind air（今年の空気に合う）・repeat（去年と同じ）・roll（司会の当たり外れ。host は司会の短い名前）
  // forecast が true（本番の前の見込み）なら、roll は期待値（当たり外れを見込みから読めないように）
  plan.flatParts = function (state, forecast) {
    const ch = state.choices || {};
    const b = ch.theme ? plan.bonusFor(state, ch.theme) : { air: 0, repeat: 0 };
    const roll = rollOf(state);
    return [
      { kind: 'air', value: b.air },
      { kind: 'repeat', value: b.repeat },
      roll ? { kind: 'roll', value: forecast ? roll.mean : roll.value, host: plan.host(ch.host).short } : null,
    ].filter((x) => x && x.value);
  };

  // ---------------------------------------------------------------------------
  // 文（数は rules から埋める。config.plan の頭の注）
  // ---------------------------------------------------------------------------

  // 企画・司会・演出・特別ゲスト（item）の文 key（big・text）
  plan.textOf = function (item, key) {
    const vars = {};
    for (const r of item.rules) for (const k of Object.keys(r)) if (k !== 'kind' && typeof r[k] !== 'object' && vars[k] === undefined) vars[k] = r[k];
    if (vars.prob !== undefined) vars.pct = Math.round(vars.prob * 100);
    if (vars.miss !== undefined) vars.miss = -vars.miss;
    return Dopa.calendar.fill(item[key], vars);
  };

  // 年の始めの主な話の行（今年の空気と、裏番組の見出し）
  plan.yearText = function (state) {
    const a = plan.airView(state);
    return Dopa.calendar.fill(Dopa.config.feedTexts.yearAir, { air: a.label, rival: a.rival.label });
  };

  Dopa.plan = plan;
})(typeof globalThis !== 'undefined' ? globalThis : this);
