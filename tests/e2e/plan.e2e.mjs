// 【動き】毎年ちがう企画会議と、選んだ企画がほかの画面で効くところ（画面 plan・booking・stage・show・result。T-725・T-726。企画書16.9、docs/api.md 12.10、
// docs/backlog.md「T-725 の完了条件」「T-726 の完了条件」。持ち主：e2e）
// - 開いたときに、おすすめの企画と司会が1つずつ選ばれていて、主ボタン1回で進む
// - 企画を押すと「この企画の年の出演交渉」の数が、司会を押すと「選んだあとの残り」が、その場で変わる。札も下の箱も動かず、フォーカスは押した札に残る
// - 5年続けて遊ぶと、空気・企画3つ・司会3人が年ごとに替わる（2年続けて同じ景色にならない）。去年と同じ企画には印がある
// - 去年の企画と視聴率が見出しの右に出る（1年目は出ない）。結果の「これまでの企画」は、最近の5年と、いちばん高い年の印
// - 演出の半額：元の額に線、払う額は半分。選んで決めると、減るのは払う額
// - 当たり外れのある司会：本番に入るまで、画面・view・イベント・state のどこにも当たり外れが出ない。本番のはじめに出て、結果まで同じ
// - 出演交渉の札の数字と企画会議の札の数字が、本番の数字に、そのまま足される
// スロットの見せ方（大トリ一本勝負・大穴まつり・全員が主役）は booking.e2e.mjs が見る。
//
// 数・文・シードは決め打ちにしない：view と config から読み、場面はシードを探して作る（数は値合わせで変わる）。
// 押すのは locator.click()（ブラウザに届く本物の入力）
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, waitReady } from './support.mjs';

const SEED = 1;
const TRIES = 300; // 探すシードの数
const YEARS = 5; // 続けて見る年数
const PLAYS = 4; // 5年続けて見るプレイの数
const PRIMARY = '#app[data-screen="plan"] [data-primary]';

function sized(name, body) {
  test(name, async ({ app, browser }) => {
    const net = await guard(browser);
    await body({ app, browser, label: name });
    const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
    if (w === 360 && h === 640) {
      await browser.setViewport(SHORT_VIEWPORT);
      await body({ app, browser, label: `${name}（360x560）` });
      expect(await browser.evaluate(() => innerHeight)).toBe(SHORT_VIEWPORT.height);
    }
    expect([...await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']), ...net]).toEqual([]);
  });
}

// 遊ぶ起動で開き、「はじめる」を押す。ページの中で使う読み方（window.__p）も置く
async function begin({ app, browser }) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  await browser.locator('#app[data-screen="title"] [data-primary]').click();
  await browser.evaluate(() => {
    const D = globalThis.Dopa;
    const ui = D.ui;
    const view = () => D.engine.view(ui.app.state);
    // 目に見えている：大きさがあり、画面の中にあり、左右の端と真ん中がほかのものに隠れていない
    const seen = (el) => {
      if (!el || !el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      const y = r.top + r.height / 2;
      return r.width > 0 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5 && r.left >= -0.5 && r.right <= innerWidth + 0.5 && [r.left + 4, r.left + r.width / 2, r.right - 4].every((x) => el.contains(document.elementFromPoint(x, y)));
    };
    const draw = () => { ui.app.events = []; ui.route(); };
    const signed = (x) => (x < 0 ? '−' : '+') + Math.round(Math.abs(x) * 10) / 10;
    // 企画会議の画面の字と場所、エンジンの値
    const plan = () => {
      const v = view();
      const p = v.plan;
      const root = document.querySelector('.screen.plan');
      const text = (q, el = root) => (el.querySelector(q) ? el.querySelector(q).textContent : null);
      const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 2) / 2).join(','); };
      const boxes = [...root.querySelectorAll('.pa, [data-last-plan], [data-theme], [data-host], .pt, .pt-t, [data-primary]')];
      const main = root.querySelector('[data-primary]');
      const on = (q, k) => [...root.querySelectorAll(q)].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute(k));
      const focus = document.activeElement;
      return {
        phase: ui.app.state.phase,
        year: v.year,
        engine: {
          themes: p.themes.map((t) => ({ id: t.id, name: t.name, big: t.big, air: t.air ? signed(t.air) : null, repeat: t.repeat ? signed(t.repeat) : null, picked: t.picked })),
          hosts: p.hosts.map((h) => ({ id: h.id, name: h.name, cost: h.cost, canPick: h.canPick, picked: h.picked })),
          odds: p.odds.tiers.map((t) => [t.key, t.prob ? signed(t.value) : 'なし', t.prob ? `当たり${Math.round(t.prob * 100)}%` : '当たりなし', t.changed ? '1' : '0', !t.prob]),
          note: p.odds.note,
          rest: p.leftAfter === null ? '—' : ui.fmt.money(p.leftAfter),
          left: v.budget.left,
          rec: p.recommended,
          last: ui.app.state.lastPlan,
          air: v.air,
          history: v.planHistory.map((x) => ({ year: x.year, id: x.themeId, name: x.name, avg: ui.fmt.rating(x.avg) })),
        },
        // 見出しの右の「去年の企画」。低い画面で入らない年は、見出しごと省かれる（shown が false）
        last: ((n) => n && { id: n.getAttribute('data-last-plan'), text: n.textContent, shown: n.getClientRects().length > 0, seen: seen(n), whole: n.scrollWidth <= n.clientWidth + 1, right: n.getClientRects().length > 0 && n.getBoundingClientRect().left >= n.parentNode.firstElementChild.getBoundingClientRect().right })(root.querySelector('[data-last-plan]')),
        themes: [...root.querySelectorAll('[data-theme]')].map((b) => ({ id: b.getAttribute('data-theme'), name: text('.pc-name', b), big: text('.pc-big', b), air: text('[data-tag="air"]', b), repeat: text('[data-tag="repeat"]', b), tagsSeen: [...b.querySelectorAll('[data-tag]')].every(seen), seen: seen(b) })),
        hosts: [...root.querySelectorAll('[data-host]')].map((b) => ({ id: b.getAttribute('data-host'), name: text('.ho-who', b), off: b.disabled, seen: seen(b) })),
        pickedTheme: on('[data-theme]', 'data-theme'),
        pickedHost: on('[data-host]', 'data-host'),
        odds: [...root.querySelectorAll('.pt-t')].map((t) => [t.getAttribute('data-tier'), text('.pt-big', t), text('.pt-sub', t), t.getAttribute('data-changed'), t.classList.contains('none')]),
        oddsSeen: [...root.querySelectorAll('.pt-t')].every(seen),
        note: text('.pt-note'),
        rest: text('.pl-rest-num'),
        restSeen: seen(root.querySelector('.pl-rest-num')),
        air: text('.pa-name'),
        ura: text('.pa-ura strong'),
        airSeen: seen(root.querySelector('.pa-name')),
        fresh: root.classList.contains('fresh'),
        primary: main.textContent,
        primarySeen: seen(main),
        primaryOn: !main.disabled,
        boxes: boxes.map(rect),
        scroll: [document.scrollingElement.scrollTop, root.scrollTop],
        focus: focus && (focus.getAttribute('data-theme') || focus.getAttribute('data-host')),
      };
    };
    // from から tries 個のシードを、続きから遊べる始め方（ui.startGame）で順に試す。run(シード) が値を返したらそこで止める
    const search = (from, tries, run) => {
      for (let k = 0; k < tries; k++) {
        ui.startGame(from + k);
        const r = run(from + k);
        if (r) return { seed: from + k, ...(r === true ? {} : r) };
      }
      return null;
    };
    // 企画会議で、企画 theme・司会 host（省けばおすすめのまま）を選ぶ決まった操作（ui.drive の pick）
    const choose = (want) => (s, acts) => {
      if (s.phase !== 'plan') return null;
      const p = D.engine.view(s).plan;
      const w = want(p, s) || {};
      if (w.theme && !p.themes.find((x) => x.id === w.theme).picked) return acts.find((a) => a.type === 'pickTheme' && a.theme === w.theme);
      if (w.host && !p.hosts.find((x) => x.id === w.host).picked) return acts.find((a) => a.type === 'pickHost' && a.host === w.host);
      return acts.find((a) => a.type === 'proceed');
    };
    window.__p = { view, seen, draw, plan, search, choose, signed };
  });
}
const read = (browser) => browser.evaluate(() => window.__p.plan());

// 画面の字が、エンジンの値のとおり（選ばれているのは1つずつ、数・印・残り・空気）で、押すもの・読むものが送らずに見える
function expectPlan(s, where) {
  const e = s.engine;
  const at = (...x) => [where, ...x];
  expect(at(s.phase, s.scroll)).toEqual(at('plan', [0, 0]));
  expect(at(s.pickedTheme, s.pickedHost)).toEqual(at(e.themes.filter((t) => t.picked).map((t) => t.id), e.hosts.filter((h) => h.picked).map((h) => h.id)));
  expect(at(s.pickedTheme.length, s.pickedHost.length, s.themes.length, s.hosts.length)).toEqual(at(1, 1, 3, 3));
  expect(at(s.themes.map((t) => [t.id, t.name, t.big]))).toEqual(at(e.themes.map((t) => [t.id, t.name, t.big])));
  // 印：空気に合う企画と、去年と同じ企画だけ
  expect(at(s.themes.map((t) => [t.air, t.repeat && t.repeat.replace('（飽きられる）', '')]))).toEqual(at(e.themes.map((t) => [t.air && `今年の空気に合う ${t.air}`, t.repeat && `去年と同じ ${t.repeat}`])));
  expect(at(s.hosts.map((h) => [h.id, h.name, h.off]))).toEqual(at(e.hosts.map((h) => [h.id, h.name, !h.canPick && !h.picked])));
  expect(at(s.odds, s.note)).toEqual(at(e.odds, e.note));
  expect(at(s.rest, s.air, s.ura)).toEqual(at(e.rest, e.air.label, e.air.rival.label));
  // 去年の企画と視聴率：1年目は出ない。2年目からは、去年の分。出ているときは、見出しの右に、切れずに全部見える
  const last = e.history[e.history.length - 1];
  expect(at(s.last && [s.last.id, s.last.text])).toEqual(at(s.year === 1 ? null : [last.id, `去年　${last.name} ${last.avg}`]));
  if (s.year > 1) expect(at(last.year, last.id)).toEqual(at(s.year - 1, e.last.theme));
  if (s.last && s.last.shown) expect(at(s.last.seen, s.last.whole, s.last.right)).toEqual(at(true, true, true));
  expect(at(s.primaryOn, s.primary.startsWith('この企画で行く'))).toEqual(at(true, true));
  expect(at(s.airSeen, s.primarySeen, s.oddsSeen, s.restSeen, s.themes.every((t) => t.seen && t.tagsSeen), s.hosts.every((h) => h.seen))).toEqual(at(true, true, true, true, true, true));
}

// ---- 開いて、主ボタン1回 ----
sized('plan one tap', async (t) => {
  const { browser } = t;
  await begin(t);
  for (let k = 0; k < 4; k++) {
    await browser.evaluate((seed) => {
      const ui = globalThis.Dopa.ui;
      ui.startGame(seed);
      if (!ui.drive(ui.at('plan', 1))) throw new Error('企画会議に着かない');
      window.__p.draw();
    }, SEED + k);
    const s = await read(browser);
    const where = `${t.label} seed ${SEED + k}`;
    expectPlan(s, where);
    expect([where, s.pickedTheme, s.pickedHost]).toEqual([where, [s.engine.rec.theme], [s.engine.rec.host]]); // おすすめが選ばれている
    expect([where, s.engine.themes.find((x) => x.picked).air !== null]).toEqual([where, true]); // おすすめは、今年の空気に合う企画
    await browser.locator(PRIMARY).click();
    const a = await browser.evaluate(() => { const st = globalThis.Dopa.ui.app.state; return [globalThis.Dopa.ui.app.screen, st.phase, st.choices.theme, st.choices.host]; });
    expect([where, a]).toEqual([where, ['year', 'year', s.engine.rec.theme, s.engine.rec.host]]);
  }
});

// ---- 選び直す：その場で数が変わり、何も動かない ----
sized('plan pick in place', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const all = await browser.evaluate(() => ({ themes: globalThis.Dopa.config.plan.themes.map((x) => x.id), hosts: globalThis.Dopa.config.plan.hosts.map((x) => x.id) }));
  const done = { themes: new Set(), hosts: new Set(), moved: 0, seeds: [] };
  const same = (a, b, where) => {
    expect([where, b.boxes, b.scroll]).toEqual([where, a.boxes, a.scroll]); // 札も箱も主ボタンも、場所と大きさが変わらない
  };
  // まだ押していない企画か司会が出ている企画会議を、全部押し終わるまで順に開く
  let from = SEED;
  while (done.themes.size < all.themes.length || done.hosts.size < all.hosts.length) {
    const at = await browser.evaluate(([a, tries, themes, hosts]) => window.__p.search(a, tries, () => {
      const ui = globalThis.Dopa.ui;
      if (!ui.drive(ui.at('plan', 1))) return null;
      const p = window.__p.view().plan;
      return (p.themes.some((x) => !themes.includes(x.id)) || p.hosts.some((x) => x.canPick && !hosts.includes(x.id))) ? (window.__p.draw(), true) : null;
    }), [from, TRIES, [...done.themes], [...done.hosts]]);
    expect(at === null).toBe(false);
    from = at.seed + 1;
    done.seeds.push(at.seed);
    let s = await read(browser);
    const where = `${label} seed ${at.seed}`;
    expectPlan(s, where);
    const first = s;
    for (const x of [...s.themes.filter((y) => y.id !== s.pickedTheme[0]), s.themes.find((y) => y.id === s.pickedTheme[0])]) {
      await browser.locator(`[data-theme="${x.id}"]`).click();
      const n = await read(browser);
      const w = `${where} ${x.id}`;
      expectPlan(n, w); // 数が、選んだ企画のもの
      expect([w, n.pickedTheme, n.pickedHost, n.rest, n.focus]).toEqual([w, [x.id], s.pickedHost, s.rest, x.id]);
      same(first, n, w);
      if (JSON.stringify(n.odds) !== JSON.stringify(s.odds)) done.moved += 1;
      done.themes.add(x.id);
      s = n;
    }
    for (const h of [...s.hosts.filter((y) => !y.off && y.id !== s.pickedHost[0]), s.hosts.find((y) => y.id === s.pickedHost[0])]) {
      await browser.locator(`[data-host="${h.id}"]`).click();
      const n = await read(browser);
      const w = `${where} ${h.id}`;
      expectPlan(n, w);
      expect([w, n.pickedHost, n.pickedTheme, n.odds, n.focus]).toEqual([w, [h.id], s.pickedTheme, s.odds, h.id]);
      // 残り ＝ いまの残り − 出演料。出演料のちがう司会なら、字が変わる
      const cost = n.engine.hosts.find((y) => y.id === h.id).cost;
      const tenths = (x) => Math.round(Number(x.replace('−', '-').replace('億円', '')) * 10);
      expect([w, tenths(n.rest)]).toEqual([w, Math.round((n.engine.left - cost) * 10)]);
      if (n.pickedHost[0] !== s.pickedHost[0]) expect([w, n.rest === s.rest]).toEqual([w, false]);
      same(first, n, w);
      done.hosts.add(h.id);
      s = n;
    }
    expect([where, s.odds, s.rest]).toEqual([where, first.odds, first.rest]); // 戻すと元どおり
  }
  console.log(`[企画会議] ${label}：企画 ${done.themes.size}・司会 ${done.hosts.size} を押した（seed ${done.seeds.join(',')}）・数が替わった ${done.moved}回`);
  expect(done.moved).toBeGreaterThan(5);
});

// ---- 5年続けて：去年とちがう ----
sized('plan five years', async (t) => {
  const { browser, label } = t;
  await begin(t);
  await browser.emulateMedia({ reducedMotion: 'no-preference' });
  let from = SEED;
  const airs = new Set();
  const stat = { repeatOffered: 0, seeds: [] };
  for (let n = 0; n < PLAYS; n++) {
    const got = await browser.evaluate(([a, tries, years]) => window.__p.search(a, tries, () => {
      const ui = globalThis.Dopa.ui;
      const out = [];
      for (let y = 1; y <= years; y++) {
        if (!ui.drive((v, s) => s.phase === 'ending' || (s.phase === 'plan' && s.year === y)) || ui.app.state.phase !== 'plan') return null;
        window.__p.draw();
        const box = document.querySelector('.pa');
        const cs = getComputedStyle(box);
        const look = `${cs.backgroundColor} ${cs.backgroundImage}`;
        const s = window.__p.plan();
        window.__p.draw(); // 描き直しでは、もう「はじめて開いた」出方をしない
        out.push({ ...s, again: document.querySelector('.screen.plan').classList.contains('fresh'), look, art: document.querySelector('.pa-art').innerHTML });
      }
      return { years: out };
    }), [from, TRIES, YEARS]);
    expect(got === null).toBe(false);
    from = got.seed + 1;
    stat.seeds.push(got.seed);
    const key = (y) => [...y.themes.map((x) => x.name)].sort().join('・');
    const men = (y) => [...y.hosts.map((x) => x.name)].sort().join('・');
    const seenWhole = new Set();
    got.years.forEach((y, i) => {
      const where = `${label} seed ${got.seed} ${i + 1}年目`;
      // 空気・企画・司会・裏番組は字で読む（画面の字がエンジンのとおりなのは expectPlan）
      expect([where, y.fresh, y.again]).toEqual([where, true, false]);
      airs.add(y.air);
      seenWhole.add([y.air, key(y), men(y)].join('／'));
      if (i === 0) {
        expect([where, y.themes.some((x) => x.repeat)]).toEqual([where, false]);
        return;
      }
      const p = got.years[i - 1];
      expect([where, y.look.length > 10, y.air === p.air, y.look === p.look, y.art === p.art]).toEqual([where, true, false, false, false]); // 空気の字も、地の色も、絵もちがう
      expect([where, key(y) === key(p), men(y) === men(p)]).toEqual([where, false, false]); // 企画の3つも、司会の3人も、去年と同じ組ではない
      expect([where, y.themes.filter((x) => x.repeat).map((x) => x.id)]).toEqual([where, y.themes.filter((x) => x.id === y.engine.last.theme).map((x) => x.id)]); // 去年選んだ企画にだけ印
      if (y.themes.some((x) => x.repeat)) stat.repeatOffered += 1;
    });
    expect(seenWhole.size).toBe(YEARS); // 5年とも、ちがう景色
    console.log(`[5年] ${label} seed ${got.seed}：${got.years.map((y) => `${y.air}（${y.themes.map((x) => x.name + (x.repeat ? '＝去年' : '')).join('・')}／${y.hosts.map((x) => x.name).join('・')}）`).join(' → ')}`);
  }
  await browser.emulateMedia({ reducedMotion: 'reduce' });
  expect(airs.size).toBeGreaterThan(YEARS); // プレイごとにもちがう
});

// ---- 去年までの企画：企画会議の見出しの右と、結果の「これまでの企画」 ----
// 1プレイを7年つづけて、毎年の結果の画面で見た「今年の企画と視聴率」を自分で控え、次の年の企画会議と、結果の棒がそのとおりかを見る
// （エンジンの planHistory とも同じ）。結果の棒は最近の5年まで。企画会議では、2年目からも、選び直して札が動かない
const HISTORY = 5; // 結果に並ぶ年数の上限（決め打ち）
const LONG = 7;
sized('plan history', async (t) => {
  const { browser, label } = t;
  await begin(t);
  // 毎年ちがう場所の企画を選ぶ（去年と同じ企画も混ざる）
  await browser.evaluate(() => {
    window.__pick = window.__p.choose((p, s) => ({ theme: p.themes[s.year % p.themes.length].id }));
    window.__to = (phase, year) => {
      const ui = globalThis.Dopa.ui;
      if (!ui.drive((v, s) => s.phase === 'ending' || (s.phase === phase && s.year === year), window.__pick) || ui.app.state.phase !== phase) return false;
      window.__p.draw();
      return true;
    };
  });
  const from = await browser.evaluate(([a, tries, years]) => window.__p.search(a, tries, () => window.__to('result', years)), [SEED, TRIES, LONG]);
  expect(from === null).toBe(false);
  logSeed(label, SEED, from.seed);
  await browser.evaluate((seed) => { globalThis.Dopa.ui.startGame(seed); }, from.seed);
  const mine = []; // 結果の画面で見た [年, 企画の名前, 視聴率の字]
  const stat = { shown: 0, hidden: 0 };
  for (let year = 1; year <= LONG; year++) {
    const where = `${label} seed ${from.seed} ${year}年目`;
    expect([where, await browser.evaluate((y) => window.__to('plan', y), year)]).toEqual([where, true]);
    const s = await read(browser);
    expectPlan(s, where);
    expect([where, s.engine.history.map((x) => [x.year, x.name, x.avg])]).toEqual([where, mine]);
    if (year > 1) {
      stat[s.last.shown ? 'shown' : 'hidden'] += 1;
      expect([where, s.last.text]).toEqual([where, `去年　${mine[mine.length - 1][1]} ${mine[mine.length - 1][2]}`]);
      for (const [q, list] of [['data-theme', s.themes], ['data-host', s.hosts.filter((h) => !h.off)]]) for (const x of list) {
        await browser.locator(`[${q}="${x.id}"]`).click();
        const n = await read(browser);
        expectPlan(n, `${where} ${x.id}`);
        expect([where, x.id, n.boxes, n.scroll, n.last]).toEqual([where, x.id, s.boxes, s.scroll, s.last]); // 札も、去年の1行も動かない
      }
    }
    expect([where, await browser.evaluate((y) => window.__to('result', y), year)]).toEqual([where, true]);
    const r = await browser.evaluate(() => {
      const v = window.__p.view();
      const text = (el, q) => (el.querySelector(q) ? el.querySelector(q).textContent : null);
      const box = document.querySelector('[data-block="history"]');
      return {
        now: [v.year, v.policy.theme.name, globalThis.Dopa.ui.fmt.rating(v.result.avgRating)],
        history: v.planHistory.map((x) => [x.year, x.name, globalThis.Dopa.ui.fmt.rating(x.avg)]),
        box: !!box,
        rows: box && [...box.querySelectorAll('li')].map((n) => {
          const kids = [...n.children].map((k) => k.getBoundingClientRect());
          const bar = n.querySelector('.rs-hist-bar');
          return {
            row: [text(n, '.rs-hist-year'), text(n, '.rs-hist-name'), text(n, '.rs-hist-avg')],
            best: text(n, '.rs-hist-bar'),
            part: bar.firstElementChild.getBoundingClientRect().width / bar.getBoundingClientRect().width,
            whole: [...n.children].every((k) => k.scrollWidth <= k.clientWidth + 1 && k.checkVisibility()) && kids.every((k, i) => k.width > 0 && k.right <= innerWidth && (!i || k.left >= kids[i - 1].right)),
          };
        }),
      };
    });
    expect([where, r.history]).toEqual([where, mine]); // 今年の分は、まだ「去年まで」に入らない
    mine.push(r.now);
    expect([where, r.box]).toEqual([where, year > 1]); // 1年目は出ない
    if (year === 1) continue;
    const want = mine.slice(-HISTORY);
    expect([where, r.rows.map((x) => x.row)]).toEqual([where, want.map(([y, name, avg]) => [y === year ? '今年' : `${y}年目`, name, avg])]);
    const top = Math.max(...want.map((x) => parseFloat(x[2])));
    expect([where, r.rows.map((x) => x.best)]).toEqual([where, want.map((x) => (parseFloat(x[2]) === top ? '最高' : ''))]); // いちばん高い年だけに印
    r.rows.forEach((x, i) => {
      expect([where, i, x.whole]).toEqual([where, i, true]);
      expect(Math.abs(x.part - parseFloat(want[i][2]) / top)).toBeLessThan(0.03); // 棒の長さは視聴率のとおり
    });
  }
  console.log(`[これまでの企画] ${label} seed ${from.seed}：${mine.map((x) => x.slice(1).join(' ')).join(' → ')}・企画会議に出た ${stat.shown}年・省いた ${stat.hidden}年`);
  const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
  if (w === 390 && h === 844) expect(stat.hidden).toBe(0); // 広い画面では、いつも出る
});

// 去年と同じ企画：印は選ぶ前から見え、選んでも進める。本番で、その数だけ下がったと出る
sized('plan repeat', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const at = await browser.evaluate(([from, tries]) => window.__p.search(from, tries, () => {
    const ui = globalThis.Dopa.ui;
    if (!ui.drive(ui.at('plan', 2))) return null;
    const x = window.__p.view().plan.themes.find((y) => y.repeat);
    return x && !x.picked ? (window.__p.draw(), { id: x.id }) : null;
  }), [SEED, TRIES]);
  expect(at === null).toBe(false);
  logSeed(label, SEED, at.seed);
  const s = await read(browser);
  expectPlan(s, label);
  expect(s.themes.filter((x) => x.repeat).map((x) => x.id)).toEqual([at.id]);
  await browser.locator(`[data-theme="${at.id}"]`).click();
  const a = await read(browser);
  expectPlan(a, `${label} 選んだあと`);
  expect(a.pickedTheme).toEqual([at.id]);
  await browser.locator(PRIMARY).click();
  const chips = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    if (!ui.drive((v, st) => st.phase === 'show')) return null;
    window.__p.draw();
    return [...document.querySelectorAll('.sh-extras [data-effect-kind="repeat"]')].map((x) => x.querySelector('strong').textContent);
  });
  expect(chips).toEqual([a.engine.themes.find((x) => x.id === at.id).repeat]);
});

// ---- 演出の半額 ----
sized('stage half price', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const at = await browser.evaluate(([from, tries]) => window.__p.search(from, tries, () => {
    const D = globalThis.Dopa;
    const ui = D.ui;
    const cheap = D.config.plan.themes.find((x) => x.rules.some((r) => r.kind === 'stagePrice'));
    if (!ui.drive(ui.at('stage', 1), ui.planWith(cheap.id)) || ui.app.state.choices.theme !== cheap.id) return null;
    const st = window.__p.view().stage;
    ui.app.events = [];
    ui.route();
    return st.options.filter((o) => !o.picked && o.canPick).length > 1 || st.options.some((o) => o.picked) ? { times: cheap.rules.find((r) => r.kind === 'stagePrice').times } : null;
  }), [SEED, TRIES]);
  expect(at === null).toBe(false);
  logSeed(label, SEED, at.seed);
  const look = () => browser.evaluate((times) => {
    const D = globalThis.Dopa;
    const ui = D.ui;
    const { seen, view } = window.__p;
    const v = view();
    return {
      screen: ui.app.screen,
      left: Math.round(v.budget.left * 10),
      rows: D.config.stage.options.map((c) => {
        const b = document.querySelector(`[data-stage="${c.id}"]`);
        const was = b.querySelector('.st-was');
        const now = [...b.querySelectorAll('.pick-cost')].map((x) => { const y = x.cloneNode(true); y.querySelectorAll('.st-was').forEach((z) => z.remove()); return y.textContent; });
        return {
          id: c.id,
          want: [ui.fmt.money(c.cost), ui.fmt.money(D.money.round(c.cost * times))],
          was: was && was.textContent,
          now,
          line: was && getComputedStyle(was).textDecorationLine,
          seen: seen(was),
          pay: Math.round(D.money.round(c.cost * times) * 10),
          picked: b.getAttribute('aria-pressed') === 'true',
          can: !b.disabled,
        };
      }),
    };
  }, at.times);
  const s = await look();
  expect(s.screen).toBe('stage');
  const check = (x) => {
    for (const r of x.rows) {
      expect([r.id, r.was, r.line]).toEqual([r.id, r.want[0], 'line-through']); // 元の額に線
      expect([r.id, r.now.length, r.now[0].startsWith(r.want[1]) || r.now[0].endsWith(r.want[1])]).toEqual([r.id, 1, true]); // 払う額
      expect(r.pay * 2).toBeLessThanOrEqual(Math.round(Number(r.want[0].replace('億円', '')) * 10) + 1); // 半額（端は 0.1億円に丸める）
    }
    expect(x.rows.filter((r) => r.seen).length).toBeGreaterThan(1);
  };
  check(s);
  // 選ぶ・外すを1つずつ押す
  const one = s.rows.find((r) => r.can && !r.picked) || s.rows.find((r) => r.can);
  await browser.locator(`[data-stage="${one.id}"]`).click();
  const p = await look();
  check(p);
  expect(p.rows.find((r) => r.id === one.id).picked).toBe(!one.picked);
  const pay = p.rows.filter((r) => r.picked).reduce((a, r) => a + r.pay, 0);
  await browser.locator('#app[data-screen="stage"] [data-primary]').click();
  const left = await browser.evaluate(() => Math.round(window.__p.view().budget.left * 10));
  expect(left).toBe(p.left - pay); // 減ったのは、払う額の合計
});

// ---- 当たり外れのある司会：本番まで分からない ----
// その年のくじ（決まり roll）だけを入れかえた「もしも」を作り、同じシード・同じ操作で並べて進める。本番に入るまで、state・view・イベント・画面（HTML）が
// 1歩ごとに全部同じなら、どこからも読めない。当たりの年と外れの年の両方で見る
sized('plan roll secret', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const r = await browser.evaluate(([from, tries]) => {
    const D = globalThis.Dopa;
    const ui = D.ui;
    const R = D.rng;
    const host = D.config.plan.hosts.find((h) => h.rules.some((x) => x.kind === 'roll'));
    const rule = host.rules.find((x) => x.kind === 'roll');
    const orig = R.toSeed;
    let force = null; // null は本物のくじ
    const seedFor = (want) => { for (let k = 0; k < 1000; k++) if (R.create(k).chance(rule.prob) === want) return k; throw new Error('くじのシードがない'); };
    const forced = { hit: seedFor(true), miss: seedFor(false) };
    let asked = 0;
    R.toSeed = (x) => { if (/:roll:/.test(String(x))) { asked += 1; if (force) return forced[force]; } return orig(x); };
    const pick = window.__p.choose((p) => (p.hosts.some((h) => h.id === host.id && (h.canPick || h.picked)) ? { host: host.id } : null));
    const say = (key) => D.config.show.texts.extras[key].replace('{host}', host.short).replace('{value}', String(Math.abs(key === 'roll' ? rule.hit : rule.miss)));
    const words = [say('roll'), say('rollMiss'), say('roll').split('（')[0], say('rollMiss').split('（')[0]];
    const html = () => document.getElementById('app').innerHTML;
    // 1年を通す。log は本番の前の1歩ごとの様子、after は本番から結果まで
    const run = (seed, as) => {
      force = as;
      ui.newGame(seed);
      ui.yearRun.reset(true);
      const log = [];
      const said = [];
      const ok = ui.drive((v, s) => {
        if (s.phase === 'show') return true;
        if (s.year > 1) return true;
        const events = JSON.stringify(ui.app.events);
        ui.route();
        const page = html();
        const x = [s.phase, s.day, JSON.stringify(s), JSON.stringify(v), events, page];
        log.push(x);
        for (const w of words) if (x.slice(2).some((y) => y.includes(w))) said.push([s.phase, s.day, w]);
        return false;
      }, pick);
      if (!ok || ui.app.state.phase !== 'show' || ui.app.state.choices.host !== host.id) return null;
      const started = ui.app.events.find((e) => e.type === 'showStarted');
      ui.route();
      const fx = (q) => [...document.querySelectorAll(q)].filter((n) => /^roll/.test(n.getAttribute('data-effect-kind'))).map((n) => [n.getAttribute('data-effect-kind'), n.textContent]);
      const open = { card: fx('.sh-now [data-effect-kind]'), list: fx('.sh-extras [data-effect-kind]'), seen: window.__p.seen(document.querySelector('.sh-open-roll')) };
      const extras = [window.__p.view().show.extras];
      ui.drive((v) => !v.show || v.show.done, pick);
      ui.app.events = [];
      ui.route();
      extras.push(window.__p.view().show.extras);
      const curve = window.__p.view().show.curve.map((p) => p.us);
      const done = fx('.sh-extras [data-effect-kind]');
      ui.drive((v, s) => s.phase === 'result');
      ui.app.events = [];
      ui.route();
      return { log, said, started: started && started.extras.filter((x) => /^roll/.test(x.kind)).length, open, extras: extras.map((list) => list.filter((x) => words.slice(0, 2).includes(x))), curve, done, result: fx('.rs-plan [data-effect-kind]'), avg: window.__p.view().result.avgRating, hitText: say('roll'), missText: say('rollMiss') };
    };
    const out = { rule, name: host.short, pairs: [] };
    const need = new Set(['hit', 'miss']);
    for (let seed = from; seed < from + tries && need.size; seed++) {
      force = null;
      ui.newGame(seed);
      if (!ui.drive(ui.at('plan', 1)) || !window.__p.view().plan.hosts.some((h) => h.id === host.id && (h.canPick || h.picked))) continue;
      const real = run(seed, null);
      if (!real || !real.extras[0].length) continue;
      const is = real.extras[0][0] === real.hitText ? 'hit' : 'miss';
      if (!need.has(is)) continue;
      need.delete(is);
      const other = run(seed, is === 'hit' ? 'miss' : 'hit');
      const diff = [];
      real.log.forEach((x, i) => { const y = other.log[i]; ['phase', 'day', 'state', 'view', 'event', 'html'].forEach((k, j) => { if (!y || x[j] !== y[j]) diff.push(`${k}：${x[0]} ${x[1]}日`); }); });
      const slim = ({ log, ...z }) => ({ ...z, steps: log.length, phases: [...new Set(log.map((x) => x[0]))] });
      out.pairs.push({ seed, is, diff: diff.slice(0, 5), real: slim(real), other: slim(other) });
    }
    R.toSeed = orig;
    out.asked = asked;
    return out;
  }, [SEED, TRIES]);
  expect(r.pairs.map((p) => p.is).sort()).toEqual(['hit', 'miss']); // 当たりの年も外れの年も見た
  expect(r.asked).toBeGreaterThan(0); // 入れかえが効いている
  for (const p of r.pairs) {
    const where = `${label} seed ${p.seed}（${p.is}）`;
    console.log(`[くじ] ${where}：本番まで ${p.real.steps} 歩（${p.real.phases.join('・')}）・平均 ${p.real.avg}（もしも ${p.other.avg}）`);
    expect([where, p.real.steps > 30, p.real.steps]).toEqual([where, true, p.other.steps]);
    for (const x of ['plan', 'booking', 'offer', 'stage', 'announce', 'order', 'year']) expect([where, p.real.phases.includes(x), x]).toEqual([where, true, x]);
    expect([where, p.diff]).toEqual([where, []]); // どこを見ても、くじの当たり外れで変わる所がない
    expect([where, p.real.said, p.other.said]).toEqual([where, [], []]);
    for (const [x, is] of [[p.real, p.is], [p.other, p.is === 'hit' ? 'miss' : 'hit']]) {
      const kind = is === 'hit' ? 'roll' : 'rollMiss';
      const value = is === 'hit' ? `+${r.rule.hit}` : `−${-r.rule.miss}`;
      const text = `${x[is === 'hit' ? 'hitText' : 'missText'].split('（')[0]} ${value}`;
      expect([where, is, x.started, x.open]).toEqual([where, is, 1, { card: [[kind, text]], list: [[kind, text]], seen: true }]); // 本番のはじめに、大きく出る
      expect([where, is, x.extras.map((y) => y.length), x.done, x.result]).toEqual([where, is, [1, 1], [[kind, text]], [[kind, text]]]); // 終わりも、結果の画面も同じ
    }
    // 効き目も札の数のとおり：どの分も、当たりと外れの差だけちがう
    const [hit, miss] = p.is === 'hit' ? [p.real, p.other] : [p.other, p.real];
    const gap = hit.curve.map((x, i) => Math.round((x - miss.curve[i]) * 10) / 10);
    expect([where, [...new Set(gap)]]).toEqual([where, [r.rule.hit - r.rule.miss]]);
  }
});

// ---- 札の数字が、本番の数字にそのまま足される ----
// 出演交渉の札（画面の字）と、当たった歌手の本番の札の字が同じで、その歌手の時間の自局の数字が、当たりがなかったときより、その数だけ高い。
// 企画会議の印（空気に合う・去年と同じ）と「○組以上」の数も、番組全体にそのまま足される
sized('plan numbers reach the show', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const r = await browser.evaluate(([from, tries]) => {
    const D = globalThis.Dopa;
    const E = D.engine;
    const ui = D.ui;
    const { view, draw, search, signed } = window.__p;
    const clamp = D.config.show.clamp;
    const curveOf = (s) => { let x = s; while (!E.view(x).show.done) x = E.apply(x, { type: 'perform' }).state; return E.view(x).show; };
    const copy = (s, f) => { const x = JSON.parse(JSON.stringify(s)); f(x); return x; };
    const inside = (a, b) => [a, b].every((x) => x > clamp[0] + 0.05 && x < clamp[1] - 0.05);
    const out = [];
    const seen = { repeat: false };
    for (const th of D.config.plan.themes) {
      const got = search(from, tries, () => {
        // 企画はこの企画、出演交渉は開いたときのおすすめのまま
        const pick = (s, acts) => {
          if (s.phase === 'booking') return acts.find((a) => a.type === 'proceed');
          if (s.phase !== 'plan') return null;
          const p = E.view(s).plan;
          if (!p.themes.some((x) => x.id === th.id)) return null;
          return window.__p.choose(() => ({ theme: th.id }))(s, acts);
        };
        const year = seen.repeat ? 1 : 2; // 1つは2年目（去年と同じ企画の年）で見る
        if (!ui.drive(ui.at('plan', year), year === 2 ? (s, acts) => (s.year === 1 ? pick(s, acts) : null) : null)) return null;
        const mine = view().plan.themes.find((x) => x.id === th.id);
        if (!mine || (year === 2 && !mine.repeat)) return null;
        draw();
        const tags = [...document.querySelectorAll(`[data-theme="${th.id}"] [data-tag]`)].map((x) => [x.getAttribute('data-tag'), /[+−][\d.]+/.exec(x.textContent)[0]]);
        // 5月・8月・9月の3回で選んでいる札の「当たり」の字を [数, 確率] に分けて覚える
        const cards = {};
        const engine = {};
        const tierOf = {};
        for (const round of ['booking', 'summer', 'trend']) {
          if (!ui.drive(ui.atRound(round, year), pick) || ui.app.state.choices.theme !== th.id) return null;
          draw();
          for (const c of document.querySelectorAll('.booking [data-singer][aria-pressed="true"]')) {
            const word = c.querySelector('[data-item="hit"] .v').textContent;
            const m = /^(\d+%)で(\+[\d.]+)$/.exec(word);
            cards[c.getAttribute('data-singer')] = m ? [m[2], m[1]] : [word, null];
          }
          for (const c of view().booking.rows.flatMap((x) => x.cards)) {
            if (c.picked) engine[c.singerId] = c.prob ? [signed(c.value), `${Math.round(c.prob * 100)}%`] : ['なし', null];
            tierOf[c.singerId] = c.tier;
          }
        }
        if (!ui.drive((v, s) => s.phase === 'show' || s.phase === 'ending', pick) || ui.app.state.phase !== 'show') return null;
        draw();
        const s = ui.app.state;
        const v = view();
        const hits = s.bookings.filter((b) => b.hit && v.show.slots.some((x) => x.singerId === b.singerId));
        const bonus = th.rules.find((x) => x.kind === 'hits');
        if (!hits.length || (bonus && s.hitCount < bonus.atLeast)) return null;
        const rows = Object.fromEntries([...document.querySelectorAll('.sh-list [data-hit]')].map((c) => { const li = c.closest('[data-singer]') || c.closest('li').querySelector('[data-singer], [data-info], [data-sname]'); return [li.getAttribute('data-singer') || li.getAttribute('data-info') || li.getAttribute('data-sname'), /\+[\d.]+/.exec(c.textContent)[0]]; }));
        const real = curveOf(s);
        const bare = curveOf(copy(s, (x) => { for (const b of x.bookings) if (b.hit) b.boost = 1e-9; })); // 当たりの印は残して（裏番組に取られない時間は同じ）、足す数だけをなくした「もしも」
        const flat = curveOf(copy(s, (x) => { x.hitCount = 0; x.lastPlan = null; x.air.key = D.config.plan.airs.find((a) => !a.themes.includes(th.id)).key; })); // 番組全体への上乗せをなくした「もしも」
        const slots = v.show.slots;
        const who = (m) => { let at = null; for (const x of slots) if (m >= x.time) at = x.singerId; return at; };
        const gaps = {};
        const others = [];
        const all = [];
        real.curve.forEach((p, i) => {
          const id = who(p.minute);
          if (inside(p.us, bare.curve[i].us)) {
            const g = Math.round((p.us - bare.curve[i].us) * 10) / 10;
            if (hits.some((b) => b.singerId === id)) (gaps[id] = gaps[id] || []).push(g);
            else others.push(g);
          }
          if (inside(p.us, flat.curve[i].us)) all.push(Math.round((p.us - flat.curve[i].us) * 10) / 10);
        });
        const usual = D.config.booking.tiers;
        const fx = [...document.querySelectorAll('.sh-extras [data-effect-kind]')].map((x) => [x.getAttribute('data-effect-kind'), x.querySelector('strong').textContent]);
        // 企画の決まりで数か確率が変わった札が当たった年を選ぶ（変わる札のある企画だけ）
        const changed = hits.some((b) => { const u = usual.find((x) => x.key === tierOf[b.singerId]); return cards[b.singerId] && cards[b.singerId].join() !== [signed(u.value), `${Math.round(u.prob * 100)}%`].join(); });
        if (th.rules.some((x) => x.kind === 'odds') && !changed) return null;
        return { tags, cards, engine, rows, hits: hits.map((b) => b.singerId), gaps, others: [...new Set(others)], all: [...new Set(all)], fx, bonus: bonus ? signed(bonus.value) : null, year };
      });
      if (got && got.year === 2) seen.repeat = true;
      out.push({ theme: th.id, ...(got || { none: true }) });
    }
    return out;
  }, [SEED, TRIES]);
  const num = (x) => Number(x.replace('−', '-').replace('+', ''));
  for (const p of r) {
    const where = `${label} ${p.theme}`;
    expect([where, p.none]).toEqual([where, undefined]); // 場面が見つかった
    console.log(`[札の数] ${where} seed ${p.seed} ${p.year}年目：${p.hits.map((id) => `${p.cards[id].join(' ')} → ${p.rows[id]}`).join('、')}・全体 ${p.fx.map((x) => x.join('')).join(' ') || 'なし'}`);
    expect([where, p.cards]).toEqual([where, p.engine]);
    for (const id of p.hits) {
      expect([where, id, p.rows[id]]).toEqual([where, id, p.cards[id][0]]); // 本番の札 ＝ 出演交渉の札
      expect([where, id, [...new Set(p.gaps[id])]]).toEqual([where, id, [num(p.cards[id][0])]]); // その歌手の時間の、どの分も
    }
    expect([where, p.others]).toEqual([where, [0]]); // ほかの歌手の時間には足されない
    const want = [...p.tags, ...(p.bonus ? [['hits', p.bonus]] : [])];
    expect([where, [...p.fx].sort()]).toEqual([where, [...want].sort()]); // 企画会議の印の数 ＝ 本番の札の数
    expect([where, p.all]).toEqual([where, [Math.round(want.reduce((a, x) => a + num(x[1]), 0) * 10) / 10]]); // どの分にも、その合計だけ
  }
});
