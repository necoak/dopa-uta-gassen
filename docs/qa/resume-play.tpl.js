// docs/qa/resume-play.tpl.js（qa 回181。T-308 の完了条件 6：続きからで通しプレイを続ける式。`min-play.tpl.js` と `save-check.tpl.js` を組み合わせたもの）
//
// 回190（T-402 の検証）で直した（M4 の EV7）：iframe は本物の起動（still でない）なので、予算会議などのリールが本物の秒数で回る（タイマーを縮めても、リールは performance.now の
//   経過で止まるので ui.motion.ms のとおりに回る）。回っているあいだ（主ボタンが「止める」）は待つ（タップに数えない）。__STOP__ = 1 なら「止める」を押す（予算会議 3 タップ）。
//   待つ上限は 800 回（8ms ずつ）。__STOP__ を足した。
// 回202（T-405の検証）：__SEARCH__ = 1 なら不祥事の news で「代わりのスポンサーを探す」を押す（news は 2 タップ。回っているあいだは待つ／__STOP__ = 1 なら「止める」で 3）。0 は前と同じ。
// 回324-1（T-607 の新しい動きに合わせた）：①知らせだけの画面（予算会議・育成スピンを回したあと。`.screen[data-notice="hold"]`）は押さない（0タップ）。iframe は本物のタイマー（5ms に縮めた）で
//   自分で年の進行へ戻るので、式は待つだけ（戻らなければ不合格）。budget の最少は 回す 1（止める形は 2）、train は 回す 1。②年をまたいだ知らせ（.y-news）は年の進行を止めない。「▶ 進める」（.y-pause）は押さない
//   （押すと止まる）。year の1回の画面は知らせの有無にかかわらず 0 タップ。③おすすめが選ばれた状態で開く画面（T-606。plan のテーマ・司会、sponsor の既定の選び）は、開いたときの選びを見て最少を数える。
// 回404-1（T-620 の新しい動きに合わせた。D-072 (k2)(k3)）：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも知らせだけの画面（押さない。0タップ）。最少は offer 1（おまかせ）、
//   show 0、cut 1（「おまかせで削る」）。本番は「結果へ」を押さず、本物のタイマー（5ms）で自分で結果へ進むのを待つ（全員のあとで進まなければ不合格）。
// 回409（T-701。M7）：企画書16.1 で育成スピンがなくなった。train の最少（1）を消し、train の画面が出たら不合格にする。2社のシードは 17・654・1091、0社は 4・6（どちらもケチ進行を通る）に探し直した。
// 回512：T-708 の値で 4・6 がケチ進行を通らなくなった（合格のまま、「おまかせで削る」の確かめが空だった）ので、0社は 57・59（どちらも1年目にケチ進行。2つで全画面に出会う）に探し直した。
// 回527（T-724）：毎年ちがう企画会議の値で通り道が変わったので、2社は 4・6・9、0社は 12・14（どれもケチ進行を通り、5つで全画面に出会う）。探し直しと確かめは node docs/qa/find-seeds.mjs。
// 回562-1（T-739）：歌手選びを1年の4回に分けた値合わせで 4・6・12・14 がケチ進行を通らなくなった（合格のまま「おまかせで削る」の確かめが空になる）ので、2社は 3・8・9、0社は 3・8 に探し直した。
// T-804（M8）：いまの画面は title・year・show・result・ending（tools/gate.mjs の WANT_SCREENS）。2社・0社・ケチ進行の押し分けは当たる画面がないので何も起こさない（回の構成は D で直す）。抽選の画面が足されたら書き足す。
// T-807（回586。M8 の抽選の画面）：抽選の5つ（plan・sponsor・host・cast・stage）は「引く」→「次へ」の 2。引き直しなしの1年は 11。画面に入ったときは引く前（data-stage="ready"）。
//   企画会議・スポンサー営業の古い押し分け（T-606 のおすすめの選び）は外した。
// 使い方（式のひな形。__SEEDS__・__SPON__・__RETIRE__・__EVERY__・__STOP__・__SEARCH__・__WANT__ を sed で替えて scratchpad に置き、shot の --eval に渡す）：
//   sed -e "s/__SEEDS__/[17,654,1091]/" -e "s/__SPON__/2/" -e "s/__RETIRE__/0/" -e "s/__EVERY__/1/" -e "s/__STOP__/0/" -e "s/__SEARCH__/0/" \
//       -e "s/__WANT__/['title','year','budget','plan','sponsor','booking','news','offer','stage','guest','cut','announce','trouble','order','show','result','ending']/g" \
//       docs/qa/resume-play.tpl.js > $SCRATCH/resume.js
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SCRATCH/shots --eval $SCRATCH/resume.js
//
// やること：保存してよい起動（srcdoc の iframe。引数なし）で「はじめる」から終わりまで、本物のボタン（click()）と本物のタイマー（5ms に縮めた）だけで遊ぶ。
// ただし**年の始め（4月1日）に着くたびに**（__EVERY__ = 1。2なら1年おき）、iframe を捨てて新しい iframe を保存だけから開き直し（親は ?screen=title なので保存を止めている。
// iframe と親は同じ保存場所を使う）、タイトルの「続きから」を押して続ける。開き直した state が、捨てる直前の state と JSON で同じであることも見る。
// 数えるもの：年ごとのタップ（「続きから」とはじめるは数えない。知らせの「▶ 進める」は数える）。1つの画面で押した数が最少（docs/api.md 4.1節）と違えば不合格。
//   知らせは画面の中の記憶で保存に入らない（D-051・8.1節）ので、開き直した年は知らせが出ない。回324-1 から、知らせの有無でタップは変わらない（年の進行で押すものがない）。
// Dopa.sim.decide は iframe ごとに数え、遊んでいるあいだ 0 回でなければ不合格（対照：見本の作り方で数が増えること）。
// ending に着いた直後（「タイトルへ」の前）に保存の run が null、タイトルに戻ったら「続きから」がないことも見る。終わりに保存を消す。
// 回451（T-714。企画書15.6・16.7「確定の前に見込みを見せて2回押し」）：発表は、開いたときの view の announce.breaks（出演の要求が足りないまま確定すると降りる会社）があるときだけ、
//   最少が 2（2回押し）。ないときは 1 のまま（2回要れば不合格。あるのに1回で進んでも不合格）。声がけ会議・曲順の breaks は最少の道では出ないはずなので、緩めていない。
// 回506b（T-718・T-719。16.8）：回っているあいだの主ボタンは、出演交渉が「結果を全部見る」、打診が「返事を全部見る」、ほかは「止める」。組と組のあいだはリールがないので、
//   画面の目印（.screen.booking[data-spin="run"]・.screen.offer[data-mode="spin"]）でも回っていると見る。待つ上限は 40 秒（出演交渉は6組で最大15秒ほど）。
(async () => {
  const q = new URLSearchParams(location.search);
  if (innerWidth !== 390 || q.get('screen') !== 'title' || q.has('seed') || q.has('preset')) return 'skip';
  const KEY = Dopa.config.storage.key; const S = Dopa.save;
  const SEEDS = __SEEDS__; const SPON = __SPON__; const RETIRE = __RETIRE__; const EVERY = __EVERY__; const STOP = __STOP__; const SEARCH = __SEARCH__; let searchedN = 0;
  let ok = true; const fails = []; const lines = [];
  const fail = (m) => { ok = false; if (fails.length < 40) fails.push(m); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const j = (x) => JSON.stringify(x);
  const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage']; // 抽選の画面（引く → 次へ）
  const YEAR_TAPS = 11; // 引き直しなしの1年の押す回数（企画書17.7）
  const EXPECT = { plan: 2, sponsor: 2, host: 2, cast: 2, stage: 2, show: 0, result: 1, ending: 1 };
  const html = '<!DOCTYPE html>' + document.documentElement.outerHTML.replace(/^<html([^>]*)>/, (m, attrs) => '<html' + attrs.replace(/\sdata-(ready|selftest|preset|error)="[^"]*"/g, '') + '>');
  const PRE = 'window.__errs=[];addEventListener("error",function(e){__errs.push(String(e.message))});'
    + 'var __ce=console.error;console.error=function(){__errs.push("console.error "+Array.prototype.join.call(arguments," "));return __ce.apply(console,arguments)};'
    + 'var __st=window.setTimeout;window.setTimeout=function(f,ms){var a=Array.prototype.slice.call(arguments);a[1]=Math.min(ms||0,5);return __st.apply(window,a)};';
  let simCalls = 0; let errTotal = []; let boots = 0;
  async function boot(raw) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;border:0;opacity:0;pointer-events:none';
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

  // 回っている（リールを見せている）：主ボタンが「止める」か、出演交渉・打診の途中の目印がある
  const midRoll = (f) => !!qs(f, '.screen.booking[data-spin="run"], .screen.offer[data-mode="spin"]');
  // 抽選の演出中の主ボタンは data-stop（字は「止める」「全部開く」「すぐ見る」＝D-123。T-810・回595）。本番のリールは字が「止める」
  const rolling = (f) => midRoll(f) || (!!primary0(f) && (primary0(f).hasAttribute('data-stop') || primary0(f).textContent === '止める'));
  const SKIP_TEXT = { booking: '結果を全部見る', offer: '返事を全部見る' };
  // 1つの画面で本物のボタンを1つ押す。押したら true
  function clickStep(f, sc) {
    const primary = () => qs(f, '[data-primary]');
    if (rolling(f)) { // 待つか、押すか
      if (midRoll(f) && (!primary() || primary().textContent !== SKIP_TEXT[sc])) fail(sc + ' 回っているあいだの主ボタンが「' + (primary() && primary().textContent) + '」（「' + SKIP_TEXT[sc] + '」のはず）');
      if (STOP) { primary().click(); return 'stopclick'; }
      return false;
    }
    if (sc === 'news' && SEARCH && qs(f, '[data-search]')) {
      qs(f, '[data-search]').click(); return 'searchclick'; // 回202（T-405）：代わりを探す（news は 2 タップ）
    } else if (sc === 'offer') {
      // 16.8：何も選ばずに開くので、主ボタンが「おまかせで残りを埋める」（data-auto）。そろったあとは知らせだけの画面（上の分岐が拾う）
      const a = qs(f, '[data-auto]');
      if (a && !a.disabled) a.click(); else return false;
    } else if (sc === 'cut') {
      // 回404-1（T-620・D-072 (k3)）：最少は「おまかせで削る」。0以上に戻ったら知らせだけの画面（上の分岐が拾う）。主ボタンは押さない
      const a = qs(f, '[data-auto]');
      if (primary().disabled) { if (!a) { fail(sc + ' 0を割っているのに「おまかせで削る」がない'); return false; } a.click(); return 'cutclick'; }
      return false;
    } else if (DRAWS.indexOf(sc) >= 0) {
      // T-807：抽選の画面は主ボタンだけ。1回目が「引く」（data-draw）、2回目が「次へ」（data-next）
      const p = primary();
      if (!p || p.disabled) return false;
      const st = qs(f, '.screen[data-stage]').getAttribute('data-stage');
      if (!p.hasAttribute(st === 'ready' ? 'data-draw' : 'data-next')) fail(sc + '（' + st + '）の主ボタンが「' + p.textContent + '」');
      p.click();
    } else if (primary() && !primary().disabled) primary().click();
    else return false;
    return true;
  }

  const all = {}; const plain = []; const plainHist = {}; let reopens = 0; let breakConfirms = 0; let adjustConfirms = 0; let reopenNoNotice = 0; let laterStarts = 0; let laterNotice = 0; let retired = 0; let noticeYears = 0; const holdSeen = {};
  const visitHist = {};
  for (const seed of SEEDS) {
    let f = null; let ended = false; let years = 0;
    try {
      f = await boot(null);
      f.contentWindow.Dopa.ui.startSeed = seed;
      const seen = {}; let lastYear = 0; let cur = null; let visit = null; let taps = 0; let lead = 0; let leadNotice = 0;
      // 画面ごとの最少のタップ（開いたときの選びを見て数える。T-606）：plan＝選ばれていないものの数＋主ボタン 1、sponsor＝足りない社の数＋主ボタン 1。知らせだけの画面だけの訪問（news の好調）は 0
      const want = (v) => v.holdOnly ? 0 : EXPECT[v.sc];
      const endVisit = () => {
        if (!visit) return; const sc = visit.sc;
        visitHist[sc + ':' + visit.taps] = (visitHist[sc + ':' + visit.taps] || 0) + 1;
        if (sc === 'year') { if (visit.taps !== 0) fail('seed ' + seed + ' year ' + visit.taps + ' タップ（知らせ' + (visit.notice ? 'あり' : 'なし') + '。知らせの有無にかかわらず 0 のはず。T-607）'); }
        else if (sc === 'cut') { if (visit.taps !== 1 || visit.cutClicks !== 1) fail('seed ' + seed + ' cut の1回の画面で ' + visit.taps + ' タップ（「おまかせで削る」' + visit.cutClicks + ' 回。最少は 1）'); }
        else if (visit.retire) { /* 勇退の年 */ }
        else if (EXPECT[sc] !== undefined && visit.taps !== want(visit) + (sc === 'budget' ? 0 : visit.stops) + (visit.searches || 0)) fail('seed ' + seed + ' ' + sc + ' の1回の画面で ' + visit.taps + ' タップ（最少 ' + (want(visit) + (sc === 'budget' ? 0 : visit.stops) + (visit.searches || 0)) + '）');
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
      // 1シードの上限は止まったままを見つけるためのもの（回512 で 120秒 → 240秒。春の出演交渉のスロット（16.8。1回約13秒）が増え、動きあり（normal）の6年の
      // 通しが 139秒かかる。1リールの待ちの上限 40秒はそのまま）
      while (Date.now() - t0 < 240000 && guard++ < 200000) {
        const sc = scr(f); const st = stateOf(f);
        seen[sc] = 1; all[sc] = (all[sc] || 0) + 1;
        if (sc === 'title') break;
        if (f.contentWindow.__errs && f.contentWindow.__errs.length) { fail('seed ' + seed + ' 例外 ' + f.contentWindow.__errs[0]); break; }
        if (f.contentDocument.documentElement.scrollWidth > 391) fail('seed ' + seed + ' ' + sc + ' 横スクロール');
        if (DRAWS.indexOf(sc) >= 0 && (!visit || visit.sc !== sc) && !qs(f, '.screen[data-stage="ready"] [data-primary][data-draw]')) fail('seed ' + seed + ' ' + sc + ' に入ったときが引く前でない');
        if (!visit || visit.sc !== sc) { endVisit(); visit = { sc, taps: 0, cutClicks: 0, stops: 0, waits: 0, notice: sc === 'year' && !!qs(f, '.y-news'), retire: false, holdWaits: 0, pre: { theme: !!qs(f, '[data-theme][aria-pressed="true"]'), host: !!qs(f, '[data-host][aria-pressed="true"]'), spon: qsa(f, '[data-sponsor][aria-pressed="true"]').length, breaks: sc === 'announce' && f.contentWindow.Dopa.engine.view(st).announce.breaks.length > 0, adjust: sc === 'order' && f.contentWindow.Dopa.engine.view(st).order.adjust.length > 0 } }; if (visit.pre.breaks) breakConfirms++; if (visit.pre.adjust) adjustConfirms++; }
        let did = 0;
        if (sc === 'year') {
          if (qs(f, '.y-news')) { // T-607：知らせは年の進行を止めない。押さずに本物のタイマーに任せる（押すと止まる）
            const pb = qs(f, '.y-pause'); const ys = f.contentWindow.Dopa.ui.yearRun.state();
            if (ys.paused) fail('seed ' + seed + ' 知らせが出ているのに年の進行が止まっている');
            if (!pb || pb.textContent !== '■ 止める') fail('seed ' + seed + ' 知らせが出ているときの主ボタンが「' + (pb && pb.textContent) + '」（「■ 止める」のはず）');
            noticeYears++;
          }
        } else if (sc !== 'year' && qs(f, '.screen[data-notice="hold"]')) {
          // T-607：知らせだけの画面は押さない（0タップ）。触らずに notice.holdSec 秒（本物のタイマー。5ms に縮めてある）で自分で戻る。戻らなければ不合格
          const nt = f.contentWindow.Dopa.ui.notice.state();
          if (!qs(f, '[data-notice-hint]')) fail('seed ' + seed + ' ' + sc + ' 知らせだけの画面に [data-notice-hint] がない');
          if (!nt || nt.phase !== st.phase) fail('seed ' + seed + ' ' + sc + ' data-notice="hold" なのに ui.notice が待っていない');
          if (!visit.holdCounted) { visit.holdCounted = 1; holdSeen[sc] = (holdSeen[sc] || 0) + 1; if (sc === 'news' && visit.taps === 0) visit.holdOnly = 1; }
          if (++visit.holdWaits > 800) { fail('seed ' + seed + ' ' + sc + ' 知らせだけの画面から自分で戻らない'); break; }
        } else if (sc === 'show') {
          // 回404-1（T-620）：「結果へ」は押さない。全員のあと（最後のリールが止まったら）本物のタイマーで自分で結果へ進む。進まなければ不合格
          const W = f.contentWindow; const v = W.Dopa.engine.view(st).show;
          if (v.done && !W.Dopa.ui.reel.spinning() && !qs(f, '.screen[data-fx]') && ++visit.holdWaits > 800) { fail('seed ' + seed + ' 本番の全員のあと、自分で結果へ進まない'); break; }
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
          else if (rolling(f)) { // 時間で切る（出演交渉は本物の秒数で最大15秒ほど）
            if (!visit.waits) visit.waitFrom = Date.now();
            visit.waits++;
            if (Date.now() - visit.waitFrom > 40000) { fail('seed ' + seed + ' ' + sc + ' リールが止まらない'); break; }
          }
        }
        if (did) {
          visit.taps += did; taps += did;
          if (cur && !cur.closed) {
            cur.taps += did;
            if (['guest', 'news', 'cut', 'trouble'].indexOf(sc) >= 0 && cur.events.indexOf(sc) < 0) cur.events.push(sc);
            if (sc === 'result' && !visit.retire) {
              years++;
              if (cur.taps !== YEAR_TAPS) fail('seed ' + seed + ' ' + cur.y + '年目の押す回数が ' + cur.taps + '（' + YEAR_TAPS + ' のはず）');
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
      if (years === 0) fail('seed ' + seed + ' 年が1つも数えられていない'); // T-804：空のまま合格にしない
      lines.push('seed ' + seed + ' ' + (ended ? 'title' : 'NG') + ' ' + years + '年（ending の年を除く）画面' + Object.keys(seen).length + ' 出会わない:' + __WANT__.filter((s) => !seen[s]).join(','));
    } catch (e) { fail('seed ' + seed + ' 例外 ' + e.message); }
    if (f) drop(f);
    try { localStorage.removeItem(KEY); } catch (e) { /* */ }
  }
  // 対照：見本の作り方（ui.drive）は Dopa.sim.decide を呼ぶ。iframe の中の数え方が生きていれば増える
  const simPlay = simCalls;
  { const f = await boot(null); const W = f.contentWindow; W.Dopa.ui.newGame(1); W.Dopa.ui.drive((v, st) => st.phase === 'show'); drop(f); }
  const simControl = simCalls - simPlay;
  if (simPlay !== 0) fail('遊ぶ道から Dopa.sim.decide が ' + simPlay + ' 回呼ばれた');
  if (simControl < 1) fail('対照：見本の作り方で Dopa.sim.decide が数えられない');
  if (errTotal.length) fail('例外・console.error ' + errTotal.length + ' 件 ' + errTotal[0]);
  try { localStorage.removeItem(KEY); } catch (e) { /* */ }
  const missing = __WANT__.filter((s) => !all[s]);
  const sum = (SEARCH ? '代わり探し：探した ' + searchedN + ' 回\n' : '') + 'リール：待った ' + waitedReels + '・「止める」を押した ' + stopsPressed + '\n' + 'iframe を開いた数 ' + boots + '・続きからで続けた数 ' + reopens + '（そのうち知らせのある年の始め ' + reopenNoNotice + '）| Dopa.sim.decide の呼び出し：遊んでいる間 ' + simPlay + '（対照 ' + simControl + '）\n'
    + '全体 通った画面 ' + Object.keys(all).length + '／' + __WANT__.length + (missing.length ? '（出会わない ' + missing.join(',') + '）' : '') + ' | 何も起きない年 ' + plain.length + ' 回のタップ数の分布（r＝続きから・n＝知らせあり・-＝知らせなしで続けた） ' + JSON.stringify(plainHist)
    + ' | 年をまたぐ知らせの年（押さずに進めた。0タップ） ' + noticeYears + ' | 知らせだけの画面（押さずに戻った） ' + JSON.stringify(holdSeen) + ' | 縛りを破る発表（2回押し） ' + breakConfirms + ' | 調整ありの曲順（2回押し） ' + adjustConfirms + ' | 勇退の2回押し ' + retired + ' | 2年目以降の4月1日 ' + laterStarts + '（知らせあり ' + laterNotice + '）';
  const hist = Object.keys(visitHist).sort().map((k) => k + '×' + visitHist[k]).join(' ');
  return { ok, text: (ok ? 'ok' : 'NG') + '\n' + lines.join('\n') + '\n' + sum + '\n画面ごとのタップ数の分布 ' + hist + (fails.length ? '\n' + fails.join('\n') : '') };
})()
