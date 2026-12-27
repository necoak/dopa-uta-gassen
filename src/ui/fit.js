// 字の収め方の共通部品（T-803 で歌手選びの部品から分けた）。見た目は src/styles/singer.css の .fitn。
//
// - ui.fitName(singer)：歌手の名前の1行（.fitn > .fitn-in[data-name="fit"]）
// - ui.fitNames(root)：入れ物（.fitn）より長い字の幅を、描いたあとに測って詰める（全画面の長い名前・方針の1行に使う）
// - ui.nameLines(name)：札の名前。1行か、切れのよい所で分けた2行の字の並び（歌手のガチャの札が使う）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // ---- 入れ物より長い字の幅を詰める ----
  ui.fitName = function (s) {
    return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-name': 'fit', 'data-sname': s.id, text: s.name })]);
  };
  // 配置の上の幅（小数つき）。札が回ったり縮んだりしている途中（秋の入れかわり・選んだ直後）でも、終わったあとと同じ幅で測るために、
  // 動きの効く getBoundingClientRect は使わない（回455-1：真横を向いた札で幅が0になり、長い名前が詰まらずに切れていた）
  function layoutWidth(node) {
    return parseFloat(getComputedStyle(node).width) || 0;
  }
  // 入れ物（.fitn）より長い名前を、入る幅まで横に詰める。文書に入れたあとに呼ぶ。幅が変わったとき（回転など）も測り直す
  ui.fitNames = function (root) {
    var list = root ? root.querySelectorAll('.fitn') : [];
    var i;
    for (i = 0; i < list.length; i++) if (list[i].firstChild.style.cssText) list[i].firstChild.style.cssText = ''; // 描いたばかりなら触らない（配置のやり直しを減らす）
    var fit = Array.prototype.map.call(list, function (n) {
      var w = layoutWidth(n.firstChild);
      return { w: w, k: w > 0 ? Math.floor(Math.min(1, layoutWidth(n) / w) * 1000) / 1000 : 1 };
    });
    for (i = 0; i < list.length; i++) {
      if (fit[i].k >= 1) continue;
      // 詰めた分だけ、場所も詰める（詰める前の幅が入れ物をはみ出したままにならないように）
      list[i].firstChild.style.cssText = 'transform:scaleX(' + fit[i].k + ');margin-right:' + -fit[i].w * (1 - fit[i].k) + 'px';
    }
  };
  if (globalThis.addEventListener) globalThis.addEventListener('resize', function () { ui.fitNames(document.getElementById('app')); });

  // ---- 名前：1行か、切れのよい所で2行 ----
  var ONE_LINE = 5.5; // この字数（半角は半分）までは1行
  function em(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) < 256 ? 0.5 : 1;
    return n;
  }
  function kind(ch) {
    return /[ァ-ヶー]/.test(ch) ? 'kata' : /[ぁ-ん]/.test(ch) ? 'hira' : /[A-Za-z0-9]/.test(ch) ? 'latin' : 'kanji';
  }
  ui.nameLines = function (name) {
    if (em(name) <= ONE_LINE) return [name];
    var tails = Dopa.config.names.group.tail;
    var best = null;
    for (var i = 1; i < name.length; i++) {
      var ch = name.charAt(i);
      if (/[ァィゥェォッャュョヮぁぃぅぇぉっゃゅょー ]/.test(ch)) continue; // 行の頭に来ない字
      var a = kind(name.charAt(i - 1));
      var b = kind(ch);
      // 切れのよい所：空白と「・」のうしろ・グループ名の後ろの言葉の前・字の種類の変わり目（漢字のうしろの送りがなは除く）
      var good = /[ ・]/.test(name.charAt(i - 1)) || tails.indexOf(name.slice(i)) >= 0 || (a !== b && !(a === 'kanji' && b === 'hira'));
      var long = Math.max(em(name.slice(0, i).trim()), em(name.slice(i)));
      var cost = long + (long > 6 ? 1 : 0) + (ch === '・' ? 1.5 : good ? 0 : 2.6);
      if (!best || cost < best.cost) best = { cost: cost, i: i };
    }
    return best ? [name.slice(0, best.i), name.slice(best.i)] : [name];
  };
})();
