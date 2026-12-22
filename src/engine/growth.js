'use strict';
// 年をまたぐ育ち（企画書3節「歌手は年をまたいで育つ」、docs/api.md 6節の yearStarted.farewell・debuted、7節の singer.farewellHint。T-110）。Dopa.growth。
// nextYear（uta.js）が、年が変わるときに1回だけ呼ぶ。出場回数（と、そこから決まる格）・数値の動き・引退・デビュー・相性の入れかわり・
// 次の年の引退のほのめかしを行う。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値はすべて config（growth・singer・tiers・genres）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ。年をまたいで残す）：
//   farewellHints = [singerId]            今年、引退のほのめかしが立っている歌手（view の singer.farewellHint。次の nextYear で引退する）
//   grudges       = [{ singerId, year }]  約束を破られた歌手（booking.js の頭の注。T-704）
//   farewells     = [{ id, name, year }]  引退した歌手（year は最後に顔ぶれにいた年）。名前をデビューの歌手に使い回さないために残す
//
// 決まり（数値は config.growth の頭の注。どれも仮）：
//   (1) 出場回数：今年の本番で歌った歌手（state.show.results。降板した歌手は歌っていないので数えない）の出場回数を 1 足す。
//       格は出場回数から決まる（singers.tierOf）ので、境目（config.tiers の minAppearances）を越えた歌手はここで格が変わる
//   (2) 数値の動き：顔ぶれの並びの順に、人気・歌唱力・話題性を目安へ戻し（＋ぶれ）、安定度を目安へ戻し、
//       ギャラの相場を、動いたあとの人気・話題性と (1) のあとの格と、生まれのときの個人差（feeJitter）から決め直す
//       （singers.feeAt。毎年の乱数で引き直さない。T-152・D-043。docs/api.md 4節「ギャラの相場が毎年動く決まり」）。
//       年の途中（勢い・人気の上下、週刊誌の報道）では相場を動かさない。例外は急上昇だけ（T-704。calendar.js の rollAmbient。上がるだけ）
//   (3) 引退：ほのめかしが立っていた歌手が引退する（followThrough。1 なら乱数を引かない）。その歌手の相性も消える
//   (4) 相性の入れかわり：残った相性を1つずつ fade の確率で消す
//   (5) デビュー：人数を引き、顔ぶれの人数の幅に収める。1人ずつ ジャンル → 歌手の数値（singers.createSinger。出場回数 0）→ 名前。
//       全員の名前のあとに持ち味（T-617。企画書15.2a）。名前は顔ぶれ・引退した歌手・名物歌手（config.singer.stars）の名前と重ならない
//   (6) 相性を足す：仲よし・不仲の数が config.singer.relations に足りない分を singers.makeRelations で足す
//   (7) 次の年のほのめかし：(5) でデビューした歌手を除いて、顔ぶれの並びの順に確率で立てる（maxPerYear 人まで）
//   (8) 約束を破られた歌手（state.grudges。booking.js。T-704）：去年（終わった年）の分だけを残す（引退した歌手の分も消す）。乱数を引かない。
//       企画書16.3「翌年の声がけ・打診で断りやすくなる」＝翌年だけ効き、その次の年には消えている（D-074 (b7)）
//
// 乱数を引く順（変えると、2年目からの結果が全部変わる。docs/api.md 1節）：
//   (2) 歌手ごとに between（人気のぶれ）→ between（歌唱力のぶれ）→ between（話題性のぶれ）→ next（使わない。下の注）
//       T-152（D-043）から、ギャラの相場は乱数を引かずに決め直す。ただし T-151 まで引いていた float（ギャラの spread）の
//       1つぶんは、引いて使わない（dev-engine の案（api.md 4節）：2年目からのほかの乱数を T-151 と同じにして、I1〜I7 の動きをギャラの決め方
//       だけのせいと読めるようにする）。float(a, b) も next() を1回だけ呼ぶので、引く数と順は T-151 と同じ
//   (3) ほのめかしの立っていた歌手ごとに chance(followThrough)（1 以上なら引かない）
//   (4) 相性ごとに chance(fade)（0 以下なら引かない）
//   (5) between（人数）→ 1人以上なら int(SEED_SPACE)（名前の流れの種）→ 1人ごとに weighted（ジャンル）→ createSinger の順（singers.js）。
//       名前は別の流れ（種から作る）で引くので、名前の部品を足し引きしても数値は変わらない。
//       名前の流れでは、1人ごとに名前（drawName）→ 全員の名前のあとに、デビューの順に持ち味（drawTrait。weighted を1回。T-617）
//   (6) singers.makeRelations の順
//   (7) デビューした歌手を除く歌手ごとに chance（ほのめかし）。maxPerYear 人に届いたあとも、残りの歌手のぶん引く（引く回数を人数だけで決める）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const growth = {};

  function cfg() {
    return Dopa.config.growth;
  }

  function mid(range) {
    return (range[0] + range[1]) / 2;
  }

  function clampStat(value, field) {
    const range = Dopa.config.singer.statRange[field];
    return Dopa.util.clamp(Math.round(value), range[0], range[1]);
  }

  // 数値の目安（config.growth.drift の頭の注）。field は popularity・skill・buzz
  growth.anchorOf = function (singer, field) {
    const c = Dopa.config.singer;
    const d = cfg().drift[field];
    const tier = Dopa.singers.tierOf(singer.appearances);
    const born = field === 'buzz' ? mid(c.genres[singer.genre].buzz) : mid(c.base[field]);
    return born + c.tierMods[tier][field] + d.shift;
  };

  // 引退のほのめかしの確率（config.growth.farewell の頭の注）
  growth.hintChance = function (singer) {
    const f = cfg().farewell;
    const tier = Dopa.singers.tierOf(singer.appearances);
    let p = (f.hint[tier] || 0) + f.perAppearance * singer.appearances;
    if (singer.popularity < f.lowPopularity.below) p += f.lowPopularity.add;
    return Dopa.util.clamp(p, 0, f.max);
  };

  // いまの人気・話題性・格と、生まれのときの個人差・持ち味から決めた相場（singers.feeAt。乱数を引かない）。年をまたぐ決め直し（drift）と、
  // 年の途中の急上昇の決め直し（calendar.js の rollAmbient。上がるだけ。T-704。企画書16.7。D-075 H1）が同じ関数を使う。
  // 個人差のない歌手（T-152 より前の形の state）は個人差 0、T-617 から持ち味（堅実で安い）の効き目も入れる
  growth.feeNow = function (s) {
    const jitter = typeof s.feeJitter === 'number' ? s.feeJitter : 0;
    return Dopa.singers.feeAt(s.popularity, s.buzz, Dopa.singers.tierOf(s.appearances), jitter, s.trait);
  };

  // (2) 歌手1人の数値を1年ぶん動かす（singer を書き換える）
  function drift(rng, s) {
    const d = cfg().drift;
    const tier = Dopa.singers.tierOf(s.appearances);
    const veteran = tier === 'veteran';
    const noiseOf = (field, steady) => {
      const n = d[field].noise;
      const v = rng.between(-n, n);
      return steady && veteran ? v * d.veteranNoise : v;
    };
    const pn = noiseOf('popularity', true);
    const sn = noiseOf('skill', true);
    const bn = noiseOf('buzz', false);
    s.popularity = clampStat(s.popularity + d.popularity.rate * (growth.anchorOf(s, 'popularity') - s.popularity) + pn, 'popularity');
    s.skill = clampStat(s.skill + d.skill.rate * (growth.anchorOf(s, 'skill') - s.skill) + sn, 'skill');
    s.buzz = clampStat(s.buzz + d.buzz.rate * (growth.anchorOf(s, 'buzz') - s.buzz) + bn, 'buzz');
    s.stability = clampStat(s.stability + d.stability.rate * (Dopa.singers.stabilityAnchor(s.buzz, tier, s.trait) - s.stability), 'stability');
    // T-151 までのギャラの spread の1つぶんを引いて使わない（上の「乱数を引く順」の (2)）
    rng.next();
    s.fee = growth.feeNow(s);
  }

  // (5) デビューの人数（引退のあとの人数 size から、顔ぶれの幅に収める）
  function debutCount(rng, size) {
    const g = cfg();
    const n = rng.between(g.debut.count[0], g.debut.count[1]);
    return Math.max(0, Math.min(Math.max(n, g.roster.min - size), g.roster.max - size));
  }

  // (5) デビューのジャンルの重み（いまの顔ぶれの数 count から）
  function genreWeights(count) {
    const g = cfg().debut;
    const per = Dopa.config.singer.roster.perGenre;
    return Dopa.config.genres.map((x) => ({
      key: x.key,
      weight: (g.genreBase[x.key] || 0) + g.deficit * Math.max(0, (per[x.key] || 0) - (count[x.key] || 0)),
    }));
  }

  // 年をまたぐ（state を書き換える。呼んだ側は複製した state を渡し、年を1つ進めたあと・startYear の前に呼ぶ）。
  // rng は Dopa.rng.create の戻り（呼んだ側が rng.save() で state に戻す）。
  // 戻り：{ farewell: [singerId], debuted: [singerId] }
  growth.nextYear = function (state, rng) {
    const g = cfg();
    const S = Dopa.singers;
    const lastYear = state.year - 1;

    // (1) 出場回数
    const performed = {};
    for (const r of (state.show && state.show.results) || []) performed[r.singerId] = true;
    for (const s of state.singers) if (performed[s.id]) s.appearances += 1;

    // (2) 数値の動き
    for (const s of state.singers) drift(rng, s);

    // (3) 引退
    const hinted = state.farewellHints || [];
    const leaving = {};
    for (const s of state.singers) {
      if (hinted.includes(s.id) && rng.chance(g.farewell.followThrough)) leaving[s.id] = true;
    }
    const farewell = state.singers.filter((s) => leaving[s.id]).map((s) => s.id);
    state.farewells = (state.farewells || []).concat(state.singers.filter((s) => leaving[s.id]).map((s) => ({ id: s.id, name: s.name, year: lastYear })));
    state.singers = state.singers.filter((s) => !leaving[s.id]);
    let relations = (state.relations || []).filter((rel) => !leaving[rel.a] && !leaving[rel.b]);

    // (4) 相性の入れかわり
    relations = relations.filter(() => !rng.chance(g.relations.fade));

    // (5) デビュー
    const debuted = [];
    const n = debutCount(rng, state.singers.length);
    if (n > 0) {
      const nameRng = Dopa.rng.create(rng.int(Dopa.rng.SEED_SPACE));
      const taken = {};
      for (const s of state.singers) taken[s.name] = true;
      for (const f of state.farewells) taken[f.name] = true;
      // T-617：名物歌手の名前（いまいない名物歌手も）とも重ならないようにする（名物歌手の名前は部品で作れない形なので、引き直しは起きない）
      for (const st of Dopa.config.singer.stars || []) taken[st.name] = true;
      const count = {};
      for (const s of state.singers) count[s.genre] = (count[s.genre] || 0) + 1;
      for (let i = 0; i < n; i += 1) {
        const genre = rng.weighted(genreWeights(count), (x) => x.weight).key;
        const s = S.createSinger(rng, { id: S.idOf(state.nextSingerId), genre, appearances: 0 });
        s.name = S.drawName(nameRng, genre, taken);
        taken[s.name] = true;
        count[genre] = (count[genre] || 0) + 1;
        state.nextSingerId += 1;
        state.singers.push(s);
        debuted.push(s.id);
      }
      // T-617（企画書15.2a「新人は抽選で作る（持ち味も抽選）」）：持ち味は名前の流れで、全員の名前を引いたあとに、デビューの順に引く
      // （名前と本流の乱数の順は T-616 と同じ）。顔は createSinger の faceOf（乱数なし）、star は null
      for (const id of debuted) {
        const s = state.singers.find((x) => x.id === id);
        s.trait = S.drawTrait(nameRng);
        S.applyBirthTrait(s); // T-617（2回目）：持ち味の生まれの効き目（届く世代・堅実で安いの安定度と相場。乱数を引かない。docs/api.md 11.7 (u3)）
      }
    }

    // (6) 相性を足す（足りない分だけ）
    const r = Dopa.config.singer.relations;
    const have = { like: 0, dislike: 0 };
    for (const rel of relations) have[rel.kind] = (have[rel.kind] || 0) + 1;
    state.relations = S.makeRelations(rng, state.singers, relations, {
      like: Math.max(0, r.like - have.like),
      dislike: Math.max(0, r.dislike - have.dislike),
    });

    // (7) 次の年のほのめかし
    const hints = [];
    for (const s of state.singers) {
      if (debuted.includes(s.id)) continue;
      if (rng.chance(growth.hintChance(s)) && hints.length < g.farewell.maxPerYear) hints.push(s.id);
    }
    state.farewellHints = hints;

    // (8) 約束を破られた歌手
    state.grudges = Dopa.booking.carryGrudges(state);

    return { farewell, debuted };
  };

  Dopa.growth = growth;
})(typeof globalThis !== 'undefined' ? globalThis : this);
