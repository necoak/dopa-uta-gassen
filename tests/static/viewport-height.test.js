// T-820（D-136）：上下の帯（safe area）のある端末で、下のボタンが画面の外へ出る不具合の見張り。持ち主：qa。
// #app が帯の分を余白に足すので、画面の高さは --view-h（src/styles/base.css）と ui.viewBox() を通す。
// 画面の段（tools/shot.mjs の帯のある大きさ）でも見つかるが、書いた時点で落とす。

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', '..', 'src');

function files(dir, ext) {
  return fs.readdirSync(path.join(SRC, dir)).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f));
}
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
// コメントは外す（行番号は保つ）。JS の行コメントは行頭のものだけ（文字列の中の // を壊さない）
const blank = (s) => s.replace(/[^\n]/g, ' ');
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, blank).replace(/^\s*\/\/.*$/gm, blank);

const CSS = files('styles', '.css');
const UI = files('ui', '.js');

function lines(f, re) {
  return code(f).split('\n').map((text, i) => ({ text: text.trim(), at: `src/${f}:${i + 1}` })).filter((l) => re.test(l.text));
}
const show = (list) => list.map((l) => `${l.at} ${l.text}`);

const VH = /(?<![\w-])(\d*\.)?\d+(d|s|l)?v(h|b|min|max)\b/;

test('T-820：画面の高さの単位（vh・dvh など）を使うのは base.css だけ（ほかは var(--view-h)）', () => {
  const bad = [...CSS.filter((f) => !f.endsWith('base.css')), ...UI, 'index.html'].flatMap((f) => lines(f, VH));
  assert.deepEqual(show(bad), []);
});

test('T-820：base.css の vh は、--view-h と #app の min-height だけ', () => {
  const bad = lines('styles/base.css', VH).filter((l) => !/^(--view-h|min-height):/.test(l.text) && !/^@supports/.test(l.text));
  assert.deepEqual(show(bad), []);
});

test('T-820：--view-h は上下の帯を引き、#app は帯の分を余白に足す', () => {
  const css = code('styles/base.css');
  const views = css.match(/--view-h:[^;]+;/g) || [];
  assert.equal(views.length, 2, '--view-h は 100vh 版と 100dvh 版の2つ');
  for (const v of views) {
    assert.match(v, /-\s*env\(safe-area-inset-top/);
    assert.match(v, /-\s*env\(safe-area-inset-bottom/);
  }
  assert.match(css, /#app\s*\{[^}]*padding:[^;]*env\(safe-area-inset-top[^;]*env\(safe-area-inset-bottom/);
});

test('T-820：高さの @media（と matchMedia）を書かない（@media は帯を引かない。html の h-le-・h-ge- を使う）', () => {
  const bad = [
    ...CSS.flatMap((f) => lines(f, /@media[^{]*(\(\s*|-)height\b|@media[^{]*\borientation\b/)),
    ...UI.flatMap((f) => lines(f, /matchMedia\([^)]*height/)),
  ];
  assert.deepEqual(show(bad), []);
});

test('T-820：viewport-fit=cover を書かない', () => {
  const bad = ['index.html', ...CSS, ...UI].flatMap((f) => lines(f, /viewport-fit\s*=\s*cover/));
  assert.deepEqual(show(bad), []);
});

test('T-820：CSS の h-le-・h-ge- の境目は、app.js の LOW・TALL にある（ないと効かないまま気づかない）', () => {
  const app = code('ui/app.js');
  const list = (name) => {
    const m = app.match(new RegExp(`var ${name} = \\[([^\\]]*)\\]`));
    assert.ok(m, `app.js に ${name} がない`);
    return m[1].split(',').map((s) => Number(s.trim()));
  };
  const known = { le: list('LOW'), ge: list('TALL') };
  const used = CSS.flatMap((f) => [...code(f).matchAll(/\.h-(le|ge)-(\d+)/g)].map((m) => ({ f, kind: m[1], n: Number(m[2]) })));
  assert.ok(used.length > 0);
  assert.deepEqual(used.filter((u) => !known[u.kind].includes(u.n)).map((u) => `src/${u.f} .h-${u.kind}-${u.n}`), []);
});

test('T-820：src/ui で innerHeight を読むのは app.js の viewBox だけ（自己テストは除く）', () => {
  const bad = UI.filter((f) => !/selftest/.test(f)).flatMap((f) => lines(f, /\binnerHeight\b/)).filter((l) => !(l.at.startsWith('src/ui/app.js:') && /^var h = Number\(globalThis\.innerHeight\)/.test(l.text)));
  assert.deepEqual(show(bad), []);
});
