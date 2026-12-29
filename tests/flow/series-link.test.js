'use strict';
// タイトルの「シリーズの入口への1行」（T-823 の完了条件3。シリーズの G-10。持ち主：qa）。
//
// 見本 title:series-link・title:moved と、その自己テスト・基準画像は、場所の見分けを**上書き**して出している。
// 公開先で実際に通る道（起動 → location.hostname を読む → タイトルを描く）は、それだけでは確かめられない。
// ここでは UI を vm に読み、作り物の DOM と location で本当に起動して、ホスト名ごとに出るものを見る。期待は依頼の文（G-10）から書く。
// - *.pages.dev：リンク「ドパシリーズのほかのゲーム」href="../"
// - *.github.io：リンクにしない文
// - それ以外（ファイル・手元のサーバー・似た名前）：何も出さない

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { engineFiles, ROOT } = require('../helpers/engine.js');

const UI_DIR = path.join(ROOT, 'src', 'ui');
const UI_FILES = JSON.parse(fs.readFileSync(path.join(UI_DIR, 'order.json'), 'utf8')).filter((f) => !f.startsWith('selftest'));

const LINK_TEXT = 'ドパシリーズのほかのゲーム';
const MOVED_TEXT = '新しい場所で遊べます：dopa-games.pages.dev（ここで遊んだ名鑑は引き継がれません）';

class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.own = '';
    this.className = '';
    this.listeners = {};
    this.style = {};
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
  }
  set textContent(v) { this.own = String(v); this.children = []; }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(type, f) { (this.listeners[type] = this.listeners[type] || []).push(f); }
  all() { return this.children.flatMap((c) => (c instanceof FakeNode ? [c, ...c.all()] : [])); }
}

// ホスト名を決めて、本物の起動（DOMContentLoaded）を通してタイトルを描く
function boot(hostname) {
  const app = new FakeNode('div');
  const handlers = {};
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    URLSearchParams,
    location: { hostname, search: '' },
    navigator: {},
    innerHeight: 844,
    performance: { now: () => 0 },
    setTimeout: () => 0,
    clearTimeout() {},
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ paddingTop: '0px', paddingBottom: '0px' }),
    addEventListener() {},
    document: {
      readyState: 'loading',
      createElement: (t) => new FakeNode(t),
      createTextNode: (t) => ({ textContent: String(t) }),
      getElementById: (id) => (id === 'app' ? app : null),
      querySelector: () => null,
      querySelectorAll: () => [],
      documentElement: new FakeNode('html'),
      addEventListener: (type, f) => { (handlers[type] = handlers[type] || []).push(f); },
    },
  };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  for (const f of [...engineFiles(), ...UI_FILES.map((x) => path.join(UI_DIR, x))]) {
    vm.runInContext(fs.readFileSync(f, 'utf8'), context, { filename: path.relative(ROOT, f) });
  }
  handlers.DOMContentLoaded.forEach((f) => f());
  const nodes = app.all();
  const screen = nodes.find((n) => /(^| )screen title( |$)/.test(n.className));
  assert.ok(screen, `${hostname}: タイトルが描けていない`);
  const primary = nodes.filter((n) => 'data-primary' in n.attrs);
  assert.equal(primary.length, 1, `${hostname}: 主ボタンが1つでない`);
  assert.equal(primary[0].textContent, 'はじめる');
  return { screen, nodes, lines: nodes.filter((n) => 'data-series' in n.attrs), links: nodes.filter((n) => n.tag === 'a') };
}

test('*.pages.dev で起動すると、入口へのリンク（href="../"）が1つ出る。主ボタンではなく、主ボタンより前にある', () => {
  for (const host of ['dopa-games.pages.dev', '1a2b3c4d.dopa-games.pages.dev']) {
    const { screen, nodes, lines, links } = boot(host);
    assert.equal(lines.length, 1, host);
    assert.equal(links.length, 1, host);
    assert.equal(links[0].attrs.href, '../', host);
    assert.equal(links[0].textContent, LINK_TEXT, host);
    assert.ok(!('data-primary' in links[0].attrs) && !/primary/.test(links[0].className), 'リンクが主ボタンの形になっている');
    const at = (n) => nodes.indexOf(n);
    assert.ok(at(links[0]) < at(nodes.find((n) => 'data-primary' in n.attrs)), 'リンクが主ボタンより後ろにある');
    assert.match(screen.className, /with-series/);
  }
});

test('*.github.io で起動すると、引っ越しの案内の文が出る。リンクでもボタンでもない', () => {
  for (const host of ['necoak.github.io', 'someone-else.github.io']) {
    const { lines, links } = boot(host);
    assert.equal(lines.length, 1, host);
    assert.equal(links.length, 0, host);
    assert.equal(lines[0].textContent, MOVED_TEXT, host);
    for (const n of [lines[0], ...lines[0].all()]) {
      assert.ok(!['a', 'button'].includes(n.tag) && !n.attrs.href && !n.listeners.click, '案内が押せる形になっている');
    }
  }
});

test('それ以外（ファイル・手元のサーバー・公開先に似た名前）では、何も出さない', () => {
  const hosts = ['', 'localhost', '127.0.0.1', 'example.com', 'evilpages.dev', 'pages.dev', 'dopa-games.pages.dev.example.com', 'dopa-games-pages.dev', 'evilgithub.io', 'github.io', 'necoak.github.io.example.com'];
  for (const host of hosts) {
    const { screen, lines, links } = boot(host);
    assert.equal(lines.length, 0, `「${host}」で1行が出ている`);
    assert.equal(links.length, 0, `「${host}」でリンクが出ている`);
    assert.doesNotMatch(screen.className, /with-series/, host);
  }
});
