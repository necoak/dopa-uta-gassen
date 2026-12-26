// 画面 result・ending（結果・終わりの結果カード。T-210。企画書2節「1年の流れ」・6節「終わり方」・11節、
// docs/api.md 4節（result の actions の並び、finish のあと）・5節（nextYear・retire・toEnding・finish）・7節の result・ending。D-008・D-016・D-042）。
// どちらも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。続投・更迭・勇退の判定はエンジンの view（verdict・canRetire）を読む。
// - result：平均視聴率と目標・届いたか、他局トップとの差、最終評価、続投の判定と次の目標、組の勝ち負け、他局、お金の使いみち、
//   ケチ進行の記録、縛りを破って降りたスポンサー（sponsorBroken。T-713）、翌年の差し引き（前借りの分だけ。長い部分は .scroll の箱）。
//   主ボタンは actions() のとおり：続投・目標に届かず＝「次の年へ」（nextYear）、更迭＝「結果カードへ」（toEnding）。
//   勇退を選べる年（canRetire）だけ「勇退する」（retire）を出す。取り返せない選択なので data-confirm の2回押しにし、主ボタンの上に置く（V1）。
//   「次の年へ」を押したら、引退・デビューの知らせを作る（ui.newYearNotice。次の年の 4月1日の year の画面が出す）
// - ending：終わり方、在任年数、最高視聴率、他局に勝った年、伝説の名演の数、ケチ進行の回数、組の勝ち負け。
//   主ボタン「タイトルへ」（finish。ui.act が finished のイベントで最高記録を保存し、ui.route が title に戻す）
// 演出（T-408。docs/backlog.md「T-408 の完了条件」、docs/api.md 9節「演出・音・振動」・8.2節）：どれも止めない飾りで、主ボタンを止めない（FX2・FX3）。
// - result に着いたとき（yearJudged のイベントのあと、その state で1回だけ）：評価の印が押される動き（CSS の rs-stamp-in）と
//   平均視聴率の数え上げ（COUNT_MS。最後の字は view の値）。音：目標に届いた（result.met）は fanfare、届かず・更迭は low。評価 S は振動 rank
// - ending に着いたとき（gameOver のあと、その state で1回だけ）：カードが出る動き（ed-enter）。音：勇退は fanfare、更迭は low。
//   最高記録の更新（ui.app.record。ui.act が gameOver で保存を書く前に読んだ前の最高記録と Dopa.save.toBest を Dopa.save.newBest に渡した結果）が
//   あれば「最高記録を更新」の印（どちらが更新か）を出し、RECORD_CUE_MS のあと jackpot。画面で数を比べない（UC2）
// - 見本（ui.still）と自己テストでは動かさず、音を求めない（ui.motion.active() が false）。動きを減らす設定では動き（印・数え上げ・カード）を出さない。
//   タイマーは画面ごとに1つ（fx.timer）。leave で止める。タイマーの中ではエンジンを呼ばない
// 見本の作り方は ui.findSeed・ui.drive（src/ui/app.js）。見た目は src/styles/result.css
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本を探すシードの数
  var HISTORY_MAX = 5; // 「これまでの企画」に並べる年の数
  var COUNT_MS = 700; // 平均視聴率の数え上げの長さ（飾り。主ボタンを止めない）
  var COUNT_STEP_MS = 40; // 数え上げの1こまの間
  var RECORD_CUE_MS = 650; // 終わりのカードが出てから「最高記録を更新」の音（jackpot）までの間（飾り。CSS の ed-record の animation-delay と同じ）
  var RESULT_CUE = { met: 'fanfare', miss: 'low' }; // 結果の音（目標に届いた／届かず・更迭）
  var RANK_BUZZ = { S: 'rank' }; // 評価ごとの振動
  var ENDING_CUE = { retired: 'fanfare', fired: 'low' }; // 終わり方ごとの音
  var RECORD_CUE = 'jackpot'; // 最高記録を更新したときの音
  // 見本 ending:record の前の最高記録（今回より短く低い。docs/api.md 8.2節「見本の中で決めた前の最高記録」）
  var RECORD_PRESET_PREV = { years: 1, bestRating: 20, rivalWins: 0, legendCount: 0 };

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // ---- 演出（飾り）の状態。cued：音と動きを出した state（同じ state で描き直しても繰り返さない）、
  // timer：数え上げか jackpot のタイマー（いつも1つ）、keep：自分で描き直すあいだ（leave で音を止めない）
  var fx = { cued: null, timer: null, keep: false };
  ui.onNewGame(function () {
    stopFx();
    fx.cued = null;
  });

  function stopFx() {
    if (fx.timer !== null) clearTimeout(fx.timer);
    fx.timer = null;
  }

  // いまの state に、その種類のイベント（yearJudged・gameOver）で着いたばかりか（1回だけ true）。
  // 見本・自己テスト（ui.motion.active() が false）では印だけ付けて false（音と動きを出さない）
  function arrived(type) {
    var s = ui.app.state;
    if (!s || fx.cued === s) return false;
    var evs = ui.app.events || [];
    var hit = false;
    for (var i = 0; i < evs.length; i++) if (evs[i].type === type) hit = true;
    if (!hit) return false;
    fx.cued = s;
    return ui.motion.active();
  }

  // 平均視聴率の数え上げ（飾り）：0 から value まで、最後は view の値の字。タイマーの中ではエンジンを呼ばない
  function countUp(node, value) {
    var start = Date.now();
    node.textContent = ui.fmt.rating(0);
    function step() {
      fx.timer = null;
      var k = Math.min(1, (Date.now() - start) / COUNT_MS);
      if (k >= 1) {
        node.textContent = ui.fmt.rating(value);
        return;
      }
      node.textContent = ui.fmt.rating(value * (1 - (1 - k) * (1 - k)));
      fx.timer = setTimeout(step, COUNT_STEP_MS);
    }
    fx.timer = setTimeout(step, COUNT_STEP_MS);
  }

  function leaveFx() {
    stopFx();
    if (!fx.keep) ui.sound.stopAll();
  }

  function teamLabel(v, key) {
    for (var i = 0; i < v.teams.length; i++) if (v.teams[i].key === key) return v.teams[i].label;
    return key;
  }

  function head(v, title, side) {
    return el('header', { class: 'rs-head' }, [
      el('div', { class: 'rs-title' }, [
        el('p', { class: 'ev-kicker', 'data-nowrap': true, text: v.year + '年目　' + v.date.label }),
        el('h2', { 'data-nowrap': true, text: title }),
      ]),
      side,
    ]);
  }

  // ======================================================================
  // result（結果）
  // ======================================================================
  var confirm = { state: null }; // 「勇退する」を1回押した state（2回目でその state のまま押したら勇退）
  ui.onNewGame(function () {
    confirm.state = null;
  });

  function line(label, value, attrs) {
    return el('li', { class: 'rs-line' + (attrs && attrs.cls ? ' ' + attrs.cls : '') }, [
      attrs && attrs.note
        ? el('span', { class: 'rs-line-both' }, [el('span', { class: 'rs-line-label', 'data-name': 'clip', text: label }), el('span', { class: 'rs-line-note', text: attrs.note })])
        : el('span', { class: 'rs-line-label', 'data-name': attrs && attrs.name ? 'clip' : null, text: label }),
      el('strong', { class: 'rs-line-value' + (attrs && attrs.valueCls ? ' ' + attrs.valueCls : ''), 'data-nowrap': true, text: value }),
    ]);
  }

  function block(key, title, children) {
    return el('section', { class: 'rs-block', 'data-block': key }, [el('h3', { 'data-nowrap': true }, [].concat(title))].concat(children));
  }

  // お金の使いみち（T-611）：エンジンの行（view.result.spending）を種類でまとめて数行にする。中身が2行以上の種類は、押すと内訳が開く（<details>）。
  // 種類の分け方は行のキー（budget.lines[].key）だけで決める。知らないキーは「そのほか」
  var SPEND = [
    { key: 'host', label: '司会', lines: ['host'] },
    { key: 'singer', label: '歌手', lines: ['booking', 'bookingRest', 'singer', 'farewellStage', 'bookingPenalty', 'adjust'] },
    { key: 'stage', label: '演出', lines: ['stage'] },
    { key: 'other', label: 'そのほか', lines: null },
  ];
  function spendingGroups(v, r) {
    if (opened.year !== v.year) opened = { year: v.year, keys: {} };
    var groups = SPEND.map(function (g) { return { key: g.key, label: g.label, lines: [] }; });
    r.spending.forEach(function (x) {
      var i = 0;
      while (SPEND[i].lines && SPEND[i].lines.indexOf(x.key) < 0) i++;
      groups[i].lines.push(x);
    });
    return groups.filter(function (g) { return g.lines.length; });
  }
  function money(x) {
    return { name: true, valueCls: 'delta ' + (x.value < 0 ? 'down' : 'up') };
  }
  // 開いている内訳（種類のキー）。勇退の確かめなどの描き直しで閉じないように覚える。ほかの年・新しいゲームでは閉じて始まる
  var opened = { year: null, keys: {} };
  ui.onNewGame(function () {
    opened = { year: null, keys: {} };
  });
  function groupLine(g) {
    if (g.lines.length < 2) return line(g.lines[0].label, ui.fmt.delta(g.lines[0].value), money(g.lines[0]));
    var sum = { value: Number(g.lines.reduce(function (a, x) { return a + x.value; }, 0).toFixed(Dopa.config.money.decimals)) };
    return el('li', { class: 'rs-group', 'data-group': g.key }, [
      el('details', { open: !!opened.keys[g.key] }, [
        el('summary', { class: 'rs-line', onclick: function (e) { opened.keys[g.key] = !e.currentTarget.parentElement.open; } }, [
          el('span', { class: 'rs-line-label', 'data-nowrap': true, text: g.label }),
          el('span', { class: 'rs-more', 'data-nowrap': true, text: '内訳' }),
          el('strong', { class: 'rs-line-value ' + money(sum).valueCls, 'data-nowrap': true, text: ui.fmt.delta(sum.value) }),
        ]),
        el('ul', { class: 'rs-lines' }, g.lines.map(function (x) { return line(x.label, ui.fmt.delta(x.value), money(x)); })),
      ]),
    ]);
  }

  // 今年の企画と、効いた分（T-726。企画書16.9）：1行目に企画の名前と大きい字、2行目に本番で全体に足された分（view.result.extraItems）と、
  // 出演交渉の当たり（本番の歌手の view の hit）。どれも、なければその札を出さない
  function planBox(v) {
    var t = v.policy.theme;
    var hits = v.singers.filter(function (s) { return !!s.hit; });
    var chips = ui.showEffects(v.result.extraItems).map(function (x) { return ui.effectChip(x); });
    if (hits.length) chips.push(el('span', { class: 'chip fx-chip', 'data-hits': String(hits.length), 'data-nowrap': true }, ['出演交渉の当たり ', el('strong', { text: hits.length + '組 +' + Math.round(hits.reduce(function (a, s) { return a + s.hit.boost; }, 0) * 10) / 10 })]));
    return el('section', { class: 'rs-plan', 'data-air': v.air.key, 'aria-label': '今年の企画' }, [
      ui.airArt(v.air.key, 'rs-plan-art'),
      el('p', { class: 'rs-plan-name' }, [el('span', { class: 'rs-plan-k', 'data-nowrap': true, text: '今年の企画' }), el('strong', { 'data-nowrap': true, text: t.name }), ui.planBig(t)]),
      el('p', { class: 'rs-plan-fx' }, chips.length ? chips : [el('span', { class: 'rs-plan-none', text: '番組全体への上乗せはなかった' })]),
    ]);
  }

  // これまでの企画（T-726）：去年まで（view.planHistory）と今年を、1年1行の棒で並べる（新しいほうから HISTORY_MAX 年。1年目は出さない）。
  // 棒の長さは、並べた中のいちばん高い年を幅いっぱいにした割合（見せ方だけ）。いちばん高い年は金色で「最高」
  function historyBlock(v, r) {
    if (!v.planHistory.length) return null;
    var rows = v.planHistory.concat({ year: v.year, name: v.policy.theme.name, avg: r.avgRating }).slice(-HISTORY_MAX);
    var top = Math.max.apply(null, rows.map(function (x) { return x.avg; }));
    return block('history', 'これまでの企画', [
      el('ol', { class: 'rs-hist' }, rows.map(function (x) {
        var best = x.avg === top;
        return el('li', { class: (best ? 'hist-best' : '') + (x.year === v.year ? ' hist-now' : ''), 'data-plan-year': String(x.year) }, [
          el('span', { class: 'rs-hist-year', 'data-nowrap': true, text: x.year === v.year ? '今年' : x.year + '年目' }),
          el('span', { class: 'rs-hist-name', 'data-nowrap': true, text: x.name }),
          el('span', { class: 'rs-hist-bar' }, [el('span', { style: 'width:' + Math.round((x.avg / top) * 100) + '%' }, best ? [el('span', { 'data-nowrap': true, text: '最高' })] : [])]),
          el('strong', { class: 'rs-hist-avg', 'data-nowrap': true, text: ui.fmt.rating(x.avg) }),
        ]);
      })),
    ]);
  }

  function details(v, r) {
    var teams = block('teams', '組の勝ち負け', [
      el('p', { class: 'rs-winner' }, [
        el('strong', { class: 'rs-winner-label', 'data-nowrap': true, text: r.winnerLabel }),
        r.decidedAtLast ? el('span', { class: 'chip gold', 'data-nowrap': true, text: '大トリまで接戦' }) : null,
      ]),
      el('p', { class: 'rs-scores', 'data-nowrap': true, text: teamLabel(v, 'shu') + ' ' + r.scores.shu + '点 ／ ' + teamLabel(v, 'gin') + ' ' + r.scores.gin + '点' }),
    ]);
    // T-712（企画書16.5）：この番組で引退した歌手（view.result.lastStage）。名前を切らないように、文は見出しに1回だけ。だれか分かるように印（顔・ジャンルの印・ランク）を付ける
    var last = r.lastStage.length
      ? block('lastStage', ['ラストステージ', el('span', { class: 'rs-last-note', text: 'この番組を最後に引退' })], [
        el('ul', { class: 'rs-last' }, r.lastStage.map(function (id) {
          var s = v.singers.filter(function (x) { return x.id === id; })[0];
          return el('li', { 'data-last-stage': id }, [ui.singerTag(s, { narrow: true }), el('strong', { class: 'rs-last-name', 'data-name': 'clip', 'data-sname': id, text: s.name })]);
        })),
      ])
      : null;
    var rivals = block('rivals', '他局の平均視聴率', [
      el('ul', { class: 'rs-lines' }, [line('自局', ui.fmt.rating(r.avgRating), { cls: 'is-us' })].concat(r.rivals.map(function (x) {
        return line(x.name, ui.fmt.rating(x.avg), { name: true, cls: x.avg === r.rivalTop ? 'is-top' : null });
      }))),
    ]);
    var money = block('spending', 'お金の使いみち', [
      el('ul', { class: 'rs-lines' }, spendingGroups(v, r).map(groupLine).concat([line('年末の予算の残り', ui.fmt.money(r.leftAtEnd), { cls: 'is-total', valueCls: r.leftAtEnd < 0 ? 'neg' : null })])),
    ]);
    var cuts = r.cuts.length
      ? block('cuts', 'ケチ進行でやったこと', [
        el('ul', { class: 'rs-cuts' }, r.cuts.map(function (c) {
          return el('li', { text: c });
        })),
      ])
      : null;
    // T-713（企画書15.6）：約束を破られて降りた社と、減った協賛。いなければ出さない
    var sponsors = r.sponsorBroken.length
      ? block('sponsors', '約束を破って降りたスポンサー', [
        el('ul', { class: 'rs-lines' }, r.sponsorBroken.map(function (x) {
          return line(x.name, ui.fmt.delta(-x.amount), { name: true, valueCls: 'delta down', note: x.text });
        })),
      ])
      : null;
    var penalty = block('penalty', '翌年の差し引き', [
      el('ul', { class: 'rs-lines' }, [
        line('前借りの分（翌年の予算会議で引く）', r.nextBudgetPenalty > 0 ? ui.fmt.money(r.nextBudgetPenalty) : 'なし', { valueCls: r.nextBudgetPenalty > 0 ? 'neg' : null }),
      ]),
    ]);
    return el('div', { class: 'rs-detail scroll', 'aria-label': '結果の記録' }, [historyBlock(v, r), last, teams, rivals, money, cuts, sponsors, penalty]);
  }

  function retireButton(action) {
    var armed = confirm.state === ui.app.state;
    return el('button', {
      type: 'button',
      class: 'rs-retire' + (armed ? ' armed' : ''),
      'data-confirm': true,
      'aria-pressed': armed ? 'true' : 'false',
      text: armed ? 'もう一度押すと勇退する' : '勇退する',
      onclick: function () {
        if (confirm.state === ui.app.state) {
          confirm.state = null;
          ui.run(action);
          return;
        }
        confirm.state = ui.app.state;
        fx.keep = true; // 自分の描き直し：鳴っている結果の音を止めない
        try {
          ui.show('result');
        } finally {
          fx.keep = false;
        }
      },
    });
  }

  // 「次の年へ」：nextYear を出し、引退・デビューの知らせを作ってから year の画面へ
  function nextYearRow(action) {
    return el('button', {
      type: 'button',
      class: 'primary',
      'data-primary': true,
      text: '次の年へ',
      disabled: !action,
      onclick: function () {
        if (!action) return;
        var before = view();
        ui.act(action);
        ui.newYearNotice.take(before, ui.app.events);
        ui.route();
      },
    });
  }

  function renderResult(root) {
    var v = view();
    var r = v.result;
    var next = ui.findAction('nextYear');
    var retire = ui.findAction('retire');
    var toEnding = ui.findAction('toEnding');
    var fresh = arrived('yearJudged');
    var moving = fresh && !ui.motion.reduced();
    // 評価の印（判子の形。着いたばかりなら押される動き）
    var rank = el('div', { class: 'rs-rank' }, [
      el('span', { class: 'rs-rank-label', 'data-nowrap': true, text: '最終評価' }),
      el('strong', { class: 'rs-rank-letter rank-' + r.rank + (moving ? ' rs-stamp-in' : ''), 'data-rank': r.rank, 'data-nowrap': true }, [
        el('span', { class: 'rs-rank-glyph', text: r.rank }),
      ]),
    ]);
    var avg = el('strong', { class: 'rs-avg', 'data-nowrap': true, text: ui.fmt.rating(r.avgRating) });
    var sum = el('section', { class: 'rs-sum' }, [
      el('p', { class: 'rs-row' }, [
        el('span', { class: 'rs-label', 'data-nowrap': true, text: '平均視聴率' }),
        avg,
        el('span', { class: 'rs-target', 'data-nowrap': true, text: '目標 ' + ui.fmt.rating(r.target) }),
        el('span', { class: 'chip rs-met ' + (r.met ? 'ok' : 'ng'), 'data-nowrap': true, text: r.met ? '届いた' : '届かず' }),
      ]),
      el('p', { class: 'rs-row' }, [
        el('span', { class: 'rs-label', 'data-nowrap': true, text: '他局トップとの差' }),
        el('strong', { class: 'rs-diff delta ' + (r.rivalDiff < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.points(r.rivalDiff) }),
      ]),
    ]);
    var verdict = el('section', { class: 'rs-verdict verdict-' + r.verdict }, [
      el('p', { class: 'rs-verdict-row' }, [
        el('strong', { class: 'rs-verdict-label', 'data-nowrap': true, text: r.verdictLabel }),
        r.verdictNote ? el('span', { class: 'chip rs-verdict-note', 'data-nowrap': true, text: r.verdictNote }) : null,
      ]),
      r.verdict !== 'fired' ? el('p', { class: 'rs-next', 'data-nowrap': true, text: '次の目標 視聴率 ' + ui.fmt.rating(r.nextTarget) }) : null,
      retire ? el('p', { class: 'rs-retire-note' }, ui.phrases('勇退を選べる年。勇退すると、ここで任期を終える')) : null,
    ]);
    var buttons = [];
    if (retire) buttons.push(retireButton(retire));
    buttons.push(toEnding ? el('button', { type: 'button', class: 'primary', 'data-primary': true, text: '結果カードへ', onclick: function () { ui.run(toEnding); } }) : nextYearRow(next));
    root.appendChild(
      el('div', { class: 'screen result-screen result fit' }, [
        head(v, '結果発表', rank),
        sum,
        planBox(v),
        verdict,
        details(v, r),
        el('div', { class: 'actions' }, buttons),
      ]),
    );
    if (!fresh) return;
    if (moving) countUp(avg, r.avgRating);
    ui.sound.cue(r.met ? RESULT_CUE.met : RESULT_CUE.miss);
    if (RANK_BUZZ[r.rank]) ui.vibe.buzz(RANK_BUZZ[r.rank]);
  }

  // ======================================================================
  // ending（終わりの結果カード）
  // ======================================================================
  function stat(key, label, value, isNew) {
    return el('div', { class: 'ed-stat' + (isNew ? ' is-new' : ''), 'data-stat': key }, [
      el('span', { class: 'ed-stat-label', 'data-nowrap': true }, [label, isNew ? el('span', { class: 'ed-new', text: '更新' }) : null]),
      el('strong', { class: 'ed-stat-value', 'data-nowrap': true, text: value }),
    ]);
  }

  // いまの state の最高記録の更新の知らせ（ui.app.record。別の state のものは使わない）
  function recordOf() {
    var rec = ui.app.record;
    return rec && rec.state === ui.app.state ? rec : null;
  }

  // 「最高記録を更新」の印：どちらが更新か（在任年数・最高視聴率）と、前の最高記録（あれば。数は保存の値を見せるだけで比べない）
  function recordMark(rec) {
    var which = [];
    if (rec.years) which.push(el('span', { class: 'chip ed-record-chip', 'data-record': 'years', 'data-nowrap': true, text: '在任年数' }));
    if (rec.rating) which.push(el('span', { class: 'chip ed-record-chip', 'data-record': 'rating', 'data-nowrap': true, text: '最高視聴率' }));
    var p = rec.prev;
    return el('div', { class: 'ed-record', role: 'status' }, [
      el('p', { class: 'ed-record-row' }, [el('strong', { class: 'ed-record-label', 'data-nowrap': true, text: '最高記録を更新' })].concat(which)),
      p ? el('p', { class: 'ed-record-prev', 'data-nowrap': true, text: 'これまで　在任 ' + p.years + '年・最高視聴率 ' + ui.fmt.rating(p.bestRating) }) : null,
    ]);
  }

  function renderEnding(root) {
    var v = view();
    var e = v.ending;
    var t = e.teamRecord;
    var rec = recordOf();
    var news = rec && (rec.years || rec.rating) ? rec : null;
    var fresh = arrived('gameOver');
    var moving = fresh && !ui.motion.reduced();
    root.appendChild(
      el('div', { class: 'screen ending-screen ending' }, [
        head(v, '結果カード', null),
        el('section', { class: 'ed-card reason-' + e.reason + (moving ? ' ed-enter' : '') + (news ? ' has-record' : '') }, [
          el('p', { class: 'ed-reason-row' }, [
            el('span', { class: 'ed-reason', 'data-nowrap': true, text: e.reasonLabel }),
          ]),
          el('p', { class: 'ed-years' + (news && news.years ? ' is-new' : ''), 'data-nowrap': true }, [
            el('span', { class: 'ed-years-text', text: '在任 ' + e.years + '年' }),
            news && news.years ? el('span', { class: 'ed-new', text: '更新' }) : null,
          ]),
          news ? recordMark(news) : null,
          el('div', { class: 'ed-stats' }, [
            stat('best', '最高視聴率', ui.fmt.rating(e.bestRating), !!(news && news.rating)),
            stat('rivalWins', '他局に勝った年', e.rivalWins + '年'),
            stat('legend', '伝説の名演', e.legendCount + '回'),
            stat('cut', 'ケチ進行', e.cutCount + '回'),
          ]),
          el('div', { class: 'ed-teams' }, [
            el('span', { class: 'ed-stat-label', 'data-nowrap': true, text: '組の勝ち負け' }),
            el('p', { class: 'ed-team-row' }, [
              el('span', { class: 'ed-team team-shu', 'data-nowrap': true, text: teamLabel(v, 'shu') + ' ' + t.shu + '勝' }),
              el('span', { class: 'ed-team team-gin', 'data-nowrap': true, text: teamLabel(v, 'gin') + ' ' + t.gin + '勝' }),
              el('span', { class: 'ed-team team-draw', 'data-nowrap': true, text: '引き分け ' + t.draw }),
            ]),
          ]),
        ]),
        ui.primaryRow('タイトルへ', ui.findAction('finish')),
      ]),
    );
    if (!fresh) return;
    if (ENDING_CUE[e.reason]) ui.sound.cue(ENDING_CUE[e.reason]);
    if (news) {
      fx.timer = setTimeout(function () {
        fx.timer = null;
        ui.sound.cue(RECORD_CUE);
      }, RECORD_CUE_MS);
    }
  }

  // ---- 見本（UC5：決まったシードと決まった操作で作る） ----

  // 結果の画面で、view.result が cond を満たす最初のシード（seed から PRESET_TRIES 個）。ほかの操作は見本の決まった進め方（ui.drive。pick は途中の決まった操作）
  function resultWhere(cond, pick) {
    return function (seed) {
      return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
        return s.phase === 'result' && cond(v.result);
      }, pick) !== null;
    };
  }

  ui.defineScreen('result', {
    render: renderResult,
    leave: leaveFx,
    // （なし）＝続投（ラストステージの歌手はいない。いる年は見本 last）
    open: function (seed) {
      if (!resultWhere(function (r) { return r.verdict === 'continue' && !r.lastStage.length; })(seed)) throw new Error('続投の結果に着きません（seed ' + seed + '）');
    },
    presets: {
      // 目標に届かず（あと1年）
      warned: resultWhere(function (r) { return r.verdict === 'warned'; }),
      // 更迭
      fired: resultWhere(function (r) { return r.verdict === 'fired'; }),
      // 勇退を選べる（主ボタン「次の年へ」の上に「勇退する」。記録の文字がいちばん多い）
      retire: resultWhere(function (r) { return r.canRetire; }),
      // お金の使いみちの「歌手」の内訳を開いた形（T-611）
      spending: function (seed) {
        ui.newGame(seed);
        if (!ui.drive(ui.at('result', 1))) return false;
        opened = { year: 1, keys: { singer: true } };
        return true;
      },
      // ラストステージの歌手がいた年（T-712）：1つだけの、続投の年（更迭の年でもよいと、見本 fired と同じ年になる。回455-1）
      last: resultWhere(function (r) { return r.verdict === 'continue' && r.lastStage.length === 1; }),
      // 前借りをして、翌年の予算会議で引く額（nextBudgetPenalty）が0でない（T-306。宿題 H-040 の (4)。T-713：スポンサーの条件の分がなくなり、
      // 前借りの年だけになった）。引かれる翌年がある年＝更迭でない年に限り、お金の残らない決まった操作（ui.spendPick）で進める
      // （回455-1：AI の進め方では前借りがほとんど起きず、シードを64個探して更迭の年に着いていた）
      penalty: resultWhere(function (r) { return r.verdict !== 'fired' && r.nextBudgetPenalty > 0; }, ui.spendPick),
    },
  });

  // 見本の前の最高記録を決めて、ui.app.record に入れる（確認用の URL では保存を読まないので。docs/api.md 8.2節）。
  // prev を Dopa.save.newBest に渡すだけ（画面で数を比べない）
  function presetRecord(prev) {
    ui.app.record = ui.recordNews(prev, Dopa.save.toBest(ui.app.state), ui.app.state);
    return ui.app.record;
  }
  // 前の最高記録が今回と同じ（どちらも更新でない。newBest が両方 false）
  function sameAsNow() {
    return presetRecord(Object.assign({}, Dopa.save.toBest(ui.app.state)));
  }

  function openFired(seed) {
    if (ui.findSeed(seed, PRESET_TRIES, function (v, s) { return s.phase === 'ending' && v.ending.reason === 'fired'; }) === null) throw new Error('更迭の終わりに着きません（seed ' + seed + '）');
  }

  ui.defineScreen('ending', {
    render: renderEnding,
    leave: leaveFx,
    // （なし）＝更迭で終わり。前の最高記録は今回と同じ（更新の印は出ない）
    open: function (seed) {
      openFired(seed);
      sameAsNow();
    },
    presets: {
      // 長く続けて勇退：勇退を選べる年（canRetire）が来たら勇退する（retire）決まった操作で、勇退で終わった最初のシード。
      // 前の最高記録は今回と同じ（更新の印は出ない）
      retired: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          var ok = ui.drive(function (v, st) { return st.phase === 'ending'; }, function (st, acts) {
            if (st.phase !== 'result') return null;
            for (var i = 0; i < acts.length; i++) if (acts[i].type === 'retire') return acts[i];
            return null;
          });
          if (ok && view().ending.reason === 'retired') {
            sameAsNow();
            return true;
          }
        }
        return false;
      },
      // 最高記録を更新した終わり（T-408。PO の判断 (12)）：（なし）と同じ更迭の終わりに、見本の中で決めた前の最高記録
      // RECORD_PRESET_PREV（今回より短く低い）を渡す。在任年数と最高視聴率の両方が更新（newBest が両方 true）でなければ見本を作らない
      record: function (seed) {
        openFired(seed);
        var prev = Object.assign({}, RECORD_PRESET_PREV, { mode: ui.app.state.mode });
        var rec = presetRecord(prev);
        return rec.years && rec.rating;
      },
    },
  });
})();
