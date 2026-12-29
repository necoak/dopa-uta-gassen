'use strict';
// 保存の通しテストの道具（持ち主：qa。T-305）。テストではない（名前が `.test.js` で終わらないので、`tests/index.js` は読まない）。
// save-broken.test.js と save-storage.test.js が使う。
//
// - ui の保存の道具（src/ui/storage.js）を、エンジンと同じ vm の中に読む（loadStore）。localStorage は作って渡す（makeStorage）
// - ui の入口（src/ui/app.js の ui.startGame・ui.resumeGame・ui.act・ui.abandon）も、DOM の代わりの最小の document と一緒に読める（loadApp）。
//   画面（screen-*.js）は読まない。title の画面だけ、「出した」と数えるだけの見本を差し込む（app.js の show が呼ぶので）
// - 本物の保存の文字列（本物の通しプレイの年の始めの run）を作る（yearStarts・realSaves）

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const D = require('./uta-driver.js');
const { engineFiles, ROOT } = require('../helpers/engine.js');

const UI_DIR = path.join(ROOT, 'src', 'ui');
const KEY_LITERAL = 'dopautagassen.v1'; // 企画書9節・docs/api.md 8節のキー（config から読まず、決まりの文字をそのまま書く）

function newContext(extra) {
  const sandbox = Object.assign({ console: { log() {}, warn() {}, error() {} } }, extra || {});
  sandbox.globalThis = sandbox;
  return { sandbox, context: vm.createContext(sandbox) };
}

function runFiles(context, files) {
  for (const file of files) vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.relative(ROOT, file) });
}

// エンジン + src/ui/storage.js。storage は makeStorage の戻り（'none' なら localStorage を定義しない）
function loadStore(storage) {
  const extra = {};
  if (storage && storage.install) storage.install(extra);
  const { sandbox, context } = newContext(extra);
  runFiles(context, [...engineFiles(), path.join(UI_DIR, 'storage.js')]);
  const Dopa = sandbox.Dopa;
  return { Dopa, E: Dopa.engine, store: Dopa.ui.store, sandbox };
}

// エンジン + testapi.js + storage.js + app.js + air.js（DOM は最小の作り物）。画面は title の作り物だけ。
// air.js（T-726）：app.js の ui.act が本番に入るときに ui.yearEffects（air.js）を呼ぶので、一緒に読む。
// 戻り：{ Dopa, E, ui, store, shown }（shown：ui が show した画面の名前の並び）
function loadApp(storage) {
  const root = {
    textContent: '',
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
  };
  const documentStub = {
    readyState: 'loading', // 起動（render）は走らせない
    addEventListener() {},
    getElementById: (id) => (id === 'app' ? root : null),
    documentElement: { setAttribute() {} },
  };
  const extra = { document: documentStub, URLSearchParams };
  if (storage && storage.install) storage.install(extra);
  const { sandbox, context } = newContext(extra);
  runFiles(context, [...engineFiles(), ...['testapi.js', 'storage.js', 'app.js', 'air.js'].map((f) => path.join(UI_DIR, f))]);
  const Dopa = sandbox.Dopa;
  const shown = [];
  Dopa.ui.defineScreen('title', { render() { shown.push('title'); } });
  return { Dopa, E: Dopa.engine, ui: Dopa.ui, store: Dopa.ui.store, shown, sandbox };
}

// ---- localStorage の作り物 ----
// kind：
//   'normal'      ふつう（Map で作る。calls に呼んだ回数、data に中身。fail.reads・fail.writes を true にすると、途中から読めない・書けなくなる）
//   'none'        localStorage がない（globalThis に定義しない）
//   'null'        localStorage が null
//   'throwAll'    getItem・setItem・removeItem が例外を投げる
//   'full'        setItem だけ例外（QuotaExceeded。読める）
//   'getterThrows' localStorage に触るだけで例外（プライベートブラウズなどで起きる SecurityError の形）
// init：{ key: 文字列 } を最初から入れておく（normal・full のとき）
function makeStorage(kind, init) {
  const data = new Map(Object.entries(init || {}));
  const calls = { get: 0, set: 0, remove: 0 };
  const fail = { reads: false, writes: false };
  const boom = () => { throw new Error('localStorage が使えません'); };
  const api = {
    getItem(k) { calls.get += 1; if (fail.reads) boom(); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { calls.set += 1; if (fail.writes) boom(); data.set(k, String(v)); },
    removeItem(k) { calls.remove += 1; data.delete(k); },
  };
  const full = () => { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; throw e; };
  const make = {
    normal: () => api,
    full: () => ({ getItem: api.getItem, setItem: full, removeItem: api.removeItem }),
    throwAll: () => ({ getItem: boom, setItem: boom, removeItem: boom }),
  };
  return {
    kind, data, calls, fail,
    install(sandbox) {
      if (kind === 'none') return;
      if (kind === 'null') { sandbox.localStorage = null; return; }
      if (kind === 'getterThrows') { Object.defineProperty(sandbox, 'localStorage', { get: boom, configurable: true }); return; }
      sandbox.localStorage = make[kind]();
    },
  };
}

// ---- 本物の保存 ----
// seed を、ランダムな操作で ending まで遊ばせ、年の始めの state（create のすぐあとと nextYear のあと）を集める。
// 戻り：{ starts: [JSON で往復した state の写し…], final: ending の state }
function yearStarts(E, Dopa, seed, opts) {
  const starts = [];
  const o = opts || {};
  const first = E.create({ seed });
  if (Dopa.save.toRun(first)) starts.push(JSON.parse(JSON.stringify(first)));
  let state = first;
  const rnd = D.mulberry32(seed * 7 + 1);
  let steps = 0;
  for (;;) {
    const actions = E.actions(state);
    if (!actions.length) break;
    steps += 1;
    if (steps > D.STEP_CAP_LONG) throw new Error(`終わらない（seed ${seed}）`);
    const a = o.chooser ? o.chooser(state, actions, rnd) : D.pickAction(actions, rnd);
    state = E.apply(state, a).state;
    if (Dopa.save.toRun(state)) starts.push(JSON.parse(JSON.stringify(state)));
  }
  return { starts, final: state };
}

module.exports = { UI_DIR, KEY_LITERAL, loadStore, loadApp, makeStorage, yearStarts };
