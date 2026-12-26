// 画面 budget・plan・sponsor（予算会議・企画会議・スポンサー営業。T-205。企画書2節「1年の流れ」・11節、
// docs/api.md 4.1節・5節・7節の budgetMeeting・plan・sponsor）。
// 春の3つのイベントの画面。どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。
// 押せるかどうかは actions() と view（canPick・canProceed・blockers）で決める。
// 見出しは ui.eventHead（src/ui/app.js）。見た目は src/styles/meeting.css。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 操作を出して phase に合う画面へ（ui.run）、主ボタンの行（ui.primaryRow）は src/ui/app.js（T-206 で移した）
  var run = ui.run;
  var primary = ui.primaryRow;

  // 他局トップとの差（ポイント）の見せ方は ui.fmt.points（src/ui/app.js。T-210 で移した。result も使う）
  var points = ui.fmt.points;

  // ---- budget（予算会議：予算のスロット。spinBudget の1タップ。止まったら額を見せて自分で年の進行へ戻る＝T-607。押せばすぐ戻る） ----
  // T-402：額をリールで見せる（docs/api.md 9節「演出・音・振動」）。「回す」で spinBudget を1回だけ出し（エンジンの結果はそこで決まる）、
  // リールは view.budgetMeeting.amount の字で止まるのを見せるだけ（乱数を引かない。FX1）。回っているあいだの主ボタンは「止める」
  // （エンジンに何も出さず、その場で止める。FX3）、止まったら「決めて先へ」。リールは「整数の部分」と小数の各桁（config.money.decimals）
  var BUDGET_FX = 'reel:budget'; // 演出の名前（ui.motion.log の name・画面の根の data-fx）
  var BUDGET_FREEZE = ['6', '2']; // 見本 spinning の、回っている途中で止めた字（画面だけの数。UC6。決まった字）
  // 画面の中だけの演出の状態：null（回す前・止まった）／'spinning'（回っている）／'frozen'（見本 spinning の静止画）
  var budgetFx = { mode: null };
  ui.onNewGame(function () {
    budgetFx.mode = null;
  });

  // 額をリールの字に分ける：「8.0億円」→ 整数の部分 '8' と小数の桁 '0'（ui.fmt.money と同じ字。単位はリールの外）
  function budgetDigits(amount) {
    var s = ui.fmt.money(amount).replace(/億円$/, '');
    var parts = s.split('.');
    return [parts[0]].concat(parts[1] ? parts[1].split('') : []);
  }
  // リールの行：[整数][.][小数の桁…]億円。textContent は止まったとき ui.fmt.money(amount) と同じになる
  function budgetReels(count) {
    var boxes = [];
    for (var i = 0; i < count; i++) boxes.push(ui.reel.create({ class: 'bm-reel' }));
    var kids = [boxes[0]];
    if (count > 1) kids.push(el('span', { class: 'bm-sep', text: '.' }));
    for (var k = 1; k < count; k++) kids.push(boxes[k]);
    kids.push(el('span', { class: 'bm-unit', text: '億円' }));
    return { boxes: boxes, row: el('p', { class: 'bm-amount' }, kids) };
  }

  // 見出しの「予算 残り」（T-505。宿題 H-034 (3)）：回して止まったら、view.budgetMeeting.leftAfter（その額のまま決めて先へ進んだあとの
  // 残り）を出す。回す前と回っている途中は ui.eventHead のまま「未定」（額をリールより先に見せない）。画面で足し引きしない（UC2）。
  // 字の作りは ui.eventHead の決まったあとと同じ（ui.fmt.money。負なら「−」と赤い字の neg。罰が額を超えたとき。宿題 H-055 (1)）
  function headLeft(screen, m) {
    var node = screen.querySelector('.ev-head .ev-left');
    if (!node || m.leftAfter === null || m.leftAfter === undefined) return;
    node.textContent = ui.fmt.money(m.leftAfter);
    node.classList.toggle('neg', m.leftAfter < 0);
    node.setAttribute('data-left-after', '1');
  }

  function renderBudget(root) {
    var v = view();
    var m = v.budgetMeeting;
    var mode = !m.spun ? 'idle' : budgetFx.mode === 'spinning' || budgetFx.mode === 'frozen' ? budgetFx.mode : 'stopped';
    budgetFx.mode = mode === 'spinning' || mode === 'frozen' ? mode : null;
    var digits = m.spun ? budgetDigits(m.amount) : null;
    var reels = budgetReels(digits ? digits.length : 1 + Dopa.config.money.decimals);
    if (mode === 'stopped') {
      reels.boxes.forEach(function (b, i) {
        b.textContent = digits[i];
        b.setAttribute('data-reel', 'stopped');
      });
    } else if (mode === 'frozen') ui.reel.freeze(reels.boxes, BUDGET_FREEZE);
    var showJackpot = mode === 'stopped' && m.jackpot;
    var jackpotText = el('p', { class: 'bm-jackpot', 'data-nowrap': true, text: '大当たり！', hidden: !showJackpot });
    var slot = el('section', { class: 'bm-slot' + (showJackpot ? ' jackpot' : ''), 'data-spun': m.spun ? '1' : '0' }, [
      el('p', { class: 'bm-label', 'data-nowrap': true, text: '今年の予算' }),
      reels.row,
      jackpotText,
      mode === 'idle' ? el('p', { class: 'bm-hint', text: '回して今年の予算を決める' }) : null,
    ]);
    var odds = el('p', { class: 'bm-odds', 'data-nowrap': true }, [
      el('span', { class: 'ev-label', text: '当たりやすさ' }),
      el('span', { class: 'chip' + (m.odds.key === 'high' ? ' gold' : ''), 'data-odds': m.odds.key, text: m.odds.label }),
    ]);
    var last = m.lastYear
      ? el('section', { class: 'bm-last' }, [
          el('h3', { 'data-nowrap': true, text: '去年の結果' }),
          el('p', { class: 'bm-row' }, [el('span', { 'data-nowrap': true, text: '平均視聴率' }), el('strong', { class: 'bm-avg', 'data-nowrap': true, text: ui.fmt.rating(m.lastYear.avgRating) })]),
          el('p', { class: 'bm-row' }, [
            el('span', { 'data-nowrap': true, text: '他局トップとの差' }),
            el('strong', { class: 'bm-diff delta ' + (m.lastYear.rivalDiff < 0 ? 'down' : 'up'), 'data-nowrap': true, text: points(m.lastYear.rivalDiff) }),
          ]),
          el('p', { class: 'bm-row' }, [el('span', { 'data-nowrap': true, text: '最終評価' }), el('strong', { class: 'bm-rank', 'data-nowrap': true, text: m.lastYear.rank })]),
        ])
      : el('section', { class: 'bm-last none' }, [
          el('h3', { 'data-nowrap': true, text: '去年の結果' }),
          el('p', { class: 'bm-first', text: 'はじめての年。去年の結果はまだありません' }),
        ]);
    var foot = budgetPrimary(mode);
    var screen = el('div', { class: 'screen meeting budget fit' }, [
      ui.eventHead(v, '予算会議', '局の会議で今年の予算が決まる。去年の結果がよいほど当たりやすい。'),
      slot,
      odds,
      last,
      foot,
    ]);
    if (mode === 'stopped') headLeft(screen, m);
    root.appendChild(screen);
    // T-607：止まったあと（知らせだけの画面）は、触らずに待つか押せば年の進行へ戻る（ui.notice。src/ui/fx.js）
    if (mode === 'stopped') ui.notice.arm(screen);
    if (mode !== 'spinning') return;
    // リールを回す。止まったら、その場で大当たりの飾りと主ボタンを替える（描き直さない：leave() が鳴っている音を止めるので）
    ui.reel.spin(reels.boxes, digits, 'budgetSpin', function () {
      budgetFx.mode = null;
      var jackpot = m.jackpot;
      if (jackpot) {
        slot.classList.add('jackpot');
        if (!ui.motion.reduced()) slot.classList.add('flash');
        jackpotText.hidden = false;
        ui.sound.cue('jackpot');
        ui.vibe.buzz('jackpot');
      }
      headLeft(screen, m);
      foot.replaceWith(budgetPrimary('stopped'));
      ui.notice.arm(screen); // T-607：止まってから待ちを始める（額を見せてから戻る。PO の判断 (4)）
    }, { fx: BUDGET_FX, root: screen });
  }

  // 主ボタンの行：回す前「回す」、回っている（見本の静止画も）「止める」、止まったら「決めて先へ」
  function budgetPrimary(mode) {
    if (mode === 'idle') {
      return el('div', { class: 'actions' }, [
        el('button', { type: 'button', class: 'primary', 'data-primary': true, text: '回す', disabled: !ui.findAction('spinBudget'), onclick: spinBudget }),
      ]);
    }
    if (mode === 'spinning' || mode === 'frozen') {
      return el('div', { class: 'actions' }, [
        el('button', { type: 'button', class: 'primary stop', 'data-primary': true, text: '止める', onclick: stopBudget }),
      ]);
    }
    return ui.notice.foot(primary('決めて先へ', ui.findAction('proceed'))); // T-607：知らせだけの画面なら「まもなく年の進行へ戻る」の1行
  }

  // 「回す」：spinBudget を1回だけ出し、演出を動かすとき（遊んでいる・live）はリールを回して描く
  function spinBudget() {
    var a = ui.findAction('spinBudget');
    if (!a) return;
    var r = ui.act(a);
    budgetFx.mode = r && ui.motion.active() ? 'spinning' : null;
    ui.route();
  }
  // 「止める」：エンジンに何も出さない。回っていればその場で止め、見本の静止画なら止まった絵に描き直す
  function stopBudget() {
    if (ui.reel.stop()) return;
    budgetFx.mode = null;
    ui.show('budget');
  }

  // ---- plan（企画会議。T-725。企画書16.9、docs/api.md 12.10。見た目の正は docs/mock/plan-meeting.html） ----
  // 上から：今年の空気と裏番組（view.air）→ 今年の企画3つ → 司会3人 → この企画の年の出演交渉（view.plan.odds）→ 主ボタン。
  // 開いた直後におすすめが選ばれているので、最少は proceed の1タップ。選び直すと、その場で出演交渉の数が替わる。
  // 数と文は view のまま出す（上乗せの足し算も、いつもの年との比べもしない。変わったかは tiers[].changed）。
  // 年ごとの景色：空気の札は、空気ごとに地の色（meeting.css の [data-air]）と絵（AIR_ART）が替わる。知らないキーなら、ふつうの地で絵なし
  var AIR_ART = {
    showa: '<circle cx="24" cy="24" r="20"/><circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="1"/>', // レコード
    heisei: '<path d="M14 8V2"/><rect x="11" y="6" width="22" height="19" rx="3"/><rect x="15" y="10" width="14" height="10"/><rect x="11" y="27" width="22" height="19" rx="3"/><path d="M16 33h2M21 33h2M26 33h2M16 39h2M21 39h2M26 39h2"/>', // 折りたたみの電話
    oshi: '<path d="M24 41C10 31 5 24 5 16a9.5 9.5 0 0 1 19-3 9.5 9.5 0 0 1 19 3c0 8-5 15-19 25z"/><path d="M17 20l7 6 7-6"/>', // ハート
    viral: '<rect x="12" y="3" width="24" height="42" rx="4"/><path d="M20 17v14l11-7z"/><path d="M5 14v20M43 14v20"/>', // 縦の動画
    family: '<path d="M16 3l8 9 8-9"/><rect x="4" y="12" width="40" height="28" rx="4"/><rect x="9" y="17" width="23" height="18" rx="2"/><path d="M38 20v1M38 27v1M12 40v5M36 40v5"/>', // テレビ
    poor: '<path d="M9 19c-6 9-5 25 6 25h18c11 0 12-16 6-25z"/><path d="M7 19h34M12 19c0-9 24-9 24 0"/><circle cx="21" cy="9" r="3"/><circle cx="27" cy="9" r="3"/>', // がま口
    rich: '<path d="M13 8h22l9 12-20 24L4 20z"/><path d="M4 20h40M13 8l5 12 6 24 6-24 5-12M18 20l6-12 6 12"/>', // 宝石
    music: '<rect x="16" y="2" width="16" height="26" rx="8"/><path d="M9 20v3a15 15 0 0 0 30 0v-3M24 38v8M15 46h18M16 11h16M16 18h16"/>', // マイク
  };
  // 画面の中だけの見せ方：shown は出し終えた年（プレイと年）、just は選び直した直後か（出演交渉の、替わった数だけを弾ませる）
  var planFx = { shown: null, just: null };
  ui.onNewGame(function () {
    planFx.shown = null;
    planFx.just = null;
  });

  // 上乗せの字：「+1」「−1」「+2.5」（出演交渉の札と同じ、小数1桁まで）
  function signed(x) {
    return (x < 0 ? '−' : '+') + Math.round(Math.abs(x) * 10) / 10;
  }
  // 幅に入らないときは字の幅を詰める1行（ui.fitNames）
  function fitLine(cls, text) {
    return el('span', { class: cls + ' fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: text })]);
  }
  function airBox(air) {
    var art = AIR_ART[air.key]
      ? el('span', { class: 'pa-art', 'aria-hidden': 'true' })
      : null;
    if (art) art.innerHTML = '<svg viewBox="0 0 48 48" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' + AIR_ART[air.key] + '</svg>';
    return el('section', { class: 'pa', 'data-air': air.key, 'aria-label': '今年の空気' }, [
      art,
      el('p', { class: 'pa-k', 'data-nowrap': true, text: '今年の空気' }),
      el('h3', { class: 'pa-name fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: air.label })]),
      el('p', { class: 'pa-text fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: air.text })]),
      el('p', { class: 'pa-ura', 'data-ura': air.rival.key || 'quiet' }, [
        el('strong', { 'data-nowrap': true, text: air.rival.label }),
        el('span', { class: 'pa-ura-text' }, ui.phrases(air.rival.text)),
      ]),
    ]);
  }
  // 企画の札：名前・大きい字・決まり・この年だけの札（空気に合う・去年と同じ）。自己テストが、全部の企画を同じ部品で並べて測る
  ui.planThemeCard = function (t, onclick) {
    var tags = [];
    if (t.air) tags.push(el('span', { class: 'pc-tag hot', 'data-tag': 'air', 'data-nowrap': true, text: '今年の空気に合う ' + signed(t.air) }));
    if (t.repeat) tags.push(el('span', { class: 'pc-tag old', 'data-tag': 'repeat', 'data-nowrap': true }, ['去年と同じ ' + signed(t.repeat), el('span', { class: 'pc-more', text: '（飽きられる）' })]));
    return el('button', { type: 'button', class: 'pc', 'data-theme': t.id, 'aria-pressed': t.picked ? 'true' : 'false', onclick: onclick }, [
      el('strong', { class: 'pc-name', 'data-nowrap': true, text: t.name }),
      el('span', { class: 'pc-big', 'data-nowrap': true, text: t.big }),
      el('span', { class: 'pc-body' }, [
        el('span', { class: 'pc-rule' }, ui.phrases(t.text)),
        tags.length ? el('span', { class: 'pc-tags' }, tags) : null,
      ]),
    ]);
  };
  // 司会の札：肩書（名前の字の前の部分）・名前・出演料・効き目。払えなければ「予算が足りない」
  ui.planHostCard = function (h, onclick) {
    var cut = h.name.indexOf(' ');
    var off = !onclick;
    return el('button', { type: 'button', class: 'ho' + (off ? ' off' : ''), 'data-host': h.id, 'aria-pressed': h.picked ? 'true' : 'false', disabled: off, onclick: onclick }, [
      el('span', { class: 'ho-who' }, [
        cut > 0 ? el('span', { class: 'ho-role', 'data-nowrap': true, text: h.name.slice(0, cut + 1) }) : null,
        el('strong', { class: 'ho-name fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: h.name.slice(cut + 1) })]),
      ]),
      el('span', { class: 'ho-cost', 'data-nowrap': true, text: ui.fmt.money(h.cost) }),
      h.canPick ? null : el('span', { class: 'pick-short', 'data-nowrap': true, text: '予算が足りない' }),
      el('span', { class: 'ho-eff' }, ui.phrases(h.text)),
    ]);
  };
  function oddsBox(odds, before) {
    return el('section', { class: 'pt', 'aria-label': 'この企画の年の出演交渉' }, [
      el('p', { class: 'pt-head' }, [
        el('strong', { 'data-nowrap': true, text: 'この企画の年の出演交渉' }),
        fitLine('pt-note', odds.note),
      ]),
      el('div', { class: 'pt-tiers' }, odds.tiers.map(function (t, i) {
        var none = !t.prob;
        var moved = before && (before[i].prob !== t.prob || before[i].value !== t.value);
        return el('div', {
          class: 'pt-t t-' + t.key + (none ? ' none' : '') + (t.changed ? ' changed' : '') + (moved ? ' just' : ''),
          'data-tier': t.key,
          'data-changed': t.changed ? '1' : '0',
        }, [
          el('span', { class: 'pt-k', 'data-nowrap': true, text: t.label }),
          el('strong', { class: 'pt-big', 'data-nowrap': true, text: none ? 'なし' : signed(t.value) }),
          el('span', { class: 'pt-sub', 'data-nowrap': true }, [el('span', { class: 'pt-w', text: '当たり' }), none ? 'なし' : Math.round(t.prob * 100) + '%']),
        ]);
      })),
    ]);
  }
  // 選び直す：操作を1つ出して、同じ場所に描き直す（送りとキーボードの位置を残す）。すでに選んでいるものなら何もしない
  function choose(action, at) {
    if (!action) return;
    var before = view().plan.odds.tiers;
    if (!ui.act(action)) return;
    if (ui.motion.active()) ui.sound.cue('stop');
    planFx.just = ui.motion.active() && !ui.motion.reduced() ? before : null;
    ui.route();
    planFx.just = null;
    var b = document.querySelector('.screen.plan ' + at);
    if (b) b.focus({ preventScroll: true });
  }

  function renderPlan(root) {
    var v = view();
    var p = v.plan;
    var key = ui.app.seed + ':' + v.year;
    // その年にはじめて開いたときだけ、空気の札 → 企画 → 司会の順に出す（動きを減らす設定・見本では、出すだけ）
    var fresh = planFx.shown !== key && ui.motion.active() && !ui.motion.reduced();
    planFx.shown = key;
    var picked = p.themes.filter(function (t) { return t.picked; })[0] || null;
    var themes = p.themes.map(function (t) {
      return ui.planThemeCard(t, function () { choose(ui.findAction('pickTheme', 'theme', t.id), '[data-theme="' + t.id + '"]'); });
    });
    var hosts = p.hosts.map(function (h) {
      var action = ui.findAction('pickHost', 'host', h.id);
      var ok = h.picked || (h.canPick && action);
      return ui.planHostCard(h, ok ? function () { choose(action, '[data-host="' + h.id + '"]'); } : null);
    });
    // 選んでいる司会の「選んだあとの残り」（view.plan.leftAfter。T-306）。出演料で変わるので、司会の見出しの右に置く
    var rest = el('span', { class: 'pl-rest', 'data-nowrap': true }, [
      '選んだあとの残り ',
      el('strong', { class: 'pl-rest-num' + (p.leftAfter !== null && p.leftAfter < 0 ? ' neg' : ''), text: p.leftAfter === null ? '—' : ui.fmt.money(p.leftAfter) }),
    ]);
    var go = primary('', p.canProceed ? ui.findAction('proceed') : null);
    go.firstChild.appendChild(el('span', { class: 'go-main', 'data-nowrap': true, text: 'この企画で行く' }));
    if (picked) go.firstChild.appendChild(el('span', { class: 'go-sub', 'data-nowrap': true, text: picked.note }));
    root.appendChild(
      el('div', { class: 'screen meeting plan fit' + (fresh ? ' fresh' : '') }, [
        ui.eventHead(v, '企画会議'),
        airBox(v.air),
        el('h3', { class: 'pl-h pl-h-theme' }, [
          el('span', { 'data-nowrap': true, text: '今年の企画' }),
          el('span', { class: 'pl-h-note', 'data-nowrap': true, text: '毎年ちがう3つから1つ。ルールが変わる' }),
        ]),
        el('div', { class: 'pl-themes', role: 'group', 'aria-label': '今年の企画' }, themes),
        el('h3', { class: 'pl-h' }, [
          el('span', { 'data-nowrap': true, text: '司会' }),
          el('span', { class: 'pl-h-note', 'data-nowrap': true, text: '顔ぶれも毎年変わる' }),
          rest,
        ]),
        el('div', { class: 'pl-hosts', role: 'group', 'aria-label': '司会' }, hosts),
        oddsBox(p.odds, planFx.just),
        !p.canProceed && p.blockers.length ? el('p', { class: 'blockers', text: p.blockers.join('・') }) : null,
        go,
      ]),
    );
    fitPlan(root);
  }
  // 送らずに1画面に入れる：年ごとに札の文の行数がちがうので、入るまで1段ずつ詰める（d1〜d4。見た目は meeting.css）。
  // 同じ年の中では、選び直しても中身の高さが変わらないので、詰め方も変わらない
  var PLAN_DENSE = ['d1', 'd2', 'd3', 'd4'];
  function fitPlan(root) {
    var screen = root.querySelector('.screen.plan');
    if (!screen) return;
    PLAN_DENSE.forEach(function (c) { screen.classList.remove(c); });
    var foot = screen.lastElementChild;
    var over = function () {
      return foot.offsetTop + foot.offsetHeight > screen.offsetTop + screen.clientHeight - parseFloat(getComputedStyle(screen).paddingBottom) + 0.5;
    };
    for (var i = 0; i < PLAN_DENSE.length && over(); i++) screen.classList.add(PLAN_DENSE[i]);
    ui.fitNames(root);
  }
  if (globalThis.addEventListener) globalThis.addEventListener('resize', function () { fitPlan(document.getElementById('app')); });

  // ---- sponsor（スポンサー営業：2社まで。0社でも proceed。最少1タップ。T-606 から開いた直後におすすめの社が選ばれている） ----
  function renderSponsor(root) {
    var v = view();
    var sp = v.sponsor;
    var picked = sp.options.filter(function (o) { return o.picked; }).length;
    // T-713（企画書15.6）：1社に、社名・協賛の額と、縛りを1つ1行（印＋ひと言）。指名の歌手は契約の前に、共通の印と枠を見せる。
    // くわしく見る「i」は、選ぶボタンの中に入れず右に重ねる（押す場所がぶつからない）
    var cards = sp.options.map(function (o) {
      var action = ui.findAction('toggleSponsor', 'sponsor', o.id);
      var off = !action || (!o.picked && !o.canPick);
      return el('div', { class: 'sp-item' }, [el('button', {
        type: 'button',
        class: 'pick sponsor' + (o.picked ? ' picked' : '') + (off ? ' off' : '') + (o.nominee ? ' has-info' : ''),
        'data-sponsor': o.id,
        'aria-pressed': o.picked ? 'true' : 'false',
        disabled: off,
        onclick: function () { run(action); },
      }, [
        el('span', { class: 'sp-top' }, [
          el('span', { class: 'pick-title' }, [el('strong', { class: 'pick-name', text: o.name }), el('span', { class: 'chip', text: o.industry })]),
          el('span', { class: 'pick-cost add', 'data-nowrap': true, text: ui.fmt.delta(o.add) }),
          el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: o.picked ? '✓' : '' }),
        ]),
      ].concat(o.binds.map(function (b) {
        return b.key === 'nominate' ? ui.nomineeLine(v, o.nominee) : ui.bindLine(b.key, [el('span', { class: 'bd-text', text: b.text })]);
      }))), o.nominee ? ui.singerInfoButton(o.nominee.singerId) : null]);
    });
    root.appendChild(
      el('div', { class: 'screen meeting sponsor fit' }, [
        ui.eventHead(v, 'スポンサー営業', '約束を破ると、その場で降りて協賛の分が減る'),
        el('p', { class: 'sp-count' }, [
          el('span', { 'data-nowrap': true }, ['選んだ ', el('strong', { class: 'sp-picked', text: String(picked) }), ' / ' + sp.max + '社']),
          el('span', { 'data-nowrap': true }, ['協賛の合計 ', el('strong', { class: 'sp-total', text: ui.fmt.delta(sp.addTotal) })]),
        ]),
        el('div', { class: 'scroll pick-list' }, [el('div', { class: 'pick-group' }, cards)]),
        primary('決めて先へ', ui.findAction('proceed')),
      ]),
    );
    ui.singerInfo.flush(); // 描き直したら、開いていたシートを閉じた形にそろえる（T-713）
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----
  // at・openAt・presetAt は src/ui/app.js の ui.at・ui.openAt・ui.presetAt（T-206 で移した）
  var at = ui.at;
  var openAt = ui.openAt;
  var presetAt = ui.presetAt;
  // 選び直す（T-607。plan:picked）：type の操作（actions()）のうち、list（view の themes・hosts）で選んでいないものの先頭を出す
  function repick(type, key, list) {
    var acts = Dopa.engine.actions(ui.app.state);
    for (var i = 0; i < acts.length; i++) {
      if (acts[i].type !== type) continue;
      var item = list.filter(function (x) { return x.id === acts[i][key]; })[0];
      if (item && !item.picked) return ui.act(acts[i]);
    }
    return null;
  }

  // year 年目の企画会議に、test に合う企画が出ている最初のシードで止めて、それを選ぶ
  function pickWhere(seed, year, test) {
    var hit = function (v) { return v.plan.themes.filter(test)[0]; };
    for (var s = seed; s < seed + PLAN_TRIES; s++) {
      ui.newGame(s);
      if (!ui.drive(at('plan', year)) || !hit(view())) continue;
      var t = hit(view());
      if (!t.picked) ui.act(ui.findAction('pickTheme', 'theme', t.id));
      return hit(view()).picked && view().plan.canProceed;
    }
    return false;
  }

  var PLAN_TRIES = 60; // plan:repeat・plan:finale を探すシードの数（ゲームの数ではない）
  var JACKPOT_TRIES = 200; // 大当たりの見本を探すシードの数（ゲームの数ではない）
  var TIGHT_TRIES = 200; // plan:tight を探すシードの数（ゲームの数ではない。T-306）

  ui.defineScreen('budget', {
    render: renderBudget,
    // 画面を離れるとき：リールのタイマーと鳴っている音を止める（FX1）。演出の状態（budgetFx）は次に描くときに決め直す
    // （「回す」のあとの描き直しも show → leave を通るので、ここでは消さない）
    leave: function () {
      ui.reel.cancel();
      ui.notice.cancel();
      ui.sound.stopAll();
    },
    // （なし）＝2年目の回す前（去年の結果と当たりやすさがある）
    open: openAt('budget', 2),
    presets: {
      // 1年目の回す前（去年の結果がない）
      first: presetAt('budget', 1),
      // 回したあと、大当たり：1年目の予算会議で回して大当たりになるシードを、seed から順に探す
      // 回している途中：1年目の予算会議で「回す」を押した直後（spinBudget は出した。リールは決まった字で止めた静止画。主ボタン「止める」）
      spinning: presetAt('budget', 1, function () {
        ui.act(ui.findAction('spinBudget'));
        budgetFx.mode = 'frozen';
        return view().budgetMeeting.spun;
      }),
      spun: function (seed) {
        for (var s = seed; s < seed + JACKPOT_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(at('budget', 1))) continue;
          ui.act(ui.findAction('spinBudget'));
          if (view().budgetMeeting.jackpot) return true;
        }
        return false;
      },
    },
  });

  ui.defineScreen('plan', {
    render: renderPlan,
    // （なし）＝1年目の開いた直後（T-606 から、おすすめの企画と司会が選ばれた状態で始まる＝docs/api.md 11.3 (r1')。決めて先へが押せる）
    open: openAt('plan', 1),
    presets: {
      // 選び直したところ（T-725）：1年目の企画会議で、おすすめと違う企画（いつもの年と数がちがうもの）と司会を選んだ。出演交渉の数が替わっている
      picked: presetAt('plan', 1, function () {
        var rec = view().plan.recommended;
        view().plan.themes.some(function (t) {
          if (t.id === rec.theme) return false;
          ui.act(ui.findAction('pickTheme', 'theme', t.id));
          return view().plan.odds.tiers.some(function (x) { return x.changed; });
        });
        repick('pickHost', 'host', view().plan.hosts);
        var p = view().plan;
        return p.canProceed && p.odds.tiers.some(function (x) { return x.changed; }) &&
          p.hosts.some(function (h) { return h.picked && h.id !== rec.host; });
      }),
      // 去年と同じ企画を選んだところ（T-725）：2年目の企画会議に去年の企画がまた出ている最初のシードで、それを選ぶ
      repeat: function (seed) {
        return pickWhere(seed, 2, function (t) { return t.repeat < 0; });
      },
      // 大トリ一本勝負を選んだところ（T-725）：決まりの文と「当たりなし」がいちばん多い
      finale: function (seed) {
        return pickWhere(seed, 1, function (t) { return t.id === 'finale'; });
      },
      // 残りが少なく、払えない司会（canPick false）がある企画会議（T-306。宿題 H-034 の (1)(2)）。seed から順に、見本の決まった
      // 進め方（ui.drive）で、そうなる最初の企画会議を探す。T-713 から：条件を落として翌年の予算が減ることがなくなったので、払えない司会が出るのは
      // 前の年に前借りをした年（スポンサーを決まった選び方で落とす tightPick はやめた）。T-607 から：着いたときにおすすめの企画と司会（払える司会）が選ばれているので、そのまま
      // （選んだあとの残りが出る）
      tight: function (seed) {
        for (var s = seed; s < seed + TIGHT_TRIES; s++) {
          ui.newGame(s);
          // T-718：おすすめのままでは、前借りをする年がほとんどなくなったので、お金の残らない決まった操作（ui.spendPick）で進める
          var ok = ui.drive(function (v, st) {
            return st.phase === 'ending' || (st.phase === 'plan' && v.plan.hosts.some(function (h) { return !h.canPick; }));
          }, ui.spendPick);
          if (!ok || ui.app.state.phase !== 'plan') continue;
          return view().plan.canProceed && view().plan.hosts.some(function (h) { return !h.canPick; });
        }
        return false;
      },
    },
  });

  ui.defineScreen('sponsor', {
    render: renderSponsor,
    leave: function () {
      ui.singerInfo.close(); // T-713：指名の歌手のシート
    },
    // （なし）＝1年目の開いた直後（T-606 から、おすすめの社が選ばれた状態で始まる＝docs/api.md 11.3 (r1')）
    open: openAt('sponsor', 1),
    presets: {
      // 1社だけ選んで、ほかの社をまだ選べる：開いたときに選ばれている社を、後ろから1社になるまで外す
      one: presetAt('sponsor', 1, function () {
        var on = function () { return view().sponsor.options.filter(function (o) { return o.picked; }); };
        while (on().length > 1 && ui.act(ui.findAction('toggleSponsor', 'sponsor', on()[on().length - 1].id)));
        return on().length === 1 && view().sponsor.options.some(function (o) { return !o.picked && o.canPick; });
      }),
      // おすすめと違う2社を選んで、ほかが選べない：開いたときに選ばれている社を全部外してから、選ばれていなかった社を view.sponsor.options の
      // 並びの先頭から上限まで選ぶ（回455-1：T-708 から、おすすめがはじめから2社なので、足りない分だけ選ぶ前の作り方では「なし」と同じ絵になった）
      two: presetAt('sponsor', 1, function () {
        var first = view().sponsor.options.filter(function (o) { return o.picked; }).map(function (o) { return o.id; });
        var next = function (test) {
          var o = view().sponsor.options.filter(test)[0];
          return !!o && !!ui.act(ui.findAction('toggleSponsor', 'sponsor', o.id));
        };
        while (next(function (o) { return o.picked; }));
        while (next(function (o) { return !o.picked && o.canPick && first.indexOf(o.id) < 0; }));
        var sp = view().sponsor;
        return sp.options.filter(function (x) { return x.picked; }).length === 2 && sp.options.some(function (x) { return !x.picked && !x.canPick; });
      }),
    },
  });
})();
