// localStorage の読み書き（CLAUDE.md：必ず try/catch で包み、使えなくても遊べるようにする）。
// 中身は Dopa.save の形 { format: 2, best, run }（docs/api.md 8節）。M2 では最高記録（best）だけを書き、run は書かない（M3）。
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

  // プレイが終わったら（finish）、今回の最高記録を前の最高記録と合わせて書く（Dopa.save.mergeBest）
  store.saveBest = function (best) {
    if (!best || disabled) return false;
    try {
      var merged = Dopa.save.mergeBest(store.loadBest(), best);
      return store.write(Dopa.config.storage.key, Dopa.save.serialize({ best: merged, run: null }));
    } catch (e) {
      return false;
    }
  };

  ui.store = store;
})();
