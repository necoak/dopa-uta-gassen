'use strict';
// 静的チェックの禁止語が、使ってよい言葉を誤って捕まえないこと、
// 使ってはいけない言葉を取りこぼさないことを確かめる。
// 言葉の一覧と見本は tools/check-words.mjs（禁止語を足すときは、そこの見本も見直す）。

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..', '..');

function listWords() {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'tools', 'check.mjs'), '--list-words'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const groups = [];
  let current = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('## ')) {
      current = { group: line.slice(3).trim(), words: [] };
      groups.push(current);
    } else if (line.startsWith('  ') && current) {
      current.words.push(line.trim());
    }
  }
  return groups;
}

const GROUPS = listWords();
// 画面に出さない語のグループは dist だけに当てる別の検査なので、禁止語の照合からは分ける
const FORBIDDEN = GROUPS.filter((g) => !g.group.startsWith('画面に出さない語')).flatMap((g) => g.words);
const HIDDEN = GROUPS.filter((g) => g.group.startsWith('画面に出さない語')).flatMap((g) => g.words);

let examples = null;
async function EXAMPLES() {
  if (!examples) examples = (await import(pathToFileURL(path.join(ROOT, 'tools', 'check-words.mjs')).href)).EXAMPLES;
  return examples;
}

function hits(text) {
  const line = text.normalize('NFKC');
  return FORBIDDEN.filter((p) => new RegExp(p, 'iu').test(line));
}

test('禁止語の一覧が読め、シリーズ共通のグループがある', () => {
  assert.ok(FORBIDDEN.length > 0, '禁止語がない');
  assert.ok(GROUPS.some((g) => /シリーズ共通/.test(g.group)), 'シリーズ共通のグループがない');
  assert.equal(GROUPS.filter((g) => g.group.startsWith('画面に出さない語')).length, 1, '画面に出さない語のグループがちょうど1つでない');
});

test('企画書で使うと決めた言葉を誤って捕まえない', async () => {
  const { allowed } = await EXAMPLES();
  assert.ok(allowed.length > 0);
  for (const word of allowed) assert.deepStrictEqual(hits(word), [], `「${word}」が禁止語に当たっている`);
});

test('使ってはいけない言葉は取りこぼさない', async () => {
  const { banned } = await EXAMPLES();
  assert.ok(banned.length > 0);
  for (const word of banned) assert.notDeepStrictEqual(hits(word), [], `「${word}」が禁止語に当たらない`);
});

test('画面に出さない語：見本の語は当たり、画面で使う言い方は当たらない', async () => {
  const { hiddenBanned, hiddenAllowed } = await EXAMPLES();
  assert.equal(hiddenBanned.length > 0, HIDDEN.length > 0, '画面に出さない語を決めたら、当たるべき見本（hiddenBanned）も書く');
  if (!HIDDEN.length) return;
  const re = new RegExp(HIDDEN.join('|'), 'u');
  for (const word of hiddenBanned) assert.ok(re.test(word), `「${word}」が当たらない`);
  for (const word of hiddenAllowed) assert.ok(!re.test(word), `「${word}」が当たってしまう`);
});

// 宿題 H-004（T-202）：見本（EXAMPLES）に頼らず、語そのものを直接書いて固定する。見本から語を消しても、ここで気づく
test('H-004 (1) 画面に出さない語：臓器の名前が付いたがん、覚せい剤、躁うつ病の言い方も当たる。「頑張る」の書き方は当たらない', () => {
  const re = new RegExp(HIDDEN.join('|'), 'u');
  for (const w of ['大腸がん', '肝臓がん', '子宮がん', '卵巣がん', '膵臓がん', '前立腺がん', '食道がん', '直腸がん', '大腸ガン', '胃がん', '胃ガン', '乳がん', '喉頭がん', '覚せい剤', '覚醒剤', '躁うつ病', '躁鬱病', 'うつ病']) {
    assert.ok(re.test(w), `「${w}」が当たらない`);
  }
  for (const w of ['喉がんばる', '肝臓がんばる', '大腸ガンバ', '子宮がんばって', '体調不良', '喉の不調', '週刊誌の報道', '事務所とのトラブル']) {
    assert.ok(!re.test(w), `「${w}」が当たってしまう`);
  }
});

test('H-004 (3) 日テレ：「朝日テレビ」のような前に字が付く日常の言い方には当たらず、日テレそのものと、前後に字が付いた日テレは当たる', () => {
  for (const w of ['朝日テレビ', '昨日テレビで見た', '今日テレビをつけた', '毎日テレビを見る']) assert.deepStrictEqual(hits(w), [], `「${w}」が禁止語に当たっている`);
  for (const w of ['日テレ', '日テレ系', '日テレの番組', '【日テレ】', '在京局の日テレ', 'ＮＴＶ日テレ', '日本テレビ', 'テレビ朝日', 'テレ朝']) assert.notDeepStrictEqual(hits(w), [], `「${w}」が禁止語に当たらない`);
});

test('いまの成果物とソースが静的チェックに合格する', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build.mjs')], { cwd: ROOT, stdio: 'ignore' });
  const out = execFileSync(process.execPath, [path.join(ROOT, 'tools', 'check.mjs')], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /全\d+項目に合格/, out);
});
