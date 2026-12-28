// docs/qa/min-play.tpl.js（qa 回151。T-211 の通しプレイの式。e2e が回せないセッションで、完了条件 1・7（10 の (a)(b)）を確かめる）
// 使い方（式のひな形。__SEEDS__・__SPON__・__RETIRE__・__LIVE__・__STOP__・__SEARCH__・__WANT__ を sed で替えて scratchpad に置き、shot の --eval に渡す）：
//   sed -e "s/__SEEDS__/[125,172,225]/" -e "s/__SPON__/2/" -e "s/__RETIRE__/1/" -e "s/__LIVE__/1/" -e "s/__STOP__/0/" -e "s/__SEARCH__/0/" -e "s/__TIMER__/0/" \
//       -e "s/__WANT__/['title','year','budget','plan','sponsor','booking','news','offer','stage','guest','cut','announce','trouble','order','show','result','ending']/g" \
//       docs/qa/min-play.tpl.js > $SCRATCH/min.js
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SCRATCH/shots --eval $SCRATCH/min.js
// 回190（T-402 の検証）で直した（M4 の EV7）：__LIVE__ = 1 なら式の始めに Dopa.ui.motion.live(true) を呼んで、リール（予算会議など）を本物の秒数で回す。
//   回っているあいだは主ボタンが「止める」（data-primary の文字）。__STOP__ = 0 ならリールが止まるのを待つ（待つのはタップに数えない。waitReels：ui.reel.spinning() が false になり、
//   画面の根の data-fx が外れるまで。上限は予定の秒数 ＋ 3 秒）→ 最少のタップは前と同じ（予算会議 2）。__STOP__ = 1 なら主ボタンの「止める」を押す（1タップ増える：予算会議 3）。
//   __LIVE__ = 0 は前と同じ（見本のページの確かめる起動では、リールを動かさずにすぐ止まった絵になる）。リールが回るのは live のとき（--motion normal でも live でなければ動かさない）。
//   shot の --motion normal（既定は reduce）でも回す：どちらでも ui.motion.log の行（回った記録）が、リールが回った回数と同じ数だけ増えることも見る。
// 回198（T-404 の検証）：育成スピン（train）と打診のおまかせ（offer）も、予算会議と同じにリールが回る。__STOP__ = 0（待つ）の最少のタップは前のまま（train 2・offer 2。何も起きない年 19、スポンサー2社で 21）。
//   __STOP__ = 1 では「止める」が1回の画面ごとに1タップ増える（budget 3・train 3・offer 3。「止める」は budget 1＋train 3＋offer 1 の5回で、何も起きない年は 0社 19 → 24、2社 21 → 26）。
//   画面ごとの期待は EXPECT[sc] ＋ その画面で押した「止める」の数（visit.stops）で、どの画面も1回の画面で1回までに縛る（上の fail）。EXPECT は __STOP__ に関わらず待つ形の数のまま（budget だけ __STOP__ で 3）。
// 回202（T-405の検証）：__SEARCH__ = 1 なら、不祥事の news で探せるとき（[data-search]）は「代わりのスポンサーを探す」を押してから進む（news は 1 → 探すと 2 タップ。リールが回っているあいだは
//   待つ（__STOP__ = 0）か「止める」を押す（news は 3）。0 なら前と同じ（探さない）。式に `-e "s/__SEARCH__/0/"` を足す。探した数・見つかった数を最後の行に出す。
// 回206（T-406の検証）：__TIMER__ = N（N >= 1）なら、1年目から N 年目までの year は、自分で advance を出さず、本物のタイマー（ui.yearRun の1歩と、イベントの知らせ .y-flash）に任せて待つ
//   （待つのはタップに数えない。画面の根が year でなくなるまで）。知らせが出ているあいだは、画面は year のまま phase だけ進んでいる（ui.yearRun.state().flash が null でない）ので、この式は
//   「phase ○○ なのに画面 year」の不合格にしない（year の中で待ち切る）。待った実際の長さを、予定（出した advance の period.key の timing.month・week・day の合計 ＋ 知らせの ms の合計）と比べ、
//   知らせの回数（flash:* の ui.motion.log の行）が eventOpened を出した advance の回数と同じこと、知らせが skipped でなく ms ＝ timing.eventFlash × 倍率であることを見る。
//   知らせのある4月1日（.y-news）は、止まって始まる（1.2秒待っても state が変わらず知らせも出ない）→ 「▶ 進める」の1タップ → 進みが始まる。0 なら前と同じ（year は ui.act＋ui.route で進める。知らせは出ない）。
//   式に `-e "s/__TIMER__/0/"` を足す。shot の --eval は1回 300 秒までなので、本物のタイマーで通すのは 1〜2 年にする（1年で約 40〜60 秒）。
// 回324-1（T-607 の新しい動きに合わせた）：①知らせだけの画面（予算会議・育成スピンを回したあと、ニュースの好調。`.screen[data-notice="hold"]`）は主ボタンを押さずに、
//   触らずに notice.holdSec（2.5秒）で自分で年の進行へ戻る。式は押さず（0タップ）、タイマーの代わりに Dopa.ui.notice.fire() を呼ぶ（本物のタイマーの回 __TIMER__ は、画面ごとに1回だけ本物の待ちで戻る
//   ことも見る）。budget の最少は 回す 1（止める形は 2）、train は 回す 1。news は不祥事など選ぶものだけが画面に来て 1（好調は年の進行の上の知らせ .y-flash[data-flash-hold]。式は act＋route で進めるので画面に来るが、押さずに戻す）。
//   ②年をまたいだ知らせ（.y-news）は年の進行を止めない（止まって始まらない。最初の1歩の待ちが max(歩み, noticeHold) 秒に延びるだけ）。「▶ 進める」（.y-pause）は押さない（押すと止まる）。year の1回の画面は知らせの有無にかかわらず 0 タップ。
//   本物のタイマーの知らせ（.y-flash）は、hold（好調）なら key が noticeHold・長さが timing.noticeHold 秒（動きを減らす設定でも縮めない）。
// 回404-1（T-620 の新しい動きに合わせた。D-072 (k2)(k3)）：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも知らせだけの画面。主ボタン（「決めて先へ」「結果へ」）は
//   残っているが押さない。最少は offer 1（おまかせ）、show 0、cut 1（「おまかせで削る」[data-auto]。1回の画面で必ず1タップ）。1つずつ削る道は tap-count の manual が通る。
//   全員が歌ったあとなのに知らせだけの画面にならなければ不合格（リールが回っているあいだは待つ。「結果へ」を押して通さない）。知らせの1行の字（本番は「結果へ進む」、ほかは「年の進行へ戻る」）と、
//   主ボタンが残っていて押せることも見る。
// 回409（T-701。M7）：企画書16.1 で育成スピンがなくなった。train の画面の最少（1）を消し、train の画面が出たら不合格にする。何も起きない年の最少は、上の回198 の数から train 3回ぶん少ない。
//   全画面は title を入れて16。2社・勇退のシードは、乱数の通り道が変わったので場面で探し直した（17・654・1091。勇退を選べる年に着き、3つで全画面に出会う。探し方は docs/qa/log.md の回409）。
// 回418（T-703。企画書16.2・16.6「声がけ会議が1回増える（おまかせは1タップ）」）：声がけ会議（booking）の最少は主ボタン 1。開いたときにおすすめが選ばれていなければ不合格。__WANT__ に booking を足した。
// 回562-1：曲順がはじめから調整ありの年（打診で呼んだ引退の歌手が大トリに立ち、約束の歌手が動く。T-705・T-712）の曲順は、最少が 2（調整費の2回押し。tap-count の回442 と同じ）。
//   調整がないときは 1 のまま（2回要れば不合格。あるのに1回で進んでも不合格）。D-100 のあとの通り道で min-play の 0社の seed 55（4年目）がこれを通るようになった。
// 回527（T-724）：毎年ちがう企画会議の値で、2社・勇退のシードを 16・34・46 に探し直した（「代わりを探す」を押す形でも勇退に着くもの。探し直しと確かめは node docs/qa/find-seeds.mjs）。
// 回562-1（T-739）：歌手選びを1年の4回に分けた値合わせで 16・34・46 は3年で終わるようになり、4・13・27 に探し直した（代わりを探す形でも勇退に着く）。
// 回418：声がけ会議で乱数の通り道が変わり、17・654・1091 は勇退を選べなくなった。2社・勇退のシードを 6・43・75 に探し直した（どれも勇退を選べる年に着き、3つで全画面に出会う）。
// 回448（T-707。指名の歌手とスポンサーの縛り）：6・43・75 は勇退に着かなくなった（式は合格のまま、勇退の確かめが空だった）。2社・勇退のシードを 125・172・225 に探し直し、
//   勇退に着かないシードは不合格にした。探し方：__SEEDS__ に 1〜200 などを入れ（__LIVE__ = 0）、勇退の年があり「出会わない」が空のシードを拾う（200シードで約2分半）。
// 回451（T-714。企画書15.6・16.7「確定の前に見込みを見せて2回押し」）：発表は、開いたときの view の announce.breaks（出演の要求が足りないまま確定すると降りる会社）があるときだけ、
//   最少が 2（2回押し）。ないときは 1 のまま（2回要れば不合格。あるのに1回で進んでも不合格）。声がけ会議・曲順の breaks は最少の道では出ないはずなので、緩めていない。
// __SPON__：スポンサー営業で選ぶ社数（0 が最少の操作。news の画面は、スポンサーを選ばないと出ない）。__RETIRE__：1 なら勇退を選べる年に「勇退する」を2回押す。
// 押すのは本物のボタン（click()）だけ。タイマーの代わりに出すのは year の advance（tick と同じ。ただし知らせを自分で消さない）と show の perform（tickShow と同じ）だけ。
// 回160（T-302 の検証）で直した：年をまたいだ知らせ（引退・デビュー）がある4月1日は year が止まって始まる（宿題 H-040 の (1)）ので、
// 知らせの箱（.y-news）が出ているあいだは、止まっていること（paused true・ticking false）と主ボタンが「▶ 進める」であることを見て、
// 主ボタンを click() して1タップと数える。知らせがない year は、止まっていたら不合格（タップを増やさない）。advance の前に ui.newYearNotice.clear() を呼ばない
// （知らせを自分で消すと、止めずに進めても気づかない）。year の1回の画面のタップは、知らせがあれば1・なければ0。知らせのある4月1日の1タップは、その年のタップ数に含める。
// Dopa.sim.decide は呼び出しを数え、遊んでいる間に1回でも呼ばれたら不合格（screens-cover.test.js が捕まえない間接の呼び方もここで捕まえる）。
// 1つの画面で押した数が最少（docs/api.md 4.1節）と違ったら不合格。何も起きない年（guest・news・cut・trouble がない年）の budget から result までの数と、画面ごとの数の並び（seq）も出す。
// 回246（T-506）：`node tools/gate.mjs --release` の rmin の段が、この式を10回（2社・勇退＝既定と normal、0社 seed 1〜150 を 50 ずつ＝既定と normal（__LIVE__ = 0）、本物のタイマー1年、止める形）回す。
//   EV7 の記録の書き方（H-047 (5)・H-053 (6)）：出力の「画面ごとのタップ数の分布」と「何も起きない年」を、待つ形（最少。その画面・その年に「止める」を押していない）と止める形（押した）に分けて出す。
//   result・sponsor・plan など「止める」のない画面は、__STOP__ = 1 の回でもいつも待つ形に出る（止める形の行には出ない）。止めると M4 のたびに1タップ増える（budget・train・offer・news の探し・本番のリール）ので、
//   最少の数（待つ形）と混ぜない。値を替えて回すときは、待つ形の行が前と同じ数であることを見る。
// 回506b（T-718・T-719。16.8）：出演交渉（booking）はスロットが回る。回っているあいだの主ボタンは「結果を全部見る」、打診（offer）は「返事を全部見る」（予算会議・代わり探しは「止める」のまま）。
//   組と組のあいだはリールも data-fx もないので、画面の目印（.screen.booking[data-spin="run"]・.screen.offer[data-mode="spin"]）で回っていると見る。__STOP__ = 0 は終わるまで待つ
//   （上限は view の spins と config.timing から足し合わせた秒数 ＋ 4.5 秒）、__STOP__ = 1 は押して飛ばす（booking・offer とも1回の画面で1タップ増える）。出演交渉の回ったリールは組の数（view の spins）と同じ。
//   最少のタップは booking 1（おすすめのまま「声をかけて回す」。結果は知らせだけの画面）・offer 1（「おまかせで残りを埋める」）。開いたときの選びは、行ごとの札（aria-pressed）が view の recommended.picks と同じことを見る。
// T-804（M8）：予算会議・打診などの画面はなくなり、いまの画面は title・year・show・result・ending（tools/gate.mjs の WANT_SCREENS）。上の経緯にある「止める」「代わりを探す」「好調」「2社・0社」の押し分けは、
//   当たる画面がないので何も起こさない（回の構成は D の総合テストの作り直しで直す。docs/qa/m8-removed.md の T-804 の節）。抽選の画面が足されたら、WANT_SCREENS と EXPECT を書き足す。
// T-807（回586。M8 の抽選の画面）：抽選の5つ（plan・sponsor・host・cast・stage）は、引き直さない最少が「引く」1＋「次へ」1 の 2。1年の押す回数は、引き直しなしで 11（勇退の年は結果が 2回押しで 12）。
//   画面に入ったときは引く前（data-stage="ready"）で、主ボタンが data-draw → data-next の順であることを見る（開いたときに引き終わっていたら不合格）。
//   なくなった企画会議・スポンサー営業の「おすすめが選ばれた状態」の検査（T-606）と、社数（SPON）の押し分けは外した。本番の目標を 10% に下げる足場もやめた
//   （T-806 で抽選が本番につながった）。勇退のシードは、引き直さずに勇退に着くものに探し直す（tools/gate.mjs の MIN_RETIRE_SEEDS）。
(async () => {
  // qa 回151：title の「はじめる」から終わりまで、最少の操作（docs/api.md 4.1節）で、本物のボタン（click()）だけを押す。
  // 主ボタンが押せるなら主ボタン。押せないときだけ、その理由を解く最少の1つ（plan：テーマ→司会、offer：おまかせ、cut：削り方）。
  // タイマーの代わりに出すのは year の advance（tick と同じ：知らせを消して advance → route）と show の perform（tickShow と同じ ui.run）だけ。Dopa.sim は使わない。
  const ui = Dopa.ui; const E = Dopa.engine; let ok = true; const lines = [];
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const scr = () => document.getElementById('app').getAttribute('data-screen');
  if (document.documentElement.getAttribute('data-preset') || innerWidth !== 390 || new URLSearchParams(location.search).get('screen') !== 'title') return 'skip';
  const fails = []; const fail = (m) => { ok = false; if (fails.length < 30) fails.push(m); };
  const SEEDS = __SEEDS__; const SPON = __SPON__; const RETIRE = __RETIRE__; const LIVE = __LIVE__; const STOP = __STOP__; const SEARCH = __SEARCH__; const TIMER = __TIMER__; let searchedN = 0, foundN = 0; let retired = 0, retire1 = 0; let breakConfirms = 0; let adjustConfirms = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (LIVE) ui.motion.live(true);
  // リールの演出の数（ui.motion.begin を包んで数える。ui.motion.log は 50 件までなので使わない）
  const runs = []; const origBegin = ui.motion.begin; ui.motion.begin = function () { const e = origBegin.apply(this, arguments); runs.push(e); return e; };
  let stopsPressed = 0, waited = 0; const waitMs = [];
  const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage']; // 抽選の画面（引く → 次へ）
  // T-809（回592）：歌手の8連は、ルーレット（約3.7秒）より長い（SR 以上のカットインが続くほど長い。中央 約8.5秒＝D-123）。待つ上限を cast だけ 25秒にする
  // （いちばん長い形＝8組とも昇格つきの SSR で約23秒。これを超えて止まらなければ不合格）
  // T-810（回595）：司会と演出のガチャも。司会の長い形は約3.9秒（機械＋大きな玉＋SSR のカットイン）、演出とゲストは約10.6秒（3枚とも昇格つきの SSR）。
  // 上限は司会 6秒・演出 13秒（上限に収まることは tests/flow/draw-play.test.js が見る）
  const MORE_MS = { cast: 20500, host: 1500, stage: 8500 };
  // 演出中の主ボタンの字（D-123：ルーレットは「止める」、1つだけは「すぐ見る」、何枚もは「全部開く」）。本番のリールは「止める」
  const PLAY_TEXT = { plan: '止める', sponsor: '止める', host: 'すぐ見る', cast: '全部開く', stage: '全部開く' };
  // 本物の秒数で回した抽選の演出の回数（__LIVE__ = 1 で動きを減らさない回だけ数が出る）
  const played = {};
  const YEAR_TAPS = 11; // 引き直しなしの1年の押す回数（企画書17.7）。勇退の年は結果が2回押しで 12
  const EXPECT = { plan: 2, sponsor: 2, host: 2, cast: 2, stage: 2, show: 0, result: 1, ending: 1 };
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
  const yearReps = []; const NEXT_MS = 76; let timerBad = 0; let noticeStill = 0; const flashEntries = [];
  const expMsF = (reduced) => { const t = Dopa.config.timing; return t.eventFlash * 1000 * (reduced && t.effectKeys.indexOf('eventFlash') >= 0 ? t.reducedMotion : 1); };
  const all = {}; const plain = []; // 何も起きない年のタップ数
  const visitHist = {}; const visitHistStop = {}; // 回246（T-506）：「待つ形（最少）」と「止める形」を分けて数える。止められない画面（result・sponsor・plan など）はいつも待つ形
  let taps = 0; let noticeYearsSeen = 0; const holdSeen = {}; const holdReal = {}; const holdRealMs = []; let laterStarts = 0, laterNotice = 0; const noticeYears = []; const quietYears = [];
  // 出演交渉を開いたときの選択（view の札の picked と、画面の aria-pressed の両方）が、行ごとにおすすめ（view の recommended.picks）と同じ（16.2・16.8）
  const bookingPre = (st) => {
    const v = E.view(st).booking; const rec = v.recommended.picks;
    return v.rows.every((r) => {
      const want = (rec[r.key] || []).slice().sort().join();
      const dom = $$('.screen.booking [data-row="' + r.key + '"] [data-singer][aria-pressed="true"]').map((n) => n.getAttribute('data-singer')).sort().join();
      return r.cards.filter((c) => c.picked).map((c) => c.singerId).sort().join() === want && dom === want;
    });
  };
  // 出演交渉・打診の返事を見せている途中（画面の目印。組と組のあいだはリールが止まっている）
  const midRoll = () => !!$('.screen.booking[data-spin="run"], .screen.offer[data-mode="spin"]');
  const rolling = () => ui.reel.spinning() || !!$('.screen[data-fx]') || midRoll();
  const SKIP_TEXT = { booking: '結果を全部見る', offer: '返事を全部見る' }; // ほかの画面は「止める」
  // 演出中の主ボタンか（抽選は data-stop。字は D-123。本番は字が「止める」）
  const stopButton = (b) => b.hasAttribute('data-stop') || b.textContent === '止める';
  // 出演交渉を全部回し終わるまでの秒数（config.timing から。動きを減らす設定の倍率を掛けない上限）
  const bookingSec = (st) => { const t = Dopa.config.timing; return (E.view(st).booking.spins || []).reduce((a, x) => a + t.bookingSpin + (x.reels[0] === x.reels[1] ? t.bookingReach : 0) + Math.max(t.bookingGap, t.eventFlash), 0); };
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
      // 画面ごとの最少のタップ：EXPECT のとおり（知らせだけの画面だけの訪問は 0）
      const want = (v) => v.holdOnly ? 0 : EXPECT[v.sc];
      const endVisit = () => {
        if (!visit) return;
        const sc = visit.sc;
        const key = sc + ':' + visit.taps; if (cur && !cur.closed) (cur.seq = cur.seq || []).push(sc + ':' + visit.taps); else if (sc === 'year' && visit.taps) lead.seq.push(sc + ':' + visit.taps);
        if (sc === 'year' && visit.taps !== 0) fail('seed ' + seed + ' year の1回の画面で ' + visit.taps + ' タップ（知らせの有無にかかわらず 0 のはず。T-607）');
        { const h = visit.stops ? visitHistStop : visitHist; h[key] = (h[key] || 0) + 1; }
        if (sc === 'cut') { if (visit.taps !== 1 || visit.cutClicks !== 1) fail('seed ' + seed + ' cut の1回の画面で ' + visit.taps + ' タップ（「おまかせで削る」' + visit.cutClicks + ' 回）。最少は「おまかせで削る」の 1（T-620。0以上に戻ったら自分で戻る）'); }
        else if (visit.retire) { /* 勇退の年は主ボタンのほかに「勇退する」を2回押す */ }
        else if (EXPECT[sc] !== undefined && visit.taps !== want(visit) + (sc === 'budget' ? 0 : visit.stops) + visit.searches) fail('seed ' + seed + ' ' + sc + ' の1回の画面で ' + visit.taps + ' タップ（最少 ' + (want(visit) + (sc === 'budget' ? 0 : visit.stops) + visit.searches) + '）');
        if (visit.searches > 1) fail('seed ' + seed + ' ' + sc + ' の1回の画面で「代わりを探す」を ' + visit.searches + ' 回押した（1回だけのはず）');
        if (visit.stops > 1) fail('seed ' + seed + ' ' + sc + ' の1回の画面で「止める」を ' + visit.stops + ' 回押した（回198。打診・予算会議は、1回の画面でリールが1回だけ回る）');
        visit = null;
      };
      let steps = 0;
      while (steps++ < 80000) {
        const sc = scr(); const st = ui.app.state;
        seen[sc] = 1; all[sc] = (all[sc] || 0) + 1;
        if (sc === 'title') break;
        if (sc !== st.phase) { fail('seed ' + seed + ' phase ' + st.phase + ' なのに画面 ' + sc); break; }
        if (sc === 'train') { fail('seed ' + seed + ' 育成スピンの画面 train が出た（16.1 でなくなった）'); break; }
        if (document.documentElement.scrollWidth > innerWidth + 1) fail('seed ' + seed + ' ' + sc + ' 横スクロール');
        if (DRAWS.indexOf(sc) >= 0 && (!visit || visit.sc !== sc) && !($('.screen[data-stage="ready"]') && $('[data-primary][data-draw]'))) fail('seed ' + seed + ' ' + sc + ' に入ったときが引く前でない');
        if (!visit || visit.sc !== sc) { endVisit(); visit = { sc, taps: 0, cutClicks: 0, stops: 0, searches: 0, notice: sc === 'year' && $('.y-news') ? 1 : 0, pre: { theme: !!$('[data-theme][aria-pressed="true"]'), host: !!$('[data-host][aria-pressed="true"]'), spon: $$('[data-sponsor][aria-pressed="true"]').length, booking: sc === 'booking' && bookingPre(st), breaks: sc === 'announce' && E.view(st).announce.breaks.length > 0, adjust: sc === 'order' && E.view(st).order.adjust.length > 0 } }; if (visit.pre.breaks) breakConfirms++; if (visit.pre.adjust) adjustConfirms++; }
        if (sc === 'year' && (!cur || cur.closed)) { cur = { taps: lead.taps, events: [], closed: false, y: st.year, notice: visit.notice || lead.notice, seq: lead.seq.slice() }; lead = { taps: 0, notice: 0, seq: [] }; } // T-804：年の始めは year の画面（予算会議の画面はなくなった。ここが budget のままだと、年の数え方と勇退の確かめが黙って空になる）
        const t0 = taps;
        const pbn = $('[data-primary]');
        const spinningNow = LIVE && pbn && (midRoll() || (stopButton(pbn) && rolling()));
        // 抽選の演出中なのに、主ボタンが演出を終わらせるボタンでない形（演出中に「引く」「次へ」が押せる）は不合格
        if (DRAWS.indexOf(sc) >= 0 && $('.screen[data-stage="playing"]') && !(pbn && pbn.hasAttribute('data-stop') && rolling())) { fail('seed ' + seed + ' ' + sc + ' 演出中の画面に、終わらせるボタンがない'); break; }
        if (spinningNow) {
          const fxn = document.querySelector('.screen').getAttribute('data-fx');
          if (!fxn && (!midRoll() || ui.reel.spinning())) fail('seed ' + seed + ' ' + sc + ' リールが回っているのに data-fx がない');
          const skipText = SKIP_TEXT[sc] || PLAY_TEXT[sc] || '止める';
          if (DRAWS.indexOf(sc) >= 0) played[sc] = (played[sc] || 0) + 1;
          if (pbn.textContent !== skipText) fail('seed ' + seed + ' ' + sc + ' 回っているあいだの主ボタンが「' + pbn.textContent + '」（「' + skipText + '」のはず）');
          const groups = sc === 'booking' ? (E.view(st).booking.spins || []).length : 1; // 回るリールの組の数
          if (STOP) { click(pbn, skipText); visit.stops++; stopsPressed++; if (cur) cur.stops = (cur.stops || 0) + 1; if (rolling()) fail('seed ' + seed + ' ' + sc + ' 「' + skipText + '」を押してもまだ回っている'); }
          else {
            const w0 = performance.now(); const lim = w0 + 4500 + (sc === 'booking' ? bookingSec(st) * 1000 : 0) + (MORE_MS[sc] || 0);
            while (rolling() && performance.now() < lim) await sleep(10);
            if (rolling()) { fail('seed ' + seed + ' ' + sc + ' リールが止まらない'); break; }
            waited += groups; waitMs.push(Math.round(performance.now() - w0));
          }
        } else if (sc !== 'year' && $('.screen[data-notice="hold"]')) {
          // 回324-1（T-607）：知らせだけの画面（予算会議を回したあと、ニュースの好調。view の notice.only）は押さない（0タップ）。
          // 触らずに notice.holdSec 秒で自分で年の進行へ戻る。式はタイマーの代わりに ui.notice.fire() を呼ぶ（タイマーが呼ぶのと同じ関数）。本物のタイマーの回（__TIMER__）は、画面ごとに1回だけ本物の待ちで戻ることを見る
          const root = $('.screen[data-notice="hold"]'); const nt = ui.notice.state(); const nv = ui.notice.of();
          if (!nv || !nv.only || !nt || nt.phase !== st.phase) fail('seed ' + seed + ' ' + sc + ' data-notice="hold" なのに ui.notice が待っていない');
          if (!$('[data-notice-hint]')) fail('seed ' + seed + ' ' + sc + ' 知らせだけの画面に [data-notice-hint] がない');
          if (nt && Number(root.getAttribute('data-notice-ms')) !== nt.ms) fail('seed ' + seed + ' ' + sc + ' data-notice-ms が ui.notice.state().ms と違う');
          if (nt && nt.ms !== Dopa.config.timing.noticeHold * 1000) fail('seed ' + seed + ' ' + sc + ' 待ちが noticeHold と違う ' + nt.ms);
          if (nt && nt.ticking !== ui.motion.active()) fail('seed ' + seed + ' ' + sc + ' タイマーの有無が演出を動かすかと合わない（ticking ' + nt.ticking + '・active ' + ui.motion.active() + '）');
          holdSeen[sc] = (holdSeen[sc] || 0) + 1; if (sc === 'news' && visit.taps === 0) visit.holdOnly = 1;
          { // 回404-1（T-620）：1行の字と、残っている主ボタン
            const ht = $('[data-notice-hint]'); const want = sc === 'show' ? '結果へ進む' : sc === 'booking' ? '先へ進む' : '年の進行へ戻る'; // booking：残りが0を割ればケチ進行へ進むので「先へ」
            if (ht && ht.textContent.indexOf(want) < 0) fail('seed ' + seed + ' ' + sc + ' 知らせの1行が「' + ht.textContent + '」（「' + want + '」のはず）');
            const pm = $('[data-primary]');
            if (!pm || pm.disabled) fail('seed ' + seed + ' ' + sc + ' 知らせだけの画面に押せる主ボタンがない');
          }
          const ph0 = st.phase;
          if (TIMER && nt && nt.ticking && !holdReal[sc]) {
            holdReal[sc] = 1; const w0 = performance.now(); const lim = w0 + nt.ms + 2500;
            while (ui.app.state && ui.app.state.phase === ph0 && ui.notice.state() && performance.now() < lim) await sleep(10);
            const w = performance.now() - w0; holdRealMs.push(sc + ' ' + Math.round(w) + 'ms');
            if (ui.app.state && ui.app.state.phase === ph0 && ui.notice.state()) fail('seed ' + seed + ' ' + sc + ' 触らずに ' + Math.round(w) + 'ms 待っても年の進行へ戻らない（予定 ' + nt.ms + 'ms）');
            else if (w < nt.ms - 50 || w > nt.ms + 400) fail('seed ' + seed + ' ' + sc + ' 触らずに戻るまで ' + Math.round(w) + 'ms（予定 ' + nt.ms + 'ms）');
          } else if (!ui.notice.fire()) fail('seed ' + seed + ' ' + sc + ' ui.notice.fire() が戻していない');
          if (ui.app.state && ui.app.state.phase === ph0 && scr() === ph0 && $('.screen[data-notice="hold"]')) fail('seed ' + seed + ' ' + sc + ' 知らせだけの画面から戻らない');
        } else if (sc === 'year') {
          const box = $('.y-news'); const ys = ui.yearRun.state();
          if (st.day === 0 && st.year > 1 && (!visit.counted)) { visit.counted = 1; laterStarts++; if (box) laterNotice++; } // 2年目以降の4月1日と、そのうち知らせのある回数
          // 回324-1（T-607）：年をまたいだ知らせ（.y-news）は年の進行を止めない。止まって始まらず（paused false・ticking true・主ボタンは「■ 止める」）、最初の1歩の待ちだけが
          // max(その歩み, noticeHold) 秒に延びる。式は押さない（押すと止まる）。知らせは最初の1歩（tick）で消える
          let preWait = 0; // 知らせのある4月1日で先に待った ms（待ちの合計に入れる）
          if (box) {
            if (!ui.newYearNotice.get()) fail('seed ' + seed + ' 知らせの箱があるのに ui.newYearNotice.get() が null');
            if (ys.paused || !ys.ticking) fail('seed ' + seed + ' 知らせが出ているのに年の進行が止まっている（paused ' + ys.paused + '・ticking ' + ys.ticking + '）');
            const pb = $('.y-pause');
            if (!pb || pb.textContent !== '■ 止める') fail('seed ' + seed + ' 知らせが出ているときの主ボタンが「' + (pb && pb.textContent) + '」（「■ 止める」のはず）');
            if (TIMER && st.year <= TIMER) { // 回206→回324-1：知らせのある4月1日は、最初の1歩を max(歩み, noticeHold) 秒待つ。1.2秒では state が変わらず、知らせの箱も残る
              const j0 = JSON.stringify(ui.app.state); const n0 = advLog.length; await sleep(1200);
              if (JSON.stringify(ui.app.state) !== j0 || advLog.length !== n0 || $('.y-flash') || ui.yearRun.state().flash || scr() !== 'year' || !$('.y-news')) fail('seed ' + seed + ' ' + st.year + '年目 知らせのある4月1日が1.2秒で進んだ・知らせが消えた');
              noticeStill++; preWait = 1200;
            }
            noticeYearsSeen++;
          } else {
            if (ys.paused) fail('seed ' + seed + ' 知らせがないのに year が止まっている（タップが増える）');
            if (!ys.ticking) fail('seed ' + seed + ' 知らせがない year でタイマーが動いていない（' + E.view(st).date.label + '・' + (st.year) + '年目・paused ' + ys.paused + '・ticking ' + ys.ticking + '）');
          }
          {
            if (TIMER && st.year <= TIMER) {
              // 回206：本物のタイマーに任せる。画面の根が year でなくなるまで待つ（知らせのあいだは画面 year のまま phase だけ進んでいる）
              const a0 = advLog.length; const r0 = runs.length; const t0w = performance.now() - preWait; const lim = t0w + 150000;
              while (scr() === 'year' && performance.now() < lim) {
                if (ui.pace.paused()) { fail('seed ' + seed + ' 本物のタイマーで待つあいだに year が止まった'); break; }
                await sleep(5);
              }
              const waitedMs = performance.now() - t0w;
              if (scr() === 'year') { fail('seed ' + seed + ' ' + st.year + '年目 year が ' + Math.round(waitedMs) + 'ms たっても終わらない'); break; }
              const adv = advLog.slice(a0); const fls = runs.slice(r0).filter((e) => e.name.indexOf('flash:') === 0);
              const stepMs = adv.reduce((a, x, i) => a + Math.max(Dopa.config.timing[x.pk], i === 0 && box ? Dopa.config.timing.noticeHold : 0) * 1000, 0); const flMs = fls.reduce((a, e) => a + e.ms, 0);
              const openedN = adv.reduce((a, x) => a + x.opened, 0);
              // T-610 の再検証（qa）：見たいのは「歩みと知らせのタイマーが予定どおりか」なので、ずれは最後の知らせを終えた時刻（ui.motion の endedAt。そのあと ui.route が次の画面を組む）までで測る。
              // 次の画面の組み立て（開くのが初めての画面は数十ms）は分けて測り、NEXT_MS（前の測り方でいちばん厳しかった許し 60＋8×2）を超えたら不合格
              const lastEnd = fls.length ? fls[fls.length - 1].endedAt : null;
              const timerMs = lastEnd === null ? waitedMs : lastEnd - t0w;
              const nextMs = waitedMs - timerMs;
              const slack = timerMs - (stepMs + flMs);
              yearReps.push({ seed, year: st.year, advances: adv.length, flashes: fls.length, opened: openedN, flashMsSum: flMs, stepMsSum: stepMs, waitedMs: Math.round(waitedMs), slack: Math.round(slack), nextMs: Math.round(nextMs), nextScreen: scr(), reduced: fls.length ? fls[0].reduced : ui.motion.reduced() });
              if (fls.length !== openedN) { fail('seed ' + seed + ' ' + st.year + '年目 知らせ ' + fls.length + ' 回と eventOpened を出した advance ' + openedN + ' 回が合わない'); timerBad++; }
              if (slack < -30 || slack > 60 + 8 * (adv.length + fls.length)) { fail('seed ' + seed + ' ' + st.year + '年目 待ち ' + Math.round(waitedMs) + 'ms が 予定（歩み ' + Math.round(stepMs) + ' ＋ 知らせ ' + Math.round(flMs) + '）と ' + Math.round(slack) + 'ms ずれる'); timerBad++; }
              if (nextMs > NEXT_MS) { fail('seed ' + seed + ' ' + st.year + '年目 知らせのあと、次の画面（' + scr() + '）が出るまで ' + Math.round(nextMs) + 'ms（許し ' + NEXT_MS + 'ms）'); timerBad++; }
              fls.forEach((e) => { flashEntries.push(e); const len = e.endedAt - e.startedAt; const reduced = ui.motion.reduced();
                const want = e.key === 'noticeHold' ? Dopa.config.timing.noticeHold * 1000 : expMsF(reduced); // 知らせだけの知らせ（好調。hold）は noticeHold 秒。動きを減らす設定でも縮めない
                if (e.skipped || (e.key !== 'eventFlash' && e.key !== 'noticeHold') || Math.abs(e.ms - want) > 1e-6 || len < e.ms - 1 || len > e.ms + 150) { fail('seed ' + seed + ' ' + st.year + '年目 知らせの記録が合わない ' + JSON.stringify({ name: e.name, key: e.key, ms: e.ms, skipped: e.skipped, len: Math.round(len) })); timerBad++; } });
              if (scr() !== ui.app.state.phase) { fail('seed ' + seed + ' 知らせのあと画面 ' + scr() + ' と phase ' + ui.app.state.phase + ' が違う'); break; }
              continue; // 次の画面から（year の1回の画面は、知らせの有無にかかわらず0タップ）
            }
            ui.newYearNotice.clear(); // tick と同じ：年をまたいだ知らせは最初の1歩で消す（T-607）
            ui.act(E.actions(st)[0]); ui.route();
          }
        } else if (sc === 'show') {
          const v = E.view(ui.app.state).show;
          if (!v.done) ui.run(ui.findAction('perform'));
          else { // 回404-1（T-620）：全員のあとは知らせだけの画面（上の分岐が拾う）。ここに来るのは最後の組のリールが回っている間だけ。待つ（タップに数えない）
            const w0 = performance.now(); const lim = w0 + 4500;
            while ((ui.reel.spinning() || document.querySelector('.screen[data-fx]')) && performance.now() < lim) await sleep(10);
            if (scr() === 'show' && !$('.screen[data-notice="hold"]')) { fail('seed ' + seed + ' 本番の全員のあとなのに知らせだけの画面（data-notice="hold"）にならない'); break; }
          }
        } else if (sc === 'result' && RETIRE && $('.rs-retire')) {
          click($('.rs-retire'), '勇退する（1回目）'); retire1++;
          if (scr() !== 'result' || ui.app.state.phase !== 'result') fail('seed ' + seed + ' 勇退が1回押しで進んだ');
          else { click($('.rs-retire'), '勇退する（2回目）'); if (scr() !== 'ending' || E.view(ui.app.state).ending.reason === undefined) fail('seed ' + seed + ' 2回目で ending でない'); retired++; }
          visit.retire = true; if (cur) cur.closed = true;
        } else {
          const p = $('[data-primary]');
          if (sc === 'news' && SEARCH && $('[data-search]')) { click($('[data-search]'), '代わりを探す'); visit.searches++; searchedN++; if (!ui.reel.spinning() && LIVE) fail('seed ' + seed + ' 探したのにリールが回っていない'); const ev = (ui.app.events || []).filter((e) => e.type === 'sponsorSearched').pop(); if (ev && ev.found) foundN++; }
          else if (p && !p.disabled) {
            if (DRAWS.indexOf(sc) >= 0 && !(visit.taps === 0 ? p.hasAttribute('data-draw') : p.hasAttribute('data-next'))) fail('seed ' + seed + ' ' + sc + ' の ' + (visit.taps + 1) + ' 回目の主ボタンが「' + p.textContent + '」');
            // 打診の最少は「おまかせで残りを埋める」1（何も選ばずに開く。主ボタンに data-auto が付く）
            if (sc === 'offer' && !p.hasAttribute('data-auto')) fail('seed ' + seed + ' offer の主ボタンが「おまかせ」でない（' + p.textContent + '）');
            click(p, sc);
          }
          else if (sc === 'offer') click($('[data-auto]'), 'おまかせ');
          else if (sc === 'cut') { click($('[data-auto]'), 'おまかせで削る'); visit.cutClicks++; }
          else { fail('seed ' + seed + ' ' + sc + ' で主ボタンが押せない'); break; }
        }
        const d = taps - t0;
        visit.taps += d;
        if ((!cur || cur.closed) && sc === 'year') { lead.taps += d; if (visit.notice) lead.notice = 1; } // 予算会議の前の year（知らせのある4月1日の1タップ）は、次の cur に入れる
        if (cur) {
          cur.taps += d;
          if (['guest', 'news', 'cut', 'trouble'].indexOf(sc) >= 0 && cur.events.indexOf(sc) < 0) cur.events.push(sc);
          if (sc === 'result' && d > 0) { // 結果の主ボタンを押した（年の終わり）
            if (cur.taps !== YEAR_TAPS + (visit.retire ? 1 : 0)) fail('seed ' + seed + ' ' + cur.y + '年目の押す回数が ' + cur.taps + '（' + (YEAR_TAPS + (visit.retire ? 1 : 0)) + ' のはず）');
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
    // T-804：年が1つも数えられなければ不合格（画面が変わると「1期＝最少のタップ」と勇退の確かめが黙って空になる）
    if (years === 0) fail('seed ' + seed + ' 年が1つも数えられていない（年の始めの画面の見分け方を直す）');
    // 回448：勇退の回は、どのシードも勇退に着く（着かなくなると「勇退する」の確かめが黙って空になる。回418 からの 6・43・75 が T-707 でそうなった）
    if (RETIRE && !yearTaps.some((a) => String(a[1]).indexOf('勇退') === 0)) fail('seed ' + seed + ' 勇退を選べる年に着かなかった（シードを探し直す）');
    lines.push('seed ' + seed + ' ' + (ended ? 'title' : 'NG') + ' ' + years + '年 画面' + Object.keys(seen).length + ' [' + yearTaps.map((a) => a[0] + (a[1] ? '(' + a[1] + ')' : '')).join(',') + '] 出会わない:' + __WANT__.filter((s) => !seen[s]).join(','));
  }
  ui.startSeed = null;
  const simPlay = simCalls;
  E.apply = origApply; const reelRunsAll = runs.filter((e) => e.name.indexOf('flash:') !== 0); const reelRuns = reelRunsAll.length; const reelSkipped = reelRunsAll.filter((e) => e.skipped).length; ui.motion.begin = origBegin;
  if (LIVE && STOP ? stopsPressed !== reelRuns : waited !== reelRuns) fail('回ったリール ' + reelRuns + ' 回と、待った ' + waited + '・止めた ' + stopsPressed + ' が合わない');
  if (LIVE && !STOP && reelSkipped) fail('待ったのに skipped の記録がある ' + reelSkipped);
  if (LIVE) ui.motion.live(false);
  // 対照：見本の作り方（ui.drive）は Dopa.sim.decide を呼ぶので、数えている仕掛けが生きていれば増える
  ui.newGame(1); ui.drive((v, st) => st.phase === 'show'); const simPreset = simCalls - simPlay; ui.show('title'); ui.app.state = null;
  Dopa.sim.decide = origDecide;
  if (simPlay !== 0) fail('遊ぶ道から Dopa.sim.decide が ' + simPlay + ' 回呼ばれた');
  if (simPreset < 1) fail('対照：見本の作り方で Dopa.sim.decide が数えられない（仕掛けが効いていない）');
  const missing = __WANT__.filter((s) => !all[s]);
  // 回246（T-506）：何も起きない年のタップ数の分布を、待つ形（その年に「止める」を押していない）と止める形（1回でも押した）に分けて出す（EV7。止めると M4 のたびにタップが増える）
  const plainDist = (list) => { const set = {}; const no = {}; const yes = {}; list.forEach((p) => { set[p.taps] = (set[p.taps] || 0) + 1; const t = p.notice ? yes : no; t[p.taps] = (t[p.taps] || 0) + 1; }); return list.length + ' 回 タップ数の分布 ' + JSON.stringify(set) + '（知らせなし ' + JSON.stringify(no) + '・知らせあり ' + JSON.stringify(yes) + '）'; };
  const plainWait = plain.filter((p) => !p.stops); const plainStop = plain.filter((p) => p.stops);
  const sumLine = (LIVE ? '抽選の演出を見た回数 ' + JSON.stringify(played) + '\n' : '') + (LIVE ? 'リール（live）：回った ' + reelRuns + ' 回・待った ' + waited + '・「止める」を押した ' + stopsPressed + '・skipped ' + reelSkipped + '・待った実際の ms の最小〜最大 ' + (waitMs.length ? Math.min.apply(null, waitMs) + '〜' + Math.max.apply(null, waitMs) : '-') + '\n' : '') + (RETIRE ? '勇退：1回押しで止まった ' + retire1 + '・2回押しで ending ' + retired + '\n' : '') + '縛りを破る発表（2回押し） ' + breakConfirms + ' | 調整ありの曲順（2回押し） ' + adjustConfirms + '\n' + 'Dopa.sim.decide の呼び出し：遊んでいる間 ' + simPlay + '（対照の見本の作り方 ' + simPreset + '）\n全体 通った画面 ' + Object.keys(all).length + '／' + __WANT__.length + (missing.length ? '（出会わない ' + missing.join(',') + '）' : '') + ' | 何も起きない年 ' + plain.length + ' 回のうち 待つ形（最少）' + plainDist(plainWait) + '／止める形 ' + plainDist(plainStop) + ' | 年をまたぐ知らせのある年の始め（押さずに進めた。0タップ） ' + noticeYearsSeen + ' | 知らせだけの画面（押さずに戻した。0タップ） ' + JSON.stringify(holdSeen) + (holdRealMs.length ? '（本物の待ちで戻った ' + holdRealMs.join('・') + '）' : '') + ' | 2年目以降の4月1日 ' + laterStarts + ' 回のうち知らせあり ' + laterNotice + ' | 例 ' + JSON.stringify(plain.slice(0, 2));
  if (errs.length) fail('例外・console.error ' + errs.length + ' 件 ' + errs[0]);
  try { if (localStorage.length) fail('保存しない URL なのに localStorage に書いた'); } catch (x) { /* 使えない */ }
  const histOf = (h) => Object.keys(h).sort().map((k) => k + '×' + h[k]).join(' ');
  return { ok, text: (ok ? 'ok' : 'NG') + '\n' + lines.join('\n') + '\n' + sumLine + '\n画面ごとのタップ数の分布・待つ形（最少。画面:1回の画面のタップ×回数。止められない画面はいつもここ） ' + histOf(visitHist) + '\n画面ごとのタップ数の分布・止める形（「止める」を押した画面。待つ形より1タップ増える） ' + (histOf(visitHistStop) || 'なし（この回は「止める」を押していない）') + (SEARCH ? '\n代わり探し：探した ' + searchedN + ' 回・見つかった ' + foundN + ' 回' : '') + (TIMER ? '\n本物のタイマーの year（' + yearReps.length + ' 年分。設定 ' + (ui.motion.reduced() ? 'reduce' : 'normal') + '・知らせ1回の ms ' + expMsF(ui.motion.reduced()) + '）：知らせ合計 ' + yearReps.reduce((a, x) => a + x.flashes, 0) + ' 回（eventOpened ' + yearReps.reduce((a, x) => a + x.opened, 0) + '・うち好調の hold（key noticeHold） ' + flashEntries.filter((e) => e.key === 'noticeHold').length + '）・待ちの合計 ' + yearReps.reduce((a, x) => a + x.waitedMs, 0) + 'ms ＝ 歩み ' + Math.round(yearReps.reduce((a, x) => a + x.stepMsSum, 0)) + ' ＋ 知らせ ' + Math.round(yearReps.reduce((a, x) => a + x.flashMsSum, 0)) + '（知らせの回数 × ms）＋ ずれ ' + yearReps.reduce((a, x) => a + x.slack, 0) + 'ms ＋ 次の画面の組み立て ' + yearReps.reduce((a, x) => a + x.nextMs, 0) + 'ms（最大 ' + yearReps.reduce((a, x) => Math.max(a, x.nextMs), 0) + 'ms・許し ' + NEXT_MS + 'ms）・知らせのある4月1日が止まって始まった ' + noticeStill + ' 回・不合格 ' + timerBad + '\n' + yearReps.map((x) => 'seed ' + x.seed + ' ' + x.year + '年目 歩み' + x.advances + '・知らせ' + x.flashes + '（開いた ' + x.opened + '）・歩み ' + Math.round(x.stepMsSum) + '＋知らせ ' + Math.round(x.flashMsSum) + '＝' + Math.round(x.stepMsSum + x.flashMsSum) + 'ms・実際 ' + x.waitedMs + 'ms・ずれ ' + x.slack + 'ms・次の画面 ' + x.nextScreen + ' ' + x.nextMs + 'ms').join('\n') : '') + (fails.length ? '\n' + fails.join('\n') : '') };
})()
