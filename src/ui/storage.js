// localStorage の読み書き（CLAUDE.md：必ず try/catch で包み、使えなくても遊べるようにする）。
// 中身は Dopa.save の形 { format: 2, best, run }（docs/api.md 8節）。最高記録（best）と、年の始めの続き（run。T-304、docs/api.md 8.1節）。
// 音と振動の設定（T-403）は別のキー dopautagassen.v1.prefs に { sound, vibe }（下の「音と振動の設定」）。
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

  // 読む。{ ok, value }：ok が false なのは、読もうとして例外が出たとき（localStorage がない・null は ok で value が null）
  function readRaw(key) {
    if (disabled) return { ok: false, value: null };
    try {
      return { ok: true, value: globalThis.localStorage ? globalThis.localStorage.getItem(key) : null };
    } catch (e) {
      return { ok: false, value: null };
    }
  }

  store.read = function (key) {
    return readRaw(key).value;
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

  // この起動の中で最後に読めた（か書けた）最高記録 { best }。一度も読めていなければ null（T-505。宿題 H-043 (5)）
  var known = null;

  // 保存を読む。壊れていても例外を投げない（Dopa.save.parse が broken で知らせる）
  store.load = function () {
    try {
      var r = readRaw(Dopa.config.storage.key);
      var p = Dopa.save.parse(r.value);
      if (r.ok) known = { best: p.best };
      return p;
    } catch (e) {
      return { best: null, run: null, broken: true };
    }
  };

  // 書く前に、前の最高記録を読む（T-505。宿題 H-043 (5)）。読もうとして例外が出たら（読めないのに書ける歪な localStorage）、
  // この起動の中で最後に読めた（書けた）最高記録を使う。一度も読めていなければ null（＝書かない。best: null で前の最高記録を消さない）
  function bestBeforeWrite() {
    var r = readRaw(Dopa.config.storage.key);
    if (!r.ok) return known;
    known = { best: Dopa.save.parse(r.value).best };
    return known;
  }
  // 最高記録と run を書く。書けたら、書いた最高記録を覚える
  function writeSave(best, run) {
    var ok = store.write(Dopa.config.storage.key, Dopa.save.serialize({ best: best, run: run }));
    if (ok) known = { best: best };
    return ok;
  }
  store.loadBest = function () {
    return store.load().best;
  };

  // （M2 からある道具。T-304 からは画面が使わない。最高記録を合わせて書き、run を null にする）
  store.saveBest = function (best) {
    if (!best || disabled) return false;
    try {
      var prev = bestBeforeWrite();
      if (!prev) return false;
      return writeSave(Dopa.save.mergeBest(prev.best, best), null);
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

  // run だけを書き直す（最高記録は読めた分を残す）。run が null なら続きを消す。書けたら true。
  // 前の最高記録が読めず、この起動の中で一度も読めていなければ書かない（false。T-505。宿題 H-043 (5)）
  store.saveRun = function (run) {
    if (disabled) return false;
    try {
      var prev = bestBeforeWrite();
      if (!prev) return false;
      return writeSave(prev.best, run || null);
    } catch (e) {
      return false;
    }
  };

  // 続きを消す（最高記録は残す）。壊れた続きで遊べなくなったときの守り（D-052 (1)）
  store.clearRun = function () {
    return store.saveRun(null);
  };

  // ending に着いたとき（gameOver）：今回の最高記録（Dopa.save.toBest。null でもよい）を前の最高記録と合わせ、run を null にして書く。
  // 前の最高記録が読めないときは saveRun と同じ（T-505）
  store.saveEnd = function (best) {
    if (disabled) return false;
    try {
      var prev = bestBeforeWrite();
      if (!prev) return false;
      return writeSave(Dopa.save.mergeBest(prev.best, best || null), null);
    } catch (e) {
      return false;
    }
  };

  // ---- 音と振動の設定（prefs。T-403。D-056 (1)(2)、企画書9節） ----
  // 最高記録と続きとは別のキー（config.storage.key ＋ '.prefs'）に { sound, vibe } を書く。Dopa.save の形は変えない。
  // 書くのは切りかえを押したときだけ（togglePref）。確認用の URL では読み書きしない（読むと初めの値）。
  var PREFS_SUFFIX = '.prefs';
  var PREFS_DEFAULT = { sound: true, vibe: true }; // 初めの値はどちらもオン（D-056 (2)。最初のタップまでは鳴らない）

  store.prefsKey = function () {
    return Dopa.config.storage.key + PREFS_SUFFIX;
  };
  // 読めない・ない・形が違うときは初めの値（項目ごと。true か false でなければ初めの値）
  store.loadPrefs = function () {
    var out = { sound: PREFS_DEFAULT.sound, vibe: PREFS_DEFAULT.vibe };
    try {
      var raw = store.read(store.prefsKey());
      var p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === 'object') {
        if (typeof p.sound === 'boolean') out.sound = p.sound;
        if (typeof p.vibe === 'boolean') out.vibe = p.vibe;
      }
    } catch (e) {
      /* 初めの値のまま */
    }
    return out;
  };
  store.savePrefs = function (p) {
    if (disabled || !p) return false;
    try {
      return store.write(store.prefsKey(), JSON.stringify({ sound: !!p.sound, vibe: !!p.vibe }));
    } catch (e) {
      return false;
    }
  };
  // 起動のとき（app.js の render）：保存の設定を ui.sound・ui.vibe に入れる
  store.applyPrefs = function () {
    var p = store.loadPrefs();
    if (ui.sound) ui.sound.set(p.sound);
    if (ui.vibe) ui.vibe.set(p.vibe);
    return p;
  };
  // 切りかえのボタン（data-sound・data-vibe。title、T-406 からは year も）：name は 'sound' か 'vibe'。切りかえて保存し、新しい値を返す
  store.togglePref = function (name) {
    var dev = name === 'sound' ? ui.sound : name === 'vibe' ? ui.vibe : null;
    if (!dev) throw new Error('ui.store.togglePref: 知らない設定です: ' + name);
    var on = dev.set(!dev.on());
    store.savePrefs({ sound: ui.sound ? ui.sound.on() : PREFS_DEFAULT.sound, vibe: ui.vibe ? ui.vibe.on() : PREFS_DEFAULT.vibe });
    return on;
  };

  ui.store = store;
})();
