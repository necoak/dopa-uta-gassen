// docs/qa/fx-check.tpl.js（qa 回190。T-402 の検証で作った。演出の【動き】の確かめ。EV9・EV10。M4 のあとのタスクでも、画面ごとの節を足して使う）
//
// 使い方（式のひな形。__MODE__ を sed で替えて scratchpad に置き、shot の --eval に渡す。どの MODE も 390x844 だけ見る）：
//   SC=$SCRATCH
//   # (A) 起動の直後：全画面・全見本・?selftest で、鳴らしていない・AudioContext を作っていない・演出が動いていない（EV10。T-402 の完了条件 7 の (ii)・m5）
//   sed -e "s/__MODE__/boot/" docs/qa/fx-check.tpl.js > $SC/fx-boot.js
//   node tools/shot.mjs --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-boot.js
//   # (C) 本物の起動（srcdoc の iframe。still でない）：タップの前は locked、タップのあと本物の AudioContext で11の効果音が鳴り、長さが1.5秒以内、振動の形、
//   #   企画のルーレット（plan）の「回す」の音と振動・止まっても画面が残る・回っている途中に離れる／裏に回す（T-811。既定と --motion normal の両方）
//   sed -e "s/__MODE__/real/" docs/qa/fx-check.tpl.js > $SC/fx-real.js
//   node tools/shot.mjs plan --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-real.js
//   node tools/shot.mjs plan --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-real.js
//
//   # (D) title：サウンドの試聴と音・振動の切りかえ（T-403。回194）：m1（試聴の押す・止める・切りかえる・もどる）・m2（音の切りかえ）・m4（振動の切りかえ）・曲が自分で終わる・画面を離れる／裏に回す
//   sed -e "s/__MODE__/title/" docs/qa/fx-check.tpl.js > $SC/fx-title.js
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-title.js
//   # (E) titlereal：本物の AudioContext での試聴（iframe。タップの前は locked、タップのあと played、長さ、止める、画面を裏に回す）
//   sed -e "s/__MODE__/titlereal/" docs/qa/fx-check.tpl.js > $SC/fx-titlereal.js
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-titlereal.js
//   # (L)(M) T-406（回206）・T-811：年の進行のイベントの知らせ（flash:event。企画と本番）と音の切りかえ（year）・見本 year:flash（yearpreset）。year は既定（reduce）と --motion normal の両方
//   #   （予算会議・打診・ニュースの節（budget・preset・offer・offerpreset・news・newsreal・newspreset）は M8 で画面がなくなったので消した。docs/qa/m8-removed.md）
//   sed -e "s/__MODE__/year/" docs/qa/fx-check.tpl.js > $SC/fx-year.js
//     node tools/shot.mjs year --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-year.js
//     node tools/shot.mjs year --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-year.js
//   sed -e "s/__MODE__/yearpreset/" docs/qa/fx-check.tpl.js > $SC/fx-yearpreset.js; node tools/shot.mjs year:flash --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-yearpreset.js
//   # (N) T-407（回210）：本番（show）。本物のタイマーで通す。既定（reduce）と --motion normal の両方。show（ふつうの速さで1年目12組・約52秒）・showfast（早送りで2シード・約36秒）・
//   #   showctl（止める・早送りの切りかえ・離れる・新しいゲーム・最後の組の「結果へ」・約65秒）
//   #   showreopen（回236。勝ち組の発表を view.show.winner で描く。イベントのない描き直し・開き直しでも発表が出る。約25秒）・showpreset（show の6見本）
//   for M in show showfast showctl; do sed -e "s/__MODE__/$M/" docs/qa/fx-check.tpl.js > $SC/fx-$M.js
//     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-$M.js
//     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-$M.js; done
//   sed -e "s/__MODE__/showpreset/" docs/qa/fx-check.tpl.js > $SC/fx-showpreset.js; node tools/shot.mjs show show:mid show:ootori show:done show:grade show:luck show:legend --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-showpreset.js
//   # (O) T-408（回214）：結果と終わり（result・ending）。result（本物の「結果へ」・勇退の2回押し・ending の音と jackpot・離れてタイマーが残らない。show 画面から始める。既定と --motion normal の両方）・
//   #   resultpreset（8つの見本。静止画・音なし）。式の説明は (O) の節の頭
//   sed -e "s/__MODE__/result/" docs/qa/fx-check.tpl.js > $SC/fx-result.js
//     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-result.js
//     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-result.js
//   sed -e "s/__MODE__/resultpreset/" docs/qa/fx-check.tpl.js > $SC/fx-resultpreset.js; node tools/shot.mjs result result:warned result:fired result:retire result:ticket ending ending:retired ending:record --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-resultpreset.js
//   # 回220（T-410。M4 の全節を最終の式で回した）：どの MODE でも、finish が「CSS の動き（40ms ごとの標本）」を1行出す。動きを減らす設定（既定の shot）で @keyframes が1回でも走っていたら不合格
//   #   （--motion normal では飾りが出た画面で数が増える＝数えている対照）。showctl の「結果へ（リールの途中）」は、T-408 から result 画面が目標に届いたとき fanfare を1回鳴らすので、
//   #   fanfare の数は result.met が true なら 1・false なら 0（本番の発表の fanfare が混じれば 2 になって落ちる）
//   （本物のタイマーで1年を通す形は docs/qa/min-play.tpl.js の __TIMER__）
//   （設定の保存の【動き】（開き直してもオフのまま、?seed= で保存しない、最高記録と続きが消えない）は docs/qa/save-check.tpl.js の m10）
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
  // 回220（T-410 の完了条件 4）：CSS の動き（飾り）が動きを減らす設定で止まっているか。式のあいだ 40ms ごとに document.getAnimations() を数える。
  //   CSSAnimation（@keyframes）が1つでも走っていたら、本物の設定（shot の既定＝reduce）では不合格。CSSTransition は数だけ出す（hover などの遷移は動きを減らす設定でも許す）。
  //   --motion normal では、飾りが出た画面で 1 以上になる（数えているかの対照）。iframe（real・titlereal）の中は数えない（本体のページだけ）
  const animSeen = { anim: 0, trans: 0, names: {} };
  const animTimer = setInterval(() => {
    try {
      for (const a of document.getAnimations()) {
        if (a.playState !== 'running') continue;
        if (typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation) { animSeen.anim++; animSeen.names[a.animationName] = (animSeen.names[a.animationName] || 0) + 1; }
        else if (typeof CSSTransition !== 'undefined' && a instanceof CSSTransition) animSeen.trans++;
      }
    } catch (e) { /* 数えられなければ何もしない */ }
  }, 40);
  const finish = () => {
    clearInterval(animTimer);
    const realReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (realReduce && animSeen.anim > 0) fail('動きを減らす設定なのに CSS の動き（@keyframes）が走った ' + animSeen.anim + ' 回（' + Object.keys(animSeen.names).join('・') + '）');
    note('CSS の動き（40ms ごとの標本）：@keyframes が走っていた標本 ' + animSeen.anim + '（' + (Object.keys(animSeen.names).join('・') || 'なし') + '）・遷移 ' + animSeen.trans + '（動きを減らす設定 ' + (realReduce ? 'reduce なので 0 のはず' : 'normal') + '）');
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
  // T-811（H-082 (1)）：予算会議のリールがなくなったので、最初の抽選の画面 plan（企画のルーレット）に付け替えた。
  // 見ること：タップの前は音が鳴らず AudioContext を作らない（本物のボタン「回す」でも）／タップのあと11の効果音が鳴り長さが 1.5 秒以内／
  //   音・振動オフ／「回す」の当たりの音と振動（SSR と R）／止まったあとも画面が plan のまま（企画書17.7：ルーレットは残る）／
  //   回っている途中に離れる・裏に回すと、あとから音が鳴らない／画面を裏に回すと AudioContext が止まる／振動の形。
  //   動きを減らす設定（shot の既定）では演出なしですぐ結果（D-121）、--motion normal では回る。
  //   止まった音の並び（N stop／R stop,win／SR stop,fanfare／SSR stop,jackpot）と振動（SR・SSR は jackpot、ほかは rank）は
  //   仕様の文書にないので、いまの対応を固定する回帰の確かめ。
  if (MODE === 'real') {
    if (document.documentElement.getAttribute('data-preset') || scr() !== 'plan' || q.get('seed') !== null) return 'skip';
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
      let applies = 0; const wa = W.Dopa.engine.apply; W.Dopa.engine.apply = function () { applies++; return wa.apply(this, arguments); };
      // 音と振動の求めを全部覚える（ui.sound.log・ui.vibe.log は 50 件までで、回る音は1回の抽選でそれを超える）
      const srec = []; const vrec = [];
      const oc = U.sound.cue; U.sound.cue = function () { const h = oc.apply(this, arguments); srec.push(U.sound.log[0]); return h; };
      for (const k of ['buzz', 'tick']) { const o = U.vibe[k]; U.vibe[k] = function () { const r = o.apply(this, arguments); vrec.push(U.vibe.log[0]); return r; }; }
      // タップの前：locked
      U.sound.cue('win'); const l0 = U.sound.log[0];
      if (l0.played || l0.why !== 'locked') fail('タップの前の効果音が locked でない ' + j(l0));
      if (U.sound.created()) fail('タップの前に AudioContext を作った');
      U.vibe.buzz('rank'); const v0 = U.vibe.log[0];
      if (v0.done || !v0.why) fail('タップの前の振動が鳴っている ' + j(v0));
      else note('タップの前：効果音 ' + l0.why + '・振動 ' + v0.why + '・AudioContext なし');

      const stageNow = () => { const s = $('.screen.dr', WD); return s && s.getAttribute('data-stage'); };
      const scrW = () => WD.getElementById('app').getAttribute('data-screen');
      const toPlan = (seed) => { U.newGame(seed); U.drive((v, s) => s.phase === 'plan' && v.draw.stage === 'ready'); U.show('plan'); };
      const waitDone = async (lim) => { const t0 = performance.now(); while (performance.now() - t0 < lim) { if (stageNow() === 'done') return true; await sleep(20); } return false; };
      // 当たりの珍しさをエンジンだけで見て、SSR と R のシードを選ぶ
      const probe = (seed) => { U.newGame(seed); U.drive((v, s) => s.phase === 'plan' && v.draw.stage === 'ready'); return wa.call(W.Dopa.engine, U.app.state, U.findAction('draw')).events.find((e) => e.type === 'drawn').items[0].rarity; };
      let jp = null; let nj = null;
      for (let s = 1; s <= 80 && (!jp || !nj); s++) { const r = probe(s); if (r === 'SSR' && !jp) jp = s; if (r === 'R' && !nj) nj = s; }
      if (!jp || !nj) { fail('企画の当たりが SSR／R のシードが 1〜80 に見つからない'); return finish(); }
      const LAND = { SSR: ['stop', 'jackpot'], R: ['stop', 'win'] };
      const reduced = U.motion.reduced();
      // 本物のボタンで「回す」→ 結果になるまで。戻り：そのあとの音と振動（回っている間の tick は数える）
      async function spin(seed, label) {
        toPlan(seed);
        const s0 = srec.length; const v1 = vrec.length; const a0 = applies;
        const b = $('[data-draw]', WD);
        if (!b) { fail(label + '：「回す」のボタンがない'); return null; }
        b.click();
        const first = stageNow();
        if (reduced && first !== 'done') fail(label + '：動きを減らす設定なのに、すぐ結果でない（' + first + '）');
        if (!reduced && (first !== 'playing' || $('.screen', WD).getAttribute('data-fx') !== 'draw:plan')) fail(label + '：回っている画面にならない（' + first + '）');
        if (!await waitDone(7000)) { fail(label + '：ルーレットが止まらない'); return null; }
        const snd = srec.slice(s0);
        const vb = vrec.slice(v1);
        const ticks = snd.filter((e) => e.name === 'tick').length;
        if (reduced && ticks) fail(label + '：動きを減らす設定なのに回る音（tick）が ' + ticks + ' 回');
        if (!reduced && ticks < 10) fail(label + '：回る音（tick）が ' + ticks + ' 回しかない');
        if (applies - a0 !== 1) fail(label + '：エンジンに出した操作が ' + (applies - a0) + ' 回（1回のはず）');
        return { snd, vb, ticks, land: snd.filter((e) => e.name !== 'tick'), buzz: vb.filter((e) => e.name !== 'tick') };
      }
      const names1 = (l) => l.map((e) => e.name).join(',');
      // タップの前：鳴らさない（locked と記録するだけ）
      const r0 = await spin(jp, 'タップの前');
      if (r0) {
        if (names1(r0.land) !== LAND.SSR.join(',')) fail('タップの前の SSR の音の並び ' + names1(r0.land));
        if (r0.snd.some((e) => e.played || e.why !== 'locked')) fail('タップの前なのに鳴らした／locked でない ' + j(r0.snd.filter((e) => e.played || e.why !== 'locked')[0]));
        if (U.sound.created()) fail('タップの前の「回す」で AudioContext を作った');
        if (names1(r0.buzz) !== 'jackpot' || r0.vb.some((e) => e.done) || W.__vib.length) fail('タップの前の振動 ' + names1(r0.buzz) + '・done ' + r0.vb.some((e) => e.done) + '・vibrate ' + W.__vib.length);
        else note('タップの前の「回す」（seed ' + jp + '・SSR）：音 ' + names1(r0.land) + '（tick ' + r0.ticks + '）は全部 locked・振動なし・AudioContext なし');
      }

      // タップのあと（hasBeenActive を true にして、本物の pointerdown を文書に出す）
      W.__act = true;
      WD.dispatchEvent(new W.PointerEvent('pointerdown', { bubbles: true }));
      if (!U.sound.created()) fail('タップのあと AudioContext を作っていない');
      else note('タップのあと AudioContext を作った（state ' + W.__ctx.state + '）');
      // 11の効果音を全部（回506b：T-718 の reach で11個）：played true、長さ ≤ 1.5 秒
      const names = U.sound.names.slice();
      const want = ['tick', 'stop', 'reach', 'win', 'jackpot', 'miss', 'event', 'alarm', 'cheer', 'fanfare', 'low'];
      if (j(names.slice().sort()) !== j(want.slice().sort())) fail('効果音の名前が案の11個と違う ' + names.join(','));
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
      note('11の効果音すべて played true・長さ（秒）' + lens.join('・'));
      try { U.sound.cue('nope'); fail('知らない効果音の名前で例外が出ない'); } catch (e) { /* 期待どおり */ }
      // 音オフ・振動オフ
      U.sound.set(false); U.sound.cue('win'); const off = U.sound.log[0]; U.sound.set(true);
      if (off.played || off.why !== 'off') fail('音オフで鳴らした／理由が off でない ' + j(off));
      U.vibe.set(false); U.vibe.buzz('rank'); const voff = U.vibe.log[0]; U.vibe.set(true);
      if (voff.done || voff.why !== 'off') fail('振動オフで振動した／理由が off でない ' + j(voff));

      // タップのあとの「回す」：SSR は stop,jackpot と振動 jackpot が本当に届く。R は stop,win と rank
      for (const [seed, key, buzz] of [[jp, 'SSR', 'jackpot'], [nj, 'R', 'rank']]) {
        W.__vib.length = 0;
        const r = await spin(seed, 'タップのあと ' + key);
        if (!r) continue;
        if (names1(r.land) !== LAND[key].join(',')) fail('タップのあと ' + key + ' の音の並び ' + names1(r.land));
        if (r.snd.some((e) => !e.played)) fail('タップのあとなのに鳴らさなかった ' + j(r.snd.filter((e) => !e.played)[0]));
        const pats = W.__vib.filter((p) => Array.isArray(p) || (p && typeof p === 'object'));
        if (names1(r.buzz) !== buzz || pats.length !== 1 || j(Array.from(pats[0])) !== j(Array.from(U.vibe.patterns[buzz]))) fail(key + ' の振動が navigator.vibrate に届いていない ' + names1(r.buzz) + ' ' + j(W.__vib.slice(-3)));
        else note('タップのあとの「回す」（seed ' + seed + '・' + key + '）：tick ' + r.ticks + '・音 ' + names1(r.land) + ' を鳴らした・navigator.vibrate ' + j(Array.from(pats[0])) + (W.__vib.length > 1 ? '（ほかに区切りの短い振動 ' + (W.__vib.length - 1) + ' 回）' : ''));
        // 企画書17.7：ルーレットは残る（自動では次へ進まない。円・全部の候補・当たり1つ）
        if (key === 'SSR') {
          const a0 = applies; const n = W.Dopa.engine.view(U.app.state).wheel.options.length;
          await sleep(2500);
          const ops = $$('.dr-opts .dr-op', WD).length; const hits = $$('.dr-opts .dr-op.hit', WD).length;
          if (scrW() !== 'plan' || stageNow() !== 'done' || U.app.state.phase !== 'plan' || applies !== a0) fail('止まったあと 2.5 秒で画面が進んだ（' + scrW() + '・' + U.app.state.phase + '・操作 ' + (applies - a0) + '）');
          if (!$('.dr-wheel', WD) || ops !== n || hits !== 1) fail('止まったあと円か候補が消えた（円 ' + !!$('.dr-wheel', WD) + '・候補 ' + ops + '/' + n + '・当たり ' + hits + '）');
          else note('止まったあと 2.5 秒：plan のまま・操作 0・円あり・候補 ' + ops + '（当たり 1）。次へ行くボタンは押すまで何もしない');
        }
      }

      // 回っている途中に画面を離れる：あとから音が鳴らない・タイマーが残らない（動きを減らす設定では回らないので、見ない）
      if (!reduced) {
        toPlan(jp);
        const a0 = applies;
        $('[data-draw]', WD).click();
        await sleep(400);
        if (stageNow() !== 'playing') fail('離れる前に回っていない（' + stageNow() + '）');
        U.show('title');
        const len = srec.length;
        await sleep(4300);
        if (srec.length !== len) fail('leave のあとに音を求めた ' + names1(srec.slice(len)));
        if (scrW() !== 'title' || WD.querySelector('[data-fx]') || applies - a0 !== 1) fail('leave のあとに画面・data-fx・操作が動いた（' + scrW() + '・操作 ' + (applies - a0) + '）');
        const ent = U.motion.log[0];
        if (!ent || ent.endedAt === null || !ent.skipped || ent.name !== 'draw:plan') fail('leave した演出の記録が skipped で閉じていない ' + j(ent));
        else note('回っている途中に title へ：待っても音の求め 0・title のまま・記録 draw:plan skipped true');
      } else note('回っている途中に離れる：動きを減らす設定では回らないので見ない（normal の回で見る）');

      // 画面を裏に回す：AudioContext を止める。回っている途中なら、音なしですぐ結果になる（作り物の visibilityState）
      toPlan(jp);
      if (!reduced) { $('[data-draw]', WD).click(); await sleep(400); }
      const len2 = srec.length;
      const st0 = W.__ctx.state;
      Object.defineProperty(WD, 'visibilityState', { get: () => 'hidden', configurable: true });
      WD.dispatchEvent(new W.Event('visibilitychange'));
      await sleep(150);
      const st1 = W.__ctx.state;
      if (st0 === 'running' && st1 !== 'suspended') fail('画面を裏に回しても AudioContext が止まらない（' + st0 + ' → ' + st1 + '）');
      else note('画面を裏に回す：AudioContext ' + st0 + ' → ' + st1 + (st0 !== 'running' ? '（headless では running にならない。実機で確かめる）' : ''));
      if (!reduced) {
        if (stageNow() !== 'done') fail('裏に回しても回り続けている（' + stageNow() + '）');
        await sleep(4300);
        const extra = srec.slice(len2);
        if (extra.length) fail('裏に回したあとに音を求めた ' + names1(extra));
        else note('回っている途中に裏に回す：すぐ結果・そのあと音の求め 0');
      }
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

  // ============ (L) year：年の進行のイベントの知らせ（T-406。回206）と音の切りかえ ============
  // 使い方：sed -e "s/__MODE__/year/" docs/qa/fx-check.tpl.js > $SC/fx-year.js
  //         node tools/shot.mjs year --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-year.js            （reduce）
  //         node tools/shot.mjs year --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-year.js
  // T-811（H-082 (1)）：M8 で年の進行に出る知らせは、4月のあとの「企画ルーレット」と大晦日の「本番」の2つになった（抽選の画面は続けて開くので、
  // あいだに知らせはない）。予算会議・打診・好調・急な話・降板・不祥事の知らせはなくなった（docs/qa/m8-removed.md）。
  // 見ること（本物のタイマーで）：
  //   m1 予定のイベント（企画・本番）：年の進行の1歩（timing.month/week/day）のあと、advance は1回だけ出て、根の data-fx が flash:event、
  //      .y-flash の名前が view の次の予定（config.events のラベル）・帯「予定のイベント」・中身はその日、音 event（振動なし）、
  //      ms ＝ timing.eventFlash × 倍率、実際の長さが ms 以上 ms＋150 以内、終わったらその phase の画面・state は advance だけの結果と同じ・data-fx なし・音が増えない。
  //   m2 知らせを押すとすぐその画面（skipped true・エンジンに出さない・state 同じ・音を止めない・待っても何も増えない）。止めているあいだに押しても同じ。
  //   m4 早送りで ms が 1/3、matchMedia の作り物で反対側の倍率（reducedMotion）。知らせの途中で早送りを切りかえても出ている知らせの長さは変わらない。
  //   止める：知らせも止まる（残りを持つ）→「▶ 進める」で残りから続く。leave（知らせの途中に title へ）：タイマーなし・skipped・音を止める・待っても画面が戻らない。
  //   音の切りかえ（data-sound）：ui.sound.on() と合う・押すと切りかわる・描き直さない（知らせのタイマーはそのまま）・44px 以上・主ボタンでない。
  if (MODE === 'year') {
    if (document.documentElement.getAttribute('data-preset') || scr() !== 'year' || q.get('seed') !== null || !ui.still) return 'skip';
    const clearLogs = () => { ui.sound.log.length = 0; ui.vibe.log.length = 0; ui.motion.log.length = 0; };
    const snd = () => ui.sound.log.slice().reverse().map((e) => e.name).join(',');
    const vib = () => ui.vibe.log.slice().reverse().map((e) => e.name).join(',');
    const yst = () => ui.yearRun.state();
    const reduceNow = () => ui.motion.reduced();
    const flashEl = () => $('.y-flash');
    const txt = (el) => (el ? el.textContent.replace(/[​­]/g, '') : null);
    const mathR = Math.random; let randCalls = 0; let freshSeen = 0;
    let stopAllCalls = 0; const realStop = ui.sound.stopAll; ui.sound.stopAll = function () { stopAllCalls++; return realStop.apply(this, arguments); };
    const peek = (st) => realApply.call(E, st, E.actions(st)[0]);
    const openedOf = (r) => r.events.find((e) => e.type === 'eventOpened') || null;
    // 年の進行の1歩手前（次の advance で want に合うイベントが開く）まで進める。着いたら止めた状態の year の state
    function toBefore(seed, want) {
      ui.newGame(seed); ui.yearRun.reset(true);
      const got = ui.drive((v, st) => { if (v.year > 1) return true; if (st.phase !== 'year') return false; const ev = openedOf(peek(st)); return !!ev && want(ev, st, v); });
      return got && ui.app.state.phase === 'year' && E.view(ui.app.state).year === 1;
    }
    const find = (want, from, to) => { for (let s = from || 1; s <= (to || 80); s++) if (toBefore(s, want)) return s; return null; };
    const CASES = {
      plan: { want: (ev) => !ev.random && ev.key === 'plan', kind: 'event' },
      show: { want: (ev) => !ev.random && ev.key === 'show', kind: 'event' },
    };
    const seeds = {};
    for (const k of Object.keys(CASES)) { seeds[k] = find(CASES[k].want); if (seeds[k] === null) fail('1〜80 に ' + k + ' の1年目のシードがない'); }
    note('シード（エンジンだけで先に探した。1年目の次の advance で開く）' + j(seeds));
    ui.motion.live(true);
    if (reduceNow() !== matchMedia('(prefers-reduced-motion: reduce)').matches) fail('ui.motion.reduced() が matchMedia と違う');
    // 期待する名前と中身（view から。config.events のラベルは view.next.key で引く）
    function expectOf(base, r) {
      const vB = E.view(base); const vA = E.view(r.state);
      return { name: Dopa.config.events.find((x) => x.key === vB.next.key).label, sub: vA.date.label, band: '予定のイベント' };
    }
    // 行き先の画面が開いたときに自分で鳴らす音と振動（本番は放送のはじめの音が1つ鳴る。T-726）。知らせを通さずに同じ state の画面を開いて測る。
    // 知らせのあとの音は「知らせの event ＋ これ」になる（知らせが増やすのは event の1つだけ）
    function openingOf(seed, c) {
      if (!toBefore(seed, c.want)) return null;
      const r = peek(ui.app.state); const key = openedOf(r).key;
      if (key !== 'show') return { snd: [], vib: [] };
      ui.app.state = r.state; clearLogs(); ui.show(key);
      const got = { snd: ui.sound.log.slice().reverse().map((e) => e.name), vib: ui.vibe.log.slice().reverse().map((e) => e.name) };
      ui.show('title'); clearLogs();
      if (got.snd.length > 1) fail('本番を開いただけで音が ' + got.snd.length + ' 回（' + got.snd.join(',') + '）');
      return got;
    }
    const waitFlash = async (lim) => { const t = performance.now() + lim; while (!yst().flash && performance.now() < t) await sleep(2); return yst().flash; };
    const waitGone = async (lim) => { const t = performance.now() + lim; while (yst().flash && performance.now() < t) await sleep(2); return !yst().flash; };

    // 1つの知らせを、本物のタイマーで最後まで見る
    async function playFlash(label, caseKey, o) {
      o = o || {};
      const c = CASES[caseKey]; const seed = seeds[caseKey];
      const ex = (what) => ' [' + label + ' seed ' + seed + '] ' + what;
      const op = seed === null ? null : openingOf(seed, c);
      if (!op || !toBefore(seed, c.want)) { fail(ex('1歩手前に着かない')); return null; }
      const base = ui.app.state; const r = peek(base); const evo = openedOf(r); const afterJ = j(r.state); const E1 = expectOf(base, r);
      const vB = E.view(base); const stepMs = T[vB.period.key] * 1000 / (o.fast ? T.fastForward : 1);
      if (o.fast) { ui.pace.reset(false); ui.pace.toggleFast(); } else ui.pace.reset(false);
      resetApply(); clearLogs(); stopAllCalls = 0; randCalls = 0; Math.random = function () { randCalls++; return mathR.apply(Math, arguments); };
      ui.show('year'); stopAllCalls = 0; /* 前の画面の leave が呼ぶ stopAll は数えない */ const t0 = performance.now();
      const f = await waitFlash(stepMs + 1500); const tF = performance.now() - t0; Math.random = mathR;
      if (!f) { fail(ex('知らせが出ない（' + Math.round(stepMs + 1500) + 'ms 待った）')); ui.show('title'); return null; }
      const ms = expMs('eventFlash', reduceNow(), !!o.fast);
      // 出ている途中
      if (scr() !== 'year' || ui.app.state.phase !== evo.key) fail(ex('知らせのあいだは画面 year・state の phase は ' + evo.key + ' のはず（画面 ' + scr() + '・phase ' + ui.app.state.phase + '）'));
      if (j(ui.app.state) !== afterJ) fail(ex('知らせのときの state が advance だけの結果と違う'));
      if (applyCount.advance !== 1 || applyTotal !== 1) fail(ex('エンジンに出した操作 ' + j(applyCount) + '（advance 1回だけのはず）'));
      if (tF < stepMs - 2 || tF > stepMs + 150) fail(ex('1歩の待ち ' + tF.toFixed(0) + 'ms が timing.' + vB.period.key + '（' + stepMs + 'ms）と違う'));
      const root = $('.screen');
      const fxName = 'flash:' + c.kind;
      if (root.getAttribute('data-fx') !== fxName) fail(ex('data-fx が ' + fxName + ' でない（' + root.getAttribute('data-fx') + '）'));
      const fe = flashEl();
      if (!fe) fail(ex('.y-flash がない'));
      else {
        if (fe.getAttribute('data-flash') !== c.kind) fail(ex('data-flash が ' + c.kind + ' でない（' + fe.getAttribute('data-flash') + '）'));
        if (fe.getAttribute('data-flash-key') !== evo.key) fail(ex('data-flash-key が ' + evo.key + ' でない'));
        if (fe.getAttribute('data-mode') !== 'live') fail(ex('data-mode が live でない'));
        if (fe.classList.contains('kind-alarm') !== (c.kind === 'alarm')) fail(ex('赤（kind-alarm）が合わない'));
        if (txt($('.y-flash-name')) !== E1.name) fail(ex('知らせの名前「' + txt($('.y-flash-name')) + '」が view の「' + E1.name + '」と違う'));
        if (txt($('.y-flash-sub')) !== E1.sub) fail(ex('知らせの中身「' + txt($('.y-flash-sub')) + '」が view の「' + E1.sub + '」と違う'));
        if (txt($('.y-flash-band')).indexOf(E1.band) < 0) fail(ex('帯の字「' + txt($('.y-flash-band')) + '」に「' + E1.band + '」がない'));
        if (!reduceNow() !== fe.classList.contains('enter')) fail(ex('.enter が設定と合わない（reduced ' + reduceNow() + '・enter ' + fe.classList.contains('enter') + '）'));
        const rc = fe.getBoundingClientRect(); if (rc.left < -0.5 || rc.right > innerWidth + 0.5) fail(ex('知らせがはみ出した ' + rc.left + '〜' + rc.right));
        if ($('.y-flash [data-primary]') || fe.hasAttribute('data-primary')) fail(ex('知らせが主ボタンになっている'));
        // 知らせのあいだも、止める・早送りの行は幕より上で押せる（指で押す位置に幕が来ていない）。知らせの位置は知らせ自身が受ける
        const hit = (sel) => { const b = $(sel); if (!b) return null; const r2 = b.getBoundingClientRect(); const e2 = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2); return !!e2 && (e2 === b || b.contains(e2)); };
        if (!hit('.y-pause')) fail(ex('知らせのあいだ「止める」の位置を押すと幕が受ける（押せない）'));
        if (!hit('.y-fast')) fail(ex('知らせのあいだ「早送り」の位置を押すと幕が受ける（押せない）'));
        if (!hit('.y-flash')) fail(ex('知らせの位置を押しても知らせが受けない'));
        const decoN = $$('.fresh, .enter').filter((n) => !n.classList.contains('y-flash')).length;
        if (reduceNow() && $$('.fresh, .enter').length) fail(ex('動きを減らす設定なのに飾り（.fresh・.enter）が ' + $$('.fresh, .enter').length + ' 個ある'));
        freshSeen += decoN;
      }
      if (!yst().ticking || yst().flash.frozen) fail(ex('知らせのタイマーが動いていない・frozen'));
      if (snd() !== 'event') fail(ex('音 「' + snd() + '」（期待 event）'));
      if (vib() !== '') fail(ex('振動 「' + vib() + '」（期待 なし）'));
      if (ui.motion.log.length !== 1) fail(ex('ui.motion.log が1行でない（' + ui.motion.log.length + '）'));
      const entry = ui.motion.log[0];
      if (!entry) { fail(ex('ui.motion.log に行がない（演出を始めていない）')); await waitGone(ms + 1500); ui.show('title'); return null; }
      if (entry) {
        const wantKey = 'eventFlash';
        if (entry.name !== fxName || entry.key !== wantKey) fail(ex('motion.log の name・key が ' + fxName + '・' + wantKey + ' でない（' + entry.name + '・' + entry.key + '）'));
        if (!near(entry.ms, ms, 1e-6)) fail(ex('ms ' + entry.ms + '（期待 ' + ms + '）'));
      }
      const wantSnd = ['event'].concat(op.snd).join(','); const wantVib = op.vib.join(',');
      // 自分で消えるのを待つ
      const gone = await waitGone(ms + 1500); const tDone = performance.now() - t0;
      if (!gone) { fail(ex('知らせが消えない')); ui.show('title'); return null; }
      const len = entry.endedAt - entry.startedAt;
      if (entry.skipped) fail(ex('自分で消えたのに skipped'));
      if (len < ms - 1 || len > ms + 150) fail(ex('実際の長さ ' + len.toFixed(1) + 'ms が ms（' + ms + '）以上 +150 以内でない'));
      if (scr() !== evo.key) fail(ex('終わったあとの画面が ' + evo.key + ' でない（' + scr() + '）'));
      if (j(ui.app.state) !== afterJ) fail(ex('終わったあとの state が advance だけの結果と違う'));
      if (applyTotal !== 1) fail(ex('終わるまでにエンジンへ ' + applyTotal + ' 回操作を出した（advance の1回だけのはず）'));
      if ($('[data-fx]')) fail(ex('終わったあとも data-fx が残る'));
      if (yst().ticking || yst().flash) fail(ex('終わったあとも year のタイマー・知らせが残る'));
      await sleep(300);
      if (snd() !== wantSnd || vib() !== wantVib || applyTotal !== 1 || ui.motion.log.length !== 1) fail(ex('終わったあとの音・振動・操作・演出が違う（音 ' + snd() + '／期待 ' + wantSnd + '・振動 ' + vib() + '／期待 ' + wantVib + '・apply ' + applyTotal + '・motion ' + ui.motion.log.length + '）'));
      if (stopAllCalls) fail(ex('自分で終わったのに音を止めた（stopAll ' + stopAllCalls + ' 回。短い知らせで音が切れる）'));
      if (randCalls) fail(ex('Math.random を ' + randCalls + ' 回引いた'));
      if (o.fast) ui.pace.reset(false);
      return { label, seed, step: Math.round(tF), ms: entry.ms, len: Math.round(len), tDone: Math.round(tDone), sound: snd(), vibe: vib(), name: E1.name };
    }

    const rep = [];
    for (const k of ['plan', 'show']) { const r = await playFlash(k, k); if (r) rep.push(k + '[' + r.name + '／step ' + r.step + '／ms ' + r.ms + '／実際 ' + r.len + '／音 ' + r.sound + (r.vibe ? '／振動 ' + r.vibe : '') + ']'); }
    note('m1 本物のタイマーで2種類：' + rep.join(' ') + '。advance 1回・data-fx flash:event・名前と中身が view と同じ・音 event（振動なし）・ms=timing.eventFlash×倍率・終わったら phase の画面・state は advance だけの結果と同じ・音を止めない・待っても増えない');
    if (!reduceNow() && freshSeen === 0) fail('ふつうの設定なのに、2つの知らせのどれにも履歴の流れ方の飾り（.fresh）が付かなかった');
    note('履歴の流れ方の飾り（.fresh・.enter。知らせの出た描き直しで）：2つの知らせで ' + freshSeen + ' 個（' + (reduceNow() ? '動きを減らす設定なので 0 のはず' : 'ふつうの設定なので付く') + '）');
    // m4 早送り
    { const r = await playFlash('fast', 'plan', { fast: true }); if (r) note('m4 早送り（企画）：step ' + r.step + '（= timing.month/week/day ÷' + T.fastForward + '）・ms ' + r.ms + '（= timing.eventFlash×倍率÷' + T.fastForward + '＝' + expMs('eventFlash', reduceNow(), true) + '）・実際 ' + r.len); }
    { const r = await playFlash('fast', 'show', { fast: true }); if (r) note('m4 早送り（本番）：ms ' + r.ms + '・実際 ' + r.len + '・音 ' + r.sound); ui.show('title'); }
    // m4 倍率の反対側（matchMedia の作り物。reduce⇔normal）。行き先は企画（作り物は画面の式だけに効き CSS には効かないので、
    // 行き先が本番だと「式は normal・CSS は reduce」の混ざった画面ができ、実際にはない動きが出る）
    { const orig = reduceNow(); setReduce(!orig); const r = await playFlash('opposite', 'plan'); setReduce(null);
      if (r) note('m4 倍率の反対側（matchMedia の作り物で ' + (orig ? 'normal' : 'reduce') + ' にした）：企画の知らせ ms ' + r.ms + '（期待 ' + expMs('eventFlash', !orig, false) + '）・実際 ' + r.len + '・飾りの .enter は設定と合う'); }

    // m2 押すとすぐその画面（止めていないとき）
    async function skipCase(label, caseKey, o) {
      o = o || {};
      const c = CASES[caseKey]; const seed = seeds[caseKey]; const ex = (what) => ' [skip ' + label + ' seed ' + seed + '] ' + what;
      const op = openingOf(seed, c);
      if (!op || !toBefore(seed, c.want)) { fail(ex('1歩手前に着かない')); return; }
      const base = ui.app.state; const r = peek(base); const evo = openedOf(r); const afterJ = j(r.state);
      ui.pace.reset(false); resetApply(); clearLogs(); stopAllCalls = 0;
      ui.show('year'); stopAllCalls = 0;
      const f = await waitFlash(T[E.view(base).period.key] * 1000 + 1500);
      if (!f) { fail(ex('知らせが出ない')); ui.show('title'); return; }
      await sleep(o.after === undefined ? 100 : o.after);
      if (o.pause) { $('.y-pause').click(); await sleep(60); if (!yst().paused || yst().ticking || !yst().flash) fail(ex('止めたのに paused・ticking・flash が合わない ' + j(yst()))); }
      const sndBefore = snd(); resetApply();
      const e0 = ui.motion.log[0];
      flashEl().click(); // 本物のボタン（知らせ）
      if (scr() !== evo.key) fail(ex('押したのにすぐ ' + evo.key + ' の画面でない（' + scr() + '）'));
      if (applyTotal !== 0) fail(ex('押したらエンジンに出した ' + j(applyCount)));
      if (j(ui.app.state) !== afterJ) fail(ex('押したあとの state が押さなかったときと違う'));
      if (!e0.skipped || e0.endedAt === null) fail(ex('演出が skipped で閉じていない'));
      if (yst().flash || yst().ticking) fail(ex('押したあとも知らせ・タイマーが残る'));
      if ($('[data-fx]')) fail(ex('押したあとも data-fx が残る'));
      if (stopAllCalls) fail(ex('押したら音を止めた（stopAll ' + stopAllCalls + '）'));
      const sndAfter = [sndBefore].concat(op.snd).join(',');
      if (snd() !== sndAfter) fail(ex('押したあとの音が違う（' + snd() + '／期待 ' + sndAfter + '）'));
      await sleep(expMs('eventFlash', reduceNow(), false) + 300);
      if (scr() !== evo.key || applyTotal !== 0 || ui.motion.log.length !== 1 || snd() !== sndAfter) fail(ex('待ったあとに画面・操作・演出・音が動いた（画面 ' + scr() + '・apply ' + applyTotal + '・motion ' + ui.motion.log.length + '）'));
      // 戻ったとき：止めたまま押したなら、year も止まって戻る（前の止める状態の残り方と同じ）
      if (o.pause) { ui.show('year'); if (!yst().paused || yst().ticking) fail(ex('止めたまま押して year に戻ったのに、止まっていない')); }
      ui.pace.reset(true);
      return { len: Math.round(e0.endedAt - e0.startedAt), ms: e0.ms };
    }
    { const r = await skipCase('企画（知らせの始め）', 'plan', { after: 0 }); if (r) note('m2 押す（企画・出た直後）：すぐ plan の画面・skipped true・押してから0回の操作・state 同じ・音 event のまま止めない・待っても増えない（記録の長さ ' + r.len + 'ms）'); }
    { const r = await skipCase('企画（半ば）', 'plan', { after: expMs('eventFlash', reduceNow(), false) * 0.5 }); if (r) note('m2 押す（企画・知らせの半ばで）：同じ（記録の長さ ' + r.len + 'ms）'); }
    { const r = await skipCase('本番', 'show', { after: 100 }); if (r) note('m2 押す（本番の知らせ）：すぐ show の画面・skipped・操作0・state 同じ・音を止めない'); ui.show('title'); }
    { const r = await skipCase('止めているあいだ', 'plan', { after: 100, pause: true }); if (r) note('m2 止めているあいだに押す：すぐ plan の画面・skipped・操作0・state 同じ・year に戻ると止まったまま'); }
    // 止める：知らせも止まる → 「▶ 進める」で残りから続く
    {
      const c = CASES.plan; const seed = seeds.plan; const ex = (what) => ' [止める seed ' + seed + '] ' + what;
      if (!toBefore(seed, c.want)) fail(ex('着かない'));
      else {
        const base = ui.app.state; const r = peek(base); const afterJ = j(r.state);
        ui.pace.reset(false); resetApply(); clearLogs(); stopAllCalls = 0;
        ui.show('year');
        const f = await waitFlash(T[E.view(base).period.key] * 1000 + 1500);
        if (!f) fail(ex('知らせが出ない'));
        else {
          const ms = expMs('eventFlash', reduceNow(), false);
          const e0 = ui.motion.log[0];
          await sleep(ms * 0.4);
          $('.y-pause').click(); const tp = performance.now(); // ■ 止める
          const left0 = yst().flash.left;
          if (!yst().paused || yst().ticking || !yst().flash) fail(ex('止めたのに paused・ticking・flash が合わない ' + j(yst())));
          if (!$('.y-pause') || $('.y-pause').textContent !== '▶ 進める') fail(ex('止めたあとの主ボタンが「▶ 進める」でない'));
          if (!flashEl() || $('.screen').getAttribute('data-fx') !== 'flash:event') fail(ex('止めたあとに知らせ・data-fx が消えた'));
          if (left0 > ms * 0.65 || left0 < ms * 0.3) fail(ex('残り ' + left0.toFixed(0) + 'ms が ms の 6割前後でない（ms ' + ms + '）'));
          await sleep(ms + 400);
          if (!yst().flash || scr() !== 'year' || applyTotal !== 1 || j(ui.app.state) !== afterJ || e0.endedAt !== null) fail(ex('止めているあいだに知らせが進んだ・消えた（flash ' + !!yst().flash + '・画面 ' + scr() + '・apply ' + applyTotal + '）'));
          const held = performance.now() - tp;
          $('.y-pause').click(); // ▶ 進める
          if (yst().paused || !yst().ticking) fail(ex('「▶ 進める」のあとに進んでいない'));
          const left1 = yst().flash && yst().flash.left;
          await waitGone(ms + 800);
          const len = e0.endedAt - e0.startedAt;
          if (e0.skipped) fail(ex('止めて続けたら skipped になった'));
          if (Math.abs(len - (ms + held)) > 150) fail(ex('長さ ' + len.toFixed(0) + 'ms が ms＋止めていた時間（' + (ms + held).toFixed(0) + '）と合わない'));
          if (scr() !== 'plan' || j(ui.app.state) !== afterJ || applyTotal !== 1) fail(ex('続けたあとの画面・state・操作の数が違う（画面 ' + scr() + '・apply ' + applyTotal + '）'));
          note('止める：知らせの0.4のところで止める→残り ' + left0.toFixed(0) + 'ms（再開時 ' + (left1 !== null ? left1.toFixed(0) : '-') + '）・止めている ' + held.toFixed(0) + 'ms のあいだ知らせも data-fx も残り画面は year のまま・▶ 進める で残りから続き、長さ ' + len.toFixed(0) + 'ms（= ms ' + ms + ' ＋ 止めた時間）・skipped false・plan の画面・state は advance だけと同じ');
        }
      }
      ui.pace.reset(true);
    }
    // 知らせの途中の早送り：出ている知らせの長さは変えない
    {
      const c = CASES.plan; const seed = seeds.plan; const ex = (what) => ' [途中の早送り] ' + what;
      if (toBefore(seed, c.want)) {
        ui.pace.reset(false); clearLogs(); ui.show('year');
        const f = await waitFlash(T[E.view(ui.app.state).period.key] * 1000 + 1500);
        if (f) {
          const ms = expMs('eventFlash', reduceNow(), false); const e0 = ui.motion.log[0];
          // 知らせの 0.3・0.5・0.7 のところで早送りを切りかえる（3回）。出ている知らせの長さは変わらない（ms ＋ 数ms。切りかえのたびに残りを数え直して延びてはいけない）
          for (const frac of [0.3, 0.2, 0.2]) { await sleep(ms * frac); if (!yst().flash) break; $('.y-fast').click(); }
          if (!yst().flash && e0.endedAt === null) fail(ex('知らせが消えた'));
          await waitGone(ms * 3 + 800);
          const len = e0.endedAt - e0.startedAt;
          if (!near(e0.ms, ms, 1e-6) || len < ms - 1 || len > ms + 40) fail(ex('出ている知らせの長さが変わった（ms ' + e0.ms + '・実際 ' + len.toFixed(0) + '・期待 ' + ms + '＋数ms。早送りの切りかえ3回）'));
          note('知らせの途中で早送りを3回切りかえる：知らせは消えず、ms ' + e0.ms + '・実際 ' + len.toFixed(0) + 'ms（次の知らせから 1/' + T.fastForward + '）');
        } else fail(ex('知らせが出ない'));
      }
      ui.pace.reset(true);
    }
    // 止める・早送りの組み合わせ（qa 回207。直しの再検証で足した。長さ ＝ ms ＋ 止めていた時間。切りかえで残りを数え直して延びてはいけない。止めたまま切りかえても残りは変わらない）
    {
      const c = CASES.plan; const seed = seeds.plan; const ex = (w) => ' [組み合わせ] ' + w;
      async function run(label, startFast, steps, o) {
        o = o || {};
        if (!toBefore(seed, c.want)) { fail(ex(label + ' 1歩手前に着かない')); return; }
        ui.pace.reset(false); if (startFast) ui.pace.toggleFast(); clearLogs(); ui.show('year');
        const stepMs = T[E.view(ui.app.state).period.key] * 1000 / (startFast ? T.fastForward : 1);
        const f = await waitFlash(stepMs + 1500);
        if (!f) { fail(ex(label + ' 知らせが出ない')); ui.show('title'); return; }
        const e0 = ui.motion.log[0]; const ms = e0.ms; let held = 0; let tp = null;
        for (const st of steps) {
          if (st.w) await sleep(ms * st.w);
          if (!yst().flash) { fail(ex(label + ' 途中で知らせが消えた')); break; }
          if (st.a === 'fast') $('.y-fast').click();
          else if (st.a === 'pause') { $('.y-pause').click(); tp = performance.now(); }
          else if (st.a === 'resume') { $('.y-pause').click(); held += performance.now() - tp; tp = null; }
          else if (st.a === 'hold') { await sleep(st.ms); }
        }
        if (o.press) { const pr = yst().flash; $('.y-flash').click(); if (scr() !== 'plan' || !e0.skipped) fail(ex(label + ' 押して plan にならない・skipped でない')); note('組み合わせ ' + label + '：押したらすぐ plan'); ui.pace.reset(true); return; }
        if (tp !== null) { $('.y-pause').click(); held += performance.now() - tp; }
        await waitGone(ms * 3 + held + 800);
        const len = e0.endedAt - e0.startedAt;
        if (e0.skipped || len < ms + held - 2 || len > ms + held + 45) fail(ex(label + ' 長さ ' + len.toFixed(0) + 'ms（期待 ' + (ms + held).toFixed(0) + '＝ms ' + ms.toFixed(0) + '＋止めた ' + held.toFixed(0) + '、差 ' + (len - ms - held).toFixed(0) + '）'));
        if (scr() !== 'plan') fail(ex(label + ' 終わった画面が plan でない（' + scr() + '）'));
        note('組み合わせ ' + label + '：ms ' + ms.toFixed(0) + '・止めた ' + held.toFixed(0) + '・実際 ' + len.toFixed(0) + 'ms');
        ui.pace.reset(true);
      }
      await run('早送りで始まり、途中でふつうに戻す→また早送り→戻す', true, [{ w: 0.2, a: 'fast' }, { w: 0.2, a: 'fast' }, { w: 0.2, a: 'fast' }]);
      await run('素早い連打7回', false, [{ w: 0.25 }, { a: 'fast' }, { a: 'fast' }, { a: 'fast' }, { a: 'fast' }, { a: 'fast' }, { a: 'fast' }, { a: 'fast' }]);
      await run('止める→止めたまま切りかえ3回→進める→切りかえ', false, [{ w: 0.3, a: 'pause' }, { a: 'hold', ms: 200 }, { a: 'fast' }, { a: 'hold', ms: 100 }, { a: 'fast' }, { a: 'fast' }, { a: 'hold', ms: 150 }, { a: 'resume' }, { w: 0.2, a: 'fast' }]);
      await run('早送りで始まり、止める→ふつうに戻す→進める', true, [{ w: 0.3, a: 'pause' }, { a: 'hold', ms: 150 }, { a: 'fast' }, { a: 'resume' }]);
      await run('早送りの直後に止める・直後に進める・直後に切りかえ', false, [{ w: 0.2, a: 'fast' }, { a: 'pause' }, { a: 'resume' }, { a: 'fast' }, { a: 'pause' }, { a: 'hold', ms: 100 }, { a: 'resume' }, { a: 'fast' }]);
      await run('止めたまま切りかえて、知らせを押す', false, [{ w: 0.3, a: 'pause' }, { a: 'fast' }], { press: true });
      await run('切りかえたあとで知らせを押す', false, [{ w: 0.3, a: 'fast' }], { press: true });
    }
    // 音の切りかえ（data-sound）：知らせが出ているあいだも、押すと知らせのタイマーに触らず切りかわる
    {
      const ex = (what) => ' [音の切りかえ] ' + what;
      const c = CASES.plan; const seed = seeds.plan;
      toBefore(seed, c.want); ui.pace.reset(true); ui.show('year');
      const sb = $('.y-sound'); const on0 = ui.sound.on();
      if (!sb || sb.getAttribute('data-sound') !== (on0 ? 'on' : 'off')) fail(ex('data-sound が ui.sound.on()（' + on0 + '）と合わない'));
      const rc = sb ? sb.getBoundingClientRect() : { width: 0, height: 0 };
      if (rc.height < 44 || rc.width < 44) fail(ex('押す所が 44px 未満 ' + rc.width + 'x' + rc.height));
      if (sb && (sb.hasAttribute('data-primary') || sb.classList.contains('primary') || sb.hasAttribute('data-confirm'))) fail(ex('主ボタン・2回押しになっている'));
      if (sb && sb.closest('.actions')) fail(ex('主ボタンの行の中にある'));
      const same = sb; sb && sb.click();
      if (ui.sound.on() === on0) fail(ex('押しても ui.sound.on() が変わらない'));
      if ($('.y-sound') !== same || !same.isConnected) fail(ex('押したら描き直した（要素が替わった）'));
      if ($('.y-sound').getAttribute('data-sound') !== (ui.sound.on() ? 'on' : 'off') || $('.y-sound').textContent !== '音 ' + (ui.sound.on() ? 'オン' : 'オフ')) fail(ex('押したあとの字・data-sound が合わない'));
      $('.y-sound').click(); if (ui.sound.on() !== on0) fail(ex('もう1回押しても元に戻らない'));
      note('音の切りかえ（data-sound）：ui.sound.on()（' + on0 + '）と合う・押すと切りかわり戻る・描き直さない・' + Math.round(rc.width) + 'x' + Math.round(rc.height) + 'px・主ボタンの行の外・主ボタンでも2回押しでもない');
      // 音オフのときは知らせの音を求めない（ui.sound の見る設定。played は still・unsupported でもどのみち false）
      if (ui.sound.on()) ui.store.togglePref('sound');
      if (ui.sound.on()) fail(ex('オフにできない'));
      ui.show('year'); // 描き直したとき、字と data-sound が設定（オフ）と合う
      if ($('.y-sound').getAttribute('data-sound') !== 'off' || $('.y-sound').textContent !== '音 オフ') fail(ex('オフで描き直したのに data-sound・字がオフでない（' + $('.y-sound').getAttribute('data-sound') + '・' + $('.y-sound').textContent + '）'));
      await playFlash('音オフ', 'plan');
      const offSnd = ui.sound.log.map((e) => e.name + ':' + JSON.stringify({ played: e.played, why: e.why, reason: e.reason })).join(',');
      note('音オフのとき：知らせの音の求め ' + offSnd);
      if (ui.sound.on() !== on0) ui.store.togglePref('sound');
      if (ui.sound.on() !== on0) fail(ex('元の設定に戻せない'));
    }
    // leave：知らせの途中に title へ（タイマーなし・skipped・音を止める・待っても画面が戻らない）
    {
      const c = CASES.show; const seed = seeds.show; const ex = (what) => ' [leave seed ' + seed + '] ' + what;
      toBefore(seed, c.want); ui.pace.reset(false); resetApply(); clearLogs(); stopAllCalls = 0; ui.show('year');
      const f = await waitFlash(T[E.view(ui.app.state).period.key] * 1000 + 1500);
      if (!f) fail(ex('知らせが出ない'));
      else {
        const e0 = ui.motion.log[0]; await sleep(100); resetApply(); stopAllCalls = 0;
        ui.show('title');
        if (yst().flash || yst().ticking) fail(ex('title へ移ったのに知らせ・タイマーが残る ' + j(yst())));
        if (!e0.skipped || e0.endedAt === null) fail(ex('演出が skipped で閉じていない'));
        if ($('[data-fx]') || $('.y-flash')) fail(ex('data-fx・知らせが残る'));
        if (stopAllCalls < 1) fail(ex('音を止めていない（stopAll ' + stopAllCalls + '）'));
        const sBefore = snd();
        await sleep(expMs('eventFlash', reduceNow(), false) + 400);
        if (scr() !== 'title' || applyTotal !== 0 || snd() !== sBefore || ui.motion.log.length !== 1) fail(ex('待ったあとに画面が戻った・操作・音・演出が動いた（画面 ' + scr() + '・apply ' + applyTotal + '）'));
        note('leave（本番の知らせの途中に title へ）：知らせ・タイマーなし・skipped true・stopAll ' + stopAllCalls + ' 回・待っても title のまま・操作 0・音 ' + snd());
      }
    }
    // 新しいゲームを始めたとき（知らせの途中）：知らせを捨てる
    {
      const c = CASES.plan; const seed = seeds.plan; const ex = (what) => ' [newGame] ' + what;
      toBefore(seed, c.want); ui.pace.reset(false); clearLogs(); ui.show('year');
      const f = await waitFlash(T[E.view(ui.app.state).period.key] * 1000 + 1500);
      if (f) {
        const e0 = ui.motion.log[0]; ui.newGame(7); ui.show('title');
        if (yst().flash || yst().ticking || !e0.skipped) fail(ex('newGame・title のあとに知らせ・タイマーが残る／skipped でない'));
        await sleep(1300);
        if (scr() !== 'title') fail(ex('待ったら画面が ' + scr() + ' に変わった'));
        note('newGame→title（知らせの途中）：知らせなし・タイマーなし・待っても title のまま');
      } else fail(ex('知らせが出ない'));
    }
    ui.show('title'); ui.app.state = null;
    ui.sound.stopAll = realStop; Math.random = mathR;
    ui.motion.live(false);
    if (ui.sound.created()) fail('AudioContext を作った（見本のページでは作らない）');
    return finish();
  }
  // ============ (M) yearpreset：見本 year:flash（T-406。回206） ============
  // 使い方：sed -e "s/__MODE__/yearpreset/" docs/qa/fx-check.tpl.js > $SC/fx-yearpreset.js
  //         node tools/shot.mjs year:flash --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-yearpreset.js
  // T-811（H-082 (1)）：知らせの見本は year:flash（大晦日の本番の知らせ）の1つになった（alarm・scandal・guest は見本ごとなくなった。docs/qa/m8-removed.md）。
  // 見ること：静止画（frozen・data-fx なし・タイマーなし・音も振動もなし・AudioContext なし・待っても変わらない）、知らせの名前と中身が view と同じ、
  //   押すとエンジンに出さず state 同じのままその phase の画面へ（音なし）、音の切りかえは ui.sound.on() と合う。
  if (MODE === 'yearpreset') {
    const pr = document.documentElement.getAttribute('data-preset');
    if (pr !== 'flash' || scr() !== 'year') return 'skip';
    const PH = 'show'; // 見本の phase
    const yst = () => ui.yearRun.state();
    const st0 = j(ui.app.state); const phase = ui.app.state.phase; const v = E.view(ui.app.state);
    const fe = $('.y-flash'); const kindWant = 'event';
    if (!fe) fail('見本 ' + pr + ' に .y-flash がない');
    else {
      if (fe.getAttribute('data-mode') !== 'frozen') fail('data-mode が frozen でない');
      if (fe.getAttribute('data-flash') !== kindWant) fail('data-flash が ' + kindWant + ' でない（' + fe.getAttribute('data-flash') + '）');
      if (fe.classList.contains('enter')) fail('見本に .enter が付いている');
      const name = fe.querySelector('.y-flash-name').textContent.replace(/[​­]/g, ''); const sub = fe.querySelector('.y-flash-sub').textContent.replace(/[​­]/g, '');
      const want = Dopa.config.events.find((x) => x.key === PH).label;
      if (name !== want) fail('名前「' + name + '」が「' + want + '」でない');
      if (sub !== v.date.label) fail('中身「' + sub + '」が日付「' + v.date.label + '」でない');
      note('見本 ' + pr + '：知らせ「' + name + '」「' + sub + '」・data-mode frozen・data-flash ' + kindWant + '・phase ' + phase);
    }
    if (phase !== PH) fail('見本の phase ' + phase + '（期待 ' + PH + '）');
    if ($('.screen').hasAttribute('data-fx') || ui.motion.log.length || ui.motion.live() || yst().ticking || !yst().flash || !yst().flash.frozen) fail('見本で演出が動いている（静止画のはず）：fx ' + $('.screen').getAttribute('data-fx') + '・motion ' + ui.motion.log.length + '・' + j(yst()));
    if ($('.fresh') || $('.enter')) fail('見本に .fresh・.enter が付いている');
    if (ui.sound.log.length || ui.vibe.log.length || ui.sound.created()) fail('見本で音・振動を求めた／AudioContext を作った');
    const sb = $('.y-sound'); if (!sb || sb.getAttribute('data-sound') !== (ui.sound.on() ? 'on' : 'off')) fail('data-sound が ui.sound.on() と合わない');
    await sleep(1300);
    if (!$('.y-flash') || j(ui.app.state) !== st0 || scr() !== 'year') fail('1.3秒待ったら変わった（知らせ・state・画面）');
    note('1.3秒待っても知らせ・state・画面が同じ・音・振動・AudioContext なし・data-sound は ui.sound.on() と合う');
    resetApply();
    $('.y-flash').click();
    if (applyTotal !== 0) fail('見本の知らせを押してエンジンに出した ' + j(applyCount));
    if (j(ui.app.state) !== st0) fail('見本の知らせを押して state が変わった');
    if (scr() !== phase) fail('押したあと ' + phase + ' の画面でない（' + scr() + '）');
    if (ui.sound.log.length || ui.motion.log.length) fail('押したあとに音・演出が動いた');
    note('見本の知らせを押す：エンジンに出さず・state 同じ・' + phase + ' の画面へ・音も演出もなし');
    return finish();
  }
  // ============ (D) title：サウンドの試聴と音・振動の切りかえ（T-403 の m1・m2・m4。回194） ============
  // 使い方：sed -e "s/__MODE__/title/" docs/qa/fx-check.tpl.js > $SC/fx-title.js
  //         node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-title.js
  // （?screen=title の起動＝ui.still。曲は鳴らさないが、求めたことは ui.sound.log に music:<genre>:<tune>（why still）で残り、
  //   playing() は曲の長さのあいだ { genre, tune }。画面の「再生中」の印がそれに合うことを見る。m3 は save-check.tpl.js の m10。）
  if (MODE === 'title') {
    if (document.documentElement.getAttribute('data-preset') || scr() !== 'title' || q.get('seed') !== null || !ui.still) return 'skip';
    const PK = ui.store.prefsKey();
    const click = (s) => { const b = $(s); if (!b) { fail('ボタンがない ' + s); return false; } b.click(); return true; };
    const ons = () => $$('.tt-tune.on').map((b) => b.getAttribute('data-genre') + ':' + b.getAttribute('data-tune'));
    const face = () => document.querySelector('.screen[data-face]').getAttribute('data-face');
    const play = (g, t) => click('.tt-tune[data-genre="' + g + '"][data-tune="' + t + '"]');
    const names = () => ui.sound.log.map((e) => e.name + ':' + e.why).reverse();
    const G = Dopa.config.genres; const NT = Dopa.config.sound.tunes;
    // ---- 初め：もとの面 ----
    if (face() !== 'main' || ui.titleFace !== 'main') fail('初めの面が main でない ' + face());
    if ($$('.tt-tune').length) fail('もとの面に曲のボタンがある');
    if (j($$('[data-face-open]').map((b) => b.getAttribute('data-face-open'))) !== j(['sounds', 'howto'])) fail('もとの面の「サウンドの試聴」「遊び方」が2つでない');
    if (ui.sound.log.length || ui.vibe.log.length) fail('起動の直後に音・振動を求めている');
    const sBtn = $('[data-sound]'); const vBtn = $('[data-vibe]');
    if (!sBtn || sBtn.getAttribute('data-sound') !== (ui.sound.on() ? 'on' : 'off')) fail('音の切りかえが ui.sound.on() と合わない');
    if (ui.vibe.supported() !== !!vBtn) fail('振動の切りかえが supported() と合わない（supported ' + ui.vibe.supported() + '・ボタン ' + !!vBtn + '）');
    if (ui.sound.on() !== true || ui.vibe.on() !== true) fail('初めの値がどちらもオンでない（D-056 (2)）');
    // 44px 以上（U6）
    for (const b of $$('.tt-pref, .tt-tool, .actions button')) { const r = b.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) fail('タップする場所が44px未満 ' + b.textContent + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); }
    note('もとの面：音・振動の切りかえ（振動は supported ' + ui.vibe.supported() + '）、「サウンドの試聴」「遊び方」。初めの値はどちらもオン、起動の直後に求めた音・振動なし、タップする場所は44px以上');

    // ---- m1：試聴 ----
    click('[data-face-open="sounds"]');
    if (face() !== 'sounds' || ui.titleFace !== 'sounds') fail('m1 「サウンドの試聴」で面が sounds にならない');
    if ($$('.tt-genre').length !== G.length || $$('.tt-tune').length !== G.length * NT) fail('m1 ジャンル×曲のボタンの数 ' + $$('.tt-genre').length + '×' + $$('.tt-tune').length);
    if (j($$('.tt-genre-label').map((e) => e.textContent)) !== j(G.map((g) => g.label))) fail('m1 ジャンルの名前が config.genres の label と違う');
    if (ui.music.playing() || ons().length) fail('m1 試聴の面を開いただけで曲が鳴っている印');
    const back = $('[data-back]');
    if (!back || back.textContent !== 'もどる' || !back.hasAttribute('data-primary')) fail('m1 主ボタン「もどる」がない');
    const n0 = ui.sound.log.length;
    play('enka', 2);
    if (ui.sound.log.length !== n0 + 1 || ui.sound.log[0].name !== 'music:enka:2') fail('m1 演歌の曲2を押して ui.sound.log[0] が music:enka:2 でない ' + j(ui.sound.log[0]));
    if (ui.sound.log[0].played || ui.sound.log[0].why !== 'still') fail('m1 見本の起動なのに鳴らしている／理由が still でない ' + j(ui.sound.log[0]));
    if (j(ui.music.playing()) !== j({ genre: 'enka', tune: 2 })) fail('m1 playing() が演歌の曲2でない ' + j(ui.music.playing()));
    if (j(ons()) !== j(['enka:2'])) fail('m1 「再生中」の印が演歌の曲2の1つだけでない ' + j(ons()));
    if ($('.tt-tune.on .tt-tune-on') && getComputedStyle($('.tt-tune.on .tt-tune-on')).display === 'none') fail('m1 「再生中」の文字が見えない');
    if ($('.tt-tune.on').textContent.indexOf('再生中') < 0) fail('m1 押している曲のボタンに「再生中」の文字がない');
    if ($('.tt-tune.on').getAttribute('aria-pressed') !== 'true') fail('m1 aria-pressed が true でない');
    note('m1 演歌の曲2：sound.log[0] music:enka:2（why still・played false）、playing() { enka, 2 }、「再生中」は1つだけ');
    const nAfter1 = ui.sound.log.length;
    play('enka', 2); // 同じボタン→止まる
    if (ui.music.playing() !== null || ons().length) fail('m1 同じボタンをもう一度押しても止まらない ' + j(ui.music.playing()) + j(ons()));
    if (ui.sound.log.length !== nAfter1) fail('m1 止めただけなのに音を求めた（log が増えた）');
    note('m1 同じボタンをもう一度 → playing() null・印なし・新しい求めなし');
    play('enka', 2); play('y10', 1); // 切りかえ
    if (ui.sound.log[0].name !== 'music:y10:1' || j(ui.music.playing()) !== j({ genre: 'y10', tune: 1 }) || j(ons()) !== j(['y10:1'])) fail('m1 2010年代の曲1に切りかわらない ' + j(ui.music.playing()) + j(ons()));
    else note('m1 演歌の曲2 → 2010年代の曲1：log[0] music:y10:1、playing() y10:1、印は1つ（切りかわる）');
    // すべての曲のボタン：押すと求めた名前が music:<genre>:<tune>、いつも1つだけ
    const bad = [];
    for (const g of G) for (let t = 1; t <= NT; t++) {
      play(g.key, t);
      if (ui.sound.log[0].name !== 'music:' + g.key + ':' + t || j(ons()) !== j([g.key + ':' + t]) || j(ui.music.playing()) !== j({ genre: g.key, tune: t })) bad.push(g.key + ':' + t);
    }
    if (bad.length) fail('m1 押した曲と求めた曲・印が合わない ' + bad.join(','));
    else note('m1 21個のボタンを順に押す：求めた名前・playing()・印がどれも押した曲と同じ（いつも1つ）');
    // もどる：鳴っていない、タイトルの面
    click('[data-back]');
    if (ui.music.playing() !== null) fail('m1 「もどる」のあと playing() が null でない ' + j(ui.music.playing()));
    if (face() !== 'main' || ui.titleFace !== 'main') fail('m1 「もどる」でもとの面に戻らない ' + face());
    if ($$('.tt-tune').length) fail('m1 戻ったのに曲のボタンが残る');
    note('m1 「もどる」→ playing() null・もとの面（data-face main・ui.titleFace main）');

    // 曲が自分で終わる（いちばん短い曲を本物の時間で待つ）：印が消える
    const shortest = Math.min(...G.map((g) => Math.min(...[1, 2, 3].map((t) => ui.music.compose(g.key, t).length))));
    click('[data-face-open="sounds"]');
    const gShort = G.map((g) => [1, 2, 3].map((t) => [g.key, t, ui.music.compose(g.key, t).length])).flat().sort((a, b) => a[2] - b[2])[0];
    play(gShort[0], gShort[1]);
    if (j(ons()) !== j([gShort[0] + ':' + gShort[1]])) fail('自然な終わり：始めの印がない');
    await sleep((gShort[2] + 0.9) * 1000);
    if (ui.music.playing() !== null || ons().length) fail('自然な終わり：' + gShort[2].toFixed(1) + ' 秒の曲が終わっても印が残る／playing() が残る ' + j(ui.music.playing()) + j(ons()));
    else note('自然な終わり：いちばん短い曲（' + gShort[0] + ':' + gShort[1] + '、' + gShort[2].toFixed(1) + ' 秒）が終わると playing() null・印が消える（' + shortest.toFixed(1) + ' 秒）');

    // 画面を離れる／裏に回す：曲が止まり、印が消える
    play('y00', 2);
    ui.show('title'); // 同じ画面でも leave が呼ばれる
    if (ui.music.playing() !== null) fail('leave：ui.show("title") のあと playing() が残る');
    if (face() !== 'sounds' || ons().length) fail('leave：面が sounds のまま印だけが消えるはず ' + face() + j(ons()));
    else note('leave（ui.show("title")）：playing() null・面は sounds のまま・印なし');
    play('y00', 2);
    const vsDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    if (ui.music.playing() !== null || ons().length) fail('画面を裏に回しても曲が止まらない ' + j(ui.music.playing()) + j(ons()));
    else note('画面を裏に回す（visibilitychange hidden）：playing() null・印が消える');
    void vsDesc;

    // ---- m2：音の切りかえ（試聴の面の右上と、もとの面の右上は同じ設定） ----
    play('now', 3);
    if (!click('[data-sound]')) return finish();
    if ($('[data-sound]').getAttribute('data-sound') !== 'off' || ui.sound.on() !== false) fail('m2 音を切りかえても data-sound が off／ui.sound.on() が false でない');
    if (ui.music.playing() !== null || ons().length) fail('m2 音をオフにしたのに鳴っている曲が止まらない／印が残る');
    if ($('.tt-off') && $('.tt-off').hidden) fail('m2 音がオフのとき「音がオフです」の知らせが出ない');
    const nOff = ui.sound.log.length;
    ui.sound.cue('win');
    if (ui.sound.log[0].why !== 'off' || ui.sound.log.length !== nOff + 1) fail('m2 オフのあとの cue が why off でない ' + j(ui.sound.log[0]));
    play('kayo', 1);
    if (ui.sound.log[0].name !== 'music:kayo:1' || ui.sound.log[0].why !== 'off' || ui.sound.log[0].played) fail('m2 オフのあとの曲の求めが why off でない ' + j(ui.sound.log[0]));
    if (ui.music.playing() !== null || ons().length) fail('m2 音がオフなのに曲が鳴っている印が出る ' + j(ui.music.playing()) + j(ons()));
    else note('m2 音を切りかえ：data-sound off・ui.sound.on() false・cue と曲の求めは why off、playing() null・「再生中」の印なし・「音がオフです」が出る');
    click('[data-back]');
    if ($('[data-sound]').getAttribute('data-sound') !== 'off') fail('m2 もとの面の data-sound が off のまま保たれない');
    click('[data-sound]');
    if ($('[data-sound]').getAttribute('data-sound') !== 'on' || ui.sound.on() !== true) fail('m2 もう一度押しても on に戻らない');
    else note('m2 もとの面でも同じ設定（off のまま）、もう一度押すと on・ui.sound.on() true');

    // ---- m4：振動の切りかえ ----
    if (ui.vibe.supported()) {
      click('[data-vibe]');
      if ($('[data-vibe]').getAttribute('data-vibe') !== 'off' || ui.vibe.on() !== false) fail('m4 振動を切りかえても data-vibe が off／ui.vibe.on() が false でない');
      const nv = ui.vibe.log.length;
      ui.vibe.buzz('rank');
      if (ui.vibe.log.length !== nv + 1 || ui.vibe.log[0].why !== 'off' || ui.vibe.log[0].done) fail('m4 オフのあとの buzz が why off でない ' + j(ui.vibe.log[0]));
      else note('m4 振動を切りかえ：data-vibe off・ui.vibe.on() false・buzz は why off');
      click('[data-vibe]');
      if ($('[data-vibe]').getAttribute('data-vibe') !== 'on' || ui.vibe.on() !== true) fail('m4 もう一度押しても on に戻らない');
    } else note('m4 この端末は navigator.vibrate がない（振動の切りかえは出さない）');
    // iPhone の Safari は navigator.vibrate がない：振動の切りかえを出さない（音の切りかえは残る）。vibrate を消して描き直し、戻す
    {
      Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true, writable: true });
      ui.show('title');
      const gone = ui.vibe.supported() === false && !$('[data-vibe]') && !!$('[data-sound]');
      const nv = ui.vibe.log.length; ui.vibe.buzz('rank');
      const unsup = ui.vibe.log[0].why === 'unsupported' && ui.vibe.log.length === nv + 1;
      delete navigator.vibrate;
      ui.show('title');
      if (!gone) fail('iPhone 相当（navigator.vibrate なし）で振動の切りかえが出る／音の切りかえが消える（supported ' + ui.vibe.supported() + '）');
      else if (!unsup) fail('iPhone 相当で buzz が why unsupported でない ' + j(ui.vibe.log[0]));
      else note('iPhone 相当（navigator.vibrate を消す）：supported() false・振動の切りかえ（data-vibe）なし・音の切りかえはある・buzz は why unsupported。戻すと振動の切りかえが出る（' + !!$('[data-vibe]') + '）');
    }
    // この起動は保存を止めている：切りかえても prefs を書かない
    try { if (localStorage.getItem(PK) !== null || localStorage.length) fail('?screen= の起動で localStorage に書いた ' + localStorage.length + ' 件'); else note('?screen= の起動：切りかえを何度押しても localStorage に何も書かない'); } catch (e) { /* 使えない */ }

    // ---- 遊び方の面 ----
    click('[data-face-open="howto"]');
    if (face() !== 'howto' || !$('.scroll.tt-howto') || $$('.tt-howto-part').length < 5) fail('遊び方の面が開かない／見出しが5つ未満');
    if ($$('[data-sound],[data-vibe]').length) fail('遊び方の面に切りかえがある');
    const nHowto = $$('.tt-howto-part').length;
    const hb = $('[data-back]'); const hr = hb.getBoundingClientRect();
    if (!hb || hb.textContent !== 'もどる' || Math.abs(hr.bottom - innerHeight) > 40) fail('遊び方の面の「もどる」がいちばん下でない');
    click('[data-back]');
    if (face() !== 'main') fail('遊び方から「もどる」でもとの面に戻らない');
    else note('遊び方：見出し ' + nHowto + ' 個（.scroll）→ もどる → もとの面');

    if (ui.sound.created()) fail('AudioContext を作った（見本のページでは作らない）');
    if (ui.sound.log.some((e) => e.played) || ui.vibe.log.some((e) => e.done)) fail('見本のページで鳴らした／振動した');
    if (ui.sound.on() !== true || ui.vibe.on() !== true) { ui.sound.set(true); ui.vibe.set(true); }
    ui.music.stop();
    return finish();
  }
  // ============ (E) titlereal：本物の AudioContext での試聴（T-403 の完了条件 9 の m1 の音の側。回194。iframe で still でない起動） ============
  if (MODE === 'titlereal') {
    if (document.documentElement.getAttribute('data-preset') || scr() !== 'title' || q.get('seed') !== null) return 'skip';
    const KEY = Dopa.config.storage.key;
    const html = '<!DOCTYPE html>' + document.documentElement.outerHTML.replace(/^<html([^>]*)>/, (m, attrs) => '<html' + attrs.replace(/\sdata-(ready|selftest|preset|error)="[^"]*"/g, '') + '>');
    const PRE = 'window.__errs=[];addEventListener("error",function(e){__errs.push(String(e.message))});'
      + 'var __ce=console.error;console.error=function(){__errs.push("console.error "+Array.prototype.join.call(arguments," "));return __ce.apply(console,arguments)};'
      + 'var __cw=console.warn;console.warn=function(){__errs.push("console.warn "+Array.prototype.join.call(arguments," "));return __cw.apply(console,arguments)};'
      + 'window.__act=false;Object.defineProperty(navigator,"userActivation",{get:function(){return{hasBeenActive:window.__act,isActive:window.__act}},configurable:true});'
      + 'window.__stops=[];window.__oscs=0;window.__ctx=null;window.__ctxs=0;'
      + 'var __AC=window.AudioContext;if(__AC){window.AudioContext=function(){var c=new __AC();window.__ctx=c;window.__ctxs++;return c}}'
      + 'var __os=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(){window.__oscs++;return __os.apply(this,arguments)};'
      + 'var __oe=OscillatorNode.prototype.stop;OscillatorNode.prototype.stop=function(t){window.__stops.push(t);return __oe.apply(this,arguments)};'
      + 'var __bs=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(t,o,d){window.__stops.push((t||0)+(d===undefined?1:d));return __bs.apply(this,arguments)};';
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;border:0;opacity:0;pointer-events:none';
    f.srcdoc = html.replace('<head>', '<head><script>' + PRE + '<\/script>');
    document.body.appendChild(f);
    for (let i = 0; i < 200; i++) { await sleep(25); const d = f.contentDocument; if (d && d.documentElement && d.documentElement.getAttribute('data-ready') === '1' && f.contentWindow.Dopa) break; }
    const W = f.contentWindow; const U = W.Dopa.ui; const WD = W.document;
    const wq = (s) => WD.querySelector(s); const wqa = (s) => Array.from(WD.querySelectorAll(s));
    const tune = (g, t) => wq('.tt-tune[data-genre="' + g + '"][data-tune="' + t + '"]');
    const wons = () => wqa('.tt-tune.on').map((b) => b.getAttribute('data-genre') + ':' + b.getAttribute('data-tune'));
    try {
      if (U.still !== false || U.params.selftest) fail('iframe が確かめる起動（still）になっている');
      wq('[data-face-open="sounds"]').click();
      if (U.titleFace !== 'sounds') fail('試聴の面が開かない');
      // タップの前（locked）：求めたことは残るが鳴らさず、AudioContext を作らない
      tune('enka', 2).click(); // ※ click() は文書の click を出すので、unlock が試される。activation が false の作り物なので作らない
      const l0 = U.sound.log[0];
      if (l0.name !== 'music:enka:2' || l0.played || l0.why !== 'locked') fail('タップの前の曲の求めが locked でない ' + j(l0));
      if (U.sound.created() || W.__ctxs) fail('タップの前に AudioContext を作った');
      note('タップの前：music:enka:2 は why ' + l0.why + '・played false・AudioContext なし（playing() ' + j(U.music.playing()) + '）');
      tune('enka', 2).click();
      if (U.music.playing() !== null) fail('同じボタンで止まらない');
      // タップのあと：本物の AudioContext で鳴る
      W.__act = true;
      WD.dispatchEvent(new W.PointerEvent('pointerdown', { bubbles: true }));
      if (!U.sound.created() || W.__ctxs !== 1) fail('タップのあと AudioContext を1つ作っていない（' + W.__ctxs + '）');
      const song = U.music.compose('kayo', 1);
      W.__oscs = 0; W.__stops.length = 0;
      const t0 = W.__ctx.currentTime;
      tune('kayo', 1).click();
      const l1 = U.sound.log[0];
      if (l1.name !== 'music:kayo:1' || !l1.played || l1.why) fail('タップのあとの曲が played でない ' + j(l1));
      await sleep(150);
      const ctxState = W.__ctx.state; // headless では本物のユーザー操作がないので running にならない（suspended のまま）。ここは情報だけ（実機で確かめる：device-check）
      if (W.__oscs < song.notes.length + song.backing.length) fail('発振器の数 ' + W.__oscs + ' がメロディ ' + song.notes.length + ' ＋ 伴奏 ' + song.backing.length + ' より少ない');
      const lastStop = Math.max.apply(null, W.__stops) - t0;
      if (!(lastStop >= song.length - 0.3 && lastStop <= song.length + 1.2)) fail('いちばん遅い音の止める時刻が曲の長さ ' + song.length.toFixed(2) + ' 秒と合わない（' + lastStop.toFixed(2) + ' 秒）');
      if (j(wons()) !== j(['kayo:1']) || j(U.music.playing()) !== j({ genre: 'kayo', tune: 1 })) fail('「再生中」の印・playing() が kayo:1 でない');
      else note('タップのあと：kayo:1 が played true・AudioContext ' + ctxState + '（headless は suspended が普通）・発振器 ' + W.__oscs + ' 個（メロディ ' + song.notes.length + ' ＋ 伴奏 ' + song.backing.length + ' ＋ 太鼓）・いちばん遅い止める時刻 ' + lastStop.toFixed(2) + ' 秒（曲 ' + song.length.toFixed(2) + ' 秒）');
      // 切りかえ：ctx は1つのまま
      tune('y90', 2).click();
      if (j(U.music.playing()) !== j({ genre: 'y90', tune: 2 }) || j(wons()) !== j(['y90:2']) || W.__ctxs !== 1) fail('切りかえで y90:2 にならない／AudioContext が増えた');
      else note('切りかえ：kayo:1 → y90:2（played ' + U.sound.log[0].played + '）、AudioContext は1つのまま');
      // 画面を裏に回す：曲が止まり ctx が suspend する。戻っても勝手に鳴り出さず、次のタップで再開して鳴る
      Object.defineProperty(WD, 'visibilityState', { get: () => 'hidden', configurable: true });
      WD.dispatchEvent(new W.Event('visibilitychange'));
      await sleep(150);
      if (U.music.playing() !== null || wons().length) fail('裏に回しても曲が止まらない／印が残る');
      const stHidden = W.__ctx.state;
      if (ctxState === 'running' && stHidden !== 'suspended') fail('裏に回しても AudioContext が suspended にならない（' + stHidden + '）');
      const nLog = U.sound.log.length;
      delete WD.visibilityState;
      WD.dispatchEvent(new W.Event('visibilitychange'));
      await sleep(100);
      if (U.sound.log.length !== nLog || U.music.playing() !== null) fail('戻っただけで勝手に鳴り出した');
      tune('now', 3).click(); // 次のタップ：unlock が resume する
      await sleep(150);
      if (!U.sound.log[0].played || U.music.playing() === null) fail('戻ってから次のタップで曲を求めても鳴らさない（played ' + U.sound.log[0].played + '）');
      else note('画面を裏に回す：曲が止まり（playing null・印なし）、AudioContext ' + ctxState + ' → ' + stHidden + '（headless は変わらない）。戻っただけでは鳴り出さず、次のタップ（now:3）で曲を求めると played true（再開して running になるかは実機）');
      // 音をオフにすると止まる（保存先に書かないよう、ui.sound.set を直接）
      U.sound.set(false);
      if (U.music.playing() !== null || wons().length) fail('音をオフにしても曲が止まらない');
      U.sound.set(true);
      // もどる：止まる
      tune('y00', 1).click();
      wq('[data-back]').click();
      if (U.music.playing() !== null || U.titleFace !== 'main') fail('「もどる」で止まらない／もとの面に戻らない');
      else note('「もどる」：曲が止まり、もとの面（音をオフにすると止まることも確認）');
      if (W.__errs.length) fail('iframe の例外・console の警告とエラー ' + W.__errs.slice(0, 2).join(' | '));
    } finally {
      try { if (W.Dopa && W.Dopa.ui.music) W.Dopa.ui.music.stop(); } catch (e) { /* 何もしない */ }
      f.remove();
      try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.prefs'); } catch (e) { /* 使えない */ }
    }
    try { if (localStorage.length) fail('保存が残っている'); } catch (e) { /* 使えない */ }
    return finish();
  }
  // ============ (N) show：本番（T-407。回210。EV9）============
  // 使い方：MODE を show（ふつうの速さで1年の本番を通す。本物のタイマー）・showfast（早送りで通す）・showctl（止める・早送りの切りかえ・離れる・新しいゲーム・
  //   最後の組の「結果へ」）・showpreset（show の7見本）に替えて、shot の --eval に渡す。show・showfast・showctl は
  //     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-show.js        （既定＝reduce と、--motion normal の両方）
  //   showpreset は node tools/shot.mjs show show:mid show:ootori show:done show:grade show:luck show:legend --no-build --sizes 390x844 --eval ...
  //   show は1回が約55秒、showctl は約60秒（1回の --eval の上限は300秒）。
  // 見ること：組ごとに、perform の間が timing.perform（早送りは 1/3）のまま・gradeSpin が間の中・曲が view の歌手のジャンルと曲で seconds が間を超えない・
  //   reel:grade の ms が config.timing.gradeSpin × 倍率で実際もそれに近い・止まった字が performed.grade・出来の音と振動・伝説の名演の jackpot と legend・
  //   全員のあとの勝ち組の発表と fanfare・「結果へ」の1タップ。結果（state）は、エンジンだけで同じ操作をしたときと JSON で同じ。
  //   回404-1（T-620。D-072 (k2)）：全員のあとは知らせだけの画面（目印・data-notice-ms ＝ noticeHold（早送りは 1/3）・「まもなく結果へ進む」の1行・タイマー）。通しは2つの終わり方を見る：
  //   「押す」（待ちの 0.4 の時点では進んでいない → 主ボタン「結果へ」で proceed 1回 → 待ちの時間が過ぎても2回目の proceed がない）と
  //   「触らない」（予定の時間で自分で proceed 1回 → 結果へ）。show は「押す」（ふつうの速さ）、showfast は seed 3 が「触らない」・seed 1 が「押す」。
  //   showctl は発表のあとに画面を離れたら進まないことも見る。showpreset の done は目印と1行があってタイマーがないこと、legend は全員が歌う前であること。
  const SHOW_MODES = ['show', 'showfast', 'showctl', 'showreopen', 'showpreset'];
  if (SHOW_MODES.indexOf(MODE) >= 0) {
    const app = document.getElementById('app');
    const SS = () => ui.showRun.state();
    const CUE = { flop: 'miss', normal: 'stop', good: 'win', great: 'cheer', legend: 'jackpot' }; // 完了条件2（企画書の出来の音）
    const gLabel = (k) => Dopa.config.grades.find((g) => g.key === k).label;
    const snd = () => ui.sound.log.slice().reverse().map((e) => e.name);
    const vib = () => ui.vibe.log.slice().reverse().map((e) => e.name);
    const clearLogs = () => { ui.sound.log.length = 0; ui.vibe.log.length = 0; };
    const reelAttr = () => { const r = $('.sh-reel'); return r ? r.getAttribute('data-reel') : null; };
    const fxAttr = () => $('.screen') ? $('.screen').getAttribute('data-fx') : null;
    const waitFor = async (cond, lim, step) => { const t = performance.now() + lim; while (!cond() && performance.now() < t) await sleep(step || 4); return !!cond(); };
    const P = []; const proceeds = [];
    const prevApply = E.apply;
    E.apply = function (state, action) {
      const r = prevApply.apply(this, arguments);
      if (action.type === 'perform') P.push({ t: performance.now(), ev: r.events.find((e) => e.type === 'performed') || null, ended: r.events.find((e) => e.type === 'showEnded') || null, fast: ui.pace.fast() });
      if (action.type === 'proceed') proceeds.push(performance.now());
      return r;
    };
    const songs = []; const realPlay = ui.music.play;
    ui.music.play = function (g, t, o) { songs.push({ genre: g, tune: t, seconds: o && o.seconds, at: performance.now() }); return realPlay.apply(this, arguments); };
    // 出来のリールが止まった瞬間の字（done を呼ぶ直前の箱の字と、止める字として渡された値）。止まった直後に札へ描き直すので、あとからは見えない
    const reelStops = []; const realSpin = ui.reel.spin;
    ui.reel.spin = function (boxes, finals, key, done, opts) {
      const wrapped = function () { reelStops.push({ text: boxes[0].textContent, attr: boxes[0].getAttribute('data-reel'), final: finals[0], key }); return done && done.apply(this, arguments); };
      return realSpin.call(this, boxes, finals, key, wrapped, opts);
    };
    const startShow = (seed) => {
      ui.pace.reset(true); ui.newGame(seed);
      if (!ui.drive(ui.at('show', 1))) throw new Error('seed ' + seed + ' の 1年目の本番に着かない');
      ui.show('show');
      P.length = 0; songs.length = 0; proceeds.length = 0; reelStops.length = 0; resetApply(); clearLogs(); ui.motion.log.length = 0;
    };
    // 早送りのボタン（回451-1）：字はいつも「早送り ×3」。早送りのあいだだけ「オン」が足され aria-pressed="true"。実際の速さ（ui.pace.fast）と合う
    const fastBtnIs = (fast, what) => {
      const b = $('.sh-fast');
      const want = '早送り ×' + T.fastForward + (fast ? 'オン' : '');
      const got = b ? [b.textContent, b.getAttribute('aria-pressed'), ui.pace.fast()] : null;
      if (!got || got[0] !== want || got[1] !== String(fast) || got[2] !== fast) fail('早送りのボタン（' + what + '）：字・aria-pressed・速さが ' + JSON.stringify(got) + '（期待 ' + JSON.stringify([want, String(fast), fast]) + '）');
    };
    // エンジンだけで、いまの state から全員が歌って proceed したときの state（JSON）
    const refEnd = (st0json, nPerform, withProceed) => {
      let st = JSON.parse(st0json);
      for (let k = 0; k < nPerform; k++) st = realApply.call(E, st, E.actions(st).find((a) => a.type === 'perform')).state;
      if (withProceed) st = realApply.call(E, st, E.actions(st).find((a) => a.type === 'proceed')).state;
      return j(st);
    };
    if (MODE !== 'showpreset') ui.motion.live(true); // 見本は live にする前の静止画を見る
    const reduced = ui.motion.reduced();
    const seedShow = 32; // 1年目の7組目で伝説の名演が出る（この式が自分で確かめる）。回596（T-811）：M8 の抽選の演出などで乱数の通り道が変わり seed 10 では出なくなったので seed 32 に替えた（seed 1〜600 を ui.drive と同じ進め方でエンジンから探した。7組目だけに出るのは 32・129・178・194・270・310・386・441・463・497・508）。前の経緯：回562-1（T-739）：歌手選びを4回に分けて乱数の通り道が変わり seed 8 では出なくなったので seed 10 に替えた（seed 1〜240 を ui.drive で同じ進め方にしてブラウザで探した。7組目だけに出るのは 10・13・20・87・93・106・113・117・187・217・229・230）。前の経緯：回425（T-704）：急上昇・今年の話題で乱数の通り道が変わり seed 8 では出なくなったので seed 61 に替えた（seed 1〜200 を ui.drive と同じ進め方＝year は先頭の操作・ほかは balanced の AI でエンジンから探し、伝説の名演が7組目だけに出る最初のシード。ほかは 74・107・137・144）。回326：T-606（開いたときにおすすめを選ぶ）で乱数の通り道が変わり、前の seed 4 では出なくなったので seed 3 に替えた（seed 1〜60 を ui.drive で探して決めた。同じ「7組目」） 回418（T-703）：声がけ会議で乱数の通り道が変わり seed 3 では出なくなったので seed 8 に替えた（seed 1〜200 を同じ進め方でエンジンから探した。同じ「7組目」） 回506b（T-716・16.8）：出演交渉のスロットで乱数の通り道が変わり seed 61 では出なくなったので seed 8 に戻した（seed 1〜240 を同じ進め方でエンジンから探し、7組目だけに出るのは 8・52・144）

    // ---- 1年の本番を通して、組ごとに確かめる（show・showfast） ----
    const holdMsOf = (fast) => (T.noticeHold * 1000) / (fast ? T.fastForward : 1); // 知らせだけの画面の待ち（動きを減らす設定でも縮めない）
    async function runPass(fastStart, seed, ending) {
      startShow(seed);
      const st0 = j(ui.app.state);
      const total = E.view(ui.app.state).show.total;
      if (fastStart) $('.sh-fast').click();
      if (ui.pace.fast() !== fastStart) fail('早送りが ' + fastStart + ' でない');
      fastBtnIs(fastStart, '本番の始め');
      const t0 = performance.now();
      $('.sh-pause').click(); // ▶ 進める
      if (ui.pace.paused()) fail('進めても paused のまま');
      const rows = []; const bad = [];
      const wantWait = (fast) => (T.perform * 1000) / (fast ? T.fastForward : 1);
      for (let i = 0; i < total; i++) {
        if (!(await waitFor(() => P.length > i, 9000, 3))) { bad.push((i + 1) + '組目の perform が来ない'); break; }
        const p = P[i]; const tp = p.t;
        const gap = i === 0 ? tp - t0 : tp - P[i - 1].t;
        const wantGap = i === 0 ? (T.showOpen * 1000) / (fastStart ? T.fastForward : 1) : wantWait(P[i - 1].fast);
        if (gap < wantGap - 5 || gap > wantGap + 90) bad.push((i + 1) + '組目の前の間 ' + gap.toFixed(0) + '（予定 ' + wantGap + '）');
        if (!p.ev || p.ev.index !== i) bad.push((i + 1) + '組目の performed.index ' + (p.ev && p.ev.index));
        await sleep(fastStart ? 20 : 50);
        const v = E.view(ui.app.state);
        const sg = v.singers.find((x) => x.id === p.ev.singerId);
        // 回っている途中
        const fx = fxAttr(); const rl = reelAttr();
        if (fx !== 'reel:grade') bad.push((i + 1) + '組目 回っている途中の data-fx が ' + fx);
        if (rl !== 'spinning') bad.push((i + 1) + '組目 data-reel が ' + rl);
        const card = $('.sh-now');
        if (!card || Number(card.getAttribute('data-singing')) !== i) bad.push((i + 1) + '組目 札が ' + (card && card.getAttribute('data-singing')) + ' の組');
        const prim = $('[data-primary]');
        const lastGroup = i === total - 1;
        const wantPrim = lastGroup ? '結果へ' : '■ 止める';
        if (!prim || prim.textContent.replace(/\s/g, '') !== wantPrim.replace(/\s/g, '')) bad.push((i + 1) + '組目 主ボタンが「' + (prim && prim.textContent) + '」（' + wantPrim + '）');
        // 曲：view の歌手のジャンルと曲、seconds ＝ その組の待ち
        const sgm = songs[songs.length - 1];
        if (!sgm || sgm.genre !== sg.genre || sgm.tune !== sg.tune) bad.push((i + 1) + '組目 曲 ' + j(sgm) + '（' + sg.genre + ':' + sg.tune + '）');
        else {
          const mw = wantWait(p.fast);
          if (Math.abs(sgm.seconds * 1000 - mw) > 1e-6) bad.push((i + 1) + '組目 曲の seconds ' + sgm.seconds + '（間 ' + mw + 'ms）');
          if (sgm.at < tp - 1 || sgm.at > tp + 40) bad.push((i + 1) + '組目 曲を求めた時刻が perform から ' + (sgm.at - tp).toFixed(0) + 'ms');
        }
        const nameStart = snd();
        const wantMusic = 'music:' + sg.genre + ':' + sg.tune;
        if (nameStart.indexOf(wantMusic) < 0) bad.push((i + 1) + '組目 sound.log に ' + wantMusic + ' がない（' + nameStart.join(',') + '）');
        if (!ui.music.playing() && !ui.sound.log.find((e) => e.name === wantMusic)) bad.push((i + 1) + '組目 playing が null');
        // 止まるまで待つ
        const spun = await waitFor(() => reelAttr() !== 'spinning', 3000, 2);
        if (!spun) bad.push((i + 1) + '組目 リールが止まらない');
        const entry = ui.motion.log.find((x) => x.name === 'reel:grade' && x.startedAt >= tp - 2 && x.startedAt <= tp + 120);
        let ms = null; let act = null;
        if (!entry) bad.push((i + 1) + '組目 reel:grade の記録がない');
        else {
          ms = entry.ms; act = entry.endedAt === null ? null : entry.endedAt - entry.startedAt;
          const wms = expMs('gradeSpin', reduced, p.fast);
          if (Math.abs(ms - wms) > 0.01) bad.push((i + 1) + '組目 reel:grade の ms ' + ms + '（' + wms + '）');
          if (act === null || act < ms - 2 || act > ms + 150 || entry.skipped) bad.push((i + 1) + '組目 reel:grade 実際 ' + act + '・skipped ' + entry.skipped);
          if (ms >= wantWait(p.fast)) bad.push((i + 1) + '組目 gradeSpin ' + ms + ' が perform の間 ' + wantWait(p.fast) + ' に収まらない');
        }
        await sleep(40);
        const rs = reelStops[i];
        if (!rs || rs.key !== 'gradeSpin' || rs.text !== gLabel(p.ev.grade) || rs.final !== gLabel(p.ev.grade) || rs.attr !== 'stopped') bad.push((i + 1) + '組目 リールが止まった瞬間の字 ' + j(rs) + '（performed.grade ' + p.ev.grade + '＝' + gLabel(p.ev.grade) + '・data-reel stopped）');
        const vv = E.view(ui.app.state);
        const slot = vv.show.slots[i];
        const gradeEl = $('.sh-now .sh-grade');
        if (!lastGroup && (!gradeEl || gradeEl.getAttribute('data-grade') !== p.ev.grade || gradeEl.textContent !== gLabel(p.ev.grade))) bad.push((i + 1) + '組目 止まった字が「' + (gradeEl && gradeEl.textContent) + '」（performed.grade ' + p.ev.grade + '＝' + gLabel(p.ev.grade) + '）');
        if (slot.grade !== p.ev.grade) bad.push((i + 1) + '組目 view.slots[].grade が performed.grade と違う');
        const rowEl = $('.sh-row[data-index="' + i + '"] .sh-row-grade');
        if (!rowEl || rowEl.textContent !== slot.gradeLabel + ' +' + slot.score) bad.push((i + 1) + '組目 一覧の行が「' + (rowEl && rowEl.textContent) + '」');
        const names = snd(); const vnames = vib();
        const want = CUE[p.ev.grade];
        if (names.indexOf(want) < 0) bad.push((i + 1) + '組目 出来の音 ' + want + ' がない（' + names.join(',') + '）');
        const others = Object.keys(CUE).map((k) => CUE[k]).filter((n) => n !== want && n !== 'stop' && names.indexOf(n) >= 0);
        if (others.length) bad.push((i + 1) + '組目 ほかの出来の音も鳴らした ' + others.join(','));
        if (want === 'stop' && names.filter((n) => n === 'stop').length < 2) bad.push((i + 1) + '組目 普通の出来の stop がリールの stop のほかにない');
        if (p.ev.grade === 'legend') { if (vnames.indexOf('legend') < 0) bad.push((i + 1) + '組目 伝説の名演なのに振動 legend がない'); } else if (vnames.length) bad.push((i + 1) + '組目 伝説の名演でないのに振動 ' + vnames.join(','));
        if (!lastGroup || p.ev.grade === 'legend') { if (p.ev.grade === 'legend') { if (!$('.sh-now.grade-legend') || !$('.sh-legend-tag') || !$('.sh-legend-glow')) bad.push((i + 1) + '組目 金の飾りがない'); } else if ($('.sh-now.grade-legend') || $('.sh-legend-tag') || $('.sh-legend-glow')) bad.push((i + 1) + '組目 伝説の名演でないのに金の飾り'); }
        rows.push((i + 1) + ':' + p.ev.grade + (p.ev.grade === 'legend' ? '★' : '') + ' 間' + gap.toFixed(0) + ' ms' + ms + '/' + (act === null ? '-' : act.toFixed(0)) + ' 曲' + (sgm ? (sgm.seconds * 1000).toFixed(0) : '-') + ' [' + sg.genre + ':' + sg.tune + '] 音' + names.join('/') + ' 振' + (vnames.join('/') || '-'));
        if (!lastGroup) clearLogs(); // 最後の組の音は、あとの勝ち組の発表（fanfare）の確かめに残す
      }
      note((fastStart ? '早送り' : 'ふつうの速さ') + 'で seed ' + seed + ' の1年目（' + total + '組）を本物のタイマーで通した。設定 ' + (reduced ? 'reduce' : 'normal') + '\n    ' + rows.join('\n    '));
      bad.forEach(fail);
      // 全員のあと：勝ち組の発表と fanfare、「結果へ」の1タップ（最後の組のリールが回っているあいだも「結果へ」。PO の判断）
      const L = P[total - 1];
      if (!L || !L.ended) { fail('最後の perform に showEnded がない'); return; }
      const tEnd = performance.now();
      const ann = await waitFor(() => !!$('.sh-now.is-done'), 3000, 3);
      if (!ann) { fail('勝ち組の発表が出ない'); return; }
      const tAnn = performance.now(); resetApply();
      const dt = tAnn - L.t;
      const holdMs = holdMsOf(fastStart);
      { // 回404-1（T-620）：知らせだけの画面の目印・待ち・1行・タイマー
        const root = $('.screen[data-notice="hold"]'); const nt = ui.notice.state(); const hint = $('[data-notice-hint]');
        if (!root) fail('全員のあとの画面に data-notice="hold" がない');
        else if (Math.abs(Number(root.getAttribute('data-notice-ms')) - holdMs) > 0.01) fail('data-notice-ms ' + root.getAttribute('data-notice-ms') + '（noticeHold の ' + holdMs.toFixed(1) + ' のはず）');
        if (!hint || hint.textContent.indexOf('結果へ進む') < 0) fail('「まもなく結果へ進む」の1行がない（' + (hint && hint.textContent) + '）');
        if (!nt || nt.phase !== 'show' || Math.abs(nt.ms - holdMs) > 0.01 || !nt.ticking) fail('ui.notice の待ちが違う ' + j(nt) + '（show・' + holdMs.toFixed(1) + 'ms・タイマーあり）');
      }
      const lastMs = expMs('gradeSpin', reduced, L.fast);
      if (dt < lastMs - 5 || dt > lastMs + 120) fail('最後の組から発表まで ' + dt.toFixed(0) + 'ms（gradeSpin ' + lastMs + '）');
      const card = $('.sh-now.is-done'); const w = L.ended.winner;
      if (card.getAttribute('data-winner') !== w) fail('勝ち組 data-winner ' + card.getAttribute('data-winner') + '（showEnded.winner ' + w + '）');
      if ($('.sh-winner').textContent !== Dopa.config.feedTexts.winners[w]) fail('発表の字が「' + $('.sh-winner').textContent + '」');
      { // 発表の中身：勝ち組の名前と得点が view と同じ（画面で数を比べない）
        const vv = E.view(ui.app.state); const tl = (k) => vv.teams.find((x) => x.key === k).label;
        const wt = $('.sh-win-team'); const pts = card.querySelector('.sh-win-box .sh-grade-pts');
        if (!wt || wt.textContent !== (w === 'draw' ? '引き分け' : tl(w))) fail('発表の勝ち組の名前が「' + (wt && wt.textContent) + '」（' + w + '）');
        if (!pts || pts.textContent !== vv.show.scores.shu + '−' + vv.show.scores.gin) fail('発表の得点が「' + (pts && pts.textContent) + '」（view ' + vv.show.scores.shu + '−' + vv.show.scores.gin + '）');
        const sw = vv.show.scores.shu > vv.show.scores.gin ? 'shu' : vv.show.scores.shu < vv.show.scores.gin ? 'gin' : 'draw';
        if (sw !== w) note('注：勝ち組 ' + w + ' は得点（' + vv.show.scores.shu + '−' + vv.show.scores.gin + '）の大小と違う（引き分けの扱いなどエンジンの決め方。画面は showEnded.winner のとおり）');
      }
      await sleep(40);
      const nm = snd();
      const wantEnd = CUE[P[total - 1].ev.grade];
      if (nm.indexOf('fanfare') < 0) fail('fanfare がない（' + nm.join(',') + '）');
      else if (nm.lastIndexOf('fanfare') < nm.lastIndexOf(wantEnd)) fail('fanfare が最後の組の出来の音（' + wantEnd + '）より前（' + nm.join(',') + '）');
      const prim = $('[data-primary]');
      if (prim.textContent.replace(/\s/g, '') !== '結果へ') fail('発表のあとの主ボタンが「' + prim.textContent + '」');
      if (SS().ticking || reelAttr() === 'spinning') fail('発表のあとにタイマー・リールが残る');
      note('全員のあと：最後の組から発表まで ' + dt.toFixed(0) + 'ms（gradeSpin ' + lastMs + '）・勝ち組 ' + w + '「' + $('.sh-winner').textContent + '」・音 ' + nm.join('/') + '・主ボタン「' + prim.textContent + '」');
      const after = (how) => { // 進んだあとの共通の確かめ
        if (applyTotal !== 1 || applyCount.proceed !== 1) fail(how + 'でエンジンに出した操作 ' + j(applyCount) + '（proceed 1回のはず）');
        if (proceeds.length !== 1) fail(how + '：proceed が ' + proceeds.length + ' 回');
        if (P.length !== total) fail('全員のあとにさらに perform を出した');
        if (ui.app.state.phase === 'show' || scr() === 'show') fail(how + 'のあと show のまま（' + scr() + '）');
        if (ui.music.playing() !== null || SS().ticking || ui.reel.spinning() || ui.notice.state()) fail(how + 'のあと曲・タイマー・リール・待ちが残る');
        if (j(ui.app.state) !== refEnd(st0, total, true)) fail(how + '：最終の state がエンジンだけで進めた state と違う');
      };
      if (ending === 'wait') { // 触らない：予定の時間で自分で結果へ
        const moved = await waitFor(() => scr() !== 'show', holdMs + 1500, 3);
        const took = performance.now() - tAnn;
        if (!moved) { fail('触らずに ' + took.toFixed(0) + 'ms 待っても結果へ進まない（予定 ' + holdMs.toFixed(0) + 'ms）'); return; }
        if (took < holdMs - 60 || took > holdMs + 250) fail('触らずに結果へ進むまで ' + took.toFixed(0) + 'ms（予定 ' + holdMs.toFixed(0) + 'ms）');
        const e0 = ui.notice.log[0];
        if (!e0 || e0.name !== 'notice:show' || e0.skipped) fail('待ちの記録が合わない ' + j(e0));
        await sleep(300);
        after('触らずに待つ');
        note('触らない：発表から ' + took.toFixed(0) + 'ms（予定 ' + holdMs.toFixed(0) + 'ms）で自分で ' + scr() + ' へ・proceed 1回・曲・タイマーなし・最終 state はエンジンだけと同じ');
        return;
      }
      // 押す：待ちの途中では進んでいない（何も増えない）→ 主ボタン「結果へ」の1タップ → 待ちの時間が過ぎても2回目がない
      await sleep(holdMs * 0.4);
      if (P.length !== total || proceeds.length !== 0 || scr() !== 'show' || !prim.isConnected) { fail('待ちの 0.4（' + (holdMs * 0.4).toFixed(0) + 'ms）の時点で進んだ・変わった（perform ' + P.length + '・proceed ' + proceeds.length + '・' + scr() + '）'); return; }
      prim.click();
      after('「結果へ」');
      await sleep(holdMs + 300);
      if (proceeds.length !== 1 || applyTotal !== 1) fail('「結果へ」のあと、待ちの時間が過ぎたら操作が増えた ' + j(applyCount));
      note('押す：「結果へ」の1タップ：proceed 1回・画面 ' + scr() + '・曲・タイマーなし・' + (holdMs + 300).toFixed(0) + 'ms 待っても2回目なし・最終 state はエンジンだけで進めたものと JSON で同じ');
    }
    if (MODE === 'show') {
      await runPass(false, seedShow, 'tap');
      const fresh = (reduced ? 'reduce' : 'normal');
      if (!P.some((p) => p.ev && p.ev.grade === 'legend')) fail('seed ' + seedShow + ' の1年目に伝説の名演が出ない');
      note('伝説の名演の組（jackpot と振動 legend）は ' + fresh + ' の本物のタイマーで上の行のとおり');
      return finish();
    }
    if (MODE === 'showfast') {
      await runPass(true, seedShow, 'wait');
      // 別のシードも早送りで（伝説の名演が出ない・出る組の差）
      // 回425（T-704）：seed 1 は1年目の8組目（最後の組）に伝説の名演が出る。回562-1（T-739）：seed 1 では伝説が出なくなっていた（合格のまま確かめが空）ので seed 40 に替えた（seed 1〜240 で8組目だけに出るのは 40・62・73・79）。回434（T-711）：最後の組は全員のあとの勝ち組の札にすぐ替わるが、
      // その札にも金の飾り（.sh-now.grade-legend・.sh-legend-tag・.sh-legend-glow）が出るようになった（T-711 の完了条件10）。判定とシードは変えていない
      // T-804（M8）：抽選の流れで乱数の通り道が変わり seed 40 では出なくなったので seed 77 に替えた（seed 1〜400 をエンジンの先頭の操作で探し、伝説の名演が8組目だけに出るのは 77・84・117・119・150・272）
      // 回596（T-811）：seed 77 では出なくなったので seed 82 に替えた（seed 1〜600 で8組目だけに出るのは 82・188・221・239・244・326・399・446・476）
      await runPass(true, 82, 'tap');
      if (!P.some((p) => p.ev && p.ev.grade === 'legend' && p.ev.index === 7)) fail('seed 82 の1年目の8組目に伝説の名演が出ない（シードを探し直す）');
      return finish();
    }

    // ---- 止める・切りかえ・離れる・新しいゲーム・最後の組の「結果へ」（showctl） ----
    if (MODE === 'showctl') {
      const expWait = (fast) => (T.perform * 1000) / (fast ? T.fastForward : 1);
      const unpause = () => $('.sh-pause').click();
      // (1) 回っている途中に「止める」：リールがその場で止まり（skipped）、曲が止まり、エンジンに出さず、待ちの残りから続く
      {
        startShow(seedShow); const st0 = j(ui.app.state); unpause();
        await waitFor(() => P.length >= 2, 12000, 3);
        await waitFor(() => reelAttr() === 'spinning', 500, 2);
        const tp = P[1].t; await sleep(Math.min(300, expMs('gradeSpin', reduced, false) / 2));
        const a0 = applyTotal; const tPause = performance.now();
        $('.sh-pause').click();
        const st = SS(); const e0 = ui.motion.log.find((x) => x.name === 'reel:grade');
        if (!e0 || !e0.skipped) fail('止める：reel:grade が skipped でない');
        if (applyTotal !== a0) fail('止める：エンジンに出した');
        if (ui.music.playing() !== null) fail('止める：曲が止まらない');
        if (st.ticking) fail('止める：タイマーが残る');
        if (!st.paused) fail('止める：paused でない');
        const grade = $('.sh-now .sh-grade'); const p1 = P[1].ev;
        if (!grade || grade.getAttribute('data-grade') !== p1.grade) fail('止める：止まった字が performed.grade でない（' + (grade && grade.textContent) + '）');
        const wantLeft = expWait(false) - (tPause - tp);
        if (Math.abs(st.waitLeft - wantLeft) > 40) fail('止める：残り ' + st.waitLeft.toFixed(0) + '（' + wantLeft.toFixed(0) + '）');
        const n = P.length; await sleep(900);
        if (P.length !== n || ui.music.playing() !== null) fail('止めているのに進んだ／曲が鳴る');
        const tRes = performance.now(); unpause();
        await waitFor(() => P.length > n, 5000, 3);
        const resumed = P[n].t - tRes;
        if (Math.abs(resumed - st.waitLeft) > 70) fail('進める：残りから続かない（' + resumed.toFixed(0) + 'ms、残り ' + st.waitLeft.toFixed(0) + '）');
        note('止める（リール途中）：skipped true・曲 null・エンジンに0回・止まった字 ' + gLabel(p1.grade) + '・残り ' + st.waitLeft.toFixed(0) + 'ms（予定 ' + wantLeft.toFixed(0) + '）。900ms 待っても進まず、進めてから ' + resumed.toFixed(0) + 'ms で次の perform。音 ' + snd().join('/'));
        if (j(ui.app.state) !== refEnd(st0, P.length, false)) fail('止める・進めるのあとの state がエンジンだけの state と違う');
      }
      // (2) 早送りの切りかえ：いまの待ち・リールの長さは変えない（次の組から新しい速さ）
      for (const startFast of [false, true]) {
        startShow(seedShow); if (startFast) $('.sh-fast').click(); unpause();
        await waitFor(() => P.length >= 2, 12000, 3);
        const tp = P[1].t; const ms1 = ui.motion.log.find((x) => x.name === 'reel:grade' && x.startedAt >= tp - 2);
        // リールの途中・待ちの途中に3回切りかえる
        await sleep(Math.max(20, expMs('gradeSpin', reduced, startFast) * 0.3));
        $('.sh-fast').click(); await sleep(25); $('.sh-fast').click(); await sleep(25); $('.sh-fast').click();
        const nowFast = ui.pace.fast();
        fastBtnIs(!startFast, '途中で3回切りかえたあと');
        await waitFor(() => P.length >= 3, 12000, 3);
        const g12 = P[2].t - tp; const wantG = expWait(startFast);
        if (g12 < wantG - 5 || g12 > wantG + 90) fail('早送りの切りかえ（始め ' + (startFast ? '早送り' : 'ふつう') + '）：切りかえた組の間が ' + g12.toFixed(0) + '（予定 ' + wantG.toFixed(0) + '）。待ちが延びた／縮んだ');
        const act1 = ms1 && ms1.endedAt !== null ? ms1.endedAt - ms1.startedAt : null;
        if (!ms1 || act1 === null || ms1.skipped || act1 > ms1.ms + 150 || act1 < ms1.ms - 2) fail('早送りの切りかえ：途中のリールの長さが ' + act1 + '（ms ' + (ms1 && ms1.ms) + '）');
        await waitFor(() => P.length >= 4, 12000, 3);
        const g23 = P[3].t - P[2].t; const wantN = expWait(nowFast);
        if (g23 < wantN - 5 || g23 > wantN + 90) fail('早送りの切りかえ：次の組の間が ' + g23.toFixed(0) + '（予定 ' + wantN.toFixed(0) + '）');
        const sg = songs[songs.length - 1];
        if (sg.seconds * 1000 > g23 + 1) fail('早送りの切りかえ：曲の秒数 ' + sg.seconds + ' が間 ' + g23.toFixed(0) + ' を超える');
        note('早送りの切りかえ（始め ' + (startFast ? '早送り' : 'ふつう') + '、途中で3回 → ' + (nowFast ? '早送り' : 'ふつう') + '）：切りかえた組の間 ' + g12.toFixed(0) + '（予定 ' + wantG.toFixed(0) + '）、リール ms ' + ms1.ms + ' 実際 ' + act1.toFixed(0) + '、次の組の間 ' + g23.toFixed(0) + '（予定 ' + wantN.toFixed(0) + '）、曲 ' + (sg.seconds * 1000).toFixed(0) + 'ms');
        ui.show('title');
      }
      // (3) 止めているあいだの切りかえ：残りは変わらない
      {
        startShow(seedShow); unpause();
        await waitFor(() => P.length >= 1, 12000, 3);
        const tp = P[0].t; await sleep(expMs('gradeSpin', reduced, false) + 200);
        $('.sh-pause').click(); const tPause = performance.now(); const left0 = SS().waitLeft;
        $('.sh-fast').click(); $('.sh-fast').click(); $('.sh-fast').click();
        fastBtnIs(true, '止めているあいだに3回切りかえたあと');
        const left1 = SS().waitLeft;
        if (Math.abs(left1 - left0) > 1) fail('止めている切りかえで残りが変わった ' + left0 + '→' + left1);
        await sleep(500);
        const tRes = performance.now(); unpause();
        await waitFor(() => P.length >= 2, 6000, 3);
        const d = P[1].t - tRes;
        if (Math.abs(d - left1) > 70) fail('止めて切りかえて進める：残り ' + left1.toFixed(0) + ' に対し ' + d.toFixed(0));
        note('止めているあいだに3回切りかえ（→ 早送り）：残り ' + left0.toFixed(0) + '→' + left1.toFixed(0) + '、進めてから ' + d.toFixed(0) + 'ms で次の perform（全体 ' + (P[1].t - tp).toFixed(0) + 'ms ＝ 予定 ' + expWait(false) + ' ＋ 止めた時間）');
        ui.show('title');
      }
      // (4) 画面を離れる（リールの途中・待ちの途中）
      for (const where of ['reel', 'wait']) {
        startShow(seedShow); unpause();
        await waitFor(() => P.length >= 1, 12000, 3);
        if (where === 'wait') await sleep(expMs('gradeSpin', reduced, false) + 250);
        else await sleep(60);
        const spinOn = ui.reel.spinning(); const mu = ui.music.playing();
        if (where === 'reel' && !spinOn) fail('離れる前にリールが回っていない');
        if (!mu) fail('離れる前に曲が鳴っていない');
        const e0 = ui.motion.log.find((x) => x.name === 'reel:grade'); const n = P.length; const nS = ui.sound.log.length;
        ui.show('title');
        if (SS().ticking || ui.reel.spinning() || ui.music.playing() !== null) fail('離れる（' + where + '）：タイマー・リール・曲が残る');
        if (where === 'reel' && (!e0.skipped || e0.endedAt === null)) fail('離れる（リール）：記録が skipped で閉じない');
        if ($('[data-fx]')) fail('離れる：data-fx が残る');
        const stg = SS().stage; if (stg) fail('離れる：見せ方が残る ' + j(stg));
        await sleep(expWait(false) + 300);
        if (P.length !== n || scr() !== 'title') fail('離れたあとに進んだ／画面が戻った（perform ' + (P.length - n) + '・' + scr() + '）');
        const late = ui.sound.log.slice(0, ui.sound.log.length - nS).map((e) => e.name).filter((x) => x !== 'stop');
        if (late.length) fail('離れたあとに音を求めた ' + late.join(','));
        note('離れる（' + where + '）：タイマー・リール・曲なし・' + (where === 'reel' ? 'skipped true・' : '') + (expWait(false) + 300) + 'ms 待っても perform が増えず title のまま・離れたあとの音の求め 0');
      }
      // (5) 新しいゲーム（本番の途中。リールの途中・待ちの途中）
      for (const where of ['reel', 'wait']) {
        startShow(seedShow); unpause();
        await waitFor(() => P.length >= 1, 12000, 3);
        await sleep(where === 'wait' ? expMs('gradeSpin', reduced, false) + 250 : 60);
        const n = P.length; ui.newGame(7);
        if (SS().ticking || SS().stage || SS().waitLeft !== null) fail('新しいゲーム（' + where + '。画面を離れる前）：タイマー・見せ方・残りが残る ' + j(SS()));
        ui.show('title');
        if (SS().ticking || ui.reel.spinning() || ui.music.playing() !== null || SS().stage || SS().waitLeft !== null) fail('新しいゲーム（' + where + '）：本番の状態が残る ' + j(SS()));
        await sleep(expWait(false) + 300);
        if (P.length !== n || scr() !== 'title') fail('新しいゲーム（' + where + '）のあとに perform が出た／画面が戻った');
        note('新しいゲーム（' + where + '）：タイマー・リール・曲・見せ方・残りなし、待っても perform が増えず title のまま');
      }
      // (6) 最後の組：リールが回っているあいだの「結果へ」と、止まったあと・発表のあとの「結果へ」。早送りで最後の1組の手前から
      for (const when of ['spin', 'announce', 'leave']) {
        startShow(seedShow); const st0 = j(ui.app.state);
        const total = E.view(ui.app.state).show.total;
        for (let k = 0; k < total - 1; k++) ui.act(ui.findAction('perform')); // エンジンに出して最後の1組の手前へ
        P.length = 0; ui.show('show');
        $('.sh-fast').click(); unpause();
        await waitFor(() => P.length >= 1, 5000, 3);
        await sleep(40);
        if (when === 'spin') {
          if (!ui.reel.spinning()) fail('最後の組のリールが回っていない');
          const pr = $('[data-primary]');
          if (pr.textContent.replace(/\s/g, '') !== '結果へ') fail('最後の組のリールの途中の主ボタンが「' + pr.textContent + '」');
          const e0 = ui.motion.log.find((x) => x.name === 'reel:grade'); resetApply(); const nSnd = ui.sound.log.length;
          pr.click();
          if (applyTotal !== 1 || applyCount.proceed !== 1) fail('結果へ（リールの途中）：エンジンに出した ' + j(applyCount));
          if (ui.reel.spinning() || ui.music.playing() !== null || SS().ticking) fail('結果へ（リールの途中）：リール・曲・タイマーが残る');
          if (!e0.skipped) fail('結果へ（リールの途中）：reel:grade が skipped でない');
          if (scr() === 'show') fail('結果へ（リールの途中）：show のまま');
          if (j(ui.app.state) !== refEnd(st0, total, true)) fail('結果へ（リールの途中）：state がエンジンだけで進めたものと違う');
          await sleep(700);
          // 回220（T-410）：T-408 から、結果の画面が「目標に届いた（result.met）」とき自分で fanfare を1回鳴らす（RESULT_CUE）。本番の勝ち組の発表の fanfare は
          //   「いまの画面が result」で押した時点では出ない（発表を見ない形）ので、数は result.met が true なら1、false なら0。2回以上なら発表の fanfare も鳴っている
          const nFan = snd().filter((x) => x === 'fanfare').length; const metNow = !!E.view(ui.app.state).result.met;
          if (nFan !== (metNow ? 1 : 0)) fail('結果へ（リールの途中）：fanfare が ' + nFan + ' 回（result.met ' + metNow + ' なら ' + (metNow ? 1 : 0) + ' 回のはず。発表の fanfare が混じっている）');
          if (scr() === 'show') fail('結果へ（リールの途中）：あとで show に戻った');
          note('最後の組のリールが回っているあいだに「結果へ」：proceed 1回・リールは skipped・曲もタイマーも止まる・画面 ' + scr() + '・state はエンジンだけと同じ・fanfare は result の1回だけ（発表の分はなし）');
        } else if (when === 'announce') {
          await waitFor(() => !!$('.sh-now.is-done'), 3000, 3); await sleep(30);
          resetApply(); $('[data-primary]').click();
          if (applyTotal !== 1 || applyCount.proceed !== 1 || scr() === 'show') fail('結果へ（発表のあと）：' + j(applyCount) + '・' + scr());
          if (j(ui.app.state) !== refEnd(st0, total, true)) fail('結果へ（発表のあと）：state がエンジンだけと違う');
          await sleep(holdMsOf(true) + 300); // 回404-1（T-620）：押したあと、知らせだけの画面の待ちが残っていない
          if (applyTotal !== 1 || ui.notice.state()) fail('結果へ（発表のあと）：待ちの時間が過ぎたら操作が増えた・待ちが残る ' + j(applyCount));
          note('発表のあとの「結果へ」：proceed 1回・画面 ' + scr() + '・state はエンジンだけと同じ・待ちの時間が過ぎても2回目なし');
        } else { // 回404-1（T-620）：発表のあと（待ちの途中）に画面を離れたら、proceed を出さない
          await waitFor(() => !!$('.sh-now.is-done'), 3000, 3); await sleep(30);
          if (!ui.notice.state()) fail('離れる（発表のあと）：離れる前に待ちがない');
          const stAnn = j(ui.app.state); resetApply();
          ui.show('title');
          if (ui.notice.state()) fail('離れる（発表のあと）：title に移っても待ちが残る');
          await sleep(holdMsOf(true) + 400);
          if (applyTotal !== 0 || scr() !== 'title' || j(ui.app.state) !== stAnn) fail('離れる（発表のあと）：待ちの時間が過ぎたら進んだ ' + j(applyCount) + '・' + scr());
          note('発表のあと（待ちの途中）に title へ：待ちなし・proceed 0回・state 同じ');
        }
      }
      return finish();
    }

    // ---- 勝ち組の発表の描き直し（showreopen。回236。T-503 の完了条件5・H-052 (4)）：勝ち組は view.show.winner・winnerLabel から描く ----
    // 見ること：(1) イベントを見ない描き直し（本番を、show 画面でない間にエンジンで終わらせてから show を開く。app.events も空）でも、
    //   .sh-now.is-done の data-winner・字・勝ち組の名前・得点が view.show と同じ（見本 show:done と同じ道）。シードを替えて勝ち組が1つでなく出ること
    //   (2) 本物のタイマー（早送り）で本番を終わりまで進めたあと、開き直し3通り（events を空にして ui.show('show')／title に出て show に戻る／state を JSON で複製して差し替え）
    //   でも、同じ発表が出る。終わる前（途中）は勝ち組を出さない（view.show.winner が null で、is-done もない）
    //   旧い実装（showEnded を覚えて描く）では (1) が落ちる（イベントがないので「結果発表へ」になる）。
    if (MODE === 'showreopen') {
      const winnersSeen = {};
      const checkDone = (label) => {
        const v = E.view(ui.app.state); const sh = v.show;
        const card = $('.sh-now.is-done');
        if (!sh.done) { fail(label + '：view.show.done が false'); return null; }
        if (!sh.winner || !sh.winnerLabel) { fail(label + '：全員のあとなのに view.show.winner・winnerLabel がない（' + sh.winner + '）'); return null; }
        if (sh.winnerLabel !== Dopa.config.feedTexts.winners[sh.winner]) fail(label + '：winnerLabel「' + sh.winnerLabel + '」が config.feedTexts.winners と違う');
        if (!card) { fail(label + '：発表の札（.sh-now.is-done）がない（画面は ' + scr() + '）'); return null; }
        if (card.getAttribute('data-winner') !== sh.winner) fail(label + '：data-winner「' + card.getAttribute('data-winner') + '」（view ' + sh.winner + '）');
        const nm = $('.sh-winner');
        if (!nm || nm.textContent !== sh.winnerLabel) fail(label + '：発表の字「' + (nm && nm.textContent) + '」（view「' + sh.winnerLabel + '」）');
        const tl = (k) => v.teams.find((x) => x.key === k).label;
        const wt = $('.sh-win-team'); const pts = card.querySelector('.sh-win-box .sh-grade-pts');
        if (!wt || wt.textContent !== (sh.winner === 'draw' ? '引き分け' : tl(sh.winner))) fail(label + '：勝ち組の名前「' + (wt && wt.textContent) + '」');
        if (!pts || pts.textContent !== sh.scores.shu + '−' + sh.scores.gin) fail(label + '：得点「' + (pts && pts.textContent) + '」（view ' + sh.scores.shu + '−' + sh.scores.gin + '）');
        const prim = $('[data-primary]');
        if (!prim || prim.textContent.replace(/\s/g, '') !== '結果へ') fail(label + '：主ボタンが「結果へ」でない');
        return sh.winner + '「' + sh.winnerLabel + '」' + sh.scores.shu + '−' + sh.scores.gin;
      };
      // (1) イベントのない描き直し：show 画面を出さずにエンジンで本番を終わらせ、events を空にして開く
      const lines = [];
      for (let s = 1; s <= 12; s++) {
        ui.pace.reset(true); ui.newGame(s);
        if (!ui.drive(ui.at('show', 1))) { fail('seed ' + s + ' の1年目の本番に着かない'); continue; }
        ui.show('title');
        const total = E.view(ui.app.state).show.total;
        for (let k = 0; k < total; k++) {
          if (E.view(ui.app.state).show.winner) { fail('seed ' + s + '：' + k + ' 組目のあと（途中）に view.show.winner が出ている'); break; }
          ui.act(ui.findAction('perform'));
        }
        ui.app.events = [];
        ui.show('show');
        const r = checkDone('seed ' + s + '・イベントなしの描き直し');
        if (r) { lines.push(s + ':' + r); const w = E.view(ui.app.state).show.winner; winnersSeen[w] = (winnersSeen[w] || 0) + 1; }
        if (ui.app.events.length) fail('seed ' + s + '：式の途中で events が増えた');
        ui.show('title');
      }
      note('(1) イベントなしの描き直し（seed 1〜12）：' + lines.join(' / '));
      note('勝ち組の出方：' + j(winnersSeen));
      if (Object.keys(winnersSeen).length < 2) fail('勝ち組が1種類しか出ない（シード 1〜12）。別の勝ち組でも確かめたい');
      // 途中の描き直し：途中の組のあと（イベントなし）は、発表の札も勝ち組もない
      {
        ui.pace.reset(true); ui.newGame(3); ui.drive(ui.at('show', 1)); ui.show('title');
        for (let k = 0; k < 4; k++) ui.act(ui.findAction('perform'));
        ui.app.events = []; ui.show('show');
        const sh = E.view(ui.app.state).show;
        if (sh.done || sh.winner !== null || sh.winnerLabel !== null) fail('途中（4組のあと）なのに view.show の done・winner・winnerLabel が ' + j([sh.done, sh.winner, sh.winnerLabel]));
        if ($('.sh-now.is-done') || $('.sh-winner')) fail('途中（4組のあと）の描き直しに勝ち組の発表が出ている');
        note('(1b) 途中（4組のあと・イベントなし）：view.show.winner は null、発表の札なし');
        ui.show('title');
      }
      // (2) 本物のタイマー（早送り）で終わりまで進める → 開き直し
      for (const seed of [seedShow, 1]) {
        startShow(seed);
        $('.sh-fast').click();
        $('.sh-pause').click(); // ▶ 進める
        const total = E.view(ui.app.state).show.total;
        const done = await waitFor(() => !!$('.sh-now.is-done'), 60000, 20);
        if (!done) { fail('seed ' + seed + '：本物のタイマーで発表まで着かない'); continue; }
        if (P.length !== total) fail('seed ' + seed + '：perform が ' + P.length + ' 回（' + total + '）');
        await sleep(150);
        const first = checkDone('seed ' + seed + '・本物のタイマーのあと');
        const w0 = $('.sh-now.is-done').getAttribute('data-winner'); const t0 = $('.sh-winner').textContent;
        if (P[total - 1].ended && P[total - 1].ended.winner !== w0) fail('seed ' + seed + '：showEnded.winner（' + P[total - 1].ended.winner + '）と発表（' + w0 + '）が違う');
        const same = (label) => { const r = checkDone(label); if (r !== first) fail(label + '：発表が「' + r + '」（最初「' + first + '」）'); return r; };
        const a0 = applyTotal;
        ui.app.events = []; ui.show('show'); same('seed ' + seed + '・events を空にして描き直し');
        ui.show('title'); ui.show('show'); same('seed ' + seed + '・title に出て show に戻る');
        ui.app.state = JSON.parse(JSON.stringify(ui.app.state)); ui.app.events = []; ui.show('show'); same('seed ' + seed + '・state を JSON で複製して差し替え');
        if (applyTotal !== a0) fail('seed ' + seed + '：描き直しでエンジンに操作を出した');
        if (SS().ticking || ui.reel.spinning() || ui.music.playing() !== null) fail('seed ' + seed + '：描き直しのあとタイマー・リール・曲が動いている');
        note('(2) seed ' + seed + '：本物のタイマー（早送り）で ' + total + ' 組を歌い切ったあと、' + first + '。開き直し3通りでも同じ発表（エンジンへの操作 0）。最初の発表 data-winner ' + w0 + '「' + t0 + '」');
        ui.show('title');
      }
      return finish();
    }

    // ---- 見本（showpreset）：静止画。音・振動・AudioContext・曲・タイマー・リールの動きなし、押しても結果が変わらない ----
    if (MODE === 'showpreset') {
      const pr = document.documentElement.getAttribute('data-preset') || 'show';
      if (scr() !== 'show' || !ui.still) return 'skip';
      const s0 = j(ui.app.state); const v = E.view(ui.app.state);
      if (ui.sound.log.length || ui.vibe.log.length || ui.sound.created() || ui.music.playing() !== null) fail(pr + '：見本で音・振動・曲を求めた／AudioContext を作った');
      if (SS().ticking || ui.motion.log.length || ui.motion.live()) fail(pr + '：見本でタイマー・演出が動いている');
      if (ui.motion.log.some((x) => x.name === 'reel:grade')) fail(pr + '：見本で reel:grade が動いた');
      if ($('[data-fx]')) fail(pr + '：見本に data-fx');
      if ($('.enter') || $('.reveal')) fail(pr + '：見本に .enter・.reveal が付いている');
      const reel = $('.sh-reel');
      if (pr === 'grade') {
        if (!reel || reel.getAttribute('data-reel') !== 'spinning' || reel.textContent !== gLabel('good')) fail('grade：リールの静止画が回っている途中の字（好演）でない（' + (reel && reel.textContent) + '）');
        if (SS().stage.mode !== 'frozen') fail('grade：stage が frozen でない');
        if (Number($('.sh-now').getAttribute('data-singing')) !== v.show.index - 1) fail('grade：札が歌っている組でない');
        const sel = $('.sh-now').getAttribute('data-singing');
        if (!$('.sh-row[data-index="' + sel + '"] .sh-row-grade.none')) fail('grade：その組の一覧の行にまだ出来が出ている（回っている途中のはず）');
      } else if (reel) fail(pr + '：リールがある');
      if (pr === 'legend') {
        const i = v.show.index - 1; const sl = v.show.slots[i];
        if (sl.grade !== Dopa.config.producer.legendGrade) fail('legend：直前の組が伝説の名演でない（' + sl.grade + '）');
        if (!$('.sh-now.grade-legend') || !$('.sh-legend-tag') || $('.sh-legend-tag').textContent.indexOf(sl.gradeLabel) < 0) fail('legend：金の光・札がない');
        note('legend：' + (i + 1) + '組目 ' + sl.gradeLabel + ' ' + sl.score + '点の直後、金の光と札あり、年 ' + v.year);
      }
      if (pr === 'done') {
        if (!$('.sh-now.is-done') || !$('.sh-winner') || $('[data-primary]').textContent.replace(/\s/g, '') !== '結果へ') fail('done：勝ち組の発表・「結果へ」がない');
        { // 回404-1（T-620）：自分で進む前の静止画＝目印と1行があり、タイマーは入れない（FX6）
          const hint = $('[data-notice-hint]'); const nt = ui.notice.state();
          if (!$('.screen[data-notice="hold"]') || !hint || hint.textContent.indexOf('結果へ進む') < 0) fail('done：知らせだけの画面の目印・「まもなく結果へ進む」の1行がない');
          if (nt && nt.ticking) fail('done：見本で知らせだけの画面のタイマーが動いている');
        }
        note('done：data-winner「' + $('.sh-now.is-done').getAttribute('data-winner') + '」（見本では showEnded がなくても発表の字は「' + $('.sh-winner').textContent + '」）');
      }
      await sleep(1300);
      if (j(ui.app.state) !== s0 || scr() !== 'show' || SS().ticking) fail(pr + '：1.3秒待ったら変わった');
      note(pr + '：静止画（音・振動・曲・AudioContext・タイマー・data-fx・.enter なし）。1.3秒待っても state・画面が同じ。主ボタン「' + ($('[data-primary]') ? $('[data-primary]').textContent : '-') + '」');
      // 押しても結果は変わらない：止める↔進める（done は結果へ）
      // 回404-1（T-620。宿題 H-064 (1)）：done のほかの見本は、どれも全員が歌い終わる前（legend もそう）。回326 の「legend が全員のあとでもよい」の扱いは外した。
      // 全員のあとでない見本には、知らせだけの画面の目印がない
      if (pr !== 'done' && (E.view(ui.app.state).show.done || $('[data-notice]') || $('[data-notice-hint]'))) {
        fail(pr + '：全員が歌い終わる前の静止画でない、または知らせだけの画面の目印がある');
      } else if (pr !== 'done') {
        resetApply(); ui.motion.live(true);
        const pb = $('.sh-pause'); pb.click();
        if (applyTotal !== 0) fail(pr + '：「▶ 進める」でエンジンに出した');
        if (j(ui.app.state) !== s0) fail(pr + '：進めて state が変わった');
        if (pr === 'grade') {
          if ($('.sh-reel')) fail('grade：進めたあともリールの静止画が残る');
          const vv = E.view(ui.app.state); const i = vv.show.index - 1;
          const ge = $('.sh-now .sh-grade');
          if (!ge || ge.textContent !== vv.show.slots[i].gradeLabel) fail('grade：進めたあとの出来の字が view と違う（' + (ge && ge.textContent) + '）');
          else note('grade：「▶ 進める」でエンジンに0回・リールの静止画が実際の出来「' + ge.textContent + '」に替わる');
        }
        ui.show('title');
      }
      if (ui.sound.log.some((e) => e.played) || ui.vibe.log.some((e) => e.done)) fail(pr + '：押したあとに実際に鳴らした／振動した');
      return finish();
    }
  }

  // ============ (O) result・resultpreset：結果と終わりの演出（T-408。回214。EV9）============
  // 使い方：MODE を result（本物のボタンで結果・終わりに着く。既定＝reduce と --motion normal の両方）・resultpreset（8つの見本）に替える。
  //   for M in result; do sed -e "s/__MODE__/$M/" docs/qa/fx-check.tpl.js > $SC/fx-$M.js
  //     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-$M.js
  //     node tools/shot.mjs show --no-presets --no-build --sizes 390x844 --motion normal --out $SC/shots --eval $SC/fx-$M.js; done
  //   sed -e "s/__MODE__/resultpreset/" docs/qa/fx-check.tpl.js > $SC/fx-resultpreset.js
  //   node tools/shot.mjs result result:warned result:fired result:retire result:ticket ending ending:retired ending:record --no-build --sizes 390x844 --out $SC/shots --eval $SC/fx-resultpreset.js
  // 見ること：結果に着いたとき（本物の「結果へ」）の音（目標に届いた＝fanfare／届かず・更迭＝low、1回だけ）・振動（評価 S のとき rank）・評価の印の動き（normal だけ）・
  //   平均視聴率の数え上げ（normal だけ。0.0% から始まり、最後は view の値。途中は単調で、主ボタンを止めない）。勇退の1回押しは進まず音・振動なし、2回押しで ending。
  //   ending：勇退は fanfare、更迭は low、「最高記録を更新」の印があるとき RECORD_CUE_MS（650ms）のあと jackpot が1回。カードが出る動き（.ed-enter）は normal だけ。
  //   数え上げ・jackpot のタイマーは画面を離れる・新しいゲームで残らない（離したあとに音が出ない・離れた箱が変わらない）、タイマーの中でエンジンを呼ばない（view・actions・apply が増えない）。
  //   結果（state）は、エンジンだけで同じ操作をしたときと JSON で同じ（FX1）。data-fx は付かない（主ボタンを止める演出ではない）。
  if (MODE === 'result') {
    if (scr() !== 'show') return 'skip';
    ui.motion.live(true);
    const reducedNow = ui.motion.reduced();
    const names = () => ui.sound.log.slice().reverse().map((e) => e.name);
    const vibs = () => ui.vibe.log.slice().reverse().map((e) => e.name);
    const clr = () => { ui.sound.log.length = 0; ui.vibe.log.length = 0; };
    // エンジンの view・actions・apply の呼び出しを数える（タイマーの中でエンジンを呼ばない）
    let engCalls = 0; const rv = E.view; const ra = E.actions;
    E.view = function () { engCalls++; return rv.apply(this, arguments); };
    E.actions = function () { engCalls++; return ra.apply(this, arguments); };
    const rApply = realApply;
    const cueAt = []; const sc0 = ui.sound.cue;
    ui.sound.cue = function (n) { cueAt.push({ n, t: performance.now() }); return sc0.apply(this, arguments); };
    const toShowDone = (seed, year) => { // 本番を最後まで歌わせた状態（年 year の show で done）を作って show 画面にする
      ui.pace.reset(true); ui.newGame(seed);
      if (!ui.drive((v, s) => s.phase === 'show' && v.year === (year || 1) && v.show.done)) return false;
      ui.show('show'); return true;
    };
    const rankSeen = {}; const metSeen = {};
    // ---- A：本物の「結果へ」で結果に着く（seed を順に。目標に届いた・届かず・評価 S を含むまで） ----
    let checkedA = 0; let leftTest = false; let freshTried = 0;
    for (let seed = 1; seed <= 60 && freshTried < 14; seed++) {
      if (!toShowDone(seed, 1)) continue;
      const stShow = j(ui.app.state);
      clr(); cueAt.length = 0; resetApply(); ui.motion.log.length = 0;
      const t0 = performance.now();
      $('[data-primary]').click();
      if (scr() !== 'result') { fail('seed ' + seed + '：「結果へ」のあと result でない（' + scr() + '）'); continue; }
      freshTried++;
      const v = E.view(ui.app.state); const r = v.result; const tag = 'seed ' + seed + '（' + r.rank + '・' + (r.met ? '届いた' : '届かず') + '・' + r.verdict + '）';
      rankSeen[r.rank] = (rankSeen[r.rank] || 0) + 1; metSeen[r.met] = (metSeen[r.met] || 0) + 1;
      // 結果：エンジンだけで同じ操作（proceed）をしたときと同じ state
      let ref = JSON.parse(stShow); ref = rApply.call(E, ref, E.actions(ref).find((a) => a.type === 'proceed')).state;
      if (j(ui.app.state) !== j(ref)) fail(tag + '：結果の state がエンジンだけで進めたものと違う');
      if (applyCount.proceed !== 1 || applyTotal !== 1) fail(tag + '：「結果へ」でエンジンに出した操作 ' + j(applyCount));
      const nm = names(); const want = r.met ? 'fanfare' : 'low';
      if (nm.length !== 1 || nm[0] !== want) fail(tag + '：結果の音 ' + nm.join(',') + '（期待 ' + want + ' だけ）');
      const vb = vibs(); if (r.rank === 'S' ? (vb.length !== 1 || vb[0] !== 'rank') : vb.length) fail(tag + '：結果の振動 ' + (vb.join(',') || '-') + '（評価 ' + r.rank + '）');
      if ($('[data-fx]') || ui.motion.log.length) fail(tag + '：data-fx・motion.log が付いた（飾りは演出の記録に入れない）');
      const letter = $('.rs-rank-letter'); const avg = $('.rs-avg');
      if (!letter || letter.textContent !== r.rank || letter.getAttribute('data-rank') !== r.rank) fail(tag + '：評価の印 ' + (letter && letter.textContent));
      if (letter.classList.contains('rs-stamp-in') === reducedNow) fail(tag + '：評価の印の動き（rs-stamp-in）が設定 ' + (reducedNow ? 'reduce' : 'normal') + ' と合わない');
      const wantAvg = ui.fmt.rating(r.avgRating);
      const prim = $('[data-primary]');
      if (!prim || prim.disabled) fail(tag + '：主ボタンが止まっている');
      if (reducedNow) {
        if (avg.textContent !== wantAvg) fail(tag + '：reduce で数え上げず最初から値のはず ' + avg.textContent);
      } else {
        const seq = [avg.textContent];
        const c0 = engCalls;
        const tEnd = performance.now() + 1100;
        while (performance.now() < tEnd) { await sleep(25); seq.push(avg.textContent); }
        if (seq[0] !== ui.fmt.rating(0)) fail(tag + '：数え上げの最初が ' + seq[0] + '（0.0%）');
        if (seq[seq.length - 1] !== wantAvg) fail(tag + '：数え上げの最後が ' + seq[seq.length - 1] + '（view の値 ' + wantAvg + '）');
        const nums = seq.map((x) => parseFloat(x));
        for (let i = 1; i < nums.length; i++) if (nums[i] < nums[i - 1] - 1e-9) { fail(tag + '：数え上げが戻った ' + seq.join(' ')); break; }
        if (new Set(seq).size < 4) fail(tag + '：数え上げが途中の字を出していない ' + seq.join(' '));
        if (engCalls !== c0) fail(tag + '：数え上げのあいだにエンジンを呼んだ ' + (engCalls - c0) + ' 回');
        const lastChange = seq.lastIndexOf(seq.find((x, i) => i > 0 && x === wantAvg));
        if (checkedA === 0) note('数え上げの途中 ' + seq.filter((x, i) => i === 0 || x !== seq[i - 1]).join(' → '));
      }
      checkedA++;
      // ---- この結果から離れたとき ----
      if (!reducedNow && !leftTest) {
        // 数え上げの途中で「次の年へ」（または結果カードへ）。離れた箱の字が止まったまま
        leftTest = true;
        toShowDone(seed, 1); clr();
        $('[data-primary]').click(); // 結果へ（再び結果に着く）
        await sleep(160);
        const node = $('.rs-avg'); const mid = node.textContent;
        if (mid === ui.fmt.rating(0) || mid === ui.fmt.rating(E.view(ui.app.state).result.avgRating)) note('（注）離れる確かめの時点の字 ' + mid + ' は途中でない');
        $('[data-primary]').click(); // 次の年へ／結果カードへ
        const left = node.textContent;
        await sleep(1000);
        if (node.textContent !== left) fail('数え上げの途中で離れたのに、離れた箱の字が変わり続けた ' + left + ' → ' + node.textContent);
        else note('数え上げの途中（' + left + '）で主ボタンを押して離れる：離れた箱の字が1秒後も ' + node.textContent + ' のまま（タイマーが残らない）');
        // 新しいゲームでも：結果に着いて途中で newGame
        toShowDone(seed, 1); clr();
        $('[data-primary]').click(); await sleep(120);
        const node2 = $('.rs-avg'); const left2 = node2.textContent;
        ui.newGame(7); ui.show('title');
        await sleep(900);
        if (node2.textContent !== left2) fail('新しいゲームのあとも数え上げのタイマーが残った ' + left2 + ' → ' + node2.textContent);
        else note('数え上げの途中で新しいゲーム・タイトルへ：離れた箱の字は ' + left2 + ' のまま');
      }
    }
    note('結果に本物の「結果へ」で着いた ' + checkedA + ' 回（評価 ' + j(rankSeen) + '・届いた ' + j(metSeen) + '）。音は届いた＝fanfare／届かず＝low の1つだけ、評価 S のとき振動 rank');
    if (!metSeen.true || !metSeen.false) note('（注）目標に届いた・届かずの両方には出会わなかった ' + j(metSeen));
    if (!rankSeen.S) note('（注）評価 S の結果は seed 1〜60 の1年目の結果には出なかった。S の振動は retire の結果（下）で確かめる');

    // ---- B：勇退できる結果（どの年でも）。1回押しは進まない・音も振動もない・再び数え上げない。2回押しで ending ----
    const toRetire = () => {
      for (let seed = 1; seed <= 120; seed++) {
        ui.pace.reset(true); ui.newGame(seed);
        // T-807：目標を下げる足場（ui.withEasyTarget）はなくなった（T-806 で抽選が本番につながった）。ふつうの目標のまま、勇退に着くシードを探す
        if (ui.drive((v, s) => s.phase === 'result' && E.actions(s).some((a) => a.type === 'retire'))) return seed;
      }
      return null;
    };
    const rs = toRetire();
    if (rs === null) fail('勇退できる結果に着く seed が見つからない');
    else {
      clr(); cueAt.length = 0;
      ui.motion.live(true);
      ui.show('result'); // 着いたばかりの扱い（drive の最後の events に yearJudged がある）
      const v = E.view(ui.app.state); const r = v.result;
      const nm = names(); const vb = vibs();
      if (nm.length !== 1 || nm[0] !== (r.met ? 'fanfare' : 'low')) fail('勇退の結果の音 ' + nm.join(',') + '（met ' + r.met + '）');
      if ((r.rank === 'S') !== (vb.length === 1 && vb[0] === 'rank')) fail('勇退の結果の振動 ' + (vb.join(',') || '-') + '（評価 ' + r.rank + '）');
      note('勇退できる結果 seed ' + rs + '（評価 ' + r.rank + '・met ' + r.met + '）：着いたときの音 ' + nm.join(',') + '・振動 ' + (vb.join(',') || '-'));
      await sleep(900);
      const st0 = j(ui.app.state); clr(); resetApply(); const cc = engCalls;
      $('.rs-retire').click();
      if (scr() !== 'result' || j(ui.app.state) !== st0) fail('勇退の1回押しで進んだ・state が変わった（' + scr() + '）');
      if (applyTotal !== 0) fail('勇退の1回押しでエンジンに出した ' + j(applyCount));
      if (ui.sound.log.length || ui.vibe.log.length) fail('勇退の1回押しで音・振動を求めた ' + names().join(','));
      if ($('.rs-retire').textContent !== 'もう一度押すと勇退する') fail('1回押しのあとの字 ' + $('.rs-retire').textContent);
      if ($('.rs-rank-letter').classList.contains('rs-stamp-in')) fail('1回押しの描き直しで評価の印の動きをまた付けた');
      if ($('.rs-avg').textContent !== ui.fmt.rating(r.avgRating)) fail('1回押しの描き直しで平均視聴率の字が値でない ' + $('.rs-avg').textContent);
      await sleep(900);
      if (ui.sound.log.length) fail('1回押しのあとに音が増えた ' + names().join(','));
      note('勇退の1回押し：result のまま・エンジンに0回・state 同じ・音も振動もなし・印の動きと数え上げをやり直さない・900ms 後も音なし');
      // 2回目
      clr(); cueAt.length = 0; resetApply();
      let refR = JSON.parse(st0); refR = rApply.call(E, refR, E.actions(refR).find((a) => a.type === 'retire')).state;
      const tClick = performance.now();
      $('.rs-retire').click();
      if (scr() !== 'ending') fail('勇退の2回押しで ending に着かない（' + scr() + '）');
      if (applyTotal !== 1 || applyCount.retire !== 1) fail('勇退の2回押しでエンジンに出した操作 ' + j(applyCount));
      if (j(ui.app.state) !== j(refR)) fail('勇退の ending の state がエンジンだけで進めたものと違う');
      const e = E.view(ui.app.state).ending;
      if (e.reason !== 'retired') fail('勇退で終わっていない ' + e.reason);
      const card = $('.ed-card');
      if (!card || card.classList.contains('ed-enter') === reducedNow) fail('カードが出る動き（ed-enter）が設定 ' + (reducedNow ? 'reduce' : 'normal') + ' と合わない');
      const c1 = names();
      if (c1[0] !== 'fanfare' || c1.length !== 1) fail('勇退の ending の音（すぐ） ' + c1.join(',') + '（fanfare だけ）');
      const rec = ui.app.record;
      if (!rec || !rec.years || !rec.rating || rec.prev !== null) fail('確認用の起動なので前の最高記録なし・両方更新のはず ' + j(rec && { y: rec.years, r: rec.rating, p: rec.prev }));
      { // 見本の外（前の最高記録なし）では両方更新：印と2つの札・「更新」の札が出て、「これまで」の行は出ない
        const chips = $$('.ed-record-chip').map((c) => c.getAttribute('data-record')).join('+');
        if (!$('.ed-record') || chips !== 'years+rating') fail('勇退の ending に「最高記録を更新」の印（在任年数・最高視聴率）がない ' + chips);
        if (!$('.ed-years.is-new .ed-new') || !$('[data-stat="best"].is-new .ed-new')) fail('勇退の ending に「更新」の札がない');
        if ($('.ed-record-prev')) fail('前の最高記録がないのに「これまで」の行がある');
      }
      const cc2 = engCalls;
      await sleep(1100);
      const c2 = names();
      const jt = cueAt.find((x) => x.n === 'jackpot');
      if (c2.join(',') !== 'fanfare,jackpot') fail('勇退の ending の音 ' + c2.join(',') + '（fanfare,jackpot）');
      else if (!jt || jt.t - tClick < 640 || jt.t - tClick > 800) fail('jackpot が ' + (jt && (jt.t - tClick).toFixed(0)) + 'ms 後（650ms の見込み）');
      else note('勇退の2回押し：ending（retired）・エンジンに retire 1回・state はエンジンだけと JSON で同じ・音 fanfare → ' + (jt.t - tClick).toFixed(0) + 'ms 後に jackpot（1回）・カードの動き ' + (reducedNow ? 'なし（reduce）' : 'あり（normal）') + '・印 ' + $$('.ed-record-chip').map((c) => c.getAttribute('data-record')).join('+'));
      if (engCalls !== cc2) fail('jackpot のタイマーの中でエンジンを呼んだ（' + (engCalls - cc2) + ' 回）');
      if (vibs().length) fail('ending で振動した ' + vibs().join(','));
      if ($('[data-fx]')) fail('ending に data-fx');
      // ending から「タイトルへ」：音を止める。ここでは何も求めない
      clr(); $('[data-primary]').click();
      if (scr() !== 'title') fail('タイトルへで title に戻らない ' + scr());
      await sleep(300);
      if (ui.sound.log.length) fail('タイトルに戻ったあとに音を求めた ' + names().join(','));
    }

    // ---- C：更迭の ending（「結果カードへ」）。low と jackpot。ending から jackpot の前に離れる：jackpot が出ない ----
    const toFired = () => {
      for (let seed = 1; seed <= 200; seed++) {
        ui.pace.reset(true); ui.newGame(seed);
        if (ui.drive((v, s) => s.phase === 'result' && v.result.verdict === 'fired')) return seed;
      }
      return null;
    };
    const fs = toFired();
    if (fs === null) fail('更迭の結果に着く seed が見つからない');
    else {
      for (const leaveEarly of [false, true]) {
        ui.pace.reset(true); ui.newGame(fs); ui.drive((v, s) => s.phase === 'result' && v.result.verdict === 'fired');
        ui.show('result'); clr(); cueAt.length = 0;
        const b = $('[data-primary]'); const stR = j(ui.app.state);
        if (b.textContent !== '結果カードへ') fail('更迭の結果の主ボタンが「' + b.textContent + '」');
        let refF = JSON.parse(stR); refF = rApply.call(E, refF, E.actions(refF).find((a) => a.type === 'toEnding')).state;
        const tc = performance.now();
        b.click();
        if (scr() !== 'ending' || j(ui.app.state) !== j(refF)) fail('更迭の ending の state がエンジンだけと違う（' + scr() + '）');
        if (names().join(',') !== 'low') fail('更迭の ending の音（すぐ） ' + names().join(',') + '（low だけ）');
        if (leaveEarly) {
          await sleep(250);
          $('[data-primary]').click(); // タイトルへ（jackpot の前）
          await sleep(900);
          if (names().indexOf('jackpot') >= 0) fail('jackpot の前に離れたのに jackpot が出た ' + names().join(','));
          else note('更迭の ending（low）：250ms で「タイトルへ」→ 900ms 待っても jackpot は出ない（タイマーが残らない）。音 ' + names().join(','));
        } else {
          const cc = engCalls; await sleep(1000);
          const jt = cueAt.find((x) => x.n === 'jackpot');
          if (names().join(',') !== 'low,jackpot' || !jt || jt.t - tc < 640 || jt.t - tc > 800) fail('更迭の ending の音 ' + names().join(',') + '・jackpot ' + (jt && (jt.t - tc).toFixed(0)));
          else note('更迭の ending：low → ' + (jt.t - tc).toFixed(0) + 'ms 後 jackpot（1回）。見本の外では前の最高記録なし＝両方更新');
          if (engCalls !== cc) fail('更迭の ending のタイマーの中でエンジンを呼んだ');
          // 新しいゲームで残らない：もう一度 ending に着いて、すぐ newGame
        }
      }
      ui.pace.reset(true); ui.newGame(fs); ui.drive((v, s) => s.phase === 'result' && v.result.verdict === 'fired');
      ui.show('result'); clr(); $('[data-primary]').click(); await sleep(200);
      ui.newGame(9); ui.show('title'); clr();
      await sleep(900);
      if (names().length) fail('ending のあと新しいゲームでも jackpot が残った ' + names().join(','));
      else note('ending の 200ms 後に新しいゲーム：900ms 待っても音を求めない（jackpot のタイマーが残らない）');
    }
    return finish();
  }

  if (MODE === 'resultpreset') {
    const pr = document.documentElement.getAttribute('data-preset') || '';
    const sc = scr(); if (sc !== 'result' && sc !== 'ending') return 'skip';
    const label = sc + (pr ? ':' + pr : '');
    const s0 = j(ui.app.state); const v = E.view(ui.app.state);
    if (ui.sound.log.length || ui.vibe.log.length || ui.sound.created()) fail(label + '：見本で音・振動を求めた／AudioContext を作った');
    if (ui.motion.log.length || ui.motion.live() || $('[data-fx]')) fail(label + '：見本で演出が動いている');
    if ($('.rs-stamp-in') || $('.ed-enter')) fail(label + '：見本に動き（rs-stamp-in・ed-enter）が付いている');
    if (sc === 'result') {
      const r = v.result; const avg = $('.rs-avg');
      if (avg.textContent !== ui.fmt.rating(r.avgRating)) fail(label + '：平均視聴率が値でない ' + avg.textContent);
      if ($('.rs-rank-letter').textContent !== r.rank) fail(label + '：評価の印');
    } else {
      const rec = ui.app.record; const want = pr === 'record';
      const mark = $('.ed-record');
      if (!!mark !== want) fail(label + '：「最高記録を更新」の印が ' + (!!mark) + '（見本 record だけ出る）');
      if (want) {
        const n = Dopa.save.newBest(rec.prev, Dopa.save.toBest(ui.app.state));
        if (!n.years || !n.rating) fail(label + '：見本 record が両方更新でない');
        note(label + '：前の最高記録 ' + j(rec.prev) + '、印 ' + $$('.ed-record-chip').map((c) => c.textContent).join('・') + '、「これまで」の行「' + $('.ed-record-prev').textContent + '」');
      }
    }
    await sleep(1000);
    if (j(ui.app.state) !== s0 || scr() !== sc) fail(label + '：1秒待ったら変わった');
    if (ui.sound.log.length || ui.vibe.log.length || ui.sound.created()) fail(label + '：待つあいだに音・振動を求めた ' + ui.sound.log.map((e) => e.name).join(','));
    if (sc === 'result') { const avg = $('.rs-avg'); if (avg.textContent !== ui.fmt.rating(v.result.avgRating)) fail(label + '：待ったあと平均視聴率が変わった'); }
    note(label + '：静止画（音・振動・AudioContext・演出・動きなし）。1秒待っても state・画面が同じ');
    // 押す（live にしない見本）：結果の主ボタンはエンジンに1回出し、音は求めない（still の理由で log に残るのは live のときだけ）
    resetApply();
    const prim = $('[data-primary]');
    if (sc === 'ending' && prim.textContent === 'タイトルへ') { prim.click(); if (scr() !== 'title') fail(label + '：タイトルへで戻らない'); }
    if (ui.sound.log.some((e) => e.played) || ui.vibe.log.some((e) => e.done)) fail(label + '：押したあとに実際に鳴らした／振動した');
    return finish();
  }

  return 'MODE がありません: ' + MODE;
})()
