'use strict';
// 歌手の生成（企画書3節、docs/api.md 7節の singer。T-102）。Dopa.singers。
// 名前・ジャンル・人気・歌唱力・話題性（勢い）・安定度・ギャラの相場・届く世代・出場回数（と、そこから決まる格）・相性を作る。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値はすべて config（Dopa.config.singer・names・genres・generations・tiers）から読む。
//
// state に入れる形（JSON にできる素の値だけ）：
//   singer   = { id, name, genre, appearances, popularity, skill, buzz, stability, fee, feeJitter, reach: [7], star, trait, face }
//              格（tier）は出場回数から決まるので持たない（tierOf で引く。年をまたいで出場回数だけ数えればよい）
//              star：名物歌手なら config.singer.stars[].key、そうでなければ null（T-617。企画書15.2a。docs/api.md 11.7 (u1)）
//              trait：持ち味のキー（config.singer.traits[].key）。名物歌手は stars の固定、新人は drawTrait の抽選（名前の流れ）
//              face：顔の番号 { hair, hairColor, eyes, mouth, extra }（config.singer.faceParts の数の中）。名物歌手は stars の固定、
//              新人は faceOf（id とジャンルから。乱数を引かない）
//              feeJitter：ギャラの相場の個人差（−spread〜＋spread の数。生まれのときに1回だけ引き、年をまたいで残す。
//              T-152・D-043。docs/api.md 3.2節・4節「ギャラの相場が毎年動く決まり」）。view と UI は読まない（7節の singer に出さない）。
//              相場（fee）は、年の始め（生まれのときと nextYear）の 人気・話題性・格・個人差 から feeAt で決め、年の途中では動かさない
//   relation = { a, b, kind, reason }   a・b は歌手の id（a は顔ぶれの並びで前の人）。1つの組を1行で持つので、相性は必ず両方向で同じ
//
// 乱数を引く順（変えると、同じシードの顔ぶれが全部変わる。docs/api.md 1節）：
//   createRoster（T-617 から。config.singer.stars がある＝ふつうの config）：最初の顔ぶれは名物歌手（企画書15.2a）。
//                 (1) 名物歌手ごとに（stars の並び）createStar の順 （2) 相性（仲よし → 不仲。1組ごとに 2人を引き、理由を引く。makeRelations）。
//                 名前・ジャンル・出場回数・届く世代・持ち味・顔は固定なので乱数を引かない。名前の流れの種も引かない
//   createStar：人気の揺れ → 歌唱力の揺れ → 話題性の揺れ → 安定度の揺れ（どれも between(−starJitter, starJitter)）→ ギャラのぶれ（drawFeeJitter）
//   createRoster（stars が空か、ない config。T-616 までの抽選の顔ぶれ。テストの M5 の値（tests/helpers/engine.js の m5Values）だけが使う）：
//                 (1) 名前用の乱数の種を1つ （2) ジャンルの枠を混ぜる （3) 歌手ごとに createSinger の順
//                 （4) 相性（仲よし → 不仲。1組ごとに 2人を引き、理由を引く）。
//                 持ち味は名前の流れで、全員の名前を引いたあとに、顔ぶれの並びの順に drawTrait（T-617。名前と本流の乱数は T-616 と同じ）
//   createSinger：出場回数 → 人気 → 歌唱力 → 話題性 → 安定度のぶれ → ギャラのぶれ → 届く世代の真ん中 → 広さ → 山の高さ
//                 （顔は faceOf で乱数を引かない。持ち味は呼んだ側が名前の流れで引く。T-617）
//   名前は別の乱数の流れ（(1) の種から作る）で引くので、名前の部品を足し引きしても数値と相性は変わらない
//
// 歌手の見せ方（T-603。企画書15.2・15.2a・15.5。docs/api.md 11.2 (q1)〜(q4)・11.7 (u2)）：view の genreShort・rank・blurb・themeFit・star・trait・face。
// blurbOf・traitView・themeFit・starOf はどれも乱数を引かず、歌手を書き換えない（本流の乱数の引く順は T-617 と同じ）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const singers = {};

  function cfg() {
    return Dopa.config.singer;
  }

  function clampRange(value, range) {
    return Dopa.util.clamp(value, range[0], range[1]);
  }

  // 出場回数 → 格のキー（config.tiers の minAppearances を下から見て、最後に届いたもの）
  singers.tierOf = function (appearances) {
    const tiers = Dopa.config.tiers;
    let key = tiers[0].key;
    for (const t of tiers) if (appearances >= t.minAppearances) key = t.key;
    return key;
  };

  // 数値 → ランク（G〜S。config.singer.ranks）
  singers.rankOf = function (value) {
    const ranks = cfg().ranks;
    for (const r of ranks) if (value >= r.min) return r.rank;
    return ranks[ranks.length - 1].rank;
  };

  // いちばん強く届く世代の位置（reach のいちばん大きい世代。同じなら前＝若い世代）。代役の候補の「穴を埋める人」（trouble.candidates。T-521）と
  // sim の曲順（同じ世代が続かない）が使う。式はここ1か所だけに置く（docs/api.md 5節「代役の候補（M5。T-521）」）
  singers.mainGen = function (singer) {
    const reach = singer.reach;
    let best = 0;
    for (let g = 1; g < reach.length; g += 1) if (reach[g] > reach[best]) best = g;
    return best;
  };

  // 届く世代 → 「60代〜70代」の形（いちばん強い世代の labelRatio 以上に届く世代の、いちばん下からいちばん上まで）
  singers.reachLabel = function (reach) {
    const gens = Dopa.config.generations;
    let max = 0;
    for (const r of reach) if (r > max) max = r;
    if (max <= 0) return '';
    const line = max * cfg().reach.labelRatio;
    let first = -1;
    let last = -1;
    for (let i = 0; i < reach.length; i += 1) {
      if (reach[i] >= line) {
        if (first < 0) first = i;
        last = i;
      }
    }
    if (first === last) return gens[first].label;
    return `${gens[first].label}〜${gens[last].label}`;
  };

  // ---------------------------------------------------------------------------
  // 名前
  // ---------------------------------------------------------------------------

  const KANJI_HEAD = /^[㐀-鿿]/;

  function soloName(family, given) {
    const space = KANJI_HEAD.test(given) ? Dopa.config.names.space : '';
    return `${family}${space}${given}`;
  }

  function groupName(pattern, head, tail) {
    return pattern.replace('{h}', head).replace('{t}', tail);
  }

  // その書き方（ソロの部品 pool か、グループ）で作れる名前を、部品の並びの順にすべて並べる（引き直しで見つからないときだけ使う）
  function allNames(style, pool) {
    const n = Dopa.config.names;
    const out = [];
    if (style === 'solo') {
      const p = n.solo[pool];
      for (const f of p.family) for (const g of p.given) out.push(soloName(f, g));
    } else {
      for (const pt of n.group.patterns) for (const h of n.group.head) for (const t of n.group.tail) out.push(groupName(pt, h, t));
    }
    return out;
  }

  // ジャンルに合った名前を1つ引く。taken（名前 → true）にある名前は避ける。rng は名前用の流れ
  singers.drawName = function (rng, genre, taken) {
    const n = Dopa.config.names;
    const g = cfg().genres[genre];
    const used = taken || {};
    const style = rng.chance(g.solo) ? 'solo' : 'group';
    for (let i = 0; i < n.maxTries; i += 1) {
      let name;
      if (style === 'solo') {
        const p = n.solo[g.namePool];
        name = soloName(rng.pick(p.family), rng.pick(p.given));
      } else {
        name = groupName(rng.pick(n.group.patterns), rng.pick(n.group.head), rng.pick(n.group.tail));
      }
      if (!used[name]) return name;
    }
    // 引き直しで見つからなければ、同じ書き方 → ほかの書き方の順に、空いている最初の名前（乱数は引かない）
    const other = style === 'solo' ? 'group' : 'solo';
    const lists = [allNames(style, g.namePool), allNames(other, g.namePool)];
    for (const pool of Object.keys(n.solo)) if (pool !== g.namePool) lists.push(allNames('solo', pool));
    for (const list of lists) for (const name of list) if (!used[name]) return name;
    // 部品の組み合わせを使い切ったとき（ふつうは起きない）：番号を付けて重ならないようにする
    const base = lists[0][0];
    let k = 2;
    while (used[`${base}${k}`]) k += 1;
    return `${base}${k}`;
  };

  // ---------------------------------------------------------------------------
  // 歌手1人
  // ---------------------------------------------------------------------------

  function between(rng, range) {
    return rng.between(range[0], range[1]);
  }

  // 届く世代の山（7つ、0〜1）。floor ＋（peak − floor）× exp(−(世代 − center)² ÷ (2 × width²)) を decimals で丸める。乱数を引かない。
  // 抽選の歌手（makeReach）と名物歌手（stars[].reach の形。T-617）が同じ式を使う
  singers.reachCurve = function (center, width, peak) {
    const r = cfg().reach;
    const out = [];
    for (let i = 0; i < Dopa.config.generations.length; i += 1) {
      const d = i - center;
      const v = r.floor + (peak - r.floor) * Math.exp(-(d * d) / (2 * width * width));
      out.push(Dopa.util.round(Dopa.util.clamp(v, 0, 1), r.decimals));
    }
    return out;
  };

  function makeReach(rng, g) {
    const r = cfg().reach;
    const center = g.reachCenter + rng.float(-r.centerJitter, r.centerJitter);
    const width = g.reachWidth * rng.float(r.widthRate[0], r.widthRate[1]);
    const peak = rng.float(r.peak[0], r.peak[1]);
    return singers.reachCurve(center, width, peak);
  }

  // ---------------------------------------------------------------------------
  // 持ち味と顔（T-617。企画書15.2a。docs/api.md 11.7）。効き目（docs/api.md 11.7 (u3)）は effectOf で引く（T-617 の2回目）
  // ---------------------------------------------------------------------------

  // 文字列を 32bit の数に散らす（FNV-1a。config.singer.idHash の定数）。乱数を引かない
  function hashOf(str) {
    const h = cfg().idHash;
    let x = h.offset >>> 0;
    const text = String(str);
    for (let i = 0; i < text.length; i += 1) {
      x ^= text.charCodeAt(i);
      x = Math.imul(x, h.prime) >>> 0;
    }
    return x >>> 0;
  }

  // 顔の番号（{ hair, hairColor, eyes, mouth, extra }）を、id とジャンルから乱数を引かずに決める（tuneOf と同じ考え。docs/api.md 11.7）。
  // 散らした数を faceParts の部品の並びの順に、部品の数で割った余り → 商 … と分けていく。同じ id とジャンルなら、いつも同じ顔
  singers.faceOf = function (id, genre) {
    const parts = cfg().faceParts;
    let x = hashOf(`${id}|${genre}`);
    const face = {};
    for (const key of Object.keys(parts)) {
      const n = parts[key];
      face[key] = x % n;
      x = Math.floor(x / n);
    }
    return face;
  };

  // 持ち味のキー（traits の並び）
  singers.traitKeys = function () {
    return cfg().traits.map((t) => t.key);
  };

  // 持ち味の config の1行（traits の1つ）。who は歌手（trait を見る）か持ち味のキー。持ち味がない・知らないキーなら null
  singers.traitOf = function (who) {
    const key = typeof who === 'string' ? who : who && typeof who.trait === 'string' ? who.trait : null;
    if (!key) return null;
    return cfg().traits.find((t) => t.key === key) || null;
  };

  // 持ち味の効き目（docs/api.md 11.7 (u3)）。who（歌手か持ち味のキー）の持ち味が key なら、その effect（オブジェクト）。違えば null。
  // 効き目の式はどれもこれで引く（持ち味のない歌手・知らないキーは効き目なし）
  singers.effectOf = function (who, key) {
    const t = singers.traitOf(who);
    return t && t.key === key && t.effect && typeof t.effect === 'object' ? t.effect : null;
  };

  // 届く世代に効く持ち味（若者に刺さる・お茶の間の顔。11.7 (u3)）を reach に入れた新しい配列（乱数を引かない）。
  //   youth { add, gens }：gens（generations のキー。10代・20代）の届き方に ＋ add（1 まで）
  //   broad { floor }    ：どの世代の届き方も、いちばん強い世代の × floor 以上にする
  // どちらも reach.decimals で丸める。ほかの持ち味・持ち味なしは写しを返すだけ
  singers.traitReach = function (reach, trait) {
    const r = cfg().reach;
    const out = reach.slice();
    const youth = singers.effectOf(trait, 'youth');
    if (youth && youth.add > 0) {
      const keys = youth.gens || [];
      Dopa.config.generations.forEach((g, i) => {
        if (keys.includes(g.key)) out[i] = Dopa.util.round(Dopa.util.clamp(out[i] + youth.add, 0, 1), r.decimals);
      });
    }
    const broad = singers.effectOf(trait, 'broad');
    if (broad && broad.floor > 0) {
      let max = 0;
      for (const v of out) if (v > max) max = v;
      const line = Dopa.util.round(max * broad.floor, r.decimals);
      for (let i = 0; i < out.length; i += 1) if (out[i] < line) out[i] = line;
    }
    return out;
  };

  // 生まれのときの持ち味の効き目（11.7 (u3)）を、持ち味の決まった歌手 s に入れる（s を書き換えて返す。乱数を引かない）：
  //   届く世代（traitReach）、堅実で安いの安定度（＋ effect.stability を statRange に収める）、ギャラの相場（feeAt を持ち味つきで決め直す）。
  // 名物歌手（createStar）・抽選の顔ぶれ（createRoster の stars がないとき）・新人（growth のデビュー）が、持ち味を決めたあとに1回だけ呼ぶ
  // （新人の持ち味は名前の流れで、全員の数値と名前のあとに引くので、生まれの式のあとでここを呼ぶ）
  singers.applyBirthTrait = function (s) {
    const c = cfg();
    s.reach = singers.traitReach(s.reach, s.trait);
    const th = singers.effectOf(s, 'thrifty');
    if (th && th.stability) s.stability = clampRange(Math.round(s.stability + th.stability), c.statRange.stability);
    const jitter = typeof s.feeJitter === 'number' ? s.feeJitter : 0;
    s.fee = singers.feeAt(s.popularity, s.buzz, singers.tierOf(s.appearances), jitter, s.trait);
    return s;
  };

  // 新人の持ち味を1つ引く（debutWeight の重み。rng は名前の流れ。weighted を1回）
  singers.drawTrait = function (rng) {
    return rng.weighted(cfg().traits, (t) => t.debutWeight).key;
  };

  // 持ち味を、id から乱数を引かずに決める（持ち味のない古い保存の歌手を読み込むとき。debutWeight の重みの割合で、id を散らした数で選ぶ）
  singers.traitOfId = function (id) {
    const list = cfg().traits;
    const buckets = cfg().idHash.buckets;
    let total = 0;
    for (const t of list) total += Math.max(0, t.debutWeight);
    const x = ((hashOf(`trait|${id}`) % buckets) / buckets) * total;
    let acc = 0;
    for (const t of list) {
      acc += Math.max(0, t.debutWeight);
      if (x < acc) return t.key;
    }
    return list[list.length - 1].key;
  };

  // 持ち味・顔・名物歌手の印のない歌手（M5 の形の保存。T-617 より前）に、乱数を引かずに埋める（docs/api.md 11.7「保存」）。
  // trait が文字列でなければ traitOfId、face がオブジェクトでなければ faceOf、star がなければ null。ある値は変えない。
  // list の歌手を書き換える（呼んだ側が写しを渡す）。埋めた人数を返す
  singers.fillTraits = function (list) {
    let filled = 0;
    for (const s of list || []) {
      if (!s || typeof s !== 'object') continue;
      let touched = false;
      if (typeof s.trait !== 'string') {
        s.trait = singers.traitOfId(s.id);
        touched = true;
      }
      if (!s.face || typeof s.face !== 'object' || Array.isArray(s.face)) {
        s.face = singers.faceOf(s.id, s.genre);
        touched = true;
      }
      if (!('star' in s)) {
        s.star = null;
        touched = true;
      }
      if (touched) filled += 1;
    }
    return filled;
  };

  // ギャラの相場の個人差を1つ引く（−spread〜＋spread。生まれのときだけ。T-152・D-043）。乱数を1つ（float）引く
  singers.drawFeeJitter = function (rng) {
    const f = cfg().fee;
    return rng.float(-f.spread, f.spread);
  };

  // ギャラの相場（config.singer.fee の式）。乱数を引かない（T-152・D-043）。
  //   （base ＋ perPopularity ×（人気 − popularityFrom）＋ perBuzz ×（話題性 − buzzFrom））× tierRate[格] ×（1 ＋ 個人差）
  //   を range に収め、decimals で丸める。生まれのときも年をまたぐときも、この式で決める。
  //   perPopularity が 0 以上なら、ほかが同じで人気が上がっても相場は下がらない。range の下限が 0 より大きく、
  //   tierRate が格の順に大きいあいだは、格が上がっても相場は下がらない（docs/api.md 4節「ギャラの相場が毎年動く決まり」）
  //   T-617（企画書15.2a・docs/api.md 11.7 (u3)）：trait（持ち味のキー。省けば効き目なし）が「堅実で安い」なら、収める前に × effect.feeRate
  singers.feeAt = function (popularity, buzz, tier, jitter, trait) {
    const f = cfg().fee;
    const feeBase = f.base + f.perPopularity * (popularity - f.popularityFrom) + f.perBuzz * (buzz - f.buzzFrom);
    let feeRaw = feeBase * f.tierRate[tier] * (1 + jitter);
    const th = singers.effectOf(trait, 'thrifty');
    if (th && typeof th.feeRate === 'number' && th.feeRate !== 1) feeRaw *= th.feeRate;
    return Dopa.util.round(clampRange(feeRaw, f.range), f.decimals);
  };

  // ギャラの相場を、個人差を引いて決める（drawFeeJitter → feeAt。乱数を1つ引く）。T-110〜T-151 と同じ引数・戻り。
  // 歌手の生成（createSinger）は個人差を残すために drawFeeJitter と feeAt を別々に呼ぶ（引く数と順は同じ）
  singers.feeOf = function (rng, popularity, buzz, tier) {
    return singers.feeAt(popularity, buzz, tier, singers.drawFeeJitter(rng));
  };

  // 安定度の生まれの式の、ぶれを除いた目安（config.singer.stability。旬の人ほど低い。年をまたいで戻る先。T-110）
  // T-617（11.7 (u3)）：trait が「堅実で安い」なら ＋ effect.stability（年をまたいで戻る先が高い）
  singers.stabilityAnchor = function (buzz, tier, trait) {
    const c = cfg();
    const st = c.stability;
    const th = singers.effectOf(trait, 'thrifty');
    const add = th && typeof th.stability === 'number' ? th.stability : 0;
    return st.base + st.perBuzz * (buzz - st.buzzMid) + c.tierMods[tier].stability + add;
  };

  // 歌手を1人作る。opts: { id, genre, name, appearances }（appearances を渡さなければジャンルの幅から引く。デビューは 0 を渡す）
  singers.createSinger = function (rng, opts) {
    const c = cfg();
    const g = c.genres[opts.genre];
    const range = c.statRange;

    let appearances = opts.appearances;
    if (appearances === undefined || appearances === null) {
      const [lo, hi] = g.appearances;
      appearances = lo + Math.floor(Math.pow(rng.next(), c.appearanceSkew) * (hi - lo + 1));
    }
    const tier = singers.tierOf(appearances);
    const mod = c.tierMods[tier];

    const popularity = clampRange(between(rng, c.base.popularity) + mod.popularity, range.popularity);
    const skill = clampRange(between(rng, c.base.skill) + mod.skill, range.skill);
    const buzz = clampRange(between(rng, g.buzz) + mod.buzz, range.buzz);

    const st = c.stability;
    const stabilityRaw = st.base + st.perBuzz * (buzz - st.buzzMid) + mod.stability + rng.float(-st.spread, st.spread);
    const stability = clampRange(Math.round(stabilityRaw), range.stability);

    // ギャラのぶれ（個人差）を1つ引いて残す（T-152。引く数と順は T-151 の feeOf と同じ）
    const feeJitter = singers.drawFeeJitter(rng);
    const fee = singers.feeAt(popularity, buzz, tier, feeJitter);

    const reach = makeReach(rng, g);

    // T-617：star は null（抽選の歌手）。持ち味は呼んだ側が名前の流れで引いて入れる（ここでは null。本流の乱数を引かないため）。顔は faceOf
    return {
      id: opts.id,
      name: opts.name,
      genre: opts.genre,
      appearances,
      popularity,
      skill,
      buzz,
      stability,
      fee,
      feeJitter,
      reach,
      star: null,
      trait: opts.trait || null,
      face: singers.faceOf(opts.id, opts.genre),
    };
  };

  // 名物歌手を1人作る（T-617。企画書15.2a。docs/api.md 11.7 (u1)）。star は config.singer.stars の1行、id は sg の番号。
  // 名前・ジャンル・出場回数・届く世代・持ち味・顔は固定。人気・歌唱力・話題性・安定度は star の値 ＋ starJitter の幅の揺れ（整数）を statRange に収める。
  // ギャラの相場は feeAt の式のまま（個人差 feeJitter は引く）。乱数を引く順は頭の注の createStar
  singers.createStar = function (rng, star, id) {
    const c = cfg();
    const range = c.statRange;
    const j = c.starJitter;
    const jitter = (n) => rng.between(-n, n);
    const popularity = clampRange(star.popularity + jitter(j.popularity), range.popularity);
    const skill = clampRange(star.skill + jitter(j.skill), range.skill);
    const buzz = clampRange(star.buzz + jitter(j.buzz), range.buzz);
    const stability = clampRange(star.stability + jitter(j.stability), range.stability);
    const tier = singers.tierOf(star.appearances);
    const feeJitter = singers.drawFeeJitter(rng);
    const fee = singers.feeAt(popularity, buzz, tier, feeJitter);
    const reach = singers.reachCurve(star.reach.center, star.reach.width, star.reach.peak);
    // T-617（2回目）：持ち味の生まれの効き目（届く世代・堅実で安いの安定度と相場）を入れる（applyBirthTrait。乱数を引かない）
    return singers.applyBirthTrait({
      id,
      name: star.name,
      genre: star.genre,
      appearances: star.appearances,
      popularity,
      skill,
      buzz,
      stability,
      fee,
      feeJitter,
      reach,
      star: star.key,
      trait: star.trait,
      face: Object.assign({}, star.face),
    });
  };

  singers.idOf = function (n) {
    return `${cfg().idPrefix}${n}`;
  };

  // ---------------------------------------------------------------------------
  // 相性
  // ---------------------------------------------------------------------------

  function pairKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  function genreIndex(key) {
    return Dopa.config.genres.findIndex((g) => g.key === key);
  }

  // 理由の条件のキー1つに、2人が合うか（config.singer.relations の頭の注）
  function fitsOne(need, x, y) {
    const r = cfg().relations;
    const gap = Math.abs(x.appearances - y.appearances);
    if (need === 'senior') return gap >= r.seniorGap;
    if (need === 'peer') return gap <= r.peerGap;
    if (need === 'sameGenre') return x.genre === y.genre;
    if (need === 'nearGenre') return Math.abs(genreIndex(x.genre) - genreIndex(y.genre)) <= r.nearGenreGap;
    if (need === 'longCareer') return Math.min(x.appearances, y.appearances) >= r.longCareer;
    return false;
  }

  // 理由の条件（キーの配列。全部に合えば true。空か null ならだれでも）
  singers.fitsReason = function (needs, x, y) {
    if (!needs) return true;
    const list = Array.isArray(needs) ? needs : [needs];
    return list.every((need) => fitsOne(need, x, y));
  };

  // 顔ぶれ（list）に相性を足す。existing（いまある相性）は残し、足した後の全部を返す（新しい配列）。
  // counts：足す組の数 { like, dislike }（省けば config の like・dislike。年をまたいで足りない分だけ足すとき（T-110）に渡す）
  singers.makeRelations = function (rng, list, existing, counts) {
    const r = cfg().relations;
    const want = counts || { like: r.like, dislike: r.dislike };
    const out = (existing || []).slice();
    const index = {};
    list.forEach((s, i) => {
      index[s.id] = i;
    });
    const count = {};
    const taken = {};
    for (const rel of out) {
      taken[pairKey(rel.a, rel.b)] = true;
      count[rel.a] = (count[rel.a] || 0) + 1;
      count[rel.b] = (count[rel.b] || 0) + 1;
    }
    if (list.length < 2) return out;
    for (const kind of ['like', 'dislike']) {
      for (let made = 0; made < (want[kind] || 0); made += 1) {
        for (let t = 0; t < r.tries; t += 1) {
          const x = list[rng.int(list.length)];
          const y = list[rng.int(list.length)];
          if (x.id === y.id) continue;
          if (taken[pairKey(x.id, y.id)]) continue;
          if ((count[x.id] || 0) >= r.maxPerSinger || (count[y.id] || 0) >= r.maxPerSinger) continue;
          const reasons = r.reasons[kind].filter((reason) => singers.fitsReason(reason.needs, x, y));
          if (!reasons.length) continue;
          const reason = rng.pick(reasons);
          const [a, b] = index[x.id] < index[y.id] ? [x, y] : [y, x];
          out.push({ a: a.id, b: b.id, kind, reason: reason.text });
          taken[pairKey(a.id, b.id)] = true;
          count[a.id] = (count[a.id] || 0) + 1;
          count[b.id] = (count[b.id] || 0) + 1;
          break;
        }
      }
    }
    return out;
  };

  // ある歌手の相性を view の形で（[{ singerId, kind, label }]。label は理由の文）
  singers.relationsOf = function (relations, singerId) {
    const out = [];
    for (const rel of relations || []) {
      if (rel.a === singerId) out.push({ singerId: rel.b, kind: rel.kind, label: rel.reason });
      else if (rel.b === singerId) out.push({ singerId: rel.a, kind: rel.kind, label: rel.reason });
    }
    return out;
  };

  // 2人の相性（{ kind, reason }）。なければ null（自分との相性もない）
  singers.relationBetween = function (relations, a, b) {
    if (a === b) return null;
    for (const rel of relations || []) {
      if ((rel.a === a && rel.b === b) || (rel.a === b && rel.b === a)) return { kind: rel.kind, reason: rel.reason };
    }
    return null;
  };

  // ---------------------------------------------------------------------------
  // 顔ぶれ
  // ---------------------------------------------------------------------------

  // 部品で作れる名前をすべて（グループ → ソロの classic・modern … の並び。重なりは除く）、文字数の長い順に（同じ長さなら並びの順）
  function longNameList() {
    const n = Dopa.config.names;
    const all = allNames('group', null);
    for (const pool of Object.keys(n.solo)) for (const name of allNames('solo', pool)) all.push(name);
    const seen = {};
    const list = [];
    all.forEach((name, i) => {
      if (seen[name]) return;
      seen[name] = true;
      list.push({ name, len: nameLength(name), i });
    });
    return list.sort((a, b) => b.len - a.len || a.i - b.i).map((x) => x.name);
  }

  // 名前の文字数（docs/api.md 3節「longNames の決まり」：文字数で比べる）
  function nameLength(name) {
    return Array.from(name).length;
  }

  // longNames（docs/api.md 3節「longNames の決まり」。T-204）：ふつうに引いた名前の長い歌手から順に（同じ長さなら顔ぶれの並び）、
  // 部品で作れる名前を長い順に配る。ふつうの名前も部品で作れる名前（重ならない）なので、k 番目に長いふつうの名前は、
  // 作れる名前の k 番目より長くならない。だから、どの歌手の名前も短くならない（番号を付けた名前（部品を使い切ったとき）だけは、
  // 短くなるならふつうの名前のまま）。乱数を引かない。list の name を書き換える
  function lengthenNames(list) {
    const pool = longNameList();
    const order = list.map((s, i) => ({ s, i, len: nameLength(s.name) })).sort((a, b) => b.len - a.len || a.i - b.i);
    let k = 0;
    for (const x of order) {
      if (k >= pool.length || nameLength(pool[k]) < x.len) continue;
      x.s.name = pool[k];
      k += 1;
    }
  }

  // 顔ぶれを作る。rng は Dopa.rng.create の戻り（呼んだ側が rng.save() で state に戻す）。
  // opts: { longNames }（T-204。true なら、ふつうに名前を引いたあとで lengthenNames。本流の乱数の引き方は変わらない）。
  // 戻り：{ singers: [singer], relations: [relation], nextId }（nextId は次にデビューする歌手の番号）
  // T-617（企画書15.2a）：config.singer.stars があれば、最初の顔ぶれは名物歌手（stars の並び。混ぜない。id は sg1〜 が stars の並び）。
  // stars が空かないときだけ、T-616 までの抽選の顔ぶれ（テストの M5 の値が使う。持ち味は名前の流れで、全員の名前のあとに引く）
  singers.createRoster = function (rng, opts) {
    const c = cfg();
    if (c.stars && c.stars.length) {
      const list = c.stars.map((star, i) => singers.createStar(rng, star, singers.idOf(i + 1)));
      const relations = singers.makeRelations(rng, list, []);
      if (opts && opts.longNames) lengthenNames(list);
      return { singers: list, relations, nextId: list.length + 1 };
    }
    const nameRng = Dopa.rng.create(rng.int(Dopa.rng.SEED_SPACE));
    const slots = [];
    for (const g of Dopa.config.genres) {
      const n = c.roster.perGenre[g.key] || 0;
      for (let i = 0; i < n; i += 1) slots.push(g.key);
    }
    const order = rng.shuffle(slots);
    const list = [];
    const taken = {};
    order.forEach((genre, i) => {
      const s = singers.createSinger(rng, { id: singers.idOf(i + 1), genre });
      s.name = singers.drawName(nameRng, genre, taken);
      taken[s.name] = true;
      list.push(s);
    });
    for (const s of list) {
      s.trait = singers.drawTrait(nameRng); // T-617：名前を全部引いたあと（名前は T-616 と同じ）
      singers.applyBirthTrait(s); // T-617（2回目）：持ち味の生まれの効き目（乱数を引かない）
    }
    const relations = singers.makeRelations(rng, list, []);
    if (opts && opts.longNames) lengthenNames(list);
    return { singers: list, relations, nextId: list.length + 1 };
  };

  // シードから顔ぶれを作る（確かめ用・sim 用の近道）。戻りの rng は乱数の続き（整数。state.rng に入れられる）
  singers.fromSeed = function (seed) {
    const rng = Dopa.rng.create(seed);
    const roster = singers.createRoster(rng);
    roster.rng = rng.save();
    return roster;
  };

  // ---------------------------------------------------------------------------
  // view（docs/api.md 7節の singer）。乱数を引かない
  // ---------------------------------------------------------------------------

  // 曲の番号（docs/api.md 7節「view の書き足し（M4。T-401）」の (n1)）：1〜config.sound.tunes。乱数を引かず、歌手の id だけから決める。
  // 式：id の文字の符号（charCodeAt）の和を tunes で割った余り ＋ 1。同じ歌手はどの年もどの画面でも同じ番号。
  // 歌手を作るときに乱数を引き足さない（state にも入れない。M4 の MC1・MC3）
  singers.tuneOf = function (id) {
    const n = Dopa.config.sound.tunes;
    const str = String(id);
    let sum = 0;
    for (let i = 0; i < str.length; i += 1) sum += str.charCodeAt(i);
    return (sum % n) + 1;
  };

  // ---------------------------------------------------------------------------
  // 歌手の見せ方（T-603。企画書15.2・15.2a・15.5。docs/api.md 11.2 (q1)〜(q4)・11.7 (u2)）。どれも乱数を引かず、歌手を書き換えない
  // ---------------------------------------------------------------------------

  // 名物歌手の config の1行（stars の key で引く）。名物歌手でない・知らないキーなら null
  singers.starOf = function (s) {
    if (!s || typeof s.star !== 'string') return null;
    return (cfg().stars || []).find((st) => st.key === s.star) || null;
  };

  // 紹介の一文（11.2 (q3)・11.7 (u2)）。名物歌手は stars[].blurb（固定の文。企画書15.2a）、
  // 新人（star が null か知らないキー）は config.singer.blurbs のひな形で、ジャンル・格・目立つ数値（いちばん高い・低い）から作る（頭の注は config）。
  // 同じジャンル・出場回数・数値なら、いつも同じ文
  singers.blurbOf = function (s) {
    const star = singers.starOf(s);
    if (star && typeof star.blurb === 'string') return star.blurb;
    const c = cfg();
    const b = c.blurbs;
    const tier = singers.tierOf(s.appearances);
    let hi = null;
    let lo = null;
    for (const key of b.statOrder) {
      if (hi === null || s[key] > s[hi]) hi = key;
      if (lo === null || s[key] < s[lo]) lo = key;
    }
    const vars = {
      high: s[hi] >= b.highMin ? b.high[hi] : b.plain[tier],
      genre: b.genre[s.genre] || '',
      tier: b.tier[tier] || '',
      low: lo !== hi && s[lo] <= b.lowMax ? b.low[lo] : '',
    };
    const fill = (t) => t.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    if (vars.low) {
      const full = fill(b.withLow);
      if (Array.from(full).length <= c.blurbMax) return full;
    }
    return fill(b.main);
  };

  // 持ち味の view（11.7 (u2)）：{ key, label, short, text }。持ち味のない歌手・知らないキーなら null
  singers.traitView = function (s) {
    const t = singers.traitOf(s);
    return t ? { key: t.key, label: t.label, short: t.short, text: t.text } : null;
  };

  // テーマに合うか（11.2 (q4)。企画書15.5）。theme は config.plan.themes の1つか null（null なら false）。
  // 合う＝ effect.generations にその歌手のいちばん強く届く世代（mainGen。代役の候補と同じ式）が入る、
  //       または effect.grade・effect.buzz の genres にジャンルが入る、または tiers に格が入る
  singers.themeFit = function (s, theme) {
    if (!theme || !theme.effect) return false;
    const e = theme.effect;
    const gen = Dopa.config.generations[singers.mainGen(s)];
    if (e.generations && gen && Object.prototype.hasOwnProperty.call(e.generations, gen.key)) return true;
    const tier = singers.tierOf(s.appearances);
    for (const part of [e.grade, e.buzz]) {
      if (!part) continue;
      if (Array.isArray(part.genres) && part.genres.includes(s.genre)) return true;
      if (Array.isArray(part.tiers) && part.tiers.includes(tier)) return true;
    }
    return false;
  };

  // extra: { cast, team, farewellHint, dropped, theme, booked, surged }（今年の出場者か・組・引退のほのめかし・今年降板したか（T-204。(v1)）・
  // テーマに合うかを見るテーマ（config.plan.themes の1つか null。T-603。(q4)）。今年声をかけた枠のキー（T-703）、今年急上昇したか（D-079）、出演交渉の当たり hit（T-716）。
  // 年の進行のエンジンが渡す。省けば false / null / false / false / null / null / false）
  singers.view = function (s, relations, extra) {
    const config = Dopa.config;
    const c = cfg();
    const x = extra || {};
    const tier = singers.tierOf(s.appearances);
    const genre = Dopa.util.find(config.genres, s.genre);
    const tierItem = Dopa.util.find(config.tiers, tier);
    return {
      id: s.id,
      name: s.name,
      genre: s.genre,
      genreLabel: genre ? genre.label : '',
      tier,
      tierLabel: tierItem ? tierItem.label : '',
      appearances: s.appearances,
      popularity: s.popularity,
      skill: s.skill,
      buzz: s.buzz,
      stability: s.stability,
      fee: s.fee,
      ranks: c.showRanks
        ? {
            popularity: singers.rankOf(s.popularity),
            skill: singers.rankOf(s.skill),
            buzz: singers.rankOf(s.buzz),
            stability: singers.rankOf(s.stability),
          }
        : null,
      reach: s.reach.slice(),
      reachLabel: singers.reachLabel(s.reach),
      relations: singers.relationsOf(relations, s.id),
      farewellHint: !!x.farewellHint,
      retiring: !!x.retiring, // T-705（企画書16.5。docs/api.md 12.4 (x3)）：今年、引退を宣言した
      lastStage: !!x.lastStage, // T-705：この番組がラストステージになる（声がけが生きているか、出場者のあいだ）
      retireAway: !!x.retireAway, // T-705：宣言したが、ほかの場で最後を迎える（今年はもう来ない）
      cast: !!x.cast,
      team: x.team || null,
      dropped: !!x.dropped,
      suspended: !!x.suspended, // T-706（企画書16.5）：今年、活動自粛になった（打診の前は声がけから外れ、打診のあとは降板の画面）
      booked: x.booked || null, // T-703（docs/api.md 12.2 (v3)）：今年声をかけた枠のキー（config.booking.slots）
      nominatedBy: x.nominatedBy || null, // T-707（docs/api.md 11.5 (t3)）：今年、契約したスポンサーの指名の歌手なら、そのスポンサーの id
      surged: !!x.surged, // T-704（企画書16.4。D-079）：今年急上昇した（今年の話題）
      hit: x.hit || null, // T-716（企画書16.8。docs/api.md 12.9）：今年の出演交渉のスロットの当たり { tier, boost } | null
      tune: singers.tuneOf(s.id), // M4（T-401。(n1)）：曲の番号
      // T-603（docs/api.md 11.2 (q1)〜(q4)・11.7 (u2)。足すだけ。乱数を引かない）
      genreShort: genre && genre.short ? genre.short : '', // (q1) ジャンルの短い字
      rank: c.showRanks ? singers.rankOf(s.popularity) : null, // (q2) ひと目のランク＝人気のランク（M6 の PO の判断 (5)）
      blurb: singers.blurbOf(s), // (q3) 紹介の一文（名物歌手は固定の文）
      themeFit: singers.themeFit(s, x.theme || null), // (q4) テーマに合うか
      star: !!singers.starOf(s), // (u2) 名物歌手か
      trait: singers.traitView(s), // (u2) 持ち味 { key, label, short, text } | null
      face: s.face && typeof s.face === 'object' ? Object.assign({}, s.face) : null, // (u2) 顔の番号（state の写し）
    };
  };

  Dopa.singers = singers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
