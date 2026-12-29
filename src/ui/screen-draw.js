// 5つの抽選の画面 plan（企画）・sponsor（スポンサー）・host（司会）・cast（歌手8組）・stage（演出2つと特別ゲスト）。T-807（骨組み）。
// 企画書17.7、docs/api.md 13節。形の見本は docs/mock/gacha-3.html。部品は src/ui/draw.js、見た目は src/styles/draw.css。
//
// どの画面も同じ形：上の帯（何年目・目標・出る確率・現在地）／真ん中／下の帯（引き直し券の枚数）／いちばん下のボタン（引く前は大きな赤い「〜ガチャ！」、
// 引いたあとは「引き直す」と「次は、〜」）。引く前と引いたあとで、同じ一覧の画面を使う（企画書17.9。T-822）：引く前は薄い色で、その上で結果が決まり、
// 当たった所だけが元の色で光る。行・札の場所も高さも並びも変わらない。次へ行くのは押したときだけ。
// - 押すとエンジンに draw・redraw・proceed を1回出して描き直すだけ。自動では次へ進まない
// - 演出（T-808・T-809）：引いた描き直しで data-stage="playing" の画面（結果を伏せた view・演出を終わらせるボタン）を出し、ui.draw.play で動かす。
//   終わったら（最後まで見た・押した・裏に回した）同じ画面を描き直すと、結果（data-stage="done"）になる。
//   ルーレットは wheelPlay、司会は hostPlay（光が12人の上を走って、当たりの行で止まる）、歌手は castPlay（8つの行が上から1組ずつ、その場で結果に変わる）、
//   演出とゲストは stagePlay（3枚の札が順に、その場で開く）。1つだけの引き直しは、その行・その札だけ。画面いっぱいのカットインは SSR だけ
// - 演出のあいだは、まだ決まっていないものを DOM にも書かない（珍しさ・名前・顔・ひと言・見込み・約束・天井の残り・券のふえた分）
// - 押せるのは actions() にあるものだけ。引き直せない理由は view.draw.redraw.why をそのまま出す
// - 二度押しの守り（ui.draw.guard。D-122）：描いてすぐの指・マウスのタップは受けず、守りのあいだに押されたら数え直す。
//   「引く」や「止める」の連打が「引き直す」「次へ」に当たらず、引き直しで券が2枚減らない
// - 司会は引く前もあとも12人の一覧（view.pool）、演出とゲストは3枚の下にほかの候補の一覧。動くのは一覧の箱だけで、見出し・3枚は上に残る（T-819）
// - 真ん中は .scroll の箱：低い画面で入りきらなくても、下のボタンはいつも画面の中
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;
  var D = ui.draw;

  var WHEEL_MAX = 288; // 円の直径（px）。上限と、低い画面で縮める下限
  var WHEEL_MIN = 80;
  var WHEEL_WIDTH = 0.74; // 画面の幅のうち、円に使う割合
  var STILL_MS = 1300; // 見本の「回っている途中」は、回り始めてからこの時刻の向き
  var FIRST_NOTE = '引き直し券は通算。使わなければ、来年も残る';
  var FIRST_LINES = ['使わなければ、', '来年も残る']; // 1年目のはじめの抽選だけ、券の枚数の横に

  var shownKey = null; // いまの画面と段（引き直しの描き直しで、同じ所かを見る）
  var shown = null; // もう見せた（見せ始めた）引いた結果。ui.app.events の drawn そのもの
  var frozen = null; // 見本の「演出の途中」で止めておくもの { drawn, mark }（なければ null。mark はガチャだけ：open 半分まで開いた・cut カットイン・shake 光っている の所で止める）
  var lastLineup = null; // 最後に見せた8組と見込み { key, lineup }
  var priors = new WeakMap(); // drawn → 引く前に見せていた8組と見込み（演出中の行と見込み、上がった・下がったの元）
  var lastTurn = null; // いま見せている円の向き { key, turn }（引き直しは、ここから回り始める）
  var lastLit = null; // 司会の一覧で、いま光っている行 { key, i }（引き直しの光は、ここから走り始める）
  var held = null; // 1行だけ引き直したとき、一覧を送った位置を残す { key, top }

  function act(type, at) {
    return at === undefined ? ui.findAction(type) : ui.findAction(type, 'at', at);
  }
  // 描いてすぐのタップを受けない onclick
  function tap(fn) {
    return function (e) {
      if (D.guard.blocks(e)) return;
      fn();
    };
  }
  function doing(type, at) {
    return tap(function () { ui.run(act(type, at)); });
  }
  function findBy(list, id) {
    return list.filter(function (x) { return x.id === id; })[0] || null;
  }
  function placeKey(v) {
    return v.phase + ':' + v.year + ':' + v.draw.stage;
  }
  function drawnOf(events) {
    return (events || []).filter(function (e) { return e.type === 'drawn'; })[0] || null;
  }

  // ---- 共通の部品 ----
  function title(text, sub) {
    return [
      el('h2', { class: 'dr-title' }, ui.phrases(text)),
      sub ? el('p', { class: 'dr-sub' }, sub) : null,
    ];
  }
  // 引く前の絵（押しても引ける）
  function pullArt(cls, label, kids) {
    return el('button', { type: 'button', class: cls, 'data-pull': '1', 'aria-label': label, onclick: doing('draw') }, kids);
  }
  function reButton(at, label, can, cls) {
    return el('button', { type: 'button', class: 'dr-re' + (cls ? ' ' + cls : ''), 'data-redraw': String(at), disabled: !can, 'aria-label': label, onclick: doing('redraw', at) });
  }
  // 券の横のひとこと：1年目のはじめの抽選と、1つずつ引き直す抽選（歌手・演出。引き直すボタンに、使ったあとの枚数を書く場所がない）
  function bandNote(v) {
    if (v.phase === 'plan' && v.year === 1 && v.draw.stage === 'ready') return FIRST_LINES;
    if (bandUse(v)) return ['「引き直す」は'];
    return null;
  }
  // 券を使ったあとの枚数「1枚使う 12→11」。全体を引き直す抽選は、ボタンの中に出す（costText）
  function bandUse(v) {
    var r = v.draw.redraw;
    return !DEFS[v.phase].whole && r.after !== null ? r.cost + '枚使う ' + v.tickets + '→' + r.after : null;
  }
  // いちばん下のボタン。whole：全体を引き直す抽選（企画・スポンサー・司会）は「引き直す」を横に並べる
  function foot(v, words, whole) {
    var r = v.draw.redraw;
    var band = v.band || {};
    // whole の理由は、押せないボタンの中に出す（帯には、ふえた券の理由が入る）
    var tickets = D.tickets({ count: v.tickets, from: band.from, gain: band.gain, why: whole ? null : r.why, note: band.gain ? null : bandNote(v), use: bandUse(v) });
    if (v.draw.stage === 'playing') {
      // 押すと、残りを飛ばして結果になる（画面のどこを押しても同じ。playScreen）。D-123
      return el('footer', { class: 'actions dr-foot' }, [
        tickets,
        el('button', { type: 'button', class: 'primary dr-go', 'data-primary': true, 'data-stop': '1', text: v.wheel ? '止める' : v.one ? 'すぐ見る' : '全部開く' }),
      ]);
    }
    if (v.draw.stage === 'ready') {
      return el('footer', { class: 'actions dr-foot' }, [
        tickets,
        el('button', { type: 'button', class: 'primary dr-go pull', 'data-primary': true, 'data-draw': '1', text: words.pull, onclick: doing('draw') }),
      ]);
    }
    var hit = v.wheel && hitOf(v.wheel.options);
    var back = (hit && hit.tickets) || 0; // もらった券を返す分（r.cost に入っている。スポンサー）
    return el('footer', { class: 'actions dr-foot' + (whole ? ' two' : '') + (back || r.why ? ' wide' : '') }, [
      tickets,
      whole
        ? el('button', { type: 'button', class: 'dr-again', 'data-redraw': 'all', disabled: !act('redraw'), onclick: doing('redraw') }, [
          el('strong', { 'data-nowrap': true, text: '引き直す' }),
        ].concat(r.why ? D.whyText(r.why) : costText(v, r.cost - back, back)))
        : null,
      el('button', { type: 'button', class: 'primary dr-go', 'data-primary': true, 'data-next': '1', text: words.next, onclick: doing('proceed') }),
    ]);
  }
  // 引き直しのボタンの2行目：「1枚使う 11→10」。スポンサーは「1枚使う＋もらった3枚を返す 14→10」
  function costText(v, use, back) {
    var part = function (cls, t) { return el('span', { class: cls, 'data-nowrap': true, text: t }); };
    return [
      part('dr-cost', use + '枚使う' + (back ? '＋' : '')),
      back ? part('dr-cost', 'もらった' + back + '枚を返す') : null,
      part('dr-after', v.tickets + '→' + v.draw.redraw.after),
    ];
  }
  // ふえた券（引いたあとの ticketsChanged）：何枚と、だれの何でふえたか
  function gainOf(v, events) {
    var e = (events || []).filter(function (x) { return x.type === 'ticketsChanged'; })[0];
    if (!e || v.draw.stage !== 'done') return null;
    var lines = null;
    if (e.why === 'sponsor' && v.wheel) lines = [hitOf(v.wheel.options).name, 'からもらった'];
    if (e.why === 'ability' && v.lineup) {
      var row = v.lineup.rows.filter(function (r) { return r.singerId === e.singerIds[0]; })[0];
      var many = e.singerIds.length > 1;
      if (row) lines = [findBy(v.singers, row.singerId).name + (many ? 'など' : 'で')]; // 2行目は、使ったあとの枚数（能力の名前と中身は、その歌手の行にある）
    }
    return lines && { count: e.after - e.before, from: e.before, lines: lines };
  }
  function nextLabel(v) {
    var i = v.steps.map(function (s) { return s.state; }).indexOf('now');
    return '次は、' + v.steps[i + 1].label;
  }

  // ---- ルーレット（企画・スポンサー） ----
  function hitOf(options) {
    return options.filter(function (x) { return x.hit; })[0] || null;
  }
  // 飾りに使う、0〜1 の数。いまの遊びの数から作るので、描き直しても同じになる（端末の乱数もエンジンの乱数も使わない）
  function lot(v, n) {
    var x = Math.imul((ui.app.seed >>> 0) + v.year * 101 + v.tickets * 13 + 1 + n * 7919, 2654435761);
    if (n) x = Math.imul(x ^ (x >>> 15), 2654435761) >>> 0; // 続きの番号の数が並ばないように、もう一度まぜる
    return (x >>> 8) / 16777216;
  }
  // 区切りの中のどこで止まるか（真ん中からのずれ）
  function leanOf(v) {
    return (lot(v, 0) - 0.5) * 0.7;
  }
  // 引いたあとの見出し：大きなひと言と「〜は「…」」（ルーレットと司会で同じ形）
  function wonHead(name, hit) {
    return [D.verdict(hit), el('h2', { class: 'dr-title' }, [el('span', { class: 'dr-title-what', 'data-nowrap': true, text: name + 'は' }), el('span', { 'data-nowrap': true, text: '「' + hit.name + '」' })])];
  }
  function wheelBox(v, size, turn, label) {
    var ready = v.draw.stage === 'ready';
    var kids = [D.wheel(v.wheel.options, size, turn), el('span', { class: 'dr-hub' }, ready ? [el('span', { 'data-nowrap': true, text: '回す' })] : null)];
    var box = ready ? pullArt('dr-wheel', label, kids) : el('div', { class: 'dr-wheel', 'data-wheel': v.draw.stage }, kids);
    box.style.width = box.style.height = size + 'px';
    return box;
  }
  // fit：回っているあいだの大きさ { size, top }（止まったあとの画面で測ったもの。止まったときに円が動かない）
  function wheelBody(texts) {
    return function (v, fresh, fit) {
      var options = v.wheel.options;
      var hit = hitOf(options);
      var play = v.draw.stage === 'playing';
      var size = fit ? fit.size : Math.round(Math.min(WHEEL_MAX, (globalThis.innerWidth || 390) * WHEEL_WIDTH));
      var turn = play ? v.turn : D.turnOf(options, leanOf(v));
      var box = wheelBox(v, size, turn, texts.pull);
      // 止まったら、見出しの上に大きなひと言（効き目は、光っている行にある）
      var top = el('div', { class: 'dr-headline' + (hit ? ' won' : play ? ' rolling' : '') }, hit ? wonHead(texts.name, hit) : title(play ? 'どれに止まる？' : texts.title, texts.sub(v)));
      if (fit) top.style.minHeight = fit.top + 'px';
      return {
        top: top,
        main: [box, D.options(options)],
        // 入れたあとに測り、一覧まで送らずに見えるように円を縮める。戻りは決まった大きさ
        after: function (main) {
          var over = main.scrollHeight - main.clientHeight;
          if (over > 0 && !fit) {
            size = Math.max(WHEEL_MIN, size - over);
            main.replaceChild(wheelBox(v, size, turn, texts.pull), box);
            // それでも入りきらない低い画面では、当たった行が見える所まで送る（見出しは送る箱の外にある）
            var row = main.querySelector('.dr-op.hit');
            if (row) main.scrollTop = Math.max(0, row.getBoundingClientRect().bottom + 8 - main.getBoundingClientRect().bottom);
          }
          return { size: size, top: top.getBoundingClientRect().height, turn: turn };
        },
      };
    };
  }

  // ---- 司会 ----
  // 引く前もあとも、珍しい順の12人の一覧。見出しは上に残り（高さはいつも同じ）、一覧の中だけが動く
  function hostBody(v) {
    var pool = v.pool[0];
    var hit = hitOf(pool.items);
    return {
      top: el('div', { class: 'dr-headline' + (hit ? ' won' : '') }, hit
        ? wonHead('司会', hit)
        : v.draw.stage === 'playing' ? title('だれで止まる？') : title('司会ガチャ', ['この中から', el('strong', { text: '1人' }), 'が出る'])),
      main: [D.pool(pool)],
      // 当たった行を、一覧の箱の真ん中あたりに（N は一覧のいちばん下にいる）
      after: function (main) {
        var row = main.querySelector('.dr-op.hit');
        if (row) center(main, row);
        return null;
      },
    };
  }
  function center(main, row) {
    var a = row.getBoundingClientRect();
    var b = main.getBoundingClientRect();
    main.scrollTop += (a.top + a.bottom - b.top - b.bottom) / 2;
  }

  // ---- 歌手（8つの場所の一覧。引く前もあとも同じ行） ----
  // 行の形はどの段でも同じ：顔・3行の字・評価・ボタン（行の高さが変わらない）
  function rowBox(r, cls, who, score, button) {
    return el('li', { class: 'dr-row ' + cls, 'data-at': String(r.at) }, [who, el('span', { class: 'dr-score' }, score), button || el('span')]);
  }
  function posLine(r, rest) {
    return el('span', { class: 'dr-pos fitn' }, [el('span', { class: 'fitn-in' }, [el('b', { text: r.label })].concat(rest))]);
  }
  // said：いま決まったばかりの行。顔の下にひと言（D-129）
  function castRow(v, r, fresh, said) {
    if (!r.singerId) return waitRow(r);
    var s = findBy(v.singers, r.singerId);
    // 合わない理由（初出場など）は、向きの言葉の中に書くので、印では出さない
    var marks = r.marks.filter(function (m) { return m !== r.fitWhy; }).map(function (m) { return el('span', { class: 'dr-mark', text: m }); });
    var fit = r.fitLabel ? el('span', { class: 'dr-fit f-' + r.fit, 'data-fit': String(r.fit), text: r.fitLabel + (r.fitWhy ? '（' + r.fitWhy + '）' : '') }) : el('span', { text: r.note });
    var face = ui.singerFace(s, { size: 'm' });
    var redo = canRedo(v, r.at);
    var row = rowBox(r, 'r-' + r.rarity + ' g-' + r.grade.key + (said ? ' said' : '') + (fresh ? ' fresh' : ''),
      el('button', { type: 'button', class: 'dr-who', 'data-info': r.singerId, 'aria-label': s.name + 'をくわしく見る', onclick: tap(function () { ui.singerInfo.open(r.singerId); }) }, [
        said ? el('span', { class: 'dr-said' }, [face, D.luck(r)]) : face,
        el('span', { class: 'dr-lines' }, [
          posLine(r, [fit].concat(r.ability ? marks : [])),
          el('span', { class: 'dr-name' }, [D.rarity(r.rarity), ui.fitName(s)]),
          el('span', { class: 'dr-ab fitn' }, [el('span', { class: 'fitn-in' }, r.ability
            ? [el('b', { text: r.ability.label }), ' ' + r.ability.text]
            : [s.genreCard].concat(marks.length ? marks : ['・能力なし']))]),
        ]),
      ]),
      [D.grade(r.grade), el('span', { class: 'dr-power', 'data-power': String(r.power), 'data-nowrap': true, text: ui.signed(r.power) })],
      fill(reButton(r.at, s.name + 'を引き直す', redo, r.grade.key === 'weak' ? 'hot' : ''), redoLines(v, redo)));
    row.setAttribute('data-cast', r.singerId);
    return row;
  }
  // まだ決まっていない行（引く前・8組の途中・引き直しの途中）：薄い色で、顔は「？」、場所の名前と合う人だけ
  function waitRow(r) {
    return rowBox(r, 'wait', el('span', { class: 'dr-who' }, [
      el('span', { class: 'dr-q', 'aria-hidden': 'true', text: '？' }),
      el('span', { class: 'dr-lines' }, [
        posLine(r, []),
        el('span', { class: 'dr-name' }, [el('span', { class: 'dr-note', 'data-nowrap': true, text: r.note })]),
        el('span', { class: 'dr-ab', 'aria-hidden': 'true' }),
      ]),
    ]), []);
  }
  // 引き直すボタンの字。券が足りなければ、そう書く（もう引ける人がいないときは、帯に理由が出る）
  function redoLines(v, can) {
    var cost = v.draw.redraw.cost;
    return !can && v.tickets < cost ? ['券が', '足りない'] : ['引き直す', '券' + cost + '枚'];
  }
  // 演出中は、払ったあとの券で決める（actions() は、出た人の能力でふえた券も知っている）
  function canRedo(v, at) {
    return v.draw.stage === 'playing' ? v.tickets >= v.draw.redraw.cost : !!act('redraw', at);
  }
  function fill(button, lines) {
    lines.forEach(function (t) { button.appendChild(el('span', { 'data-nowrap': true, text: t })); });
    return button;
  }
  // 当たり（SR 以上）の数
  function hitCount(L) {
    var list = L.rarities.filter(function (x) { return Dopa.gacha.isAtLeast(x.rarity, Dopa.config.gacha.pity.floor); });
    return el('span', { class: 'dr-count', 'data-count': '1' }, list.map(function (x, i) { return (i ? '・' : '') + x.rarity + ' ' + x.count; }));
  }
  // 約束の残りと、SR 以上が必ず出るまでの回数
  function castNews(v) {
    var L = v.lineup;
    var p = L.promise;
    var lack = p ? p.need - p.now : 0;
    return el('p', { class: 'dr-news fitn' }, [el('span', { class: 'fitn-in' }, [
      p ? el('span', { 'data-promise': String(p.now), 'data-nowrap': true }, ['約束の' + p.label + ' ', el('strong', { text: lack > 0 ? 'あと' + lack + '組' : 'そろった' })]) : null,
      L.pityLeft ? el('span', { 'data-pity': String(L.pityLeft), 'data-nowrap': true }, ['あと', el('strong', { text: L.pityLeft + '回' }), '引き直すと ' + Dopa.config.gacha.pity.floor + '以上']) : null,
    ])]);
  }
  // 引く前（と8組の途中）の、今年の決まり：企画・司会・約束・夏フェス1位
  function yearRules(v) {
    var L = v.lineup;
    var pick = findBy(v.singers, L.pickupId);
    var host = v.policy.host && findBy(Dopa.config.plan.hosts, v.policy.host.id);
    var part = function (label, kids) { return el('span', { 'data-nowrap': true }, [el('b', { text: label })].concat(kids)); };
    return [
      v.policy.theme ? [part('企画', [v.policy.theme.text])] : null,
      host ? [part('司会', [host.short + '。' + Dopa.plan.textOf(host, 'text')])] : null,
      L.promise || pick
        ? [L.promise ? part('約束', [L.promise.label + 'を' + L.promise.need + '組']) : null, pick ? part('夏フェス1位', [ui.singerFace(pick, { size: 's' }), el('span', { 'data-sname': pick.id, text: pick.name })]) : null]
        : null,
    ].filter(Boolean).map(function (kids) { return el('p', { class: 'dr-rule fitn' }, [el('span', { class: 'fitn-in' }, kids)]); });
  }
  var openHow = tap(function () { ui.singerInfo.open('how'); });
  function castBody(v, fresh) {
    var L = v.lineup;
    var before = L.forecast.average === null;
    var kids = before
      ? [el('h2', { class: 'dr-title', 'data-nowrap': true }, ['歌手ガチャ', el('small', { text: Dopa.config.gacha.pity.floor + '以上が1組確定' })])].concat(yearRules(v))
      : D.goal(L.forecast, v.draw.stage === 'done' ? v.prior : null, hitCount(L)).concat(castNews(v));
    return {
      top: el('div', { class: 'dr-sum' + (before ? ' rules' : '') }, [el('div', null, kids), D.howButton(openHow)]),
      list: true,
      main: [el('ol', { class: 'dr-list', 'aria-label': '出場する' + L.rows.length + '組（歌う順）' }, L.rows.map(function (r) { return castRow(v, r, fresh === r.at, v.again === r.at); }))],
    };
  }

  // 結果を伏せた view：引いた所のほかは引き直す前のまま、見込み・約束・天井は前に見せた数（8組まとめてなら、引く前と同じ）
  function veilCast(v, drawn) {
    var L = v.lineup;
    var one = drawn.at !== null;
    var prior = priors.get(drawn) || null;
    return Object.assign({}, v, {
      tickets: drawn.tickets.after,
      draw: veilDraw(v),
      one: one,
      lineup: {
        rows: L.rows.map(function (r, i) {
          return one && r.at !== drawn.at ? (prior ? prior.rows[i] : r) : { at: r.at, key: r.key, label: r.label, note: r.note, good: r.good, bad: r.bad, singerId: null };
        }),
        forecast: one && prior ? prior.forecast : { average: null, target: L.forecast.target },
        rarities: one && prior ? prior.rarities : [],
        promise: one && prior ? prior.promise : one || !L.promise ? null : { label: L.promise.label, need: L.promise.need, now: 0 },
        pityLeft: one && prior ? prior.pityLeft : null,
        pickupId: L.pickupId,
      },
    });
  }
  // 1行だけの引き直し：一覧は押した所から動かさない。その行が端で切れていたときだけ、全部見える所まで送る
  function stay(main, at) {
    if (held) main.scrollTop = held.top;
    var row = main.querySelector('.dr-row[data-at="' + at + '"]').getBoundingClientRect();
    var box = main.getBoundingClientRect();
    main.scrollTop += Math.min(0, row.top - box.top) || Math.max(0, row.bottom + 1 - box.bottom);
  }
  // SSR の1組のカットイン。大トリだけは「大トリは……」
  function castCut(v, r) {
    var s = findBy(v.singers, r.singerId);
    return D.cutin({
      rarity: r.rarity,
      luck: r.luck,
      label: r.at === v.lineup.rows.length - 1 ? r.label + 'は……' : r.label + 'に',
      name: s.name,
      sid: s.id,
      face: ui.singerFace(s, { size: 'x' }),
      sub: [s.genreCard, r.ability ? '能力：' + r.ability.label : null],
    });
  }
  // 行をその場で結果に変える（前の行のひと言は消す。いま決まった行にだけ付く）
  function openPod(v, box, r) {
    var last = box.parentNode.querySelector('.dr-row.said');
    if (last) swapRow(v, last, v.lineup.rows[Number(last.getAttribute('data-at'))], false);
    swapRow(v, box, r, true).classList.add('open');
  }
  function swapRow(v, box, r, said) {
    var row = castRow(v, r, false, said);
    box.parentNode.replaceChild(row, box);
    ui.fitNames(row);
    return row;
  }
  var OOTORI_SHAKE_MS = 700; // 最後の大トリは、長めに光らせて待つ
  function castPlay(root, v, drawn, still) {
    var one = drawn.at !== null;
    var rows = one ? [v.lineup.rows[drawn.at]] : v.lineup.rows;
    var items = rows.map(function (r, i) { return itemOf(r, one, i === rows.length - 1 ? OOTORI_SHAKE_MS : 0); });
    var hidden = veilCast(v, drawn);
    var shownRows = Object.assign({}, hidden, { lineup: v.lineup }); // 開いた行だけを、この view で描く（券は払ったあとの数のまま）
    var made = build(root, hidden, null, null);
    if (one) stay(made.main, drawn.at);
    return flipPlay(made, {
      items: items,
      one: one,
      still: still,
      box: function (i) { return made.main.querySelector('.dr-row[data-at="' + rows[i].at + '"]'); },
      cutin: function (i) { return castCut(v, rows[i]); },
      open: function (i, box) { openPod(shownRows, box, rows[i]); },
    });
  }
  // 順に開くものの1つ：珍しさ・カットインの長さ（SSR だけ）・光る長さ（0 ならふつう）。wait は、まとめて引くときだけ
  function itemOf(x, one, wait) {
    return { rarity: x.rarity, cut: (one ? D.cutMs.one : D.cutMs.many)[x.rarity] || 0, shake: one ? 0 : wait };
  }
  // 順に開く演出を、画面 made（build の戻り）の上で動かす。歌手と演出に共通。o：
  //   items・one・still … ui.draw.flip と同じ　box(i) … i 番目の行・札　cutin(i) … カットイン　open(i, box) … 開いた形にする
  function flipPlay(made, o) {
    var screen = made.screen;
    var items = o.items;
    var cut = null;
    ui.fitNames(screen);
    var f = D.flip({
      items: items,
      one: o.one,
      still: !!o.still,
      on: {
        shake: function (i) {
          var box = o.box(i);
          box.classList.add('lit');
          if (!o.one) keepIn(made.main, box);
        },
        cut: function (i) { cut = addCut(screen, o.cutin(i)); },
        open: function (i) {
          if (cut) cut.remove();
          cut = null;
          o.open(i, o.box(i));
        },
      },
    });
    // 見本で止める時刻：open は半分まで開いた所、cut は最初の SSR（なければ最初）のカットイン、shake は光り始め
    f.still = function (mark) {
      var i = mark === 'cut' ? Math.max(0, items.findIndex(function (x) { return x.rarity === 'SSR'; })) : mark === 'open' ? Math.ceil(items.length / 2) - 1 : 0;
      f.frame(f.at[mark][i] + 1);
    };
    f.screen = screen;
    f.done = function (how) {
      var key = f.rest();
      reveal();
      if (key && !how.silent) D.land(key);
    };
    return f;
  }
  function addCut(screen, cut) {
    screen.appendChild(cut);
    ui.fitNames(cut);
    return cut;
  }
  // 低い画面では、いま開く行が見える所まで一覧を送る（札は送る箱の外にあるので動かない）
  function keepIn(main, box) {
    if (!main.contains(box)) return;
    var a = box.getBoundingClientRect();
    var b = main.getBoundingClientRect();
    main.scrollTop += Math.min(0, a.top - 4 - b.top) || Math.max(0, a.bottom + 4 - b.bottom);
  }

  // ---- 司会の演出：光が12人の上を走り、当たった人の行で止まる（SSR だけカットイン） → その行だけが元の色で光る ----
  var HOST_CUT_MS = 1600;
  var HOST_STILL_MS = 700; // 見本の「光が走っている途中」
  function hostPlay(root, v, drawn, still) {
    var h = v.tiles[0];
    var made = build(root, veilGacha(v, drawn, true), null, null);
    var rows = made.main.querySelectorAll('.dr-op');
    var end = v.pool[0].items.indexOf(hitOf(v.pool[0].items));
    var key = wheelKey(v);
    var from = lastLit && lastLit.key === key ? lastLit.i : 0;
    var r = D.sweep(rows.length, from, end);
    var run = D.sweepFrame(r, function (i) {
      var old = made.main.querySelector('.dr-op.lit');
      if (old) old.classList.remove('lit');
      rows[i].classList.add('lit');
      center(made.main, rows[i]);
    }, still);
    var cut = null;
    var show = {
      screen: made.screen,
      ms: r.ms + (h.rarity === 'SSR' ? HOST_CUT_MS : 0),
      frame: function (ms) {
        run(ms);
        if (h.rarity !== 'SSR' || ms < r.ms || cut) return;
        cut = addCut(made.screen, D.cutin({ rarity: h.rarity, luck: h.luck, label: '今年の司会は……', name: h.name, face: ui.singerFace({ genre: h.color, face: h.face }, { size: 'x' }), sub: [h.job, h.ability ? '能力：' + h.ability : null] }));
        if (!still) D.land(h.rarity);
      },
      still: function (mark) { show.frame(mark === 'cut' ? r.ms : HOST_STILL_MS); },
      done: function (how) {
        reveal();
        if (!cut && !how.silent) D.land(h.rarity);
      },
    };
    ui.fitNames(made.screen);
    return show;
  }

  // ---- 演出2つと特別ゲスト ----
  var TILE_KIND = { stage: '演出', guest: '特別ゲスト' };
  var GUEST_SHAKE_MS = 1000; // 3枚の最後。来るかどうかを、長めに待つ
  // 札の名前の分け方。来なかった札と、切れのよい所がないカタカナだけの名前は、分けずに幅を詰める
  function tileLines(t) {
    return t.none || /^[ァ-ヶー]+$/.test(t.name) ? [t.name] : ui.nameLines(t.name);
  }
  function tileKind(t) {
    return el('span', { class: 'dr-tile-kind', 'data-nowrap': true, text: TILE_KIND[t.kind] });
  }
  function redoTile(v, t, label) {
    var can = canRedo(v, t.at);
    return fill(reButton(t.at, label, can), redoLines(v, can));
  }
  // 札の中身と、まだ開いていない札（wait。薄い色の「？」。大きさは同じ）
  function tileKids(v, t) {
    return [
      el('span', { class: 'dr-tile-head' }, [tileKind(t), D.rarity(t.rarity)]),
      D.luck(t),
      D.nameBox(t.name, null, 'dr-tile-name', tileLines(t)),
      el('span', { class: 'dr-tile-text' }, ui.words(t.text)),
      redoTile(v, t, t.name + 'を引き直す'),
    ].filter(Boolean);
  }
  function tileClass(t) {
    return 'dr-tile r-' + t.rarity + (t.none ? ' none' : '');
  }
  function tileBox(v, t, fresh) {
    if (t.wait) return el('li', { class: 'dr-tile wait', 'data-at': String(t.at) }, [el('span', { class: 'dr-tile-head' }, [tileKind(t)]), el('span', { class: 'dr-q', 'aria-hidden': 'true', text: '？' })]);
    return el('li', { class: tileClass(t) + (fresh === t.at ? ' fresh' : ''), 'data-at': String(t.at), 'data-tile': t.id }, tileKids(v, t));
  }
  function openTile(v, box, t) {
    box.textContent = '';
    box.className = tileClass(t) + ' open';
    box.setAttribute('data-tile', t.id);
    tileKids(v, t).forEach(function (n) { box.appendChild(n); });
    ui.fitNames(box);
  }
  // 3枚の並びと、その下のほかの候補の一覧。動くのは一覧だけ。引く前・途中・あとで、札の場所は同じ。
  // 一覧に出さないのは、開いた札で見せているものだけ：途中では、まだ開いていないものも一覧に残る（抜けた行から分からないように）
  function tilesBody(v, head, tiles, fresh) {
    var open = tiles.filter(function (t) { return !t.wait; }).map(function (t) { return t.id; });
    return {
      keep: true,
      top: el('div', { class: 'dr-tilebox' }, [el('h2', { class: 'dr-title', 'data-nowrap': true, text: head })].concat(
        D.goal(v.lineup && v.lineup.forecast, v.draw.stage === 'done' ? v.prior : null),
        el('ol', { class: 'dr-tiles', 'aria-label': '演出と特別ゲスト' }, tiles.map(function (t) { return tileBox(v, t, fresh); })),
      )),
      main: v.pool.map(function (g) {
        return el('section', { class: 'dr-rest', 'data-rest': g.key }, [
          el('h3', { 'data-nowrap': true, text: (open.length ? 'ほかの' : '出るかもしれない') + g.label }),
          D.pool(g, open),
        ]);
      }).concat(el('p', { class: 'dr-sub', text: FIRST_NOTE })),
    };
  }
  function stagePlay(root, v, drawn, still) {
    var one = drawn.at !== null;
    var list = one ? [v.tiles[drawn.at]] : v.tiles;
    var items = list.map(function (t) { return itemOf(t, one, t.kind === 'guest' ? GUEST_SHAKE_MS : 0); });
    var hidden = veilGacha(v, drawn, one);
    var prior = priors.get(drawn);
    hidden.tiles = v.tiles.map(function (t) { return one && t.at !== drawn.at ? t : { at: t.at, kind: t.kind, wait: true }; });
    if (prior) hidden.lineup = { forecast: prior.forecast };
    var made = build(root, hidden, null, null);
    if (held) made.main.scrollTop = held.top;
    return flipPlay(made, {
      items: items,
      one: one,
      still: still,
      box: function (i) { return made.screen.querySelector('.dr-tile[data-at="' + list[i].at + '"]'); },
      cutin: function (i) {
        var t = list[i];
        return D.cutin({ rarity: t.rarity, luck: t.luck, label: t.kind === 'guest' ? '特別ゲストが来る！' : TILE_KIND.stage, name: t.name, lines: tileLines(t), sub: [ui.words(t.text)] });
      },
      open: function (i, box) { openTile(hidden, box, list[i]); },
    });
  }
  var STAGE_WAIT = [{ at: 0, kind: 'stage', wait: true }, { at: 1, kind: 'stage', wait: true }, { at: 2, kind: 'guest', wait: true }]; // 引く前の3枚（view の tiles は空）
  function stageBody(v, fresh) {
    var done = v.draw.stage === 'done';
    return tilesBody(v, done || v.one ? '演出とゲストが決まった' : '演出・ゲストガチャ', v.draw.stage === 'ready' ? STAGE_WAIT : v.tiles, fresh);
  }

  // ---- 5つの画面（play：引いたときに見せる演出） ----
  var DEFS = {
    plan: {
      play: wheelPlay,
      whole: true,
      pull: 'ルーレットを回す！',
      body: wheelBody({
        name: '企画',
        pull: '企画のルーレットを回す',
        title: '企画ルーレット',
        sub: function (v) {
          return [el('span', { class: 'phrase', text: 'この中から1つ。' }), el('span', { class: 'phrase' }, ['今年の空気：', el('strong', { text: v.air.label })])];
        },
      }),
    },
    sponsor: {
      play: wheelPlay,
      whole: true,
      pull: 'ルーレットを回す！',
      body: wheelBody({
        name: 'スポンサー',
        pull: 'スポンサーのルーレットを回す',
        title: 'スポンサールーレット',
        sub: function () { return [el('span', { class: 'phrase', text: 'この中から1つ。' }), el('span', { class: 'phrase' }, ['大きい会社ほど', el('strong', { text: '約束' }), 'がある'])]; },
      }),
    },
    host: { play: hostPlay, whole: true, pull: '司会ガチャを引く！', body: hostBody },
    cast: { play: castPlay, pull: function (v) { return v.lineup.rows.length + '組まとめてガチャ！'; }, next: function (v) { return 'この' + v.lineup.rows.length + '組で決まり'; }, body: castBody },
    stage: { play: stagePlay, pull: '3つまとめてガチャ！', next: function () { return 'これで決まり！ 本番へ'; }, body: stageBody },
  };

  function wheelKey(v) {
    return v.phase + ':' + v.year;
  }
  // 結果を伏せた draw：使ったあとの枚数と引き直せない理由は、ふえた券が分かるので入れない
  function veilDraw(v) {
    var r = v.draw.redraw;
    return Object.assign({}, v.draw, { stage: 'playing', redraw: { can: r.can, cost: r.cost, after: null, why: null } });
  }
  // 結果を伏せた view：券はふえる前の数、当たりの印とひと言なし。回り始めの円の向き turn を足す
  function veil(v, drawn) {
    return Object.assign({}, v, {
      tickets: drawn.tickets.after,
      draw: veilDraw(v),
      wheel: { options: unhit(v.wheel.options) },
      turn: lastTurn && lastTurn.key === wheelKey(v) ? lastTurn.turn : 0,
    });
  }

  function unhit(list) {
    return list.map(function (x) { return Object.assign({}, x, { hit: false, luck: null }); });
  }

  // 司会と演出の、結果を伏せた view（引いたもの・見込み・一覧の当たりの印は入れない）。one：1つだけ引く
  function veilGacha(v, drawn, one) {
    return Object.assign({}, v, { tickets: drawn.tickets.after, draw: veilDraw(v), one: one, tiles: null, lineup: null,
      pool: v.pool && v.pool.map(function (g) { return Object.assign({}, g, { items: unhit(g.items) }); }) });
  }

  // 画面を1つ組んで root に入れる。戻り { screen, top, main, keep（1つだけの引き直しで、送った位置を残す）, fit }
  function build(root, v, fresh, fit) {
    var def = DEFS[v.phase];
    var b = def.body(v, typeof fresh === 'number' ? fresh : null, fit);
    var main = el('div', { class: 'dr-main scroll' + (b.list ? ' list' : '') + (fresh === 'all' ? ' fresh' : '') }, b.main);
    var screen = el('div', { class: 'screen fit dr dr-' + v.phase + (v.draw.stage === 'playing' && v.one === false ? ' all' : ''), 'data-stage': v.draw.stage }, [
      D.head(v, tap(function () { ui.singerInfo.open('odds'); })),
      b.top || null,
      main,
      foot(v, { pull: typeof def.pull === 'function' ? def.pull(v) : def.pull, next: (def.next || nextLabel)(v) }, def.whole),
    ]);
    root.appendChild(screen);
    return { screen: screen, top: b.top || null, main: main, keep: !!(b.list || b.keep), fit: b.after ? b.after(main) : null };
  }

  // 終わったあと：同じ画面を描き直すと結果になる（shown に覚えてあるので、もう回らない）
  function reveal() {
    frozen = null;
    ui.show(ui.app.state.phase);
  }
  // 演出の画面。画面のどこを押しても終わる（出た直後の二度押しは受けない）。still：見本の静止画（動かさない）
  function playScreen(root, v, drawn, still) {
    var show = DEFS[v.phase].play(root, v, drawn, still);
    show.screen.addEventListener('click', function (e) {
      if (e.target.closest('[data-sound]')) return; // 音の切りかえでは終わらない
      e.stopPropagation();
      if (D.guard.blocks(e)) return;
      if (still) reveal();
      else D.play.stop();
    }, true);
    if (still) return show.still(still.mark);
    show.screen.classList.add('live');
    D.play.start({ name: 'draw:' + v.phase, ms: show.ms, root: show.screen, frame: show.frame, done: show.done });
  }
  function wheelPlay(root, v, drawn) {
    var end = build(root, v, null, null); // 止まったあとの画面を先に組んで、円の大きさを決める
    root.removeChild(end.screen);
    var hidden = veil(v, drawn);
    var made = build(root, hidden, null, end.fit);
    var box = made.screen.querySelector('.dr-wheel');
    var r = D.roll(v.wheel.options, hidden.turn, end.fit.turn);
    return {
      screen: made.screen,
      ms: r.ms,
      frame: D.rollFrame(box, r),
      still: function () {
        var g = box.querySelector('.dr-turn');
        var turn = (r.at(STILL_MS) % 360).toFixed(2);
        g.setAttribute('data-turn', turn);
        g.setAttribute('transform', 'rotate(' + turn + ')');
      },
      done: function (how) {
        reveal();
        if (!how.silent) D.land(hitOf(v.wheel.options).rarity);
      },
    };
  }

  function remember(v) {
    lastLineup = v.lineup && v.lineup.forecast.average !== null ? { key: wheelKey(v), lineup: v.lineup } : null;
    var i = v.phase === 'host' ? v.pool[0].items.indexOf(hitOf(v.pool[0].items)) : -1;
    lastLit = i < 0 ? null : { key: wheelKey(v), i: i };
  }

  function render(root, ctx) {
    var v = Dopa.engine.view(ui.app.state);
    // いま引いた場所（1つだけの引き直し。遊んでいるときだけ、そこを一度はねさせる）
    var drawn = drawnOf(ctx.events);
    var first = !!drawn && drawn !== shown;
    shown = drawn;
    var still = drawn && frozen && drawn === frozen.drawn ? frozen : null;
    var one = !!drawn && drawn.at !== null;
    if (drawn && v.lineup && !priors.has(drawn) && lastLineup && lastLineup.key === wheelKey(v)) priors.set(drawn, lastLineup.lineup);
    var moving = ui.motion.active(); // 券の数を動かして見せるか（見本は動かさない）
    if (drawn && (still || (first && D.play.can()))) {
      v.band = { from: moving ? drawn.tickets.before : null };
      playScreen(root, v, drawn, still);
    } else {
      var live = !!drawn && moving;
      var gain = gainOf(v, ctx.events);
      v.band = { from: gain && moving ? gain.from : null, gain: gain };
      v.again = one ? drawn.at : null;
      var prior = one ? priors.get(drawn) : null;
      if (prior) v.prior = prior.forecast;
      remember(v);
      var made = build(root, v, live ? (drawn.at === null ? 'all' : drawn.at) : null, null);
      if (v.wheel) {
        lastTurn = { key: wheelKey(v), turn: made.fit.turn };
        if (live && first) D.land(hitOf(v.wheel.options).rarity); // 回さずに結果を出したとき
      }
      D.guard.watch(made.screen);
      ui.fitNames(made.screen);
      shownKey = placeKey(v);
      if (made.keep && held && held.key === shownKey) made.main.scrollTop = held.top;
      if (made.keep && one && v.phase === 'cast') stay(made.main, drawn.at);
    }
    held = null;
    D.guard.reset();
    ui.singerInfo.flush();
  }

  function leave() {
    D.play.cancel();
    var main = document.querySelector('#app .dr-main');
    held = main ? { key: shownKey, top: main.scrollTop } : null;
  }

  // 二度押しの守りを数え始めた時刻（描いたとき。守りのあいだに押されたら、そのとき。自己テストが、二度押しの守りを確かめる）
  ui.drawShownAt = function () {
    return D.guard.at();
  };

  // 見本の「演出の途中」（frozen。自己テストが、確かめたあとに元の静止画へ戻す）。渡すと入れかえる
  ui.drawFrozen = function (still) {
    if (still !== undefined) frozen = still;
    return frozen;
  };

  // 演出の札1枚（自己テストが、全部の名前の折れ方を確かめる）
  ui.drawTile = function (v, t) {
    return tileBox(v, t, null);
  };

  // ---- 見本 ----
  var SEARCH = 60; // 見本の形になるまで、順に試すシードの数
  var YEAR = 2; // 見本の年（1年目だけのひとことが出ない年）
  function at(phase, stage, year) {
    return function (v, s) { return s.phase === phase && v.draw.stage === stage && v.year === (year || YEAR); };
  }
  function made(until, pick, then) {
    return function (seed) {
      ui.newGame(seed);
      if (!ui.drive(until, pick)) return false;
      if (then) then();
      return true;
    };
  }

  // ルーレットが、その珍しさに止まった形
  function stoppedOn(phase, rarity) {
    return function (v, s) { return at(phase, 'done')(v, s) && hitOf(v.wheel.options).rarity === rarity; };
  }

  ui.defineScreen('plan', {
    render: render,
    leave: leave,
    open: ui.openAt('plan', 1),
    // ssr：SSR に止まった形。first：1年目のはじめての抽選（券は来年も残る、のひとことが枚数の横に出る）。spinning：回っている途中の静止画（「止める」で結果になる）
    presets: { ready: made(at('plan', 'ready')), done: made(at('plan', 'done')), first: made(at('plan', 'ready', 1)), spinning: made(at('plan', 'ready'), null, function () {
      ui.act(act('draw'));
      ui.drawFrozen({ drawn: drawnOf(ui.app.events) });
    }), ssr: function (seed) { return ui.findSeed(seed, SEARCH, stoppedOn('plan', 'SSR')) !== null; } },
  });
  // gain：SSR に止まって、券がいちばんふえた形。miss：N に止まった形
  // broke：引き直せない形（企画の引き直しで券を使い切り、スポンサーからもらった分しかない。引き直しには＋1枚いる）
  ui.defineScreen('sponsor', {
    render: render,
    leave: leave,
    open: ui.openAt('sponsor', 1),
    presets: {
      ready: made(at('sponsor', 'ready')),
      done: made(at('sponsor', 'done')),
      spinning: made(at('sponsor', 'ready'), null, function () {
        ui.act(act('draw'));
        ui.drawFrozen({ drawn: drawnOf(ui.app.events) });
      }),
      gain: function (seed) { return ui.findSeed(seed, SEARCH, stoppedOn('sponsor', 'SSR')) !== null; },
      miss: function (seed) { return ui.findSeed(seed, SEARCH, stoppedOn('sponsor', 'N')) !== null; },
      broke: made(function (v, s) { return at('sponsor', 'done')(v, s) && !v.draw.redraw.can; }, function (s, acts) {
        return s.phase === 'plan' ? acts.filter(function (a) { return a.type === 'redraw'; })[0] || null : null;
      }),
    },
  });
  ui.defineScreen('host', { render: render, leave: leave, open: ui.openAt('host', 1), presets: {
    ready: made(at('host', 'ready')),
    // done：能力のある人が当たった形。none：能力のない N の人（一覧のいちばん下で光る）
    done: function (seed) {
      return ui.findSeed(seed, SEARCH, function (v, s) { return at('host', 'done')(v, s) && !!v.tiles[0].ability; }) !== null;
    },
    none: function (seed) {
      return ui.findSeed(seed, SEARCH, function (v, s) { return at('host', 'done')(v, s) && !v.tiles[0].ability; }) !== null;
    },
    // 光が一覧の上を走っている静止画
    spinning: made(at('host', 'ready'), null, function () {
      ui.act(act('draw'));
      ui.drawFrozen({ drawn: drawnOf(ui.app.events), mark: 'shake' });
    }),
    // SSR のカットインの静止画
    ssr: function (seed) {
      for (var i = 0; i < SEARCH; i++) {
        if (!made(at('host', 'ready'))(seed + i)) continue;
        ui.act(act('draw'));
        var drawn = drawnOf(ui.app.events);
        if (drawn.items[0].rarity !== 'SSR') continue;
        ui.drawFrozen({ drawn: drawn, mark: 'cut' });
        return true;
      }
      return false;
    },
  } });
  ui.defineScreen('cast', {
    render: render,
    leave: leave,
    open: ui.openAt('cast', 1),
    presets: {
      ready: made(at('cast', 'ready')),
      done: made(at('cast', 'done')),
      // 券を使い切ったあと：8組を引いてから、引き直せる行を上から順に引き直し続けて0枚にする
      broke: made(function (v, s) { return s.phase === 'cast' && v.draw.stage === 'done' && v.tickets === 0; }, function (s, acts) {
        var list = s.phase === 'cast' ? acts.filter(function (a) { return a.type === 'redraw'; }) : [];
        return list.length ? list[s.tickets % list.length] : null;
      }),
      // 「出る確率」のシートを開いた形
      sheet: made(at('cast', 'done'), null, function () { ui.singerInfo.queue('odds'); }),
      // 「ポジションの見方」のシートを開いた形
      how: made(at('cast', 'done'), null, function () { ui.singerInfo.queue('how'); }),
      // 8組の途中：半分まで決まった静止画
      spinning: made(at('cast', 'ready'), null, function () {
        ui.act(act('draw'));
        ui.drawFrozen({ drawn: drawnOf(ui.app.events), mark: 'open' });
      }),
      // SSR のカットインの静止画
      ssr: function (seed) {
        for (var i = 0; i < SEARCH; i++) {
          if (!made(at('cast', 'ready'))(seed + i)) continue;
          ui.act(act('draw'));
          var drawn = drawnOf(ui.app.events);
          if (!drawn.items.some(function (x) { return x.rarity === 'SSR'; })) continue;
          ui.drawFrozen({ drawn: drawn, mark: 'cut' });
          return true;
        }
        return false;
      },
      // いちばん長い名前
      long: function (seed) {
        var name = ui.params.name;
        ui.params.name = 'long';
        try {
          return made(at('cast', 'done'))(seed);
        } finally {
          ui.params.name = name;
        }
      },
      // 8組の中に、券がふえる能力の歌手がいた
      gain: function (seed) {
        return ui.findSeed(seed, SEARCH, function (v, s) { return at('cast', 'done')(v, s) && !!gainOf(v, ui.app.events); }) !== null;
      },
      // 約束の組がまだ足りない
      promise: function (seed) {
        return ui.findSeed(seed, SEARCH, function (v, s) {
          return at('cast', 'done')(v, s) && !!v.lineup.promise && v.lineup.promise.now < v.lineup.promise.need;
        }) !== null;
      },
      // 1行の引き直しの途中（その行だけ「？」。見込みは前のまま）
      again: made(at('cast', 'done'), null, function () {
        remember(Dopa.engine.view(ui.app.state));
        ui.act(act('redraw', 2));
        ui.drawFrozen({ drawn: drawnOf(ui.app.events), mark: 'shake' });
      }),
      // 1行を引き直したあと（その行にだけ、ひと言）
      redone: made(at('cast', 'done'), null, function () {
        remember(Dopa.engine.view(ui.app.state));
        ui.act(act('redraw', 2));
      }),
      // 8組が決まって、目標に届く見込み
      reach: function (seed) {
        return ui.findSeed(seed, SEARCH, function (v, s) { return at('cast', 'done')(v, s) && v.lineup.forecast.reach; }) !== null;
      },
      // 引き直して、見込みが下がったあと
      down: function (seed) {
        for (var i = 0; i < SEARCH; i++) {
          if (!made(at('cast', 'done'))(seed + i)) continue;
          var v = Dopa.engine.view(ui.app.state);
          remember(v);
          ui.act(act('redraw', v.lineup.rows.length - 1));
          if (Dopa.engine.view(ui.app.state).lineup.forecast.average < v.lineup.forecast.average) return true;
        }
        return false;
      },
    },
  });
  ui.defineScreen('stage', { render: render, leave: leave, open: ui.openAt('stage', 1), presets: {
    ready: made(at('stage', 'ready')),
    // 特別ゲストが来た年と、来ない年
    done: function (seed) {
      return ui.findSeed(seed, SEARCH, function (v, s) { return at('stage', 'done')(v, s) && !v.tiles.some(function (t) { return t.none; }); }) !== null;
    },
    none: function (seed) {
      return ui.findSeed(seed, SEARCH, function (v, s) { return at('stage', 'done')(v, s) && v.tiles.some(function (t) { return t.none; }); }) !== null;
    },
    // 券を使い切ったあと
    broke: made(function (v, s) { return at('stage', 'done')(v, s) && v.tickets === 0; }, function (s, acts) {
      return s.phase === 'stage' ? acts.filter(function (a) { return a.type === 'redraw'; })[s.tickets % 3] || null : null;
    }),
    // 3枚の途中：2枚目まで開いた静止画
    spinning: made(at('stage', 'ready'), null, function () {
      remember(Dopa.engine.view(ui.app.state));
      ui.act(act('draw'));
      ui.drawFrozen({ drawn: drawnOf(ui.app.events), mark: 'open' });
    }),
    // 特別ゲストだけの引き直しの途中（ほかの2枚と見込みは前のまま）
    again: made(at('stage', 'done'), null, function () {
      remember(Dopa.engine.view(ui.app.state));
      ui.act(act('redraw', 2));
      ui.drawFrozen({ drawn: drawnOf(ui.app.events), mark: 'shake' });
    }),
  } });
})();
