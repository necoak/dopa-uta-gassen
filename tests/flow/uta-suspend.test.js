'use strict';
// 企画書16.5・16.7・2節（活動自粛。企画書の言葉は「謹慎」。D-074 (b10)・D-075 H3・D-083）から書いたテスト（持ち主：qa。M7 の回439。「T-706 の完了条件」10）。
// 後ろの半分は、引退宣言・活動自粛・今年の話題・取り消し・降板が重なる組み合わせ。
//
// 期待値は企画書の文と PO の決定から決めた。実装の出力は写していない（「1年に1回まで」「打診の前は声がけした歌手、あとは出場者」
// 「声がけ料は戻らない・残りは払わない」「代役の候補3人」「画面の字は活動自粛」）。
// config を読むのは足場（起きる回数を変える・ほかのできごとを止める）だけ。読むのは view と actions と events。state は書き換えない。
// 前の半分（16.5 の決まり）がこのファイル。重なる組み合わせは uta-suspend-mix.test.js と uta-suspend-min.test.js。
// 回506a（企画書16.8）：声をかけられるのは候補の札の歌手だけ、打診の画面は行と札になった。
// 回448：並べて回すと縮むように、3つのファイルに分けた（uta-suspend・uta-suspend-mix・uta-suspend-min。seed の範囲・回数・しきい値は同じ。道具は uta-suspend-driver.js）。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');
const { suspendedIds, playYear } = require('./uta-suspend-driver.js');

const { D, plain, r1, byType, load, scaffold, apply, reach, isRejected } = M;

const CAST = 8;
const NG_WORDS = ['謹慎', '不祥事']; // 16.7・D-074 (b10)：歌手の活動自粛の言い方には使わない

test('16.5・2節 活動自粛の起きる相手と形：打診の前は声がけした歌手だけに、止めない知らせ（目立つ行）。打診のあとは出場者だけに、降板の画面（代役の候補3人）。字は活動自粛で、1年に1回まで', () => {
  const x = load(scaffold.manySuspend, scaffold.keepGoing);
  const seen = { before: 0, after: 0, booked: 0, invited: 0, short: 0 };
  // 代役になれる歌手の数（テストの側で数える）：出場者・この年に断った／ケチ進行で替えた／声がけを外した／引退を宣言した／活動自粛／降板した歌手を除く
  const spare = (st) => {
    const ids = (list) => (list || []).map((q) => q.singerId);
    const gone = new Set([...st.cast.map((c) => c.id), ...st.offers.declined, ...(st.offers.cutOut || []), ...ids(st.grudges.filter((g) => g.year === st.year)), ...ids(st.retiring), ...ids(st.suspended), ...ids(st.dropouts)]);
    return st.singers.filter((q) => !gone.has(q.id)).length;
  };
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = x.E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      let count = 0;
      const who = new Set();
      const got = playYear(x, s, D.mulberry32(seed * 7 + year), (e, before, r) => {
        const where = `seed ${seed}・${year}年目`;
        if (e.type !== 'suspended') {
          // 16.5・D-083 (3)：活動自粛になった歌手には、その年の急上昇・勢いの上下・引退宣言が起きない
          if (['momentum', 'surged', 'retireAnnounced'].includes(e.type)) assert.ok(!who.has(e.singerId), `${where}：活動自粛の歌手に ${e.type}`);
          return;
        }
        count += 1;
        who.add(e.singerId);
        const q = M.singerOf(x.E, before, e.singerId);
        const after = M.singerOf(x.E, r.state, e.singerId);
        assert.equal(after.suspended, true, `${where}：view の印`);
        const texts = D.collectStrings(plain([x.E.view(r.state), r.events]), []).filter((t) => t.includes(q.name));
        assert.ok(!texts.some((t) => NG_WORDS.some((w) => t.includes(w))), `${where}：活動自粛の言い方 ${texts.join('／')}`);
        if (e.before) {
          seen.before += 1;
          assert.ok(q.booked, `${where}：声がけしていない歌手が打診の前に活動自粛`);
          assert.notEqual(r.state.phase, 'trouble', `${where}：打診の前に画面で止まった`);
          assert.ok(!r.events.some((z) => z.type === 'eventOpened' && z.key === 'trouble'));
          const lines = byType(r.events, 'fed').flatMap((f) => f.items).filter((i) => i.alert && i.text.includes(q.name) && i.text.includes('活動自粛'));
          assert.equal(lines.length, 1, `${where}：知らせの行`);
        } else {
          seen.after += 1;
          seen[q.booked ? 'booked' : 'invited'] += 1;
          assert.ok(q.cast, `${where}：出場者でない歌手が打診のあとに活動自粛`);
          assert.equal(r.state.phase, 'trouble', `${where}：降板の画面が開かない`);
          const t = x.E.view(r.state).trouble;
          assert.equal(t.singerId, e.singerId);
          assert.equal(t.kindLabel, '活動自粛');
          // 「代役の候補3人」（2節・16.8）。出られる歌手が3人に足りない年だけ、いるだけ
          const n = Math.min(3, spare(r.state));
          if (n < 3) seen.short += 1;
          assert.equal(t.candidates.length, n, `${where}：代役の候補`);
          assert.equal(new Set(t.candidates.map((c) => c.singerId)).size, n);
          assert.ok(!t.candidates.some((c) => who.has(c.singerId)), `${where}：活動自粛の歌手が代役の候補`);
          const acts = x.E.actions(r.state);
          assert.ok(acts.some((a) => a.type === 'shrink') && acts.filter((a) => a.type === 'substitute').length === n, `${where}：手当ての操作`);
        }
      });
      assert.ok(count <= 1, `seed ${seed}・${year}年目：活動自粛が ${count} 回`);
      for (const id of who) assert.ok(!got.sung.has(id), `seed ${seed}・${year}年目：活動自粛の歌手が歌った`);
      if (!x.E.actions(got.state).some((a) => a.type === 'nextYear')) break;
      s = apply(x.E, got.state, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.before >= 50 && seen.after >= 50 && seen.booked >= 30 && seen.invited >= 5, JSON.stringify(seen));
  assert.ok(seen.short <= seen.after * 0.05, `代役の候補が3人に足りない年が多い ${JSON.stringify(seen)}`);
});

test('16.5・16.7 活動自粛で出られなくなると、払った声がけ料は戻らず、残りは払わない（打診の前も、発表のあとも）。打診で呼んだ歌手のギャラは戻る。約束を破ったことにはしない（翌年も声がけできる）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing, (c) => { c.trouble.suspension.rate = 0.3; });
  const seen = { before: 0, afterBooked: 0, afterPaid: 0, invited: 0, nextYear: 0, substitute: 0, shrink: 0 };
  // 発表のあと（残りを払ったあと）の活動自粛は少ない。T-708 で 500 → 700（下限はそのまま）
  for (let seed = 1; seed <= 700; seed += 1) {
    const rnd = D.mulberry32(seed * 11);
    const hit = [];
    let pendingLines = null;
    const got = playYear(x, x.E.create({ seed }), rnd, (e, before, r) => {
      const where = `seed ${seed}`;
      if (e.type === 'suspended') {
        const q = M.singerOf(x.E, before, e.singerId);
        hit.push({ id: q.id, name: q.name, booked: !!q.booked });
        const l0 = M.linesOf(x.E, before, q.name);
        if (!e.before) { pendingLines = l0; return; }
        const l1 = M.linesOf(x.E, r.state, q.name);
        assert.deepEqual(plain(l1), plain(M.starting(l0, '声がけ料')), `${where}：打診の前の活動自粛のあとの行`);
        assert.equal(l1.length, 1, `${where}：声がけ料の行`);
        const rest = -M.starting(l0, '出演料の残り')[0].value;
        assert.equal(x.E.view(r.state).budget.left, r1(x.E.view(before).budget.left + rest), `${where}：残りの分だけが戻る`);
        assert.equal(M.singerOf(x.E, r.state, q.id).booked, null, `${where}：約束が残った`);
        seen.before += 1;
      } else if (e.type === 'troubleResolved' && hit.length && hit[0].id === e.singerId) {
        const t = hit[0];
        const l1 = M.linesOf(x.E, r.state, t.name);
        if (t.booked) {
          assert.deepEqual(plain(l1), plain(M.starting(pendingLines, '声がけ料')), `${where}：打診のあとの活動自粛のあとの行 ${JSON.stringify(l1)}`);
          assert.equal(l1.length, 1);
          seen.afterBooked += 1;
          if (!M.starting(pendingLines, '出演料の残り')[0].pending) seen.afterPaid += 1;
        } else {
          assert.deepEqual(l1, [], `${where}：打診で呼んだ歌手のギャラが戻らない ${JSON.stringify(l1)}`);
          seen.invited += 1;
        }
        seen[e.choice === 'shrink' ? 'shrink' : 'substitute'] += 1;
      }
    });
    if (!hit.length) continue;
    const t = hit[0];
    const lines = plain(x.E.view(got.state).budget.lines);
    assert.equal(M.starting(lines, '違約金').length + M.starting(lines, '調整費').length, 0, `seed ${seed}：約束を破った扱いの行`);
    assert.ok(!lines.some((l) => l.pending), `seed ${seed}：取り分けた行が残った`);
    if (!x.E.actions(got.state).some((a) => a.type === 'nextYear')) continue;
    const next = reach(x.E, apply(x.E, got.state, { type: 'nextYear' }).state, 'booking');
    if (!M.singerOf(x.E, next, t.id)) continue; // 引退した
    assert.equal(M.singerOf(x.E, next, t.id).suspended, false);
    // 約束を破った扱いでない（外した歌手の記録に入らない）。16.8：候補の札に出た年は、押して選べる
    assert.ok(!next.grudges.some((g) => g.singerId === t.id), `seed ${seed}：活動自粛が約束を破った扱い`);
    const card = P.bookingCard(x.E, next, t.id);
    if (!card) continue;
    const picked = card.picked ? next : P.toggle(x.E, next, t.id);
    assert.ok(P.bookingCard(x.E, picked, t.id).picked, `seed ${seed}：活動自粛の翌年に声がけできない`);
    seen.nextYear += 1;
  }
  assert.ok(seen.before >= 40 && seen.afterBooked >= 40 && seen.afterPaid >= 10 && seen.invited >= 5 && seen.nextYear >= 80 && seen.substitute >= 20 && seen.shrink >= 5, JSON.stringify(seen));
});

test('16.5 打診の前に空いた枠は打診で埋まる。活動自粛になった歌手は、その年は打診もできない', () => {
  const x = load(scaffold.quiet, scaffold.alwaysSuspend, (c) => { c.trouble.suspension.to = { month: 9, day: 4 }; }); // 足場：打診の前に必ず起こす
  let n = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'offer');
    const gone = suspendedIds(x.E, s);
    assert.equal(gone.length, 1, `seed ${seed}`);
    const card = P.offerCard(x.E, s, gone[0]);
    assert.ok(!card || card.state === 'declined', `seed ${seed}：活動自粛の歌手が打診の札で頼める`);
    assert.ok(isRejected(x.E.apply(s, { type: 'offer', singerId: gone[0], fee: 'high' })), `seed ${seed}：打診できた`);
    s = apply(x.E, s, { type: 'autoOffer' }).state;
    assert.equal(M.castOf(x.E, s).length, CAST, `seed ${seed}：8組そろわない`);
    assert.ok(!M.castOf(x.E, s).includes(gone[0]));
    n += 1;
  }
  assert.equal(n, 60);
});

test('16.5 「お騒がせ」の持ち味の歌手ほど活動自粛になりやすい（声がけした歌手のうち、活動自粛になる割合）', () => {
  const x = load(scaffold.quiet, (c) => { c.trouble.suspension.rate = 0.15; }); // 足場：回数を増やす
  const by = { scandal: { n: 0, hit: 0 }, other: { n: 0, hit: 0 } };
  for (let seed = 1; seed <= 500; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'booking');
    // お騒がせの歌手を声がけに入れる（候補の札にいれば。16.8）。T-740（企画書16.12）：声がけは5月・8月・9月の3回なので、3回とも入れて、3回分の声がけを数える
    const kinds = new Map();
    const key = (st, id) => { const q = M.singerOf(x.E, st, id); return q.trait && q.trait.key === 'scandal' ? 'scandal' : 'other'; };
    // 打診の日まで（この間に当たりうるのは声がけした歌手だけ）
    s = P.toOffer(x.E, s, {
      pick: (st) => {
        const hot = x.E.view(st).singers.find((q) => q.trait && q.trait.key === 'scandal' && P.bookingCard(x.E, st, q.id));
        const t = hot && !P.bookingCard(x.E, st, hot.id).picked ? P.toggle(x.E, st, hot.id) : st;
        for (const id of P.pickedIds(x.E, t)) kinds.set(id, key(t, id));
        return t;
      },
    }).state;
    const gone = new Set(suspendedIds(x.E, s));
    // 1年に1回までなので、当たった年は最初の1人だけを数え、当たらなかった年はみな「ならなかった」
    for (const [id, k] of kinds) { by[k].n += 1; if (gone.has(id)) by[k].hit += 1; }
  }
  const rate = (k) => by[k].hit / by[k].n;
  assert.ok(by.scandal.n >= 200 && by.other.n >= 2000, JSON.stringify(by));
  assert.ok(rate('scandal') > rate('other') * 2, `お騒がせ ${rate('scandal').toFixed(3)}、ほか ${rate('other').toFixed(3)}`);
});
