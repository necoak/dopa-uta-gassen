'use strict';
// 暦と年の進行の裏側（企画書2節「時間の進み方」「1年の流れ」、docs/api.md 3節「暦」・4.2節・4.3節、D-014・D-017。T-103）。Dopa.calendar。
// day は、その年の 4月1日を 0 とする通し番号（12月31日は 274）。日付は config.calendar に { month, day } で置き、通し番号はここで数える。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値と文はすべて config（calendar・events・periods・ambient・momentumKinds・singer.statRange）から読む。
//
// 何も起きなかった日の抽選（rollAmbient）で乱数を引く順（変えると、同じシードの年の進行が全部変わる。docs/api.md 1節）：
//   (1) その日に何か流れるか（chance(ambient.prob)） (2) 流れるなら、どれか（weighted：momentumKinds の weight と ambient.worldWeight）
//   (3) 勢い・人気の上下なら、歌手（pick）→ 動く幅（between） ／ 他局・世の中の動きなら、文（pick）
//   上限・下限で止まって数値が動かなかったときは、(3) まで引いたうえで何も流さない（宿題 H-008 (1)。T-110）
//   T-704（企画書16.4・16.7。docs/api.md 12.3。D-076 (2)）：声がけ会議のあと（opts.surge が true）だけ、(2) の重みに急上昇（surge）が入る
//   （(2) で引く数は同じ1回。重みの合計が変わるので選ばれるものが変わる）。急上昇なら (3) は 歌手（T-716 から weighted。前は pick。引く数は同じ1つ）→ 人気の幅（between）→ 勢いの幅（between）。
//   相場の決め直しは乱数を引かない

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const calendar = {};

  function cal() {
    return Dopa.config.calendar;
  }

  // ひな形の {name} などを埋める
  calendar.fill = function (template, vars) {
    return String(template).replace(/\{(\w+)\}/g, (all, key) => (vars && vars[key] !== undefined ? String(vars[key]) : all));
  };

  // 各月の 1日の通し番号（config.calendar.months の並び）
  calendar.monthStarts = function () {
    const out = [];
    let at = 0;
    for (const m of cal().months) {
      out.push(at);
      at += m.days;
    }
    return out;
  };

  // 12月31日（本番の日）の通し番号
  calendar.lastDay = function () {
    return cal().months.reduce((a, m) => a + m.days, 0) - 1;
  };

  // { month, day } → 通し番号（その月がなければ -1）
  calendar.dayIndex = function (date) {
    const months = cal().months;
    const starts = calendar.monthStarts();
    for (let i = 0; i < months.length; i += 1) if (months[i].month === date.month) return starts[i] + date.day - 1;
    return -1;
  };

  // 通し番号 → { month, dayOfMonth, monthIndex }
  calendar.dateOf = function (day) {
    const months = cal().months;
    const starts = calendar.monthStarts();
    let i = months.length - 1;
    while (i > 0 && starts[i] > day) i -= 1;
    return { month: months[i].month, dayOfMonth: day - starts[i] + 1, monthIndex: i };
  };

  // 「7月20日」の形
  calendar.dateLabel = function (day) {
    const t = calendar.dateOf(day);
    return calendar.fill(cal().labels.date, { m: t.month, d: t.dayOfMonth });
  };

  // 「11月 第4週」の形
  calendar.weekLabel = function (day) {
    const t = calendar.dateOf(day);
    return calendar.fill(cal().labels.week, { m: t.month, w: Math.ceil(t.dayOfMonth / cal().weekDays) });
  };

  // 本番の時刻（0時からの分）→「21:30」の形
  calendar.timeLabel = function (minutes) {
    const h = Math.floor(minutes / 60);
    return calendar.fill(cal().labels.time, { h, mm: String(minutes - h * 60).padStart(2, '0') });
  };

  // 予定のイベントの日（config.events の並び＝日付の順）：[{ key, label, day }]
  calendar.eventDays = function () {
    return Dopa.config.events.map((e) => ({ key: e.key, label: e.label, day: calendar.dayIndex(cal().eventDates[e.key]) }));
  };

  // その日の予定のイベントのキー（なければ null）
  calendar.eventOn = function (day) {
    const e = Dopa.config.events.find((x) => calendar.dayIndex(cal().eventDates[x.key]) === day);
    return e ? e.key : null;
  };

  // その日の日ごとの予定の履歴の文（なければ null）
  calendar.dailyNoteOn = function (day) {
    for (const n of cal().dailyNotes) if (calendar.dayIndex(n) === day) return n.text;
    return null;
  };

  // その日を進める進み方（D-014）：出場歌手の発表の日まで month、その翌日から 12月24日まで week、12月25日から day
  calendar.periodOf = function (day) {
    const starts = cal().periodStarts;
    if (day < calendar.dayIndex(starts.week)) return 'month';
    if (day < calendar.dayIndex(starts.day)) return 'week';
    return 'day';
  };

  // day から1歩進めたときの行き先（docs/api.md 4.2節）。歩みの進み方は、次の日（day + 1）の進み方。
  //   month：その月の終わりまで（出場歌手の発表の日を越えない） week：7日（日ごとが始まる前の日＝12月24日を越えない） day：1日
  // 途中でイベントが開いたら、そこで止まる（止めるのは呼んだ側）
  calendar.stepTarget = function (day) {
    const last = calendar.lastDay();
    const next = day + 1;
    const period = calendar.periodOf(next);
    let target = next;
    if (period === 'month') {
      const t = calendar.dateOf(next);
      const end = calendar.monthStarts()[t.monthIndex] + cal().months[t.monthIndex].days - 1;
      target = Math.min(end, calendar.dayIndex(cal().eventDates.announce));
    } else if (period === 'week') {
      target = Math.min(day + cal().weekDays, calendar.dayIndex(cal().periodStarts.day) - 1);
    }
    return { period, target: Math.min(Math.max(target, next), last) };
  };

  // 月の帯（docs/api.md 7節 months）：[{ month, label, state }]。state は 'done'・'now'・'later'
  calendar.monthsStrip = function (day) {
    const now = calendar.dateOf(day).monthIndex;
    return cal().months.map((m, i) => ({ month: m.month, label: m.label, state: i < now ? 'done' : i === now ? 'now' : 'later' }));
  };

  // 履歴の1行（docs/api.md 6節 feedItem、11.4）。大事さ（T-609。企画書15.4）は、行を作ったときに決めて変えない：
  //   major（主な話か）：opts.major があればそれ、なければ種類の既定（config.feedKinds）。予算が動いた行（delta が null でない）はいつも true
  //   alert（目立たせるか）：opts.alert があればそれ、なければ種類の既定。major が false の行はいつも false。
  //   予算が減っただけでは true にしない（自分で決めた支払いは目立たせない。D-085）
  calendar.feedItem = function (day, kind, text, delta, opts) {
    const base = Dopa.util.find(Dopa.config.feedKinds, kind);
    const o = Object.assign({ major: base.major, alert: base.alert }, opts);
    const d = delta === undefined || delta === null ? null : delta;
    const major = d !== null || o.major;
    return { day, dateLabel: calendar.dateLabel(day), kind, text, delta: d, major, alert: major && o.alert };
  };

  // 履歴（古い順に state に持つ）→ view の形（新しい順。各月の行のかたまりの上に月の見出し（kind 'month'）を入れる）。
  // 月の見出しは state に持たず、ここで作る（行のない月には見出しも出さない）。見出しの minorCount は、その月の小さな動き（major が false の行）の数
  // （企画書15.4「ほか○件」。T-609）
  calendar.feedView = function (feed) {
    const out = [];
    let lastMonth = null;
    let head = null;
    for (let i = feed.length - 1; i >= 0; i -= 1) {
      const item = feed[i];
      const t = calendar.dateOf(item.day);
      if (t.monthIndex !== lastMonth) {
        const m = cal().months[t.monthIndex];
        const first = calendar.monthStarts()[t.monthIndex];
        head = Object.assign(calendar.feedItem(first, 'month', m.label), { dateLabel: m.label, minorCount: 0 });
        out.push(head);
        lastMonth = t.monthIndex;
      }
      if (!item.major) head.minorCount += 1;
      out.push(Object.assign({}, item));
    }
    return out;
  };

  // 急上昇（企画書16.4「声がけしていない歌手が、年の途中で急に人気・勢いを上げることがある」・16.7。声がけした歌手にも起きる。T-704）：
  // k.deltas の数値を並びの順に上げ、相場をその場で決め直す（growth.feeNow。上がるだけ。声がけの約束の額・打診で決まったギャラは state の別の
  // 数なので動かない）。どの数値も上限で動かなければ何も流さない（相場も動かさない）。
  // 戻り：{ item, momentum: null, surge: { singerId, booked, moves: [{ singerId, kind, field, before, after }]（動いた数値だけ）, fee: { before, after } } }
  function rollSurge(rng, k, s, day, booked) {
    const amb = Dopa.config.ambient;
    const moves = [];
    for (const field of Object.keys(k.deltas)) {
      const range = Dopa.config.singer.statRange[field];
      const before = s[field];
      const after = Dopa.util.clamp(before + rng.between(k.deltas[field][0], k.deltas[field][1]), range[0], range[1]);
      s[field] = after;
      if (after !== before) moves.push({ singerId: s.id, kind: k.key, field, before, after });
    }
    if (!moves.length) return { item: null, momentum: null };
    const fee = { before: s.fee, after: Math.max(s.fee, Dopa.growth.feeNow(s)) };
    s.fee = fee.after;
    const parts = moves.map((m) => calendar.fill(amb.changeText, { field: amb.fieldLabels[m.field], before: m.before, after: m.after }));
    if (fee.after !== fee.before) parts.push(calendar.fill(k.feeText, fee));
    const changes = parts.join(Dopa.config.feedTexts.listSeparator) + (booked ? k.bookedText : '');
    return { item: calendar.feedItem(day, 'singer', calendar.fill(k.text, { name: s.name, changes }), null, { major: true }), momentum: null, surge: { singerId: s.id, booked, moves, fee } };
  }

  // 何も起きなかった日の抽選（docs/api.md 4.2節の (4)）。勢い・人気の上下（歌手の数値を動かす。D-017）か、他局・世の中の動き（数値は動かさない）。
  // singers は state の歌手の配列（ここで数値を書き換えるので、呼んだ側は複製した state を渡す）。
  // opts（省けばどれもなし。T-704）：surge … 急上昇も起きうるか（声がけ会議を閉じたあとか）、isBooked(id) … 今年声がけした歌手か（文だけに使う）、
  // isFollowed(id) … その歌手の勢い・人気の上下が主な話か（T-609。大事さだけに使う。急上昇はだれでも主な話）
  // 戻り：{ item: feedItem | null, momentum: { singerId, kind, field, before, after } | null, surge?: 下の rollSurge の戻り }
  calendar.rollAmbient = function (rng, singers, day, opts) {
    const config = Dopa.config;
    const amb = config.ambient;
    if (!rng.chance(amb.prob)) return { item: null, momentum: null };
    const kinds = config.momentumKinds.filter((k) => !k.afterBooking || (opts && opts.surge));
    const choices = kinds.map((k) => ({ key: k.key, weight: k.weight, kind: k })).concat([{ key: 'world', weight: amb.worldWeight, kind: null }]);
    const picked = rng.weighted(choices, (c) => c.weight);
    if (!picked.kind || !singers.length) {
      return { item: calendar.feedItem(day, 'world', rng.pick(amb.world)), momentum: null };
    }
    const k = picked.kind;
    // T-716（企画書16.8「『急上昇の予感』の札が付いた歌手は、本当に急上昇しやすい」）：急上昇の相手だけ、その札の条件に当てはまる歌手の重みを
    // k.likely 倍にして引く（引く数は pick と同じ1つ。起きる回数は変わらない）
    const s = k.deltas ? rng.weighted(singers, (x) => (Dopa.booking.hasLabel(x, k.key) ? k.likely : 1)) : rng.pick(singers);
    if (k.deltas) return rollSurge(rng, k, s, day, !!(opts && opts.isBooked && opts.isBooked(s.id)));
    const range = config.singer.statRange[k.field];
    const before = s[k.field];
    const after = Dopa.util.clamp(before + rng.between(k.delta[0], k.delta[1]), range[0], range[1]);
    // 上限・下限で止まって動かなかったとき（「勢い 99→99」）は、履歴の行も momentum も出さない（宿題 H-008 (1)）。
    // 乱数は動いたときと同じだけ引いたあとなので、乱数の順は変わらない
    if (after === before) return { item: null, momentum: null };
    s[k.field] = after;
    const text = calendar.fill(k.text, { name: s.name, field: amb.fieldLabels[k.field], before, after });
    return {
      item: calendar.feedItem(day, 'singer', text, null, { major: !!(opts && opts.isFollowed && opts.isFollowed(s.id)) }),
      momentum: { singerId: s.id, kind: k.key, field: k.field, before, after },
    };
  };

  Dopa.calendar = calendar;
})(typeof globalThis !== 'undefined' ? globalThis : this);
