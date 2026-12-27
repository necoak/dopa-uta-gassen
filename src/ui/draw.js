// 抽選の画面の部品（T-807。企画書17.7、docs/api.md 13.6。形の見本は docs/mock/gacha-3.html）。使うのは src/ui/screen-draw.js。見た目は src/styles/draw.css。
// 数・文はどれも view と config のまま（%・券の枚数・効き目を画面で計算しない。円の区切りの角度だけは view の chance から作る）。
//
// - ui.draw.rarity(key)：珍しさの札 .dr-bd[data-rarity]（色だけでなく字でも分かる）
// - ui.draw.head(v, onOdds)：上の帯。何年目・目標・引き直し券・「出る確率」と、現在地（view.steps）
// - ui.draw.angles(options)：円の区切り [{ from, size, mid }]（度。真上から右回り。view の chance の割合）
// - ui.draw.wheel(options, size, turn)：円の SVG（.dr-disc）。turn は円の向き（度。省けば 0）。size は直径（px）。
//     当たりが上の印の下に来る向きは ui.draw.turnOf(options, lean)（lean は区切りの真ん中からのずれ。-0.5〜0.5）
//     字が12px で入らない小さな円（WHEEL_NAMES_MIN より小さい）は、名前のかわりに番号を出す（一覧の色の四角にも同じ番号）
// - ui.draw.options(options)：候補の一覧 .dr-opts。当たった行に .hit、ほかは .off（消さない）
// - ui.draw.machine()：ガチャの機械の絵 .dr-mach　ui.draw.rates(group)：珍しさごとの出る確率の4つの箱
// - ui.draw.oddsSheet(v)：「出る確率」のシート（ui.singerInfo.panel に 'odds' の名前で登録。開け閉めは歌手のシートと同じ）
// - ui.draw.play：抽選の「演出中 → 終わり」の仕組み（T-808。下の「演出の仕組み」）　ui.draw.roll：ルーレットの回り方の式　ui.draw.land：止まった音と振動
// T-809・T-810 の飾りのために残してある部品（まだ使っていない。T-803 で出演交渉のスロットから残したもの）：
// - ui.draw.slot(state, reels, texts)：札の上に重ねる回転と結果 .dr-slot[data-state]。state は 'spin'（回っている）・'reach'（あと1つでそろう）・
//     'win'・'big'（大当たり。地が光る）・'miss'。reels は ui.reel.create() の箱、texts は [{ text, big }]（big は大きい字）
// - ui.draw.burst(root, small, strong)：画面いっぱいに大きく出して、自分で消えるカットイン。動きを減らす設定では出さない（null）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var COLORS = ['#d92b42', '#2a68ad', '#c98500', '#23835a', '#7d45b3', '#cf5a22', '#1d7f92']; // 円の区切りと一覧の四角の色（並びの順）
  var WHEEL_NAMES_MIN = 176; // これより小さい円は番号にする（px）

  // ---- 演出の仕組み（T-808。ルーレット・T-809 の8連・T-810 の司会と演出が使う） ----
  // 結果はもうエンジンが決めている（state は引いたあと）。ここは「見せるのを遅らせる」だけで、いつ終わっても同じ結果の画面になる。
  // - can()：演出を見せるか。見本・自己テスト（ui.motion.active() が false）、動きを減らす設定、早送り、裏に回っているときは false（すぐ結果を出す）
  // - start({ name, ms, root, frame, done })：始める。name は記録と data-fx の名前、ms は全体の長さ、root は画面の根。
  //     frame(elapsed)：1こまごと（始めの 0 も）に、始めからのミリ秒で呼ぶ。何番目の札を開くかなども、この時刻から決める。
  //     done({ skipped, silent })：終わりに1回だけ。silent は、裏に回って終わったので音を鳴らさない
  // - stop()：すぐ終える（「止める」・画面を押した）。cancel()：画面を離れるとき（leave）。done は呼ばない
  // - 終わりは setTimeout が決め、requestAnimationFrame は描くだけ（こまが来ない端末でも必ず終わる）。画面を裏に回したら、すぐ終える
  // 使う画面の決まり：始める前に「この drawn は見せた」と覚える（途中で離れて戻っても、結果の画面になる）
  var playing = null; // { frame, done, entry, start, raf, timer }

  function canPlay() {
    return ui.motion.active() && !ui.motion.reduced() && !ui.pace.fast() && document.visibilityState !== 'hidden';
  }
  function cancelPlay(skipped) {
    var p = playing;
    if (!p) return null;
    playing = null;
    clearTimeout(p.timer);
    cancelAnimationFrame(p.raf);
    ui.motion.end(p.entry, skipped !== false);
    return p;
  }
  function finishPlay(skipped, silent) {
    var p = cancelPlay(skipped);
    if (p) p.done({ skipped: skipped, silent: silent });
    return !!p;
  }
  function paintPlay() {
    var p = playing;
    if (!p) return;
    p.raf = requestAnimationFrame(paintPlay);
    p.frame(ui.notice.now() - p.start);
  }
  function startPlay(o) {
    cancelPlay();
    playing = { frame: o.frame, done: o.done, entry: ui.motion.begin(o.name, null, o.root, o.ms), start: ui.notice.now(), raf: 0, timer: 0 };
    playing.timer = setTimeout(function () { finishPlay(false, false); }, o.ms);
    paintPlay();
  }
  function hidePlay(e) {
    if (e.type === 'pagehide' || document.visibilityState === 'hidden') finishPlay(true, true);
  }
  document.addEventListener('visibilitychange', hidePlay);
  globalThis.addEventListener('pagehide', hidePlay);

  // ---- ルーレットの回り方（画面だけの数。見本 docs/mock/gacha-3.html の 3.4秒＋0.25秒） ----
  var ROLL_MS = 3400; // 回り始めてから止まるまで
  var ROLL_HOLD_MS = 250; // 止まってから、当たりを見せるまでの間
  var ROLL_TURNS = 5; // 少なくともこれだけ回る（周）
  var ROLL_POWER = 3.2; // 終わりの遅くなり方（大きいほど、最後にじわじわ進む）
  var TICK_MIN_MS = 45; // 区切りを越えた音の、いちばん短い間
  var KICK_MS = 110; // 針がはねて戻るまで
  var LAND = { N: ['stop'], R: ['stop', 'win'], SR: ['stop', 'fanfare'], SSR: ['stop', 'jackpot'] }; // 止まった音（珍しさごと）

  function wrap(deg) {
    return ((deg % 360) + 360) % 360;
  }
  function turnOf(options, lean) {
    var i = options.map(function (x) { return !!x.hit; }).indexOf(true);
    if (i < 0) return 0;
    var a = angles(options)[i];
    return -(a.from + a.size * (0.5 + (lean || 0)));
  }
  // 円の向き from から、turn の向きで止まるまで。at(ms)：その時刻の向き、passed(ms)：それまでに針が越えた区切りの数
  function roll(options, from, turn) {
    var total = 360 * ROLL_TURNS + wrap(turn - from);
    var starts = angles(options).map(function (a) { return a.from; });
    var at = function (ms) {
      return from + total * (1 - Math.pow(1 - Math.min(1, Math.max(0, ms / ROLL_MS)), ROLL_POWER));
    };
    // 円が右に回ると、針の下の角度（-向き）はへっていく
    var count = function (deg) {
      return starts.reduce(function (n, s) { return n + Math.floor((deg + s) / 360); }, 0);
    };
    var base = count(from);
    return { ms: ROLL_MS + ROLL_HOLD_MS, total: total, at: at, passed: function (ms) { return count(at(ms)) - base; } };
  }
  // 回っている円（box は .dr-wheel）を描く frame。円は始めの向きで描いてあり、そこからの差だけ svg ごと回す
  function rollFrame(box, r) {
    var svg = box.querySelector('svg');
    var seen = 0;
    var kickAt = -Infinity;
    var tickAt = -Infinity;
    return function (ms) {
      svg.style.transform = 'rotate(' + (r.at(ms) - r.at(0)).toFixed(2) + 'deg)';
      var n = r.passed(ms);
      if (n > seen) {
        seen = n;
        kickAt = ms;
        if (ms - tickAt >= TICK_MIN_MS) {
          tickAt = ms;
          ui.sound.cue('tick', { seconds: 0.01 }); // いちばん短い長さ ＝ カチッと1回
          ui.vibe.tick();
        }
      }
      box.style.setProperty('--kick', (-20 * Math.max(0, 1 - (ms - kickAt) / KICK_MS)).toFixed(1) + 'deg');
    };
  }
  function land(key) {
    LAND[key].forEach(function (name) { ui.sound.cue(name); });
    ui.vibe.buzz(key === 'SR' || key === 'SSR' ? 'jackpot' : 'rank');
  }

  function rarity(key) {
    return el('span', { class: 'dr-bd r-' + key, 'data-rarity': key, 'data-nowrap': true, text: key });
  }

  function angles(options) {
    var sum = options.reduce(function (a, x) { return a + x.chance; }, 0) || 1;
    var at = 0;
    return options.map(function (x) {
      var size = (x.chance / sum) * 360;
      var a = { from: at, size: size, mid: at + size / 2 };
      at += size;
      return a;
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
  }
  function point(deg, r) {
    var t = ((deg - 90) * Math.PI) / 180;
    return (Math.cos(t) * r).toFixed(2) + ' ' + (Math.sin(t) * r).toFixed(2);
  }

  // viewBox の1を1px にする（字の大きさが、そのまま画面の px になる）
  function wheel(options, size, turn) {
    var r = size / 2;
    var parts = angles(options);
    var names = size >= WHEEL_NAMES_MIN;
    var fs = names ? Math.max(12, size * 0.05) : 16;
    var body = options.map(function (x, i) {
      var a = parts[i];
      // 1行で入る長さ（半径の6割あまりまで。印や縁にかからない）なら折らない
      var lines = !names ? [String(i + 1)] : x.name.length * fs <= r * 0.62 ? [x.name] : ui.nameLines(x.name);
      return '<path data-slice="' + esc(x.id) + '" data-deg="' + a.size.toFixed(2) + '" d="M0 0L' + point(a.from, r) + 'A' + r + ' ' + r + ' 0 ' + (a.size > 180 ? 1 : 0) + ' 1 ' + point(a.from + a.size, r) + 'Z" fill="' + COLORS[i % COLORS.length] + '"></path>' +
        '<g transform="rotate(' + (a.mid - 90).toFixed(2) + ')">' + lines.map(function (t, j) {
          return '<text x="' + (r * 0.64).toFixed(1) + '" y="' + (fs * (0.36 + (j - (lines.length - 1) / 2) * 1.08)).toFixed(1) + '">' + esc(t) + '</text>';
        }).join('') + '</g>';
    }).join('');
    var box = el('span', { class: 'dr-disc', 'aria-hidden': 'true', 'data-names': names ? '1' : '0' });
    turn = turn || 0;
    box.innerHTML = '<svg viewBox="' + [-r, -r, size, size].join(' ') + '" width="' + size + '" height="' + size + '" focusable="false" data-allow-overflow font-size="' + fs.toFixed(1) + '"><g class="dr-turn" data-turn="' + turn.toFixed(2) + '" transform="rotate(' + turn.toFixed(2) + ')">' + body + '</g></svg>';
    return box;
  }

  function optionList(options) {
    var done = options.some(function (x) { return x.hit; });
    return el('ol', { class: 'dr-opts', 'aria-label': '候補' }, options.map(function (x, i) {
      return el('li', { class: 'dr-op' + (x.hit ? ' hit' : done ? ' off' : ''), 'data-option': x.id, 'aria-current': x.hit ? 'true' : null }, [
        el('span', { class: 'dr-sw', style: 'background:' + COLORS[i % COLORS.length], 'aria-hidden': 'true', text: String(i + 1) }),
        el('span', { class: 'dr-op-name', 'data-nowrap': true }, [
          el('strong', { text: x.name }),
          x.airFits ? el('span', { class: 'dr-air', text: '空気に合う ' + ui.signed(Dopa.config.plan.bonus.air) }) : null,
        ]),
        el('span', { class: 'dr-op-chance', 'data-nowrap': true, text: x.chance + '%' }),
        el('span', { class: 'dr-op-text', 'data-nowrap': true, text: x.text }),
      ]);
    }));
  }

  // カプセルの並び（絵だけ。確率とは関係ない）
  var BALLS = ['N', 'R', 'N', 'SR', 'R', 'N', 'SSR', 'R', 'N', 'SR', 'R', 'N'];
  function machine() {
    return el('span', { class: 'dr-mach-in', 'aria-hidden': 'true' }, [
      el('span', { class: 'dr-dome' }, BALLS.map(function (k) { return el('span', { class: 'dr-ball r-' + k }); })),
      el('span', { class: 'dr-base' }, [el('strong', { text: 'ガチャ' }), el('span', { text: '押して引く' })]),
    ]);
  }

  // 強い順（config の rarities は弱い順）
  function rates(group) {
    return el('dl', { class: 'dr-rates', 'data-rates': group.key }, group.rates.slice().reverse().map(function (x) {
      return el('div', { 'data-rate': x.rarity }, [el('dt', null, [rarity(x.rarity)]), el('dd', { 'data-nowrap': true, text: x.chance + '%' })]);
    }));
  }

  // 上の帯。券の数は v.tickets（演出のあいだは、引く前の数を画面が渡す）
  function head(v, onOdds) {
    return el('header', { class: 'dr-head' }, [
      el('div', { class: 'dr-top' }, [
        el('strong', { class: 'dr-year', 'data-nowrap': true, text: v.year + '年目' }),
        el('span', { class: 'dr-target', 'data-nowrap': true, text: '目標 ' + ui.fmt.rating(v.target) }),
        el('span', { class: 'dr-tickets', 'data-nowrap': true, 'data-tickets': String(v.tickets) }, ['引き直し券 ', el('strong', { text: String(v.tickets) }), '枚']),
        el('button', { type: 'button', class: 'dr-odds', 'data-odds': '1', 'aria-label': '出る確率', onclick: onOdds }, [el('span', { text: '出る' }), el('span', { text: '確率' })]),
      ]),
      el('ol', { class: 'dr-steps', 'aria-label': 'いまの場所' }, v.steps.map(function (s) {
        return el('li', { class: 's-' + s.state, 'data-step': s.key, 'data-state': s.state, 'aria-current': s.state === 'now' ? 'step' : null, 'data-nowrap': true, text: s.label });
      })),
    ]);
  }

  function oddsSheet(v) {
    var t = v.oddsTable;
    if (!t) return null;
    var line = function (left, name, text, right) {
      return el('li', { class: 'dr-odd-line' }, [left, el('span', { class: 'dr-odd-main' }, [el('strong', { text: name }), el('span', { text: text })]), right]);
    };
    return el('section', { class: 'sg-sheet dr-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': '出る確率', 'data-sheet': 'odds' }, [
      el('h3', { class: 'sg-name', text: '出る確率' }),
      el('div', { class: 'scroll sg-body' }, [].concat(
        t.groups.map(function (g) {
          return el('section', { class: 'dr-odd-group', 'data-odds-group': g.key }, [
            el('h4', { 'data-nowrap': true, text: g.label }),
            g.rates ? rates(g) : null,
            g.items.length ? el('ul', { class: 'dr-odd-list' }, g.items.map(function (x) {
              return line(rarity(x.rarity), x.name, x.text, x.chance === null ? null : el('span', { class: 'dr-odd-chance', 'data-chance': x.id, 'data-nowrap': true, text: x.chance + '%' }));
            })) : null,
          ]);
        }),
        t.notes.length ? el('ul', { class: 'dr-odd-notes' }, t.notes.map(function (n) { return el('li', { text: n }); })) : null,
        t.abilities.length ? el('section', { class: 'dr-odd-group' }, [
          el('h4', { 'data-nowrap': true, text: '特殊能力（R以上が持つ）' }),
          el('ul', { class: 'dr-odd-list' }, t.abilities.map(function (a) { return line(null, a.label, a.text, null); })),
        ]) : null,
      )),
      el('div', { class: 'actions sg-foot' }, [
        el('button', { type: 'button', class: 'primary sg-close', 'data-primary': true, 'data-close': '1', text: '閉じる', onclick: ui.singerInfo.closeByTap }),
      ]),
    ]);
  }
  ui.singerInfo.panel('odds', oddsSheet);

  ui.draw = {
    rarity: rarity,
    head: head,
    angles: angles,
    wheel: wheel,
    turnOf: turnOf,
    roll: roll,
    rollFrame: rollFrame,
    land: land,
    play: { can: canPlay, start: startPlay, stop: function () { return finishPlay(true, false); }, cancel: cancelPlay, on: function () { return !!playing; } },
    options: optionList,
    machine: machine,
    rates: rates,
    slot: function (state, reels, texts) {
      return el('span', { class: 'dr-slot', 'data-state': state }, [reels.length ? el('span', { class: 'dr-reels', 'aria-hidden': 'true' }, reels) : null].concat(texts.map(function (t) {
        return el(t.big ? 'strong' : 'span', { 'data-nowrap': true, text: t.text });
      })));
    },
    burst: function (root, small, strongText) {
      if (ui.motion.reduced()) return null;
      var n = el('div', { class: 'dr-burst', 'aria-hidden': 'true' }, [el('span', { text: small }), el('strong', { text: strongText })]);
      n.addEventListener('animationend', function (e) { if (e.target === n) n.remove(); });
      root.appendChild(n);
      return n;
    },
  };
})();
