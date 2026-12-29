// 画面 title の自己テスト（T-203。UC1。T-403 で切りかえ・試聴・遊び方・曲を足した）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  // いちばん下の行のボタン（表示領域に入っていて押せるもの）。
  // .scroll の箱の中のボタンは、箱の枠で切った見えている下端で比べ、箱の外に隠れているものは数えない（T-403。試聴の面の曲のボタン）
  ui.bottomButtons = function (root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || nodes[i].disabled) continue;
      var bottom = r.bottom;
      var box = nodes[i].closest('.scroll');
      if (box) {
        var b = box.getBoundingClientRect();
        if (r.top >= b.bottom - 1 || r.bottom <= b.top + 1) continue;
        bottom = Math.min(r.bottom, b.bottom);
      }
      if (bottom > ui.viewBox().bottom + 1) continue;
      list.push({ node: nodes[i], bottom: bottom });
      if (low === null || bottom > low) low = bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  };

  ui.registerSelfTest('タイトル：主ボタンがいちばん下にある', function (ctx) {
    var low = ui.bottomButtons(ctx.root);
    if (!low.length) return 'ボタンがない';
    var primary = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    return primary.length === 1 || 'いちばん下の行に主ボタンがない（' + low.length + '個）';
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：最高記録の欄が保存の best と合う', function (ctx) {
    if (ui.titleFace !== 'main') return { ok: true, detail: '面 ' + ui.titleFace + '（もとの面だけを見る）' };
    var best = ui.titleBest;
    var years = ctx.root.querySelector('.best-years');
    var rating = ctx.root.querySelector('.best-rating');
    var none = ctx.root.querySelector('.best-none');
    if (!best) return (!!none && !years && !rating) || '最高記録がないのに数が出ている';
    if (!years || !rating || none) return '最高記録があるのに欄が出ていない';
    var ok = years.textContent.indexOf(String(best.years)) >= 0 && rating.textContent.indexOf(ui.fmt.rating(best.bestRating)) >= 0;
    return ok ? { ok: true, detail: years.textContent + ' / ' + rating.textContent } : '在任年数か最高視聴率が best と違う';
  }, { screen: 'title' });

  // 続き（T-304。UC1。docs/backlog.md「T-304 の完了条件」6）
  ui.registerSelfTest('タイトル：続きがあるときだけ「続きから」と2回押しの「はじめから」', function (ctx) {
    var run = ui.titleRun;
    var resume = ctx.root.querySelector('[data-resume]');
    var restart = ctx.root.querySelector('button[data-confirm]');
    if (ui.titleFace !== 'main') return { ok: true, detail: '面 ' + ui.titleFace + '（もとの面だけを見る）' };
    // 主ボタンの行（.actions）だけを数える（T-403 から、上に切りかえと試聴・遊び方のボタンがある）
    var buttons = ctx.root.querySelectorAll('.actions button');
    var startOnly = buttons.length === 1 && buttons[0].hasAttribute('data-primary') && buttons[0].textContent === 'はじめる';
    if (!run) {
      if (resume || restart || ctx.root.querySelector('.resume')) return '続きがないのに「続きから」か「はじめから」か続きの欄がある';
      return startOnly || '続きがないのに主ボタンが「はじめる」1つでない';
    }
    if (!resume || !restart) return '続きがあるのに「続きから」か「はじめから」がない';
    if (!resume.hasAttribute('data-primary') || resume.textContent !== '続きから') return '「続きから」が主ボタンでない';
    var low = ui.bottomButtons(ctx.root);
    if (low.length !== 1 || low[0] !== resume) return 'いちばん下の行が「続きから」だけでない（' + low.length + '個）';
    if (low.indexOf(restart) >= 0) return '「はじめから」がいちばん下にある';
    if (restart.textContent !== 'はじめから' && restart.textContent !== 'もう一度押すと続きが消えます') return '「はじめから」の文字が違う: ' + restart.textContent;
    if (restart.getBoundingClientRect().bottom > resume.getBoundingClientRect().top + 1) return '「はじめから」が「続きから」の上にない';
    return { ok: true, detail: restart.textContent + ' / ' + resume.textContent };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：続きの欄の年が続きの state の year と同じ', function (ctx) {
    if (ui.titleFace !== 'main') return { ok: true, detail: '面 ' + ui.titleFace + '（もとの面だけを見る）' };
    var run = ui.titleRun;
    var year = ctx.root.querySelector('.resume-year');
    if (!run) return !year || '続きがないのに年が出ている';
    if (!year) return '続きがあるのに年が出ていない';
    var want = Dopa.engine.view(run).year + '年目の4月から';
    return year.textContent === want ? { ok: true, detail: year.textContent } : '年が違う: ' + year.textContent + '（' + want + '）';
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：版が config.version と同じ', function (ctx) {
    if (ui.titleFace !== 'main') return { ok: true, detail: '面 ' + ui.titleFace + '（もとの面だけを見る）' };
    var ver = ctx.root.querySelector('.ver');
    return (!!ver && ver.textContent === 'ver ' + Dopa.config.version) || '版の文字が違う';
  }, { screen: 'title' });

  // ---- T-823：シリーズの入口への1行（G-10） ----
  ui.registerSelfTest('タイトル：入口へのリンクと引っ越しの案内は、その場所のときだけ（リンクは ../、案内はリンクでない）', function (ctx) {
    var lines = ctx.root.querySelectorAll('[data-series]');
    var links = ctx.root.querySelectorAll('a');
    var want = { 'series-link': 'link', moved: 'moved' }[ui.params.preset || ''] || null;
    if (!want) return (!lines.length && !links.length) ? { ok: true, detail: 'どちらも出ていない' } : 'ふつうのタイトルにリンクか案内が出ている（' + lines.length + '・' + links.length + '）';
    if (lines.length !== 1 || lines[0].getAttribute('data-series') !== want) return want + ' の1行がない（' + lines.length + '個）';
    var text = lines[0].textContent;
    if (want === 'link') {
      if (links.length !== 1 || !lines[0].contains(links[0])) return 'リンクが ' + links.length + ' 個';
      if (links[0].getAttribute('href') !== '../') return 'href が ' + links[0].getAttribute('href');
      if (text !== 'ドパシリーズのほかのゲーム') return 'リンクの文が違う: ' + text;
    } else {
      if (links.length || lines[0].querySelector('button, [onclick], [role]')) return '案内がリンクかボタンになっている';
      if (text !== '新しい場所で遊べます：dopa-games.pages.dev（ここで遊んだ名鑑は引き継がれません）') return '案内の文が違う: ' + text;
    }
    // ほかの部品に重ならず、主ボタンより上にある
    var r = lines[0].getBoundingClientRect();
    var prev = lines[0].previousElementSibling.getBoundingClientRect();
    var next = lines[0].nextElementSibling.getBoundingClientRect();
    if (r.top < prev.bottom - 1 || r.bottom > next.top + 1) return '上か下の部品に重なっている（' + [prev.bottom, r.top, r.bottom, next.top].map(Math.round).join(' ') + '）';
    var problems = ui.fitProblems(ctx.root);
    return problems.length ? '1画面に収まらない: ' + problems.join('、') : { ok: true, detail: text };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：開いている場所の見分け（ホスト名の終わりで見る）', function () {
    var bad = [
      ['dopa-games.pages.dev', 'link'], ['abc123.dopa-games.pages.dev', 'link'], ['necoak.github.io', 'moved'],
      ['', null], ['localhost', null], ['127.0.0.1', null], ['pages.dev.example', null], ['mypages.dev', null], ['github.io.example', null],
    ].filter(function (x) { return ui.seriesPlace(x[0]) !== x[1]; });
    return bad.length ? '見分けが違う: ' + bad.map(function (x) { return x[0] + '→' + ui.seriesPlace(x[0]); }).join('、') : true;
  }, { screen: 'title' });

  // ---- T-403：切りかえ・試聴・遊び方・曲（docs/backlog.md「T-403 の完了条件」8） ----
  function sameKeys(a, b) {
    return a.length === b.length && a.every(function (k, i) { return k === b[i]; });
  }

  ui.registerSelfTest('タイトル：面が data-face と ui.titleFace で同じ', function (ctx) {
    var faces = ctx.root.querySelectorAll('.screen[data-face]');
    if (faces.length !== 1) return '面の根（data-face）が ' + faces.length + ' 個';
    var f = faces[0].getAttribute('data-face');
    if (['main', 'sounds', 'howto'].indexOf(f) < 0) return '知らない面: ' + f;
    var want = { returning: 'main', resume: 'main', sounds: 'sounds', howto: 'howto' }[ui.params.preset || ''] || 'main';
    if (f !== ui.titleFace || f !== want) return '面が違う: data-face ' + f + '・ui.titleFace ' + ui.titleFace + '（見本から ' + want + '）';
    return { ok: true, detail: f };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：音・振動の切りかえ（data-sound・data-vibe）が ui.sound.on()・ui.vibe.on() と合い、主ボタンでも2回押しでもない', function (ctx) {
    var snd = ctx.root.querySelectorAll('[data-sound]');
    var vib = ctx.root.querySelectorAll('[data-vibe]');
    var face = ui.titleFace;
    if (face === 'main' || face === 'sounds') { if (snd.length !== 1) return '音の切りかえが ' + snd.length + ' 個'; }
    else if (snd.length) return '遊び方の面に音の切りかえがある';
    var wantVibe = face === 'main' && ui.vibe.supported() ? 1 : 0;
    if (vib.length !== wantVibe) return '振動の切りかえが ' + vib.length + ' 個（' + wantVibe + ' 個のはず。振動できる端末 ' + ui.vibe.supported() + '）';
    var bad = [];
    function look(list, name, on) {
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (b.getAttribute('data-' + name) !== (on ? 'on' : 'off')) bad.push(name + ' の印が ' + b.getAttribute('data-' + name));
        if (b.hasAttribute('data-primary') || b.hasAttribute('data-confirm')) bad.push(name + ' が主ボタンか2回押し');
        if (b.textContent.indexOf(on ? 'オン' : 'オフ') < 0) bad.push(name + ' の文字が ' + b.textContent);
      }
    }
    look(snd, 'sound', ui.sound.on());
    look(vib, 'vibe', ui.vibe.on());
    return bad.length ? bad.join('、') : { ok: true, detail: '音 ' + snd.length + '・振動 ' + vib.length + '（音 ' + ui.sound.on() + '・振動 ' + ui.vibe.on() + '）' };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：もとの面に「サウンドの試聴」「遊び方」（主ボタンでも2回押しでもない）', function (ctx) {
    var tools = ctx.root.querySelectorAll('[data-face-open]');
    if (ui.titleFace !== 'main') return tools.length === 0 || '試聴・遊び方の面に、面を開くボタンがある';
    var names = Array.prototype.map.call(tools, function (b) { return b.getAttribute('data-face-open'); });
    if (!sameKeys(names, ['sounds', 'howto'])) return '面を開くボタンが ' + names.join('・');
    for (var i = 0; i < tools.length; i++) if (tools[i].hasAttribute('data-primary') || tools[i].hasAttribute('data-confirm')) return '面を開くボタンが主ボタンか2回押し';
    var low = ui.bottomButtons(ctx.root);
    for (var k = 0; k < low.length; k++) if (low[k].hasAttribute('data-face-open')) return '面を開くボタンがいちばん下の行にある';
    return { ok: true, detail: tools[0].textContent + ' / ' + tools[1].textContent };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：試聴・遊び方の面のいちばん下が主ボタン「もどる」だけ', function (ctx) {
    var back = ctx.root.querySelector('[data-back]');
    if (ui.titleFace === 'main') return !back || 'もとの面に「もどる」がある';
    if (!back || !back.hasAttribute('data-primary') || back.textContent !== 'もどる') return '「もどる」が主ボタンでない';
    var low = ui.bottomButtons(ctx.root);
    return (low.length === 1 && low[0] === back) || 'いちばん下の行が「もどる」だけでない（' + low.length + '個）';
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：試聴の面の曲のボタンが config.genres の数 × config.sound.tunes で、ジャンルの名前が config の label と同じ', function (ctx) {
    var rows = ctx.root.querySelectorAll('.tt-genre');
    var tunes = ctx.root.querySelectorAll('.tt-tune');
    if (ui.titleFace !== 'sounds') return (!rows.length && !tunes.length) || '試聴の面でないのに曲のボタンがある';
    var G = Dopa.config.genres;
    var n = Dopa.config.sound.tunes;
    if (rows.length !== G.length) return 'ジャンルの行が ' + rows.length + '（' + G.length + '）';
    if (tunes.length !== G.length * n) return '曲のボタンが ' + tunes.length + '（' + G.length * n + '）';
    for (var i = 0; i < G.length; i++) {
      var label = rows[i].querySelector('.tt-genre-label');
      if (rows[i].getAttribute('data-genre') !== G[i].key || !label || label.textContent !== G[i].label) return (i + 1) + '行目のジャンルが ' + (label ? label.textContent : '（なし）') + '（' + G[i].label + '）';
      if (rows[i].querySelectorAll('.tt-tune').length !== n) return G[i].label + ' の曲のボタンが ' + n + ' 個でない';
    }
    var on = ctx.root.querySelectorAll('.tt-tune.on');
    if (on.length || ui.music.playing()) return '見本で「再生中」の印がある（' + on.length + '）';
    return { ok: true, detail: G.length + 'ジャンル × ' + n + '曲' };
  }, { screen: 'title' });

  // T-504 の完了条件4（宿題 H-048 (2)）：試聴の面の型のひとことは、どのジャンルも見出しの下の行にある（横に並ぶものと改行するものが混ざらない）
  ui.registerSelfTest('タイトル：試聴の面の型のひとことが、どのジャンルも見出しの下の行にある', function (ctx) {
    var rows = ctx.root.querySelectorAll('.tt-genre');
    if (ui.titleFace !== 'sounds') return { ok: true, detail: '試聴の面でない' };
    var bad = [];
    for (var i = 0; i < rows.length; i++) {
      var label = rows[i].querySelector('.tt-genre-label');
      var sub = rows[i].querySelector('.tt-genre-sub');
      if (!label || !sub || !sub.textContent) continue;
      var l = label.getBoundingClientRect();
      var r = sub.getBoundingClientRect();
      if (r.top < l.bottom - 1 || Math.abs(r.left - l.left) > 1) bad.push(label.textContent);
    }
    return bad.length ? '見出しの横に並んでいる: ' + bad.join('、') : { ok: true, detail: rows.length + 'ジャンルとも下の行' };
  }, { screen: 'title' });

  // T-505 の追加 C（宿題 H-058 (1)）：高さ844以上なら、7ジャンルの曲ボタンがすべて .tt-songs の見える範囲に入る（送らずに全部押せる）。
  // それより低い画面は前から送る形なので、箱が縦に送れることだけを見る
  ui.registerSelfTest('タイトル：試聴の面で、高さ844以上なら全部の曲ボタンが .tt-songs の見える範囲に入る（低い画面は箱を送れる）', function (ctx) {
    if (ui.titleFace !== 'sounds') return { ok: true, detail: '試聴の面でない' };
    var box = ctx.root.querySelector('.tt-songs');
    var tunes = ctx.root.querySelectorAll('.tt-tune');
    if (!box || !tunes.length) return '曲のボタンの箱がない';
    var b = box.getBoundingClientRect();
    if (ui.viewBox().height < 844) {
      var oy = getComputedStyle(box).overflowY;
      if (box.scrollHeight > box.clientHeight + 1 && oy !== 'auto' && oy !== 'scroll') return '箱があふれているのに送れない（overflow-y ' + oy + '）';
      return { ok: true, detail: '高さ ' + ui.viewBox().height + ' は送る形（あふれ ' + Math.max(0, box.scrollHeight - box.clientHeight) + 'px）' };
    }
    var out = [];
    for (var i = 0; i < tunes.length; i++) {
      var r = tunes[i].getBoundingClientRect();
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1) out.push(tunes[i].closest('.tt-genre').getAttribute('data-genre') + ' ' + (r.bottom - b.bottom).toFixed(1) + 'px');
    }
    if (out.length) return out.length + '個の曲ボタンが見える範囲の外: ' + out.join('、');
    var last = tunes[tunes.length - 1].getBoundingClientRect();
    return { ok: true, detail: '全 ' + tunes.length + ' 個が見える範囲（下の残り ' + (b.bottom - last.bottom).toFixed(1) + 'px）' };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：遊び方の面に見出しごとの文がある', function (ctx) {
    var parts = ctx.root.querySelectorAll('.tt-howto-part');
    if (ui.titleFace !== 'howto') return parts.length === 0 || '遊び方の面でないのに遊び方の文がある';
    if (parts.length < 5) return '見出しが ' + parts.length + ' 個';
    for (var i = 0; i < parts.length; i++) {
      var h = parts[i].querySelector('h3');
      var p = parts[i].querySelector('p');
      if (!h || !p || !h.textContent || !p.textContent) return (i + 1) + '個目の見出しか文がない';
    }
    if (/[◎○△]/.test(ctx.root.textContent)) return '遊び方に、記号の評価が残っている'; // T-822
    if (!ctx.root.querySelector('.scroll.tt-howto')) return '遊び方が .scroll の箱に入っていない';
    // 外した流れの言葉が残っていない（T-803）
    var old = /予算|ギャラ|協賛|ケチ|声がけ|出演交渉|打診|ラストステージ|曲順を|演出の発注|[0-9]+億/.exec(ctx.root.textContent);
    if (old) return '前の作りの言葉「' + old[0] + '」が残っている';
    return { ok: true, detail: '見出し ' + parts.length + ' 個' };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：ui.music.genres のキーが config.genres のキーと同じ', function () {
    var want = Dopa.config.genres.map(function (g) { return g.key; });
    var got = Object.keys(ui.music.genres);
    return sameKeys(got, want) ? { ok: true, detail: got.join('・') } : 'ui.music.genres のキー ' + got.join('・') + '（' + want.join('・') + '）';
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：ui.music.compose は同じ引数なら同じ曲、全部の曲が違い、1曲が上限の秒数まで', function () {
    var n = Dopa.config.sound.tunes;
    var seen = {};
    var bad = [];
    var longest = 0;
    Dopa.config.genres.forEach(function (g) {
      for (var t = 1; t <= n; t++) {
        var a = JSON.stringify(ui.music.compose(g.key, t));
        var song = ui.music.compose(g.key, t);
        if (a !== JSON.stringify(song)) bad.push(g.key + ':' + t + ' が2回で違う');
        if (!(song.length > 0 && song.length <= ui.music.maxSeconds)) bad.push(g.key + ':' + t + ' の長さ ' + song.length);
        if (!song.notes.length) bad.push(g.key + ':' + t + ' にメロディがない');
        song.notes.forEach(function (x) { if (x.m < ui.music.range.lo || x.m > ui.music.range.hi || x.t + x.d > song.length + 1e-6) bad.push(g.key + ':' + t + ' の音 ' + JSON.stringify(x)); });
        var key = JSON.stringify(song.notes);
        if (seen[key]) bad.push(g.key + ':' + t + ' が ' + seen[key] + ' と同じ');
        seen[key] = g.key + ':' + t;
        longest = Math.max(longest, song.length);
      }
    });
    return bad.length ? bad.slice(0, 5).join('、') : { ok: true, detail: Object.keys(seen).length + '曲、いちばん長い ' + longest.toFixed(1) + '秒' };
  }, { screen: 'title' });

  // T-615（企画書15.7）：曲の中身だけを見る（音は鳴らさない）。聞こえ方は実機（device-check）
  ui.registerSelfTest('タイトル：どの曲も前半よりサビのほうが、音の数も太鼓も多く、メロディが高く、音量の合計が上限まで', function () {
    var bad = [];
    var least = Infinity;
    Dopa.config.genres.forEach(function (g) {
      for (var t = 1; t <= Dopa.config.sound.tunes; t++) {
        var song = ui.music.compose(g.key, t);
        var count = function (list, big) { return list.filter(function (x) { return x.t >= song.chorusAt === big; }).length; };
        var mean = function (big) {
          var list = song.notes.filter(function (x) { return x.t >= song.chorusAt === big; });
          return list.reduce(function (a, x) { return a + x.m; }, 0) / list.length;
        };
        var name = g.key + ':' + t;
        ['notes', 'backing', 'drums'].forEach(function (k) { if (count(song[k], true) <= count(song[k], false)) bad.push(name + ' のサビの ' + k + ' が前半より多くない'); });
        if (!(mean(true) > mean(false))) bad.push(name + ' のサビのメロディが高くない');
        if (ui.music.load(song).gain <= 0) bad.push(name + ' の音量');
        var all = song.notes.concat(song.backing, song.drums);
        least = Math.min(least, count(all, true) / count(all, false));
      }
    });
    return bad.length ? bad.slice(0, 5).join('、') : { ok: true, detail: 'サビの音の数は前半の ' + least.toFixed(1) + ' 倍以上' };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：見本と自己テストでは音も曲も求めず、振動させず、AudioContext を作らない（FX7）', function () {
    var bad = [];
    if (ui.sound.log.length) bad.push('音の記録 ' + ui.sound.log.length + '件（' + ui.sound.log[0].name + '）');
    if (ui.vibe.log.length) bad.push('振動の記録 ' + ui.vibe.log.length + '件');
    if (ui.sound.created()) bad.push('AudioContext を作った');
    if (ui.music.playing()) bad.push('曲が鳴っていることになっている');
    return bad.length ? bad.join('、') : { ok: true, detail: '記録なし' };
  }, { screen: 'title' });
})();
