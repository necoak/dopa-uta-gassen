// 5つの抽選の画面 plan（企画）・sponsor（スポンサー）・host（司会）・cast（歌手8組）・stage（演出2つと特別ゲスト）。T-807（骨組み）。
// 企画書17.7、docs/api.md 13節。形の見本は docs/mock/gacha-3.html。部品は src/ui/draw.js、見た目は src/styles/draw.css。
//
// どの画面も同じ形：上の帯（何年目・目標・引き直し券・出る確率・現在地）／真ん中／いちばん下のボタン（引く前は大きな赤い「〜を引く！」、
// 引いたあとは「引き直す」と「次は、〜」）。引いたあとも画面は変わらない（円も全部の候補も残る。次へ行くのは押したときだけ）。
// - 押すとエンジンに draw・redraw・proceed を1回出して描き直すだけ。自動では次へ進まない
// - ルーレット（T-808）：引いた描き直しで data-stage="playing" の画面（結果を伏せた view・「止める」）を出し、ui.draw.play で回す。
//   終わったら（止まった・押した・裏に回した）同じ画面を描き直すと、結果（data-stage="done"）になる。司会・歌手・演出はまだすぐ結果を出す（T-809・T-810）
// - 押せるのは actions() にあるものだけ。引き直せない理由は view.draw.redraw.why をそのまま出す
// - 二度押しの守り：描いてすぐ（ui.notice.tapGuardMs まで）の指・マウスのタップは受けない（ui.notice.tooSoon。ほかの画面と同じ）。
//   「引く」の2回目が「引き直す」や「次へ」に当たらず、引き直しで券が2枚減らない
// - 真ん中は .scroll の箱：低い画面で入りきらなくても、下のボタンはいつも画面の中
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;
  var D = ui.draw;

  var WHEEL_MAX = 288; // 円の直径（px）。上限と、低い画面で縮める下限
  var WHEEL_MIN = 96;
  var WHEEL_WIDTH = 0.74; // 画面の幅のうち、円に使う割合
  var FIT_MARK = ['△', '○', '◎'];
  var FIT_WORD = ['苦手', 'ふつう', '最高'];
  var STILL_MS = 1300; // 見本の「回っている途中」は、回り始めてからこの時刻の向き
  var FIRST_NOTE = '引き直し券は通算。使わなければ、来年も残る';

  var shownAt = null; // いまの画面を描いた時刻
  var shownKey = null; // いまの画面と段（引き直しの描き直しで、同じ所かを見る）
  var shown = null; // もう見せた（見せ始めた）引いた結果。ui.app.events の drawn そのもの
  var frozen = null; // 見本の「回っている途中」で止めておく drawn（なければ null）
  var lastTurn = null; // いま見せている円の向き { key, turn }（引き直しは、ここから回り始める）
  var held = null; // 1行だけ引き直したとき、一覧を送った位置を残す { key, top }

  function act(type, at) {
    return at === undefined ? ui.findAction(type) : ui.findAction(type, 'at', at);
  }
  // 描いてすぐのタップを受けない onclick
  function tap(fn) {
    return function (e) {
      if (shownAt !== null && ui.notice.tooSoon(shownAt, e)) return;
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
  function facts(rows) {
    return el('dl', { class: 'dr-facts' }, rows.filter(Boolean).map(function (r) {
      return el('div', null, [el('dt', { 'data-nowrap': true, text: r[0] }), el('dd', null, ui.phrases(r[1]))]);
    }));
  }
  function reButton(at, label, can, cls) {
    return el('button', { type: 'button', class: 'dr-re' + (cls ? ' ' + cls : ''), 'data-redraw': String(at), disabled: !can, 'aria-label': label, onclick: doing('redraw', at) });
  }
  function forecast(v) {
    var f = v.lineup.forecast;
    return el('p', { class: 'dr-fore' }, ['見込み ', el('strong', { class: f.average < f.target ? 'under' : 'over', 'data-forecast': '1', text: ui.fmt.rating(f.average) }), '／目標 ' + ui.fmt.rating(f.target)]);
  }

  // いちばん下のボタン。whole：全体を引き直す抽選（企画・スポンサー・司会）は「引き直す」を横に並べる
  function foot(v, words, whole) {
    var r = v.draw.redraw;
    if (v.draw.stage === 'playing') {
      // 押すと止まる（画面のどこを押しても同じ。playScreen）
      return el('footer', { class: 'actions dr-foot' }, [
        el('button', { type: 'button', class: 'primary dr-go', 'data-primary': true, 'data-stop': '1', text: '止める' }),
      ]);
    }
    if (v.draw.stage === 'ready') {
      return el('footer', { class: 'actions dr-foot' }, [
        el('button', { type: 'button', class: 'primary dr-go pull', 'data-primary': true, 'data-draw': '1', text: words.pull, onclick: doing('draw') }),
      ]);
    }
    var hit = v.wheel && hitOf(v.wheel.options);
    var back = (hit && hit.tickets) || 0; // もらった券を返す分（r.cost に入っている。スポンサー）
    return el('footer', { class: 'actions dr-foot' + (whole ? ' two' : '') + (back ? ' back' : '') }, [
      r.why ? el('p', { class: 'dr-why', 'data-why': '1', 'data-nowrap': true, text: r.why }) : null,
      whole
        ? el('button', { type: 'button', class: 'dr-again', 'data-redraw': 'all', disabled: !act('redraw'), onclick: doing('redraw') }, [
          el('strong', { 'data-nowrap': true, text: '引き直す' }),
        ].concat(back
          ? [el('span', { 'data-nowrap': true, text: '券' + (r.cost - back) + '枚＋' }), el('span', { 'data-nowrap': true, text: 'もらった' + back + '枚を返す' })]
          : [el('span', { 'data-nowrap': true, text: '券を' + r.cost + '枚使う' })]))
        : null,
      el('button', { type: 'button', class: 'primary dr-go', 'data-primary': true, 'data-next': '1', text: words.next, onclick: doing('proceed') }),
    ]);
  }
  function nextLabel(v) {
    var i = v.steps.map(function (s) { return s.state; }).indexOf('now');
    return '次は、' + v.steps[i + 1].label;
  }

  // ---- ルーレット（企画・スポンサー） ----
  function hitOf(options) {
    return options.filter(function (x) { return x.hit; })[0] || null;
  }
  // 区切りの中のどこで止まるか（真ん中からのずれ。飾り）。いまの遊びの数から作るので、描き直しても同じ向きになる
  function leanOf(v) {
    var x = Math.imul((ui.app.seed >>> 0) + v.year * 101 + v.tickets * 13 + 1, 2654435761) >>> 0;
    return ((x >>> 8) / 16777216 - 0.5) * 0.7;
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
      var top = el('div', { class: 'dr-headline' }, title(play ? 'どれに止まる？' : hit ? texts.name + 'は「' + hit.name + '」！' : texts.title, hit ? [el('strong', null, ui.phrases(hit.text))] : texts.sub(v)));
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
  // 司会の顔（番号と色は config のまま。確率の表には顔がない）
  function hostFace(id, size) {
    var h = findBy(Dopa.config.plan.hosts, id);
    return ui.singerFace({ genre: h.color, face: h.face }, { size: size });
  }
  function hostBody(v) {
    if (v.draw.stage === 'done') {
      var h = v.tiles[0];
      return {
        center: true,
        main: title('今年の司会').concat(el('section', { class: 'dr-card r-' + h.rarity, 'data-host': h.id }, [
          D.rarity(h.rarity),
          hostFace(h.id, 'x'),
          el('p', { class: 'dr-job', text: h.job }),
          el('h3', { 'data-nowrap': true, text: h.name }),
          h.ability ? el('p', { class: 'dr-ability', text: h.ability }) : null,
          el('p', { class: 'dr-effect', text: h.text }),
        ])),
      };
    }
    var g = v.oddsTable.groups[0];
    var top = Dopa.config.gacha.rarities.slice(-2);
    return {
      main: title('司会ガチャ', ['番組の顔を1人引く']).concat(
        machine('司会ガチャを引く'),
        D.rates(g),
        el('ul', { class: 'dr-stars', 'aria-label': '出るかもしれない司会' }, g.items.filter(function (x) { return top.indexOf(x.rarity) >= 0; }).map(function (x) {
          return el('li', null, [hostFace(x.id, 'm'), D.rarity(x.rarity), el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', text: x.name })])]);
        })),
      ),
    };
  }

  // ---- 歌手（8連と、8行のリスト） ----
  function castRow(v, r, fresh) {
    var s = findBy(v.singers, r.singerId);
    var marks = r.marks.map(function (m) { return el('span', { class: 'dr-mark', text: m }); });
    return el('li', { class: 'dr-row r-' + r.rarity + (fresh ? ' fresh' : ''), 'data-at': String(r.at), 'data-cast': r.singerId }, [
      el('button', { type: 'button', class: 'dr-who', 'data-info': r.singerId, 'aria-label': s.name + 'をくわしく見る', onclick: tap(function () { ui.singerInfo.open(r.singerId); }) }, [
        ui.singerFace(s, { size: 'm' }),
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
      fill(reButton(r.at, s.name + 'のかわりに、もう1回引く', !!act('redraw', r.at)), ['もう1回', '引く']),
    ]);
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
      el('span', { 'data-pity': String(L.pityLeft), 'data-nowrap': true }, ['あと', el('strong', { text: L.pityLeft + '回' }), '引くまでに' + Dopa.config.gacha.pity.floor + '以上']),
    ]);
  }
  function castBody(v, fresh) {
    var L = v.lineup;
    if (v.draw.stage === 'done') {
      return {
        top: el('div', { class: 'dr-sum' }, [forecast(v), castNews(v)]),
        list: true,
        main: [el('ol', { class: 'dr-list', 'aria-label': '出場する' + L.rows.length + '組（歌う順）' }, L.rows.map(function (r) { return castRow(v, r, fresh === r.at); })), el('p', { class: 'dr-sub', text: '「もう1回引く」は、1組につき券を' + v.draw.redraw.cost + '枚使う' })],
      };
    }
    var pick = findBy(v.singers, L.pickupId);
    var host = v.policy.host && findBy(Dopa.config.plan.hosts, v.policy.host.id);
    var texts = Dopa.config.gacha;
    return {
      main: title('歌手ガチャ', ['出場する' + L.rows.length + '組をまとめて引く。', el('strong', { text: texts.pity.floor + '以上が1組確定' })]).concat(
        machine('歌手ガチャを引く'),
        D.rates(v.oddsTable.groups[0]),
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

  // ---- 演出2つと特別ゲスト ----
  var TILE_KIND = { stage: '演出', guest: '特別ゲスト' };
  function stageBody(v, fresh) {
    if (v.draw.stage === 'done') {
      return {
        center: true,
        main: title('演出とゲストが決まった').concat(
          forecast(v),
          el('ol', { class: 'dr-tiles' }, v.tiles.map(function (t) {
            return el('li', { class: 'dr-tile r-' + t.rarity + (t.none ? ' none' : '') + (fresh === t.at ? ' fresh' : ''), 'data-at': String(t.at), 'data-tile': t.id }, [
              el('span', { class: 'dr-tile-kind', 'data-nowrap': true, text: TILE_KIND[t.kind] }),
              t.none ? null : D.rarity(t.rarity),
              el('strong', { class: 'dr-tile-name', text: t.name }),
              el('span', { class: 'dr-tile-text', text: t.text }),
              fill(reButton(t.at, t.name + 'を引き直す', !!act('redraw', t.at)), ['引き直す', '券を' + v.draw.redraw.cost + '枚使う']),
            ]);
          })),
          el('p', { class: 'dr-sub', text: FIRST_NOTE }),
        ),
      };
    }
    return {
      main: title('演出・ゲストガチャ', ['演出2つと、特別ゲストが来るかどうか']).concat(
        machine('演出とゲストのガチャを引く'),
        v.oddsTable.groups.map(function (g) {
          var best = g.items[g.items.length - 1];
          return el('section', { class: 'dr-group' }, [
            el('p', { class: 'dr-group-head' }, [el('strong', { 'data-nowrap': true, text: g.label }), el('span', { text: '大当たりは「' + best.name + '」' })]),
            D.rates(g),
          ]);
        }),
      ),
    };
  }

  // ---- 5つの画面 ----
  var DEFS = {
    plan: {
      whole: true,
      pull: 'ルーレットを回す！',
      body: wheelBody({
        name: '企画',
        pull: '企画のルーレットを回す',
        title: '今年の企画を決めよう',
        sub: function (v) {
          var air = [el('span', { class: 'phrase' }, ['今年の空気：', el('strong', { text: v.air.label })])];
          return v.year === 1 && v.draw.stage === 'ready' ? air.concat(el('span', { class: 'dr-first', 'data-first': '1', text: FIRST_NOTE })) : air;
        },
      }),
    },
    sponsor: {
      whole: true,
      pull: 'ルーレットを回す！',
      body: wheelBody({
        name: 'スポンサー',
        pull: 'スポンサーのルーレットを回す',
        title: 'スポンサーを決めよう',
        sub: function () { return ['券がふえる。大きい会社ほど', el('strong', { text: '約束' }), 'がある']; },
      }),
    },
    host: { whole: true, pull: '司会ガチャを引く！', body: hostBody },
    cast: { pull: '8連ガチャを引く！', next: function (v) { return 'この' + v.lineup.rows.length + '組で決まり'; }, body: castBody },
    stage: { pull: '3連ガチャを引く！', next: function () { return 'これで決まり！ 本番へ'; }, body: stageBody },
  };

  function wheelKey(v) {
    return v.phase + ':' + v.year;
  }
  // 結果を伏せた view：券はふえる前の数、当たりの印なし。回り始めの円の向き turn を足す
  function veil(v, drawn) {
    return Object.assign({}, v, {
      tickets: drawn.tickets.after,
      draw: Object.assign({}, v.draw, { stage: 'playing' }),
      wheel: { options: v.wheel.options.map(function (x) { return Object.assign({}, x, { hit: false }); }) },
      turn: lastTurn && lastTurn.key === wheelKey(v) ? lastTurn.turn : 0,
    });
  }

  // 画面を1つ組んで root に入れる。戻り { screen, main, fit }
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
    return { screen: screen, main: main, list: !!b.list, fit: b.after ? b.after(main) : null };
  }

  // 終わったあと：同じ画面を描き直すと結果になる（shown に覚えてあるので、もう回らない）
  function reveal() {
    frozen = null;
    ui.show(ui.app.state.phase);
  }
  // 回っている画面。画面のどこを押しても止まる（出た直後の二度押しは受けない）。still：見本の静止画（回さない）
  function playScreen(root, v, drawn, still) {
    var end = build(root, v, null, null); // 止まったあとの画面を先に組んで、円の大きさを決める
    root.removeChild(end.screen);
    var hidden = veil(v, drawn);
    var r = D.roll(v.wheel.options, hidden.turn, end.fit.turn);
    if (still) hidden.turn = r.at(STILL_MS) % 360;
    var made = build(root, hidden, null, end.fit);
    made.screen.addEventListener('click', function (e) {
      e.stopPropagation();
      if (shownAt !== null && ui.notice.tooSoon(shownAt, e)) return;
      if (still) reveal();
      else D.play.stop();
    }, true);
    if (still) return;
    D.play.start({
      name: 'draw:' + v.phase,
      ms: r.ms,
      root: made.screen,
      frame: D.rollFrame(made.screen.querySelector('.dr-wheel'), r),
      done: function (how) {
        reveal();
        if (!how.silent) D.land(hitOf(v.wheel.options).rarity);
      },
    });
  }

  function render(root, ctx) {
    var v = Dopa.engine.view(ui.app.state);
    // いま引いた場所（1つだけの引き直し。遊んでいるときだけ、そこを一度はねさせる）
    var drawn = drawnOf(ctx.events);
    var first = !!drawn && drawn !== shown;
    shown = drawn;
    var still = !!drawn && drawn === frozen;
    if (v.wheel && drawn && (still || (first && D.play.can()))) {
      playScreen(root, v, drawn, still);
    } else {
      var live = !!drawn && ui.motion.active();
      var made = build(root, v, live ? (drawn.at === null ? 'all' : drawn.at) : null, null);
      if (v.wheel) {
        lastTurn = { key: wheelKey(v), turn: made.fit.turn };
        if (live && first) D.land(hitOf(v.wheel.options).rarity); // 回さずに結果を出したとき
      }
      ui.fitNames(made.screen);
      shownKey = placeKey(v);
      if (made.list && held && held.key === shownKey) made.main.scrollTop = held.top;
    }
    held = null;
    shownAt = ui.notice.now();
    ui.singerInfo.flush();
  }

  function leave() {
    D.play.cancel();
    var main = document.querySelector('#app .dr-main');
    held = main ? { key: shownKey, top: main.scrollTop } : null;
  }

  // いまの画面を描いた時刻（自己テストが、二度押しの守りを確かめる）
  ui.drawShownAt = function () {
    return shownAt;
  };

  // 見本の「回っている途中」の drawn（自己テストが、確かめたあとに元の静止画へ戻す）。渡すと入れかえる
  ui.drawFrozen = function (drawn) {
    if (drawn !== undefined) frozen = drawn;
    return frozen;
  };

  // ---- 見本 ----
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

  ui.defineScreen('plan', {
    render: render,
    leave: leave,
    open: ui.openAt('plan', 1),
    // first：1年目のはじめての抽選（券は通算、のひとことが出る）。spinning：回っている途中の静止画（「止める」で結果になる）
    presets: { ready: made(at('plan', 'ready')), done: made(at('plan', 'done')), first: made(at('plan', 'ready', 1)), spinning: made(at('plan', 'ready'), null, function () {
      ui.act(act('draw'));
      ui.drawFrozen(drawnOf(ui.app.events));
    }) },
  });
  // broke：引き直せない形（企画の引き直しで券を使い切り、スポンサーからもらった分しかない。引き直しには＋1枚いる）
  ui.defineScreen('sponsor', {
    render: render,
    leave: leave,
    open: ui.openAt('sponsor', 1),
    presets: {
      ready: made(at('sponsor', 'ready')),
      done: made(at('sponsor', 'done')),
      broke: made(function (v, s) { return at('sponsor', 'done')(v, s) && !v.draw.redraw.can; }, function (s, acts) {
        return s.phase === 'plan' ? acts.filter(function (a) { return a.type === 'redraw'; })[0] || null : null;
      }),
    },
  });
  ui.defineScreen('host', { render: render, leave: leave, open: ui.openAt('host', 1), presets: { ready: made(at('host', 'ready')), done: made(at('host', 'done')) } });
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
    },
  });
  ui.defineScreen('stage', { render: render, leave: leave, open: ui.openAt('stage', 1), presets: { ready: made(at('stage', 'ready')), done: made(at('stage', 'done')) } });
})();
