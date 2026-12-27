'use strict';
// 年表の短い行が切れないかの見張り（持ち主：qa。T-610 の再検証2回目。T-804 で長い名前の行を、いまある行の型に直した）。
// 短い行は CSS で打ち切る（困りごとの行は打ち切らない）。node では画面の幅を測れないので、UI の短い形の関数（headline）を
// src/ui/screen-year.js から取り出して、履歴の文にかけ、次の2つを見る。実際の切れはブラウザで測る（docs/qa/log.md の T-610）。
//   (1) 短い形に、かっこが残らない（UI の決まり「かっこの中と2文目からを省く」。かっこが入れ子でも）
//   (2) 打ち切る行（困りごとでない、歌手の行でもない）の短い形が、幅320で3行に入る目安の字数まで
//       （1行は増減の額があると約12字、ないと約15字）

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./uta-driver.js');

const { Dopa, E } = D.load();
const cfg = Dopa.config;
const F = cfg.feedTexts;
const fill = (s, o) => Dopa.calendar.fill(s, o);
const LIMIT_WITH_DELTA = 36;
const LIMIT = 45;

const source = fs.readFileSync(path.join(__dirname, '../../src/ui/screen-year.js'), 'utf8');
const found = /function headline\(text\) \{[\s\S]*?\n  \}/.exec(source);
assert.ok(found, 'src/ui/screen-year.js に短い形の関数 headline(text) がない（名前を変えたら、この見張りも直す）');
const headline = new Function(`return (${found[0]});`)();

// いちばん長い名前を入れた行（通しプレイで出にくいもの：軽いトラブル・勢いと人気の上下・今年の空気のいちばん長い組み合わせ）
function worstRows() {
  const long = D.plain(cfg.singer.stars).map((s) => s.name).sort((a, b) => b.length - a.length)[0];
  const row = (kind, text, alert) => ({ kind, text, delta: null, alert });
  const trouble = Object.values(D.plain(cfg.trouble.texts)).map((t) => row('trouble', fill(t, { name: long, before: 99, after: 99 }), true));
  const momentum = cfg.momentumKinds.map((k) => row('singer', fill(k.text, { name: long, field: cfg.ambient.fieldLabels[k.field], before: 99, after: 99 }), false));
  const airs = [];
  for (let seed = 1; seed <= 200; seed += 1) airs.push(row('event', Dopa.plan.yearText(E.create({ seed })), false));
  return trouble.concat(momentum, airs, [
    row('event', fill(F.announce, { count: cfg.cast.perTeam * 2 }), false),
    ...Object.values(D.plain(F.winners)).map((w) => row('event', fill(F.show, { avg: '99.9', winner: w }), false)),
  ]);
}

// 通しプレイで出た主な話の行（同じ文は1つ）
function playedRows() {
  const rows = new Map();
  for (let seed = 1; seed <= 60; seed += 1) {
    D.playOne(E, {
      seed,
      yearCap: 4,
      maxSteps: 8000,
      onStep: ({ result }) => {
        for (const it of result.state.feed || []) if (it.major && it.kind !== 'month') rows.set(it.text, D.plain(it));
      },
    });
  }
  return [...rows.values()];
}

const rows = worstRows().concat(playedRows());

test('15.4 年表の短い形に、かっこが残らない（入れ子のかっこでも）', () => {
  const bad = rows.filter((r) => /[（）]/.test(headline(r.text))).map((r) => headline(r.text));
  assert.equal(bad.length, 0, `${bad.length}件：${bad.slice(0, 3).join(' ／ ')}`);
});

test('15.4 打ち切る行の短い形は、幅320で3行に入る長さ', () => {
  const bad = rows
    .filter((r) => !r.alert && r.kind !== 'singer')
    .map((r) => ({ s: headline(r.text), max: r.delta === null || r.delta === undefined ? LIMIT : LIMIT_WITH_DELTA }))
    .filter((x) => x.s.length > x.max);
  assert.equal(bad.length, 0, `${bad.length}件：${bad.slice(0, 3).map((x) => `${x.s.length}字「${x.s}」`).join(' ／ ')}`);
});
