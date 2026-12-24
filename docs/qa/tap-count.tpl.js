// docs/qa/tap-count.tpl.js（qa 回303。T-601。企画書15.3・PO の判断 (1)・D-064〜D-066）
// プレイヤーが1年に押すタップの数を、決まった通し方で数える式。M6 の前と後で同じ範囲・同じ数え方で比べる（T-616）。
// 判定する道具ではなく、数える道具：押すはずのボタンが見つからない・押せないときだけ NG で止まる（黙って0や別のボタンにしない）。
//
// 使い方（式のひな形。__MODE__・__SEEDS__・__YEARS__・__LIVE__ を sed で替えて scratchpad に置き、shot の --eval に渡す）：
//   node tools/build.mjs
//   sed -e "s/__MODE__/manual/" -e "s/__SEEDS__/[1,2,3]/" -e "s/__YEARS__/3/" -e "s/__LIVE__/0/" docs/qa/tap-count.tpl.js > $SCRATCH/tap.js
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --out $SCRATCH/shots --eval $SCRATCH/tap.js
//   最後の行は決まった形：  タップ: <mode> 1年あたり 平均 xx.x（n 年）
//   seed の範囲は __SEEDS__ に配列で書く（既定の範囲は 1〜30。もう1つは 1〜100：
//     SEEDS=$(node -e 'console.log(JSON.stringify(Array.from({length:30},(_,i)=>i+1)))')  のように作る）。M6 の前と後で同じ範囲にする。
//   shot の --eval は1回 300 秒までなので、100 シードは 25 シードずつなど分けて回して、行ごとの数を足し合わせる（出力に seed ごとの年ごとのタップ数がある。
//   足し合わせるときは、同じ分け方で前と後を回す）。
// __MODE__：
//   auto            おまかせの通し方：docs/qa/min-play.tpl.js の最少の操作と同じ決まり。主ボタンが押せるなら主ボタン、押せないときだけ理由を解く最少の1つ
//                   （plan：テーマ→司会、offer：おまかせで残りを埋める、cut：「おまかせで削る」（T-620・D-072 (k3)。ボタンのない前の版は削り方を1つ））。
//                   スポンサーは開いたときのおすすめのまま（D-072 (k1)）。
//   manual          手で決める通し方（PO の判断 (1)。D-065）：各イベントで Dopa.sim.decide(state, 'balanced') が出す選択を、おまかせのボタン（[data-auto]）を使わずに、
//                   本物のボタン（click()）の最少のタップで画面に出す。出したあと、画面の state が decide の操作を apply した state と同じことを確かめる
//                   （違えば NG。別のボタンを押したり、1つ足りなかったりしたときに黙って数えない）。
//   manual-popular  参考。manual と同じで AI が 'popular'。
// __YEARS__：各プレイの何年目まで数えるか（3。3年目の前に終われば＝更迭ならそこまで）。
// __LIVE__：0 はリールを動かさず止まった絵にする（すぐ終わる。数は同じ）。1 はリールを本物の秒数で回し、止まるのを待つ（待つのはタップに数えない）。
//
// ---- 何を1タップと数えるか（M6 の前と後で変えない。変えるなら PO に上げる。docs/qa/log.md の「M6 の前の基準」に同じ表がある）----
//   M7 で変えたところ（PO の判断 (b14)・D-074。回409）：企画書16.1 で育成スピンがなくなったので、表の train の行と、知らせだけの画面の「育成スピンを回したあと」を消した。ほかの行は変えていない。
//   前の版（育成スピンのある dist）を同じ式で数えるときは、その版の AI の spinTrain を「一覧で歌手を選ぶ1（選んでいる歌手と違うときだけ）＋回す1」で出す（下の gesture の spinTrain。回したあとの知らせは0タップ）。
//   M7 で足したところ（PO の判断 (b14)・D-074・D-075。回418。企画書16.2・16.6「声がけ会議が1回増える（おまかせは1タップ）」）：表に booking の行と「M7 で足した止まる画面は押した数で数える」の行を足した。
//     ほかの行は変えていない。目標（M6 の前の基準から手で決める3割・おまかせ4割）も変えない。前の版（声がけ会議のない dist）を数えるときは booking の画面が出ないので、この行は使われない。
//   回442（T-712）：曲順がはじめから調整ありの年は、手で決める通し方でも「決めて先へ」が2回押しになる（上の決まりのとおり2タップ）。式が2回目を押すようにした。表は変えていない。
//   数える：本物のボタンを click() した1回が1タップ。2回押し（data-confirm）は2タップ。
//   | 画面 | 操作 | タップ |
//   | budget | 「回す」1。回したあとは知らせだけの画面（0。下の注） | 1 |
//   | plan | テーマを選ぶ（いまの選びと違うときだけ）1、司会を選ぶ（同）1、「決めて先へ」1 | 最少3（おすすめが選ばれた状態で開くようになれば、AI が選び直すぶんだけ増え、なければ1） |
//   | sponsor | 社ごとに選ぶ1（選び外しも1）、「決めて先へ」1 | 1 ＋ 社の数 |
//   | news | 「代わりのスポンサーを探す」1（押すとき）、「決めて先へ」1。好調は知らせだけの画面（0。下の注） | 0〜2 |
//   | offer | 歌手の行を開く1、提示を変える1（相場どおりなら0）、「この条件で打診する」1。1人の打診＝2（相場どおり）。おまかせは「おまかせで残りを埋める」1。そろったあとは知らせだけの画面（0。下の注） | 1人 2（おまかせは 1） |
//   | booking | おまかせ：開いたときのおすすめのまま、主ボタン1。手で決める：AI（manual は balanced）の声がけを、開いたときの選択から変えた枠ごとに「枠を押す1＋歌手を押す1」（空ける枠は「枠を押す1＋空ける1」。歌手がほかの枠へ移って空いた枠は押さない）、「決めて先へ」1。2回押し（data-confirm）は2 | おまかせ 1（手で決めるは 1 ＋ 2 × 押した枠） |
//   | stage | 演出ごとに選ぶ1（選び外しも1）、「決めて先へ」1 | 1 ＋ 演出の数 |
//   | guest | 「呼ぶ」1、または「見送る」1（どちらも1タップで閉じる） | 1 |
//   | cut | 削り方を1つずつ選ぶ1（手で決める）、または「おまかせで削る 1」（おまかせ。D-072 (k3)）。0以上に戻ったら知らせだけの画面（0。下の注） | 削った数（おまかせは 1） |
//   | announce | 入れ替え1回＝2人を選ぶ2、「決めて先へ」1 | 1 ＋ 2 × 入れ替えの数 |
//   | trouble | 代役の候補を選ぶ1、または「枠を詰める」1 | 1 |
//   | order | ▲▼で隣と入れ替える1回が1タップ（離れた2つの入れ替えも隣どうしの積み重ね）。manual は、AI の swap の列を最後まで進めた並びになる最少のタップ（後ろの歌手から順に ▲ で上げる＝今の並びと目指す並びの逆転の数）。「決めて先へ」1 | 1 ＋ 入れ替えのぶん |
//   | show | 全員が歌ったあとは知らせだけの画面（0。下の注。主ボタン「結果へ」は残るが押さない） | 0 |
//   | result | 「次の年へ」か「結果カードへ」1 | 1 |
//   | year | 年をまたいだ知らせは年の進行を止めないので押すものがない（「▶ 進める」は押さない。押すと止まる） | 0 |
//   | M7 で足した止まる画面 | 声がけ会議・取り消しや調整の2回押し・引退の歌手の提示・謹慎の降板の画面など、M7 で足した止まる画面は**押した数で数える**（D-075） | 押した数 |
//   手で決める通し方では、声がけ会議を閉じたときの声がけ（枠と歌手）が AI（manual は balanced）の声がけと同じことを道具が確かめる（違えば NG で止まる。D-075）。出力の「声がけ会議」の行に数を出す。
//   知らせだけの画面（回324-1・404-1。T-607・T-620。D-065・D-072 (k2)）は 0 タップと数える：予算会議を回したあと、ニュースの好調、打診のそろったあと、本番の全員のあと、ケチ進行で0以上に戻ったあと
//     （view の notice.only。画面の目印 `.screen[data-notice="hold"]`・`data-notice-ms`・`[data-notice-hint]`）は、触らずに notice.holdSec（2.5秒）で自分で先へ進み、画面を押せばすぐ進む。
//     式は押さず、タイマーの代わりに `Dopa.ui.notice.fire()`（タイマーが呼ぶのと同じ関数）を呼ぶ（LIVE のときも待たない）。画面に目印がなければ、いままでどおり主ボタンを押して数える（押したら数える）。
//     数え方の意味（判断の場面の数え方）は変えていない。前の版（147cb80・e138709 の dist。知らせだけでない画面を主ボタンで押して進んでいた）と後は、この式で数えた同じ範囲の数で比べる。
//     前の版の見分け：Dopa.ui.notice がない（T-607 より前）／ui.notice.phases に offer がない（T-620 より前）。phases にある画面で notice があるのに目印がないときは NG（黙って主ボタンを数えない）。
//   おまかせの通し方のスポンサー（PO の判断 (k1)。D-072。回326）：開いたときに選ばれているおすすめの会社をそのまま使う（主ボタン1タップ。外して0社にしない）。M6 の前の基準の「0社」は
//     その時の画面で主ボタンを押した結果で、決まりではない。式は変えていない（主ボタンが押せるなら主ボタンを押す決まりのまま）。数え方の表は変えていない。
//   数えない：title の「はじめる」・リールの待ち（回している間・止まるまで）・試聴・くわしく見る・「止める」「早送り」（押さない）・
//   年の進行の advance と本番の perform（式がタイマーの代わりに出す。tick と同じ）・画面の描き直し。
//   年への割り当て：押した時点の state.year の年に入れる（知らせのある4月1日の「▶ 進める」は、その新しい年の最初のタップ）。
//   3年目の結果の「次の年へ」までを数える（4年目の4月1日の知らせは数えない）。更迭で終わった年も、結果の「結果カードへ」まで数える。
//
// ---- 式が頼る画面の目印（画面のタスクが壊さない。変えるなら qa に知らせる。6U1）----
//   共通        #app の data-screen（いまの画面名）、[data-primary]（主ボタン。押せるのは disabled でないとき）、.y-news（年をまたいだ知らせの箱）、.y-pause（年の進行の止める・進める。知らせがあっても進行中は「■ 止める」）、
//               .screen[data-notice="hold"]（知らせだけの画面）・Dopa.ui.notice.fire()（その待ちを終える）
//   plan        [data-theme="<id>"]、[data-host="<id>"]
//   train       （前の版を数えるときだけ。16.1 で画面はない）.tr-row[data-singer="<id>"]（aria-pressed で選んでいるか）、主ボタン
//   sponsor     [data-sponsor="<id>"]
//   news        [data-search]
//   offer       .of-row[data-singer="<id>"]（一覧の行。開くとシート）、.of-feebtn[data-fee="<key>"]、シートの主ボタン（data-primary）、[data-auto]（おまかせ）
//   cut（T-620） [data-auto]（おまかせで削る。.ct-auto）
//   booking（T-709） [data-slot="<key>"]（6つの枠のボタン。key は config.booking.slots。押すとその枠を選ぶ。選んでいる枠をもう一度押しても選んだまま）、
//               .bk-row[data-singer="<id>"]（枠を押したあとに押せる歌手の行。1回押すと pickBooking まで済む。確かめの2段目を置かない）、[data-clear-slot]（選んでいる枠を空ける。1回）、
//               主ボタン [data-primary]「決めて先へ」（開いたときも、歌手を選んだ・空けたあとも、そのまま押せる）
//   stage       [data-stage="<id>"]
//   guest       [data-invite]、主ボタン（見送る）
//   cut         [data-cut="<id>"]
//   announce    .an-row[data-singer="<id>"]（朱組・銀組のどちらの行も）
//   trouble     .tb-cand[data-singer="<id>"]、主ボタン（枠を詰める）
//   order       [data-swap="<a>:<b>"]（▲は (i-1):i、▼は i:(i+1)）
//   result      主ボタン
// Dopa.sim.decide を呼ぶのは manual 系の「何を出すか」を決めるときだけ（遊ぶ道ではない。UI は呼ばない）。
(async () => {
  const ui = Dopa.ui; const E = Dopa.engine;
  const MODE = '__MODE__'; const SEEDS = __SEEDS__; const YEARS = __YEARS__; const LIVE = __LIVE__;
  const $ = (s) => document.querySelector(s);
  const scr = () => document.getElementById('app').getAttribute('data-screen');
  if (document.documentElement.getAttribute('data-preset') || innerWidth !== 390 || new URLSearchParams(location.search).get('screen') !== 'title') return 'skip';
  if (['auto', 'manual', 'manual-popular'].indexOf(MODE) < 0) return { ok: false, text: 'NG\n__MODE__ は auto・manual・manual-popular のどれか（' + MODE + '）' };
  const POLICY = MODE === 'manual-popular' ? 'popular' : 'balanced';
  // 前の版（T-607 より前の dist。Dopa.ui.notice がない）でも同じ式で数えられるようにする：知らせだけの画面は主ボタンで戻し（1タップ）、知らせのある4月1日は止まって始まるので「▶ 進める」を押す（1タップ）。
  // 新しい版（Dopa.ui.notice がある）は上の表のとおり厳しく見る（止まって始まったら NG）。出力の「版」の行に出る
  const LEGACY = !ui.notice;
  // T-620 より後（打診・本番・ケチ進行も知らせだけの画面になり、ケチ進行に「おまかせで削る」がある）
  const AFTER620 = !!ui.notice && ui.notice.phases.indexOf('offer') >= 0;
  const fails = []; const fail = (m) => { if (fails.length < 30) fails.push(m); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const errs = [];
  window.addEventListener('error', (e) => errs.push(e.message));
  const origErr = console.error;
  console.error = function () { errs.push('console.error ' + Array.from(arguments).join(' ')); return origErr.apply(console, arguments); };
  if (LIVE) ui.motion.live(true);

  // 数えるもの。years[seed:year] = { taps, screens: {画面: n}, ops: {画面:操作: n}, events: [guest 等] }
  const years = []; // 数えた（結果まで押した）年
  let cur = null; // いま数えている年
  let taps = 0; let trace = null; // trace：最初の seed の1年目の { dec: [decide の操作], tap: [押したもの] }
  const bump = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  const yearOf = (y) => { if (!cur || cur.year !== y) cur = { seed: curSeed, year: y, taps: 0, screens: {}, ops: {}, events: [] }; return cur; };
  let curSeed = 0;

  const settle = async () => {
    if (!LIVE) return;
    const lim = performance.now() + 6000;
    while ((ui.reel.spinning() || document.querySelector('.screen[data-fx]')) && performance.now() < lim) await sleep(10);
    if (ui.reel.spinning() || document.querySelector('.screen[data-fx]')) throw new Error('リールが止まらない（' + scr() + '）');
  };
  // 本物のボタンを1回押す（押せないときは例外で止める）。sel は文字列（セレクタ）か要素。op は表の操作名
  const tap = async (sel, op) => {
    const b = typeof sel === 'string' ? $(sel) : sel;
    const sc = scr();
    if (!b) throw new Error('見つからない: ' + (typeof sel === 'string' ? sel : op) + '（画面 ' + sc + '）');
    if (b.disabled) throw new Error('押せない: ' + (typeof sel === 'string' ? sel : op) + '（画面 ' + sc + '）');
    const st = ui.app.state; const y = yearOf(st.year);
    b.click(); taps++; y.taps++; bump(y.screens, sc, 1); bump(y.ops, sc + ':' + op, 1);
    if (trace && st.year === 1) trace.tap.push(sc + ':' + op);
    await settle();
  };
  const primary = async (op) => { const p = $('[data-primary]'); await tap(p, (op || 'primary') + '「' + (p ? p.textContent.replace(/（.*$/, '') : '') + '」'); }; // 文字の（金額）は外す（集計を操作ごとにまとめる）

  // manual：decide の操作 a を、画面の最少のタップで出す。出したあと state が apply(st, a) と同じか確かめる
  const gesture = async (a, st) => {
    const q = (s, id) => s + '[data-singer="' + id + '"]';
    switch (a.type) {
      case 'proceed': {
        // 曲順がはじめから調整ありの年（打診で呼んだラストステージの歌手が大トリ。T-705・T-712）は、主ボタンが2回押し（data-confirm）。2タップと数える
        const twice = !!$('[data-primary][data-confirm]');
        await primary('proceed');
        if (twice && ui.app.state.phase === st.phase) await primary('proceed');
        break;
      }
      case 'spinBudget': await primary('spinBudget'); break;
      case 'pickTheme': await tap('[data-theme="' + a.theme + '"]', 'pickTheme'); break;
      case 'pickHost': await tap('[data-host="' + a.host + '"]', 'pickHost'); break;
      case 'toggleSponsor': await tap('[data-sponsor="' + a.sponsor + '"]', 'toggleSponsor'); break;
      case 'toggleStage': await tap('[data-stage="' + a.stage + '"]', 'toggleStage'); break;
      case 'searchSponsor': await tap('[data-search]', 'searchSponsor'); break;
      case 'spinTrain': { // 前の版（育成スピンのある dist）を数えるときだけ通る。いまのエンジンは spinTrain を出さない（16.1）
        const row = $(q('.tr-row', a.singerId));
        if (!row) throw new Error('見つからない: 育成の一覧の行 ' + a.singerId);
        if (row.getAttribute('aria-pressed') !== 'true') await tap(row, 'pick');
        await primary('spinTrain');
        break;
      }
      case 'offer': {
        if (!$('.screen[data-mode="list"]')) throw new Error('打診の一覧でない（画面 ' + scr() + '）');
        await tap(q('.of-row', a.singerId), 'open');
        const feeNow = $('.of-feebtn[aria-pressed="true"]');
        if (!feeNow) throw new Error('見つからない: 提示のボタン（シートが開いていない）');
        if (feeNow.getAttribute('data-fee') !== a.fee) await tap('.of-feebtn[data-fee="' + a.fee + '"]', 'fee');
        await primary('offer');
        break;
      }
      case 'inviteGuest': await tap('[data-invite]', 'inviteGuest'); break;
      case 'passGuest': await primary('passGuest'); break;
      case 'cut': await tap('[data-cut="' + a.id + '"]', 'cut'); break;
      case 'swapTeam': await tap(q('.an-row', a.a), 'swapTeam:pick'); await tap(q('.an-row', a.b), 'swapTeam:pick'); break;
      case 'substitute': await tap(q('.tb-cand', a.singerId), 'substitute'); break;
      case 'shrink': await primary('shrink'); break;
      case 'swap': {
        // 曲順の入れ替えは隣どうしの ▲▼ しかない。AI の swap の列を最後まで進めた並び（target）を求め、その並びになる最少の ▲ のタップで出す
        // （1つずつ後ろから上げていく。タップの数は target と今の並びの逆転の数）。AI の swap(a,b) を1つずつ出す場合（1つが 2×(b−a)−1 タップ）は参考として足し合わせる
        let s2 = st; let act = a; let guard = 0; let aiTaps = 0; const list = [];
        while (act && act.type === 'swap' && guard++ < 500) { list.push(act.a + '-' + act.b); aiTaps += 2 * (act.b - act.a) - 1; s2 = E.apply(s2, act).state; act = Dopa.sim.decide(s2, POLICY); }
        if (trace && st.year === 1) trace.dec.push('order:swap の列 ' + list.join(','));
        const target = E.view(s2).order.slots.map((x) => x.singerId);
        const y = yearOf(st.year); y.aiSwapTaps = (y.aiSwapTaps || 0) + aiTaps;
        const ids = () => E.view(ui.app.state).order.slots.map((x) => x.singerId);
        for (let i = 0; i < target.length; i++) {
          let j = ids().indexOf(target[i]);
          if (j < i) throw new Error('曲順の並びが想定と違う');
          for (; j > i; j--) await tap('[data-swap="' + (j - 1) + ':' + j + '"]', 'swap:move');
        }
        if (ids().join() !== target.join()) throw new Error('曲順が AI の並びにならない（画面 ' + scr() + '）');
        return;
      }
      case 'nextYear': case 'toEnding': await primary(a.type); break;
      default: throw new Error('式が知らない操作: ' + a.type + '（' + JSON.stringify(a) + '）');
    }
    const want = JSON.stringify(E.apply(st, a).state);
    if (JSON.stringify(ui.app.state) !== want) throw new Error('押したあとの state が decide の操作（' + JSON.stringify(a) + '）を apply した state と違う（画面 ' + scr() + '）');
  };

  // auto：min-play の最少の操作（主ボタンが押せるなら主ボタン。押せないときだけ理由を解く最少の1つ）
  const autoStep = async (sc) => {
    const p = $('[data-primary]');
    if (p && !p.disabled) return primary('primary');
    if (sc === 'plan') {
      if (!$('[data-theme][aria-pressed="true"]')) return tap('[data-theme]:not([disabled])', 'pickTheme');
      return tap('[data-host]:not([disabled])', 'pickHost');
    }
    if (sc === 'offer') return tap('[data-auto]', 'autoOffer');
    // D-072 (k3)：おまかせの cut は「おまかせで削る」。T-620 の版でボタンがなければ tap が「見つからない」で止まる（黙って1つずつの削り方にしない）
    if (sc === 'cut') return AFTER620 || $('[data-auto]') ? tap('[data-auto]', 'autoCut') : tap('[data-cut]:not([disabled])', 'cut');
    throw new Error(sc + ' で主ボタンが押せない');
  };

  // 声がけ会議の手で決める通し方（PO の判断 (b14)・D-075。回418）：AI の声がけを、開いたときの選択から変えた枠だけ画面で押して出し、閉じたときの声がけが AI と同じことを確かめる
  let bkClosed = 0; let bkChanged = 0; let bkSame = 0;
  const bkKeys = () => Dopa.config.booking.slots.map((x) => x.key);
  const bkList = (s) => JSON.stringify((s.bookings || []).map((b) => [b.slot, b.singerId]));
  const bookingByHand = async (st) => {
    let s2 = st; let a = Dopa.sim.decide(s2, POLICY); let guard = 0;
    while (a && a.type !== 'proceed' && guard++ < 100) { s2 = E.apply(s2, a).state; a = Dopa.sim.decide(s2, POLICY); }
    if (!a || a.type !== 'proceed') throw new Error('声がけ会議の AI が先へ進まない');
    const want = s2.booking.draft; const done = E.apply(s2, a).state;
    const cur = () => ui.app.state.booking.draft;
    const opened = Object.assign({}, st.booking.draft);
    bkChanged += bkKeys().filter((k) => (want[k] || null) !== (opened[k] || null)).length;
    for (const k of bkKeys()) if (want[k] && cur()[k] !== want[k]) { await tap('[data-slot="' + k + '"]', 'slot'); await tap('.bk-row[data-singer="' + want[k] + '"]', 'pickBooking'); }
    for (const k of bkKeys()) if (!want[k] && cur()[k]) { await tap('[data-slot="' + k + '"]', 'slot'); await tap('[data-clear-slot]', 'clearBooking'); }
    if (JSON.stringify(cur()) !== JSON.stringify(want)) throw new Error('声がけ会議の選び方が AI の声がけにならない（' + JSON.stringify(cur()) + ' / ' + JSON.stringify(want) + '）');
    await primary('proceed');
    if (scr() === 'booking' && ui.app.state.phase === 'booking') await primary('proceed'); // 2回押し
    bkClosed++;
    if (bkList(ui.app.state) !== bkList(done)) throw new Error('声がけ会議を閉じたときの声がけが AI の声がけと違う（' + bkList(ui.app.state) + ' / ' + bkList(done) + '）');
    bkSame++;
    if (JSON.stringify(ui.app.state) !== JSON.stringify(done)) throw new Error('声がけ会議を閉じたあとの state が AI の操作を apply した state と違う');
    if (trace && st.year === 1) trace.dec.push('booking:' + bkList(done));
  };

  const noticeTaps = []; // 年をまたいだ知らせのある4月1日（押さずに進めた）の年
  const holdBy = {}; // 知らせだけの画面を押さずに戻した回数（画面ごと）
  const seedLines = []; let traceOut = null; let startedYears = 0; const started = {};
  for (const seed of SEEDS) {
    curSeed = seed; cur = null;
    trace = seed === SEEDS[0] ? { dec: [], tap: [] } : null;
    let ended = false; let steps = 0;
    try {
      ui.show('title'); ui.startSeed = seed;
      const start = $('[data-primary]'); if (!start) throw new Error('title の「はじめる」が見つからない');
      start.click(); // はじめるは数えない
      while (steps++ < 20000) {
        const sc = scr(); const st = ui.app.state;
        if (sc === 'title' || !st) break;
        if (sc !== st.phase) throw new Error('phase ' + st.phase + ' なのに画面 ' + sc);
        if (document.documentElement.scrollWidth > innerWidth + 1) fail('seed ' + seed + ' ' + sc + ' 横スクロール');
        const y = yearOf(st.year);
        if (['guest', 'news', 'cut', 'trouble'].indexOf(sc) >= 0 && y.events.indexOf(sc) < 0) y.events.push(sc);
        if (sc === 'year') {
          const box = $('.y-news'); const ys = ui.yearRun.state();
          if (st.day === 0 && st.year > 1 && !started[seed + ':' + st.year]) { started[seed + ':' + st.year] = 1; startedYears++; } // 2年目以降の4月1日（1年に1回だけ数える）
          // T-607：年をまたいだ知らせ（box）は年の進行を止めない。止まって始まらず、押すものもない（「▶ 進める」は押さない。押すと止まる）。知らせは最初の1歩（tick）で消える
          if (box && LEGACY) { // 前の版：止まって始まる。「▶ 進める」を押す
            const pb = $('.y-pause');
            if (!pb || pb.textContent !== '▶ 進める') throw new Error('知らせが出ているのに主ボタンが「' + (pb && pb.textContent) + '」');
            await tap(pb, '▶ 進める'); noticeTaps.push(st.year);
            continue;
          }
          if (box) {
            const pb = $('.y-pause');
            if (!pb || pb.textContent !== '■ 止める') throw new Error('知らせが出ているときの主ボタンが「' + (pb && pb.textContent) + '」（「■ 止める」のはず。止まって始まっている）');
            noticeTaps.push(st.year);
          }
          if (ys.paused) throw new Error('year が止まっている（タップが増える）');
          if (!LEGACY) ui.newYearNotice.clear(); // tick と同じ（最初の1歩で知らせを消す）
          ui.act(E.actions(st)[0]); ui.route();
          continue;
        }
        if (sc === 'show') {
          if (!E.view(st).show.done) { ui.run(ui.findAction('perform')); continue; }
          await settle(); // 最後の組のリール（LIVE）が止まるのを待つ（止まった描き直しで知らせだけの画面になる。T-620）
          if (ui.app.state.phase !== 'show') continue;
        }
        if (!LEGACY && document.querySelector('.screen[data-notice="hold"]')) { // T-607・T-620：知らせだけの画面は押さない（0タップ）。タイマーの代わりに ui.notice.fire()
          const nv = ui.notice.of(); const nt = ui.notice.state();
          if (!nv || !nv.only || !nt || nt.phase !== st.phase) throw new Error('data-notice="hold" なのに ui.notice が待っていない（画面 ' + sc + '）');
          if (!$('[data-notice-hint]')) throw new Error('知らせだけの画面に [data-notice-hint] がない（画面 ' + sc + '）');
          const ph0 = st.phase;
          if (!ui.notice.fire()) throw new Error('ui.notice.fire() が戻していない（画面 ' + sc + '）');
          if (ui.app.state && ui.app.state.phase === ph0 && document.querySelector('.screen[data-notice="hold"]')) throw new Error('知らせだけの画面から戻らない（画面 ' + sc + '）');
          bump(holdBy, ph0, 1);
          continue;
        }
        // 知らせだけのはずの画面（この版の ui.notice.phases にある phase で notice がある）に目印がなければ NG
        if (!LEGACY && ui.notice.phases.indexOf(st.phase) >= 0 && ui.notice.of() && !ui.reel.spinning() && !document.querySelector('.screen[data-fx]')) throw new Error('知らせだけの画面のはずなのに data-notice="hold" がない（画面 ' + sc + '）');
        if (sc === 'show') { await primary('結果へ'); } // T-620 より前の版：全員のあとは主ボタン
        else if (MODE === 'auto') await autoStep(sc);
        else if (sc === 'booking') await bookingByHand(st);
        else {
          const a = Dopa.sim.decide(st, POLICY);
          if (!a) throw new Error('decide が操作を返さない（' + sc + '）');
          if (trace && st.year === 1 && a.type !== 'swap') trace.dec.push(sc + ':' + a.type + (a.singerId ? ' ' + a.singerId : '') + (a.type === 'swapTeam' ? ' ' + a.a + '/' + a.b : '') + (a.type === 'offer' ? ' ' + a.fee : ''));
          await gesture(a, st);
        }
        if (sc === 'result') { // 年の終わり（結果の主ボタンを押した）。数えた年に入れる
          cur.closed = true; years.push(cur);
          if (st.year >= YEARS || ui.app.state.phase !== 'year') { ended = ui.app.state.phase !== 'year'; break; }
        }
      }
      if (steps >= 20000) throw new Error('終わらない');
    } catch (e) { fail('seed ' + seed + ' ' + e.message); }
    const mine = years.filter((y) => y.seed === seed);
    seedLines.push('seed ' + seed + ' ' + mine.length + '年' + (ended ? '（更迭で終わり）' : '') + ' [' + mine.map((y) => y.taps).join(',') + ']');
    if (trace) traceOut = trace;
    ui.show('title'); ui.app.state = null; ui.startSeed = null;
  }
  if (LIVE) ui.motion.live(false);
  console.error = origErr;
  if (errs.length) fail('例外・console.error ' + errs.length + ' 件 ' + errs[0]);
  try { if (localStorage.length) fail('保存しない URL なのに localStorage に書いた'); } catch (x) { /* 使えない */ }
  if (!years.length) fail('数えた年が0');
  // ---- 集計 ----
  const n = years.length; const sum = (f) => years.reduce((a, y) => a + f(y), 0);
  const total = sum((y) => y.taps); const mean = total / n;
  const min = Math.min.apply(null, years.map((y) => y.taps)); const max = Math.max.apply(null, years.map((y) => y.taps));
  const agg = (key) => { const o = {}; years.forEach((y) => Object.keys(y[key]).forEach((k) => bump(o, k, y[key][k]))); return o; };
  const screens = agg('screens'); const ops = agg('ops');
  const per = (o) => Object.keys(o).sort().map((k) => k + ' ' + (o[k] / n).toFixed(2)).join('　');
  const plain = years.filter((y) => !y.events.length);
  const plainMean = plain.length ? plain.reduce((a, y) => a + y.taps, 0) / plain.length : 0;
  const byYear = {}; years.forEach((y) => { (byYear[y.year] = byYear[y.year] || []).push(y.taps); });
  const yearMean = Object.keys(byYear).sort().map((k) => k + '年目 ' + (byYear[k].reduce((a, b) => a + b, 0) / byYear[k].length).toFixed(1) + '（' + byYear[k].length + '年）').join('　');
  const evCount = {}; years.forEach((y) => y.events.forEach((e) => bump(evCount, e, 1)));
  const aiSwap = sum((y) => y.aiSwapTaps || 0);
  if (Dopa.config.events.some((e) => e.key === 'booking') && !screens.booking) fail('声がけ会議のある版なのに、booking の画面のタップが0（画面を通っていない）');
  const lines = [];
  lines.push(fails.length ? 'NG' : 'ok');
  fails.forEach((f) => lines.push('NG ' + f));
  seedLines.forEach((l) => lines.push(l));
  if (traceOut) {
    if (MODE !== 'auto') lines.push('seed ' + SEEDS[0] + ' 1年目の decide の操作（' + traceOut.dec.length + '）：' + traceOut.dec.join(' / '));
    lines.push('seed ' + SEEDS[0] + ' 1年目に押したタップ（' + traceOut.tap.length + '）：' + traceOut.tap.join(' / '));
  }
  lines.push('版：' + (LEGACY ? '前（T-607 より前。知らせだけの画面は主ボタンで戻し、知らせのある4月1日は「▶ 進める」を押す）' : AFTER620 ? '後（T-620。打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも0タップ・おまかせの cut は「おまかせで削る」）' : '中（T-607。T-620 より前。打診・本番・ケチ進行は主ボタンで進む）'));
  lines.push('モード ' + MODE + '・seed ' + SEEDS.length + ' 個（' + SEEDS[0] + '〜' + SEEDS[SEEDS.length - 1] + '）・各 ' + YEARS + ' 年目まで・LIVE ' + LIVE);
  lines.push('年ごとの平均：' + yearMean);
  lines.push('1年あたりのタップ 最小 ' + min + '・最大 ' + max);
  lines.push('画面ごとの1年あたりのタップ：' + per(screens));
  lines.push('操作ごとの1年あたりのタップ：' + per(ops));
  if (MODE !== 'auto') lines.push('参考：曲順を AI の swap の列どおり（離れた2つの入れ替えを 2×(b−a)−1 タップで）1つずつ出した場合の曲順のタップ 1年あたり ' + (aiSwap / n).toFixed(2) + '（式が押したのは、同じ並びになる最少の ▲ のタップ：1年あたり ' + ((ops && Object.keys(ops).filter((k) => k.indexOf('order:swap') === 0).reduce((a, k) => a + ops[k], 0)) / n).toFixed(2) + '）');
  lines.push('起きたイベントの年（数えた ' + n + ' 年のうち）：' + (Object.keys(evCount).sort().map((k) => k + ' ' + evCount[k]).join('　') || 'なし'));
  lines.push('何も起きない年（guest・news・cut・trouble がない年）：' + plain.length + ' 年・1年あたり ' + plainMean.toFixed(1) + (plain.length ? '（分布 ' + JSON.stringify(plain.reduce((o, y) => { bump(o, y.taps, 1); return o; }, {})) + '）' : ''));
  lines.push('知らせだけの画面を押さずに戻した回数（画面ごと。0タップ）：' + (Object.keys(holdBy).sort().map((k) => k + ' ' + holdBy[k]).join('　') || 'なし'));
  if (MODE !== 'auto') lines.push('声がけ会議（手で決める）：閉じた ' + bkClosed + ' 回・閉じたときの声がけが ' + POLICY + ' の AI と同じ ' + bkSame + ' 回・開いたときの選択から変えた枠 1回あたり ' + (bkClosed ? (bkChanged / bkClosed).toFixed(2) : '-'));
  lines.push('年をまたぐ知らせのある4月1日（押さずに進めた。0タップ）：2年目以降の年の始め ' + startedYears + ' 回のうち ' + noticeTaps.length + ' 回');
  lines.push('集計用 ' + JSON.stringify({ mode: MODE, years: n, taps: total, min, max, screens, ops, plainYears: plain.length, plainTaps: plain.reduce((a, y) => a + y.taps, 0), startedYears, notices: noticeTaps.length, holds: holdBy, events: evCount, aiSwapTaps: aiSwap }));
  lines.push('タップ: ' + MODE + ' 1年あたり 平均 ' + mean.toFixed(1) + '（' + n + ' 年）');
  return { ok: !fails.length, text: lines.join('\n') };
})()
