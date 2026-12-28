// 抽選の画面の部品（T-807。企画書17.7、docs/api.md 13.6。形の見本は docs/mock/gacha-3.html）。使うのは src/ui/screen-draw.js。見た目は src/styles/draw.css。
// 数・文はどれも view と config のまま（%・券の枚数・効き目を画面で計算しない。円の区切りの角度だけは view の chance から作る）。
//
// - ui.draw.rarity(key)：珍しさの札 .dr-bd[data-rarity]（色だけでなく字でも分かる）
// - ui.draw.luck(x)：珍しさごとのひと言 .dr-luck[data-luck]（x は rarity と luck を持つもの。字は view の luck のまま。T-818）
//     view の luck は引く前から全部に付いている。出すのは、もう見せてよいもの（止まった行・開いた札・カットイン）だけ
// - ui.draw.verdict(x)：止まったときの大きいひと言（珍しさの札とひと言）.dr-verdict。高さはどの珍しさでも同じ（回っている画面の形から結果が分からない）
// - ui.draw.tickets(o)：下の帯の引き直し券 .dr-tickets[data-tickets]。5つの抽選で同じ場所（いちばん下のボタンのすぐ上）。
//     o：{ count, from（動かして見せるときの、前の数。省けば動かさない）, gain（ふえたとき { count, lines: [だれ, なぜ] }）, why（引き直せない理由）, note（ひとことの行の並び）,
//          use（使ったあとの枚数「1枚使う 12→11」。1つずつ引き直す抽選だけ。ふえた枚数・note の下の行に出る） }
// - ui.draw.head(v, onOdds)：上の帯。何年目・目標・「出る確率」・音の切りかえと、現在地（view.steps）
// - ui.draw.angles(options)：円の区切り [{ from, size, mid }]（度。真上から右回り。view の chance の割合）
// - ui.draw.wheel(options, size, turn)：円の SVG（.dr-disc）。turn は円の向き（度。省けば 0）。size は直径（px）。
//     当たりが上の印の下に来る向きは ui.draw.turnOf(options, lean)（lean は区切りの真ん中からのずれ。-0.5〜0.5）
//     字が12px で入らない小さな円（WHEEL_NAMES_MIN より小さい）は、名前のかわりに番号を出す（一覧の色の四角にも同じ番号）
// - ui.draw.options(options)：候補の一覧 .dr-opts。どの行にも珍しさの札と、珍しさの縁（.r-SSR など）。当たった行に .hit とひと言、ほかは .off（消さない）
// - ui.draw.pool(group, skip)：司会・演出・特別ゲストの一覧 .dr-pool（view.pool の1組。行は .dr-op で、光り方・ひと言は候補の一覧と同じ。T-819）。
//     司会は顔・肩書き・能力つき。skip は出さない id の並び（もう札で見せているもの。省ける）
// - ui.draw.machine()：ガチャの機械の絵 .dr-mach　ui.draw.rates(group)：珍しさごとの出る確率の4つの箱
// - ui.draw.oddsSheet(v)：「出る確率」のシート（ui.singerInfo.panel に 'odds' の名前で登録。開け閉めは歌手のシートと同じ）
// - ui.draw.play：抽選の「演出中 → 終わり」の仕組み（T-808。下の「演出の仕組み」）　ui.draw.roll：ルーレットの回り方の式　ui.draw.land：止まった音と振動
// - ui.draw.guard：二度押しの守り（D-122。下の「二度押しの守り」）
// - ui.draw.flip：玉が順に開く演出（T-809。下の「玉のめくり」。歌手の8連・1行の引き直し。T-810 の司会・演出も同じもの）
// - ui.draw.ball(key)：玉 .dr-ball　ui.draw.cutin(o)：画面いっぱいのカットイン .dr-cut
// - ui.draw.positions(rows, onHow)：ポジションごとの合う人・合わない人　「ポジションの見方」のシートは 'how' の名前で登録
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 円の区切りと一覧の四角の色（珍しさごと。玉・札と同じ色の仲間）。同じ珍しさは順に濃さを変え、隣り合っても境が消えない。SSR だけは虹
  var COLORS = { N: ['#75695f', '#978a7e', '#5d534c'], R: ['#2a68ad', '#4a8fd8', '#1f4d85'], SR: ['#d69a10', '#b27600', '#e8b53a'] };
  var RAINBOW = ['#ff7d88', '#ffb02e', '#e9d93a', '#4fd18b', '#6bb8ff', '#c493ff']; // draw.css の --rainbow と同じ並び
  var WHEEL_NAMES_MIN = 176; // これより小さい円は番号にする（px）

  // ---- 演出の仕組み（T-808。ルーレット・T-809 の8連・T-810 の司会と演出が使う） ----
  // 結果はもうエンジンが決めている（state は引いたあと）。ここは「見せるのを遅らせる」だけで、いつ終わっても同じ結果の画面になる。
  // - can()：演出を見せるか。見本・自己テスト（ui.motion.active() が false）、動きを減らす設定、裏に回っているときは false（すぐ結果を出す）。
  //     年表・本番の早送りは見ない（D-121。早送りは年をまたいで残るので、効かせると引く楽しみが消える。急ぐ人は画面を押す）
  // - start({ name, ms, root, frame, done })：始める。name は記録と data-fx の名前、ms は全体の長さ、root は画面の根。
  //     frame(elapsed)：1こまごと（始めの 0 も）に、始めからのミリ秒で呼ぶ。何番目の札を開くかなども、この時刻から決める。
  //     done({ skipped, silent })：終わりに1回だけ。silent は、裏に回って終わったので音を鳴らさない
  // - seek(ms)：始めから ms の所まで進めて描く（自己テストが、待たずに途中を見る）
  // - stop()：すぐ終える（「止める」・画面を押した）。cancel()：画面を離れるとき（leave）。done は呼ばない
  // - 終わりは setTimeout が決め、requestAnimationFrame は描くだけ（こまが来ない端末でも必ず終わる）。画面を裏に回したら、すぐ終える
  // 使う画面の決まり：始める前に「この drawn は見せた」と覚える（途中で離れて戻っても、結果の画面になる）
  var playing = null; // { frame, done, entry, start, raf, timer }

  function canPlay() {
    return ui.motion.active() && !ui.motion.reduced() && document.visibilityState !== 'hidden';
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
  function chime(key) {
    LAND[key].forEach(function (name) { ui.sound.cue(name); });
  }
  function land(key) {
    chime(key);
    ui.vibe.buzz(key === 'SR' || key === 'SSR' ? 'jackpot' : 'rank');
  }

  // ---- 二度押しの守り（D-122。5つの抽選の画面に共通） ----
  // 画面を描いてから ui.notice.tapGuardMs までの指・マウスのタップは受けない。守りのあいだに押されたら、そこから数え直す：
  // 演出を止めるつもりの連打が、続けて出る「次へ」「引き直す」に届かない。押すのをやめて守りが明ければ、ふつうに押せる。
  // 数え直すのは watch した画面（引く前・引いたあと）だけ。演出中の画面は数え直さない（連打でも、守りが明けたらすぐ止まる）
  var guardAt = null;
  var guard = {
    at: function () { return guardAt; },
    reset: function () { guardAt = ui.notice.now(); },
    blocks: function (e) { return guardAt !== null && ui.notice.tooSoon(guardAt, e); },
    watch: function (root) {
      root.addEventListener('click', function (e) {
        if (guard.blocks(e)) guardAt = Math.max(guardAt, e.timeStamp);
      }, true);
    },
  };

  // ---- 玉のめくり（T-809。長さは見本 docs/mock/gacha-3.html に合わせた、画面だけの数。ミリ秒） ----
  var TURN_MS = 660; // 機械が揺れる
  var TURN_TICKS = 6;
  var LINE_MS = 500; // 玉が並んでから、1つ目が揺れるまで
  var SHAKE_MS = 180; // 開く前に揺れる
  var UP_MS = 420; // 玉の色が上がってから開くまで（昇格）
  var CUT_MS = { N: 1200, R: 1200, SR: 900, SSR: 1900 }; // カットイン。SR は何組も続くことがあるので短い
  var HOLD_MS = 200; // 開いてから次の玉まで
  var TAIL_MS = 500; // 最後の玉が開いてから、終わるまで
  var UP_CHANCE = 0.35; // 1つ下の珍しさの色から始まる割合（R 以上の玉。飾り）
  var ONE = { shake: 450, up: 380, cut: { SR: 1200, SSR: 1900 }, chance: 0.5 }; // 1つだけの引き直し（すぐ変わる）

  // 玉の始めの色。1つ下から始まると、開く前に色が上がる。x（0〜1）は画面が決まった数から作る（描き直しても同じ）
  function firstColor(key, x, chance) {
    var i = Dopa.config.gacha.rarities.indexOf(key);
    return i > 0 && x < chance ? Dopa.config.gacha.rarities[i - 1] : key;
  }
  // 時刻の表を作る。o：
  //   items … 開く順の [{ rarity, from（玉の始めの色）, cut（カットインの長さ。0 なら出さない）, shake（揺れる長さ。省けばふつうの長さ） }]
  //   turn … 機械を回す所から始めるか　one … 1つだけの引き直し（ONE の長さ。開いたらすぐ終わり、結果の画面がその1つを見せる）
  //   still … 見本の静止画（音と振動を求めない）
  //   on … { line() 玉を並べる, shake(i), up(i) 色を上げる, cut(i) カットイン, open(i) 開く（カットインも消す） }
  // 戻り { ms, frame, at: { shake, cut, open }（1つずつの時刻）, rest() }。ms・frame は ui.draw.play.start にそのまま渡す。
  //   rest() は、まだ音を鳴らしていないもののうち、いちばん強い珍しさ（途中で終えたときに ui.draw.land で鳴らす。なければ null）
  function flip(o) {
    var steps = [];
    var next = 0;
    var t = 0;
    var at = { shake: [], cut: [], open: [] };
    var heard = o.items.map(function () { return false; });
    var add = function (ms, fn, i) { steps.push({ at: ms, fn: fn, i: i }); };
    // 見本の静止画（still）は、音も振動も求めない
    var tick = function () {
      if (o.still) return;
      ui.sound.cue('tick', { seconds: 0.01 });
      ui.vibe.tick();
    };
    if (o.turn) {
      for (var k = 0; k < TURN_TICKS; k++) add((k * TURN_MS) / TURN_TICKS, tick);
      t = TURN_MS;
    }
    if (o.on.line) {
      add(t, o.on.line);
      t += LINE_MS;
    }
    o.items.forEach(function (x, i) {
      at.shake[i] = t;
      add(t, function () { tick(); o.on.shake(i); });
      t += x.shake || (o.one ? ONE.shake : SHAKE_MS);
      if (x.from !== x.rarity) {
        add(t, function () { if (!o.still) ui.sound.cue('event'); o.on.up(i); });
        t += o.one ? ONE.up : UP_MS;
      }
      if (x.cut) {
        at.cut[i] = t;
        add(t, function () { heard[i] = true; if (!o.still) land(x.rarity); o.on.cut(i); });
        t += x.cut;
      }
      if (o.one) return;
      at.open[i] = t;
      add(t, function () {
        if (!heard[i] && !o.still) chime(x.rarity);
        heard[i] = true;
        o.on.open(i);
      });
      t += HOLD_MS;
    });
    if (!o.one) t += TAIL_MS;
    return {
      ms: t,
      at: at,
      // 時刻の来たものを、順に全部する（こまが飛んでも抜けない）
      frame: function flipFrame(ms) {
        while (next < steps.length && steps[next].at <= ms) steps[next++].fn();
      },
      rest: function () {
        return Dopa.config.gacha.rarities.filter(function (key) { return o.items.some(function (x, i) { return !heard[i] && x.rarity === key; }); }).pop() || null;
      },
    };
  }
  function ball(key) {
    return el('span', { class: 'dr-ball r-' + key, 'data-ball': key, 'aria-hidden': 'true' });
  }
  // o：{ rarity, luck（珍しさごとのひと言）, label（上の字）, name, sid（歌手の id。省ける）, face（顔の絵。省ける）, sub（下の行の並び。字か、ui.words で分けたもの）, lines（名前の分け方。省ける） }
  function cutin(o) {
    return el('div', { class: 'dr-cut r-' + o.rarity, 'data-cut': o.rarity, 'aria-hidden': 'true' }, [
      el('span', { class: 'dr-cut-label', text: o.label }),
      rarity(o.rarity),
      o.luck ? luck(o) : null,
      o.face || null,
      nameBox(o.name, o.sid, 'dr-cut-name', o.lines),
    ].concat((o.sub || []).filter(Boolean).map(function (t) { return el('span', { class: 'dr-cut-sub' }, typeof t === 'string' ? ui.phrases(t) : t); })));
  }
  // 名前を切れのよい所で2行までに分け、それでも長い行は幅を詰める（入れたあとに ui.fitNames）
  function nameBox(name, sid, cls, given) {
    var lines = given || ui.nameLines(name);
    var one = lines.length === 1;
    if (!one && lines[1].charAt(0) === '・') lines = [lines[0] + '・', lines[1].slice(1)]; // 「・」を行の頭に置かない
    return el('strong', { class: cls, 'data-sname': one ? null : sid }, lines.map(function (t) {
      return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-sname': one ? sid : null, text: t })]);
    }));
  }

  // ---- ポジション（合う人・合わない人） ----
  function weightOf(key) {
    return Dopa.config.gacha.positions.filter(function (p) { return p.key === key; })[0].weight;
  }
  function howButton(onHow) {
    return el('button', { type: 'button', class: 'dr-how', 'data-how': '1', 'aria-label': 'ポジションの見方', onclick: onHow }, [el('span', { text: 'ポジション' }), el('span', { text: 'の見方' })]);
  }
  function positions(rows, onHow) {
    return el('section', { class: 'dr-posbox' }, [
      el('div', { class: 'dr-posbox-head' }, [el('p', null, [el('strong', { text: '歌う順' }), 'で、合う人（◎）がちがう']), howButton(onHow)]),
      el('ol', { 'aria-label': 'ポジションごとの、合う人と合わない人' }, rows.map(function (r) {
        var w = weightOf(r.key);
        return el('li', { 'data-position': r.key, 'data-nowrap': true }, [
          el('b', { text: r.label }),
          el('span', { class: 'good', text: r.good ? '◎' + r.good : r.note }),
          el('span', { class: 'bad', text: r.bad ? '△' + r.bad : '' }),
          w > 1 ? el('em', { text: w + '倍' }) : null,
        ]);
      })),
    ]);
  }
  // 「2000年代が◎、」を、数字の途中でも印の前でも折らない：句（ui.phraseParts）のうち、印で始まるものは前の句とつなぐ
  function markWords(text) {
    var parts = ui.phraseParts(text).reduce(function (out, t) {
      if (/^[◎○△]/.test(t) && out.length) out[out.length - 1] += t;
      else out.push(t);
      return out;
    }, []);
    return el('span', null, parts.map(function (t) { return el('span', { class: 'phrase', text: t }); }));
  }
  function howSheet(v) {
    if (!v.lineup) return null;
    var fit = Dopa.config.gacha.fit;
    return el('section', { class: 'sg-sheet dr-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'ポジションの見方', 'data-sheet': 'how' }, [
      el('h3', { class: 'sg-name', text: 'ポジションの見方' }),
      el('div', { class: 'scroll sg-body' }, [
        el('p', null, ui.phrases('歌う順番ごとに、向いている歌手がちがう。向きで、その歌手の力が変わる。')),
        el('ul', { class: 'dr-how-fit' }, [['◎', '最高', 2], ['○', 'ふつう', 1], ['△', '苦手', 0]].map(function (x) {
          return el('li', { class: 'f-' + x[2] }, [el('b', { text: x[0] + ' ' + x[1] }), el('span', { text: '力が' + fit[x[2]] + '倍' })]);
        })),
        el('ol', { class: 'dr-how-list' }, Dopa.lineup.positionViews().map(function (p) {
          return el('li', { 'data-how-position': p.key }, [el('b', { 'data-nowrap': true, text: p.label }), markWords(p.text)]);
        })),
        el('p', null, ui.phrases('行の右の数字は、その歌手が歌っている時間に足される視聴率。')),
      ]),
      el('div', { class: 'actions sg-foot' }, [
        el('button', { type: 'button', class: 'primary sg-close', 'data-primary': true, 'data-close': '1', text: '閉じる', onclick: ui.singerInfo.closeByTap }),
      ]),
    ]);
  }
  ui.singerInfo.panel('how', howSheet);

  function rarity(key) {
    return el('span', { class: 'dr-bd r-' + key, 'data-rarity': key, 'data-nowrap': true, text: key });
  }

  function luck(x) {
    return el('span', { class: 'dr-luck r-' + x.rarity, 'data-luck': x.rarity, 'data-nowrap': true, text: x.luck });
  }
  function verdict(x) {
    return el('p', { class: 'dr-verdict r-' + x.rarity }, [rarity(x.rarity), luck(x)]);
  }

  // 並びの順に、同じ珍しさの中で何番目か
  function shades(options) {
    var n = {};
    return options.map(function (x) { return (n[x.rarity] = (n[x.rarity] || 0) + 1) - 1; });
  }
  function colorOf(x, shade) {
    return COLORS[x.rarity] ? COLORS[x.rarity][shade % COLORS[x.rarity].length] : null; // null は虹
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
    var nth = shades(options);
    // 虹の区切り：中心から縁へ。同じ珍しさが隣り合っても見分けられるように、始めの色をずらす
    var defs = options.map(function (x, i) {
      if (colorOf(x, nth[i])) return '';
      return '<radialGradient id="dr-rb' + i + '" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="' + r + '">' + RAINBOW.map(function (c, k) {
        return '<stop offset="' + (0.2 + (0.8 * k) / (RAINBOW.length - 1)).toFixed(2) + '" stop-color="' + RAINBOW[(k + nth[i] * 2) % RAINBOW.length] + '"></stop>';
      }).join('') + '</radialGradient>';
    }).join('');
    var body = options.map(function (x, i) {
      var a = parts[i];
      // 1行で入る長さ（半径の6割あまりまで。印や縁にかからない）なら折らない
      var lines = !names ? [String(i + 1)] : x.name.length * fs <= r * 0.62 ? [x.name] : ui.nameLines(x.name);
      return '<path data-slice="' + esc(x.id) + '" data-deg="' + a.size.toFixed(2) + '" d="M0 0L' + point(a.from, r) + 'A' + r + ' ' + r + ' 0 ' + (a.size > 180 ? 1 : 0) + ' 1 ' + point(a.from + a.size, r) + 'Z" fill="' + (colorOf(x, nth[i]) || 'url(#dr-rb' + i + ')') + '"></path>' +
        '<g transform="rotate(' + (a.mid - 90).toFixed(2) + ')">' + lines.map(function (t, j) {
          return '<text x="' + (r * 0.64).toFixed(1) + '" y="' + (fs * (0.36 + (j - (lines.length - 1) / 2) * 1.08)).toFixed(1) + '">' + esc(t) + '</text>';
        }).join('') + '</g>';
    }).join('');
    var box = el('span', { class: 'dr-disc', 'aria-hidden': 'true', 'data-names': names ? '1' : '0' });
    turn = turn || 0;
    box.innerHTML = '<svg viewBox="' + [-r, -r, size, size].join(' ') + '" width="' + size + '" height="' + size + '" focusable="false" data-allow-overflow font-size="' + fs.toFixed(1) + '"><defs>' + defs + '</defs><g class="dr-turn" data-turn="' + turn.toFixed(2) + '" transform="rotate(' + turn.toFixed(2) + ')">' + body + '</g></svg>';
    return box;
  }

  // hit が付くのは、止まったあとの view だけ（回っているあいだは画面が hit を伏せて渡す）。ひと言はその行にだけ出す
  function optionList(options) {
    var done = options.some(function (x) { return x.hit; });
    var nth = shades(options);
    return el('ol', { class: 'dr-opts', 'aria-label': '候補' }, options.map(function (x, i) {
      var color = colorOf(x, nth[i]);
      return el('li', { class: opClass(x, done), 'data-option': x.id, 'aria-current': x.hit ? 'true' : null }, [
        x.hit ? luck(x) : null,
        el('span', { class: 'dr-sw' + (color ? '' : ' rainbow'), style: color ? 'background:' + color : null, 'aria-hidden': 'true', text: String(i + 1) }),
        el('span', { class: 'dr-op-name', 'data-nowrap': true }, [
          rarity(x.rarity),
          el('strong', { text: x.name }),
          x.airFits ? el('span', { class: 'dr-air', text: '空気に合う ' + ui.signed(Dopa.config.plan.bonus.air) }) : null,
        ]),
        el('span', { class: 'dr-op-chance', 'data-nowrap': true, text: x.chance + '%' }),
        el('span', { class: 'dr-op-text', 'data-nowrap': true, text: x.text }),
      ]);
    }));
  }

  function opClass(x, done) {
    return 'dr-op r-' + x.rarity + (x.hit ? ' hit' : done ? ' off' : '');
  }
  function poolList(group, skip) {
    var items = group.items.filter(function (x) { return !skip || skip.indexOf(x.id) < 0; });
    var done = items.some(function (x) { return x.hit; });
    return el('ol', { class: 'dr-opts dr-pool pool-' + group.key, 'aria-label': group.label + 'の一覧' }, items.map(function (x) {
      return el('li', { class: opClass(x, done), 'data-pool': x.id, 'aria-current': x.hit ? 'true' : null }, x.face
        ? [
          x.hit ? luck(x) : null,
          ui.singerFace({ genre: x.color, face: x.face }, { size: 'm' }),
          el('span', { class: 'dr-op-name', 'data-nowrap': true }, [rarity(x.rarity), el('strong', { text: x.name }), el('span', { class: 'dr-op-job', text: x.job })]),
          el('span', { class: 'dr-op-text fitn' }, [el('span', { class: 'fitn-in' }, [x.ability ? el('b', { text: x.ability }) : null, el('span', { text: x.text })])]),
        ]
        : [rarity(x.rarity), el('span', { class: 'dr-op-line' }, [el('strong', { 'data-nowrap': true, text: x.name }), el('span', { class: 'dr-op-text' }, ui.words(x.text))])]);
    }));
  }

  // カプセルの並び（絵だけ。確率とは関係ない）
  var BALLS = ['N', 'R', 'N', 'SR', 'R', 'N', 'SSR', 'R', 'N', 'SR', 'R', 'N'];
  function machine() {
    return el('span', { class: 'dr-mach-in', 'aria-hidden': 'true' }, [
      el('span', { class: 'dr-dome' }, BALLS.map(ball)),
      el('span', { class: 'dr-base' }, [el('strong', { text: 'ガチャ' }), el('span', { text: '押して引く' })]),
    ]);
  }

  // 強い順（config の rarities は弱い順）
  function rates(group) {
    return el('dl', { class: 'dr-rates', 'data-rates': group.key }, group.rates.slice().reverse().map(function (x) {
      return el('div', { 'data-rate': x.rarity }, [el('dt', null, [rarity(x.rarity)]), el('dd', { 'data-nowrap': true, text: x.chance + '%' })]);
    }));
  }

  // 音の切りかえ（演出の途中でも押せる。描き直さず、字だけ直す）
  function soundButton() {
    var paint = function (b, on) {
      b.setAttribute('data-sound', on ? 'on' : 'off');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.lastChild.textContent = on ? 'オン' : 'オフ';
    };
    var button = el('button', { type: 'button', class: 'dr-odds dr-sound', onclick: function () { paint(button, ui.store.togglePref('sound')); } }, [el('span', { text: '音' }), el('span')]);
    paint(button, ui.sound.on());
    return button;
  }

  // 下の帯の引き直し券。数の字はいつも後の数で、動きは見た目だけ（CSS が前の数 data-from を送り出し、帯を光らせる）
  function tickets(o) {
    var move = o.from !== undefined && o.from !== null && o.from !== o.count;
    var g = o.gain;
    var use = o.use ? el('span', { class: 'fitn dr-use', 'data-use': '1' }, [el('span', { class: 'fitn-in', text: o.use })]) : null;
    return el('div', { class: 'dr-tickets' + (move ? ' move' : ''), 'data-tickets': String(o.count) }, [
      el('p', { class: 'dr-tickets-now', 'data-nowrap': true }, [
        '引き直し券 のこり ',
        el('strong', { 'data-from': move ? String(o.from) : null }, [el('span', { text: String(o.count) })]),
        '枚',
      ]),
      g ? el('p', { class: 'dr-gain' + (use ? ' with-use' : ''), 'data-gain': String(g.count) }, [
        el('b', { 'data-nowrap': true, text: '+' + g.count + '枚' }),
        el('span', { class: 'dr-gain-why' }, g.lines.map(function (t) { return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', text: t })]); })),
        use,
      ]) : null,
      o.why ? whyText(o.why) : null,
      o.note ? el('p', { class: 'dr-first', 'data-first': '1' }, o.note.map(function (t) { return el('span', { text: t }); }).concat(use || [])) : null,
    ]);
  }
  // 引き直せない理由。「（1枚いる）」の前でだけ折る
  function whyText(why) {
    var i = why.indexOf('（');
    return el('span', { class: 'dr-why', 'data-why': '1' }, (i > 0 ? [why.slice(0, i), why.slice(i)] : [why]).map(function (t) { return el('span', { 'data-nowrap': true, text: t }); }));
  }

  // 上の帯。引き直し券は下の帯に1つだけ（2か所にあると、どちらを見るか迷う。D-129）
  function head(v, onOdds) {
    return el('header', { class: 'dr-head' }, [
      el('div', { class: 'dr-top' }, [
        el('span', { class: 'dr-when' }, [
          el('strong', { class: 'dr-year', 'data-nowrap': true, text: v.year + '年目' }),
          el('span', { class: 'dr-target', 'data-nowrap': true, text: '目標 ' + ui.fmt.rating(v.target) }),
        ]),
        el('button', { type: 'button', class: 'dr-odds', 'data-odds': '1', 'aria-label': '出る確率', onclick: onOdds }, [el('span', { text: '出る' }), el('span', { text: '確率' })]),
        soundButton(),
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
      return el('li', { class: 'dr-odd-line' }, [left, el('span', { class: 'dr-odd-main' }, [el('strong', { text: name }), el('span', null, text)]), right]);
    };
    return el('section', { class: 'sg-sheet dr-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': '出る確率', 'data-sheet': 'odds' }, [
      el('h3', { class: 'sg-name', text: '出る確率' }),
      el('div', { class: 'scroll sg-body' }, [].concat(
        t.groups.map(function (g) {
          return el('section', { class: 'dr-odd-group', 'data-odds-group': g.key }, [
            el('h4', { 'data-nowrap': true, text: g.label }),
            g.rates ? rates(g) : null,
            g.items.length ? el('ul', { class: 'dr-odd-list' }, g.items.map(function (x) {
              return line(rarity(x.rarity), x.name, g.key === 'stage' || g.key === 'guest' ? ui.words(x.text) : [x.text], x.chance === null ? null : el('span', { class: 'dr-odd-chance', 'data-chance': x.id, 'data-nowrap': true, text: x.chance + '%' }));
            })) : null,
          ]);
        }),
        t.notes.length ? el('ul', { class: 'dr-odd-notes' }, t.notes.map(function (n) { return el('li', { text: n }); })) : null,
        t.abilities.length ? el('section', { class: 'dr-odd-group' }, [
          el('h4', { 'data-nowrap': true, text: '特殊能力（R以上が持つ）' }),
          el('ul', { class: 'dr-odd-list' }, t.abilities.map(function (a) { return line(null, a.label, [a.text], null); })),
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
    luck: luck,
    verdict: verdict,
    tickets: tickets,
    whyText: whyText,
    head: head,
    angles: angles,
    wheel: wheel,
    turnOf: turnOf,
    roll: roll,
    rollFrame: rollFrame,
    land: land,
    play: { can: canPlay, start: startPlay, stop: function () { return finishPlay(true, false); }, cancel: cancelPlay, on: function () { return !!playing; }, seek: function (ms) { if (playing) playing.frame(ms); } },
    guard: guard,
    flip: flip,
    firstColor: firstColor,
    upChance: { many: UP_CHANCE, one: ONE.chance },
    cutMs: { many: CUT_MS, one: ONE.cut },
    ball: ball,
    cutin: cutin,
    nameBox: nameBox,
    positions: positions,
    howButton: howButton,
    options: optionList,
    pool: poolList,
    machine: machine,
    rates: rates,
  };
})();
