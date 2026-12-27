// 抽選の画面の部品（T-803 で、出演交渉のスロットから残したもの。使うのは T-807〜T-810 の新しい画面）。見た目は src/styles/draw.css。
// 回すのは ui.reel（src/ui/fx.js。stopAt・onStop・paint）、札の名前は ui.nameLines（src/ui/fit.js）、顔は ui.singerFace（src/ui/singer.js）。
//
// - ui.draw.slot(state, reels, texts)：札の上に重ねる回転と結果 .dr-slot[data-state]。state は 'spin'（回っている）・'reach'（あと1つでそろう）・
//     'win'・'big'（大当たり。地が光る）・'miss'。reels は ui.reel.create() の箱、texts は [{ text, big }]（big は大きい字）
// - ui.draw.burst(root, small, strong)：画面いっぱいに大きく出して、自分で消えるカットイン。動きを減らす設定では出さない（null）
(function () {
  'use strict';
  var ui = globalThis.Dopa.ui;
  var el = ui.el;

  ui.draw = {
    slot: function (state, reels, texts) {
      return el('span', { class: 'dr-slot', 'data-state': state }, [reels.length ? el('span', { class: 'dr-reels', 'aria-hidden': 'true' }, reels) : null].concat(texts.map(function (t) {
        return el(t.big ? 'strong' : 'span', { 'data-nowrap': true, text: t.text });
      })));
    },
    burst: function (root, small, strong) {
      if (ui.motion.reduced()) return null;
      var n = el('div', { class: 'dr-burst', 'aria-hidden': 'true' }, [el('span', { text: small }), el('strong', { text: strong })]);
      n.addEventListener('animationend', function (e) { if (e.target === n) n.remove(); });
      root.appendChild(n);
      return n;
    },
  };
})();
