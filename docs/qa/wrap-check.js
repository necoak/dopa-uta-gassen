// docs/qa/wrap-check.js（qa 回592。T-809）：画面の文字の折れ方を、1字ずつの位置から測る式（shot の --eval に渡す。ひな形ではないので、そのまま使う）
//   node tools/shot.mjs cast:how --no-presets --sizes 320x568,360x640,375x667,390x844,412x915,430x932 --out <一時の場所> --eval docs/qa/wrap-check.js
// 行の頭に「、」「。」「）」などが来る所と、数字の途中で折れる所があれば不合格。詰めた行（.fitn-in）のいちばん小さい横の倍率も出す（これは判定しない）。
// 回592：「ポジションの見方」のシートが 320・430 で「200／0年代が◎」、360 で行頭「、」になった（src/ui/draw.js の markWords）
(() => {
  const app = document.getElementById('app');
  const bad = [];
  const HEAD = '、。，．）」』】・？！ー';
  const blocks = new Map();
  const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    let b = n.parentElement;
    while (b && /^inline/.test(getComputedStyle(b).display)) b = b.parentElement;
    if (!b) continue;
    if (!blocks.has(b)) blocks.set(b, []);
    blocks.get(b).push(n);
  }
  for (const nodes of blocks.values()) {
    let prev = null;
    for (const node of nodes) {
      const t = node.textContent;
      for (let i = 0; i < t.length; i++) {
        if (!t[i].trim()) continue;
        const r = document.createRange();
        r.setStart(node, i);
        r.setEnd(node, i + 1);
        const box = r.getClientRects()[0];
        if (!box || !box.width) continue;
        const c = { ch: t[i], top: box.top, left: box.left, h: box.height };
        if (prev && c.top > prev.top + prev.h * 0.6 && c.left < prev.left) {
          const around = () => node.parentElement.closest('p,li,dd,div').textContent.slice(0, 60);
          if (HEAD.indexOf(c.ch) >= 0 && !(c.ch === '・' && prev.ch !== ' ') ) bad.push('行頭「' + c.ch + '」: ' + around());
          if (/[0-9]/.test(c.ch) && /[0-9]/.test(prev.ch)) bad.push('数字の途中で折れる ' + prev.ch + '|' + c.ch + ': ' + around());
          if (c.ch === '・') bad.push('行頭「・」: ' + around());
        }
        prev = c;
      }
    }
  }
  let min = 1, minText = '';
  app.querySelectorAll('.fitn-in').forEach((e) => {
    const m = getComputedStyle(e).transform;
    if (m && m !== 'none') {
      const sx = Number(m.split('(')[1].split(',')[0]);
      if (sx < min) { min = sx; minText = e.textContent; }
    }
  });
  const out = [...new Set(bad)];
  return { ok: !out.length, text: (out.length ? 'NG ' + out.join(' / ') : 'ok') + ' | 詰めの最小 ' + min.toFixed(2) + ' ' + minText };
})()
