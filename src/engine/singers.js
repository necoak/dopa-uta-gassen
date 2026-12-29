'use strict';
// 歌手の生成（企画書3節、docs/api.md 7節の singer。T-102）。Dopa.singers。
// 名前・ジャンル・人気・歌唱力・話題性（勢い）・安定度・届く世代・出場回数（と、そこから決まる格）・相性を作る。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値はすべて config（Dopa.config.singer・names・genres・generations・tiers・gacha.abilities）から読む。
//
// state に入れる形（JSON にできる素の値だけ）：
//   singer   = { id, name, genre, appearances, popularity, skill, buzz, stability, reach: [7], star, ability, face }
//              格（tier）は出場回数から決まるので持たない（tierOf で引く。年をまたいで出場回数だけ数えればよい）
//              star：名物歌手なら config.singer.stars[].key、そうでなければ null（T-617。企画書15.2a。docs/api.md 11.7 (u1)）
//              ability：特殊能力のキー（config.gacha.abilities[].key。T-805）。名物歌手は stars の固定、ほかは drawAbility の抽選（名前の流れ）。
//              だれもが生まれつき1つ持つが、使えるのは珍しさが R 以上のあいだだけ（N は「能力なし」）。読むときは、いつも abilityOf を通す
//              face：顔の番号 { hair, hairColor, eyes, mouth, extra }（config.singer.faceParts の数の中）。名物歌手は stars の固定、
//              ほかは faceOf（id とジャンルから。乱数を引かない）
//   relation = { a, b, kind, reason }   a・b は歌手の id（a は顔ぶれの並びで前の人）。1つの組を1行で持つので、相性は必ず両方向で同じ
//
// 乱数を引く順（変えると、同じシードの顔ぶれが全部変わる。docs/api.md 1節）：
//   createRoster（T-805 から。1年目の顔ぶれ＝名物歌手（config.singer.stars）＋抽選の歌手）：
//                 (1) 名物歌手ごとに（stars の並び）createStar の順。名前・ジャンル・出場回数・珍しさ・能力・届く世代・顔は固定なので引かない
//                 (2) 名前の流れの種を1つ (3) 残りのジャンルの枠（roster.perGenre − 名物歌手の数）を混ぜる (4) 抽選の歌手ごとに createSinger の順
//                 (5) 相性（仲よし → 不仲。1組ごとに 2人を引き、理由を引く。makeRelations）
//                 名前の流れでは、抽選の歌手の名前（drawName）を並びの順に全部引いたあと、能力（drawAbility）を並びの順に引く
//   createStar：人気の揺れ → 歌唱力の揺れ → 話題性の揺れ → 安定度の揺れ（どれも between(−starJitter, starJitter)）→ next（使わない。下の注）
//   createSinger：出場回数 → 人気 → 歌唱力 → 話題性 → 安定度のぶれ → next（使わない）→ 届く世代の真ん中 → 広さ → 山の高さ
//                 （顔は faceOf で乱数を引かない。能力は呼んだ側が名前の流れで引く）
//   使わない1つは、もう無い仕組みが引いていた分。同じシードの顔ぶれが変わらないように、引く数だけを残してある
//   名前は別の乱数の流れ（(2) の種から作る）で引くので、名前の部品を足し引きしても数値と相性は変わらない
//
// 歌手の見せ方（T-603。企画書15.2・15.2a・15.5。docs/api.md 11.2 (q1)〜(q4)・11.7 (u2)）：view の genreShort・rank・blurb・themeFit・star・face と、珍しさ rarity・能力 ability（T-805。13.6）。
// blurbOf・rarityOf・abilityOf・abilityView・themeFit・starOf はどれも乱数を引かず、歌手を書き換えない（本流の乱数の引く順は T-617 と同じ）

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
  // 抽選の歌手（makeReach）と名物歌手（stars[].reach の形）が同じ式を使う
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
  // 顔と、珍しさ・特殊能力（企画書15.2a・17.7。docs/api.md 11.7・13.3。T-617・T-805）。本番での効き目は lineup.js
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

  // 珍しさ（config.gacha.rarities のキー）：名物歌手は stars で固定、ほかは出場回数の格（config.tiers の rarity）で決まる
  singers.rarityOf = function (s) {
    const star = singers.starOf(s);
    return star ? star.rarity : Dopa.util.find(Dopa.config.tiers, singers.tierOf(s.appearances)).rarity;
  };

  // いま使える特殊能力（config.gacha.abilities の1つ）。珍しさがいちばん下（N）の歌手と、知らないキーは null。能力の効き目は、どれもこれで引く
  singers.abilityOf = function (s) {
    const { rarities, abilities } = Dopa.config.gacha;
    if (singers.rarityOf(s) === rarities[0]) return null;
    return Dopa.util.find(abilities, s.ability) || null;
  };

  // 特殊能力を1つ引く（どれも同じ出やすさ。rng は名前の流れ。1回引く）
  singers.drawAbility = (rng) => rng.pick(Dopa.config.gacha.abilities).key;

  // 安定度の生まれの式の、ぶれを除いた目安（config.singer.stability。旬の人ほど低い。年をまたいで戻る先。T-110）
  singers.stabilityAnchor = function (buzz, tier) {
    const c = cfg();
    const st = c.stability;
    return st.base + st.perBuzz * (buzz - st.buzzMid) + c.tierMods[tier].stability;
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

    rng.next(); // 使わない（頭の注の「乱数を引く順」）

    const reach = makeReach(rng, g);

    // star は null（抽選の歌手）。能力は呼んだ側が名前の流れで引いて入れる（ここでは null。本流の乱数を引かないため）。顔は faceOf
    return {
      id: opts.id,
      name: opts.name,
      genre: opts.genre,
      appearances,
      popularity,
      skill,
      buzz,
      stability,
      reach,
      star: null,
      ability: null,
      face: singers.faceOf(opts.id, opts.genre),
    };
  };

  // 名物歌手を1人作る（T-617。企画書15.2a。docs/api.md 11.7 (u1)）。star は config.singer.stars の1行、id は sg の番号。
  // 名前・ジャンル・出場回数・届く世代・能力・顔は固定。人気・歌唱力・話題性・安定度は star の値 ＋ starJitter の幅の揺れ（整数）を statRange に収める。
  // 乱数を引く順は頭の注の createStar
  singers.createStar = function (rng, star, id) {
    const c = cfg();
    const range = c.statRange;
    const j = c.starJitter;
    const jitter = (n) => rng.between(-n, n);
    const popularity = clampRange(star.popularity + jitter(j.popularity), range.popularity);
    const skill = clampRange(star.skill + jitter(j.skill), range.skill);
    const buzz = clampRange(star.buzz + jitter(j.buzz), range.buzz);
    const stability = clampRange(star.stability + jitter(j.stability), range.stability);
    rng.next(); // 使わない（頭の注の「乱数を引く順」）
    const reach = singers.reachCurve(star.reach.center, star.reach.width, star.reach.peak);
    return {
      id,
      name: star.name,
      genre: star.genre,
      appearances: star.appearances,
      popularity,
      skill,
      buzz,
      stability,
      reach,
      star: star.key,
      ability: star.ability,
      face: Object.assign({}, star.face),
    };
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
  // 名物歌手（stars の並び。id は sg1 から）のあとに、ジャンルごとの人数（roster.perGenre）に足りない分を抽選で作る（企画書17.7。T-805）
  singers.createRoster = function (rng, opts) {
    const c = cfg();
    const list = c.stars.map((star, i) => singers.createStar(rng, star, singers.idOf(i + 1)));
    const nameRng = Dopa.rng.create(rng.int(Dopa.rng.SEED_SPACE));
    const slots = [];
    for (const g of Dopa.config.genres) {
      const n = (c.roster.perGenre[g.key] || 0) - list.filter((s) => s.genre === g.key).length;
      for (let i = 0; i < n; i += 1) slots.push(g.key);
    }
    const taken = {};
    for (const s of list) taken[s.name] = true;
    const drawn = rng.shuffle(slots).map((genre, i) => {
      const s = singers.createSinger(rng, { id: singers.idOf(list.length + i + 1), genre });
      s.name = singers.drawName(nameRng, genre, taken);
      taken[s.name] = true;
      return s;
    });
    for (const s of drawn) s.ability = singers.drawAbility(nameRng);
    list.push(...drawn);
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

  // 特殊能力の view（docs/api.md 13.6）：{ key, label, text }。能力のない歌手（N）は null。text の {…} は effect の数で埋める（下がる数は、符号なしで書く）
  singers.abilityView = function (s) {
    const a = singers.abilityOf(s);
    return a ? singers.abilityText(a) : null;
  };
  // 能力（config.gacha.abilities の1行）の { key, label, text }
  singers.abilityText = function (a) {
    const { luck, ...flat } = a.effect;
    const vars = luck ? { hit: luck.hit, miss: Math.abs(luck.miss), pct: Math.round(luck.prob * 100), rest: Math.round((1 - luck.prob) * 100) } : flat;
    return { key: a.key, label: a.label, text: Dopa.calendar.fill(a.text, vars) };
  };

  // 相手 who（{ genres?, tiers?, below? }。config.plan の企画と決まり、スポンサーの約束の who）に当てはまるか：genres にジャンルが入るか、tiers に格が入るか、
  // 珍しさが below に届かないか（どれか1つ）
  singers.fits = function (s, who) {
    return (who.genres || []).includes(s.genre) || (who.tiers || []).includes(singers.tierOf(s.appearances)) || (!!who.below && !Dopa.gacha.isAtLeast(singers.rarityOf(s), who.below));
  };

  // 今年の企画に合うか（11.2 (q4)・12.10）。theme は config.plan.themes の1つか null。null と、相手（who）のない企画はだれも合わない
  singers.themeFit = function (s, theme) {
    return !!theme && !!theme.who && singers.fits(s, theme.who);
  };

  // extra: { cast, team, farewellHint, theme }（今年の出場者か・組・引退のほのめかし・合うかを見る今年の企画（config.plan.themes の1つか null。(q4)）。
  // uta.js が渡す。省けば false / null / false / null）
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
      cast: !!x.cast,
      team: x.team || null,
      tune: singers.tuneOf(s.id), // M4（T-401。(n1)）：曲の番号
      // T-603（docs/api.md 11.2 (q1)〜(q4)・11.7 (u2)。足すだけ。乱数を引かない）
      genreShort: genre && genre.short ? genre.short : '', // (q1) ジャンルの短い字
      genreCard: genre && genre.card ? genre.card : '', // T-735（docs/api.md 12.12）：札の「曲」の行に出す短い呼び名
      rank: c.showRanks ? singers.rankOf(s.popularity) : null, // (q2) ひと目のランク＝人気のランク（M6 の PO の判断 (5)）
      blurb: singers.blurbOf(s), // (q3) 紹介の一文（名物歌手は固定の文）
      themeFit: singers.themeFit(s, x.theme || null), // (q4) 今年の企画に合うか
      star: !!singers.starOf(s), // (u2) 名物歌手か
      rarity: singers.rarityOf(s), // T-805（docs/api.md 13.6）：珍しさ（config.gacha.rarities のキー）
      ability: singers.abilityView(s), // T-805：特殊能力 { key, label, text } | null（N は null）
      face: s.face && typeof s.face === 'object' ? Object.assign({}, s.face) : null, // (u2) 顔の番号（state の写し）
    };
  };

  Dopa.singers = singers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
