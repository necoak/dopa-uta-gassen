// 【動き】10月の打診（画面 offer。T-738。企画書16.12・3節、docs/backlog.md「T-738 の完了条件」の1〜4・7、D-086・D-087・D-095〜D-100。持ち主：e2e）
// - 空いた枠ごとに1行・札は3枚まで。どの行も、はじめからおすすめの人が選ばれている。札を押すと替わり、見込み・差・残りが替わる（札は動かない・
//   まだ何も頼まない）。選んだ札をもう一度押すと「くわしく」（すぐの二度押しでは開かない）。閉じても選びはそのまま
// - 主ボタン「出演を頼む」：替えていなければおまかせで、1タップで全員そろう。替えていれば選んだ人に、エンジンの頼む順（Dopa.engine.askOrder。頼む前に
//   1回だけ並べる。D-100）で頼む。返事のリールは選んだ札の上で回り、まだの人の返事も、見込み・升・残りも、出そろうまで替わらない
// - 断られた札は、その場に「断られた」で残る（押せない）。次のおすすめが選ばれる。その行に頼める歌手がいなくなったら、次の候補に入れかわる
// - 頼んでいない札が替わるのは、保留・引退宣言・今年の話題の歌手が控えに戻ったとき・予算に収まる人を出すとき・スポンサーの約束の行に要る人を出すとき
//   だけ（企画書16.8。docs/api.md 12.9 の F2〜F4・P）。残った札は動かない（expectKept）
// - 「くわしく」のシートで提示を替え、閉じて頼むと、その提示で頼む。取り消しは release、引退の歌手は farewell、そろったあとの待ちは notice の .e2e.mjs
// - 回っている途中に押すと、残りの返事が全部出る。すぐの二度押しでは飛ばさない
//
// 押すのは全部 locator.click() か browser.mouse（ブラウザに届く本物の入力）。場面のシードはエンジンで先を見て探す（state は変えない）
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, loadTargets, logSeed, pathOf, readSelftest, waitReady } from './support.mjs';

const SEED = 11; // 1年目の打診を探し始めるシード。歌手や額は決め打ちにせず、画面とエンジンから読む
const TRIES = 400; // 探すシードの数
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const CARDS = 3; // 1行の札の数の上限（ユーザーの決定 D-086。config を読まずに決め打ちにする）
const WIDE = { width: 390, height: 727 }; // ユーザーの端末（アドレスバーのある縦390）で見える大きさ
const PRIMARY = '#app[data-screen="offer"] .screen.offer [data-primary]';
const card = (id) => `.offer [data-row] [data-singer="${id}"]`;

// body を今の大きさで回し、360×640 の環境では 360×560 でも回す（高さで形が変わるため）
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

// 遊ぶ起動（本物のタイマーで動く）を「はじめる」から始め、1年目の打診の始めまで進める（出演交渉はおすすめのまま）。前提（want）を満たさなければ次のシードへ。
// 前提は、頼んだときの返事だけ（確かめる中身＝札がどう変わるか、は書かない）。返すのは { picks: 画面で押す人（行ごと）, … }
// - room：2行で、おすすめのままでも、どの札に替えても、残りが0を割らない
// - order：約束の行のない2行のどれかの札を替えると、頼む順が行の並びと逆になる。先に頼む人に断られ、あとの人は受ける（どちらも頼む前に札から外れない）
// - three：約束の行がなく、1行の3人が、低めの提示で続けて断られる（ほかの行はおすすめのまま頼む）
// - held：札の1人が保留になる
// - missed：2行で頼むと、先の人が受けたあとに、もう1人が札から外れる
// - turned：おすすめのまま頼むと、選ばれていた人に断られ、別の人に決まる行がある
// - release：取り消せる声がけ済みの歌手がいる。返すのは、どの行もおすすめでない人
async function toOffer({ app, browser, label }, want) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const open = (c) => c.state === 'free' || c.state === 'held';
    // 画面と同じ頼み方：picks（歌手の id）を、頼む前に1回だけ並べて、上から頼む。札から外れた人は飛ばす
    const ask = (s, ids, low = null) => {
      const list = E.askOrder(s, ids.map((singerId) => ({ type: 'offer', singerId, fee: singerId === low ? 'low' : 'standard' })));
      const out = [];
      let t = s;
      for (const a of list) {
        if (!E.actions(t).some((x) => x.type === 'offer' && x.singerId === a.singerId && x.fee === a.fee)) { out.push([a.singerId, 'gone']); continue; }
        t = E.apply(t, a).state;
        out.push([a.singerId, t.phase === 'offer' ? E.view(t).offer.last.answer : 'accept']);
      }
      return { out, t };
    };
    // どの行の選びも：1行だけ card に替える（ほかはおすすめ）
    const withCard = (rows, r, id) => rows.map((x) => (x === r ? id : x.recommended));
    const find = {
      room: (s, rows) => (rows.length === 2 && rows.reduce((a, r) => a - Math.max(...r.cards.map((c) => c.refusal.standard.amount)), E.view(s).budget.left) >= 0 && rows.every((r) => r.cards.length === 3) ? { picks: rows.map((r) => r.recommended) } : null),
      order: (s, rows) => {
        if (rows.length !== 2 || rows.some((r) => r.demand)) return null;
        for (const r of rows) for (const c of r.cards) {
          if (c.singerId === r.recommended) continue;
          const picks = withCard(rows, r, c.singerId);
          const x = ask(s, picks);
          if (x.out.map((y) => y[1]).join() === 'decline,accept' && x.out[0][0] === picks[1] && E.view(x.t).budget.left >= 0) return { picks, order: x.out.map((y) => y[0]) };
        }
        return null;
      },
      three: (s, rows) => {
        if (rows.some((r) => r.demand)) return null;
        for (const r of rows) {
          if (r.cards.length !== 3) continue;
          const ids = r.cards.map((c) => c.singerId);
          for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
            let t = s;
            let ok = true;
            for (const k of p) {
              const now = E.view(t).offer.rows.filter((x) => !x.filledBy);
              const mine = now.find((x) => x.key === r.key);
              if (!mine || !mine.cards.some((c) => c.singerId === ids[k] && open(c)) ) { ok = false; break; }
              const x = ask(t, now.map((y) => (y === mine ? ids[k] : y.recommended)), ids[k]);
              if (!x.out.some((y) => y[0] === ids[k] && y[1] === 'decline')) { ok = false; break; }
              t = x.t;
            }
            if (ok) return { row: r.key, ids: p.map((k) => ids[k]) };
          }
        }
        return null;
      },
      held: (s, rows) => {
        for (const r of rows) for (const c of r.cards) {
          if (c.singerId === r.recommended) continue;
          const x = ask(s, withCard(rows, r, c.singerId));
          if (x.out.some((y) => y[0] === c.singerId && y[1] === 'hold') && E.view(x.t).offer.rows.some((y) => !y.filledBy && y.cards.some((z) => z.singerId === c.singerId && z.state === 'held'))) return { picks: withCard(rows, r, c.singerId), id: c.singerId };
        }
        return null;
      },
      missed: (s, rows) => {
        if (rows.length !== 2) return null;
        for (const a of rows[0].cards) for (const b of rows[1].cards) {
          if (a.singerId === rows[0].recommended && b.singerId === rows[1].recommended) continue;
          const x = ask(s, [a.singerId, b.singerId]);
          if (x.out[0][1] === 'accept' && x.out[1][1] === 'gone') return { picks: [a.singerId, b.singerId], yes: x.out[0][0], out: x.out[1][0] };
        }
        return null;
      },
      turned: (s, rows) => {
        const r = E.apply(s, { type: 'autoOffer' });
        const no = rows.filter((x) => r.events.some((e) => e.type === 'offered' && e.singerId === x.recommended && e.answer !== 'accept'));
        return no.length ? { rows: no.map((x) => [x.key, x.recommended]) } : null;
      },
      release: (s, rows) => (E.view(s).offer.booked.some((b) => b.release) && rows.every((r) => r.cards.length > 1) ? { picks: rows.map((r) => r.cards.find((c) => c.singerId !== r.recommended).singerId) } : null),
    }[w];
    const go = (s, acts) => (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    for (let n = 0; n < tries; n++) {
      if (n > 0) ui.startGame(from + n);
      if (!ui.drive((v, s) => s.year > 1 || s.phase === 'offer', go) || ui.app.state.year > 1) continue;
      const got = find(ui.app.state, E.view(ui.app.state).offer.rows);
      if (!got) continue;
      ui.app.events = [];
      ui.route();
      return { got, seed: ui.app.seed, still: !!ui.still };
    }
    return { error: `${w} の打診になるシードがない（seed ${from} から ${tries} 個）` };
  }, [want, SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect(at.still).toBe(false);
  return at.got;
}

// 画面の字と形と、エンジンの値
const read = (browser) => browser.evaluate(async () => {
  await Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pk-card') && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))); // 小さなはねが終わってから、場所を測る
  const D = globalThis.Dopa;
  const ui = D.ui;
  const text = (sel, el = document) => (el && el.querySelector(sel) ? el.querySelector(sel).textContent : null);
  const seen = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  };
  const tenth = (x) => Math.round(x * 10);
  const v = D.engine.view(ui.app.state);
  const o = v.offer;
  const root = document.querySelector('.screen.offer');
  const main = document.querySelector('.offer [data-primary]');
  const box = document.querySelector('.offer .pk-rows');
  const top = box ? box.scrollTop : 0;
  const rows = [...document.querySelectorAll('.offer [data-row]')].map((r) => ({
    key: r.getAttribute('data-row'),
    filled: r.getAttribute('data-filled'),
    note: text('h3 small', r),
    seen: seen(r),
    cards: [...r.querySelectorAll('[data-singer]')].map((c) => {
      const b = c.getBoundingClientRect();
      return { id: c.getAttribute('data-singer'), state: c.getAttribute('data-state'), able: c.tagName === 'BUTTON' && !c.disabled, on: c.getAttribute('aria-pressed') === 'true', mark: !!c.querySelector('.pk-ok'), star: c.hasAttribute('data-star'), why: text('.pk-why', c), fee: c.getAttribute('data-fee'), cost: text('[data-item="cost"] .v', c), reply: text('[data-item="reply"] .v', c), lit: c.querySelectorAll('.pk-in.hl').length, answer: (c.querySelector('[data-answer]') || { getAttribute: () => null }).getAttribute('data-answer'), at: [b.left, b.top + top, b.width, b.height].map(Math.round) };
    }),
  }));
  // 画面で選ばれている人に、出ている提示で頼むときの見込み（全員がおすすめ・相場なら、おまかせの見込み）
  const engine = o && o.rows.map((r) => ({ key: r.key, filledBy: r.filledBy, demand: r.demand, recommended: r.recommended, cards: r.cards.map((c) => ({ id: c.singerId, state: c.state, star: c.reason.star, why: c.reason.text, reply: c.reply, first: c.state === 'held' || c.boost !== null || !!(c.refusal && c.refusal.farewell), fees: c.refusal && Object.fromEntries(Object.entries(c.refusal).filter(([, x]) => x).map(([k, x]) => [k, { tenths: tenth(x.amount), money: ui.fmt.money(x.amount).replace('円', ''), reply: Math.round((1 - x.p) * 100), after: ui.fmt.money(x.leftAfter) }])) })) }));
  const picks = rows.flatMap((r) => r.cards.filter((c) => c.on).map((c) => ({ row: r.key, id: c.id, fee: c.fee })));
  const same = !!o && picks.every((p) => p.fee === 'standard' && o.rows.find((r) => r.key === p.row).recommended === p.id);
  const num = (q, k) => { const n = document.querySelector(q); return n ? Number(n.getAttribute(k)) : null; };
  return {
    screen: ui.app.screen,
    stage: document.getElementById('app').getAttribute('data-stage'),
    mode: root && root.getAttribute('data-mode'),
    state: JSON.stringify(ui.app.state),
    budget: tenth(v.budget.left),
    can: o && o.canProceed,
    engine,
    rows,
    picks,
    same,
    want: o && !picks.some((p) => p.fee === 'stage') ? D.engine.board(ui.app.state, same ? [] : picks.map((p) => ({ type: 'offer', singerId: p.id, fee: p.fee }))).chance : null,
    chance: num('.offer [data-chance]', 'data-chance'),
    delta: num('.offer [data-delta]', 'data-delta'),
    left: text('.offer [data-left]'),
    gens: [...document.querySelectorAll('.offer .pk-gens [data-gen]')].map((g) => [g.getAttribute('data-gen'), !g.classList.contains('no')]),
    wantGens: o && o.eye.gens.map((g) => [g.key, g.state === 'ok']),
    title: text('.offer .pk-title'),
    wantTitle: o && o.eye.title,
    label: main ? main.firstChild.textContent : null,
    auto: !!main && main.hasAttribute('data-auto'),
    warn: text('[data-warn]', main),
    primarySeen: seen(main),
    footSeen: seen(document.querySelector('.offer .pk-st')),
    fits: !!box && box.scrollHeight <= box.clientHeight + 1,
    height: innerHeight,
    scroll: top,
    sheet: ui.singerInfo.openId(),
    booked: o && o.booked.map((b) => b.singerId),
    events: ui.app.events.filter((e) => e.type === 'offered').map((e) => ({ id: e.singerId, fee: e.fee, answer: e.answer })),
  };
});

// 選ぶ場面の決まり：1行に3枚まで・行と札と状態がエンジンと同じ・決まっていないどの行も1人が選ばれている・押せるのは頼める札だけ・下の1行と主ボタンが選びのとおり
function expectList(s) {
  expect([s.screen, s.mode, s.stage, s.title]).toEqual(['offer', 'list', s.can ? 'done' : 'pick', s.wantTitle]);
  expect(s.gens).toEqual(s.wantGens);
  expect(s.rows.map((r) => [r.key, r.filled])).toEqual(s.engine.map((r) => [r.key, r.filledBy]));
  s.rows.forEach((r, i) => {
    const e = s.engine[i];
    expect(r.cards.length).toBeGreaterThan(0);
    expect(r.cards.length).toBeLessThanOrEqual(CARDS);
    expect(new Set(r.cards.map((c) => c.at[1])).size).toBe(1); // 1段に並ぶ
    expect(new Set(r.cards.map((c) => c.at[0])).size).toBe(r.cards.length); // 重ならない
    expect(r.cards.map((c) => [c.id, c.state]).sort()).toEqual(e.cards.map((c) => [c.id, c.state]).sort());
    expect(r.cards.filter((c) => c.on).length).toBe(e.filledBy ? 0 : 1);
    for (const c of r.cards) {
      const x = e.cards.find((y) => y.id === c.id);
      const open = ['free', 'held'].includes(c.state) && !e.filledBy;
      expect([c.id, c.able, c.mark, c.star, c.why]).toEqual([c.id, open, c.on || c.state === 'cast', x.star, (x.star ? '★' : '') + x.why]);
      expect(c.lit).toBeLessThanOrEqual(2);
      expect(c.answer).toBe({ cast: 'accept', declined: 'decline' }[c.state] ?? null);
      const fee = x.fees[c.fee || 'standard'];
      if (open && fee) expect([c.cost, c.reply]).toEqual([fee.money, fee.reply === 100 ? '必ず受ける' : c.state === 'held' ? `保留中 ${fee.reply}%` : `${fee.reply}%で受ける`]);
    }
  });
  expect(s.primarySeen && s.footSeen).toBe(true);
  if (s.height >= 640 && s.rows.length <= 2) expect([s.fits, s.rows.map((r) => r.seen)]).toEqual([true, s.rows.map(() => true)]);
  const cost = s.picks.reduce((a, p) => a + s.engine.flatMap((r) => r.cards).find((c) => c.id === p.id).fees[p.fee].tenths, 0);
  expect([s.chance, tenths(s.left)]).toEqual([s.want, s.budget - cost]);
  expect([s.label, s.auto]).toEqual(s.can ? ['先へ進む', false] : ['出演を頼む', s.same]);
  if (!s.can) expect(!!s.warn && s.warn.includes('ケチ進行')).toBe(s.budget - cost < 0);
}
// 「1.4億円」「−2.3億円」→ 0.1億円の整数
function tenths(text) {
  const m = /^([−-]?)(\d+(?:\.\d)?)億円$/.exec(text || '');
  if (!m) throw new Error(`額の字が読めない：${text}`);
  return Math.round(Number(m[2]) * 10) * (m[1] ? -1 : 1);
}
const cardOf = (s, id) => s.rows.flatMap((r) => r.cards).find((c) => c.id === id);
const rowOf = (s, id) => s.rows.find((r) => r.cards.some((c) => c.id === id));
const place = (c) => [c.id, ...c.at];
const placesOf = (s) => s.rows.map((r) => r.cards.map(place));

// 頼む（取り消す）前 s とあと a で、決まっていない行の札の残り方を見る（企画書16.8）。ids は頼んだ歌手。返すのは替わった札の数
// - 残った札（断られた札も）は、同じ行の同じ場所。断られた札・保留の札は消えない
// - 替わって入った札は、どれも訳がある：引退宣言・今年の話題・保留の歌手が別の札から移ったか、ほかに予算に収まる頼める札がないので、収まる人が入ったか、
//   スポンサーの約束の行に当てはまる人が入った（その行へ移った人のあとに入った）か、その行に頼める札がなくなって全部入れかわったか
// - 札が替わった行だけに「○枚入れかわった」と出る
// 断られた札が約束の行から外れるのは、当てはまる人を足すときだけ（docs/api.md 12.9 の F2 (a)）。wide：行が増えて札の大きさが変わる回は、列だけを比べる
function expectKept(s, a, ids = [], wide = false) {
  const eng = (q, id) => q.engine.flatMap((r) => r.cards).find((c) => c.id === id);
  const old = new Set(s.rows.flatMap((r) => r.cards.map((c) => c.id)));
  const open = a.rows.filter((r) => !r.filled);
  const spot = (c) => (wide ? place(c).slice(0, 2) : place(c));
  const isNew = (r, c) => !s.rows.find((x) => x.key === r.key)?.cards.some((x) => x.id === c.id);
  const stayFit = open.some((r) => r.cards.some((c) => !isNew(r, c) && c.able && eng(a, c.id).fees.standard.tenths <= a.budget));
  let changed = 0;
  for (const r of open) {
    const was = s.rows.find((x) => x.key === r.key);
    if (!was) continue; // 取り消して増えた行
    const fresh = r.cards.filter((c) => isNew(r, c));
    const gone = was.cards.filter((c) => !r.cards.some((x) => x.id === c.id));
    const all = fresh.length === r.cards.length; // 頼める札がなくなって、全部入れかわった
    expect(r.cards.filter((c) => !fresh.includes(c)).map(spot)).toEqual(was.cards.filter((c) => !gone.includes(c)).map(spot));
    const pledged = a.engine.find((e) => e.key === r.key).demand;
    if (!all && !pledged) for (const c of gone) expect([c.id, ids.includes(c.id), c.state]).toEqual([c.id, false, 'free']);
    for (const c of fresh) {
      const moved = eng(a, c.id).first && old.has(c.id);
      const budget = !stayFit && eng(a, c.id).fees.standard.tenths <= a.budget;
      const promise = a.engine.some((e) => e.demand && (e.key === r.key || e.cards.some((x) => gone.some((g) => g.id === x.id))));
      expect([c.id, all || moved || budget || promise]).toEqual([c.id, true]);
    }
    if (fresh.length) expect(r.note).toMatch(all ? /^次の候補に入れかわった$|は、頼む前に外れた$/ : new RegExp(`^${fresh.length}枚入れかわった$|は、頼む前に外れた$`));
    else expect(r.note).not.toContain('入れかわった');
    changed += fresh.length;
  }
  return changed;
}

// 行ごとの選びを picks にする（もう選ばれている人は押さない）
async function choose(browser, ids) {
  for (const id of ids) {
    if (cardOf(await read(browser), id).on) continue;
    await browser.locator(card(id)).click();
    expect(cardOf(await read(browser), id).on).toBe(true);
  }
  const s = await read(browser);
  expectList(s);
  return s;
}
// 返事が全部出て、選ぶ場面に戻るまで待つ
const waitList = (browser) => browser.evaluate(async () => {
  const lim = performance.now() + 15000;
  while (!document.querySelector('.screen.offer[data-mode="list"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
  return !!document.querySelector('.screen.offer[data-mode="list"]');
});
const waitGuard = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const st = ui.offerRun.state();
  const at = st ? st.at : ui.offerRun.doneAt();
  while (at !== null && performance.now() < at + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
const waitClosed = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.singerInfo.closedAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
// 札を選んだ直後の二度押しの守り（D-101 (3)）が明けるまで待つ。選んだ札をもう一度押して「くわしく」を開く前に呼ぶ
const waitChosen = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.pick.choseAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
// 「出演を頼む」を押し、返事が出そろうまで
async function askNow(browser) {
  await waitGuard(browser);
  await browser.locator(PRIMARY).click();
  expect(await waitList(browser)).toBe(true);
  const a = await read(browser);
  expectList(a);
  return a;
}

// 回っているあいだの様子を、描くたびに記録する
const record = (browser) => browser.evaluate(() => {
  window.__reel = [];
  let last = '';
  const text = (q) => (document.querySelector(q) || {}).textContent ?? null;
  const look = () => {
    const r = document.querySelector('.screen.offer');
    const s = {
      mode: r && r.getAttribute('data-mode'), foot: text('.offer .pk-st'), eye: text('.offer .pk-eye'), primary: text('.offer [data-primary]'), notes: [...document.querySelectorAll('.offer [data-row] h3')].map((x) => x.textContent).join(),
      buttons: document.querySelectorAll('.offer .pk-card[type="button"]').length,
      moving: document.querySelectorAll('.offer .reel.moving').length,
      spinning: [...document.querySelectorAll('.offer .pk-slot[data-state="spin"]')].map((n) => n.closest('[data-singer]').getAttribute('data-singer')),
      answers: [...document.querySelectorAll('.offer [data-answer]')].map((n) => [n.closest('[data-singer]').getAttribute('data-singer'), n.getAttribute('data-answer')]),
    };
    const key = JSON.stringify(s);
    if (key !== last) window.__reel.push(s);
    last = key;
    if (s.mode) requestAnimationFrame(look);
  };
  look();
});
// 回っているあいだ：頼む順に1人ずつ返事が出る。まだの人の返事も、見込み・残り・升・見出しも、出そろうまで替わらない
function expectReels(log, s, a, { moving = true } = {}) {
  const spin = log.filter((x) => x.mode === 'spin');
  const first = log.find((x) => x.mode === 'list');
  const shown = a.events.filter((e, i, l) => s.picks.some((p) => p.id === e.id) && l.findIndex((x) => x.id === e.id) === i);
  expect(spin.length).toBeGreaterThan(shown.length > 1 ? 1 : 0);
  if (moving) expect(spin.some((x) => x.moving > 0)).toBe(true);
  const counts = new Set();
  for (const f of spin) {
    // 前から決まっている札（出演決定・断られた）は、そのまま出ている
    const fresh = f.answers.filter(([id]) => shown.some((e) => e.id === id));
    counts.add(fresh.length);
    expect([...fresh].sort()).toEqual(shown.slice(0, fresh.length).map((e) => [e.id, e.answer]).sort());
    expect([...f.spinning].sort()).toEqual(shown.slice(fresh.length).map((e) => e.id).sort());
    expect([f.foot.replace(/%[+−]\d+/, '%'), f.eye, f.primary, f.buttons]).toEqual([first.foot.replace(/%[+−]\d+/, '%'), first.eye, '返事を全部見る', 0]);
    expect(f.notes).not.toMatch(/入れかわった|代わりに決まった|頼む前に外れた/);
  }
  for (let k = 0; k <= shown.length; k++) expect([...counts]).toContain(k); // 1人ずつ
}

// ---- 選んで頼む ----

// 押したときの、行の箱の送り位置を覚える（低い画面では、押す札が見えるまで送ってから押すため、押す前に読んだ位置とは比べられない）
const keepTop = (browser) => browser.evaluate((q) => { document.addEventListener('click', () => { const b = document.querySelector(q); window.__top = b && b.scrollTop; }, true); }, '.offer .pk-rows');
const topAtTap = (browser) => browser.evaluate(() => window.__top);

// 札を押すと替わり、見込み・差・残りが替わる。どこも動かず、まだ何も頼まない。もう一度押すと「くわしく」で、閉じても選びはそのまま
sized('offer pick in place', async (t) => {
  const { browser } = t;
  await toOffer(t, 'room');
  const s = await read(browser);
  expectList(s);
  expect([s.same, s.auto, s.delta, s.picks.map((p) => p.id)]).toEqual([true, true, null, s.engine.map((r) => r.recommended)]);
  await keepTop(browser);
  let q = s;
  for (const r of s.rows) {
    for (const c of [...r.cards.filter((x) => !x.on), r.cards.find((x) => x.on)]) { // 最後に、おすすめに戻す
      await browser.locator(card(c.id)).click();
      const p = await read(browser);
      expectList(p);
      expect([p.state === s.state, p.picks.find((x) => x.row === r.key).id]).toEqual([true, c.id]);
      expect(p.picks.filter((x) => x.row !== r.key)).toEqual(q.picks.filter((x) => x.row !== r.key));
      expect(p.delta ?? 0).toBe(p.chance - q.chance);
      expect([placesOf(p), p.scroll]).toEqual([placesOf(s), await topAtTap(browser)]); // 札の場所も、送り位置も
      await waitChosen(browser);
      await browser.locator(card(c.id)).click();
      const d = await read(browser);
      expect([d.sheet, d.state === s.state]).toEqual([c.id, true]);
      await browser.locator('.sg-sheet-wrap [data-close]').click();
      await waitClosed(browser);
      const z = await read(browser);
      expectList(z);
      expect([z.sheet, z.picks, z.chance, z.left, placesOf(z)]).toEqual([null, p.picks, p.chance, p.left, placesOf(p)]);
      q = z;
    }
  }
  expect([q.auto, q.chance, q.left]).toEqual([true, s.chance, s.left]); // 元に戻せば、おまかせ
});

// 札の素早い二度押し（D-101 (3)）：1回目でその人に替わり、2回目では「くわしく」が開かず、選びも外れない。守りが明けたあとのもう1回で開く
sized('offer card double tap', async (t) => {
  const { browser } = t;
  await toOffer(t, 'room');
  const s = await read(browser);
  await browser.evaluate(() => {
    window.__cards = [];
    document.addEventListener('click', (e) => { const c = e.target.closest('[data-singer]'); window.__cards.push({ t: e.timeStamp, real: e.isTrusted && e.detail > 0, id: c && c.getAttribute('data-singer') }); }, true);
  });
  for (const r of s.rows) {
    const other = r.cards.find((c) => !c.on).id;
    await browser.evaluate(() => { window.__cards.length = 0; });
    await browser.locator(card(other)).hover();
    await browser.mouse.down();
    await browser.mouse.up();
    await new Promise((q) => setTimeout(q, DOUBLE_GAP));
    await browser.mouse.down();
    await browser.mouse.up();
    const p = await read(browser);
    const tap = await browser.evaluate(() => ({ list: window.__cards, at: globalThis.Dopa.ui.pick.choseAt(), guard: globalThis.Dopa.ui.notice.tapGuardMs }));
    expect(tap.list.map((x) => [x.real, x.id])).toEqual([[true, other], [true, other]]);
    expect(tap.list[1].t - tap.at).toBeLessThan(tap.guard);
    expectList(p);
    expect([p.sheet, cardOf(p, other).on, p.state === s.state]).toEqual([null, true, true]);
    await waitChosen(browser);
    await browser.mouse.down();
    await browser.mouse.up();
    expect((await read(browser)).sheet).toBe(other);
    await browser.locator('.sg-sheet-wrap [data-close]').click();
    await waitClosed(browser);
  }
});

// 札を替えて頼む：行の並びでなく、エンジンの頼む順（D-100）に頼む。1人目に断られても2人目に頼む。断られた札はその場に残って押せず、次のおすすめが選ばれる
sized('offer pick and ask', async (t) => {
  const { browser } = t;
  const { picks, order } = await toOffer(t, 'order');
  const s0 = await read(browser);
  expectList(s0);
  const s = await choose(browser, picks);
  expect([s.auto, s.picks.map((p) => p.id), order]).toEqual([false, picks, [...picks].reverse()]); // 頼む順は、行の並びと逆
  expect(await browser.evaluate((ids) => globalThis.Dopa.engine.askOrder(globalThis.Dopa.ui.app.state, ids.map((singerId) => ({ type: 'offer', singerId, fee: 'standard' }))).map((a) => a.singerId), picks)).toEqual(order);
  await browser.emulateMedia({ reducedMotion: 'no-preference' }); // ふつうの設定（リールの字が回る）
  await record(browser);
  const a = await askNow(browser);
  const log = await browser.evaluate(() => window.__reel);
  await browser.emulateMedia({ reducedMotion: 'reduce' });
  const [no, yes] = order;
  expect(a.events).toEqual([{ id: no, fee: 'standard', answer: 'decline' }, { id: yes, fee: 'standard', answer: 'accept' }]);
  expectReels(log, s, a);
  // 頼んだあと：断られた札は同じ場所に「断られた」で残って押せない。決まった札も同じ場所。額は受けた人の分だけ
  expect([cardOf(a, no).state, cardOf(a, no).able, cardOf(a, yes).state]).toEqual(['declined', false, 'cast']);
  for (const id of [no, yes]) expect(place(cardOf(a, id))).toEqual(place(cardOf(s, id)));
  expectKept(s, a, [no, yes]);
  expect(a.budget).toBe(s.budget - s.engine.flatMap((r) => r.cards).find((c) => c.id === yes).fees.standard.tenths);
  expect([a.same, a.picks.map((p) => p.row), a.delta ?? 0]).toEqual([true, [rowOf(s, no).key], a.chance - s.chance]); // 決まっていない行だけ、次のおすすめが選ばれている
  // 断られた札を押しても、何も起きない
  await waitGuard(browser);
  const p = await browser.evaluate((q) => { const e = document.querySelector(q); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, card(no));
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  const z = await read(browser);
  expect([z.state === a.state, z.picks, z.sheet]).toEqual([true, a.picks, null]);
});

// おまかせ（1回も替えない）：1タップで全員そろう。選ばれていた人に断られて別の人に決まった行は、見出しで分かる
sized('offer one tap', async (t) => {
  const { browser } = t;
  const { rows } = await toOffer(t, 'turned');
  const s = await read(browser);
  expectList(s);
  expect(s.auto).toBe(true);
  const names = await browser.evaluate((ids) => { const v = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state); return ids.map((id) => v.singers.find((x) => x.id === id).name); }, rows.map((r) => r[1]));
  await browser.emulateMedia({ reducedMotion: 'no-preference' });
  await record(browser);
  const a = await askNow(browser);
  const log = await browser.evaluate(() => window.__reel);
  await browser.emulateMedia({ reducedMotion: 'reduce' });
  expectReels(log, s, a);
  expect([a.can, a.rows.every((r) => !!r.filled && r.cards.every((c) => !c.able))]).toEqual([true, true]); // どの行も1人決まり、もう押せない
  rows.forEach(([key], i) => expect(a.rows.find((r) => r.key === key).note).toBe(`${names[i]}の代わりに決まった`));
  for (const r of a.rows) if (!rows.some(([key]) => key === r.key)) expect(r.note).not.toContain('代わりに');
});

// その行の3人に、低めの提示で続けて断られる：2人目までは札がそのまま残り、3人目で、次の候補に入れかわる
sized('offer row changes after three', async (t) => {
  const { browser } = t;
  const { row, ids } = await toOffer(t, 'three');
  const s = await read(browser);
  expectList(s);
  const first = s.rows.find((r) => r.key === row);
  let q = s;
  for (let i = 0; i < 3; i++) {
    await waitGuard(browser);
    if (!cardOf(q, ids[i]).on) await browser.locator(card(ids[i])).click();
    await waitChosen(browser);
    await browser.locator(card(ids[i])).click();
    await browser.locator('.sg-sheet-wrap .of-feebtn[data-fee="low"]').click();
    await browser.locator('.sg-sheet-wrap [data-close]').click();
    await waitClosed(browser);
    const b = await read(browser);
    expectList(b);
    const a = await askNow(browser);
    expect(a.events.find((e) => e.id === ids[i])).toEqual({ id: ids[i], fee: 'low', answer: 'decline' });
    expectKept(b, a, a.events.map((e) => e.id));
    const now = a.rows.find((r) => r.key === row);
    if (i < 2) {
      expect(now.cards.map(place)).toEqual(first.cards.map(place));
      expect(now.cards.filter((c) => c.state === 'declined').map((c) => c.id).sort()).toEqual(ids.slice(0, i + 1).sort());
    } else {
      expect(now.cards.filter((c) => ids.includes(c.id))).toEqual([]); // 3人とも入れかわった
      expect(now.note).toBe('次の候補に入れかわった');
    }
    q = a;
  }
});

// 保留：札はその場に「保留中 ○%」で残り、また選んで頼める
sized('offer hold', async (t) => {
  const { browser } = t;
  const { picks, id } = await toOffer(t, 'held');
  const s = await choose(browser, picks);
  const a = await askNow(browser);
  expect([cardOf(a, id).state, cardOf(a, id).able, place(cardOf(a, id))]).toEqual(['held', true, place(cardOf(s, id))]);
  await waitGuard(browser);
  const p = await choose(browser, [id]);
  expect(cardOf(p, id).reply).toMatch(/^保留中 \d+%$/);
  const b = await askNow(browser);
  expect(b.events.some((x) => x.id === id)).toBe(true);
});

// くわしくのシートで提示を替えて頼む：提示ごとの額と受ける確率が見え、閉じると札と下の1行がその提示の数になり、その提示で頼む
sized('offer sheet fee', async (t) => {
  const { browser } = t;
  await toOffer(t, 'room');
  const s = await read(browser);
  const id = s.picks[0].id;
  const fees = s.engine[0].cards.find((c) => c.id === id).fees;
  const labels = await browser.evaluate(() => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).offer.fees.map((f) => [f.key, f.label]));
  expect(labels.length).toBe(3);
  await waitChosen(browser);
  await browser.locator(card(id)).click();
  const fee = (key) => `.sg-sheet-wrap .of-feebtn[data-fee="${key}"]`;
  const seen = (sel) => browser.evaluate((q) => { const el = document.querySelector(q); if (!el) return null; const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null; }, sel);
  for (const [key, label] of labels) expect(await seen(fee(key))).toBe(`${label}${fees[key].money}円${fees[key].reply}%で受ける`);
  for (const [key] of [...labels].reverse()) {
    await browser.locator(fee(key)).click();
    expect(await browser.evaluate(() => [[...document.querySelectorAll('.sg-sheet-wrap .of-feebtn[aria-pressed="true"]')].map((b) => b.getAttribute('data-fee')), document.querySelector('.of-after-num').textContent])).toEqual([[key], fees[key].after]);
  }
  await browser.locator(fee('high')).click();
  await browser.locator('.sg-sheet-wrap [data-close]').click();
  await waitClosed(browser);
  const p = await read(browser);
  expectList(p); // 札の値段と返事・見込み・残りが、その提示の数
  expect([p.state === s.state, cardOf(p, id).fee, p.auto]).toEqual([true, 'high', false]);
  const a = await askNow(browser);
  expect(a.events.find((x) => x.id === id).fee).toBe('high');
});

// 頼む前に外れた（H-077 (1)）：先に頼んだ人が受けたあと、いっしょに選んでいた人が札から外れたら、頼まず、その行の見出しで名前と知らせる。
// 回っているあいだは出さない。札は動かず、次に頼むと・取り消すと消える
sized('offer missed', async (t) => {
  const { browser } = t;
  for (const then of ['ask', 'release']) {
    const { picks, yes, out } = await toOffer(t, 'missed');
    const s = await choose(browser, picks);
    const key = rowOf(s, out).key;
    await browser.emulateMedia({ reducedMotion: 'no-preference' }); // 名前が切れないことも、ふつうの動きの設定で見る
    await record(browser);
    const a = await askNow(browser);
    const log = await browser.evaluate(() => window.__reel);
    expect(a.events).toEqual([{ id: yes, fee: 'standard', answer: 'accept' }]);
    expectReels(log, s, a);
    expectKept(s, a, [yes]);
    expect(rowOf(a, out)?.key === key).toBe(false);
    const note = await browser.evaluate(([k, id]) => {
      const n = document.querySelector(`.offer [data-row="${k}"] h3 small`);
      const r = n.getBoundingClientRect();
      const q = n.firstChild.getBoundingClientRect();
      const cut = [...document.querySelectorAll('.offer [data-row] .fitn')].filter((x) => { const g = x.firstChild.getBoundingClientRect(); const b = x.getBoundingClientRect(); return b.width < 1 || g.left < b.left - 1 || g.right > b.right + 1; }).map((x) => x.textContent);
      return { text: n.textContent, name: globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).singers.find((x) => x.id === id).name, inside: q.left >= r.left - 1 && q.right <= r.right + 1, cut };
    }, [key, out]);
    await browser.emulateMedia({ reducedMotion: 'reduce' });
    expect([note.text, note.inside, note.cut]).toEqual([`${note.name}は、頼む前に外れた`, true, []]);
    if (then === 'ask') {
      const b = await askNow(browser);
      expect(b.rows.some((r) => /頼む前に外れた/.test(r.note))).toBe(false);
    } else {
      await release(browser);
      expect((await read(browser)).rows.some((r) => /頼む前に外れた/.test(r.note))).toBe(false);
    }
  }
});

// 取り消せる声がけを1つ、顔 → シート → 2回押しで取り消す
async function release(browser) {
  await waitGuard(browser);
  const id = await browser.evaluate(() => (globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).offer.booked.find((b) => b.release) || { singerId: null }).singerId);
  expect(id).not.toBe(null);
  await browser.locator(`.offer [data-booked][data-info="${id}"]`).click();
  const button = `.sg-sheet-wrap [data-release="${id}"][data-confirm]`;
  await browser.locator(button).click();
  await browser.evaluate(async () => { const ui = globalThis.Dopa.ui; while (performance.now() < ui.releaseAsk.at() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10)); });
  await browser.locator(button).click();
  expect((await read(browser)).booked).not.toContain(id);
  return id;
}

// 選びを替えたまま、声がけを取り消す（行が増えて、ほかの札が替わることがある）：残った札の選びは残り、札が消えた行と増えた行は、おすすめになる
sized('offer picks after release', async (t) => {
  const { browser } = t;
  const { picks } = await toOffer(t, 'release');
  const s = await choose(browser, picks);
  await release(browser);
  const a = await read(browser);
  expectList(a);
  expect(a.rows.length).toBe(s.rows.length + 1);
  expectKept(s, a, [], true);
  for (const r of a.rows) {
    const mine = s.picks.find((p) => p.row === r.key);
    const stay = mine && r.cards.some((c) => c.id === mine.id);
    expect([r.key, a.picks.find((p) => p.row === r.key).id]).toEqual([r.key, stay ? mine.id : a.engine.find((e) => e.key === r.key).recommended]);
  }
});

// 途中で押す：頼んだ直後の二度押しでは飛ばさない。落ち着いて押すと残りの返事が全部出る（頼み直しにはならない）。続きの二度押しは効かない
sized('offer skip', async (t) => {
  const { browser } = t;
  const { picks, order } = await toOffer(t, 'order');
  const s = await choose(browser, picks);
  await browser.emulateMedia({ reducedMotion: 'no-preference' });
  const p = await browser.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, PRIMARY);
  const tap = async () => { await browser.mouse.down(); await browser.mouse.up(); };
  await browser.evaluate(() => {
    window.__taps = [];
    document.addEventListener('click', (e) => { const st = globalThis.Dopa.ui.offerRun.state(); window.__taps.push({ at: e.timeStamp, real: e.isTrusted && e.detail > 0, spinAt: st && st.at, doneAt: globalThis.Dopa.ui.offerRun.doneAt(), on: (e.target.closest('button') || { firstChild: { textContent: 'ほか' } }).firstChild.textContent }); }, true);
  });
  await browser.mouse.move(p.x, p.y);
  await tap();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await tap();
  const st = await browser.evaluate(() => [globalThis.Dopa.ui.offerRun.state(), JSON.stringify(globalThis.Dopa.ui.app.state), globalThis.Dopa.ui.notice.tapGuardMs, window.__taps]);
  expect(st[0].mode).toBe('spin'); // 二度押しの2回目では飛ばない
  expect([st[3][0].on, st[3][1].on, st[3][1].real]).toEqual(['出演を頼む', '返事を全部見る', true]);
  expect(st[3][1].at - st[3][1].spinAt).toBeLessThan(st[2]);
  await waitGuard(browser);
  await tap();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await tap(); // 返事が出た画面の、同じ場所の主ボタン（出演を頼む）に当たっても、頼まない
  const a = await read(browser);
  const taps = await browser.evaluate(() => window.__taps);
  await browser.emulateMedia({ reducedMotion: 'reduce' });
  expectList(a); // すぐ全部の返事が出ている
  expect(a.state === st[1]).toBe(true); // 押したことで、エンジンには何も出ていない
  expect(a.events.map((x) => x.id)).toEqual(order);
  expect([taps.length, taps[3].on]).toEqual([4, '出演を頼む']);
  expect(taps[3].at - taps[3].doneAt).toBeLessThan(st[2]);
  expectKept(s, a, order);
});

// 札を押してから描き終わるまで（1回押す → つぎの描画が終わる）。数を出すだけで、判定はしない（booking.e2e.mjs と同じ訳）
test('offer tap to paint', async ({ app, browser }) => {
  const net = await guard(browser);
  await toOffer({ app, browser, label: 'offer tap to paint' }, 'room');
  await browser.evaluate(() => {
    window.__paint = [];
    document.addEventListener('click', (e) => {
      const at = e.timeStamp;
      requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => window.__paint.push(Math.round((performance.now() - at) * 10) / 10); c.port2.postMessage(0); });
    }, true);
  });
  const s = await read(browser);
  for (let k = 0; k < 4; k++) for (const r of s.rows) {
    const off = (await read(browser)).rows.find((x) => x.key === r.key).cards.filter((c) => !c.on);
    await browser.locator(card(off[k % off.length].id)).click();
  }
  const ms = await browser.evaluate(async () => { await new Promise((r) => setTimeout(r, 100)); return window.__paint; });
  expect(ms.length).toBe(4 * s.rows.length);
  console.log(`[描くまで] offer：中央値 ${ms.slice().sort((a, b) => a - b)[Math.floor(ms.length / 2)]}ms・最大 ${Math.max(...ms)}ms（${ms.length}回）`);
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});

// ---- 大きさ・どの年でも ----

// 390×727（ユーザーの端末で見える高さ）：全部の見本で自己テストが合格し、主ボタン・下の1行・視点が送らずに見える。2行の年は行も全部見える。
// 3行からは、行の箱の中だけを送る（ページは送らない）
test('offer 390x727', async ({ app, browser }) => {
  const net = await guard(browser);
  await browser.setViewport(WIDE);
  for (const x of loadTargets().filter((y) => y.screen === 'offer')) {
    await app.open(x.path);
    const r = await readSelftest(browser);
    expect.soft(r.failed, `${x.name}：自己テストの不合格`).toEqual([]);
    expect.soft([r.innerHeight, r.scrollWidth <= WIDE.width, r.problems], x.name).toEqual([WIDE.height, true, []]);
    const s = await read(browser);
    const whole = await browser.evaluate(() => document.documentElement.scrollHeight <= innerHeight);
    if (s.sheet) continue;
    expect.soft([whole, s.footSeen, s.primarySeen], `${x.name}：送らずに見える`).toEqual([true, true, true]);
    if (s.rows.length <= 2) expect.soft([s.fits, s.rows.map((y) => y.seen)], `${x.name}：行`).toEqual([true, s.rows.map(() => true)]);
  }
  expect(net).toEqual([]);
});

// 5月・8月・9月の枠を全部空けた年（8行）：行の箱だけを送れて、いちばん下の行の札も押せる。帯・視点・下の1行・主ボタンは動かない
sized('offer many rows', async ({ app, browser }) => {
  await app.open(pathOf({ screen: 'offer', preset: 'many' }, { selftest: false }));
  await waitReady(browser);
  const s = await read(browser);
  expectList(s);
  expect([s.rows.length, s.fits]).toEqual([8, false]);
  const last = s.rows[s.rows.length - 1].cards.find((c) => !c.on).id;
  const p = await browser.evaluate((q) => {
    const box = document.querySelector('.offer .pk-rows');
    box.scrollTop = box.scrollHeight;
    const r = document.querySelector(q).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: box.scrollTop, page: [scrollY, document.documentElement.scrollHeight <= innerHeight] };
  }, card(last));
  expect([p.top > 0, p.page]).toEqual([true, [0, true]]);
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  const a = await read(browser);
  expectList(a);
  expect([cardOf(a, last).on, a.scroll, a.primarySeen]).toEqual([true, p.top, true]); // 送った所のまま替わる
});

// どの年・どの状態でも、1行の札は3枚まで（ユーザーの決定。画面の札を数える）。始めと、1人ずつ頼んでいった途中の全部で見る
test('offer three cards', async ({ app, browser }) => {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=1`);
  await waitReady(browser);
  const r = await browser.evaluate((max) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    const out = { years: 0, seen: 0, bad: [], counts: {}, rows: {} };
    const look = (at) => {
      ui.app.events = [];
      ui.route();
      out.seen++;
      const rows = [...document.querySelectorAll('.offer [data-row]')];
      const v = E.view(ui.app.state);
      const all = [];
      out.rows[rows.length] = (out.rows[rows.length] || 0) + 1;
      for (const row of rows) {
        const cards = [...row.querySelectorAll('[data-singer]')];
        cards.forEach((c) => all.push(c.getAttribute('data-singer')));
        const boxes = cards.map((c) => c.getBoundingClientRect());
        out.counts[cards.length] = (out.counts[cards.length] || 0) + 1;
        if (cards.length < 1 || cards.length > max || new Set(boxes.map((b) => Math.round(b.top))).size !== 1 || new Set(boxes.map((b) => Math.round(b.left))).size !== cards.length) out.bad.push(`${at} ${row.getAttribute('data-row')}：札 ${cards.length} 枚`);
        const er = v.offer.rows.find((x) => x.key === row.getAttribute('data-row'));
        if (!er.filledBy && (!cards.some((c) => c.tagName === 'BUTTON') || row.querySelectorAll('[aria-pressed="true"]').length !== 1)) out.bad.push(`${at} ${row.getAttribute('data-row')}：頼める札か選ばれている札がない`);
      }
      if (rows.length !== v.offer.rows.length) out.bad.push(`${at}：行が ${rows.length}`);
      if (new Set(all).size !== all.length) out.bad.push(`${at}：同じ歌手が2つの札にいる`);
      const box = document.querySelector('.offer .pk-rows');
      const p = document.querySelector('.offer [data-primary]').getBoundingClientRect();
      if (p.bottom > innerHeight) out.bad.push(`${at}：主ボタンの下が ${p.bottom}`);
      if (innerHeight >= 640 && rows.length <= 2 && box.scrollHeight > box.clientHeight + 1) out.bad.push(`${at}：2行なのに送る（${box.scrollHeight}／${box.clientHeight}）`);
    };
    const go = (s, acts) => (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    for (let seed = 1; seed <= 20; seed++) {
      if (seed > 1) ui.startGame(seed);
      for (let year = 1; year <= 3; year++) {
        if (!ui.drive((v, s) => s.year > year || (s.year === year && s.phase === 'offer' && v.offer.count === s.bookings.length), go) || ui.app.state.year > year) break;
        out.years++;
        look(`seed ${seed} ${year}年目`);
        for (let n = 1; n < 12; n++) {
          const a = E.actions(ui.app.state).filter((x) => x.type === 'offer' && x.fee === 'standard');
          if (!a.length) break;
          ui.act(a[(n * 7 + seed) % a.length]);
          look(`seed ${seed} ${year}年目 ${n}人のあと`);
        }
      }
    }
    return out;
  }, CARDS);
  console.log(`[1行3枚まで] ${r.years}年・${r.seen}画面。枚数ごとの行 ${JSON.stringify(r.counts)}・行の数ごとの画面 ${JSON.stringify(r.rows)}`);
  expect([r.years > 40, r.seen > 120]).toEqual([true, true]);
  expect(r.bad).toEqual([]);
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});
