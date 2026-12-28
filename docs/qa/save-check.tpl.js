// docs/qa/save-check.tpl.js（qa 回167。T-304 の検証で作った。保存の【動き】m1〜m9 と、2回押しの armed・年をまたいだ知らせの確かめ。
// e2e が回せないセッションで、完了条件 7・11（`docs/backlog.md`「T-304 の完了条件」）を確かめる。EV5・EV7）
//
// 使い方（式のひな形。そのまま shot の --eval に渡すと全部を回す。総合テストの rsave（normal）は、下の PART を '1'・'2' に替えて2つに分けて回す）：
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SCRATCH/shots --eval docs/qa/save-check.tpl.js
//   （title の画面を ?screen=title&selftest で1回だけ開き、その中で式が動く。390 以外の幅では 'skip' を返す）
//   m8 の確かめを増やすときは、同じ式を `--seed 5` を付けて回す（?screen=title&seed=5 で開く。この形では m8 だけをやる）、
//   見本つき（--no-presets を付けない。見本の URL では m8 だけをやる）でも回す。
//
// 方式（回147 の qa の方式）：保存してよい起動（URL に引数なし）は、同じ1枚を srcdoc の iframe で開く。親は ?screen=title なので保存を止めている（m8）。
//   tools/shot.mjs は新しい文書ごと（iframe も）の頭で localStorage を消す。だから「前の起動が残した保存」は、1枚のスクリプトより前に置く
//   小さなスクリプトで書き戻す（boot(raw)）。iframe と親は同じ保存場所を使うので、親から raw()・saved() で iframe が書いたものを読める。
//   最後に保存を消す（shot は撮ったあとに localStorage が空かを見る）。
//
// 2つの進め方（play と autopilot）：
//   play：遊び方を決めた進め方（year は advance を出して route）。同じ選び方で何度回しても同じ道になる（再現の確かめ・書く時点の確かめに使う）。
//   autopilot：本物のボタン（click()）と本物のタイマー（iframe の setTimeout を 5ms に縮めたもの）だけで進める。ui.act を直接呼ばない
//     （壊れた続き m9 で、守りの入口が本当にタイマーとボタンの道で効くかを見る）。
//
// 確かめること（完了条件 7 の m1〜m8 と 11 の m9。ほかに a1〜a4）：
//   m1  保存なしで「はじめる」→ 保存に run（1年目・day 0・state と JSON で同じ）。最高記録は変わらない（なし／あり の両方）。「続きから」はない
//   m2  1年目の途中（年表の途中・本番）で開き直す → 「続きから」（1年目の4月から）→ 押す → year、state が保存の run と JSON で同じ、自動で進む、知らせなし。
//       同じ選び方で2年目の始めまで進めた state が、開き直さなかったときと JSON で同じ（乱数の状態も保存に入っている）
//   m3  年の途中では保存を書き替えない（毎回の画面で、保存の run は「いまの年の4月1日」のまま）。結果の「次の年へ」のあとだけ 2年目の4月1日に替わる
//   m4  ending に着いた直後（「タイトルへ」を押す前）に、最高記録が合わさり run が null。「タイトルへ」では保存が変わらない。開き直すと続きからがなく最高記録が出る
//       （終わり方が2つ：続投できず ending ／勇退）
//   m5  続きがあるとき「はじめから」の1回押しは文字が変わるだけで保存も変わらない。2回目で新しい1年目（run が替わる、最高記録は残る）。
//       armed は「続きから」を押す・新しいゲームを始めると消える
//   m11 （回214。T-408）最高記録の更新の知らせ：前の最高記録が 短く低い・長く高い・なし・年だけ長い・視聴率だけ高い・同じ・保存が使えない5通り・続きから・続けて2回 のとき、ending の「最高記録を更新」の印（どちらが更新か）・「更新」の札・
//       「これまで」の行・保存の最高記録（大きいほうに合わさる）・音（ending の音のあと jackpot が1回だけ）が newBest の決まりどおり。勇退で終わる道（勇退の1回押しで音が増えない）も
//   m10 （回194。T-403）音と振動の設定 prefs（キー dopautagassen.v1.prefs）：初めの値はオン・書かない／切りかえで {sound, vibe} が書かれ KEY は触らない／開き直してもオフのまま／
//       読めない prefs は項目ごとに初めの値／続きありで試聴・遊び方を行き来しても KEY は1バイトも変わらず「はじめから」の1回目は取り消される／ending まで遊んでも prefs は残る／
//       確認用の起動（?screen=・?seed=・見本）では読まず書かない。タイトルのボタンは `.actions button`（主ボタンの行）で数える（T-403 から上に切りかえと試聴・遊び方のボタンがある）
//   m6  壊れた・古い保存 22通り：タイトルが出て例外がない。読めない run なら「続きから」も続きの知らせもない。読める最高記録は出る。
//       「はじめる」（読める run があれば「続きから」）で結果まで遊べ、正しい形（format 2・broken でない）で書き直される
//   m7  localStorage が例外を投げる・ない・null・書けない（満杯）・読めない・遊んでいる最中に書けなくなる → タイトルから ending・「タイトルへ」まで例外なく遊べる
//   m8  ?seed=・?screen=・?preset=・?selftest で開いた親ページは、保存に続きがあっても読まず（loadRun・loadBest が null、「続きから」が出ない）、書かない（saveRun・saveEnd・clearRun が false）
//   m9  遊ぶと落ちるプレイ → 「続きから」を押し、本物のボタンとタイマーで進める → 落ちたところでタイトルに戻り、
//       保存の run が null・最高記録は残る・「続きから」が出ない・「はじめる」で遊べる・例外と console.error が0件
//       前半：壊れた run（history・feed・relations の null、air・counts.steps、歌手の id・genre、farewells）は resume が null にする（「続きから」が出ない）。
//       後半（T-815・D-135 (1)）：読めるが遊ぶと落ちる保存は H-081 の検査でなくなったので、正しい run の「続きから」のあと、エンジンが遊びの途中で例外を投げる（a2 と同じ形）。
//       例外を投げる所は、年の進行（タイマー）・抽選のボタン・本番（タイマー）・「次の年へ」（前は farewells がここで落ちた）の apply と、描く途中の view
//   m12 （回220・T-410）描いたあとにエンジンの外から state を壊す（view だけが落ちる）と、year の tick・show の tickShow の最初の view の try/catch が、知らせを出さずタイトルに戻す（例外0）
//   a1  年をまたいだ知らせ（引退・デビュー）がある年の4月1日から「続きから」で開くと、知らせは出ず、止まらず進む
//   a2  壊れた続きの守りは、保存してよい起動だけで効く：親ページ（?screen= などの確かめる起動）では ui.act がエンジンの例外をそのまま出し、
//       iframe（保存してよい起動）では apply・actions・view の例外を受けて、続きを消してタイトルに戻る（D-052）。
//       操作が断られた（rejected）ときは、タイトルに戻るが続き（年の始めの run）も最高記録も残り、「続きから」で続けられる（D-053。回174 で直した）
//   a3  「続きから」の入口（画面を描く手前）で例外が出ても、続きを消してタイトルに戻る（入口の try/catch。描く途中の例外は m9・a2 が見る）
//
// 2つに分ける（回545。T-733・H-079 (6)）：normal で全部を1回で回すと約231秒で、shot の --eval の1回の上限 300秒まで余りが少ない（遅い機械で越える）。
//   rsave は前半（m1〜m7）と後半（m9〜m12・a1〜a3）の2回の起動に分ける。確かめの中身は同じで、m8 と m10・a2 の親ページの分はどちらの回でもやる（軽い）。
//
// 結果は { ok, text }。式は終わりに保存を消す。
(async () => {
  const q = new URLSearchParams(location.search);
  if (innerWidth !== 390) return 'skip';
  // 分けて回すときは、ゲートがこの値を '1'（前半）か '2'（後半）に替える。替えていなければ（下線で始まるまま）全部を回す
  const PART = '__PART__';
  const WHOLE = PART.indexOf('__') === 0;
  if (!WHOLE && PART !== '1' && PART !== '2') return { ok: false, text: 'NG\n知らない PART：' + PART };
  const part = (p) => WHOLE || PART === p;
  const out = []; let ok = true;
  const fail = (m) => { ok = false; out.push('NG ' + m); };
  const note = (m) => out.push('ok ' + m);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const KEY = Dopa.config.storage.key;
  const S = Dopa.save; const E = Dopa.engine;
  const BEST = { years: 4, bestRating: 30.5, rivalWins: 1, legendCount: 0 };
  // 勇退を選べる年まで続く seed（m4・m11 が順に試して、最初に勇退できたもので確かめる）。このシードは先頭の操作だけで進め、本番のたびに目標を 10% に下げた足場（f.__easy。下の endRun・play）の通しで
  // 在任4年以上＋目標に届いた年に着くもの。T-804（M8）：ふつうの目標では抽選がまだ本番につながらず2年目で更迭になるので、足場で下げる（T-806 で外せるか見直す）。
  // 勇退できなくなったら、seed を1から順に勇退のボタンが出るまで回して探し直す（以前の値の歴史は git の履歴）
  const RETIRE_SEEDS = [4, 13, 15];
  const j = (x) => JSON.stringify(x);

  // ---- m8（どの親ページでもやる。この式を ?seed=・見本つきでも回して確かめる） ----
  const guardPage = q.has('seed') || q.has('screen') || q.has('preset') || q.has('selftest');
  try {
    localStorage.removeItem(KEY);
    localStorage.setItem(KEY, S.serialize({ best: BEST, run: S.toRun(E.create({ seed: 3 })) }));
    const before = localStorage.getItem(KEY);
    const st = Dopa.ui.store;
    const why = location.search || '(引数なし)';
    if (guardPage) {
      if (st.enabled()) fail('m8 ' + why + ' で ui.store が止まっていない');
      if (st.loadRun() !== null) fail('m8 ' + why + ' で続きを読んだ');
      if (st.loadBest() !== null) fail('m8 ' + why + ' で最高記録を読んだ');
      if (st.saveRun(S.toRun(E.create({ seed: 4 }))) !== false) fail('m8 ' + why + ' で run を書いた');
      if (st.saveEnd(BEST) !== false) fail('m8 ' + why + ' で saveEnd が書いた');
      if (st.clearRun() !== false) fail('m8 ' + why + ' で clearRun が書いた');
      if (st.saveBest(BEST) !== false) fail('m8 ' + why + ' で saveBest が書いた');
      if (localStorage.getItem(KEY) !== before) fail('m8 ' + why + ' で保存が変わった');
      else note('m8 ' + why + '：読まず（loadRun・loadBest が null）、書かず（saveRun・saveEnd・clearRun・saveBest が false、保存の文字列は同じ）');
      // m10（回194。T-403）：音と振動の設定 prefs も、確認用の起動では読まず・書かない（loadPrefs は初めの値、savePrefs・togglePref は書かない）
      try {
        const PKp = KEY + '.prefs'; const P0 = '{"sound":false,"vibe":false}';
        localStorage.setItem(PKp, P0);
        const lp = st.loadPrefs();
        if (lp.sound !== true || lp.vibe !== true) fail('m10 ' + why + ' で prefs を読んだ ' + j(lp));
        if (st.savePrefs({ sound: true, vibe: true }) !== false) fail('m10 ' + why + ' で savePrefs が書いた');
        const s0 = Dopa.ui.sound.on(); const v0 = Dopa.ui.vibe.on();
        st.togglePref('sound'); st.togglePref('vibe');
        if (localStorage.getItem(PKp) !== P0) fail('m10 ' + why + ' で togglePref が prefs を書き換えた ' + localStorage.getItem(PKp));
        st.applyPrefs();
        if (Dopa.ui.sound.on() !== true || Dopa.ui.vibe.on() !== true) fail('m10 ' + why + ' で applyPrefs が保存の設定を入れた（確認用の起動は初めの値のはず）');
        Dopa.ui.sound.set(s0); Dopa.ui.vibe.set(v0);
        if (!ok) { /* 上で NG */ } else note('m10 ' + why + '：prefs を読まず（loadPrefs は初めの値のオン・オン）、書かず（savePrefs が false、togglePref は保存の文字列を書き換えない）、applyPrefs は入れ替えない');
        localStorage.removeItem(PKp);
      } catch (e) { fail('m10 ' + why + ' 例外 ' + e.message); }
      // a2：壊れた続きの守りは、保存してよい起動だけ。確かめる起動（この親）では、エンジンの例外をそのまま出して見つける（守りが例外を飲み込まない）
      const ui0 = Dopa.ui; const origApply = E.apply; let thrown = null; let ret = 'まだ';
      try {
        ui0.startGame(3); // 遊んでいるプレイと同じ（live true）。保存は止まっているので書かない
        const act = E.actions(ui0.app.state)[0];
        E.apply = function () { throw new Error('boom-a2'); };
        try { ret = ui0.act(act); } catch (e) { thrown = e; }
      } catch (e) { fail('a2 準備 ' + e.message); }
      E.apply = origApply;
      ui0.app.state = null; ui0.app.events = []; ui0.app.live = false; ui0.app.abandoned = null;
      if (!thrown || thrown.message !== 'boom-a2') fail('a2 ' + why + ' でエンジンの例外が出なかった（守りが飲み込んだ。返り値 ' + String(ret) + '）');
      else note('a2 ' + why + '：保存しない起動では、ui.act がエンジンの例外をそのまま出す（守りは効かない。テストやゲートが不具合を見落とさない）');
      // a2（回174。T-306・D-053）：rejected も同じ。保存しない起動では、続きを残してタイトルに戻るのではなく、例外をそのまま出す
      {
        let thrownR = null; let retR = 'まだ'; const origApply2 = E.apply;
        try {
          ui0.startGame(3);
          const actR = E.actions(ui0.app.state)[0];
          E.apply = function (st) { return { state: st, events: [{ type: 'rejected', reason: 'boom-a2r' }] }; };
          try { retR = ui0.act(actR); } catch (e) { thrownR = e; }
        } catch (e) { fail('a2 rejected 準備 ' + e.message); }
        E.apply = origApply2;
        ui0.app.state = null; ui0.app.events = []; ui0.app.live = false; ui0.app.abandoned = null;
        if (!thrownR || String(thrownR.message).indexOf('boom-a2r') < 0) fail('a2 ' + why + ' で rejected の例外が出なかった（守りが飲み込んだ。返り値 ' + String(retR) + '）');
        else note('a2 ' + why + '：保存しない起動では、rejected も ui.act が例外として出す');
      }
    }
  } catch (e) { fail('m8 例外 ' + e.message); }
  try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.prefs'); } catch (e) { /* 使えない */ }
  if (q.get('screen') !== 'title' || q.has('seed') || q.has('preset')) {
    return { ok, text: (ok ? 'ok' : 'NG') + '（m8 だけ）\n' + out.join('\n') };
  }

  // ---- 起動：同じ1枚を srcdoc の iframe（引数なし＝保存してよい起動）で新しく開く ----
  // 親（?screen=title で起動済み）の outerHTML には、起動が終わった印（<html> の data-ready・data-selftest・data-preset・data-error）と描いた画面が入っている。
  // そのまま srcdoc にすると、iframe の起動が終わる前の「親の写し」を起動済みと見間違える（回167。8回に1回、押しても何も起きない）。印を外して使う
  const html = '<!DOCTYPE html>' + document.documentElement.outerHTML.replace(/^<html([^>]*)>/, (m, attrs) => '<html' + attrs.replace(/\sdata-(ready|selftest|preset|error)="[^"]*"/g, '') + '>');
  // 全部の iframe で、頭に置くもの：エラーを集める。タイマーの待ちを5msにする（autopilot が本物のタイマーで速く進められるように）
  const PRE_COMMON = 'window.__errs=[];addEventListener("error",function(e){__errs.push(String(e.message))});'
    + 'var __ce=console.error;console.error=function(){__errs.push("console.error "+Array.prototype.join.call(arguments," "));return __ce.apply(console,arguments)};'
    + 'var __st=window.setTimeout;window.setTimeout=function(f,ms){var a=Array.prototype.slice.call(arguments);a[1]=Math.min(ms||0,5);return __st.apply(window,a)};';
  async function boot(raw, pre) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;border:0;opacity:0;pointer-events:none';
    window.__raw = raw;
    const restore = '<script>' + PRE_COMMON
      + 'try{if(parent.__raw!==null&&parent.__raw!==undefined)localStorage.setItem(' + j(KEY) + ',parent.__raw)}catch(e){}' + (pre || '') + '<\/script>';
    f.srcdoc = html.replace('<head>', '<head>' + restore);
    document.body.appendChild(f);
    for (let i = 0; i < 200; i++) {
      await sleep(25);
      const d = f.contentDocument;
      if (d && d.readyState !== 'loading' && d.documentElement && d.documentElement.getAttribute('data-ready') === '1' && d.getElementById('app').getAttribute('data-screen') === 'title' && f.contentWindow.Dopa && f.contentWindow.Dopa.ui.app.screen === 'title') return f;
    }
    throw new Error('iframe が起動しない');
  }
  const raw = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const saved = () => { const r = raw(); try { return JSON.parse(r === null ? 'null' : r); } catch (e) { return { unreadable: r }; } };
  const dd = (f) => f.contentDocument;
  const scr = (f) => dd(f).getElementById('app').getAttribute('data-screen');
  const qs = (f, s) => dd(f).querySelector(s);
  const qsa = (f, s) => Array.from(dd(f).querySelectorAll(s));
  const hasResume = (f) => !!qs(f, '[data-resume]');
  const errs = (f) => f.contentWindow.__errs || [];
  const stateOf = (f) => f.contentWindow.Dopa.ui.app.state;

  // 1つの画面で本物のボタンを1つ押す（play と autopilot が共通で使う）。押せたら true。year と show は呼び出し側が決める
  // T-804：M8 の流れ（year → show → result → ending）。抽選の画面（T-807 から）は主ボタンを押せば進む
  function clickStep(f, sc) {
    const primary = () => qs(f, '[data-primary]');
    if (sc === 'result' && qs(f, '.rs-retire') && f.__retire) {
      qs(f, '.rs-retire').click(); qs(f, '.rs-retire').click();
    } else if (primary() && !primary().disabled) primary().click();
    else return false;
    return true;
  }

  // play：遊び方を決めた進め方。stop(sc, st) が true になったらその画面で止める（押さない）。hook(sc, st) は毎回の画面で呼ぶ。止まった画面の名前を返す
  function play(f, stop, hook) {
    const w = f.contentWindow; const ui = w.Dopa.ui; const We = w.Dopa.engine;
    ui.yearRun.reset(true); // 止めておく（タイマーを動かさない。advance は下で自分で出す）
    for (let n = 0; n < 60000; n++) {
      const sc = scr(f); const st = ui.app.state;
      if (sc === 'title') return 'title';
      if (hook) hook(sc, st);
      if (stop && stop(sc, st)) return sc;
      if (sc === 'year') { ui.newYearNotice.clear(); ui.act(We.actions(st)[0]); ui.route(); }
      else if (sc === 'show') { if (f.__easy && st.target !== 10) ui.app.state = Object.assign({}, st, { target: 10 }); if (We.view(ui.app.state).show.done) qs(f, '[data-primary]').click(); else ui.run(ui.findAction('perform')); }
      else if (!clickStep(f, sc)) throw new Error('押せない ' + sc);
    }
    return 'cap';
  }

  // autopilot：本物のボタンと本物のタイマーだけで進める。stop(sc) が true なら止まる。msCap（ミリ秒）で打ち切り
  async function autopilot(f, stop, msCap) {
    const t0 = Date.now(); let idle = 0;
    while (Date.now() - t0 < (msCap || 40000)) {
      const sc = scr(f);
      if (sc === 'title') return 'title';
      if (stop && stop(sc)) return sc;
      if (errs(f).length) return 'errs:' + sc; // 例外が出たら待たずに止める（守りが効かないとき、40秒ずつ待たない）
      let acted = false;
      if (sc === 'year') {
        // T-607（回324-1）：年をまたいだ知らせ（.y-news）は年の進行を止めない（最初の1歩を待つだけ）。「▶ 進める」（.y-pause）を押すと逆に止まるので、押さずに本物のタイマーに任せる
      } else if (sc === 'show') {
        const v = f.contentWindow.Dopa.engine.view(stateOf(f)).show;
        if (v.done) { qs(f, '[data-primary]').click(); acted = true; }
      } else acted = clickStep(f, sc);
      await sleep(acted ? 2 : 8);
      idle = acted ? 0 : idle + 1;
      if (idle > 4000) return 'idle:' + sc;
    }
    return 'timeout:' + scr(f);
  }

  const title = (f) => dd(f).getElementById('app').textContent;
  const restartBtn = (f) => qs(f, 'button[data-confirm]');
  const bestShown = (f) => { const y = qs(f, '.best-years'); const r = qs(f, '.best-rating'); return y ? y.textContent + '/' + r.textContent : null; };
  const wantBest = (f, b) => b.years + '年/' + f.contentWindow.Dopa.ui.fmt.rating(b.bestRating);

  try {
    let f = null;
    if (part('1')) { // ---- 前半（m1〜m7） ----
    // ===== m1 =====
    f = await boot(null);
    if (!f.contentWindow.Dopa.ui.store.enabled()) fail('iframe で保存が止まっている（引数なしのはず）');
    if (hasResume(f) || restartBtn(f)) fail('m1 保存なしなのに「続きから」か「はじめから」がある');
    const btns = qsa(f, '.actions button'); // 主ボタンの行だけを数える（回194。T-403 からタイトルの上に音・振動の切りかえと「サウンドの試聴」「遊び方」のボタンがある）
    if (btns.length !== 1 || btns[0].textContent !== 'はじめる' || !btns[0].hasAttribute('data-primary')) fail('m1 保存なしの主ボタンが「はじめる」1つでない');
    if (title(f).indexOf('続き') >= 0) fail('m1 保存なしなのに「続き」の文字が出ている');
    f.contentWindow.Dopa.ui.startSeed = 11;
    btns[0].click();
    let s = saved();
    if (!s || s.format !== 2 || !s.run || s.run.year !== 1 || s.run.day !== 0 || s.best !== null) fail('m1 はじめる直後の保存 ' + String(raw()).slice(0, 90));
    else if (j(s.run) !== j(stateOf(f))) fail('m1 保存の run が state と JSON で違う');
    else if (j(Object.keys(s)) !== j(['format', 'best', 'run'])) fail('m1 保存のキーが3つでない ' + j(Object.keys(s)));
    else note('m1 保存なしで「はじめる」→ 保存 {format 2, best null, run 1年目 day 0（state と JSON で同じ）}');
    const run1 = raw() || S.serialize({ best: null, run: S.toRun(E.create({ seed: 11 })) }); // 1年目の4月1日の保存（m1 が落ちても後ろを回せるよう、なければ作る）
    // 最高記録があるとき：はじめるで最高記録が変わらない
    f.remove();
    f = await boot(S.serialize({ best: BEST, run: null }));
    if (hasResume(f)) fail('m1 run がないのに続きから');
    if (bestShown(f) !== wantBest(f, BEST)) fail('m1 最高記録が出ない ' + bestShown(f));
    f.contentWindow.Dopa.ui.startSeed = 12;
    qs(f, '[data-primary]').click();
    s = saved();
    if (!s || !s.run || s.run.year !== 1 || j(s.best) !== j(BEST)) fail('m1 最高記録ありで「はじめる」→ 保存 ' + String(raw()).slice(0, 120));
    else note('m1 最高記録があるとき「はじめる」→ run が入り、最高記録は同じ');
    f.remove();

    // ===== m2・m3：1年目の途中で開き直す。年の途中は保存を書き替えない =====
    const viol = []; let midYear = null; let midShow = null; let year2Direct = null; let seenYear2Raw = null;
    // 1年目の始めから2年目の始めまで play で進める。毎回の画面で、保存の run が「いまの年の4月1日」のままであること
    f = await boot(null);
    f.contentWindow.Dopa.ui.startSeed = 11;
    qs(f, '[data-primary]').click();
    const rawA1 = raw();
    play(f, (sc, st) => st.year === 2 && sc === 'year', (sc, st) => {
      const sv = saved();
      if (st.phase !== 'ending') {
        if (!sv || !sv.run || sv.run.year !== st.year || sv.run.day !== 0) viol.push(sc + ' 年' + st.year + ' 日' + st.day + ' の保存 run は ' + (sv && sv.run ? sv.run.year + '年 day' + sv.run.day : '(なし)'));
      }
      if (sc === 'year' && st.day > 0 && !midYear) midYear = raw();
      if (sc === 'show' && !midShow) midShow = raw();
    });
    year2Direct = j(stateOf(f));
    seenYear2Raw = saved();
    if (viol.length) fail('m3 年の途中で保存が書き替わった/ずれた ' + viol.slice(0, 3).join(' | '));
    else note('m3 1年目のあいだ（予算会議から本番・結果まで）、どの画面でも保存の run は1年目の4月1日のまま');
    if (!seenYear2Raw || !seenYear2Raw.run || seenYear2Raw.run.year !== 2 || seenYear2Raw.run.day !== 0 || j(seenYear2Raw.run) !== year2Direct) fail('m3 「次の年へ」のあとの保存が2年目の4月1日の state でない ' + String(raw()).slice(0, 90));
    else note('m3 「次の年へ」のあと保存の run が 2年目の4月1日（state と JSON で同じ）');
    if (seenYear2Raw && j(seenYear2Raw.best) !== 'null') fail('m3 最高記録が増えた');
    f.remove();
    // 途中の保存で開き直す
    for (const [label, mid] of [['年表の途中', midYear], ['本番', midShow]]) {
      f = await boot(mid);
      const ry = qs(f, '.resume-year');
      if (!hasResume(f) || !ry || ry.textContent !== '1年目の4月から') { fail('m2 ' + label + 'で閉じて開き直すと「続きから」（1年目の4月から）が出ない ' + (ry && ry.textContent)); f.remove(); continue; }
      const low = qsa(f, '.actions button'); // 主ボタンの行（回194。T-403）
      if (!low[low.length - 1].hasAttribute('data-resume') || !low[low.length - 1].hasAttribute('data-primary') || low[low.length - 1].textContent !== '続きから') fail('m2 「続きから」が主ボタン（いちばん下）でない');
      if (!restartBtn(f) || restartBtn(f).textContent !== 'はじめから' || low.indexOf(restartBtn(f)) !== low.length - 2) fail('m2 「はじめから」が「続きから」の1つ上の data-confirm でない');
      const ui = f.contentWindow.Dopa.ui;
      qs(f, '[data-resume]').click();
      const same = j(ui.app.state) === j(JSON.parse(mid).run);
      const yr = ui.yearRun.state();
      const st0 = ui.app.state;
      const notice = qs(f, '.y-news') || ui.newYearNotice.get();
      if (scr(f) !== 'year' || !same || st0.day !== 0 || st0.year !== 1) fail('m2 ' + label + ' 続きから → year でない/保存の run と違う（画面 ' + scr(f) + ' 同じ ' + same + '）');
      else if (yr.paused || !yr.ticking) fail('m2 続きからで自動で進まない ' + j(yr));
      else if (notice) fail('m2 続きからで知らせが出た');
      else if (!/4月1日/.test(f.contentWindow.Dopa.engine.view(st0).date.label)) fail('m2 日付が4月1日でない ' + f.contentWindow.Dopa.engine.view(st0).date.label);
      else note('m2 ' + label + 'で閉じて開き直す → 「続きから」（1年目の4月から。いちばん下・主ボタン、上に「はじめから」）→ year（1年目の4月1日、state は保存の run と JSON で同じ）、自動で進む（paused false・ticking true）、知らせなし');
      if (errs(f).length) fail('m2 errs ' + errs(f).join('|'));
      f.remove();
    }
    // 再現：開き直して続けた道が、開き直さなかった道と同じ（乱数の状態も保存に入っている）
    f = await boot(rawA1);
    qs(f, '[data-resume]').click();
    play(f, (sc, st) => st.year === 2 && sc === 'year');
    const year2Resumed = j(stateOf(f));
    if (year2Resumed !== year2Direct) fail('m2 同じ選び方なのに、開き直した道の2年目の始めが違う（再現しない）');
    else note('m2 開き直して続けた道と、開き直さなかった道で、2年目の4月1日の state が JSON で同じ（' + year2Direct.length + ' 文字）');
    const savedB2 = saved();
    if (!savedB2 || j(savedB2.run) !== year2Direct) fail('m3 続きからで始めたあとも「次の年へ」で2年目の保存に替わる');
    else note('m3 「続きから」で始めたプレイも「次の年へ」で 2年目の4月1日の保存に替わる');
    f.remove();

    // ===== m4：ending に着いた直後の保存 =====
    const PREV = { years: 1, bestRating: 99.5, rivalWins: 0, legendCount: 7 };
    async function endCheck(label, seed, wantRetire, prevBest) {
      const f2 = await boot(prevBest ? S.serialize({ best: prevBest, run: null }) : null);
      f2.__retire = wantRetire; f2.__easy = wantRetire;
      f2.contentWindow.Dopa.ui.startSeed = seed;
      qs(f2, '[data-primary]').click();
      let retired = false;
      const at = play(f2, (sc) => sc === 'ending', (sc) => { if (sc === 'result' && wantRetire && qs(f2, '.rs-retire')) retired = true; });
      if (at !== 'ending') { fail('m4 ' + label + ' ending に着かない ' + at); f2.remove(); return null; }
      const pre = saved(); const preRaw = raw();
      const ui = f2.contentWindow.Dopa.ui; const We = f2.contentWindow.Dopa.engine;
      const t = f2.contentWindow.Dopa.save.toBest(ui.app.state);
      const vend = We.view(ui.app.state).ending;
      if (wantRetire && !retired) { note('m4 ' + label + '：seed ' + seed + ' には勇退を選べる年がなかった（この seed では勇退の確かめは飛ばす）'); f2.remove(); return 'noretire'; }
      if (!pre || pre.run !== null || !pre.best) { fail('m4 ' + label + ' ending に着いた直後の保存 ' + String(preRaw).slice(0, 120)); f2.remove(); return null; }
      const exp = { years: Math.max(prevBest ? prevBest.years : 0, t.years), bestRating: Math.max(prevBest ? prevBest.bestRating : 0, t.bestRating), rivalWins: Math.max(prevBest ? prevBest.rivalWins : 0, t.rivalWins), legendCount: Math.max(prevBest ? prevBest.legendCount : 0, t.legendCount) };
      const got = pre.best;
      if (got.years !== exp.years || got.bestRating !== exp.bestRating || got.rivalWins !== exp.rivalWins || got.legendCount !== exp.legendCount) fail('m4 ' + label + ' 最高記録が「大きいほう」にならない ' + j(got) + ' 期待 ' + j(exp));
      else if (t.years !== vend.years) fail('m4 ' + label + ' toBest.years と ending の在任年数が違う');
      else note('m4 ' + label + '（seed ' + seed + '）：ending に着いた直後（「タイトルへ」の前）に run が null・最高記録が前の記録と合わさった ' + j(got) + (prevBest ? '（前 ' + j(prevBest) + '）' : ''));
      if (ui.app.state.phase !== 'ending') fail('m4 ending で止まっていない');
      qs(f2, '[data-primary]').click(); // タイトルへ
      if (scr(f2) !== 'title') fail('m4 ' + label + ' タイトルへ で title に戻らない');
      if (raw() !== preRaw) fail('m4 ' + label + ' 「タイトルへ」で保存が変わった（finish では書かない約束）');
      else note('m4 ' + label + '：「タイトルへ」で保存は変わらない');
      if (hasResume(f2) || !qs(f2, '.best-years')) fail('m4 ' + label + ' タイトルに戻ったあと「続きから」がある/最高記録がない');
      if (errs(f2).length) fail('m4 ' + label + ' errs ' + errs(f2).join('|'));
      f2.remove();
      // 「タイトルへ」を押さずに閉じた形：ending の直後の保存で開き直す
      const f3 = await boot(preRaw);
      if (hasResume(f3)) fail('m4 ' + label + ' 開き直すと終わったプレイが「続きから」になる');
      else if (bestShown(f3) !== wantBest(f3, got)) fail('m4 ' + label + ' 開き直したタイトルの最高記録が保存と違う ' + bestShown(f3));
      else note('m4 ' + label + '：「タイトルへ」を押さずに閉じて開き直す → 続きからなし、最高記録 ' + bestShown(f3));
      f3.remove();
      return 'ok';
    }
    await endCheck('続投できず ending（最高記録なし）', 6, false, null);
    await endCheck('続投できず ending（前の最高記録あり。大きいほうが残る）', 8, false, PREV);
    let rr = null;
    for (const sd of RETIRE_SEEDS) { rr = await endCheck('勇退して ending', sd, true, PREV); if (rr === 'ok') break; }
    if (rr !== 'ok') fail('m4 勇退で ending に着く確かめができなかった（seed ' + RETIRE_SEEDS.join('・') + ' に勇退を選べる年がない）');

    // ===== m5：「はじめから」の2回押し（armed） =====
    f = await boot(S.serialize({ best: BEST, run: S.toRun(E.create({ seed: 21 })) }));
    const rawBefore5 = raw();
    if (!hasResume(f) || !restartBtn(f)) fail('m5 続きがあるのに「続きから」「はじめから」がない');
    else {
      restartBtn(f).click();
      if (scr(f) !== 'title' || restartBtn(f).textContent !== 'もう一度押すと続きが消えます' || restartBtn(f).getAttribute('aria-pressed') !== 'true') fail('m5 1回押しで進んだ/文字が変わらない ' + scr(f) + ' ' + restartBtn(f).textContent);
      else if (raw() !== rawBefore5) fail('m5 1回押しで保存が変わった');
      else note('m5 「はじめから」1回押し → title のまま、文字が「もう一度押すと続きが消えます」（aria-pressed true）、保存は同じ');
      if (!hasResume(f) || qsa(f, '.actions button').pop() !== qs(f, '[data-resume]')) fail('m5 armed のあと主ボタンが「続きから」でなくなった');
      f.contentWindow.Dopa.ui.startSeed = 22;
      restartBtn(f).click();
      const a5 = saved();
      if (scr(f) !== 'year' || !a5 || !a5.run || a5.run.year !== 1 || a5.run.seed !== 22 || j(a5.best) !== j(BEST)) fail('m5 2回目で新しい1年目にならない ' + String(raw()).slice(0, 100));
      else if (a5.run.seed === 21) fail('m5 古い続きが残った');
      else note('m5 2回目で新しいゲーム（seed 22 の1年目）→ run が替わり、最高記録は残る');
      if (f.contentWindow.Dopa.ui.yearRun.state().paused) fail('m5 新しいゲームが自動で進まない');
      // armed が新しいゲームのあとに残らない（title を出し直す。実際の道では新しい文書だが、同じ文書で出し直して armed の変数が消えたかを見る）
      f.contentWindow.Dopa.ui.show('title');
      if (!restartBtn(f) || restartBtn(f).textContent !== 'はじめから' || restartBtn(f).getAttribute('aria-pressed') !== 'false') fail('m5 新しいゲームを始めたあと armed が残っている ' + (restartBtn(f) && restartBtn(f).textContent));
      else note('m5 armed は新しいゲームを始めると消える（title を出し直すと文字が「はじめから」）');
    }
    f.remove();
    f = await boot(S.serialize({ best: BEST, run: S.toRun(E.create({ seed: 23 })) }));
    restartBtn(f).click(); // armed
    if (restartBtn(f).textContent !== 'もう一度押すと続きが消えます') fail('m5 armed にならない');
    qs(f, '[data-resume]').click();
    f.contentWindow.Dopa.ui.show('title');
    if (!restartBtn(f) || restartBtn(f).textContent !== 'はじめから' || restartBtn(f).getAttribute('aria-pressed') !== 'false') fail('m5 「続きから」を押したあと armed が残っている ' + (restartBtn(f) && restartBtn(f).textContent));
    else note('m5 armed は「続きから」を押すと消える（title を出し直すと文字が「はじめから」）');
    if (j(saved().run) !== j(S.toRun(E.create({ seed: 23 })))) fail('m5 「続きから」で保存の run が変わった（書き直さない約束）');
    f.remove();

    // ===== m6：壊れた・古い保存 =====
    const good = S.toRun(E.create({ seed: 5 }));
    const mod = (fn) => { const r = JSON.parse(JSON.stringify(good)); fn(r); return r; };
    const withRun = (r, b) => JSON.stringify({ format: 2, best: b === undefined ? BEST : b, run: r });
    const cases = [
      // [名前, 保存の文字列, 続きから, 最高記録]
      ['空文字', '', false, false],
      ['{', '{', false, false],
      ['文字列の null', 'null', false, false],
      ['配列', '[]', false, false],
      ['数', '5', false, false],
      ['format 1（見本の形）', JSON.stringify({ format: 1, records: [{ years: 3 }] }), false, false],
      ['format が文字列の "2"', JSON.stringify({ format: '2', best: BEST, run: good }), false, false],
      ['run の v が 0', withRun(mod((r) => { r.v = 0; })), false, true],
      ['run の v が 1（版1）', withRun(mod((r) => { r.v = 1; })), false, true],
      ['run の v が 3', withRun(mod((r) => { r.v = 3; })), false, true],
      ['run の phase が show', withRun(mod((r) => { r.phase = 'show'; })), false, true],
      ['run の day が 1', withRun(mod((r) => { r.day = 1; })), false, true],
      ['run の finished が true', withRun(mod((r) => { r.finished = true; })), false, true],
      ['run の ending が {}', withRun(mod((r) => { r.ending = {}; })), false, true],
      ['run の year が文字列', withRun(mod((r) => { r.year = '1'; })), false, true],
      ['run の singers が []', withRun(mod((r) => { r.singers = []; })), false, true],
      ['run の mode が知らない値', withRun(mod((r) => { r.mode = 'zzz'; })), false, true],
      ['run のキーが足りない（history なし）', withRun(mod((r) => { delete r.history; })), false, true],
      ['run が文字列', withRun('abc'), false, true],
      ['run が配列', withRun([]), false, true],
      ['best の数が文字列', JSON.stringify({ format: 2, best: { years: '4', bestRating: '30', rivalWins: 1, legendCount: 0 }, run: good }), true, false],
      ['best のキーがない', JSON.stringify({ format: 2, run: good }), true, false],
      ['best が NaN 相当（null の数）', JSON.stringify({ format: 2, best: { years: null, bestRating: 30, rivalWins: 1, legendCount: 0 }, run: good }), true, false],
    ];
    let m6ok = 0;
    for (const [name, rawc, expRun, expBest] of cases) {
      f = await boot(rawc);
      const gotRun = hasResume(f); const gotBest = !!qs(f, '.best-years');
      let bad = null;
      if (gotRun !== expRun) bad = '続きから ' + gotRun + '（期待 ' + expRun + '）';
      else if (gotBest !== expBest) bad = '最高記録 ' + gotBest + '（期待 ' + expBest + '）';
      else if (expBest && bestShown(f) !== wantBest(f, BEST)) bad = '最高記録の値 ' + bestShown(f);
      else if (!expRun && title(f).indexOf('続き') >= 0) bad = '読めない続きなのに「続き」の文字が出ている';
      else if (!expRun && !!restartBtn(f)) bad = '続きがないのに「はじめから」がある';
      if (bad) { fail('m6 ' + name + '：' + bad); f.remove(); continue; }
      // 遊ぶ：続きがなければ「はじめる」、あれば「続きから」
      f.contentWindow.Dopa.ui.startSeed = 31;
      qs(f, expRun ? '[data-resume]' : '[data-primary]').click();
      const r = saved();
      if (!expRun && (!r || r.format !== 2 || !r.run || r.run.year !== 1 || r.run.seed !== 31 || S.parse(raw()).broken)) bad = '「はじめる」のあとの保存が正しい形でない ' + String(raw()).slice(0, 80);
      else if (expRun && scr(f) !== 'year') bad = '「続きから」で year に行かない';
      else if (expBest && !expRun && j(r.best) !== j(BEST)) bad = '最高記録が書き直しで消えた ' + j(r.best);
      if (!bad) {
        // 「続きから」は保存を書き直さない（年の始めの run と同じ中身）ので、書き直しは2年目の始め（yearStarted）で見る。「はじめる」は結果で見る
        const p = play(f, expRun ? (sc, st) => sc === 'year' && st.year === 2 : (sc) => sc === 'result');
        if (p !== (expRun ? 'year' : 'result')) bad = '遊べない ' + p;
        else {
          const r2 = saved();
          if (!r2 || r2.format !== 2 || S.parse(raw()).broken || !r2.run) bad = '遊んだあとの保存が正しい形でない ' + String(raw()).slice(0, 80);
          if (!bad && expBest && !expRun && j(r2.best) !== j(BEST)) bad = '遊んだあと最高記録が消えた';
        }
      }
      if (!bad && errs(f).length) bad = 'errs ' + errs(f).join('|');
      if (bad) fail('m6 ' + name + '：' + bad); else m6ok++;
      f.remove();
    }
    if (m6ok === cases.length) note('m6 壊れた・古い保存 ' + cases.length + ' 通りすべて：タイトルが出て例外なし、読めない run なら「続きから」も続きの知らせもない、読める最高記録は出る、遊べて、正しい形（format 2・broken でない）で書き直される');

    // ===== m7：localStorage が使えない =====
    const pres = {
      'getter が例外': 'Object.defineProperty(window,"localStorage",{get:function(){throw new Error("denied")}});',
      'undefined': 'Object.defineProperty(window,"localStorage",{value:undefined});',
      'null': 'Object.defineProperty(window,"localStorage",{value:null});',
      'setItem が例外（満杯）': 'Storage.prototype.setItem=function(){throw new Error("QuotaExceededError")};',
      'getItem が例外': 'Storage.prototype.getItem=function(){throw new Error("denied")};',
      'getItem も setItem も例外': 'Storage.prototype.getItem=function(){throw new Error("denied")};Storage.prototype.setItem=function(){throw new Error("denied")};',
    };
    for (const k of Object.keys(pres)) {
      try { localStorage.removeItem(KEY); } catch (e) { /* */ }
      f = await boot(null, pres[k]);
      let bad = null;
      if (hasResume(f)) bad = '続きから';
      // m7 は6通りとも、この seed の1年目から ending まで本物のタイマーで通す。回533 で 41 → 48：毎年ちがう企画会議の値で seed 41 は5年続くようになり
      // （前は3年）、normal の全体が shot の --eval の上限 300秒を超えた。48 は前の 41 と同じ3年で終わる（確かめの中身は変えない）
      f.contentWindow.Dopa.ui.startSeed = 48;
      qs(f, '[data-primary]').click();
      const p = bad ? 'x' : await autopilot(f, null, 60000);
      if (!bad && p !== 'title') bad = 'タイトルに戻らない ' + p;
      if (!bad && errs(f).length) bad = 'errs ' + errs(f).join('|');
      if (!bad && (scr(f) !== 'title' || hasResume(f) || qs(f, '[data-primary]').textContent !== 'はじめる')) bad = '終わったあとのタイトルが「はじめる」だけでない';
      if (bad) fail('m7 ' + k + '：' + bad); else note('m7 ' + k + '：タイトル → はじめる → 1年目から ending → タイトルへ まで、本物のボタンとタイマーで、例外・console.error なし');
      f.remove();
    }
    // 遊んでいる最中に書けなくなる（続きから始めて、途中から setItem が例外）
    f = await boot(run1);
    qs(f, '[data-resume]').click();
    f.contentWindow.Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
    // 上限は止まったままを見つけるためのもの（回512 で 60秒 → 120秒。出演交渉のスロット（16.8）が増え、動きあり（normal）の7年の通しが 62秒かかる）
    const pm = await autopilot(f, null, 120000);
    if (pm !== 'title' || errs(f).length) fail('m7 遊んでいる最中に書けなくなった：' + pm + ' ' + errs(f).join('|'));
    else note('m7 続きから始めて、途中から setItem が例外 → ending・タイトルへ まで例外なし');
    f.remove();
    try { localStorage.removeItem(KEY); } catch (e) { /* */ }

    } // ---- 前半ここまで ----

    if (part('2')) { // ---- 後半（m9〜m12・a1〜a3） ----
    // ===== m9：遊ぶと落ちるプレイを、画面の守りがタイトルに戻す =====
    // 前半：create の run を壊したもの。resume が null にする（「続きから」が出ない。守りの手前で止まる）。もし resume が通すようになったら、押して落ちてタイトルに戻ることを見る
    //       歌手の id・genre（H-081。T-815 で resume が読まなくなった）は、通ったら不合格（本番の曲が守りの外で例外になる）
    const base7 = S.toRun(E.create({ seed: 7 }));
    const mod7 = (fn) => { const r = JSON.parse(JSON.stringify(base7)); fn(r); return r; };
    const breaks = {
      'history に null': mod7((r) => { r.history = [null]; }),
      'feed に null': mod7((r) => { r.feed = [null]; }),
      'relations に null': mod7((r) => { r.relations = [null]; }),
      'farewells に null': mod7((r) => { r.farewells = [null]; }),
      'air が知らない値': mod7((r) => { r.air = { key: 'zzz' }; }),
      'counts.steps が {}': mod7((r) => { r.counts.steps = {}; }),
      '歌手の genre が知らないキー': mod7((r) => { for (const x of r.singers) x.genre = 'zzz'; }),
      'singers[1].id がない': mod7((r) => { delete r.singers[1].id; }),
    };
    const MUST_NULL = ['farewells に null', '歌手の genre が知らないキー', 'singers[1].id がない'];
    // 後半：読める run のまま、エンジンの call が when の所で例外を投げる
    const faults = [
      { name: 'apply が year で例外（年の進行のタイマー）', call: 'apply', when: (st) => st.phase === 'year' },
      { name: 'apply が plan で例外（抽選のボタン）', call: 'apply', when: (st) => st.phase === 'plan' },
      { name: 'apply が cast で例外（抽選のボタン）', call: 'apply', when: (st) => st.phase === 'cast' },
      { name: 'apply が show で例外（本番のタイマー）', call: 'apply', when: (st) => st.phase === 'show' },
      { name: 'apply が「次の年へ」で例外', call: 'apply', when: (st, a) => !!a && a.type === 'nextYear' },
      { name: 'view が sponsor で例外（描く途中）', call: 'view', when: (st) => st.phase === 'sponsor' },
      { name: 'view が result で例外（描く途中）', call: 'view', when: (st) => st.phase === 'result' },
    ];
    // 押して進め、タイトルに戻ったあとを確かめる（落ちた所の確かめは前半と後半で同じ）。undo は、差し込んだ例外を外す
    const dropped = async (f, undo) => {
      qs(f, '[data-resume]').click();
      const ui = f.contentWindow.Dopa.ui;
      const p = await autopilot(f, null, 15000);
      undo();
      const s9 = saved(); const ab = ui.app.abandoned;
      let bad = null;
      if (p !== 'title') bad = '落ちるのにタイトルに戻らない（' + p + '）';
      else if (!ab) bad = 'タイトルに戻ったが abandoned がない（落ちずに ending まで行った？）';
      else if (!s9 || s9.run !== null || j(s9.best) !== j(BEST)) bad = '保存が run null・最高記録そのままでない ' + String(raw()).slice(0, 110);
      else if (hasResume(f)) bad = '「続きから」が残る';
      else if (title(f).indexOf('続き') >= 0) bad = '「続き」の文字が残る';
      else if (errs(f).length) bad = '例外・console.error ' + errs(f).join('|');
      if (!bad) {
        // 「はじめる」で遊べる
        ui.startSeed = 42;
        qs(f, '[data-primary]').click();
        const p2 = play(f, (sc) => sc === 'result');
        if (p2 !== 'result') bad = '「はじめる」で結果まで遊べない ' + p2;
        else if (errs(f).length) bad = '「はじめる」のあとの errs ' + errs(f).join('|');
      }
      return { bad, ab };
    };
    const okText = (ab) => '続きから → 落ちてタイトルに戻る（abandoned「' + String(ab).slice(0, 50) + '」）、保存の run が null・最高記録は残る、「続きから」が出ない、「はじめる」で結果まで遊べる、例外・console.error 0';
    let nulled = 0;
    for (const k of Object.keys(breaks)) {
      const rawB = JSON.stringify({ format: 2, best: BEST, run: breaks[k] });
      f = await boot(rawB);
      if (!hasResume(f)) {
        nulled++;
        if (bestShown(f) !== wantBest(f, BEST)) fail('m9 ' + k + '：resume が null にしたとき最高記録が出ない ' + bestShown(f));
        else note('m9 ' + k + '：resume が null にした（「続きから」が出ない。守りの手前で止まる。最高記録は出る）');
        f.remove(); continue;
      }
      if (MUST_NULL.indexOf(k) >= 0) { fail('m9 ' + k + '：resume が読んだ（「続きから」が出る。H-081 の検査が効いていない）'); f.remove(); continue; }
      const res = await dropped(f, () => {});
      if (res.bad) fail('m9 ' + k + '：' + res.bad);
      else note('m9 ' + k + '：' + okText(res.ab));
      f.remove();
    }
    const fell = [];
    for (const t of faults) {
      f = await boot(S.serialize({ best: BEST, run: base7 }));
      if (!hasResume(f)) { fail('m9 ' + t.name + '：正しい保存なのに「続きから」が出ない'); f.remove(); continue; }
      const We = f.contentWindow.Dopa.engine; const orig = We[t.call]; let fired = 0;
      We[t.call] = function (st, a) {
        if (st && t.when(st, a)) { fired++; throw new Error('boom-m9'); }
        return orig.apply(this, arguments);
      };
      const res = await dropped(f, () => { We[t.call] = orig; });
      let bad = res.bad;
      if (!fired) bad = 'その所に着かず、例外が一度も起きていない（確かめが空）' + (bad ? '／' + bad : '');
      else if (!bad && String(res.ab).indexOf('boom-m9') < 0) bad = 'abandoned の文が違う ' + res.ab;
      if (bad) fail('m9 ' + t.name + '：' + bad);
      else { fell.push(t.name); note('m9 ' + t.name + '：' + okText(res.ab)); }
      f.remove();
    }
    if (fell.length !== faults.length) fail('m9 落ちてタイトルに戻ったのは ' + fell.length + '/' + faults.length + ' 通り。画面の守り（D-052 (1)）を確かめきれていない');
    note('m9 resume が null にした壊れ ' + nulled + ' 通り、遊びの途中で落ちてタイトルに戻ったのは ' + fell.length + ' 通り');

    // ===== a1：年をまたいだ知らせのある4月1日から「続きから」 =====
    let noticeRaw = null; let noticeSeed = null;
    for (const sd of [4, 33, 39, 6, 8, 12, 15, 21]) {
      f = await boot(null);
      f.contentWindow.Dopa.ui.startSeed = sd; qs(f, '[data-primary]').click();
      const at = play(f, (sc, st) => sc === 'year' && st.year >= 2 && !!qs(f, '.y-news'));
      if (at === 'year' && qs(f, '.y-news')) { noticeRaw = raw(); noticeSeed = sd; break; }
      f.remove();
    }
    if (!noticeRaw) fail('a1 知らせのある年に着く seed が見つからない');
    else {
      // (i) 同じ文書：知らせが出ている年で title を出し直して「続きから」（知らせは画面の中の記憶なので、続きからで捨てる）
      let ui = f.contentWindow.Dopa.ui;
      if (!ui.newYearNotice.get()) fail('a1 準備：知らせが出ていない');
      ui.show('title');
      qs(f, '[data-resume]').click();
      if (scr(f) !== 'year' || qs(f, '.y-news') || ui.newYearNotice.get()) fail('a1 同じ文書で続きからを押すと知らせが残る');
      else if (ui.yearRun.state().paused || !ui.yearRun.state().ticking) fail('a1 続きからで止まった ' + j(ui.yearRun.state()));
      else note('a1 知らせが出ている年で title を出し直して「続きから」→ 知らせは出ず、止まらずに進む（seed ' + noticeSeed + '）');
      f.remove();
      // (ii) 開き直し：知らせのある年の4月1日の保存で開く
      f = await boot(noticeRaw);
      const yy = qs(f, '.resume-year').textContent;
      qs(f, '[data-resume]').click();
      ui = f.contentWindow.Dopa.ui;
      if (scr(f) !== 'year' || qs(f, '.y-news') || ui.newYearNotice.get()) fail('a1 開き直しの続きからで年をまたいだ知らせが出た');
      else if (ui.yearRun.state().paused || !ui.yearRun.state().ticking) fail('a1 開き直しの続きからで止まった ' + j(ui.yearRun.state()));
      else note('a1 知らせのある年（' + yy + '）の保存を開き直して「続きから」→ 知らせは出ず、止まらずに進む');
      f.remove();
    }
    // ===== a2（iframe 側）：保存してよい起動で、エンジンが例外を投げる → 続きを消してタイトルに戻る（D-052）。操作が断られた（rejected）→ 続きは残してタイトルに戻る（D-053）=====
    // 回174（T-306）で、rejected の形を「run が残る・最高記録も残る・「続きから」が出る・押すと続けられる」に直した。最高記録ありの保存から始める
    for (const how of ['apply が例外', 'apply が rejected を返す', 'actions が例外', 'view が例外（描く途中）']) {
      const keep = how === 'apply が rejected を返す';
      f = await boot(S.serialize({ best: BEST, run: null }));
      const w = f.contentWindow; const ui = w.Dopa.ui; const We = w.Dopa.engine;
      ui.startSeed = 13; qs(f, '[data-primary]').click();
      ui.yearRun.reset(true);
      if (scr(f) !== 'year' || !ui.app.live) { fail('a2 ' + how + ' 準備：year に着かない/live でない'); f.remove(); continue; }
      const runBefore = saved() && saved().run ? j(saved().run) : null;
      if (!runBefore) { fail('a2 ' + how + ' 準備：年の始めの run が保存にない'); f.remove(); continue; }
      const act = We.actions(ui.app.state)[0];
      const origA = We.apply; const origV = We.view; const origAc = We.actions;
      let r = 'x'; let thrown2 = null;
      try {
        if (how === 'apply が例外') { We.apply = () => { throw new Error('boom-a2'); }; r = ui.act(act); }
        else if (how === 'apply が rejected を返す') { We.apply = (st) => { We.apply = origA; return { state: st, events: [{ type: 'rejected', reason: 'boom-a2' }] }; }; r = ui.act(act); } // 1回だけ断る（戻さないと、タイトルが続きを resume する試しの apply も断られて「続きから」が出ない）
        else if (how === 'actions が例外') { We.actions = () => { throw new Error('boom-a2'); }; r = ui.findAction('advance'); }
        else { We.view = () => { throw new Error('boom-a2'); }; ui.act(act); ui.route(); }
      } catch (e) { thrown2 = e; }
      We.apply = origA; We.view = origV; We.actions = origAc;
      const sv = saved();
      let bad = null;
      if (thrown2) bad = '例外が外に出た ' + thrown2.message;
      else if (how.indexOf('apply') === 0 && r !== null) bad = 'ui.act の返り値が null でない';
      else if (scr(f) !== 'title') bad = 'タイトルに戻らない（画面 ' + scr(f) + '）';
      else if (!ui.app.abandoned || ui.app.abandoned.indexOf('boom-a2') < 0 && ui.app.abandoned.indexOf('断られ') < 0) bad = 'abandoned の文が違う ' + ui.app.abandoned;
      else if (!sv || j(sv.best) !== j(BEST)) bad = '最高記録が残っていない ' + String(raw()).slice(0, 80);
      else if (keep && (!sv.run || j(sv.run) !== runBefore)) bad = 'rejected なのに保存の run が年の始めのまま残っていない ' + String(raw()).slice(0, 80);
      else if (!keep && sv.run !== null) bad = '例外なのに保存の run が null でない ' + String(raw()).slice(0, 80);
      else if (ui.app.state !== null || ui.app.live) bad = 'state・live が残る';
      else if (keep && !hasResume(f)) bad = 'rejected なのに「続きから」が出ない';
      else if (!keep && hasResume(f)) bad = '「続きから」が出る';
      else if (errs(f).length) bad = 'errs ' + errs(f).join('|');
      if (!bad && keep) {
        // 残った続きから、本当に続けられる（押すと year の1年目に着き、state が保存の run と同じ）
        qs(f, '[data-resume]').click();
        if (scr(f) !== 'year' || !ui.app.live || j(S.toRun(ui.app.state)) !== runBefore) bad = '残った続きから「続きから」で続けられない（画面 ' + scr(f) + '）';
        else if (errs(f).length) bad = '続きからで errs ' + errs(f).join('|');
      }
      if (bad) fail('a2 ' + how + '：' + bad);
      else if (keep) note('a2 ' + how + '：保存してよい起動では、ui の守りが受け、タイトルに戻るが続きは残す（abandoned「' + String(ui.app.abandoned).slice(0, 40) + '」、run は年の始めのまま、最高記録は残る、「続きから」が出て続けられる、例外は外に出ない）');
      else note('a2 ' + how + '：保存してよい起動では、ui の守りが受け、続きを消してタイトルに戻る（abandoned「' + String(ui.app.abandoned).slice(0, 40) + '」、run null、最高記録は残る、例外は外に出ない）');
      f.remove();
    }
    // ===== a3：「続きから」の入口で例外（画面を描く手前。onNewGame に登録された関数が例外を投げる形）→ 続きを消してタイトルに戻る =====
    // 入口の try/catch は、描く途中の例外（m9）より手前の例外を受ける。resume を通る run の中身では起こせないので、フックで起こす
    f = await boot(S.serialize({ best: BEST, run: S.toRun(E.create({ seed: 9 })) }));
    {
      const ui = f.contentWindow.Dopa.ui;
      ui.onNewGame(() => { throw new Error('hook-boom-a3'); });
      let thrown3 = null;
      try { qs(f, '[data-resume]').click(); } catch (e) { thrown3 = e; }
      await sleep(30);
      const sv = saved(); let bad = null;
      if (thrown3 || errs(f).length) bad = '例外が外に出た ' + (thrown3 ? thrown3.message : errs(f).join('|'));
      else if (scr(f) !== 'title') bad = 'タイトルに戻らない ' + scr(f);
      else if (!ui.app.abandoned || ui.app.abandoned.indexOf('hook-boom-a3') < 0) bad = 'abandoned ' + ui.app.abandoned;
      else if (!sv || sv.run !== null || j(sv.best) !== j(BEST)) bad = '保存が run null・最高記録そのままでない ' + String(raw()).slice(0, 90);
      else if (hasResume(f)) bad = '「続きから」が出る';
      if (bad) fail('a3 続きからの入口で例外：' + bad); else note('a3 「続きから」の入口で例外（onNewGame が例外）→ 入口の守りが受け、続きを消してタイトルに戻る（run null・最高記録は残る・「続きから」が出ない）');
    }
    f.remove();

    // ===== m10（回194。T-403）：音と振動の設定 prefs（キー dopautagassen.v1.prefs）。T-403 の完了条件 5・9 の m2・m3 =====
    // 書くのは切りかえを押したときだけ。最高記録と続き（KEY）には触らない。開き直しても残る。読めない中身は初めの値（オン）。
    const PK = KEY + '.prefs';
    const praw = () => { try { return localStorage.getItem(PK); } catch (e) { return null; } };
    const preBoot = (p) => (p === null ? '' : 'try{localStorage.setItem(' + j(PK) + ',' + j(p) + ')}catch(e){}');
    const sndBtn = (g) => qs(g, '[data-sound]');
    const vibBtn = (g) => qs(g, '[data-vibe]');
    const P = (g) => g.contentWindow.Dopa.ui;
    const pj = (g) => j({ sound: P(g).sound.on(), vibe: P(g).vibe.on() });
    {
      // P1 初めの値：保存なし → どちらもオン。何も書かない
      let g = await boot(null);
      if (pj(g) !== j({ sound: true, vibe: true })) fail('m10 保存なしの初めの値がどちらもオンでない ' + pj(g));
      else if (!sndBtn(g) || sndBtn(g).getAttribute('data-sound') !== 'on') fail('m10 保存なしで data-sound が on でない');
      else if (praw() !== null || raw() !== null) fail('m10 開いただけで保存に書いた prefs ' + praw() + ' / KEY ' + raw());
      else note('m10 保存なし：音・振動ともオン（data-sound on）、開いただけでは prefs も KEY も書かない');
      // P2 音を切りかえる → prefs が書かれる。KEY は触らない。cue は why off
      const ui2 = P(g);
      sndBtn(g).click();
      let pr = praw();
      if (pr === null || j(JSON.parse(pr)) !== j({ sound: false, vibe: true })) fail('m10 音を切りかえた直後の prefs が {"sound":false,"vibe":true} でない ' + pr);
      else if (raw() !== null) fail('m10 prefs を書いたとき KEY（最高記録・続き）にも書いた ' + raw());
      else if (sndBtn(g).getAttribute('data-sound') !== 'off' || ui2.sound.on() !== false) fail('m10 音を切りかえても data-sound が off／ui.sound.on() が false でない');
      else {
        ui2.sound.cue('win');
        if (ui2.sound.log[0].why !== 'off') fail('m10 オフのあとの cue が why off でない ' + ui2.sound.log[0].why);
        else note('m10 音を切りかえ：prefs {"sound":false,"vibe":true}、KEY は null のまま、data-sound off、cue は why off');
      }
      let vibNote = '（この端末は navigator.vibrate がなく、振動の切りかえは出さない）';
      if (ui2.vibe.supported()) {
        if (!vibBtn(g)) fail('m10 振動できる端末なのに振動の切りかえがない');
        else {
          vibBtn(g).click();
          pr = praw();
          if (j(JSON.parse(pr)) !== j({ sound: false, vibe: false }) || vibBtn(g).getAttribute('data-vibe') !== 'off' || ui2.vibe.on() !== false) fail('m10 振動を切りかえたあとの prefs ' + pr);
          else { ui2.vibe.buzz('rank'); if (ui2.vibe.log[0].why !== 'off') fail('m10 オフのあとの buzz が why off でない'); else vibNote = '、振動も切りかえて {"sound":false,"vibe":false}（buzz は why off）'; }
        }
      } else if (vibBtn(g)) fail('m10 振動できない端末なのに振動の切りかえが出ている');
      const saved1 = praw();
      g.remove();
      // P3 開き直す：prefs だけ書き戻して新しく開く → オフのまま
      g = await boot(null, preBoot(saved1));
      const ui3 = P(g);
      if (pj(g) !== j({ sound: false, vibe: ui3.vibe.supported() ? false : JSON.parse(saved1).vibe })) fail('m10 開き直しでオフのまま残らない ' + pj(g) + '（保存 ' + saved1 + '）');
      else if (sndBtn(g).getAttribute('data-sound') !== 'off' || (ui3.vibe.supported() && vibBtn(g).getAttribute('data-vibe') !== 'off')) fail('m10 開き直しで切りかえのボタンがオフを出さない');
      else {
        ui3.sound.cue('win');
        if (ui3.sound.log[0].why !== 'off') fail('m10 開き直したあとの cue が why off でない');
        else if (praw() !== saved1 || raw() !== null) fail('m10 開き直しただけで保存が変わった ' + praw());
        else note('m10 開き直してもオフのまま' + vibNote + '：data-sound off・ui.sound.on() false・cue は why off、開き直しただけでは保存は変わらない');
      }
      // もう一度押すと on に戻って保存される
      sndBtn(g).click();
      if (j(JSON.parse(praw()).sound) !== 'true' || sndBtn(g).getAttribute('data-sound') !== 'on') fail('m10 もう一度押しても on に戻って保存されない ' + praw());
      else note('m10 もう一度押す → on に戻り、prefs の sound が true');
      if (errs(g).length) fail('m10 errs ' + errs(g).join('|'));
      g.remove();

      // P5 読めない・形が違う prefs は、項目ごとに初めの値（オン）。例外なし。開いただけでは書き換えない
      const bads = [
        ['x', true, true], ['', true, true], ['null', true, true], ['[]', true, true], ['"s"', true, true], ['{"sound":"no","vibe":1}', true, true],
        ['{"sound":false}', false, true], ['{"vibe":false,"extra":1}', true, false], ['{"sound":false,"vibe":false}', false, false], ['{"sound":true,"vibe":true}', true, true],
      ];
      const badOut = [];
      for (const [s, wantS, wantV] of bads) {
        const h = await boot(null, preBoot(s));
        const got = pj(h);
        if (got !== j({ sound: wantS, vibe: wantV })) badOut.push('「' + s + '」→ ' + got);
        if (praw() !== s) badOut.push('「' + s + '」を開いただけで書き換えた → ' + praw());
        if (scr(h) !== 'title' || errs(h).length) badOut.push('「' + s + '」で例外／タイトルでない ' + errs(h).join('|'));
        h.remove();
      }
      if (badOut.length) fail('m10 読めない prefs の扱い ' + badOut.slice(0, 3).join(' / '));
      else note('m10 読めない・形が違う prefs 10通り（x・空・null・[]・"s"・型違い・片方だけ・両方 off・両方 on）：例外なし、項目ごとに初めの値（オン）か保存の値、開いただけでは書き換えない');

      // P6 m3：続きがあるタイトルで試聴・遊び方を行き来しても、続きと最高記録は変わらない。「はじめから」の1回押しは面を切りかえると戻る
      const run21 = S.serialize({ best: BEST, run: S.toRun(E.create({ seed: 21 })) });
      g = await boot(run21, preBoot('{"sound":false,"vibe":true}'));
      const k0 = raw(); const t0 = j(P(g).titleRun); const b0 = j(P(g).titleBest);
      const openFace = (name) => qs(g, '[data-face-open="' + name + '"]').click();
      const bad6 = [];
      for (const name of ['sounds', 'howto', 'sounds']) {
        openFace(name);
        if (P(g).titleFace !== name) bad6.push(name + ' に切りかわらない');
        if (name === 'sounds') { const tn = qs(g, '.tt-tune[data-genre="y90"][data-tune="3"]'); if (tn) { tn.click(); tn.click(); } else bad6.push('曲のボタンがない'); }
        qs(g, '[data-back]').click();
        if (P(g).titleFace !== 'main' || !hasResume(g)) bad6.push(name + ' から戻っても「続きから」がない／面が main でない');
        if (raw() !== k0) bad6.push(name + ' を行き来して KEY が変わった');
      }
      if (j(P(g).titleRun) !== t0 || j(P(g).titleBest) !== b0) bad6.push('titleRun・titleBest が変わった');
      restartBtn(g).click();
      if (restartBtn(g).getAttribute('aria-pressed') !== 'true') bad6.push('「はじめから」の1回目で armed にならない');
      openFace('howto'); qs(g, '[data-back]').click();
      if (!restartBtn(g) || restartBtn(g).getAttribute('aria-pressed') !== 'false' || restartBtn(g).textContent !== 'はじめから') bad6.push('面を行き来しても「はじめから」の1回目が残る（取り消されない）');
      if (raw() !== k0) bad6.push('「はじめから」を1回押して面を行き来したら KEY が変わった');
      qs(g, '[data-resume]').click();
      if (scr(g) !== 'year' || j(S.toRun(P(g).app.state)) !== j(JSON.parse(k0).run) || raw() !== k0) bad6.push('行き来のあと「続きから」で続けられない／KEY が書き換わった（画面 ' + scr(g) + '）');
      if (bad6.length) fail('m10(m3) 続きありで試聴・遊び方を行き来 ' + bad6.slice(0, 3).join(' / '));
      else note('m10(m3) 続きあり：試聴（曲を押して止める）・遊び方を行き来しても KEY（run・最高記録）は1バイトも変わらない、titleRun・titleBest 同じ、「続きから」が残る。「はじめから」の1回目は面を行き来すると取り消され、続きから で保存の run のまま続けられる');
      if (praw() !== '{"sound":false,"vibe":true}') fail('m10(m3) 行き来で prefs が変わった ' + praw());
      g.remove();

      // P7：遊び通して ending（saveEnd）・新しいゲームの保存のあとも prefs は残り、KEY の形は変わらない
      g = await boot(null, preBoot('{"sound":false,"vibe":false}'));
      P(g).startSeed = 4;
      qs(g, '[data-primary]').click();
      const kRun = saved();
      const at7 = play(g, (sc) => sc === 'ending');
      const kEnd = saved();
      if (praw() !== '{"sound":false,"vibe":false}') fail('m10 はじめる〜ending のあと prefs が変わった ' + praw());
      else if (!kRun || j(Object.keys(kRun)) !== j(['format', 'best', 'run']) || !kEnd || j(Object.keys(kEnd)) !== j(['format', 'best', 'run']) || at7 !== 'ending') fail('m10 KEY の形が変わった／ending に着かない ' + at7 + ' ' + j(Object.keys(kEnd || {})));
      else if (kEnd.run !== null || !kEnd.best) fail('m10 ending のあとの保存が best あり・run null でない');
      else note('m10 はじめる → ending まで遊ぶ（音・振動オフのまま）：prefs は変わらず、KEY は {format, best, run} のまま（ending で best あり・run null）');
      g.remove();
    }

    // ===== m11（回214。T-408）：最高記録の更新の知らせ（結果・終わりの演出）。完了条件 2・5 の m3 =====
    // 前の最高記録が 短く低い／長く高い／なし／年だけ長い／視聴率だけ高い／同じ のとき、ending の「最高記録を更新」の印（どちらが更新か）と、
    // 「更新」の札、「これまで」の行、保存の最高記録（合わさる）、音（ending の音のあと jackpot が1回だけ）。勇退で終わる道、保存が読み書きできない起動、続きから、
    // 続けて2回遊ぶ（2回目の前の記録は1回目の保存）も。印は Dopa.save.newBest ではなく、この式が別に（strict に > で）決める。
    {
      const bad11 = []; const ok11 = [];
      function cueTap(f) {
        const w = f.contentWindow; w.__cues = []; w.__buzz = [];
        if (w.__tapped) return; w.__tapped = true;
        const sc = w.Dopa.ui.sound.cue; const bz = w.Dopa.ui.vibe.buzz;
        w.Dopa.ui.sound.cue = function (n) { w.__cues.push({ n, s: w.Dopa.ui.app.screen }); return sc.apply(this, arguments); };
        w.Dopa.ui.vibe.buzz = function (n) { w.__buzz.push({ n, s: w.Dopa.ui.app.screen }); return bz.apply(this, arguments); };
      }
      function want11(prev, t) {
        return { years: prev ? t.years > prev.years : true, rating: prev ? t.bestRating > prev.bestRating : true };
      }
      // 1つの遊び：ending に着くまで。retire が true なら勇退できる年で勇退する（2回押しの確かめつき）。着いたあとの画面と保存を調べて返す
      async function endRun11(label, f, opts) {
        const w = f.contentWindow; const ui = w.Dopa.ui; const We = w.Dopa.engine;
        cueTap(f);
        const pre = saved(); const prevBest = pre && pre.best ? JSON.parse(JSON.stringify(pre.best)) : null;
        const hadRec0 = ui.app.record;
        let retire = null;
        const at = play(f, opts.retire ? (sc) => sc === 'result' && !!qs(f, '.rs-retire') : (sc) => sc === 'ending');
        if (opts.retire) {
          if (at === 'ending' || at === 'title') return { noretire: true }; // 勇退を選べる年がないまま終わった（play は stop の条件に当たらなければ ending の主ボタンも押して title まで進むので、title で返ることが多い。回307で title も足した）
          if (at !== 'result') { bad11.push(label + ' 勇退を探して ' + at); return null; }
          // 勇退の2回押し：1回目は進まず音も増えない、2回目で ending
          const c0 = w.__cues.length; const b0 = w.__buzz.length; const st0 = j(ui.app.state);
          qs(f, '.rs-retire').click();
          if (scr(f) !== 'result' || j(ui.app.state) !== st0) bad11.push(label + ' 勇退の1回押しで進んだ');
          if (w.__cues.length !== c0 || w.__buzz.length !== b0) bad11.push(label + ' 勇退の1回押しで音・振動が増えた ' + w.__cues.slice(c0).map((x) => x.n).join(','));
          qs(f, '.rs-retire').click();
          if (scr(f) !== 'ending') bad11.push(label + ' 勇退の2回押しで ending に着かない（' + scr(f) + '）');
          retire = true;
        } else if (at !== 'ending') { bad11.push(label + ' ending に着かない ' + at); return null; }
        await sleep(80); // jackpot のタイマー（iframe では 5ms に縮めてある）
        const st = ui.app.state; const t = w.Dopa.save.toBest(st); const vend = We.view(st).ending;
        const rec = ui.app.record;
        return { ui, st, t, vend, rec, prevBest, hadRec0, retire, cues: w.__cues.filter((x) => x.s === 'ending').map((x) => x.n), buzz: w.__buzz.filter((x) => x.s === 'ending').map((x) => x.n), resultCues: w.__cues.filter((x) => x.s === 'result').map((x) => x.n), post: saved() };
      }
      function check11(label, f, r, opts) {
        const w = f.contentWindow; const ui = r.ui;
        const exp = want11(r.prevBest, r.t);
        const rootEnd = dd(f).getElementById('app');
        const mark = rootEnd.querySelector('.ed-record');
        const chips = Array.from(rootEnd.querySelectorAll('.ed-record-chip')).map((c) => c.getAttribute('data-record') + ':' + c.textContent);
        const wantChips = []; if (exp.years) wantChips.push('years:在任年数'); if (exp.rating) wantChips.push('rating:最高視聴率');
        const anyNew = exp.years || exp.rating;
        const b = [];
        if (opts.retire && r.vend.reason !== 'retired') b.push('勇退で終わっていない ' + r.vend.reason);
        if (!opts.retire && r.vend.reason !== 'fired') b.push('更迭で終わっていない ' + r.vend.reason);
        if (!r.rec || r.rec.state !== r.st) b.push('ui.app.record がこの state のものでない');
        else {
          if (r.rec.years !== exp.years || r.rec.rating !== exp.rating) b.push('ui.app.record が期待と違う ' + r.rec.years + '/' + r.rec.rating + '（期待 ' + exp.years + '/' + exp.rating + '）');
          // 前の最高記録は、保存を書く前のもの
          if (j(r.rec.prev) !== j(r.prevBest)) b.push('ui.app.record.prev が書く前の最高記録でない ' + j(r.rec.prev) + '（' + j(r.prevBest) + '）');
        }
        if (anyNew && !mark) b.push('更新（' + wantChips.join('・') + '）なのに印がない');
        if (!anyNew && mark) b.push('更新がないのに印がある');
        if (mark) {
          if (j(chips) !== j(wantChips)) b.push('印の項目 ' + chips.join('・') + '（' + wantChips.join('・') + '）');
          const lab = rootEnd.querySelector('.ed-record-label');
          if (!lab || lab.textContent !== '最高記録を更新') b.push('印の字 ' + (lab && lab.textContent));
          const prevLine = rootEnd.querySelector('.ed-record-prev');
          if (r.prevBest) {
            const wantLine = 'これまで　在任 ' + r.prevBest.years + '年・最高視聴率 ' + w.Dopa.ui.fmt.rating(r.prevBest.bestRating);
            if (!prevLine || prevLine.textContent !== wantLine) b.push('「これまで」の行 ' + (prevLine && prevLine.textContent) + '（' + wantLine + '）');
          } else if (prevLine) b.push('前の記録がないのに「これまで」の行がある');
        }
        const yNew = !!rootEnd.querySelector('.ed-years.is-new .ed-new'); const rNew = !!rootEnd.querySelector('[data-stat="best"].is-new .ed-new');
        if (yNew !== exp.years || rNew !== exp.rating) b.push('「更新」の札 在任 ' + yNew + '・最高視聴率 ' + rNew + '（期待 ' + exp.years + '・' + exp.rating + '）');
        // 画面の数字が view と同じ
        const yt = rootEnd.querySelector('.ed-years-text'); const bv = rootEnd.querySelector('[data-stat="best"] .ed-stat-value');
        if (!yt || yt.textContent !== '在任 ' + r.vend.years + '年') b.push('在任の字 ' + (yt && yt.textContent));
        if (!bv || bv.textContent !== w.Dopa.ui.fmt.rating(r.vend.bestRating)) b.push('最高視聴率の字 ' + (bv && bv.textContent));
        // 保存の最高記録は、前と今回の大きいほう。run は null
        const p = r.post; const pe = { years: Math.max(r.prevBest ? r.prevBest.years : 0, r.t.years), bestRating: Math.max(r.prevBest ? r.prevBest.bestRating : 0, r.t.bestRating) };
        if (!p || p.run !== null || !p.best || p.best.years !== pe.years || p.best.bestRating !== pe.bestRating) b.push('保存の最高記録 ' + j(p && p.best) + '（期待 years ' + pe.years + '・rating ' + pe.bestRating + '、run null）');
        // 音：ending の音のあと、更新があるときだけ jackpot が1回
        const jc = r.cues.filter((n) => n === 'jackpot').length;
        const endCue = opts.retire ? 'fanfare' : 'low';
        if (jc !== (anyNew ? 1 : 0)) b.push('jackpot が ' + jc + ' 回（期待 ' + (anyNew ? 1 : 0) + '）。音 ' + r.cues.join(','));
        const lastJ = r.cues.lastIndexOf('jackpot'); const lastE = r.cues.lastIndexOf(endCue);
        if (lastE < 0) b.push('終わりの音 ' + endCue + ' がない（' + r.cues.join(',') + '）');
        else if (anyNew && lastJ < lastE) b.push('jackpot が終わりの音（' + endCue + '）より前 ' + r.cues.join(','));
        if (r.cues[r.cues.length - 1] !== (anyNew ? 'jackpot' : endCue)) b.push('最後の音が ' + r.cues[r.cues.length - 1]);
        if (r.buzz.indexOf('jackpot') >= 0) b.push('jackpot で振動した（振動は rank だけのはず）');
        if (errs(f).length) b.push('errs ' + errs(f).join('|'));
        if (b.length) bad11.push(label + '：' + b.join(' / '));
        else ok11.push(label + '（seed ' + r.st.seed + '・' + r.vend.reason + ' ' + r.vend.years + '年・最高 ' + w.Dopa.ui.fmt.rating(r.vend.bestRating) + '）：前 ' + (r.prevBest ? r.prevBest.years + '年/' + r.prevBest.bestRating : 'なし') + ' → 印 ' + (wantChips.map((x) => x.split(':')[0]).join('+') || 'なし') + '、jackpot ' + jc + '、保存 ' + p.best.years + '年/' + p.best.bestRating);
      }
      const LOWP = { years: 1, bestRating: 1.0, rivalWins: 0, legendCount: 0 };
      const HIGHP = { years: 99, bestRating: 99.5, rivalWins: 9, legendCount: 9 };
      const sub = async (label, seed, prev, opts) => {
        const f = await boot(prev ? S.serialize({ best: prev, run: null }) : null, opts.pre);
        f.__retire = false; f.__easy = !!opts.retire; f.contentWindow.Dopa.ui.startSeed = seed;
        qs(f, '[data-primary]').click();
        const r = await endRun11(label, f, opts);
        if (r && r.noretire) { f.remove(); return 'noretire'; }
        if (r) check11(label, f, r, opts);
        f.remove();
        return r;
      };
      // 先に1回遊んで、同じシードの今回の記録 t を知る（「同じ」の確かめに使う）
      const probe = await sub('（probe）なし', 6, null, {});
      const T6 = probe && probe.t;
      await sub('前が短く低い', 6, LOWP, {});
      await sub('前が長く高い', 6, HIGHP, {});
      await sub('前がない', 8, null, {});
      if (T6) {
        await sub('年数だけ前が長い', 6, { years: 99, bestRating: Math.max(0, T6.bestRating - 1), rivalWins: 0, legendCount: 0 }, {});
        await sub('視聴率だけ前が高い', 6, { years: Math.max(0, T6.years - 1), bestRating: 99.5, rivalWins: 0, legendCount: 0 }, {});
        await sub('前が今回と同じ（更新にしない）', 6, { years: T6.years, bestRating: T6.bestRating, rivalWins: 0, legendCount: 0 }, {});
      } else bad11.push('probe が取れない');
      // 勇退で終わる道（保存してよい起動）
      let gotRetire = null;
      for (const [label, prev] of [['勇退・前が短く低い', LOWP], ['勇退・前が長く高い', HIGHP], ['勇退・前がない', null]]) {
        let done = null;
        for (const sd of RETIRE_SEEDS) { done = await sub(label, sd, prev, { retire: true }); if (done && done !== 'noretire') break; }
        if (!done || done === 'noretire') bad11.push(label + '：seed ' + RETIRE_SEEDS.join("・") + ' で勇退できない');
        else gotRetire = true;
      }
      // 保存が読み書きできない起動：遊べて、前の記録がなく両方更新の印（8.2節。prev が読めない）
      for (const [k, pre] of [['getItem が例外', 'Storage.prototype.getItem=function(){throw new Error("denied")};'], ['setItem が例外（満杯）', 'Storage.prototype.setItem=function(){throw new Error("QuotaExceededError")};'], ['getItem も setItem も例外', 'Storage.prototype.getItem=function(){throw new Error("d")};Storage.prototype.setItem=function(){throw new Error("d")};'], ['localStorage が undefined', 'Object.defineProperty(window,"localStorage",{value:undefined});'], ['localStorage の getter が例外', 'Object.defineProperty(window,"localStorage",{get:function(){throw new Error("denied")}});']]) {
        const label = '保存が使えない（' + k + '）';
        try { localStorage.removeItem(KEY); } catch (e) { /* */ }
        const f = await boot(null, pre);
        f.__retire = false; const w = f.contentWindow; w.Dopa.ui.startSeed = 6;
        cueTap(f);
        qs(f, '[data-primary]').click();
        const at = play(f, (sc) => sc === 'ending');
        await sleep(80);
        const b = [];
        if (at !== 'ending') b.push('ending に着かない ' + at);
        else {
          const rec = w.Dopa.ui.app.record;
          if (!rec || !rec.years || !rec.rating || rec.prev !== null) b.push('record ' + j(rec && { years: rec.years, rating: rec.rating, prev: rec.prev }));
          if (!qs(f, '.ed-record')) b.push('印が出ない');
          if (qs(f, '.ed-record-prev')) b.push('前の記録がないのに「これまで」');
          if (qs(f, '[data-primary]').textContent !== 'タイトルへ') b.push('主ボタン');
        }
        if (errs(f).length) b.push('errs ' + errs(f).join('|'));
        if (b.length) bad11.push(label + '：' + b.join(' / ')); else ok11.push(label + '：ending まで遊べ、印は両方（前の記録なし）、例外なし');
        f.remove();
      }
      // 続きから：保存の run から続けて ending まで。再開した直後 ui.app.record は null、ending の印は保存の最高記録で決まる
      {
        const run21 = S.toRun(E.create({ seed: 21 }));
        for (const [label, prev] of [['続きから・前が短く低い', LOWP], ['続きから・前が長く高い', HIGHP]]) {
          const f = await boot(S.serialize({ best: prev, run: run21 }));
          const w = f.contentWindow; const b = [];
          cueTap(f);
          // 先に1回別のゲームの記録を作ってから「続きから」ではなく、まず開いた直後を見る
          if (w.Dopa.ui.app.record !== null) b.push('開いた直後に record がある');
          qs(f, '[data-resume]').click();
          if (w.Dopa.ui.app.record !== null) b.push('続きからの直後に record が null でない');
          const r = await endRun11(label, f, {});
          if (r) check11(label, f, r, {}); else b.push('ending に着かない');
          if (b.length) bad11.push(label + '：' + b.join(' / '));
          f.remove();
        }
      }
      // 続けて2回遊ぶ（同じ文書）：1回目の ending のあと「タイトルへ」→「はじめる」。resumeGame・newGame で record が null に戻り、2回目の前の記録は1回目の保存
      {
        const f = await boot(null); const w = f.contentWindow; const b = [];
        f.__retire = false; w.Dopa.ui.startSeed = 6;
        qs(f, '[data-primary]').click();
        const r1 = await endRun11('2回遊ぶ（1回目）', f, {});
        if (r1) check11('2回遊ぶ（1回目）', f, r1, {});
        const saved1 = saved();
        qs(f, '[data-primary]').click(); // タイトルへ
        if (scr(f) !== 'title') b.push('タイトルに戻らない');
        if (w.Dopa.ui.app.record !== null && w.Dopa.ui.app.state !== null) b.push('タイトルに戻ったあと state が残る');
        w.Dopa.ui.startSeed = 8;
        qs(f, '[data-primary]').click(); // はじめる
        if (w.Dopa.ui.app.record !== null) b.push('新しいゲームの直後に record が null でない');
        const r2 = await endRun11('2回遊ぶ（2回目）', f, {});
        if (r2) {
          if (j(r2.prevBest) !== j(saved1.best)) b.push('2回目の前の記録が1回目の保存でない ' + j(r2.prevBest) + ' ' + j(saved1.best));
          check11('2回遊ぶ（2回目）', f, r2, {});
        } else b.push('2回目が ending に着かない');
        // 続けて「続きから」：1回目の ending の record が残っていても、resumeGame で null に戻る（保存に年の始めの run を書いて、同じ文書のタイトルを出し直す）
        {
          const w2 = f.contentWindow;
          localStorage.setItem(KEY, S.serialize({ best: saved1.best, run: S.toRun(E.create({ seed: 21 })) }));
          if (w2.Dopa.ui.app.record === null) bad11.push('2回遊ぶ：2回目の ending のあと record が null（残っている前提の確かめにならない）');
          w2.Dopa.ui.show('title');
          if (!hasResume(f)) bad11.push('2回遊ぶ：書いた続きが「続きから」に出ない');
          else {
            qs(f, '[data-resume]').click();
            if (w2.Dopa.ui.app.record !== null) bad11.push('2回遊ぶ：ending のあと「続きから」で再開しても record が null に戻らない');
            else ok11.push('2回遊ぶ：ending のあと同じ文書で「続きから」→ record は null に戻る');
          }
        }
        if (b.length) bad11.push('2回遊ぶ：' + b.join(' / '));
        f.remove();
      }
      if (bad11.length) bad11.forEach((x) => fail('m11 ' + x)); 
      ok11.forEach((x) => note('m11 ' + x));
      if (!bad11.length) note('m11 まとめ：最高記録の更新の印が、前の最高記録（短く低い・長く高い・なし・年だけ長い・視聴率だけ高い・同じ・保存が使えない・続きから・2回目）のどれでも newBest の決まりどおり。保存の前に読んだ前の記録、勇退の道も確かめた');
    }
    // m12（回220・T-410。H-051 (2)・H-052 (5)）：描いたあとで、エンジンの外から state を壊す（view だけが落ちる形：feed を null に）。
    //   year の tick と show の tickShow は、タイマーの中の最初の view（before）を try/catch で包み、例外なら知らせを出さず ui.route に渡す（route → 描くところの守りでタイトルに戻る。D-052 (1)）。
    //   この try/catch は、描くときの view が先に落ちる普通の壊れ方では効く場面がない（回206・回210 の qa は作れなかった）。描いたあとに state を壊せば効くので、その形で見張る：
    //   守りが効けば、タイマーが fire したあと画面がタイトルに戻り、例外（window の error）は0件。try/catch を外すと、例外がタイマーから外に出て画面が year／show のまま止まる。
    //   iframe の setTimeout は PRE_COMMON が 5ms に縮めているので、pre で元に戻す（描いてから壊すまでのあいだにタイマーが fire しないように）
    for (const which of ['year', 'show']) {
      localStorage.removeItem(KEY);
      const f = await boot(null, 'window.setTimeout=__st;');
      try {
        const w = f.contentWindow; const ui = w.Dopa.ui; const We = w.Dopa.engine;
        ui.pace.reset(true);
        ui.startGame(1);
        if (which === 'show' && !ui.drive(ui.at('show', 1))) { fail('m12 ' + which + '：本番まで進められない'); continue; }
        ui.pace.reset(false);
        ui.show(which);
        await sleep(60);
        if (scr(f) !== which) { fail('m12 ' + which + '：' + which + ' に着かない（画面 ' + scr(f) + '）'); continue; }
        ui.app.state.feed = null; // 描いたあとで壊す
        let viewThrows = false; try { We.view(ui.app.state); } catch (e) { viewThrows = true; }
        if (!viewThrows) { fail('m12 ' + which + '：壊し方が効いていない（view が落ちない）'); continue; }
        await sleep(which === 'show' ? 2600 : 1800); // year の1歩は約1.1秒、本番の最初の perform は約1.8秒（早送りでない）
        const sc = scr(f); const e = errs(f);
        if (sc !== 'title') fail('m12 ' + which + '：タイマーの view が落ちてもタイトルに戻らない（画面 ' + sc + '）');
        else if (e.length) fail('m12 ' + which + '：例外が外に出た ' + e.slice(0, 2).join(' | '));
        else if (!ui.app.abandoned) fail('m12 ' + which + '：捨てた印（ui.app.abandoned）がない');
        else note('m12 ' + which + '：描いたあとに state を壊す（feed が null。view が落ちる）→ タイマーの before の守りで知らせを出さずタイトルに戻る・例外0・ui.app.abandoned あり');
      } finally { f.remove(); try { localStorage.removeItem(KEY); } catch (e) { /* */ } }
    }
    } // ---- 後半ここまで ----
  } catch (e) {
    fail('例外 ' + (e && e.stack));
  }
  try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.prefs'); } catch (e) { /* */ }
  Array.from(document.querySelectorAll('iframe')).forEach((x) => x.remove());
  return { ok, text: (ok ? 'ok' : 'NG') + '\n' + out.join('\n') };
})()
