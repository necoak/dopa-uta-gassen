// 通しプレイの【動き】の式（T-519。持ち主：e2e）。ページの中で動かす（tests/e2e/play.e2e.mjs が browser.evaluate で文字列にして渡す）。
//
// 下敷きは docs/qa/min-play.tpl.js（T-211 の通しプレイ。qa 回151〜）と docs/qa/resume-play.tpl.js（T-308 の続きからの通しプレイ。qa 回181〜）。
// どちらも shot の --eval で回していた式（T-506 から総合テストの rmin・rresume）。その本体（(async () => { ... })() の中身）を、
// ここに関数 minPlay(P)・resumePlay(P) として写した。確かめる中身は下敷きと同じ。
// 写したときに変えたところ（ほかは1字も変えていない。下敷きを直したら、ここも同じに直す。写しは機械で作った：下の一覧のほかは下敷きと同じ文字）：
//   - 「幅390以外は skip」を外した（どの環境で回すかは play.e2e.mjs が決める。横スクロールの確かめは幅ごとに効く）
//   - __SEEDS__・__SPON__・__RETIRE__・__LIVE__・__STOP__・__SEARCH__・__TIMER__・__EVERY__・__WANT__ は文字列の置きかえ（sed）でなく、引数 P で受ける
//     （P.seeds・P.spon・P.retire・P.live・P.stop・P.search・P.timer・P.every・P.want）
//   - resumePlay の iframe の大きさを 390×844 の決め打ちから、いまの環境の大きさ（innerWidth×innerHeight）にした。横スクロールの確かめも iframe の幅で見る（前は 391 の決め打ち）
//   - minPlay の本物のタイマーの待ち（__TIMER__）を、ループの1回りの始め（iterAt。直前のクリックで year のタイマーが仕掛けられた直後）から測る。
//     下敷きは横スクロールの確かめ（scrollWidth で描き直しが走る）のあとの performance.now() から測っていて、WebKit で重いときに待ちが予定より 20〜45ms 短く出て
//     下の限（−30ms）に当たった（T-519 の2回目の npm run e2e。ゲームのタイマーは早くない：setTimeout の仕掛けから発火までを測って確かめた）。限は変えていない
//   - 結果に data（数えたものをそのまま）を足した。play.e2e.mjs が、下敷きでは出力の行を人が読んでいた数（何も起きない年のタップ数、出会った画面、
//     続きからの回数、本物のタイマーの年の数など）を、期待の値と突き合わせる。text と ok は下敷きのまま
// 結果は { ok, data, text }（text の1行目が ok か NG）か、対象でないページなら "skip"。play.e2e.mjs が NG・skip を落とす。
// このファイルは node の標準機能も外のパッケージも読まない（ページの中で動く関数だけ）。

// ===== minPlay（docs/qa/min-play.tpl.js の本体） =====
export async function minPlay(P) {
  // qa 回151：title の「はじめる」から終わりまで、最少の操作（docs/api.md 4.1節）で、本物のボタン（click()）だけを押す。
  // 主ボタンが押せるなら主ボタン。押せないときだけ、その理由を解く最少の1つ（plan：テーマ→司会、offer：おまかせ、cut：削り方）。
  // タイマーの代わりに出すのは year の advance（tick と同じ：知らせを消して advance → route）と show の perform（tickShow と同じ ui.run）だけ。Dopa.sim は使わない。
  const ui = Dopa.ui; const E = Dopa.engine; let ok = true; const lines = [];
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const scr = () => document.getElementById('app').getAttribute('data-screen');
  if (document.documentElement.getAttribute('data-preset') || new URLSearchParams(location.search).get('screen') !== 'title') return 'skip';
  const fails = []; const fail = (m) => { ok = false; if (fails.length < 30) fails.push(m); };
  const SEEDS = P.seeds; const SPON = P.spon; const RETIRE = P.retire; const LIVE = P.live; const STOP = P.stop; const SEARCH = P.search; const TIMER = P.timer; let searchedN = 0, foundN = 0; let retired = 0, retire1 = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (LIVE) ui.motion.live(true);
  // リールの演出の数（ui.motion.begin を包んで数える。ui.motion.log は 50 件までなので使わない）
  const runs = []; const origBegin = ui.motion.begin; ui.motion.begin = function () { const e = origBegin.apply(this, arguments); runs.push(e); return e; };
  let stopsPressed = 0, waited = 0; const waitMs = [];
  const EXPECT = { budget: LIVE && STOP ? 3 : 2, plan: 3, train: 2, sponsor: 1 + SPON, offer: 2, stage: 1, guest: 1, news: 1, announce: 1, trouble: 1, order: 1, show: 1, result: 1, ending: 1 };
  const errs = [];
  window.addEventListener('error', (e) => errs.push(e.message));
  const origErr = console.error;
  console.error = function () { errs.push('console.error ' + Array.from(arguments).join(' ')); return origErr.apply(console, arguments); };
  // Dopa.sim.decide の呼び出しを数える（遊ぶ道から呼ばれたら simCalls が増える。H-040 (3) の間接の呼び方もここで捕まえる）
  const origDecide = Dopa.sim.decide; let simCalls = 0;
  Dopa.sim.decide = function () { simCalls++; return origDecide.apply(this, arguments); };
  // 回206：エンジンの advance を数える（本物のタイマーで year を待つとき、出した歩みの period.key と eventOpened の回数を、待ちの予定と突き合わせる）
  const origApply = E.apply; const advLog = [];
  E.apply = function (state, action) {
    const pk = action && action.type === 'advance' ? E.view(state).period.key : null;
    const r = origApply.apply(this, arguments);
    if (pk) advLog.push({ pk, opened: (r.events || []).filter((e) => e.type === 'eventOpened').length, to: r.state.phase });
    return r;
  };
  const yearReps = []; let timerBad = 0; let noticeStill = 0; const flashEntries = [];
  const expMsF = (reduced) => { const t = Dopa.config.timing; return t.eventFlash * 1000 * (reduced && t.effectKeys.indexOf('eventFlash') >= 0 ? t.reducedMotion : 1); };
  const all = {}; const plain = []; // 何も起きない年のタップ数
  const visitHist = {}; const visitHistStop = {}; // 回246（T-506）：「待つ形（最少）」と「止める形」を分けて数える。止められない画面（result・sponsor・plan など）はいつも待つ形
  let taps = 0; let noticeTaps = 0; let laterStarts = 0, laterNotice = 0; const noticeYears = []; const quietYears = [];
  const click = (b, why) => { if (!b || b.disabled) throw new Error('押せない: ' + why + '（' + scr() + '）'); b.click(); taps++; };
  for (const seed of SEEDS) {
    const seen = {}; const yearTaps = []; let ended = false; let years = 0;
    try {
      ui.show('title'); ui.startSeed = seed; taps = 0;
      click($('[data-primary]'), 'はじめる'); taps = 0; // はじめるは数えない
      // 回160：ここで ui.yearRun.reset(true) を呼ばない（title の「はじめる」が reset(false) するのでそのままでよい。止めた状態にすると、知らせのない year が止まっていても気づかない）
      let cur = null; // 今年の { taps, events: [] }
      let lead = { taps: 0, notice: 0, seq: [] }; // 結果の「次の年へ」から予算会議までの year のタップ（cur ができる前。知らせのある4月1日の1タップ）
      let visit = null; // { sc, taps }
      const endVisit = () => {
        if (!visit) return;
        const sc = visit.sc; const key = sc + ':' + visit.taps; if (cur && !cur.closed) (cur.seq = cur.seq || []).push(sc + ':' + visit.taps); else if (sc === 'year' && visit.taps) lead.seq.push(sc + ':' + visit.taps);
        if (sc === 'year' && visit.taps !== (visit.notice ? 1 : 0)) fail('seed ' + seed + ' year の1回の画面で ' + visit.taps + ' タップ（知らせ' + (visit.notice ? 'あり：最少 1' : 'なし：最少 0') + '）');
        { const h = visit.stops ? visitHistStop : visitHist; h[key] = (h[key] || 0) + 1; }
        if (sc === 'cut') { if (visit.taps !== visit.cutClicks + 1) fail('seed ' + seed + ' cut taps ' + visit.taps + ' != ' + (visit.cutClicks + 1)); }
        else if (visit.retire) { /* 勇退の年は主ボタンのほかに「勇退する」を2回押す */ }
        else if (EXPECT[sc] !== undefined && visit.taps !== EXPECT[sc] + (sc === 'budget' ? 0 : visit.stops) + visit.searches) fail('seed ' + seed + ' ' + sc + ' の1回の画面で ' + visit.taps + ' タップ（最少 ' + (EXPECT[sc] + (sc === 'budget' ? 0 : visit.stops) + visit.searches) + '）');
        if (visit.searches > 1) fail('seed ' + seed + ' ' + sc + ' の1回の画面で「代わりを探す」を ' + visit.searches + ' 回押した（1回だけのはず）');
        if (visit.stops > 1) fail('seed ' + seed + ' ' + sc + ' の1回の画面で「止める」を ' + visit.stops + ' 回押した（回198。育成スピン・打診・予算会議は、1回の画面でリールが1回だけ回る）');
        visit = null;
      };
      let steps = 0;
      while (steps++ < 80000) {
        const sc = scr(); const st = ui.app.state; const iterAt = performance.now();
        seen[sc] = 1; all[sc] = (all[sc] || 0) + 1;
        if (sc === 'title') break;
        if (sc !== st.phase) { fail('seed ' + seed + ' phase ' + st.phase + ' なのに画面 ' + sc); break; }
        if (document.documentElement.scrollWidth > innerWidth + 1) fail('seed ' + seed + ' ' + sc + ' 横スクロール');
        if (!visit || visit.sc !== sc) { endVisit(); visit = { sc, taps: 0, cutClicks: 0, stops: 0, searches: 0, notice: sc === 'year' && $('.y-news') ? 1 : 0 }; }
        if (sc === 'budget' && (!cur || cur.closed)) { cur = { taps: lead.taps, events: [], closed: false, y: st.year, notice: lead.notice, seq: lead.seq.slice() }; lead = { taps: 0, notice: 0, seq: [] }; }
        const t0 = taps;
        const pbn = $('[data-primary]');
        const spinningNow = LIVE && pbn && pbn.textContent === '止める' && (ui.reel.spinning() || !!document.querySelector('.screen[data-fx]'));
        if (spinningNow) {
          const fxn = document.querySelector('.screen').getAttribute('data-fx');
          if (!fxn) fail('seed ' + seed + ' ' + sc + ' リールが回っているのに data-fx がない');
          if (STOP) { click(pbn, '止める'); visit.stops++; stopsPressed++; if (cur) cur.stops = (cur.stops || 0) + 1; if (ui.reel.spinning()) fail('seed ' + seed + ' 「止める」を押してもリールが回っている'); }
          else {
            const w0 = performance.now(); const lim = w0 + 4500;
            while ((ui.reel.spinning() || document.querySelector('.screen[data-fx]')) && performance.now() < lim) await sleep(10);
            if (ui.reel.spinning() || document.querySelector('.screen[data-fx]')) { fail('seed ' + seed + ' ' + sc + ' リールが止まらない'); break; }
            waited++; waitMs.push(Math.round(performance.now() - w0));
          }
        } else if (sc === 'year') {
          const box = $('.y-news'); const ys = ui.yearRun.state();
          if (st.day === 0 && st.year > 1 && (!visit.counted)) { visit.counted = 1; laterStarts++; if (box) laterNotice++; } // 2年目以降の4月1日と、そのうち知らせのある回数
          if (box) {
            if (!ui.newYearNotice.get()) fail('seed ' + seed + ' 知らせの箱があるのに ui.newYearNotice.get() が null');
            if (!ys.paused || ys.ticking) fail('seed ' + seed + ' 知らせが出ているのに止まっていない（paused ' + ys.paused + '・ticking ' + ys.ticking + '）');
            if (TIMER && st.year <= TIMER) { // 回206：知らせのある4月1日は止まって始まる。1.2秒待っても state が変わらず、知らせ（.y-flash）も出ない
              const j0 = JSON.stringify(ui.app.state); const n0 = advLog.length; await sleep(1200);
              if (JSON.stringify(ui.app.state) !== j0 || advLog.length !== n0 || $('.y-flash') || ui.yearRun.state().flash || scr() !== 'year') fail('seed ' + seed + ' ' + st.year + '年目 知らせのある4月1日が1.2秒で進んだ・知らせが出た');
              noticeStill++;
            }
            const pb = $('.y-pause');
            if (!pb || pb.textContent !== '▶ 進める') fail('seed ' + seed + ' 知らせが出ているのに主ボタンが「' + (pb && pb.textContent) + '」');
            click(pb, '▶ 進める'); noticeTaps++;
            if (ui.newYearNotice.get() || $('.y-news')) fail('seed ' + seed + ' 「▶ 進める」のあとも知らせが残っている');
            if (ui.yearRun.state().paused || !ui.yearRun.state().ticking) fail('seed ' + seed + ' 「▶ 進める」のあとに進みが始まっていない');
          } else {
            if (ys.paused) fail('seed ' + seed + ' 知らせがないのに year が止まっている（タップが増える）');
            if (!ys.ticking) fail('seed ' + seed + ' 知らせがない year でタイマーが動いていない（' + E.view(st).date.label + '・' + (st.year) + '年目・paused ' + ys.paused + '）');
            if (TIMER && st.year <= TIMER) {
              // 回206：本物のタイマーに任せる。画面の根が year でなくなるまで待つ（知らせのあいだは画面 year のまま phase だけ進んでいる）
              const a0 = advLog.length; const r0 = runs.length; const t0w = iterAt; const lim = t0w + 150000;
              while (scr() === 'year' && performance.now() < lim) {
                if (ui.pace.paused()) { fail('seed ' + seed + ' 本物のタイマーで待つあいだに year が止まった'); break; }
                await sleep(5);
              }
              const waitedMs = performance.now() - t0w;
              if (scr() === 'year') { fail('seed ' + seed + ' ' + st.year + '年目 year が ' + Math.round(waitedMs) + 'ms たっても終わらない'); break; }
              const adv = advLog.slice(a0); const fls = runs.slice(r0).filter((e) => e.name.indexOf('flash:') === 0);
              const stepMs = adv.reduce((a, x) => a + Dopa.config.timing[x.pk] * 1000, 0); const flMs = fls.reduce((a, e) => a + e.ms, 0);
              const openedN = adv.reduce((a, x) => a + x.opened, 0);
              const slack = waitedMs - (stepMs + flMs);
              yearReps.push({ seed, year: st.year, advances: adv.length, flashes: fls.length, opened: openedN, flashMsSum: flMs, stepMsSum: stepMs, waitedMs: Math.round(waitedMs), slack: Math.round(slack), reduced: fls.length ? fls[0].reduced : ui.motion.reduced() });
              if (fls.length !== openedN) { fail('seed ' + seed + ' ' + st.year + '年目 知らせ ' + fls.length + ' 回と eventOpened を出した advance ' + openedN + ' 回が合わない'); timerBad++; }
              if (slack < -30 || slack > 60 + 8 * (adv.length + fls.length)) { fail('seed ' + seed + ' ' + st.year + '年目 待ち ' + Math.round(waitedMs) + 'ms が 予定（歩み ' + Math.round(stepMs) + ' ＋ 知らせ ' + Math.round(flMs) + '）と ' + Math.round(slack) + 'ms ずれる'); timerBad++; }
              fls.forEach((e) => { flashEntries.push(e); const len = e.endedAt - e.startedAt; const reduced = ui.motion.reduced();
                if (e.skipped || e.key !== 'eventFlash' || Math.abs(e.ms - expMsF(reduced)) > 1e-6 || len < e.ms - 1 || len > e.ms + 150) { fail('seed ' + seed + ' ' + st.year + '年目 知らせの記録が合わない ' + JSON.stringify({ name: e.name, key: e.key, ms: e.ms, skipped: e.skipped, len: Math.round(len) })); timerBad++; } });
              if (scr() !== ui.app.state.phase) { fail('seed ' + seed + ' 知らせのあと画面 ' + scr() + ' と phase ' + ui.app.state.phase + ' が違う'); break; }
              continue; // 次の画面から（year の1回の画面は、知らせのある4月1日の1タップだけ）
            }
            ui.act(E.actions(st)[0]); ui.route(); // tick と同じ（知らせは自分で消さない）
          }
        } else if (sc === 'show') {
          const v = E.view(st).show;
          if (v.done) click($('[data-primary]'), '結果へ'); else ui.run(ui.findAction('perform'));
        } else if (sc === 'result' && RETIRE && $('.rs-retire')) {
          click($('.rs-retire'), '勇退する（1回目）'); retire1++;
          if (scr() !== 'result' || ui.app.state.phase !== 'result') fail('seed ' + seed + ' 勇退が1回押しで進んだ');
          else { click($('.rs-retire'), '勇退する（2回目）'); if (scr() !== 'ending' || E.view(ui.app.state).ending.reason === undefined) fail('seed ' + seed + ' 2回目で ending でない'); retired++; }
          visit.retire = true; if (cur) cur.closed = true;
        } else {
          const p = $('[data-primary]');
          if (sc === 'news' && SEARCH && $('[data-search]')) { click($('[data-search]'), '代わりを探す'); visit.searches++; searchedN++; if (!ui.reel.spinning() && LIVE) fail('seed ' + seed + ' 探したのにリールが回っていない'); const ev = (ui.app.events || []).filter((e) => e.type === 'sponsorSearched').pop(); if (ev && ev.found) foundN++; }
          else if (sc === 'sponsor' && $$('[data-sponsor][aria-pressed="true"]').length < SPON) click($('[data-sponsor]:not([disabled]):not([aria-pressed="true"])'), 'スポンサー');
          else if (p && !p.disabled) click(p, sc);
          else if (sc === 'plan') {
            if (!$('[data-theme][aria-pressed="true"]')) click($('[data-theme]:not([disabled])'), 'テーマ');
            else click($('[data-host]:not([disabled])'), '司会');
          } else if (sc === 'offer') click($('[data-auto]'), 'おまかせ');
          else if (sc === 'cut') { click($('[data-cut]:not([disabled])'), '削り方'); visit.cutClicks++; }
          else { fail('seed ' + seed + ' ' + sc + ' で主ボタンが押せない'); break; }
        }
        const d = taps - t0;
        visit.taps += d;
        if ((!cur || cur.closed) && sc === 'year') { lead.taps += d; if (visit.notice) lead.notice = 1; } // 予算会議の前の year（知らせのある4月1日の1タップ）は、次の cur に入れる
        if (cur) {
          cur.taps += d;
          if (['guest', 'news', 'cut', 'trouble'].indexOf(sc) >= 0 && cur.events.indexOf(sc) < 0) cur.events.push(sc);
          if (sc === 'result' && d > 0) { // 結果の主ボタンを押した（年の終わり）
            years++; yearTaps.push([cur.taps, (visit.retire ? '勇退' : '') + cur.events.join('+')]); if (!cur.events.length && !visit.retire) plain.push({ seed, y: cur.y, taps: cur.taps, notice: cur.notice, stops: cur.stops || 0, seq: (cur.seq || []).concat(['result:1']).join(' ') }); cur.closed = true;
          }
        }
        if (sc === 'ending') { /* 次の描画で title */ }
      }
      endVisit();
      if (steps >= 80000) fail('seed ' + seed + ' 終わらない');
      else if (scr() === 'title') ended = true; else fail('seed ' + seed + ' 終わりが title でない ' + scr());
      if (ui.app.state !== null) fail('seed ' + seed + ' title に戻ったのに state が残る');
    } catch (e) { fail('seed ' + seed + ' 例外 ' + e.message); }
    lines.push('seed ' + seed + ' ' + (ended ? 'title' : 'NG') + ' ' + years + '年 画面' + Object.keys(seen).length + ' [' + yearTaps.map((a) => a[0] + (a[1] ? '(' + a[1] + ')' : '')).join(',') + '] 出会わない:' + P.want.filter((s) => !seen[s]).join(','));
  }
  ui.startSeed = null;
  const simPlay = simCalls;
  E.apply = origApply; const reelRunsAll = runs.filter((e) => e.name.indexOf('flash:') !== 0); const reelRuns = reelRunsAll.length; const reelSkipped = reelRunsAll.filter((e) => e.skipped).length; ui.motion.begin = origBegin;
  if (LIVE && STOP ? stopsPressed !== reelRuns : waited !== reelRuns) fail('回ったリール ' + reelRuns + ' 回と、待った ' + waited + '・止めた ' + stopsPressed + ' が合わない');
  if (LIVE && !STOP && reelSkipped) fail('待ったのに skipped の記録がある ' + reelSkipped);
  if (LIVE) ui.motion.live(false);
  // 対照：見本の作り方（ui.drive）は Dopa.sim.decide を呼ぶので、数えている仕掛けが生きていれば増える
  ui.newGame(1); ui.drive((v, st) => st.phase === 'plan'); const simPreset = simCalls - simPlay; ui.show('title'); ui.app.state = null;
  Dopa.sim.decide = origDecide;
  if (simPlay !== 0) fail('遊ぶ道から Dopa.sim.decide が ' + simPlay + ' 回呼ばれた');
  if (simPreset < 1) fail('対照：見本の作り方で Dopa.sim.decide が数えられない（仕掛けが効いていない）');
  const missing = P.want.filter((s) => !all[s]);
  // 回246（T-506）：何も起きない年のタップ数の分布を、待つ形（その年に「止める」を押していない）と止める形（1回でも押した）に分けて出す（EV7。止めると M4 のたびにタップが増える）
  const plainDist = (list) => { const set = {}; const no = {}; const yes = {}; list.forEach((p) => { set[p.taps] = (set[p.taps] || 0) + 1; const t = p.notice ? yes : no; t[p.taps] = (t[p.taps] || 0) + 1; }); return list.length + ' 回 タップ数の分布 ' + JSON.stringify(set) + '（知らせなし ' + JSON.stringify(no) + '・知らせあり ' + JSON.stringify(yes) + '）'; };
  const plainWait = plain.filter((p) => !p.stops); const plainStop = plain.filter((p) => p.stops);
  const sumLine = (LIVE ? 'リール（live）：回った ' + reelRuns + ' 回・待った ' + waited + '・「止める」を押した ' + stopsPressed + '・skipped ' + reelSkipped + '・待った実際の ms の最小〜最大 ' + (waitMs.length ? Math.min.apply(null, waitMs) + '〜' + Math.max.apply(null, waitMs) : '-') + '\n' : '') + (RETIRE ? '勇退：1回押しで止まった ' + retire1 + '・2回押しで ending ' + retired + '\n' : '') + 'Dopa.sim.decide の呼び出し：遊んでいる間 ' + simPlay + '（対照の見本の作り方 ' + simPreset + '）\n全体 通った画面 ' + Object.keys(all).length + '／17' + (missing.length ? '（出会わない ' + missing.join(',') + '）' : '') + ' | 何も起きない年 ' + plain.length + ' 回のうち 待つ形（最少）' + plainDist(plainWait) + '／止める形 ' + plainDist(plainStop) + ' | 「▶ 進める」を押した数 ' + noticeTaps + ' | 2年目以降の4月1日 ' + laterStarts + ' 回のうち知らせあり ' + laterNotice + ' | 例 ' + JSON.stringify(plain.slice(0, 2));
  if (errs.length) fail('例外・console.error ' + errs.length + ' 件 ' + errs[0]);
  try { if (localStorage.length) fail('保存しない URL なのに localStorage に書いた'); } catch (x) { /* 使えない */ }
  const histOf = (h) => Object.keys(h).sort().map((k) => k + '×' + h[k]).join(' ');
  const data = { fails, lines, plain, all, missing, yearReps, reelRuns, reelSkipped, waited, stopsPressed, waitMs, noticeTaps, noticeStill, timerBad, laterStarts, laterNotice, retired, retire1, searchedN, foundN, simPlay, simPreset, visitHist, visitHistStop, flashN: flashEntries.length, reelMs: reelRunsAll.map((e) => Math.round(e.ms)), reduced: ui.motion.reduced() };
  return { ok, data, text: (ok ? 'ok' : 'NG') + '\n' + lines.join('\n') + '\n' + sumLine + '\n画面ごとのタップ数の分布・待つ形（最少。画面:1回の画面のタップ×回数。止められない画面はいつもここ） ' + histOf(visitHist) + '\n画面ごとのタップ数の分布・止める形（「止める」を押した画面。待つ形より1タップ増える） ' + (histOf(visitHistStop) || 'なし（この回は「止める」を押していない）') + (SEARCH ? '\n代わり探し：探した ' + searchedN + ' 回・見つかった ' + foundN + ' 回' : '') + (TIMER ? '\n本物のタイマーの year（' + yearReps.length + ' 年分。設定 ' + (ui.motion.reduced() ? 'reduce' : 'normal') + '・知らせ1回の ms ' + expMsF(ui.motion.reduced()) + '）：知らせ合計 ' + yearReps.reduce((a, x) => a + x.flashes, 0) + ' 回（eventOpened ' + yearReps.reduce((a, x) => a + x.opened, 0) + '）・待ちの合計 ' + yearReps.reduce((a, x) => a + x.waitedMs, 0) + 'ms ＝ 歩み ' + Math.round(yearReps.reduce((a, x) => a + x.stepMsSum, 0)) + ' ＋ 知らせ ' + Math.round(yearReps.reduce((a, x) => a + x.flashMsSum, 0)) + '（知らせの回数 × ms）＋ ずれ ' + yearReps.reduce((a, x) => a + x.slack, 0) + 'ms・知らせのある4月1日が止まって始まった ' + noticeStill + ' 回・不合格 ' + timerBad + '\n' + yearReps.map((x) => 'seed ' + x.seed + ' ' + x.year + '年目 歩み' + x.advances + '・知らせ' + x.flashes + '（開いた ' + x.opened + '）・歩み ' + Math.round(x.stepMsSum) + '＋知らせ ' + Math.round(x.flashMsSum) + '＝' + Math.round(x.stepMsSum + x.flashMsSum) + 'ms・実際 ' + x.waitedMs + 'ms・ずれ ' + x.slack + 'ms').join('\n') : '') + (fails.length ? '\n' + fails.join('\n') : '') };
}

// ===== resumePlay（docs/qa/resume-play.tpl.js の本体） =====
export async function resumePlay(P) {
  const q = new URLSearchParams(location.search);
  if (q.get('screen') !== 'title' || q.has('seed') || q.has('preset')) return 'skip';
  const KEY = Dopa.config.storage.key; const S = Dopa.save;
  const SEEDS = P.seeds; const SPON = P.spon; const RETIRE = P.retire; const EVERY = P.every; const STOP = P.stop; const SEARCH = P.search; let searchedN = 0;
  let ok = true; const fails = []; const lines = [];
  const fail = (m) => { ok = false; if (fails.length < 40) fails.push(m); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const j = (x) => JSON.stringify(x);
  const EXPECT = { budget: STOP ? 3 : 2, plan: 3, train: 2, sponsor: 1 + SPON, offer: 2, stage: 1, guest: 1, news: 1, announce: 1, trouble: 1, order: 1, show: 1, result: 1, ending: 1 };
  const html = '<!DOCTYPE html>' + document.documentElement.outerHTML.replace(/^<html([^>]*)>/, (m, attrs) => '<html' + attrs.replace(/\sdata-(ready|selftest|preset|error)="[^"]*"/g, '') + '>');
  const PRE = 'window.__errs=[];addEventListener("error",function(e){__errs.push(String(e.message))});'
    + 'var __ce=console.error;console.error=function(){__errs.push("console.error "+Array.prototype.join.call(arguments," "));return __ce.apply(console,arguments)};'
    + 'var __st=window.setTimeout;window.setTimeout=function(f,ms){var a=Array.prototype.slice.call(arguments);a[1]=Math.min(ms||0,5);return __st.apply(window,a)};';
  let simCalls = 0; let errTotal = []; let boots = 0;
  async function boot(raw) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:0;top:0;width:' + innerWidth + 'px;height:' + innerHeight + 'px;border:0;opacity:0;pointer-events:none';
    window.__raw = raw;
    f.srcdoc = html.replace('<head>', '<head><script>' + PRE + 'try{if(parent.__raw!==null&&parent.__raw!==undefined)localStorage.setItem(' + j(KEY) + ',parent.__raw)}catch(e){}<\/script>');
    document.body.appendChild(f);
    for (let i = 0; i < 200; i++) {
      await sleep(25);
      const d = f.contentDocument;
      if (d && d.readyState !== 'loading' && d.documentElement && d.documentElement.getAttribute('data-ready') === '1' && d.getElementById('app').getAttribute('data-screen') === 'title' && f.contentWindow.Dopa && f.contentWindow.Dopa.ui.app.screen === 'title') {
        const W = f.contentWindow; const o = W.Dopa.sim.decide;
        W.Dopa.sim.decide = function () { simCalls++; return o.apply(this, arguments); };
        boots++;
        return f;
      }
    }
    throw new Error('iframe が起動しない');
  }
  const drop = (f) => { try { (f.contentWindow.__errs || []).forEach((e) => errTotal.push(e)); } catch (e) { /* */ } f.remove(); };
  const raw = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const saved = () => { const r = raw(); try { return JSON.parse(r === null ? 'null' : r); } catch (e) { return { unreadable: r }; } };
  const scr = (f) => f.contentDocument.getElementById('app').getAttribute('data-screen');
  const qs = (f, s) => f.contentDocument.querySelector(s);
  const primary0 = (f) => qs(f, '[data-primary]');
  let stopsPressed = 0; let waitedReels = 0;
  const qsa = (f, s) => Array.from(f.contentDocument.querySelectorAll(s));
  const stateOf = (f) => f.contentWindow.Dopa.ui.app.state;

  // 1つの画面で本物のボタンを1つ押す。押したら true
  function clickStep(f, sc) {
    const primary = () => qs(f, '[data-primary]');
    if (primary() && primary().textContent === '止める') { // 回っている（リール）。待つか、押すか
      if (STOP) { primary().click(); return 'stopclick'; }
      return false;
    }
    if (sc === 'plan') {
      if (!qs(f, '[data-theme][aria-pressed="true"]')) qsa(f, '[data-theme]:not([disabled])')[0].click();
      else if (!qs(f, '[data-host][aria-pressed="true"]')) qsa(f, '[data-host]:not([disabled])')[0].click();
      else primary().click();
    } else if (sc === 'news' && SEARCH && qs(f, '[data-search]')) {
      qs(f, '[data-search]').click(); return 'searchclick'; // 回202（T-405）：代わりを探す（news は 2 タップ）
    } else if (sc === 'sponsor') {
      if (qsa(f, '[data-sponsor][aria-pressed="true"]').length < SPON && qs(f, '[data-sponsor]:not([disabled]):not([aria-pressed="true"])')) qs(f, '[data-sponsor]:not([disabled]):not([aria-pressed="true"])').click();
      else primary().click();
    } else if (sc === 'offer') {
      const a = qs(f, '[data-auto]');
      if (a && !a.disabled) a.click(); else if (primary() && !primary().disabled) primary().click(); else qs(f, '[data-back]').click();
    } else if (sc === 'cut') {
      if (primary().disabled) { qsa(f, '[data-cut]:not([disabled])')[0].click(); return 'cutclick'; } else primary().click();
    } else if (primary() && !primary().disabled) primary().click();
    else return false;
    return true;
  }

  const all = {}; const plain = []; const plainHist = {}; let reopens = 0; let reopenNoNotice = 0; let noticeTaps = 0; let laterStarts = 0; let laterNotice = 0; let retired = 0;
  const visitHist = {};
  for (const seed of SEEDS) {
    let f = null; let ended = false; let years = 0;
    try {
      f = await boot(null);
      f.contentWindow.Dopa.ui.startSeed = seed;
      const seen = {}; let lastYear = 0; let cur = null; let visit = null; let taps = 0; let lead = 0; let leadNotice = 0;
      const endVisit = () => {
        if (!visit) return; const sc = visit.sc;
        visitHist[sc + ':' + visit.taps] = (visitHist[sc + ':' + visit.taps] || 0) + 1;
        if (sc === 'year') { if (visit.taps !== (visit.notice ? 1 : 0)) fail('seed ' + seed + ' year ' + visit.taps + ' タップ（知らせ' + (visit.notice ? 'あり' : 'なし') + '）'); }
        else if (sc === 'cut') { if (visit.taps !== visit.cutClicks + 1) fail('seed ' + seed + ' cut ' + visit.taps + ' != ' + (visit.cutClicks + 1)); }
        else if (visit.retire) { /* 勇退の年 */ }
        else if (EXPECT[sc] !== undefined && visit.taps !== EXPECT[sc] + (sc === 'budget' ? 0 : visit.stops) + (visit.searches || 0)) fail('seed ' + seed + ' ' + sc + ' の1回の画面で ' + visit.taps + ' タップ（最少 ' + (EXPECT[sc] + (sc === 'budget' ? 0 : visit.stops) + (visit.searches || 0)) + '）');
        if (visit.stops > 1) fail('seed ' + seed + ' ' + sc + ' の1回の画面で「止める」を ' + visit.stops + ' 回押した（回198。1回の画面でリールは1回だけ回る）');
        visit = null;
      };
      // 年の始め（いまの state が 4月1日の year）に着いた直後に呼ぶ（クリックの直後、await の前に同期で見る＝タイマーが先に進めない）
      async function atStart() {
        const st = stateOf(f);
        if (!st || scr(f) !== 'year' || st.day !== 0 || st.year === lastYear) return;
        lastYear = st.year;
        const notice = !!qs(f, '.y-news');
        if (st.year > 1) { laterStarts++; if (notice) laterNotice++; }
        const before = j(st); const rawNow = raw();
        const sv = saved();
        if (!sv || !sv.run || j(sv.run) !== before) fail('seed ' + seed + ' ' + st.year + '年目の始めの保存の run が state と JSON で違う');
        if (st.year > 1) { endVisit(); }
        if ((st.year - 1) % EVERY !== 0) { // 開き直さない年（知らせがほぼある）
          cur = { y: st.year, taps: lead, events: [], reopened: false, notice, seq: [] }; lead = 0; return;
        }
        // 開き直す：iframe を捨て、保存だけから新しく開く。タイトルに「続きから」がある
        drop(f); f = await boot(rawNow);
        const rb = qs(f, '[data-resume]');
        if (!rb || scr(f) !== 'title') { fail('seed ' + seed + ' ' + st.year + '年目の始め：開き直したのに「続きから」がない'); throw new Error('no resume'); }
        const yrTxt = (qs(f, '.resume-year') || {}).textContent;
        if (yrTxt && yrTxt.indexOf(st.year + '年目') < 0) fail('seed ' + seed + ' 続きの欄の年が違う ' + yrTxt);
        rb.click(); reopens++; // 「続きから」は数えない
        const st2 = stateOf(f);
        if (j(st2) !== before) fail('seed ' + seed + ' ' + st.year + '年目：続きからの state が捨てる直前と JSON で違う');
        if (scr(f) !== 'year') fail('seed ' + seed + ' 続きから のあとの画面が ' + scr(f));
        if (qs(f, '.y-news') || f.contentWindow.Dopa.ui.newYearNotice.get()) fail('seed ' + seed + ' 続きからのあとに知らせが出ている');
        else if (notice) reopenNoNotice++;
        const ys = f.contentWindow.Dopa.ui.yearRun.state();
        if (ys.paused) fail('seed ' + seed + ' 続きからのあと year が止まっている（タップが増える）');
        cur = { y: st.year, taps: 0, events: [], reopened: true, notice: false, seq: [] }; lead = 0;
        visit = null;
      }
      // はじめる（数えない）
      qs(f, '[data-primary]').click();
      await atStart();
      let guard = 0; const t0 = Date.now();
      while (Date.now() - t0 < 120000 && guard++ < 200000) {
        const sc = scr(f); const st = stateOf(f);
        seen[sc] = 1; all[sc] = (all[sc] || 0) + 1;
        if (sc === 'title') break;
        if (f.contentWindow.__errs && f.contentWindow.__errs.length) { fail('seed ' + seed + ' 例外 ' + f.contentWindow.__errs[0]); break; }
        if (f.contentDocument.documentElement.scrollWidth > f.contentWindow.innerWidth + 1) fail('seed ' + seed + ' ' + sc + ' 横スクロール');
        if (!visit || visit.sc !== sc) { endVisit(); visit = { sc, taps: 0, cutClicks: 0, stops: 0, waits: 0, notice: sc === 'year' && !!qs(f, '.y-news'), retire: false }; }
        let did = 0;
        if (sc === 'year') {
          if (qs(f, '.y-news')) {
            const pb = qs(f, '.y-pause'); const ys = f.contentWindow.Dopa.ui.yearRun.state();
            if (!ys.paused) fail('seed ' + seed + ' 知らせが出ているのに止まっていない');
            if (!pb || pb.textContent !== '▶ 進める') fail('seed ' + seed + ' 知らせの主ボタンが違う');
            pb.click(); did = 1; noticeTaps++;
          }
        } else if (sc === 'show') {
          const v = f.contentWindow.Dopa.engine.view(st).show;
          if (v.done) { qs(f, '[data-primary]').click(); did = 1; }
        } else if (sc === 'ending') {
          const sv = saved();
          if (!sv || sv.run !== null) fail('seed ' + seed + ' ending に着いたのに保存の run が残る');
          qs(f, '[data-primary]').click(); did = 1;
        } else if (sc === 'result' && RETIRE && qs(f, '.rs-retire')) {
          qs(f, '.rs-retire').click();
          if (scr(f) !== 'result') fail('seed ' + seed + ' 勇退が1回押しで進んだ');
          qs(f, '.rs-retire').click(); did = 2; visit.retire = true; retired++;
          if (cur) cur.closed = true;
        } else {
          const wasWaiting = visit.waits > 0;
          const r = clickStep(f, sc);
          if (r && wasWaiting) { waitedReels++; visit.waits = 0; } // リールが止まるのを待ってから、次のボタンを押した
          if (r === 'cutclick') { visit.cutClicks++; did = 1; } else if (r === 'searchclick') { visit.searches = (visit.searches || 0) + 1; searchedN++; did = 1; } else if (r === 'stopclick') { visit.stops++; stopsPressed++; did = 1; } else if (r) did = 1;
          else if (primary0(f) && primary0(f).textContent === '止める') { if (++visit.waits > 800) { fail('seed ' + seed + ' ' + sc + ' リールが止まらない'); break; } }
        }
        if (did) {
          visit.taps += did; taps += did;
          if (cur && !cur.closed) {
            cur.taps += did;
            if (['guest', 'news', 'cut', 'trouble'].indexOf(sc) >= 0 && cur.events.indexOf(sc) < 0) cur.events.push(sc);
            if (sc === 'result' && !visit.retire) {
              years++;
              if (!cur.events.length) { plain.push({ seed, y: cur.y, taps: cur.taps, reopened: cur.reopened, notice: cur.notice }); const k = cur.taps + (cur.reopened ? 'r' : cur.notice ? 'n' : '-'); plainHist[k] = (plainHist[k] || 0) + 1; }
              cur.closed = true;
            }
          } else if (!cur || cur.closed) lead += (sc === 'year' ? did : 0);
          await atStart(); // 「次の年へ」の直後（同期）に年の始めを見る
        }
        await sleep(did ? 2 : 8);
      }
      endVisit();
      if (scr(f) === 'title') {
        ended = true;
        if (qs(f, '[data-resume]')) fail('seed ' + seed + ' 終わってタイトルに戻ったのに「続きから」がある');
        const sv = saved(); if (!sv || sv.run !== null || !sv.best) fail('seed ' + seed + ' 終わりの保存 ' + String(raw()).slice(0, 80));
        if (stateOf(f) !== null) fail('seed ' + seed + ' title に戻ったのに state が残る');
      } else fail('seed ' + seed + ' 終わりが title でない ' + scr(f));
      lines.push('seed ' + seed + ' ' + (ended ? 'title' : 'NG') + ' ' + years + '年（ending の年を除く）画面' + Object.keys(seen).length + ' 出会わない:' + P.want.filter((s) => !seen[s]).join(','));
    } catch (e) { fail('seed ' + seed + ' 例外 ' + e.message); }
    if (f) drop(f);
    try { localStorage.removeItem(KEY); } catch (e) { /* */ }
  }
  // 対照：見本の作り方（ui.drive）は Dopa.sim.decide を呼ぶ。iframe の中の数え方が生きていれば増える
  const simPlay = simCalls;
  { const f = await boot(null); const W = f.contentWindow; W.Dopa.ui.newGame(1); W.Dopa.ui.drive((v, st) => st.phase === 'plan'); drop(f); }
  const simControl = simCalls - simPlay;
  if (simPlay !== 0) fail('遊ぶ道から Dopa.sim.decide が ' + simPlay + ' 回呼ばれた');
  if (simControl < 1) fail('対照：見本の作り方で Dopa.sim.decide が数えられない');
  if (errTotal.length) fail('例外・console.error ' + errTotal.length + ' 件 ' + errTotal[0]);
  try { localStorage.removeItem(KEY); } catch (e) { /* */ }
  const missing = P.want.filter((s) => !all[s]);
  const sum = (SEARCH ? '代わり探し：探した ' + searchedN + ' 回\n' : '') + 'リール：待った ' + waitedReels + '・「止める」を押した ' + stopsPressed + '\n' + 'iframe を開いた数 ' + boots + '・続きからで続けた数 ' + reopens + '（そのうち知らせのある年の始め ' + reopenNoNotice + '）| Dopa.sim.decide の呼び出し：遊んでいる間 ' + simPlay + '（対照 ' + simControl + '）\n'
    + '全体 通った画面 ' + Object.keys(all).length + '／17' + (missing.length ? '（出会わない ' + missing.join(',') + '）' : '') + ' | 何も起きない年 ' + plain.length + ' 回のタップ数の分布（r＝続きから・n＝知らせあり・-＝知らせなしで続けた） ' + JSON.stringify(plainHist)
    + ' | 「▶ 進める」 ' + noticeTaps + ' | 勇退の2回押し ' + retired + ' | 2年目以降の4月1日 ' + laterStarts + '（知らせあり ' + laterNotice + '）';
  const hist = Object.keys(visitHist).sort().map((k) => k + '×' + visitHist[k]).join(' ');
  const data = { fails, lines, plain, plainHist, all, missing, boots, reopens, reopenNoNotice, laterStarts, laterNotice, noticeTaps, retired, waitedReels, stopsPressed, searchedN, simPlay, simControl, visitHist };
  return { ok, data, text: (ok ? 'ok' : 'NG') + '\n' + lines.join('\n') + '\n' + sum + '\n画面ごとのタップ数の分布 ' + hist + (fails.length ? '\n' + fails.join('\n') : '') };
}
