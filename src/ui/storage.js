// localStorage の読み書き（CLAUDE.md：必ず try/catch で包み、使えなくても遊べるようにする）。
// 中身は Dopa.save の形 { format: 2, best, run }（docs/api.md 8節）。最高記録（best）と、年の始めの続き（run。T-304、docs/api.md 8.1節）。
// 書く時点（T-304）：新しいゲームを作ったときと nextYear のあと（yearStarted）に saveRun、ending に着いたとき（gameOver）に saveEnd。
// どの道具も例外を投げない。書けなくても（localStorage がない・例外・満杯）false を返すだけで、遊び続けられる。
// ?seed・?screen・?preset・?selftest で開いたときは、本物の保存を読み書きしない（docs/api.md 9節「URL の引数」）。
(function () {
  'use strict';
  var Dopa = (globalThis.Dopa = globalThis.Dopa || {});
  var ui = (Dopa.ui = Dopa.ui || {});

  var store = {};
  var disabled = false; // 確認用の URL で開いたとき

  store.disable = function () {
    disabled = true;
  };
  store.enabled = function () {
    return !disabled;
  };

  store.read = function (key) {
    if (disabled) return null;
    try {
      return globalThis.localStorage ? globalThis.localStorage.getItem(key) : null;
    } catch (e) {
      return null;
    }
  };

  store.write = function (key, value) {
    if (disabled) return false;
    try {
      if (!globalThis.localStorage) return false;
      globalThis.localStorage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  };

  // 保存を読む。壊れていても例外を投げない（Dopa.save.parse が broken で知らせる）
  store.load = function () {
    try {
      return Dopa.save.parse(store.read(Dopa.config.storage.key));
    } catch (e) {
      return { best: null, run: null, broken: true };
    }
  };
  store.loadBest = function () {
    return store.load().best;
  };

  // （M2 からある道具。T-304 からは画面が使わない。最高記録を合わせて書き、run を null にする）
  store.saveBest = function (best) {
    if (!best || disabled) return false;
    try {
      var merged = Dopa.save.mergeBest(store.loadBest(), best);
      return store.write(Dopa.config.storage.key, Dopa.save.serialize({ best: merged, run: null }));
    } catch (e) {
      return false;
    }
  };

  // ---- 続き（run。T-304） ----

  // 保存の run を Dopa.save.resume した state を返す（読めない・ない・古い形・保存しない起動なら null）
  store.loadRun = function () {
    if (disabled) return null;
    try {
      var run = store.load().run;
      return run ? Dopa.save.resume(run) || null : null;
    } catch (e) {
      return null;
    }
  };

  // run だけを書き直す（最高記録は読めた分を残す）。run が null なら続きを消す。書けたら true
  store.saveRun = function (run) {
    if (disabled) return false;
    try {
      return store.write(Dopa.config.storage.key, Dopa.save.serialize({ best: store.loadBest(), run: run || null }));
    } catch (e) {
      return false;
    }
  };

  // 続きを消す（最高記録は残す）。壊れた続きで遊べなくなったときの守り（D-052 (1)）
  store.clearRun = function () {
    return store.saveRun(null);
  };

  // ending に着いたとき（gameOver）：今回の最高記録（Dopa.save.toBest。null でもよい）を前の最高記録と合わせ、run を null にして書く
  store.saveEnd = function (best) {
    if (disabled) return false;
    try {
      var merged = Dopa.save.mergeBest(store.loadBest(), best || null);
      return store.write(Dopa.config.storage.key, Dopa.save.serialize({ best: merged, run: null }));
    } catch (e) {
      return false;
    }
  };

  ui.store = store;
})();
