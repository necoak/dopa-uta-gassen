'use strict';
// 歌手の生成（企画書3節、docs/api.md 7節の singer。T-102）。Dopa.singers。
// 名前・ジャンル・人気・歌唱力・話題性（勢い）・安定度・ギャラの相場・届く世代・出場回数（と、そこから決まる格）・相性を作る。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値はすべて config（Dopa.config.singer・names・genres・generations・tiers）から読む。
//
// state に入れる形（JSON にできる素の値だけ）：
//   singer   = { id, name, genre, appearances, popularity, skill, buzz, stability, fee, feeJitter, reach: [7] }
//              格（tier）は出場回数から決まるので持たない（tierOf で引く。年をまたいで出場回数だけ数えればよい）
//              feeJitter：ギャラの相場の個人差（−spread〜＋spread の数。生まれのときに1回だけ引き、年をまたいで残す。
//              T-152・D-043。docs/api.md 3.2節・4節「ギャラの相場が毎年動く決まり」）。view と UI は読まない（7節の singer に出さない）。
//              相場（fee）は、年の始め（生まれのときと nextYear）の 人気・話題性・格・個人差 から feeAt で決め、年の途中では動かさない
//   relation = { a, b, kind, reason }   a・b は歌手の id（a は顔ぶれの並びで前の人）。1つの組を1行で持つので、相性は必ず両方向で同じ
//
// 乱数を引く順（変えると、同じシードの顔ぶれが全部変わる。docs/api.md 1節）：
//   createRoster：(1) 名前用の乱数の種を1つ （2) ジャンルの枠を混ぜる （3) 歌手ごとに createSinger の順
//                 （4) 相性（仲よし → 不仲。1組ごとに 2人を引き、理由を引く）
//   createSinger：出場回数 → 人気 → 歌唱力 → 話題性 → 安定度のぶれ → ギャラのぶれ → 届く世代の真ん中 → 広さ → 山の高さ
//   名前は別の乱数の流れ（(1) の種から作る）で引くので、名前の部品を足し引きしても数値と相性は変わらない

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

  function makeReach(rng, g) {
    const r = cfg().reach;
    const center = g.reachCenter + rng.float(-r.centerJitter, r.centerJitter);
    const width = g.reachWidth * rng.float(r.widthRate[0], r.widthRate[1]);
    const peak = rng.float(r.peak[0], r.peak[1]);
    const out = [];
    for (let i = 0; i < Dopa.config.generations.length; i += 1) {
      const d = i - center;
      const v = r.floor + (peak - r.floor) * Math.exp(-(d * d) / (2 * width * width));
      out.push(Dopa.util.round(Dopa.util.clamp(v, 0, 1), r.decimals));
    }
    return out;
  }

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
  singers.feeAt = function (popularity, buzz, tier, jitter) {
    const f = cfg().fee;
    const feeBase = f.base + f.perPopularity * (popularity - f.popularityFrom) + f.perBuzz * (buzz - f.buzzFrom);
    const feeRaw = feeBase * f.tierRate[tier] * (1 + jitter);
    return Dopa.util.round(clampRange(feeRaw, f.range), f.decimals);
  };

  // ギャラの相場を、個人差を引いて決める（drawFeeJitter → feeAt。乱数を1つ引く）。T-110〜T-151 と同じ引数・戻り。
  // 歌手の生成（createSinger）は個人差を残すために drawFeeJitter と feeAt を別々に呼ぶ（引く数と順は同じ）
  singers.feeOf = function (rng, popularity, buzz, tier) {
    return singers.feeAt(popularity, buzz, tier, singers.drawFeeJitter(rng));
  };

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

    // ギャラのぶれ（個人差）を1つ引いて残す（T-152。引く数と順は T-151 の feeOf と同じ）
    const feeJitter = singers.drawFeeJitter(rng);
    const fee = singers.feeAt(popularity, buzz, tier, feeJitter);

    const reach = makeReach(rng, g);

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
  singers.createRoster = function (rng, opts) {
    const c = cfg();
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

  // extra: { cast, team, farewellHint, dropped }（今年の出場者か・組・引退のほのめかし・今年降板したか（T-204。(v1)）。
  // 年の進行のエンジンが渡す。省けば false / null / false / false）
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
      cast: !!x.cast,
      team: x.team || null,
      dropped: !!x.dropped,
      tune: singers.tuneOf(s.id), // M4（T-401。(n1)）：曲の番号
    };
  };

  Dopa.singers = singers;
})(typeof globalThis !== 'undefined' ? globalThis : this);
