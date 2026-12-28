// 5つの抽選の画面 plan（企画）・sponsor（スポンサー）・host（司会）・cast（歌手8組）・stage（演出2つと特別ゲスト）。T-807（骨組み）。
// 企画書17.7、docs/api.md 13節。形の見本は docs/mock/gacha-3.html。部品は src/ui/draw.js、見た目は src/styles/draw.css。
//
// どの画面も同じ形：上の帯（何年目・目標・出る確率・現在地）／真ん中／下の帯（引き直し券の枚数）／いちばん下のボタン（引く前は大きな赤い「〜を引く！」、
// 引いたあとは「引き直す」と「次は、〜」）。引いたあとも画面は変わらない（円も全部の候補も残る。次へ行くのは押したときだけ）。
// - 押すとエンジンに draw・redraw・proceed を1回出して描き直すだけ。自動では次へ進まない
// - 演出（T-808・T-809）：引いた描き直しで data-stage="playing" の画面（結果を伏せた view・演出を終わらせるボタン）を出し、ui.draw.play で動かす。
//   終わったら（最後まで見た・押した・裏に回した）同じ画面を描き直すと、結果（data-stage="done"）になる。
//   ルーレットは wheelPlay、歌手は castPlay（8連は 機械 → 玉が順に開く → リスト。1行の引き直しは、リストのままその行だけ）、
//   司会は hostPlay（機械 → 大きな玉 → カットイン）、演出とゲストは stagePlay（3枚が順に開く。1枚の引き直しは、その札だけ）
// - 演出のあいだは、まだ開いていないものを DOM にも書かない（名前・顔・ひと言・見込み・約束・天井の残り・券のふえた分）。玉の色だけは見本どおり先に出る
// - 押せるのは actions() にあるものだけ。引き直せない理由は view.draw.redraw.why をそのまま出す
// - 二度押しの守り（ui.draw.guard。D-122）：描いてすぐの指・マウスのタップは受けず、守りのあいだに押されたら数え直す。
//   「引く」や「止める」の連打が「引き直す」「次へ」に当たらず、引き直しで券が2枚減らない
// - 司会は引く前もあとも12人の一覧（view.pool）、演出とゲストは3枚の下に引かなかったものの一覧。動くのは一覧の箱だけで、見出し・確率・3枚は上に残る（T-819）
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
  var FIT_MARK = ['△', '○', '◎'];
  var FIT_WORD = ['苦手', 'ふつう', '最高'];
  var STILL_MS = 1300; // 見本の「回っている途中」は、回り始めてからこの時刻の向き
  var FIRST_NOTE = '引き直し券は通算。使わなければ、来年も残る';
  var FIRST_LINES = ['使わなければ、', '来年も残る']; // 1年目のはじめの抽選だけ、券の枚数の横に

  var shownKey = null; // いまの画面と段（引き直しの描き直しで、同じ所かを見る）
  var shown = null; // もう見せた（見せ始めた）引いた結果。ui.app.events の drawn そのもの
  var frozen = null; // 見本の「演出の途中」で止めておくもの { drawn, mark }（なければ null。mark はガチャだけ：open・cut・shake の所で止める）
  var lastLineup = null; // 最後に見せた8組 { key, lineup }
  var priors = new WeakMap(); // drawn → 引き直す前に見せていた8組（演出中の行と見込み、上がった・下がったの元）
  var lastTurn = null; // いま見せている円の向き { key, turn }（引き直しは、ここから回り始める）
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
  function machine(label) {
    return pullArt('dr-mach', label, [D.machine()]);
  }
  function shaking() {
    return el('div', { class: 'dr-mach shake' }, [D.machine()]);
  }
  function facts(rows) {
    return el('dl', { class: 'dr-facts' }, rows.filter(Boolean).map(function (r) {
      return el('div', null, [el('dt', { 'data-nowrap': true, text: r[0] }), el('dd', null, ui.phrases(r[1]))]);
    }));
  }
  function reButton(at, label, can, cls) {
    return el('button', { type: 'button', class: 'dr-re' + (cls ? ' ' + cls : ''), 'data-redraw': String(at), disabled: !can, 'aria-label': label, onclick: doing('redraw', at) });
  }
  // prior：引き直す前の見込み（あれば、上がった・下がったを添える）。見込みがない（演出中に前の数もない）ときは「—」
  function forecast(v, prior) {
    var f = v.lineup.forecast;
    var none = f.average === null;
    var diff = prior && !none ? f.average - prior.average : null;
    return el('p', { class: 'dr-fore' }, [
      '見込み ',
      el('strong', { class: !none && f.average < f.target ? 'under' : 'over', 'data-forecast': '1', text: none ? '—' : ui.fmt.rating(f.average) }),
      diff === null ? null : deltaChip(ui.fmt.points(diff)),
      el('span', { class: 'dr-fore-target', text: '／目標 ' + ui.fmt.rating(f.target) }),
    ]);
  }
  function deltaChip(points) {
    var way = points.charAt(0) === '+' ? 'up' : points.charAt(0) === '−' ? 'down' : 'same';
    return el('span', { class: 'dr-delta ' + way, 'data-delta': way, 'aria-label': '引き直す前より ' + points, text: (way === 'up' ? '▲' : way === 'down' ? '▼' : '') + points });
  }

  // 券の横のひとこと：1年目のはじめの抽選と、1つずつ引き直す抽選（歌手・演出。引き直すボタンに、使ったあとの枚数を書く場所がない）
  function bandNote(v) {
    if (v.phase === 'plan' && v.year === 1 && v.draw.stage === 'ready') return FIRST_LINES;
    if (bandUse(v)) return ['「' + (v.phase === 'cast' ? 'もう1回引く' : '引き直す') + '」は'];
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
  // 引く前もあとも、珍しい順の12人の一覧。見出しと珍しさごとの確率は上に残り、一覧の中だけが動く
  function hostBody(v) {
    var pool = v.pool[0];
    var hit = hitOf(pool.items);
    return {
      top: el('div', { class: 'dr-hosthead' }, [
        el('div', { class: 'dr-headline' + (hit ? ' won' : ' pull') }, hit
          ? wonHead('司会', hit)
          : [v.draw.stage === 'playing' ? shaking() : machine('司会ガチャを引く'), el('div', null, title('司会ガチャ', ['番組の顔を1人引く']))]),
        D.rates(v.oddsTable.groups[0]),
      ]),
      main: [D.pool(pool)],
      // 当たった行を、一覧の箱の真ん中あたりに（N は一覧のいちばん下にいる）
      after: function (main) {
        var row = main.querySelector('.dr-op.hit');
        if (!row) return null;
        var a = row.getBoundingClientRect();
        var b = main.getBoundingClientRect();
        main.scrollTop += (a.top + a.bottom - b.top - b.bottom) / 2;
        return null;
      },
    };
  }

  // ---- 歌手（8連と、8行のリスト） ----
  function castRow(v, r, fresh) {
    if (r.ball) return ballRow(v, r);
    var s = findBy(v.singers, r.singerId);
    var marks = r.marks.map(function (m) { return el('span', { class: 'dr-mark', text: m }); });
    var said = v.draw.stage === 'done' && v.again === r.at; // 1行だけ引き直したら、その行にだけ、顔の下にひと言（D-129）
    var face = ui.singerFace(s, { size: 'm' });
    return el('li', { class: 'dr-row r-' + r.rarity + (said ? ' said' : '') + (fresh ? ' fresh' : ''), 'data-at': String(r.at), 'data-cast': r.singerId }, [
      el('button', { type: 'button', class: 'dr-who', 'data-info': r.singerId, 'aria-label': s.name + 'をくわしく見る', onclick: tap(function () { ui.singerInfo.open(r.singerId); }) }, [
        said ? el('span', { class: 'dr-said' }, [face, D.luck(r)]) : face,
        el('span', { class: 'dr-lines' }, [
          el('span', { class: 'dr-pos fitn' }, [el('span', { class: 'fitn-in' }, [el('b', { text: r.label }), el('span', { text: r.note })].concat(r.ability ? marks : []))]),
          el('span', { class: 'dr-name' }, [D.rarity(r.rarity), ui.fitName(s)]),
          el('span', { class: 'dr-ab fitn' }, [el('span', { class: 'fitn-in' }, r.ability
            ? [el('b', { text: r.ability.label }), ' ' + r.ability.text]
            : [s.genreCard].concat(marks.length ? marks : ['・能力なし']))]),
        ]),
      ]),
      el('span', { class: 'dr-score' }, [
        el('span', { class: 'dr-fit f-' + r.fit, 'data-fit': String(r.fit), 'aria-label': 'ポジションとの相性は' + FIT_WORD[r.fit], text: FIT_MARK[r.fit] }),
        el('strong', { 'data-power': String(r.power), 'data-nowrap': true, text: ui.signed(r.power) }),
      ]),
      fill(reButton(r.at, s.name + 'のかわりに、もう1回引く', canRedo(v, r.at)), ['もう1回', '引く']),
    ]);
  }
  // 引き直し中の行。形と高さはふつうの行と同じで、まだ開いていない玉が入る
  function ballRow(v, r) {
    return el('li', { class: 'dr-row ball', 'data-at': String(r.at) }, [
      el('span', { class: 'dr-who' }, [
        D.ball(r.ball),
        el('span', { class: 'dr-lines' }, [
          el('span', { class: 'dr-pos fitn' }, [el('span', { class: 'fitn-in' }, [el('b', { text: r.label }), el('span', { text: r.note })])]),
          el('span', { class: 'dr-name' }, [el('span', { text: 'ガラガラ……' })]),
          el('span', { class: 'dr-ab', 'aria-hidden': 'true' }),
        ]),
      ]),
      el('span', { class: 'dr-score', 'aria-hidden': 'true' }),
      fill(reButton(r.at, r.label + 'を引いている', canRedo(v, r.at)), ['もう1回', '引く']),
    ]);
  }
  // 演出中は、払ったあとの券で決める（actions() は、出た人の能力でふえた券も知っている）
  function canRedo(v, at) {
    return v.draw.stage === 'playing' ? v.tickets >= v.draw.redraw.cost : !!act('redraw', at);
  }
  function fill(button, lines) {
    lines.forEach(function (t) { button.appendChild(el('span', { 'data-nowrap': true, text: t })); });
    return button;
  }
  // 約束の残りと、SR 以上が必ず出るまでの回数
  function castNews(v) {
    var L = v.lineup;
    var p = L.promise;
    var lack = p ? p.need - p.now : 0;
    return el('p', { class: 'dr-news' }, [
      p ? el('span', { 'data-promise': String(p.now), 'data-nowrap': true }, ['約束の' + p.label + ' ', el('strong', { text: lack > 0 ? 'あと' + lack + '組' : 'そろった' })]) : null,
      L.pityLeft ? el('span', { 'data-pity': String(L.pityLeft), 'data-nowrap': true }, ['あと', el('strong', { text: L.pityLeft + '回' }), 'で' + Dopa.config.gacha.pity.floor + '以上']) : null,
    ]);
  }
  var openHow = tap(function () { ui.singerInfo.open('how'); });
  function castBody(v, fresh) {
    var L = v.lineup;
    var play = v.draw.stage === 'playing';
    if (v.draw.stage === 'done' || (play && v.one)) {
      return {
        top: el('div', { class: 'dr-sum' }, [el('div', null, [forecast(v, play ? null : v.prior), castNews(v)]), D.howButton(openHow)]),
        list: true,
        main: [el('ol', { class: 'dr-list', 'aria-label': '出場する' + L.rows.length + '組（歌う順）' }, L.rows.map(function (r) { return castRow(v, r, fresh === r.at); }))],
      };
    }
    var pick = findBy(v.singers, L.pickupId);
    var host = v.policy.host && findBy(Dopa.config.plan.hosts, v.policy.host.id);
    var texts = Dopa.config.gacha;
    return {
      main: title('歌手ガチャ', ['出場する' + L.rows.length + '組をまとめて引く。', el('strong', { text: texts.pity.floor + '以上が1組確定' })]).concat(
        play ? shaking() : machine('歌手ガチャを引く'),
        D.rates(v.oddsTable.groups[0]),
        D.positions(L.rows, openHow),
        pick
          ? el('div', { class: 'dr-pick', 'data-pickup': pick.id }, [
            ui.singerFace(pick, { size: 'm' }),
            el('div', null, [
              el('p', { class: 'dr-name' }, [D.rarity(pick.rarity), ui.fitName(pick)]),
              el('p', { class: 'dr-pick-text', text: '夏フェス1位。' + texts.pickup.weight + '倍出やすく、出たら ' + ui.signed(texts.pickup.power) }),
            ]),
          ])
          : null,
        facts([
          v.policy.theme ? ['企画', v.policy.theme.text] : null,
          host ? ['司会', Dopa.plan.textOf(host, 'text')] : null,
          L.promise ? ['約束', L.promise.label + 'を' + L.promise.need + '組'] : null,
        ]),
      ),
    };
  }

  // 結果を伏せた view：引いた所のほかは引き直す前のまま、見込み・約束・天井は前に見せた数（8連はまだない）。from は玉の始めの色
  function veilCast(v, drawn, from) {
    var L = v.lineup;
    var one = drawn.at !== null;
    var prior = priors.get(drawn) || null;
    return Object.assign({}, v, {
      tickets: drawn.tickets.after,
      draw: veilDraw(v),
      one: one,
      lineup: {
        rows: L.rows.map(function (r, i) {
          return one && r.at !== drawn.at ? (prior ? prior.rows[i] : r) : { at: r.at, key: r.key, label: r.label, note: r.note, good: r.good, bad: r.bad, ball: one ? from : null };
        }),
        forecast: prior ? prior.forecast : { average: null, target: L.forecast.target },
        promise: prior ? prior.promise : one || !L.promise ? null : { label: L.promise.label, need: L.promise.need, now: 0 },
        pityLeft: prior ? prior.pityLeft : null,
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
  // 1組のカットイン。大トリだけは「大トリは……」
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
  // 並んだ玉の1つ。開くと、珍しさ・顔・名前になる
  function pod(r, key) {
    return el('li', { class: 'dr-pod', 'data-at': String(r.at) }, [D.ball(key), el('span', { class: 'dr-pod-pos', 'data-nowrap': true, text: r.label })]);
  }
  function openPod(v, box, r) {
    var s = findBy(v.singers, r.singerId);
    box.textContent = '';
    box.className = 'dr-pod open r-' + r.rarity;
    [D.rarity(r.rarity), ui.singerFace(s, { size: 'm' }), D.nameBox(s.name, s.id, 'dr-pod-name')].forEach(function (n) { box.appendChild(n); });
    ui.fitNames(box);
  }
  function castPlay(root, v, drawn, still) {
    var one = drawn.at !== null;
    var rows = one ? [v.lineup.rows[drawn.at]] : v.lineup.rows;
    var items = rows.map(function (r, i) {
      return ballOf(v, r, one, one ? D.cutMs.one[r.rarity] || 0 : i === rows.length - 1 || r.rarity === 'SR' || r.rarity === 'SSR' ? D.cutMs.many[r.rarity] : 0);
    });
    var made = build(root, veilCast(v, drawn, items[0].from), null, null);
    if (one) stay(made.main, drawn.at);
    return flipPlay(made, {
      items: items,
      one: one,
      still: still,
      line: one ? null : function () {
        return { center: true, main: title(rows.length + '連ガチャ！').concat(el('ol', { class: 'dr-pods', 'aria-label': '開いた歌手' }, rows.map(function (r, i) { return pod(r, items[i].from); }))) };
      },
      box: function (i) { return made.main.querySelector((one ? '.dr-row' : '.dr-pod') + '[data-at="' + rows[i].at + '"]'); },
      cutin: function (i) { return castCut(v, rows[i]); },
      open: function (i, box) { openPod(v, box, rows[i]); },
    });
  }
  // 玉1つ：最後の珍しさ・始めの色・カットインの長さ
  function ballOf(v, x, one, cut) {
    return { rarity: x.rarity, from: D.firstColor(x.rarity, lot(v, x.at + 1), one ? D.upChance.one : D.upChance.many), cut: cut };
  }
  // 玉のめくりを、画面 made（build の戻り）の上で動かす。歌手・司会・演出に共通。o：
  //   items・one・still … ui.draw.flip と同じ　turn … 機械が揺れる所から始めるか（省けば、1つだけの引き直しでなければ始める）
  //   line() … 玉を並べたあとの画面 { top, main, center }（形は body の戻りと同じ。省けば並べ直さない）　box(i) … i 番目の玉の入れ物　cutin(i) … カットイン　open(i, box) … 開いた形にする
  function flipPlay(made, o) {
    var screen = made.screen;
    var items = o.items;
    var cut = null;
    ui.fitNames(screen);
    var f = D.flip({
      items: items,
      turn: !!o.line,
      one: o.one,
      still: !!o.still,
      on: {
        line: o.line && function () {
          var b = o.line();
          if (made.top) made.top.remove();
          if (b.top) screen.insertBefore(b.top, made.main);
          made.top = b.top;
          made.main.textContent = '';
          made.main.classList.toggle('center', !!b.center);
          made.main.scrollTop = 0;
          b.main.filter(Boolean).forEach(function (n) { made.main.appendChild(n); });
          ui.fitNames(screen);
        },
        shake: function (i) { o.box(i).classList.add('shake'); },
        up: function (i) {
          var b = o.box(i).querySelector('.dr-ball');
          b.parentNode.replaceChild(D.ball(items[i].rarity), b);
          o.box(i).classList.remove('shake');
          o.box(i).classList.add('up');
        },
        cut: function (i) {
          cut = o.cutin(i);
          screen.appendChild(cut);
          ui.fitNames(cut);
        },
        open: function (i) {
          if (cut) cut.remove();
          cut = null;
          o.open(i, o.box(i));
        },
      },
    });
    // 見本で止める時刻：open は半分まで開いた所、cut は最初の SSR（なければ最初）のカットイン、shake は揺れ始め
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

  // ---- 司会の演出：機械が揺れる → 大きな玉が1つ → カットイン（どの珍しさでも必ず） → 一覧の上で光る ----
  function hostPlay(root, v, drawn, still) {
    var h = v.tiles[0];
    var item = ballOf(v, h, true, D.cutMs.one[h.rarity] || D.cutMs.many[h.rarity]);
    var made = build(root, veilGacha(v, drawn, true), null, null);
    return flipPlay(made, {
      items: [item],
      one: true,
      still: still,
      line: function () { return { center: true, main: title('今年の司会は……').concat(el('div', { class: 'dr-big' }, [D.ball(item.from)])) }; },
      box: function () { return made.main.querySelector('.dr-big'); },
      cutin: function () {
        return D.cutin({ rarity: h.rarity, luck: h.luck, label: '今年の司会は……', name: h.name, face: ui.singerFace({ genre: h.color, face: h.face }, { size: 'x' }), sub: [h.job, h.ability ? '能力：' + h.ability : null] });
      },
    });
  }

  // ---- 演出2つと特別ゲスト ----
  var TILE_KIND = { stage: '演出', guest: '特別ゲスト' };
  var GUEST_SHAKE_MS = 1000; // 3連の最後。来るかどうかを、長めに待つ
  // 札の名前の分け方。来なかった札と、切れのよい所がないカタカナだけの名前は、分けずに幅を詰める
  function tileLines(t) {
    return t.none || /^[ァ-ヶー]+$/.test(t.name) ? [t.name] : ui.nameLines(t.name);
  }
  function tileKind(t) {
    return el('span', { class: 'dr-tile-kind', 'data-nowrap': true, text: TILE_KIND[t.kind] });
  }
  function redoTile(v, t, label) {
    return fill(reButton(t.at, label, canRedo(v, t.at)), ['引き直す', '券を' + v.draw.redraw.cost + '枚使う']);
  }
  // 札の中身と、まだ開いていない札（ball は玉の始めの色。大きさと、引き直すボタンの場所は同じ）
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
    if (t.ball) return el('li', { class: 'dr-tile wait', 'data-at': String(t.at) }, [el('span', { class: 'dr-tile-head' }, [tileKind(t)]), D.ball(t.ball), redoTile(v, t, TILE_KIND[t.kind] + 'を引いている')]);
    return el('li', { class: tileClass(t) + (fresh === t.at ? ' fresh' : ''), 'data-at': String(t.at), 'data-tile': t.id }, tileKids(v, t));
  }
  function openTile(v, box, t) {
    box.textContent = '';
    box.className = tileClass(t) + ' open';
    box.setAttribute('data-tile', t.id);
    tileKids(v, t).forEach(function (n) { box.appendChild(n); });
    ui.fitNames(box);
  }
  // 3枚の並びと、その下の一覧。動くのは一覧だけ。3連の途中は見込みの所をあけておく（終わっても札が動かない）。
  // 一覧に出さないのは、開いた札で見せているものだけ：途中では、まだ開いていないものも一覧に残る（抜けた行から分からないように）
  function tilesBody(v, head, tiles, fresh) {
    var open = tiles.filter(function (t) { return !t.ball; }).map(function (t) { return t.id; });
    return {
      keep: true,
      top: el('div', { class: 'dr-tilebox' }, title(head).concat(
        v.lineup ? forecast(v, v.prior) : el('p', { class: 'dr-fore' }, [el('strong', { text: '\u00a0' })]),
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
    var items = list.map(function (t) {
      var x = ballOf(v, t, one, (one ? D.cutMs.one : { SR: D.cutMs.many.SR, SSR: D.cutMs.many.SSR })[t.rarity] || 0);
      if (!one && t.kind === 'guest') x.shake = GUEST_SHAKE_MS;
      return x;
    });
    var hidden = veilGacha(v, drawn, one);
    var closed = function (t, i) { return { at: t.at, kind: t.kind, ball: items[i].from }; };
    var prior = priors.get(drawn);
    if (one) {
      hidden.tiles = v.tiles.map(function (t) { return t.at === drawn.at ? closed(t, 0) : t; });
      hidden.lineup = { forecast: prior ? prior.forecast : { average: null, target: v.lineup.forecast.target } };
    }
    var made = build(root, hidden, null, null);
    if (held) made.main.scrollTop = held.top;
    return flipPlay(made, {
      items: items,
      one: one,
      still: still,
      line: one ? null : function () { return tilesBody(hidden, list.length + '連ガチャ！', list.map(closed)); },
      box: function (i) { return made.screen.querySelector('.dr-tile[data-at="' + list[i].at + '"]'); },
      cutin: function (i) {
        var t = list[i];
        return D.cutin({ rarity: t.rarity, luck: t.luck, label: t.kind === 'guest' ? '特別ゲストが来る！' : TILE_KIND.stage, name: t.name, lines: tileLines(t), sub: [ui.words(t.text)] });
      },
      open: function (i, box) { openTile(hidden, box, list[i]); },
    });
  }
  function stageBody(v, fresh) {
    var play = v.draw.stage === 'playing';
    if (v.draw.stage === 'done' || (play && v.one)) return tilesBody(v, '演出とゲストが決まった', v.tiles, fresh);
    return {
      main: title('演出・ゲストガチャ', ['演出2つと、特別ゲストが来るかどうか']).concat(
        play ? shaking() : machine('演出とゲストのガチャを引く'),
        v.oddsTable.groups.map(function (g) {
          var best = g.items[g.items.length - 1];
          return el('section', { class: 'dr-group' }, [
            el('p', { class: 'dr-group-head' }, [el('strong', { 'data-nowrap': true, text: g.label }), el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', text: '大当たりは「' + best.name + '」' })])]),
            D.rates(g),
          ]);
        }),
      ),
    };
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
        title: '今年の企画を決めよう',
        sub: function (v) {
          return [el('span', { class: 'phrase' }, ['今年の空気：', el('strong', { text: v.air.label })])];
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
        title: 'スポンサーを決めよう',
        sub: function () { return ['券がふえる。大きい会社ほど', el('strong', { text: '約束' }), 'がある']; },
      }),
    },
    host: { play: hostPlay, whole: true, pull: '司会ガチャを引く！', body: hostBody },
    cast: { play: castPlay, pull: '8連ガチャを引く！', next: function (v) { return 'この' + v.lineup.rows.length + '組で決まり'; }, body: castBody },
    stage: { play: stagePlay, pull: '3連ガチャを引く！', next: function () { return 'これで決まり！ 本番へ'; }, body: stageBody },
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
    var main = el('div', { class: 'dr-main scroll' + (b.center ? ' center' : '') + (b.list ? ' list' : '') + (fresh === 'all' ? ' fresh' : '') }, b.main);
    var screen = el('div', { class: 'screen fit dr dr-' + v.phase, 'data-stage': v.draw.stage }, [
      D.head(v, tap(function () { ui.singerInfo.open('odds'); })),
      b.top || null,
      main,
      foot(v, { pull: def.pull, next: (def.next || nextLabel)(v) }, def.whole),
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
    lastLineup = v.lineup && v.draw.stage === 'done' ? { key: wheelKey(v), lineup: v.lineup } : null;
  }

  function render(root, ctx) {
    var v = Dopa.engine.view(ui.app.state);
    // いま引いた場所（1つだけの引き直し。遊んでいるときだけ、そこを一度はねさせる）
    var drawn = drawnOf(ctx.events);
    var first = !!drawn && drawn !== shown;
    shown = drawn;
    var still = drawn && frozen && drawn === frozen.drawn ? frozen : null;
    var one = !!drawn && drawn.at !== null;
    if (one && v.lineup && !priors.has(drawn) && lastLineup && lastLineup.key === wheelKey(v)) priors.set(drawn, lastLineup.lineup);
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
    // 大きな玉が揺れている静止画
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
      // 8連の途中：半分まで開いた静止画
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
      // 1行の引き直しの途中（その行だけ玉。見込みは前のまま）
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
    // 3連の途中：2枚目まで開いた静止画
    spinning: made(at('stage', 'ready'), null, function () {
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
