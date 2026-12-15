// docs/qa/fx-check.tpl.js（qa 回190。T-402 の検証で作った。演出の【動き】の確かめ。EV9・EV10。M4 のあとのタスクでも、画面ごとの節を足して使う）
//
// 使い方（式のひな形。__MODE__ を sed で替えて scratchpad に置き、shot の --eval に渡す。どの MODE も 390x844 だけ見る）：
//   SC=$SCRATCH
//   # (A) 起動の直後：全画面・全見本・?selftest で、鳴らしていない・AudioContext を作っていない・演出が動いていない（EV10。T-402 の完了条件 7 の (ii)・m5）
//   sed -e "s/__MODE__/boot/" docs/qa/fx-check.tpl.js > $SC/fx-boot.js
//   node tools/shot.mjs --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-boot.js
//   # (B) 予算会議のリール：m1〜m4、動きを減らす設定の倍率・早送り・「止める」・画面を離れる（既定＝reduce と --motion normal の2回）
//   sed -e "s/__MODE__/budget/" docs/qa/fx-check.tpl.js > $SC/fx-budget.js
//   node tools/shot.mjs budget --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-budget.js
//   node tools/shot.mjs budget --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-budget.js
//   # (B2) 見本 budget:spinning（回っている途中の静止画）：動かない・live でない・「止める」で止まった絵に替わる（エンジンに出さない）
//   sed -e "s/__MODE__/preset/" docs/qa/fx-check.tpl.js > $SC/fx-preset.js
//   node tools/shot.mjs budget:spinning --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-preset.js
//   # (C) 本物の起動（srcdoc の iframe。still でない）：タップの前は locked、タップのあと本物の AudioContext で10の効果音が鳴り、長さが1.5秒以内、振動の形
//   sed -e "s/__MODE__/real/" docs/qa/fx-check.tpl.js > $SC/fx-real.js
//   node tools/shot.mjs budget --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-real.js
//
// 方式：
//  - 見本の URL（?screen=）は ui.still なので、式の始めに Dopa.ui.motion.live(true) を呼んで、操作のあとの演出だけ本物の秒数で動かす（FX6）。
//    押すのは本物のボタン（click()）。ui.sound.log・ui.vibe.log には still の理由で「求めた」ことが残る（played・done は false）。
//  - 期待の秒数は、この式が config.timing から別に計算する（ui.motion.ms と同じ式を実装から借りない）：
//      ms ＝ timing[key] × 1000 × （effectKeys に入るキーで、動きを減らす設定なら reducedMotion）÷ （早送りなら fastForward）
//    実際の長さ（endedAt − startedAt）は ms 以上 ms＋150ms 以内（headless では ms＋数ms）。1本目が止まるのは ms − reelStagger（同じ倍率）。
//  - 動きを減らす設定は window.matchMedia を作り物にして、1回の起動のなかで両方（reduce と normal）の倍率を確かめる。
//    本物の設定（shot の --motion）は ui.motion.reduced() が返す値と matchMedia が同じことで見る。
//  - エンジンに出した操作の数は Dopa.engine.apply を数えて見る（演出が操作を増やさない・「止める」が何も出さない：FX1・FX3）。
//  - 「演出を飛ばしても・動きを減らしても・早送りでも、そのあとの state は同じ」は、エンジンだけで同じ操作を出した state と JSON で比べる。
//
// 結果は { ok, text }。式は何も保存しない（real の iframe が書く保存は終わりに消す）。
(async () => {
  const MODE = '__MODE__';
  const q = new URLSearchParams(location.search);
  if (innerWidth !== 390) return 'skip';
  const ui = Dopa.ui; const E = Dopa.engine; const T = Dopa.config.timing;
  const out = []; let ok = true;
  const fail = (m) => { ok = false; out.push('NG ' + m); };
  const note = (m) => out.push('ok ' + m);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const j = (x) => JSON.stringify(x);
  const $ = (s, d) => (d || document).querySelector(s);
  const $$ = (s, d) => Array.from((d || document).querySelectorAll(s));
  const scr = () => document.getElementById('app').getAttribute('data-screen');
  const near = (a, b, eps) => Math.abs(a - b) <= (eps === undefined ? 1e-6 : eps);
  const errs = [];
  addEventListener('error', (e) => errs.push(e.message));
  const oe = console.error; console.error = function () { errs.push('console.error ' + Array.from(arguments).join(' ')); return oe.apply(console, arguments); };
  const ow = console.warn; console.warn = function () { errs.push('console.warn ' + Array.from(arguments).join(' ')); return ow.apply(console, arguments); };
  const finish = () => {
    if (errs.length) fail('例外・console の警告とエラー ' + errs.length + ' 件 ' + errs.slice(0, 2).join(' | '));
    return { ok, text: (ok ? 'ok' : 'NG') + ' [' + MODE + '] 設定 ' + (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduce' : 'normal') + '\n' + out.join('\n') };
  };

  // 期待の秒数（config.timing から。ui.motion.ms を借りない）
  const expMs = (key, reduced, fast) => {
    let s = T[key] * 1000;
    if (reduced && T.effectKeys.indexOf(key) >= 0) s *= T.reducedMotion;
    if (fast) s /= T.fastForward;
    return s;
  };
  // 動きを減らす設定の作り物（一時的）。matchMedia の reduce の問い合わせだけ値を替える
  const realMM = window.matchMedia.bind(window);
  let fakeReduce = null;
  window.matchMedia = function (qs) {
    const r = realMM(qs);
    if (fakeReduce === null || !/prefers-reduced-motion/.test(qs)) return r;
    return { matches: fakeReduce, media: qs, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, onchange: null, dispatchEvent() { return false; } };
  };
  const setReduce = (v) => { fakeReduce = v; };
  // エンジンの apply を数える（種類ごと）
  const realApply = E.apply; let applyCount = {}; let applyTotal = 0;
  E.apply = function (state, action) { applyTotal++; applyCount[action.type] = (applyCount[action.type] || 0) + 1; return realApply.apply(this, arguments); };
  const resetApply = () => { applyCount = {}; applyTotal = 0; };

  // ============ (A) boot：起動の直後（全画面・全見本・?selftest。EV10） ============
  if (MODE === 'boot') {
    const label = (scr() || '?') + (document.documentElement.getAttribute('data-preset') ? ':' + document.documentElement.getAttribute('data-preset') : '');
    const played = ui.sound.log.filter((e) => e.played); const done = ui.vibe.log.filter((e) => e.done);
    if (played.length) fail(label + ' 起動の直後に鳴らした音がある ' + played.map((e) => e.name).join(','));
    if (done.length) fail(label + ' 起動の直後に振動した ' + done.map((e) => e.name).join(','));
    if (ui.sound.created()) fail(label + ' 起動の直後に AudioContext を作っている');
    if (ui.reel.spinning()) fail(label + ' 起動の直後にリールが回っている（見本は静止画）');
    if (ui.motion.log.length) fail(label + ' 起動の直後に演出が動いた ' + ui.motion.log.length + ' 件');
    if (ui.motion.live()) fail(label + ' live が true で起動した');
    if ($$('[data-fx]').length) fail(label + ' data-fx が付いている（演出のあいだだけ付く）');
    const bad = $$('[data-reel]').filter((b) => ['idle', 'spinning', 'stopped'].indexOf(b.getAttribute('data-reel')) < 0);
    if (bad.length) fail(label + ' data-reel が idle・spinning・stopped でない ' + bad[0].getAttribute('data-reel'));
    if (!ui.still) fail(label + ' ui.still が false（確かめる起動のはず）');
    const reels = $$('[data-reel]').map((b) => b.getAttribute('data-reel'));
    note(label + ' sound.log ' + ui.sound.log.length + '（played 0）・vibe.log ' + ui.vibe.log.length + '（done 0）・created ' + ui.sound.created() + '・リール ' + (reels.length ? reels.join('/') : 'なし'));
    return finish();
  }

  // ============ (C) real：本物の起動（iframe。still でない） ============
  if (MODE === 'real') {
    if (document.documentElement.getAttribute('data-preset') || scr() !== 'budget' || q.get('seed') !== null) return 'skip';
    const KEY = Dopa.config.storage.key;
    const html = '<!DOCTYPE html>' + document.documentElement.outerHTML.replace(/^<html([^>]*)>/, (m, attrs) => '<html' + attrs.replace(/\sdata-(ready|selftest|preset|error)="[^"]*"/g, '') + '>');
    // iframe の頭で：エラーを集める／userActivation を作り物にする（__act）／navigator.vibrate を作り物にする／AudioContext の作りと止める時刻を見る
    const PRE = 'window.__errs=[];addEventListener("error",function(e){__errs.push(String(e.message))});'
      + 'var __ce=console.error;console.error=function(){__errs.push("console.error "+Array.prototype.join.call(arguments," "));return __ce.apply(console,arguments)};'
      + 'var __cw=console.warn;console.warn=function(){__errs.push("console.warn "+Array.prototype.join.call(arguments," "));return __cw.apply(console,arguments)};'
      + 'window.__act=false;Object.defineProperty(navigator,"userActivation",{get:function(){return{hasBeenActive:window.__act,isActive:window.__act}},configurable:true});'
      + 'window.__vib=[];navigator.vibrate=function(p){window.__vib.push(p);return true};'
      + 'window.__stops=[];window.__ctx=null;'
      + 'var __AC=window.AudioContext;if(__AC){window.AudioContext=function(){var c=new __AC();window.__ctx=c;return c}}'
      + 'var __os=OscillatorNode.prototype.stop;OscillatorNode.prototype.stop=function(t){window.__stops.push(t);return __os.apply(this,arguments)};'
      + 'var __bs=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(t,o,d){window.__stops.push((t||0)+(d===undefined?1:d));return __bs.apply(this,arguments)};';
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;border:0;opacity:0;pointer-events:none';
    f.srcdoc = html.replace('<head>', '<head><script>' + PRE + '<\/script>');
    document.body.appendChild(f);
    for (let i = 0; i < 200; i++) { await sleep(25); const d = f.contentDocument; if (d && d.documentElement && d.documentElement.getAttribute('data-ready') === '1' && f.contentWindow.Dopa) break; }
    const W = f.contentWindow; const U = W.Dopa.ui; const WD = W.document;
    try {
      if (U.still !== false || U.params.selftest) fail('iframe が確かめる起動（still）になっている');
      else note('iframe は本物の起動（ui.still false・selftest なし）');
      // タップの前：locked
      const n0 = U.sound.log.length;
      U.sound.cue('win'); const l0 = U.sound.log[0];
      if (l0.played || l0.why !== 'locked') fail('タップの前の効果音が locked でない ' + j(l0));
      if (U.sound.created()) fail('タップの前に AudioContext を作った');
      U.vibe.buzz('rank'); const v0 = U.vibe.log[0];
      if (v0.done || !v0.why) fail('タップの前の振動が鳴っている ' + j(v0));
      else note('タップの前：効果音 ' + l0.why + '・振動 ' + v0.why + '・AudioContext なし');
      // 本物のボタンで「回す」→ 止まるまで待つ（タップの前なので locked と記録されるだけ）
      const toBudget = (seed) => { U.newGame(seed); U.drive(U.at('budget', 1)); U.show('budget'); };
      const waitStop = async (limit) => { const t0 = performance.now(); while (performance.now() - t0 < limit) { if (!U.reel.spinning()) return true; await sleep(20); } return false; };
      const spinSeq = () => { const a = U.sound.log.slice(0, U.sound.log.length - n0); return a.reverse(); };
      // 大当たりのシードとそうでないシードを、エンジンだけで見つける
      const probe = (seed) => { U.newGame(seed); U.drive(U.at('budget', 1)); const a = U.findAction('spinBudget'); const r = W.Dopa.engine.apply(U.app.state, a); const ev = r.events.find((e) => e.type === 'budgetSpun'); return ev; };
      let jp = null; let nj = null;
      for (let s = 1; s <= 80 && (!jp || !nj); s++) { const ev = probe(s); if (ev.jackpot && !jp) jp = s; if (!ev.jackpot && !nj) nj = s; }
      if (!jp || !nj) { fail('大当たり／そうでないシードが 1〜80 に見つからない'); return finish(); }
      toBudget(jp);
      const nBefore = U.sound.log.length; const vBefore = U.vibe.log.length;
      $('[data-primary]', WD).click();
      if (!await waitStop(3000)) fail('リールが止まらない');
      const seq1 = U.sound.log.slice(0, U.sound.log.length - nBefore).reverse();
      if (seq1.map((e) => e.name).join(',') !== 'tick,stop,stop,jackpot') fail('タップの前の大当たりの音の並びが違う ' + seq1.map((e) => e.name).join(','));
      if (seq1.some((e) => e.played || e.why !== 'locked')) fail('タップの前なのに鳴らした／locked でない ' + j(seq1));
      if (U.sound.created()) fail('タップの前の「回す」で AudioContext を作った（click の時点で hasBeenActive が false）');
      if (U.vibe.log.length - vBefore !== 1 || U.vibe.log[0].name !== 'jackpot' || U.vibe.log[0].done) fail('タップの前の振動の記録が違う ' + j(U.vibe.log.slice(0, 2)));
      else note('タップの前の大当たり：音 ' + seq1.map((e) => e.name + ':' + e.why).join(',') + '・振動 jackpot:' + U.vibe.log[0].why);

      // タップのあと（hasBeenActive を true にして、本物の pointerdown を文書に出す）
      W.__act = true;
      WD.dispatchEvent(new W.PointerEvent('pointerdown', { bubbles: true }));
      if (!U.sound.created()) fail('タップのあと AudioContext を作っていない');
      else note('タップのあと AudioContext を作った（state ' + W.__ctx.state + '）');
      // 10の効果音を全部：played true、長さ ≤ 1.5 秒
      const names = U.sound.names.slice();
      const want = ['tick', 'stop', 'win', 'jackpot', 'miss', 'event', 'alarm', 'cheer', 'fanfare', 'low'];
      if (j(names.slice().sort()) !== j(want.slice().sort())) fail('効果音の名前が案の10個と違う ' + names.join(','));
      const lens = [];
      for (const n of names) {
        W.__stops.length = 0;
        const t0 = W.__ctx.currentTime;
        const h = U.sound.cue(n, n === 'tick' ? { seconds: 5 } : {}); const e = U.sound.log[0];
        if (e.name !== n || !e.played || e.why) fail('効果音 ' + n + ' が鳴らない ' + j(e));
        const dur = W.__stops.length ? Math.max.apply(null, W.__stops) - t0 : 0;
        if (!(dur > 0.02)) fail('効果音 ' + n + ' の長さが測れない（' + dur.toFixed(3) + '）');
        // 測るのは発振器の stop の時刻（実装は鳴り終わりのあとに 0.05 秒の余白を付けて止める。耳に聞こえるのはその手前）＋開始の 0.005 秒。余白の分 0.06 を許す
        if (dur > 1.5 + 0.06) fail('効果音 ' + n + ' が 1.5 秒を超える（' + dur.toFixed(3) + ' 秒。余白 0.06 を許した。tick は seconds 5 を渡した）');
        lens.push(n + ' ' + dur.toFixed(2));
        h.stop();
      }
      note('10の効果音すべて played true・長さ（秒）' + lens.join('・'));
      try { U.sound.cue('nope'); fail('知らない効果音の名前で例外が出ない'); } catch (e) { /* 期待どおり */ }
      // 音オフ・振動オフ
      U.sound.set(false); U.sound.cue('win'); const off = U.sound.log[0]; U.sound.set(true);
      if (off.played || off.why !== 'off') fail('音オフで鳴らした／理由が off でない ' + j(off));
      U.vibe.set(false); U.vibe.buzz('rank'); const voff = U.vibe.log[0]; U.vibe.set(true);
      if (voff.done || voff.why !== 'off') fail('振動オフで振動した／理由が off でない ' + j(voff));
      // 本物のボタンで大当たり：音 tick,stop,stop,jackpot が played、振動 jackpot が navigator.vibrate に届く
      toBudget(jp);
      const nB2 = U.sound.log.length; W.__vib.length = 0;
      $('[data-primary]', WD).click();
      if (!await waitStop(3000)) fail('リールが止まらない（2回目）');
      const seq2 = U.sound.log.slice(0, U.sound.log.length - nB2).reverse();
      if (seq2.map((e) => e.name).join(',') !== 'tick,stop,stop,jackpot') fail('タップのあとの大当たりの音の並び ' + seq2.map((e) => e.name).join(','));
      if (seq2.some((e) => !e.played)) fail('タップのあとなのに鳴らさなかった ' + j(seq2));
      if (W.__vib.length !== 1 || j(W.__vib[0]) !== j(Array.from(U.vibe.patterns.jackpot))) fail('大当たりの振動が navigator.vibrate に届いていない ' + j(W.__vib));
      else note('タップのあとの大当たり：音 ' + seq2.map((e) => e.name + (e.played ? '+' : '-')).join(',') + '・navigator.vibrate ' + j(W.__vib[0]));
      // 大当たりでない
      toBudget(nj);
      const nB3 = U.sound.log.length; W.__vib.length = 0;
      $('[data-primary]', WD).click();
      if (!await waitStop(3000)) fail('リールが止まらない（3回目）');
      const seq3 = U.sound.log.slice(0, U.sound.log.length - nB3).reverse().map((e) => e.name).join(',');
      if (seq3 !== 'tick,stop,stop') fail('大当たりでないときの音の並び ' + seq3);
      if (W.__vib.length) fail('大当たりでないのに振動した ' + j(W.__vib));
      else note('大当たりでない：音 ' + seq3 + '・振動なし');
      // 回っている途中に画面を離れる：音が止まり、あとから音（jackpot）が鳴らない
      toBudget(jp);
      const nB4 = U.sound.log.length;
      $('[data-primary]', WD).click();
      await sleep(80);
      U.show('title');
      const lenAtLeave = U.sound.log.length;
      await sleep(T.budgetSpin * 1000 + 300);
      if (U.reel.spinning()) fail('leave のあとリールのタイマーが残る');
      if (U.sound.log.length !== lenAtLeave) fail('leave のあとに音を求めた ' + U.sound.log.slice(0, U.sound.log.length - lenAtLeave).map((e) => e.name).join(','));
      if (WD.querySelector('[data-fx]')) fail('leave のあと data-fx が残る');
      const ent = U.motion.log[0];
      if (!ent || ent.endedAt === null || !ent.skipped) fail('leave した演出の記録が skipped で閉じていない ' + j(ent));
      else note('回っている途中に title へ：タイマー・音ともに止まる（leave のあとに求めた音 0・記録 skipped true）');
      // 画面を裏に回す：止める（作り物の visibilityState）
      const st0 = W.__ctx.state;
      Object.defineProperty(WD, 'visibilityState', { get: () => 'hidden', configurable: true });
      WD.dispatchEvent(new W.Event('visibilitychange'));
      await sleep(150);
      const st1 = W.__ctx.state;
      if (st0 === 'running' && st1 !== 'suspended') fail('画面を裏に回しても AudioContext が止まらない（' + st0 + ' → ' + st1 + '）');
      else note('画面を裏に回す：AudioContext ' + st0 + ' → ' + st1 + (st0 !== 'running' ? '（headless では running にならない。実機で確かめる）' : ''));
      // 振動のパターンの形
      const pats = U.vibe.patterns; const pn = Object.keys(pats).sort();
      if (j(pn) !== j(['alarm', 'jackpot', 'legend', 'rank'])) fail('振動の名前が案の4つと違う ' + pn.join(','));
      for (const n of pn) { const p = Array.from(pats[n]); const sum = p.reduce((a, b) => a + b, 0); if (sum > 400 || !p.every((x) => x > 0 && Number.isFinite(x))) fail('振動 ' + n + ' が 400ms を超える／正でない ' + j(p)); }
      note('振動 4つの合計（ms）：' + pn.map((n) => n + ' ' + Array.from(pats[n]).reduce((a, b) => a + b, 0)).join('・'));
      try { U.vibe.buzz('nope'); fail('知らない振動の名前で例外が出ない'); } catch (e) { /* 期待どおり */ }
      if (W.__errs.length) fail('iframe の例外・console ' + W.__errs.length + ' 件 ' + W.__errs[0]);
    } finally {
      f.remove();
      try { localStorage.removeItem(KEY); } catch (e) { /* 使えない */ }
    }
    try { if (localStorage.length) fail('保存が残っている'); } catch (e) { /* 使えない */ }
    return finish();
  }

  // ============ (B2) preset：見本 budget:spinning（静止画） ============
  if (MODE === 'preset') {
    if (document.documentElement.getAttribute('data-preset') !== 'spinning' || scr() !== 'budget') return 'skip';
    const boxes = () => $$('.bm-amount [data-reel]');
    const prim = () => $('[data-primary]');
    const st0 = j(ui.app.state);
    const txt0 = boxes().map((b) => b.textContent).join('');
    if (boxes().some((b) => b.getAttribute('data-reel') !== 'spinning')) fail('見本 spinning の data-reel が spinning でない');
    if (prim().textContent !== '止める') fail('見本 spinning の主ボタンが「止める」でない');
    if ($('.screen').hasAttribute('data-fx') || ui.reel.spinning() || ui.motion.log.length) fail('見本 spinning で演出が動いている（静止画のはず）');
    if (boxes().some((b) => b.classList.contains('moving'))) fail('見本 spinning のリールが揺れている（.moving）');
    await sleep(700); // 動いていれば字が変わる
    if (boxes().map((b) => b.textContent).join('') !== txt0) fail('見本 spinning の字が変わった（静止画のはず）');
    if (!E.view(ui.app.state).budgetMeeting.spun) fail('見本 spinning は spinBudget を出したあとのはず（view.spun が false）');
    if (ui.sound.log.some((e) => e.played) || ui.sound.created() || ui.vibe.log.some((e) => e.done)) fail('見本 spinning で音・振動');
    note('見本 spinning：data-reel spinning×' + boxes().length + '・字「' + txt0 + '」が 700ms 経っても同じ・主ボタン「止める」・data-fx なし・タイマーなし');
    resetApply();
    prim().click(); // 止める
    if (applyTotal !== 0) fail('見本の「止める」でエンジンに操作を出した ' + j(applyCount));
    if (j(ui.app.state) !== st0) fail('見本の「止める」で state が変わった');
    if (boxes().some((b) => b.getAttribute('data-reel') !== 'stopped')) fail('見本の「止める」で stopped にならない');
    const amount = E.view(ui.app.state).budgetMeeting.amount;
    if ($('.bm-amount').textContent !== amount.toFixed(Dopa.config.money.decimals) + '億円') fail('見本の「止める」のあとの字 ' + $('.bm-amount').textContent + ' が額 ' + amount + ' と違う');
    if (prim().textContent !== '決めて先へ') fail('見本の「止める」のあと主ボタンが「決めて先へ」でない');
    if (ui.motion.log.length || ui.sound.log.some((e) => e.played)) fail('見本の「止める」で演出・音が動いた');
    note('見本 spinning の「止める」：stopped・字 ' + $('.bm-amount').textContent + '（額と同じ）・主ボタン「決めて先へ」・エンジンに出さず・state 同じ');
    return finish();
  }

  // ============ (B) budget：予算会議のリール（T-402 の m1〜m5） ============
  if (MODE === 'budget') {
    if (document.documentElement.getAttribute('data-preset') || scr() !== 'budget' || q.get('seed') !== null || !ui.still) return 'skip';
    const reels = () => $$('.bm-amount [data-reel]');
    const prim = () => $('[data-primary]');
    const toBudget = (seed) => { ui.newGame(seed); ui.drive(ui.at('budget', 1)); ui.show('budget'); };
    const eventOf = (seed) => { ui.newGame(seed); ui.drive(ui.at('budget', 1)); const a = ui.findAction('spinBudget'); const r = realApply.call(E, ui.app.state, a); const ev = r.events.find((e) => e.type === 'budgetSpun'); return { ev, after: j(r.state) }; };
    const REDUCED_REAL = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ui.motion.reduced() !== REDUCED_REAL) fail('ui.motion.reduced() が matchMedia と違う');
    // (m5) 開いた直後
    if (ui.sound.log.some((e) => e.played) || ui.vibe.log.some((e) => e.done) || ui.sound.created()) fail('m5 見本の起動で音・振動・AudioContext');
    else note('m5 開いた直後（?screen=budget&selftest）：sound.log ' + ui.sound.log.length + '・vibe.log ' + ui.vibe.log.length + '・played 0・done 0・created false');
    // 見本（live でない）の「回す」：演出は動かさず、すぐ止まった絵
    toBudget(1);
    if (ui.motion.live()) fail('live が始めから true');
    resetApply();
    prim().click();
    if (reels().some((r) => r.getAttribute('data-reel') !== 'stopped') || prim().textContent !== '決めて先へ') fail('FX6 live でない見本の「回す」で演出が動いた／止まった絵になっていない');
    else note('FX6 live でない見本：「回す」でそのまま stopped・主ボタン「決めて先へ」（演出なし。ui.motion.log ' + ui.motion.log.length + ' 件）');
    ui.motion.live(true);
    // シードを選ぶ（大当たり 2・そうでない 2）。エンジンだけで見つける
    const jps = []; const njs = [];
    for (let s = 1; s <= 80 && (jps.length < 2 || njs.length < 2); s++) { const { ev } = eventOf(s); if (ev.jackpot && jps.length < 2) jps.push(s); if (!ev.jackpot && njs.length < 2) njs.push(s); }
    if (jps.length < 2 || njs.length < 2) { fail('シードが 1〜80 に足りない'); return finish(); }
    note('シード 大当たり ' + jps.join(',') + '・そうでない ' + njs.join(','));

    // 1本の通し：回す → 止まるまで → 決めて先へ。seed ごとに m1・m4 を確かめ、記録を返す
    async function playSpin(seed, opts) {
      const o = opts || {};
      const { ev, after } = eventOf(seed);
      toBudget(seed);
      const root = $('.screen'); const boxes0 = reels();
      if (boxes0.some((b) => b.getAttribute('data-reel') !== 'idle')) fail('seed ' + seed + ' 回す前の data-reel が idle でない');
      if (prim().textContent !== '回す') fail('seed ' + seed + ' 回す前の主ボタンが「回す」でない（' + prim().textContent + '）');
      if (root.hasAttribute('data-fx')) fail('seed ' + seed + ' 回す前に data-fx がある');
      if (o.fast) ui.pace.toggleFast();
      resetApply();
      const sound0 = ui.sound.log.length; const vibe0 = ui.vibe.log.length; const mlog0 = ui.motion.log.length;
      const t0 = performance.now();
      prim().click(); // 「回す」本物のボタン
      const boxes = reels();
      const stopTimes = boxes.map(() => null);
      const mo = new MutationObserver((recs) => { recs.forEach((r) => { const i = boxes.indexOf(r.target); if (i >= 0 && r.target.getAttribute('data-reel') === 'stopped' && stopTimes[i] === null) stopTimes[i] = performance.now() - t0; }); });
      boxes.forEach((b) => mo.observe(b, { attributes: true, attributeFilter: ['data-reel'] }));
      // 押した直後（m1）
      const vw = E.view(ui.app.state).budgetMeeting;
      if (!vw.spun) fail('seed ' + seed + ' 押した直後に view.spun が true でない');
      if (applyCount.spinBudget !== 1 || applyTotal !== 1) fail('seed ' + seed + ' 「回す」でエンジンに出した操作 ' + j(applyCount) + '（spinBudget 1回だけのはず）');
      if (boxes.length !== 2 || boxes.some((b) => b.getAttribute('data-reel') !== 'spinning')) fail('seed ' + seed + ' 押した直後のリールが spinning の2本でない ' + boxes.map((b) => b.getAttribute('data-reel')).join('/'));
      const fxName = $('.screen').getAttribute('data-fx');
      if (fxName !== 'reel:budget') fail('seed ' + seed + ' data-fx が reel:budget でない（' + fxName + '）');
      if (prim().textContent !== '止める') fail('seed ' + seed + ' 回っているあいだの主ボタンが「止める」でない（' + prim().textContent + '）');
      if (reduceNow() && boxes.some((b) => b.classList.contains('moving'))) fail('seed ' + seed + ' 動きを減らす設定なのに .moving（揺れ）が付いている');
      if (!reduceNow() && boxes.some((b) => !b.classList.contains('moving'))) fail('seed ' + seed + ' 動きを減らさない設定なのに .moving が付いていない');
      const stSpinning = j(ui.app.state);
      // 回っている途中の字（normal なら数字が動く。reduce なら「？」のまま）
      await sleep(Math.max(40, Math.min(150, expMs('budgetSpin', reduceNow(), !!o.fast) / 3)));
      const mid = boxes.map((b) => b.textContent);
      if (reduceNow()) { if (mid.some((c) => c !== '？')) fail('seed ' + seed + ' 動きを減らす設定なのに字が回っている ' + j(mid)); }
      else if (mid.some((c) => !/^[0-9]$/.test(c))) fail('seed ' + seed + ' 回っている途中の字が数字でない ' + j(mid));
      // 止まるまで待つ
      const lim = performance.now() + expMs('budgetSpin', reduceNow(), !!o.fast) + 1500;
      while (reels().some((b) => b.getAttribute('data-reel') !== 'stopped') && performance.now() < lim) await sleep(10);
      mo.disconnect();
      const entry = ui.motion.log[0];
      if (ui.motion.log.length !== mlog0 + 1) fail('seed ' + seed + ' ui.motion.log が1行だけ増えていない（' + (ui.motion.log.length - mlog0) + '）');
      // m1：止まったあと
      const txt = $('.bm-amount').textContent;
      const wantTxt = ev.amount.toFixed(Dopa.config.money.decimals) + '億円';
      if (txt !== wantTxt) fail('seed ' + seed + ' 止まった字「' + txt + '」が budgetSpun.amount（' + wantTxt + '）と違う');
      if (E.view(ui.app.state).budgetMeeting.amount !== ev.amount) fail('seed ' + seed + ' view.amount と budgetSpun.amount が違う');
      if (reels().some((b) => b.getAttribute('data-reel') !== 'stopped')) fail('seed ' + seed + ' 止まったあとの data-reel が stopped でない');
      if (prim().textContent !== '決めて先へ') fail('seed ' + seed + ' 止まったあとの主ボタンが「決めて先へ」でない');
      if ($('.screen').hasAttribute('data-fx')) fail('seed ' + seed + ' 止まったあとも data-fx が残る');
      if (j(ui.app.state) !== stSpinning) fail('seed ' + seed + ' 回っている間に state が変わった');
      if (j(ui.app.state) !== after) fail('seed ' + seed + ' state がエンジンだけで spinBudget を出した結果と JSON で違う');
      const jpShown = !$('.bm-jackpot').hidden && $('.bm-slot').classList.contains('jackpot');
      if (!!ev.jackpot !== jpShown) fail('seed ' + seed + ' 大当たりの飾りが budgetSpun.jackpot（' + ev.jackpot + '）と違う（見えている ' + jpShown + '）');
      if (ev.jackpot && !reduceNow() && !$('.bm-slot').classList.contains('flash')) fail('seed ' + seed + ' 大当たり・動きを減らさない設定なのに flash がない');
      if (reduceNow() && $('.bm-slot').classList.contains('flash')) fail('seed ' + seed + ' 動きを減らす設定なのに flash（光）がある');
      // ms
      const exp = expMs('budgetSpin', reduceNow(), !!o.fast);
      const expStagger = expMs('reelStagger', reduceNow(), !!o.fast);
      if (!entry || entry.name !== 'reel:budget' || entry.key !== 'budgetSpin') fail('seed ' + seed + ' ui.motion.log の name・key が違う ' + j(entry));
      else {
        if (!near(entry.ms, exp, 1e-6)) fail('seed ' + seed + ' ms ' + entry.ms + ' が config の ' + exp + '（budgetSpin' + (reduceNow() ? '×reducedMotion' : '') + (o.fast ? '÷fastForward' : '') + '）と違う');
        const real = entry.endedAt - entry.startedAt;
        if (entry.skipped) fail('seed ' + seed + ' 待ったのに skipped true');
        if (real < exp - 5 || real > exp + 150) fail('seed ' + seed + ' 実際の長さ ' + real.toFixed(0) + 'ms が予定 ' + exp.toFixed(1) + 'ms から離れている（許す幅 −5〜＋150）');
        if (entry.reduced !== reduceNow() || entry.fast !== !!o.fast) fail('seed ' + seed + ' log の reduced・fast が実際と違う ' + j(entry));
      }
      // 1本目は ms − reelStagger、2本目は ms で止まる
      if (stopTimes[0] === null || stopTimes[1] === null) fail('seed ' + seed + ' 止まった時刻が取れない');
      else {
        if (Math.abs(stopTimes[1] - stopTimes[0] - expStagger) > 60) fail('seed ' + seed + ' 2本目が1本目より ' + (stopTimes[1] - stopTimes[0]).toFixed(0) + 'ms 遅れ（予定 reelStagger ' + expStagger.toFixed(1) + 'ms）');
        if (stopTimes[0] < exp - expStagger - 10 || stopTimes[0] > exp - expStagger + 120) fail('seed ' + seed + ' 1本目が ' + stopTimes[0].toFixed(0) + 'ms で止まった（予定 ' + (exp - expStagger).toFixed(0) + '）');
      }
      // 音・振動の求め（FX8 の表）
      const sounds = ui.sound.log.slice(0, ui.sound.log.length - sound0).reverse();
      const sNames = sounds.map((e) => e.name).join(',');
      const sWant = 'tick,stop,stop' + (ev.jackpot ? ',jackpot' : '');
      if (sNames !== sWant) fail('seed ' + seed + ' 音の並び ' + sNames + '（' + sWant + ' のはず）');
      if (sounds.some((e) => e.played)) fail('seed ' + seed + ' 見本のページなのに鳴らした');
      if (sounds.some((e) => e.why !== 'still')) fail('seed ' + seed + ' 鳴らさなかった理由が still でない ' + sounds.map((e) => e.why).join(','));
      const vibs = ui.vibe.log.slice(0, ui.vibe.log.length - vibe0).reverse();
      const vWant = ev.jackpot ? 'jackpot' : '';
      if (vibs.map((e) => e.name).join(',') !== vWant) fail('seed ' + seed + ' 振動の求め ' + vibs.map((e) => e.name).join(',') + '（' + (vWant || 'なし') + ' のはず）');
      if (vibs.some((e) => e.done)) fail('seed ' + seed + ' 見本のページなのに振動した');
      if (ui.sound.created()) fail('seed ' + seed + ' AudioContext を作った');
      // m4：決めて先へ
      if (!o.keepOpen) {
        resetApply();
        prim().click();
        if (ui.app.state.phase === 'budget' || applyCount.proceed !== 1) fail('seed ' + seed + ' 「決めて先へ」で先へ進まない／proceed が1回でない ' + j(applyCount));
      }
      return { ev, entry, stopTimes, sNames, vNames: vibs.map((e) => e.name).join(','), jpShown };
    }
    const reduceNow = () => ui.motion.reduced();

    // (m1・m4) 大当たり2・そうでない2：回す → 待つ → 決めて先へ。タップは2
    const rows = [];
    for (const s of jps.concat(njs)) {
      const r = await playSpin(s);
      rows.push('seed ' + s + ' 額 ' + r.ev.amount + (r.ev.jackpot ? '（大当たり）' : '') + ' ms ' + r.entry.ms.toFixed(1) + ' 実際 ' + (r.entry.endedAt - r.entry.startedAt).toFixed(0) + ' 止まった ' + r.stopTimes.map((x) => x.toFixed(0)).join('/') + ' 音 ' + r.sNames + ' 振動 ' + (r.vNames || '-'));
    }
    rows.forEach((r) => note('m1 ' + r));
    note('m4 待った場合のタップは2（「回す」「決めて先へ」。エンジンに出したのは spinBudget と proceed が1回ずつ）');

    // (m2) 「止める」：回っている途中（10ms）と、1本目が止まったあと
    for (const [tag, wait] of [['回し始めてすぐ', 10], ['1本目が止まったあと', expMs('budgetSpin', reduceNow(), false) - expMs('reelStagger', reduceNow(), false) + 15]]) {
      const seed = jps[0];
      const { ev, after } = eventOf(seed);
      toBudget(seed);
      resetApply();
      const s0 = ui.sound.log.length; const v0 = ui.vibe.log.length; const m0 = ui.motion.log.length;
      prim().click(); // 回す
      const stAfterSpin = j(ui.app.state);
      await sleep(wait);
      const stillSpinning = ui.reel.spinning();
      if (!stillSpinning) { fail('m2 ' + tag + ' の時点でもうリールが止まっている（待ち ' + wait + 'ms）'); continue; }
      if (prim().textContent !== '止める') fail('m2 ' + tag + ' 主ボタンが「止める」でない');
      const before = applyTotal;
      prim().click(); // 止める
      const e = ui.motion.log[0];
      if (ui.motion.log.length !== m0 + 1 || !e.skipped || e.endedAt === null) fail('m2 ' + tag + ' skipped が true で閉じていない ' + j(e));
      if (reels().some((b) => b.getAttribute('data-reel') !== 'stopped')) fail('m2 ' + tag + ' その場で stopped になっていない');
      if ($('.bm-amount').textContent !== ev.amount.toFixed(Dopa.config.money.decimals) + '億円') fail('m2 ' + tag + ' 止めたあとの字が額と違う');
      if (applyTotal !== before) fail('m2 ' + tag + ' 「止める」でエンジンに操作を出した');
      if (ui.app.state.phase !== 'budget') fail('m2 ' + tag + ' 先へ進んだ');
      if (j(ui.app.state) !== stAfterSpin || j(ui.app.state) !== after) fail('m2 ' + tag + ' state が止めなかったときと JSON で違う');
      if (prim().textContent !== '決めて先へ') fail('m2 ' + tag + ' 止めたあとの主ボタンが「決めて先へ」でない');
      if ($('.screen').hasAttribute('data-fx')) fail('m2 ' + tag + ' data-fx が残る');
      const sn = ui.sound.log.slice(0, ui.sound.log.length - s0).reverse().map((x) => x.name);
      const wantS = tag === '回し始めてすぐ' ? ['tick', 'stop'] : ['tick', 'stop', 'stop'];
      const wantSAll = wantS.concat(ev.jackpot ? ['jackpot'] : []).join(',');
      if (sn.join(',') !== wantSAll) fail('m2 ' + tag + ' 音の並び ' + sn.join(',') + '（' + wantSAll + ' のはず。残りをまとめて止めた stop は1回）');
      const vn = ui.vibe.log.slice(0, ui.vibe.log.length - v0).reverse().map((x) => x.name).join(',');
      if (vn !== (ev.jackpot ? 'jackpot' : '')) fail('m2 ' + tag + ' 振動 ' + vn);
      const real = e.endedAt - e.startedAt;
      note('m2 「止める」（' + tag + '）：skipped true・実際 ' + real.toFixed(0) + 'ms（予定 ' + e.ms.toFixed(0) + '）・state 同じ・エンジンに出さず・音 ' + sn.join(',') + '・タップ 回す＋止める＋決めて先へ＝3');
      // 止めたあとに待っても、あとからもう一度止まる・音が重なることがない
      const sLen = ui.sound.log.length; await sleep(expMs('budgetSpin', reduceNow(), false) + 200);
      if (ui.sound.log.length !== sLen) fail('m2 ' + tag + ' 止めたあとに音を求めた ' + (ui.sound.log.length - sLen) + ' 件');
      if (ui.motion.log.length !== m0 + 1) fail('m2 ' + tag + ' 止めたあとに演出の記録が増えた');
    }

    // (m3) 倍率：動きを減らす設定（reduce と normal を作り物で切りかえ）・早送り。ui.motion.ms と、実際に回したときの ms の両方
    for (const red of [true, false]) {
      setReduce(red);
      if (ui.motion.reduced() !== red) fail('m3 作り物の matchMedia が効かない');
      const ratioMs = (k) => ui.motion.ms(k);
      for (const k of ['budgetSpin', 'reelStagger', 'trainSpin', 'offerSpin', 'searchSpin', 'eventFlash', 'gradeSpin']) {
        if (!near(ratioMs(k), expMs(k, red, false), 1e-6)) fail('m3 ui.motion.ms(' + k + ') ' + ratioMs(k) + ' が ' + expMs(k, red, false) + ' と違う（' + (red ? 'reduce' : 'normal') + '）');
      }
      // 演出のキーに入らない秒数は倍率が掛からない（month・week・day・showOpen・perform・result）
      for (const k of ['month', 'week', 'day', 'showOpen', 'perform', 'result']) {
        if (!near(ratioMs(k), T[k] * 1000, 1e-6)) fail('m3 ui.motion.ms(' + k + ') が動きを減らす設定で変わる（変えない約束）');
      }
      ui.pace.reset(true);
      ui.pace.toggleFast();
      for (const k of ['budgetSpin', 'reelStagger']) {
        if (!near(ratioMs(k), expMs(k, red, true), 1e-6)) fail('m3 早送りの ms(' + k + ') ' + ratioMs(k) + ' が ' + expMs(k, red, true) + ' と違う（' + (red ? 'reduce' : 'normal') + '）');
      }
      for (const k of ['month', 'perform']) {
        if (!near(ratioMs(k), T[k] * 1000 / T.fastForward, 1e-6)) fail('m3 早送りの ms(' + k + ') ' + ratioMs(k) + ' が ' + (T[k] * 1000 / T.fastForward) + ' と違う');
      }
      ui.pace.reset(true);
    }
    setReduce(null);
    note('m3 ui.motion.ms：reduce と normal（作り物の matchMedia）の両方で、effectKeys ×' + T.reducedMotion + '・それ以外（month・week・day・showOpen・perform・result）は変わらず、早送りで ÷' + T.fastForward);
    if (ui.pace.fastForward !== T.fastForward) fail('m3 ui.pace.fastForward ' + ui.pace.fastForward + ' が config.timing.fastForward ' + T.fastForward + ' と違う');
    // 実際に回して比べる：reduce と normal（作り物）・早送り
    const meas = {};
    for (const [tag, red, fast] of [['reduce', true, false], ['normal', false, false], ['reduce+早送り', true, true], ['normal+早送り', false, true]]) {
      setReduce(red);
      const r = await playSpin(njs[0], { fast, keepOpen: true });
      meas[tag] = r.entry.ms;
      if (fast) { ui.pace.reset(true); }
    }
    setReduce(null);
    if (!near(meas.reduce / meas.normal, T.reducedMotion, 1e-9)) fail('m3 reduce の ms ÷ normal の ms が reducedMotion ' + T.reducedMotion + ' でない ' + (meas.reduce / meas.normal));
    if (!near(meas['normal+早送り'] / meas.normal, 1 / T.fastForward, 1e-9) || !near(meas['reduce+早送り'] / meas.reduce, 1 / T.fastForward, 1e-9)) fail('m3 早送りの ms の比が 1/fastForward でない');
    note('m3 実際に回した ms（ui.motion.log）：reduce ' + meas.reduce.toFixed(1) + '・normal ' + meas.normal.toFixed(1) + '（比 ' + (meas.reduce / meas.normal) + '）・normal+早送り ' + meas['normal+早送り'].toFixed(1) + '（比 ' + (meas['normal+早送り'] / meas.normal).toFixed(4) + '）・reduce+早送り ' + meas['reduce+早送り'].toFixed(1));
    // 結果は同じ：動きを減らす／早送り／止める／待つ のどれでも、spinBudget のあとの state が JSON で同じ（playSpin が after と比べている）
    note('FX1 どの設定でも state は、エンジンだけで spinBudget を出した結果と JSON で同じ（playSpin が毎回比べた）');

    // 画面を離れる（leave）：回っている途中に title へ
    toBudget(jps[0]);
    const m0 = ui.motion.log.length; prim().click(); await sleep(30);
    if (!ui.reel.spinning()) fail('leave 前にリールが回っていない');
    const nS = ui.sound.log.length;
    ui.show('title');
    if (ui.reel.spinning()) fail('leave のあとリールのタイマーが残る');
    const e4 = ui.motion.log[0];
    if (ui.motion.log.length !== m0 + 1 || e4.endedAt === null || !e4.skipped) fail('leave した演出の記録が閉じていない');
    await sleep(expMs('budgetSpin', reduceNow(), false) + 250);
    if (ui.sound.log.length !== nS) fail('leave のあとに音を求めた ' + ui.sound.log.slice(0, ui.sound.log.length - nS).map((x) => x.name).join(','));
    if (document.querySelector('[data-fx]')) fail('leave のあと data-fx が残る');
    note('leave（回っている途中に title へ）：ui.reel.spinning() false・記録は skipped で閉じる・待っても音の求めなし・data-fx なし');
    ui.show('title'); ui.app.state = null;
    note('エンジンに出した操作は、予算会議の spinBudget と proceed 以外になし（applyCount は playSpin ごとに確かめた）');
    ui.motion.live(false);
    if (ui.sound.created()) fail('AudioContext を作った（見本のページでは作らない）');
    return finish();
  }
  return 'MODE がありません: ' + MODE;
})()
