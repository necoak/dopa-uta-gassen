'use strict';
// 抽選で作る言葉の禁止語テスト（持ち主：qa。T-111。docs/backlog.md「T-111 の完了条件」3、企画書10節「権利」）。
// 歌手の名前（多数のシード、何年も回してデビューした歌手を含む）、相性の理由、履歴の文、イベントの見出しなど、
// ゲームが抽選で組み立てて画面に出す文字列が、tools/check-words.mjs の禁止語（FORBIDDEN）と画面に出さない語（HIDDEN）に当たらないことを確かめる。
// 当て方は tools/check.mjs と同じ：NFKC に正規化した1行に、FORBIDDEN は大文字小文字を区別せず、HIDDEN はそのまま当てる。
// （src/ に書いた固定の文は tools/check.mjs が見る。ここは、組み合わせて作った文と、生成した名前の全部を見る）

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const D = require('./uta-driver.js');

const WORDS_URL = pathToFileURL(path.join(__dirname, '..', '..', 'tools', 'check-words.mjs')).href;

let detector = null;
async function getDetector() {
  if (detector) return detector;
  const { FORBIDDEN, HIDDEN, EXAMPLES } = await import(WORDS_URL);
  const forbidden = FORBIDDEN.flatMap((g) => g.words.map((w) => ({ group: g.group, re: new RegExp(w.pattern, 'iu') })));
  const hidden = HIDDEN.words.length ? new RegExp(HIDDEN.words.join('|'), 'u') : null;
  detector = {
    EXAMPLES,
    scan(text) {
      const out = [];
      for (const line of String(text).split('\n')) {
        const n = line.normalize('NFKC');
        for (const f of forbidden) { const m = f.re.exec(n); if (m) out.push(`「${m[0]}」（${f.group}）：${line}`); }
        if (hidden) { const m = hidden.exec(n); if (m) out.push(`「${m[0]}」（画面に出さない語）：${line}`); }
      }
      return out;
    },
  };
  return detector;
}

test('検出器の確かめ：見本の禁止語は当たり、見本の許す言葉は当たらない（このテストの当て方が tools/check.mjs と同じ向きに効く）', async () => {
  const det = await getDetector();
  for (const w of det.EXAMPLES.banned) assert.ok(det.scan(w).length > 0, `禁止語が当たらない：${w}`);
  for (const w of det.EXAMPLES.hiddenBanned) assert.ok(det.scan(w).length > 0, `画面に出さない語が当たらない：${w}`);
  for (const w of det.EXAMPLES.allowed.concat(det.EXAMPLES.hiddenAllowed)) assert.deepEqual(det.scan(w), [], `当たってはいけない：${w}`);
});

test('歌手の名前・経歴・相性の理由：多数のシードで作った顔ぶれが、禁止語にも画面に出さない語にも当たらない', async () => {
  const det = await getDetector();
  const { E } = D.load();
  const names = new Set();
  const bad = [];
  for (let seed = 1; seed <= 600; seed += 1) {
    const v = E.view(E.create({ seed }));
    for (const s of v.singers) {
      names.add(s.name);
      for (const text of [s.name, s.genreLabel, s.tierLabel, s.reachLabel, s.blurb].concat(s.ability ? [s.ability.label, s.ability.text] : [], s.relations.map((r) => r.label))) {
        for (const hit of det.scan(text)) bad.push(`seed ${seed}：${hit}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
  // 企画書15.2a・17.7：名物歌手16組は毎回同じ名前。1年目のほかの歌手（約50人の残り）は抽選で、シードで名前が変わる
  const stars = E.view(E.create({ seed: 1 })).singers.filter((x) => x.star).map((x) => x.name);
  assert.equal(stars.length, 16);
  assert.ok(stars.every((n) => names.has(n)));
  assert.ok(names.size > 1000, `名前の種類 ${names.size}（600シードの抽選の歌手）`);
});

test('企画書17.7 のポジション8つの名前と説明、能力8つの名前と文：禁止語にも画面に出さない語にも当たらず、埋め残し（{…}）がない', async () => {
  const det = await getDetector();
  const { Dopa } = D.load();
  const positions = Dopa.lineup.positionViews();
  assert.equal(positions.length, 8);
  const texts = positions.flatMap((p) => [p.label, p.note, p.text, p.good, p.bad].filter(Boolean));
  for (const a of Dopa.config.gacha.abilities) {
    const v = Dopa.singers.abilityView({ star: null, appearances: 1, ability: a.key });
    texts.push(v.label, v.text);
  }
  assert.ok(texts.length >= 40, `${texts.length}`);
  for (const t of texts) {
    assert.deepEqual(det.scan(t), [], t);
    assert.ok(!/[{}]|null|undefined/.test(t), t);
  }
});

test('名物歌手の紹介の一文と、途中でデビューする新人の名前（抽選）：禁止語にも画面に出さない語にも当たらず、新人の名前は抽選で十分に散っている（企画書15.2a）', async () => {
  const det = await getDetector();
  const { Dopa, E } = D.load();
  Dopa.config.producer.targetStart = 12; // 更迭されずに何年も続ける足場（新人を多く出すため）
  const bad = [];
  // 名物歌手の紹介の一文（固定の文）
  for (const st of Dopa.config.singer.stars) for (const hit of det.scan(st.blurb)) bad.push(`名物歌手 ${st.name} の紹介の一文：${hit}`);
  // デビューした新人の名前：seed 1〜40 の1〜5年目。名物歌手の名前は固定の16、新人の名前は抽選
  const debutNames = new Set();
  let debuts = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const rnd = D.mulberry32(seed * 7 + 1);
    let state = E.create({ seed });
    for (let steps = 0; ; steps += 1) {
      assert.ok(steps <= D.STEP_CAP_LONG, `終わらない（seed ${seed}）`);
      const actions = E.actions(state);
      if (!actions.length) break;
      const r = E.apply(state, D.pickAction(actions, rnd, { forward: 10, retire: 0, other: 1 }));
      if (r.events.some((e) => e.type === 'yearStarted' && e.year > 5)) break;
      state = r.state;
      for (const e of r.events) {
        if (e.type !== 'debuted') continue;
        for (const id of e.singerIds) {
          const s = state.singers.find((x) => x.id === id);
          debuts += 1;
          debutNames.add(s.name);
          for (const hit of det.scan(s.name)) bad.push(`seed ${seed}：デビューの名前 ${hit}`);
        }
      }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(debuts >= 150, `デビューした新人 ${debuts}`);
  assert.ok(debutNames.size > debuts * 0.7, `新人の名前の種類 ${debutNames.size}／${debuts}（抽選で十分に散っている）`);
});

test('デビューした歌手の名前と、何年も続けた遊びの履歴・見出し・画面の文字列：禁止語にも画面に出さない語にも当たらない', async () => {
  const det = await getDetector();
  const bad = [];
  const seen = new Set();
  let debuted = 0;
  let feedLines = 0;
  let strings = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const { Dopa, E } = D.load();
    Dopa.config.producer.targetStart = 12; // 更迭されずに何年も続ける足場（言葉を多く出すため）
    const names0 = new Set(E.view(E.create({ seed })).singers.map((s) => s.name));
    const out = D.playOne(E, {
      seed,
      yearCap: 10,
      maxSteps: D.STEP_CAP_LONG, // 長く続ける回（実測の最長 2175 歩）。理由は uta-driver.js
      weights: { retire: 0 },
      onStep({ before, result }) {
        const after = result.state;
        for (const e of result.events) {
          if (e.type === 'debuted') debuted += e.singerIds.length;
          if (e.type === 'fed') for (const it of e.items) { feedLines += 1; for (const hit of det.scan(it.text)) bad.push(`seed ${seed}：履歴「${it.text}」${hit}`); }
          if (e.type === 'eventClosed' && e.summary) for (const hit of det.scan(e.summary)) bad.push(`seed ${seed}：まとめ「${e.summary}」${hit}`);
        }
        // 局面が変わったときの view の文字列を全部（画面に出す言葉。ラベル・見出し・理由・名前）
        if (after.phase !== before.phase || after.phase === 'ending') {
          const v = E.view(after);
          for (const text of D.collectStrings(v, [])) {
            if (seen.has(text)) continue;
            seen.add(text);
            strings += 1;
            for (const hit of det.scan(text)) bad.push(`seed ${seed}：${after.phase} の画面の文字列 ${hit}`);
          }
          for (const s of v.singers) if (!names0.has(s.name)) { names0.add(s.name); for (const hit of det.scan(s.name)) bad.push(`seed ${seed}：デビューの名前 ${hit}`); }
        }
      },
    });
    assert.equal(out.state.phase, 'ending');
  }
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(debuted >= 100, `デビューした歌手 ${debuted}`);
  assert.ok(feedLines >= 1000, `見た履歴の行 ${feedLines}`);
  assert.ok(strings >= 800, `見た文字列の種類 ${strings}`);
});

test('17.7 抽選の画面の文字列（引いたあと・引き直したあと・券が足りないとき・確率のシート）：禁止語にも画面に出さない語にも当たらず、埋め残しがない', async () => {
  // 上の通しの確かめは、局面が変わるときの view しか見ないので、引いた結果（同じ局面のまま出る）はここで見る（T-806）
  const det = await getDetector();
  const { Dopa, E } = D.load();
  Dopa.config.producer.targetStart = 12;
  const bad = [];
  const seen = new Set();
  const see = (value, where) => {
    for (const text of D.collectStrings(value, [])) {
      if (seen.has(text)) continue;
      seen.add(text);
      for (const hit of det.scan(text)) bad.push(`${where}：${hit}`);
      if (/[{}]|undefined|\bnull\b|NaN/.test(text)) bad.push(`${where}：埋め残し「${text}」`);
    }
  };
  const drawnOf = {};
  let noTickets = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const rnd = D.mulberry32(seed);
    let s = E.create({ seed });
    for (let i = 0; i < D.STEP_CAP_LONG && s.year <= 4; i += 1) {
      const acts = E.actions(s);
      if (!acts.length) break;
      const re = acts.filter((a) => a.type === 'redraw');
      // 引き直せるかぎり、よく引き直す（券が尽きた言葉も出る）。勇退はしない
      const a = re.length && rnd() < 0.7 ? re[Math.floor(rnd() * re.length)] : acts[0];
      const r = E.apply(s, a);
      s = r.state;
      if (a.type !== 'draw' && a.type !== 'redraw') continue;
      drawnOf[s.phase] = (drawnOf[s.phase] || 0) + 1;
      const v = E.view(s);
      for (const key of ['steps', 'draw', 'wheel', 'tiles', 'lineup', 'oddsTable', 'policy']) see(v[key], `seed ${seed} ${s.phase} view.${key}`);
      if (v.draw.redraw.why) noTickets += 1;
    }
    for (const line of s.feed) see(line.text, `seed ${seed} 年表`);
  }
  assert.deepEqual(bad.slice(0, 10), []);
  assert.deepEqual(Object.keys(drawnOf).sort(), ['cast', 'host', 'plan', 'sponsor', 'stage']);
  assert.ok(noTickets >= 20 && seen.size >= 400, `引き直せない理由を見た回数 ${noTickets}・文字列 ${seen.size}`);
});
