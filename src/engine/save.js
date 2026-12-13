'use strict';
// 保存の形（docs/api.md 8節）。Dopa.save。
// localStorage には触らない（読み書きは UI 側で try/catch に包む。CLAUDE.md）。
// テンプレートの見本：クリアした選手だけを名鑑に残す。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const save = {};

  const FORMAT = 1; // 保存データの形の版。読めない版は broken にする

  // 終わった state → 名鑑に入れる1件。保存しないなら null
  save.toRecord = function (state) {
    if (!state || state.phase !== 'result' || !state.cleared) return null;
    const view = Dopa.engine.view(state);
    return {
      id: 's' + state.seed.toString(36) + '-' + state.turn,
      name: state.name,
      mode: state.mode,
      total: view.total,
      totalRank: view.totalRank,
      abilities: Object.assign({}, state.abilities),
    };
  };

  save.serialize = function (records) {
    const max = Dopa.config.storage.maxRecords;
    const list = (records || []).slice(-max);
    return JSON.stringify({ format: FORMAT, records: list });
  };

  // 壊れていても例外を投げない。読めた分だけを返し、broken で知らせる
  save.parse = function (text) {
    if (text === null || text === undefined || text === '') return { records: [], broken: false };
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { records: [], broken: true };
    }
    if (!data || data.format !== FORMAT || !Array.isArray(data.records)) return { records: [], broken: true };
    const records = data.records.filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.total === 'number');
    return { records, broken: records.length !== data.records.length };
  };

  // ---------------------------------------------------------------------------
  // ドパ歌の最高記録（docs/api.md 8節、企画書9節「最高記録（在任年数・最高視聴率）」。T-109 で足した。
  // M1 では足すだけで、見本の toRecord・serialize・parse はそのまま（差し替えの回で { format: 2, best, run } に変える）
  // ---------------------------------------------------------------------------

  // 最高記録の数の項目（Best = { years, bestRating, rivalWins, legendCount, mode }）
  const BEST_NUMBERS = ['years', 'bestRating', 'rivalWins', 'legendCount'];

  function isBest(b) {
    return !!b && typeof b === 'object' && BEST_NUMBERS.every((k) => typeof b[k] === 'number' && Number.isFinite(b[k]));
  }

  // 終わった state（phase ending。Dopa.uta の state）→ 最高記録の1件。ending でなければ null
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

  Dopa.save = save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
