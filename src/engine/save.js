'use strict';
// 保存の形（docs/api.md 8節）。Dopa.save。
// localStorage には触らない（読み書きは UI 側で try/catch に包む。CLAUDE.md）。
// 中身は { format: 2, best, run }（best は最高記録。run は遊んでいる途中のプレイで、作るのは M3＝D-004。M2 ではいつも null）。
// テンプレートの見本の形（format 1、records）と toRecord は、M2 の差し替えの回（T-201）で消した。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const save = {};

  const FORMAT = 2; // 保存データの形の版（docs/api.md 8節）。違う版は broken にする

  // ---------------------------------------------------------------------------
  // ドパ歌の最高記録（docs/api.md 8節、企画書9節「最高記録（在任年数・最高視聴率）」。T-109 で足した）
  // ---------------------------------------------------------------------------

  // 最高記録の数の項目（Best = { years, bestRating, rivalWins, legendCount, mode }）
  const BEST_NUMBERS = ['years', 'bestRating', 'rivalWins', 'legendCount'];

  function isBest(b) {
    return !!b && typeof b === 'object' && BEST_NUMBERS.every((k) => typeof b[k] === 'number' && Number.isFinite(b[k]));
  }

  // 終わった state（phase ending。ドパ歌の state＝game が 'uta'）→ 最高記録の1件。ending でなければ null
  save.toBest = function (state) {
    if (!state || state.game !== 'uta' || state.phase !== 'ending' || !state.ending || !Dopa.result) return null;
    const s = Dopa.result.summary(state);
    return { years: s.years, bestRating: s.bestRating, rivalWins: s.rivalWins, legendCount: s.legendCount, mode: state.mode };
  };

  // 前の最高記録と今回の記録を合わせる（渡したものは書き換えない）。在任年数と最高視聴率を、それぞれ大きいほうで残す。
  // 他局に勝った年の数・伝説の名演の数も、それぞれ大きいほう（docs/api.md 8節に書いていない項目。報告に書いた仮の決まり）。
  // mode は今回の記録のもの。片方が読めない（null・形が違う）ときは、もう片方を写して返す。両方なければ null
  save.mergeBest = function (prev, best) {
    const a = isBest(prev) ? prev : null;
    const b = isBest(best) ? best : null;
    if (!a && !b) return null;
    if (!a) return Object.assign({}, b);
    if (!b) return Object.assign({}, a);
    const out = { mode: b.mode !== undefined ? b.mode : a.mode };
    for (const k of BEST_NUMBERS) out[k] = Math.max(a[k], b[k]);
    return { years: out.years, bestRating: out.bestRating, rivalWins: out.rivalWins, legendCount: out.legendCount, mode: out.mode };
  };

  // ---------------------------------------------------------------------------
  // 文字列にする・読む（docs/api.md 8節。T-201 で見本の形から { format: 2, best, run } に変えた）
  // ---------------------------------------------------------------------------

  // 最高記録を、決まったキーだけの素のオブジェクトにする（読めなければ null）
  function cleanBest(b) {
    if (!isBest(b)) return null;
    const out = { years: b.years, bestRating: b.bestRating, rivalWins: b.rivalWins, legendCount: b.legendCount };
    if (b.mode !== undefined) out.mode = b.mode;
    return out;
  }

  // 途中のプレイ（Run＝年の始めの state。M3）として持てる形か。ここでは「配列でないオブジェクト」だけを見る（中身は M3 の resume が見る）
  function isRunShape(r) {
    return !!r && typeof r === 'object' && !Array.isArray(r);
  }

  // { best, run } → 文字列。キーは format・best・run だけ。best が読めない形なら null、run はオブジェクトでなければ null
  save.serialize = function (data) {
    const d = data && typeof data === 'object' ? data : {};
    return JSON.stringify({ format: FORMAT, best: cleanBest(d.best), run: isRunShape(d.run) ? d.run : null });
  };

  // 文字列 → { best, run, broken }。壊れていても例外を投げない。読めた分を返し、broken で知らせる。
  //   null・undefined（まだ何も保存していない）は { best: null, run: null, broken: false }
  //   空文字・JSON でない・オブジェクトでない・format が 2 でない（見本の format 1 も）→ best・run とも null で broken
  //   format 2 で、best か run の片方だけが読めない（best の4つの数のどれかが有限の数でない、run がオブジェクトでない、キーがない）
  //   → 読めたほうを返し、読めないほうは null で broken
  save.parse = function (text) {
    const none = { best: null, run: null, broken: false };
    if (text === null || text === undefined) return none;
    const broken = { best: null, run: null, broken: true };
    if (typeof text !== 'string' || text === '') return broken;
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return broken;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.format !== FORMAT) return broken;
    let bad = false;
    let best = null;
    if (!('best' in data)) bad = true;
    else if (data.best !== null) {
      best = cleanBest(data.best);
      if (!best) bad = true;
    }
    let run = null;
    if (!('run' in data)) bad = true;
    else if (data.run !== null) {
      if (isRunShape(data.run)) run = data.run;
      else bad = true;
    }
    return { best, run, broken: bad };
  };

  Dopa.save = save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
