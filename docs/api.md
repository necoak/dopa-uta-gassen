# ドパ歌 エンジンとUIの約束

持ち主：PM。`src/engine/`（dev-engine）と `src/ui/`（dev-ui）の境目の約束。版 **0.5**（`config.version`）の実装に合わせてある。

更新：2026-12-28（PM。M8 の T-815・T-817〜T-822 の合格を受けて、いまの実装に合わせた。D-127〜D-142。直したのは 2・3・3.1・7・8.1・9・9.5・13.3・13.5〜13.7・13.9・13.10。消えたもの：`Dopa.sim.policies`・`styles`・引数 `style`、`tools/sim.mjs` の `--plays`、`yearRow` の `rosterSize`・`rosterGenres`・`rosterStars`）

更新：2026-12-28（PM。H-084。**M8 でなくなった約束（予算・企画会議・声がけ・打診・曲順・ニュース・降板・育成スピン・縛りなど）を全部消し、いまの実装に合わせて書き直した**。節の番号は、`src/`・`tests/` の注が指しているので変えていない。前の版と、決まるまでのいきさつは git の履歴（2e13e76 まで）と `docs/decisions.md`）

読み方

- 5つの抽選（ガチャとルーレット）のことは 13節、ほかは 1〜12節。どちらもいまの実装のとおり。これから作る約束を先に書くときは「まだない」と印を付ける（いまは1つもない）
- 式・乱数を引く順・config の数の意味は、`src/engine/` の各ファイルと `config.js` の頭の注が正。ここには、画面とテストが頼る形だけを書く
- 数の値はすべて仮。バランスは T-815 から測れる（4000人で 5/7。I4・I7 が不合格）。T-816 で合わせる

## 1. 原則

- エンジンは**純粋な関数**。状態と操作を受け取り、新しい状態とイベントを返す。DOM、`localStorage`、`Date.now()`、`Math.random()` に触らない
- 乱数はシード付き。**同じシードと同じ操作の並びなら、必ず同じ結果になる**
- 乱数の流れは2つだけ：`state.rng`（本筋）と、シード・年・id から作る別の流れ（空気・裏番組・司会のくじ・企画の6つ・夏フェス1位・運のある能力・名前）。`view` と `actions` は本筋の乱数を引かず、`state` を書き換えない
- UIは**ゲームのルールを持たない**。状態とイベントを描くだけ。確率の計算や判定をUI側でやり直さない
- 状態は JSON にできる素の値だけ（関数・クラス・`undefined`・循環参照を入れない）
- 数値はすべて `src/engine/config.js`（`Dopa.config`）から読む
- **自動の進みのタイミング（何秒ごとに進めるか、止める・早送り）は UI が持つ。** エンジンは「1歩進める」操作（`advance`・`perform`）を受け取るだけで、時刻を知らない（D-014・D-015）

## 2. 名前空間

モジュールではなく、`globalThis.Dopa` に登録する普通のスクリプト（`docs/dev-plan.md` 8節）。読み込む順は `src/engine/order.json` → `src/ui/order.json`。

| 名前 | ファイル | 中身 |
| --- | --- | --- |
| `Dopa.config` | `config.js` | ゲームの数値と文（3.1節） |
| `Dopa.util` | `util.js` | `clamp`・`find`（`[{ key }]` の表から引く。なければ null）・`clone`・`round`・`sumOf` |
| `Dopa.rng` | `rng.js` | `create(seed)`・`toSeed`・`SEED_SPACE` |
| `Dopa.gacha` | `gacha.js` | 引く部品（13.10） |
| `Dopa.singers` | `singers.js` | 歌手の生成・名前・相性・格・ランク・珍しさ `rarityOf`・能力 `abilityOf`・合うか `fits`・`view` |
| `Dopa.calendar` | `calendar.js` | 暦・進み方・予定の日・月の帯・履歴の行・何も起きなかった日の抽選 |
| `Dopa.plan` | `plan.js` | 今年の空気・企画と司会の決まり（`rules`）・裏番組・別の乱数の流れ `streamOf` |
| `Dopa.lineup` | `lineup.js` | 8組のポジション・向き・1組ごとの上乗せ・約束・番組全体の項目・ポジションの見方 `positionViews` |
| `Dopa.trouble` | `trouble.js` | 軽いトラブル（履歴の行だけ） |
| `Dopa.show` | `show.js` | 本番・視聴率・他局・審査・見込み `forecastAvg`・時間の割合 `shares`（13.7）。`toriIndex`・`ootoriIndex` はいつも最後の2組 |
| `Dopa.result` | `result.js` | 結果の判定・次の目標・終わりの集計 |
| `Dopa.growth` | `growth.js` | 年をまたぐ育ち（引退・デビュー・数値の動き・相性） |
| `Dopa.draws` | `draws.js` | 5つの抽選（年の始めの材料・引く・引き直す・`view`） |
| `Dopa.engine` | `uta.js` | **入口**：`create`・`apply`・`view`・`actions`、`yearSeconds`（9.5節）、sim だけが使う `applyInPlace`・`simView`（3節） |
| `Dopa.save` | `save.js` | 保存の形（8節） |
| `Dopa.sim` | `sim.js` | 多数回の自動プレイ（9.5節・13.9） |
| `Dopa.ui` | `src/ui/` | 画面（9節） |

- 画面が呼んでよいのは `Dopa.engine`・`Dopa.save`・`Dopa.config`（言葉と秒数を読むだけ）と、見本の作り方での `Dopa.sim.decide`。ほかはエンジンの中の部品で、関数の名前と引数は dev-engine が変えてよい。画面が要る数と言葉は、すべて view に入れる
- **いまある例外は3つ**（どれも乱数を引かず、state を変えない言葉と比べ）：`Dopa.gacha.isAtLeast`（`screen-draw.js`。SR 以上の数）、`Dopa.plan.textOf`（`screen-draw.js`。企画の効き目の文）、`Dopa.lineup.positionViews`（`draw.js`。「ポジションの見方」のシート）。この3つの名前と引数は、変えるときに画面も直す。例外を増やさない
- 名前空間を足す・名前を変えるときは、dev-engine が報告に書き、PM がこの表を直す

## 3. エンジンの入口

```js
Dopa.engine.create(options) -> state
Dopa.engine.apply(state, action) -> { state, events }
Dopa.engine.view(state) -> view        // 画面が読むための、平らにした形
Dopa.engine.actions(state) -> [action] // いま出せる操作（UI はこれでボタンを出す）
```

- `apply` は渡された `state` を**書き換えない**。新しい `state` を返す
- `Dopa.engine.applyInPlace(state, action)` は `apply` の中身。**渡した `state` をそのまま書き換え、出せる操作かも確かめない**。写しを作らない分だけ速く、多数回の自動プレイ（`Dopa.sim`）だけが使う。画面は必ず `apply` を使う
- `Dopa.engine.simView(state)` は、遊び方の AI（`Dopa.sim.decide`）が歌手ガチャで見る数だけを返す：`{ missStreak, target, powers(), base() }`。値は view の同じ欄（`missStreak`・`target`・`lineup.rows[].power` の並び・`lineup.forecast.base`）とまったく同じ。`view` を丸ごと作らない分だけ速い。画面は使わない。**view に出ていない値を足さない**（`tests/engine/sim-view-t816.test.mjs` が見張る）
- 出せない操作を渡したら `{ state, events: [{ type: 'rejected', reason }] }` を返す（例外は投げない）。`actions()` が出した操作は、必ず断られない
- 受け付けるのは、`actions(state)` のどれかと `type` と引数がすべて同じ操作だけ。余分なキーが付いていても断らない。UI は `actions()` が出したオブジェクトをそのまま渡す
- **`actions()[0]` は、いつもいちばん先へ進む操作**。取り返せない選択（`retire`）と券を使う操作（`redraw`）は先頭にしない
- `create` が返すのは、1年目の **4月1日**（phase `year`、`day` 0、まだ1歩も進めていない）。イベントは返さない。タイトルの画面はエンジンの局面ではない

### create の options

| 名前 | 中身 |
| --- | --- |
| `seed` | 整数か文字列。UI は起動時に作る（`?seed=` があればそれ） |
| `mode` | いまは何を渡しても `'normal'`（D-011） |
| `longNames` | 真偽（省けば false）。1年目の顔ぶれの名前を、部品で作れるいちばん長いものにする（見た目の確認用）。名前は別の乱数の流れで引くので、**名前のほかの state は、付けないときと同じ** |

### 暦（day の数え方）

- `day` は、その年の 4月1日を 0 とする通し番号。12月31日は 274。結果（1月1日）は phase `result` で表し、`day` は 274 のまま
- config には `{ month, day }`（その月の何日）で置き、通し番号はエンジンが数える。通し番号を config に書かない
- 進み方（`period`）：`config.calendar.periodStarts`。11月20日まで `month`、12月24日まで `week`、12月25日から `day`

### 名前の約束（キー）

画面に出す言葉は、`config` のラベルから view に入れる。UI はキーで分岐し、ラベルを自分で持たない。

| もの | キー（並びもこの順） | config |
| --- | --- | --- |
| 組 | `shu` 朱組、`gin` 銀組 | `teams` |
| 届く世代 | `g10`〜`g70` | `generations` |
| ジャンル | `enka`・`kayo`・`y90`・`y00`・`y10`・`y20`・`now` | `genres` |
| 格 | 初出場・常連・大御所 | `tiers` |
| 珍しさ | `N`・`R`・`SR`・`SSR`（弱い順） | `gacha.rarities` |
| 予定のイベント | `plan`・`sponsor`・`host`・`cast`・`stage`・`show`。**phase の名前と同じ** | `events` |
| 履歴の種類 | `month`・`world`・`singer`・`event`・`trouble` | `feedKinds` |
| 本番の出来 | 5段階（失敗〜伝説の名演 `legend`） | `grades` |
| 最終評価 | `S`・`A`・`B`・`C`・`D` | `finalRanks` |
| 続投の判定 | `continue`・`warned`・`fired` | `verdicts` |
| 終わり方 | `fired` 更迭、`retired` 勇退 | `endings` |

トラブルの中身：軽いものだけ（`config.trouble.kinds.light`）。名前・文は架空（企画書10節）。

### 3.1 config のキー

くわしい意味は `config.js` の各節の頭の注。ここは一覧だけ。

| キー | 中身 |
| --- | --- |
| `version`・`storage{key, stateVersion}`・`modes` | 版の表示、保存のキーと state の形の版（いま 2）、モード |
| `teams`・`generations`・`tiers`・`genres`・`periods`・`events`・`feedKinds`・`outlooks`・`grades`・`finalRanks`・`verdicts`・`verdictNotes`・`endings` | キーとラベルの表（上） |
| `singer`・`growth`・`names`・`cast{perTeam}` | 歌手の生成（名物歌手は `singer.stars`、`rarity` と能力つき）、年をまたぐ育ち（`farewell.keep` はその珍しさの残りの下限）、名前の部品、組ごとの出場の数（4。計8組） |
| **`gacha`** | 券・抽選の並び・珍しさの重さ・ルーレットの幅・天井・力・向き・ポジション・能力・評価の境目 `grades`・スポンサー・演出・特別ゲストと、抽選の文（13.3）。`gacha.grades`（歌手の行の評価）と、一番上の `grades`（本番の出来）は別のもの |
| **`plan`** | 今年の空気 `airs`・企画 `themes`・司会 `hosts`・上乗せ `bonus`・方針の文 `policyTexts`（13.3） |
| `momentumKinds`・`ambient`・`trouble`・`calendar`・`yearView`・`feedTexts` | 年の進行の裏で起きるもの、暦、履歴の文。`ambient.singerWeight{cast, other}` は、勢い・人気の上下で今年の8組を選びやすくする重み（D-115） |
| `show` | 本番の式の数。`base.start` は土台、`shortfall.strength` と `rivals` の `drain` は 0（区切りA で止めた。D-110）、`singer.popularityPer`・`buzzPer` も 0 |
| `producer` | 目標の始まりと上がり方、更迭・勇退の条件、評価の境目 |
| `rating{decimals}`・`sound{tunes}`・`notice{phases}`・`timing`・`sim` | 丸めの桁、ジャンルごとの曲の数、知らせだけの画面、画面の秒数（9.5節）、sim の歯止めと、測るときの演出の秒数 `sim.drawSeconds`（9.5節） |

`tests/engine/config.test.js` が、`version`・`timing` などの値を固定している。変えるときは一緒に直す。

### 3.2 state の内部

UI は state を直接読まない（view を読む）。形の正は `src/engine/uta.js`・`draws.js`・`show.js`・`result.js`・`growth.js` の頭の注。

| キー | 中身 |
| --- | --- |
| `v`・`game`・`seed`・`rng`・`mode` | 形の版（`config.storage.stateVersion`）、`'uta'`、シード、本筋の乱数の状態、モード |
| `year`・`target`・`missStreak`・`tickets` | 何年目、今年の目標、続けて届かなかった年数、引き直し券（通算） |
| `singers`・`relations`・`nextSingerId`・`farewellHints`・`farewells` | 顔ぶれ（約50人）、相性、次の id、引退のうわさが立っている id、引退した歌手 |
| `history`・`lastPlan`・`ending`・`finished` | 年ごとの結果、去年の企画 `{ theme } \| null`、終わり方 `{ reason } \| null`、終わったか |
| `phase`・`day`・`done`・`event`・`counts`・`feed` | 局面、日、閉じたイベント、開いているイベント、秒数の材料、履歴（古い順） |
| `air`・`gacha`・`choices`・`guest`・`cast` | 今年の空気と、抽選（13.4） |
| `order`・`show`・`judged` | 曲順（本番に入るとき `cast` の並びから作る）、本番の記録、結果の判定 |

歌手：`{ id, name, genre, appearances, popularity, skill, buzz, stability, reach, star, ability, face }`。**珍しさは持たない**（出場回数と名物歌手の表から `rarityOf` が決める）。

## 4. 局面（phase）

| phase | 中身 | 次 |
| --- | --- | --- |
| `year`（4月1日） | 年の始め。**保存はここだけ** | `plan` |
| `plan` → `sponsor` → `host` → `cast` → `stage` | 5つの抽選（13.1）。`year` に戻らず直に続く | `year` |
| `year`（10月10日〜） | 自動で流れる年の進行 | `show` |
| `show` | 本番。1組ずつ自動で進む | `result` |
| `result` | 結果。続投・あと1年・更迭 | `year`（次の年）か `ending` |
| `ending` | 終わりの結果カード | （`finish` のあと、画面がタイトルに戻す） |

`nextYear` のときに起きること（`growth.js`。順は頭の注）：今年歌った8組の出場回数＋1 → 数値の動き → 引退（うわさの立っていた歌手） → 相性 → デビュー（出場回数 0・珍しさ N） → 次の年の引退のうわさ。そのあと、今年の空気・企画の6つ・夏フェス1位を決める。券と天井の数えは残る。

### 4.1 進め方とタップの数

- 引き直さなければ、**1年は11タップ**（5つの抽選 × 「引く」「次へ」の2回 ＋ 「次の年へ」1回）。引き直しは1回につき1タップ。これより増やさない
- 自動で進むのは、4月1日の1歩、10月〜大晦日、本番の8組、本番の全員のあと（11.3 の `notice`）。止める・早送り（×3）は画面だけの操作で、エンジンには届かない。**早送りは抽選に効かせない**（D-121）
- 演出は自分で終わる。画面を押すと、残りを飛ばして結果になる（飛ばしても結果は同じ）
- 「勇退する」「はじめから」は2回押し

### 4.2 年の進行（`advance`）の決まり

- 4月1日の1歩：今年の空気と裏番組の行を履歴に入れ、最初の抽選の日へ飛ぶ。抽選のあいだの日のできごとは引かない（4月〜10月10日の年の進行は出ない）
- 10月10日からの1歩は、進み方で決まる：`month` はその月の終わりまで（11月20日を越えない）、`week` は7日（12月24日を越えない）、`day` は1日
- 1日ごとに順に：(1) 日ごとの予定の行、11月20日に出場者の発表の行、(2) 大晦日なら `show` を開いて止まる、(3) 軽いトラブル、(4) 何もなければ、勢い・人気の上下か世の中の動き
- 履歴は1年ぶんを state に持つ。view には新しい順に渡し、月の見出しを入れる

### 4.3 勝手に起きるもの

どれも履歴の行だけで、画面は開かず、8組も券も変わらない。

- **軽いトラブル**：今年の8組のだれか。週刊誌の報道だけ、話題性が上がることがある（`momentum` は出さない）
- **勢い・人気の上下**：顔ぶれのだれか（今年の8組が選ばれやすい）。動いたら `momentum`。上限・下限で動かなければ、行もイベントも出さない（乱数は同じだけ引く）
- **他局・世の中の動き**：数値は動かさない

### 4.4 予算とケチ進行

M8 でなくなった（git の履歴）。

## 5. 操作（action）

| 操作 | 出るとき | すること |
| --- | --- | --- |
| `advance` | `year` | 1歩進める（4.2節） |
| `draw`・`redraw`（`at`） | 5つの抽選 | 引く・引き直す（13.2） |
| `proceed` | 抽選の `done`、本番の全員のあと | 次の局面へ |
| `perform` | `show`、まだ歌っていない組があるとき | 次の1組が歌う |
| `nextYear` | `result`、更迭でないとき | 次の年の4月1日へ |
| `retire` | `result`、`canRetire` の年だけ。2番目 | 勇退して `ending` |
| `toEnding` | `result`、更迭のとき。これだけ | `ending` |
| `finish` | `ending`、1回だけ | そのあと `actions()` は空 |

## 6. イベント（events）

`apply` が返す配列。並びは起きた順。画面は、これと新しい view だけで演出を作る。

| type | 中身 | いつ |
| --- | --- | --- |
| `advanced` | `from`・`to`・`period` | `advance` |
| `momentum` | `singerId`・`kind`・`field`・`before`・`after` | 勢い・人気の上下 |
| `fed` | `items: [feedItem]` | 履歴に行が入った |
| `eventOpened` | `key`・`day`・`random`（いつも false）・`detail`（いつも null） | 抽選・本番が開いた |
| `eventClosed` | `key`・`next`・`summary`・`delta`（いつも 0） | 抽選・本番を閉じた。すぐあとに `fed` |
| `drawn`・`ticketsChanged` | 13.5 | 引いた・券が動いた |
| `showStarted` | `slots`・`extras: [{ kind, id }]` | 本番に入った（`eventOpened` のあと） |
| `performed` | `index`・`singerId`・`team`・`grade`・`score`・`scores`・`ratingBefore`・`ratingAfter`・`avgAfter`・`curve`（足した分）・`closeBonus`・`boost`・`luck: { won, value } \| null` | 1組が歌った。`luck` は運のある能力の歌手だけ |
| `showEnded` | `scores`・`winner`（`shu`・`gin`・`draw`）・`decidedAtLast`・`avgRating`・`rivalAvg` | 最後の組のあと |
| `yearJudged` | `avgRating`・`target`・`met`・`rivalTop`・`rivalDiff`・`rank`・`verdict`・`canRetire` | 本番を閉じたとき（`fed` のあと。届いていれば続けて `ticketsChanged`） |
| `yearStarted` | `year`・`target`・`farewell: [singerId]`・`air` | `nextYear`。画面はここで保存する |
| `debuted` | `singerIds` | デビューがあった年だけ |
| `gameOver` | `reason`・`years`・`bestRating` | `retire`・`toEnding` |
| `finished` | なし | `finish` |
| `rejected` | `reason` | 出せない操作 |

`feedItem` は 11.4。

## 7. view（画面が読む形）

いつもある（どの phase でも）：

| キー | 中身 |
| --- | --- |
| `phase`・`version`（`config.version`。いま `'0.5'`）・`mode`・`modeLabel` | |
| `year`・`target`・`missStreak`・`tickets` | 何年目、目標、続けて届かなかった年数、引き直し券の枚数 |
| `teams`・`generations` | `[{ key, label }]` |
| `singers` | 顔ぶれ全員（人気の高い順）。下の `singer` |
| `policy` | 今年の方針 `{ theme \| null, host: { id, name } \| null, target, line }`。`theme` は `{ id, name, big, text, favors, air, repeat }`。`line` は「企画｜司会｜目標」の1行 |
| `air` | 今年の空気 `{ key, label, text, rival: { key, label, text } }`。`rival` は目玉の裏番組（静かな年は key が null） |
| `planHistory` | 去年までの企画 `[{ year, themeId, name, big, avg }]` |
| `date`・`period`・`daysLeft`・`months` | `{ day, month, dayOfMonth, label, weekLabel }`、進み方、大晦日まで、月の帯 |
| `next` | 次の予定 `{ key, label, day, dateLabel, daysUntil } \| null` |
| `hot` | 勢いのある歌手の id（高い順） |
| `feed` | 履歴（新しい順、月の見出し入り。11.4） |
| `notice` | 知らせだけの画面なら `{ only: true, holdSec }`、ほかは null（11.3） |

その phase だけ（ほかでは null）：`steps`・`draw`・`oddsTable`（5つの抽選）、`wheel`・`tiles`・`pool`・`lineup`（13.6）、`show`・`result`・`ending`（下）。

**`singer`**：`id`・`name`・`genre`・`genreLabel`・`genreShort`・`genreCard`・`tier`・`tierLabel`・`appearances`・`popularity`・`skill`・`buzz`・`stability`・`ranks`（数値ごとの字）・`rank`（ひと目のランク）・`reach`・`reachLabel`・`relations`・`farewellHint`（引退のうわさ）・`cast`・`team`・`tune`（曲の番号）・`blurb`（ひとこと）・`themeFit`（今年の企画に合うか）・`star`（名物歌手か）・**`rarity`**・**`ability`**（`{ key, label, text } \| null`。N は null）・`face`（顔の番号）。

**`show`**

| キー | 中身 |
| --- | --- |
| `index`・`total`・`done` | 歌った組の数、組の数、全員のあとか |
| `slots` | `[{ singerId, team, time, timeLabel, grade, gradeLabel, score, boost }]`。歌う前は `grade`・`score` が null。`boost` はその組の時間に足す上乗せ（歌う前は期待値、歌ったあとは本当の数） |
| `scores`・`winner`・`winnerLabel` | 組の得点、勝ち組（全員のあとだけ） |
| `curve`・`rating`・`avg`・`rivals` | 分ごとの視聴率 `[{ minute, us, r1, r2, r3 }]`、いまの数字、ここまでの平均（歌う前は null）、他局 |
| `extraItems`・`extras` | 番組全体に効いたもの `[{ kind, text, value }]` と、その文だけの配列 |
| `toriIndex`・`ootoriIndex` | いつも最後の2組 |

`extraItems[].kind`：`air` 空気に合う企画、`repeat` 去年と同じ（いまは 0 で出ない）、`theme` 企画、`host`・`hostAll` 司会、`roll` 司会のくじ、`stage` 演出・特別ゲスト、`ability` 能力、`promise` 約束を守れなかった、`ura` 裏番組（いまは 0 で出ない）。知らない kind も文だけは出せる形にする。

**`result`**：`avgRating`・`target`・`met`・`rivals`・`rivalTop`・`rivalDiff`・`rank`・`winner`・`winnerLabel`・`scores`・`decidedAtLast`・`verdict`・`verdictLabel`・`verdictNote`・`missStreak`・`canRetire`・`nextTarget`・`extras`・`extraItems`・**`tickets`** `{ gained, now }`（目標に届いてふえた枚数と、いまの枚数）。

**`ending`**：`reason`・`reasonLabel`・`years`・`bestRating`・`rivalWins`・`legendCount`・`teamRecord`。

丸めて見せる桁は `config.rating.decimals`（画面は `ui.fmt` を使う）。

## 8. 保存

キーは `dopautagassen.v1`（`config.storage.key`）。中身は1つの JSON。

```js
{ format: 2, best: Best | null, run: Run | null }

Best = { years, bestRating, rivalWins, legendCount, mode }   // 最高記録
Run  = 年の始めの state の写し                                // D-004（年の始めにだけ保存）

Dopa.save.toBest(state) -> Best | null            // ending のときだけ
Dopa.save.mergeBest(prev, best) -> Best           // 項目ごとに大きいほうを残す
Dopa.save.newBest(prev, best) -> { years, rating } // 8.2節
Dopa.save.toRun(state) -> Run | null              // 年の始めのときだけ
Dopa.save.resume(run) -> state | null             // 読めなければ null（例外を投げない）
Dopa.save.serialize({ best, run }) -> string
Dopa.save.parse(string) -> { best, run, broken }  // 壊れていても例外を投げない
```

- `parse`：`null`・`undefined`（まだ何もない）は、両方 null で `broken: false`。空文字・JSON でない・`format` が 2 でないものは、両方 null で `broken: true`。片方だけ読めなければ、読めたほうを返して `broken: true`
- `serialize` のキーは `format`・`best`・`run` の3つだけ。`best` は `Best` のキーだけに絞る。読めない形は null にする
- 音と振動の設定は別のキー `dopautagassen.v1.prefs` に `{ sound, vibe }`（画面だけのもの。`Dopa.save` は関わらない）

### 8.1 続きからと保存の時点

- **年の始め**とは：`game` が `'uta'`、`v` が `config.storage.stateVersion`、phase `year`、`day` 0、`done` が空、`event` が null、`finished` が false、`ending` が null の8つがそろった state。`create` のすぐあとと `nextYear` のあとだけ
- `resume` が見ること：年の始めの8条件 → state の 32 キーが全部あり、種類が合う（`save.js` の `RUN_SHAPE`。`create` がキーを足したら一緒に直す）→ 入れ子の形（`counts`、歌手の id がエンジンの作る形（`singers.idOf`。番号は1から `nextSingerId` の手前まで）で重ならない、歌手のジャンルが `config.genres` にある、`farewells` が `{ id（同じ形）, name（文字列）, year（数）}` の並び、`tickets`・`pity` が0以上の整数、企画の6つが別々の企画、抽選がまだ始まっていない、空気、去年の企画）→ 写しで `view` と最初の `advance` が例外を出さない。1つでも外れたら null。**返す state の乱数は進めない**
- 見ていないもの：歌手の数値などの、数の範囲
- `stateVersion` は 2（M8）。形か意味を変えたら上げる。版が違う続きは読まず、最高記録は残る。`tickets` と `gacha.pity` は続きに入る
- 年の途中で閉じると、その年の4月1日から続く（券も年の始めの枚数に戻る。塞ぐかは未決＝D-108 (5)）。同じ選び方なら同じ結果になる

**画面（`src/ui/storage.js`・`app.js`・`screen-title.js`）**

- 書く時点は3つ：新しいゲームを作ったとき（`ui.startGame`）、`yearStarted` のあと、`gameOver` のとき（最高記録を合わせ、続きを消す）。`finish` では書かない
- `ui.store`（どれも例外を投げない）：`load`・`loadBest`・`loadRun`（`resume` した **state** を返す）・`saveRun(run)`・`clearRun`・`saveEnd(best)`・`enabled`・`disable`、設定の `loadPrefs`・`savePrefs`・`applyPrefs`・`togglePref(name)`
- `?seed=`・`?screen=`・`?preset=`・`?selftest` では、本物の保存を読み書きしない
- タイトル：続きがあれば主ボタンは「続きから」、その上に「はじめから」（2回押し。続きが消える）。読めない続きは黙って出さない（D-050 (8)）
- **壊れたプレイの守り**：遊んでいるプレイ（`ui.app.live`）で、保存してよい起動のとき、エンジンが例外を投げたら続きを消してタイトルに戻す（`ui.abandon`）。操作が断られた（`rejected`）ときはタイトルに戻すが、続きは消さない。それ以外の起動では例外をそのまま出す

### 8.2 最高記録の更新の知らせ

- `newBest(prev, best)`：`years`・`rating` が、それぞれ前より大きいか（同じなら false）。`best` が読めなければ両方 false、`prev` が読めず `best` が読めれば両方 true（初めて遊んだときも「更新」と出る）
- 画面は `gameOver` のときに、保存を書く**前に**前の最高記録を読み、`ui.app.record`（`ui.recordNews` の戻り `{ state, prev, years, rating }`）に置く。画面で数を比べない

## 9. 画面の約束（tools/shot.mjs と e2e と品質ゲートが読む）

| 約束 | 中身 |
| --- | --- |
| `Dopa.ui.listScreens()` | 撮れる画面の名前の配列 |
| `Dopa.ui.listPresets()` | 見本の配列（`{ screen, preset }`）。`?screen=X&preset=名前` で開ける |
| `Dopa.ui.registerSelfTest(名前, fn, { screen })` | 自己テストの登録口（`src/ui/testapi.js`。本番の1枚にも入る）。`fn(ctx)` は `true` / `false` / 文字列（不合格の理由）/ `{ ok, detail }` を返す。Promise でもよい |
| `Dopa.ui.runSelfTest()` | 登録された項目を走らせる（`src/ui/selftest*.js`。検査用の `dist/index.test.html` にだけ入る） |
| `<html data-ready="1">` | 起動が終わったら立てる。失敗したら `data-ready="error"` と `data-error` |
| `<html data-selftest="running" / "pass" / "fail">` | `?selftest` のとき。項目が0件でも `fail` |
| `<pre id="selftest-result">` | 自己テストの結果の JSON（`{ screen, viewport: { width, height }, passed, failed, results: [{ name, ok, detail }] }`） |
| `#app[data-screen="名前"]` | いま出ている画面 |
| `#app[data-screen-unknown="値"]` | 知らない `?screen=` が来たとき |

### 画面の作りの形

UI の中の約束。くわしくは `src/ui/app.js` の頭の注が正で、dev-ui が名前を変えたら報告に書く。

- **登録**：`ui.defineScreen(名前, { render(root, ctx), presets, open?(seed), leave?() })`。画面の名前は phase と同じ（`title` だけは phase がない）。`leave` でタイマーと音を止める
- **見本**：`presets: { 見本名: function (seed) { … return true } }`。`ui.app.state` を見本の state にして true を返す。作り方の道具は `ui.drive`・`ui.findSeed`・`ui.at`・`ui.openAt`・`ui.presetAt`・`ui.drawFrozen`。**遊んでいる道では使わない**（`tests/static/screens-cover.test.js` が見張る）。`ui.drive` の決め方は `Dopa.sim.decide(state, 'none')`（引き直さない）
- **見本は静止画**：開くたびに同じ見た目。自動の進みは止め、演出の途中は決まった形で止める
- **操作**：`ui.findAction(type, key?, value?)`（`actions()` のオブジェクトを返す）→ `ui.run(action)`（`ui.act` → `ui.route`）。主ボタンの行は `ui.primaryRow`
- **状態**：`ui.newGame`・`ui.startGame`・`ui.resumeGame`・`ui.abandon`・`ui.onNewGame(fn)`（画面の中だけの選択を捨てる）、`ui.app` `{ state, events, screen, seed, live, abandoned, record }`
- **自動の進み**：`ui.pace`（止める・早送り。年の進行と本番が同じ状態を使う）、`ui.yearRun`・`ui.showRun`（いまの様子を自己テストが読む）、`ui.newYearNotice`（引退とデビューの知らせ。次の4月1日に出し、最初の1歩で消える）
- **描く道具**：`ui.el`・`ui.fmt`・`ui.phrases`・`ui.words`（文を切れのよい所で折る）、`ui.fitName`・`ui.fitNames`・`ui.nameLines`（長い名前）、`ui.singerFace`・`ui.singerTag`・`ui.singerSheet`・`ui.singerInfo`（歌手の印とシート）、`ui.airStrip`・`ui.policyBox`・`ui.policyLine`・`ui.showEffects`・`ui.effectChip`（空気・方針・効き目）、`ui.draw`（抽選の部品：札・ひと言・券の帯・円・一覧・評価・結論・シート・演出・カットイン・二度押しの守り。`src/ui/draw.js` の頭の注）
- ファイル：画面 `src/ui/screen-<名前>.js`、見た目 `src/styles/<名前>.css`、自己テスト `src/ui/selftest-<名前>.js`。どれも `order.json` に足す

### 画面の高さ（T-820・D-136）

iPhone の「ホーム画面に追加」では、ページが上下の帯の下まで広がる。高さは、帯を除いた分を使う。

- **CSS**：`var(--view-h)`（帯を除いた高さ）と、html に付くクラス `h-le-600`・`h-le-700`・`h-le-740`・`h-le-820`（その高さ以下）・`h-ge-700`（以上）。書き方は `:where(.h-le-600) .xx { … }`
- **JS**：`ui.viewBox()` → `{ top, bottom, height }`（帯を除いた範囲）。`ui.fitView()` がクラスを付けかえる。境目を足すときは `app.js` の `LOW`・`TALL` に足す
- **書かない**：`100vh`・`100dvh`（`src/styles/base.css` の `--view-h` の定義だけが例外）、`@media (…-height)`、`matchMedia` の高さ、画面のコードでの `innerHeight`（`ui.viewBox` の中だけ）、`viewport-fit=cover`。`tests/static/viewport-height.test.js` が見張る
- **撮る**：`tools/shot.mjs` の大きさは `幅x高さ+上+下` で帯つきになる。`--insets 上,下` は、帯の付いていない大きさ全部に帯を付ける（画像の名前にも `+上+下`）。既定は `390x844`・`360x640`・`402x758`・`402x874+116+34`。`tests/e2e/support.mjs` の `SHORT_SCREENS` の画面は `360x560` も撮る

### 画面と見本（版 0.5）

「（なし）」は見本なしの `?screen=` の形。全部で10画面・62見本。

| 画面 | 見本 |
| --- | --- |
| `title` | `returning` 最高記録あり、`resume` 続きあり、`sounds` 試聴、`howto` 遊び方、`series-link` 入口へのリンクが出る、`moved` 引っ越しの案内が出る（T-823。見本は場所の見分けを上書きする） |
| `plan` | `ready` 引く前、`done` 引いたあと、`first` 1年目のはじめて、`spinning` 回っている途中、`ssr` SSR に止まった |
| `sponsor` | `ready`、`done`、`spinning`、`gain` SSR に止まり、券がいちばんふえた、`miss` N に止まった、`broke` 引き直せない |
| `host` | `ready`、`done` 能力のある人、`none` 能力のない N の人、`spinning` 光が一覧の上を走っている、`ssr` カットイン |
| `cast` | `ready`、`done`、`broke` 券を使い切った、`sheet` 出る確率、`how` ポジションの見方、`spinning` 半分まで決まった、`ssr` カットイン、`long` いちばん長い名前、`gain` 能力で券がふえた、`promise` 約束が足りない、`again` 1行の引き直しの途中、`redone` 1行を引き直したあと、`reach` 目標に届く見込み、`down` 引き直して見込みが下がった |
| `stage` | `ready`、`done` ゲストが来た、`none` 来ない年、`broke` 券を使い切った、`spinning` 2つ目まで開いた、`again` ゲストだけの引き直しの途中 |
| `year` | `october`、`week`、`daily` 12月28日、`full` 年表の全文、`fast` 早送り、`flash` 本番の知らせ、`newyear` 引退とデビュー、`air` 2年目 |
| `show` | `mid` 6組目のあと、`ootori` 接戦の大トリ前、`done` 全員のあと、`grade` 出来のリールの途中、`luck` 運の能力が当たった、`legend` 伝説の名演 |
| `result` | `warned`、`fired`、`ticket` 券がふえた、`retire` 勇退を選べる |
| `ending` | `retired` 勇退、`record` 最高記録の更新 |

一覧の正は `Dopa.ui.listPresets()`。大きさの既定は上の「撮る」のとおりで、390×664（iPhone の Safari）と 320×568 も見る。

**抽選の画面の形**（企画書17.9）：引く前から、引いたあとと同じ一覧を同じ場所・同じ高さで出す。引く前の行と外れた行は薄い色（`.dim`）、当たった行だけ元の色（`.hit`）。◎○△ の記号は使わず、言葉で書く（自己テストが見張る）。

### 演出・音・振動

- **演出は結果を変えない**：操作は押した瞬間に1回だけエンジンに出し、演出は見せるのを遅らせるだけ。止まる所・開く順の中身は、イベントと view の値から決める。端末の乱数を使わない
- **演出のあいだは、まだ開いていないものを DOM にも書かない**：名前・顔・珍しさ・ひと言・見込み・約束・天井の残り・券のふえた分・使ったあとの枚数（`redraw.after`）・引き直せない理由。`luck` は view に引く前から付いているので、止まる・開くまで出さない
- 主ボタンは、演出のあいだ「止める」（ルーレット）・「全部開く」・「すぐ見る」（1つだけの引き直し）になる。画面のどこを押しても終わる
- 見本・自己テスト・動きを減らす設定・裏に回っているときは、抽選の演出を飛ばしてすぐ結果を出す（`ui.draw.play.can()`）
- 音は Web Audio でその場で作る（ファイル・外部の URL を使わない）。`AudioContext` は最初のタップのあとだけ作る。鳴らさなかった理由は `off` → `unsupported` → `still` → `locked` の順で1つ
- **二度押しの守り**（D-122）：抽選の画面と知らせの画面は、出てすぐのタップを受けない

主ボタンを止める演出（`ui.motion.log` の `name` と、画面の根の `data-fx`）：

| 名前 | 長さ | いつ | 音 |
| --- | --- | --- | --- |
| `draw:plan`・`draw:sponsor` | 3650ms（回る 3400 ＋ 止まってから 250） | 引く・引き直す | 区切りを越えるたびに `tick`、止まった音は下 |
| `draw:host` | 1900ms（光が走る 1800 ＋ 100）。SSR はカットインが足されて 3500ms | 引く・引き直す | 光の行が変わるたびに `tick`、止まった音は下 |
| `draw:cast`（8組） | 4560ms（SSR なし）〜19760ms（全部 SSR）。始め 300 ＋ 1組ごと 420（光る 200 ＋ 開いてから 220。大トリだけ光るのが 700）＋ 終わり 400。SSR は1組ごとに ＋1900 | 引く | 1組が光るたびに `tick`、開いた音は下 |
| `draw:stage`（3つ） | 2760ms（SSR なし）〜8460ms（全部 SSR）。形は8組と同じで、ゲストだけ光るのが 1000 | 引く | 同じ |
| `draw:cast`・`draw:stage`（1つだけ） | 450ms。SSR は 2350ms | 引き直す | 開いた音は下 |
| `flash:event` | `config.timing.eventFlash` | 年の進行で大晦日の本番が開く | `event` |
| `reel:grade` | `config.timing.gradeSpin`（`perform` の待ちの中） | 本番の1組ごと | 曲 → `tick` → `stop` → 失敗 `miss`／普通 `stop`／好演 `win`／名演 `cheer`／伝説 `jackpot` |

止まった・開いた音：N は `stop`、R は `stop`＋`win`、SR は `stop`＋`fanfare`、SSR は `stop`＋`jackpot`（カットインといっしょに鳴る）。**カットインは SSR だけ**。

抽選の演出の長さは画面だけの数（`src/ui/draw.js`・`screen-draw.js`）。変えたら `config.sim.drawSeconds`（9.5節）も直すので、dev-ui は報告に新しい長さを書く。合っていないと `tests/engine/draw-seconds-t816.test.mjs`（長さの数）か `tests/flow/draw-seconds-places.test.js`（長さを足す所）が落ちる。ブラウザで本当の長さと照らす道具は `docs/qa/draw-seconds.tpl.js`（回し方は頭の注）。

主ボタンを止めない飾り：結果の評価の印と数え上げ（届けば `fanfare`、ほかは `low`）、終わりのカード（勇退 `fanfare`、更迭 `low`、最高記録の更新 `jackpot`）、本番の始めの効き目の札（司会のくじが当たれば `jackpot`、外れは `miss`、くじがなければ `event`）、本番の全員のあとの `fanfare`。

入口（qa の道具 `docs/qa/*.tpl.js` と e2e が頼る。**名前を変えるときは PM に上げる**）：

- `ui.motion`：`reduced()`・`ms(key)`・`live(on)`（見本でも本物の秒数で動かす。確かめ用）・`active()`・`begin`・`end`・`log` `[{ name, key, ms, reduced, fast, startedAt, endedAt, skipped }]`
- `ui.reel`：`create`・`spin`・`stop`・`cancel`・`spinning`・`freeze`（本番の出来のリール）
- `ui.sound`：`on`・`set`・`unlock`・`created`・`names`・`cue(name, opts)`・`stopAll`・`log` `[{ name, at, played, why }]`。`ui.music`：`compose`・`play`・`stop`・`playing`（ジャンル7つ × `config.sound.tunes` 曲）
- `ui.vibe`：`on`・`set`・`supported`・`patterns`・`buzz`・`tick`・`log`
- `ui.notice`：11.3

### 画面側の目印（自己テストが読む）

| 目印 | 中身 |
| --- | --- |
| `data-primary` | その画面でふつうに進む主ボタン（企画書 V1） |
| `data-confirm` | 2回押しのボタン（取り返せない選択）。いちばん下の行に置かない |
| `data-nowrap` | 1行で見せる文字。折れたら不合格 |
| `data-name` | 名前。`"clip"` は末尾を「…」で省いてよい小さな枠、`"fit"` は字の幅を詰めて全部見せる |
| `data-sname`・`data-sid` | 歌手の名前だけの要素・歌手の印。値は歌手の id |
| `data-clip` | 中身を切る枠。中の物が縦に全部入っているかも見る |
| `data-allow-overflow` / `data-allow-scroll` | はみ出し／縦に1画面の検査から外す（意図したものだけ） |
| `data-stage`（抽選の画面の根） | `ready`・`playing`・`done` |
| `data-draw`・`data-pull`・`data-next`・`data-stop` | 引く・押せば引ける円・次へ・演出を終わらせるボタン |
| `data-redraw` | 引き直すボタン。値は、全体なら `all`、1つなら場所の番号 |
| `data-tickets`・`data-use`・`data-gain`・`data-why`・`data-first` | 下の帯の券の枚数（1画面に1つ）、「1枚使う 12→11」、ふえた知らせ、引き直せない理由、1年目のひとこと |
| `data-rarity`・`data-luck`・`data-cut` | 珍しさの印、ひと言（値は珍しさ）、カットイン |
| `data-option`・`data-pool`・`data-rest`・`data-tile`・`data-at`・`data-cast` | ルーレットの行、司会・演出・ゲストの一覧の行（値は id）、残りの一覧、決まった札、場所の番号、歌手の行 |
| `data-grade`・`data-fit`・`data-power` | 歌手の行の評価（`best`・`good`・`normal`・`weak`）、向き（0・1・2）、上乗せ。`data-grade` は本番の出来にも使う |
| `data-goal`・`data-forecast`・`data-mean`・`data-delta` | 結論（`reach`・`left`）、見込みの行、演出の平均を足した見込みか、引き直す前との差（`up`・`down`・`same`） |
| `data-count`・`data-promise`・`data-pity` | 珍しさごとの数、約束、天井の残り |
| `data-how`・`data-how-grade`・`data-how-position`・`data-odds`・`data-odds-group`・`data-sheet` | 「ポジションの見方」「出る確率」のボタンと中身。`data-sheet` は `odds`・`how` |
| `data-step`・`data-state` | 現在地の帯の段と、その状態（`done`・`now`・`next`） |
| `data-gained` | 結果の画面の、ふえた券の枚数 |
| `data-reel`・`data-fx`・`data-sound`・`data-vibe`・`data-notice` | リールの状態、演出の名前、音・振動の切りかえ、知らせの待ち |
| CSS の `--tap-min`・`--fs-min` | タップする場所の最小（44px）と、文字の最小（12px） |

### URL の引数

| 引数 | 中身 |
| --- | --- |
| `?screen=名前`・`?preset=名前` | その画面・その見本を直接開く |
| `?seed=N` | 乱数のシードを固定する（このとき保存しない） |
| `?selftest` | 画面内の自己テストを走らせる |
| `?name=long` | 歌手の名前を、いちばん長い見本にする（`create` の `longNames`）。e2e の基準画像には使わない |

## 9.5 バランス検証の入口

```js
Dopa.sim.plays = ['none', 'spend', 'save']    // 券の使い方（13.9）。これが遊び方の全部
Dopa.sim.decide(state, play) -> action        // actions(state) の1つ。乱数を引かない
Dopa.sim.playRun({ seed, mode, policy }) -> RunSummary          // policy が上の play
Dopa.sim.many({ n, mode, policy, seedFrom }) -> [RunSummary]
Dopa.sim.stats(rows) -> { … }

RunSummary = { seed, mode, policy, years, ended: 'fired' | 'cap', tickets, yearRows: [yearRow] }
yearRow = { year, decidedAtLast, avgRating, target, met, rivalTop, rivalDiff, rank, seconds, canRetire,
            taps, redraws, pulled, promise, tickets,
            air, theme, host, themeAir, themeRepeat, hostRoll, rival }
```

- 知らない遊び方の名前は `none` と同じ。sim は勇退しない（`canRetire` の年も続ける）。`cap` は `config.sim.yearCap` で打ち切った印
- `yearRow` の抽選の項目

| 項目 | 中身 |
| --- | --- |
| `taps` | その年に押す回数：抽選と、結果の1回。引き直さなければ 11 |
| `redraws` | 引き直した回数 |
| `pulled` | くじごとの、出た珍しさの数 `{ plan, sponsor, host, singer, stage, guest }`。それぞれ `[N, R, SR, SSR]`。引き直しで出た分も入る |
| `promise` | 約束を守れたか。約束のない年は null |
| `tickets` | 年の終わりの券。目標の達成でもらった分も足したあと |
| `seconds` | 下の「秒数の数え方」 |

- `stats` の項目。**測っていない値は入れない**（0 で埋めると、測っていないのに合格と出る）
  - 不変条件に使う：`survive5Rate`・`decidedAtLastRate`・`yearSecondsMax`・`firedFastRate`・`ticketsBadRate`
  - 人数・年：`n`・`years`・`unfinished`・`yearsMean`・`yearsDist`・`byYear` `[{ year, years, metRate, avgRatingMean, targetMean }]`
  - 券と引き直し：`ticketsOutRate`（0枚）・`ticketsOverRate`（余りすぎ）・`ticketsMean`・`redrawYearRate`・`redrawsMean`・`tapsMean`・`tapsMax`・`promiseKeptRate`・`pulledRates`
  - 数字：`metRate`・`avgRatingMean`・`firstYearRatingMean`・`yearSecondsMean`・`rivalWinRate`・`rankDist`・`rivalTopMean`・`rivalTopSd`・`rivalTopMin`・`rivalTopMax`・`retireYearRate`・`retireRunRate`
  - `margin`：おもな値の、95%の揺れの幅
- `config.sim`：`yearCap`・`yearStepCap`（歯止め）、`surviveYears`（I4 の5年）、`ticketsOver`（I7 の「余りすぎ」の枚数）、`drawSeconds`（下）

### 秒数の数え方（企画書 I5）

`yearRow.seconds` ＝ `Dopa.engine.yearSeconds(state)` ＋ 抽選の演出の秒。考える時間は入れない。

- `yearSeconds` ＝ 年の進行の歩みの数 × `timing.month`・`week`・`day` ＋ 開いたイベントの数 × `eventFlash` ＋ `showOpen` ＋ 組の数 × `perform` ＋ `result` ＋ 知らせだけの画面 × `noticeHold`。材料は `state.counts`。**抽選の演出は入っていない**
- 抽選の演出は `config.sim.drawSeconds` から足す（引き直しも1回ごとに数える）。`{ wheel 企画・スポンサーの1回, host 司会の1回, one 1つだけの引き直し, set{ cast, stage } まとめて引くときの共通の分, many まとめて引くときの1つごとの分 }`。`host`・`one`・`many` は珍しさの順（N・R・SR・SSR）の4つ
- **測るためだけの数で、画面は読まない**（9節の長さを写したもの）。いまの画面の長さと合っている（T-816 の回614-1）。1年は平均 約79〜83秒（遊び方による）、最長 約101秒（`node tools/sim.mjs` の4000人。回すのに約75秒）

### tools/sim.mjs の出力の約束（D-007）

- 不変条件ごとに、判定は「合格」「不合格」「未測定」の3つ。「未測定」にしてよいのは `Dopa.sim.playRun` がないときだけ。値が欠けて測れないものは「不合格」
- 最後の行は `結果: 合格数/全体 合格`（未測定があれば `（未測定 n：…）` を足す）。終了コード：0 全部合格／1 不合格あり／2 道具の失敗／3 未測定あり
- 番号は企画書12節の I1〜I7 と同じ。目標の数は `GOALS` で、`tests/engine/sim-goals.test.mjs` が12節の表と照らす
- 不合格があれば、最後の行の前に「不合格の理由:」を出す。3つの遊び方を並べた参考の表は、合否に数えない
- 人数は遊び方ごとに 4000 が既定で、合否は 4000 で見る。値合わせの途中は `--n 1000` でよい（揺れは2倍。D-135 (2)）。少ない人数のときは注意の行が出る
- いまの結果は 5/7（I4・I7 が不合格）。どちらも本物の測りで、道具のまちがいではない（D-135 (3)）。T-816 で合わせる

| 引数 | 中身 |
| --- | --- |
| `--n N`・`--quick` | 遊び方ごとの人数。`--quick` は 300 |
| `--only I1,I3` | その不変条件の行だけ出す（測るのは全部で、最後の行も全部で数える） |
| `--set 場所=値` | config の値を、この回だけ差し替える（ソースは変えない）。何回でも書ける。場所は点でつなぎ、配列は番号か `key`・`id` で指す（例 `--set gacha.tickets.win=2`）。値は JSON。場所がない・値の種類がちがうときは終了コード 2 |
| `--workers N` | 並べて回す数（既定は CPU の数、4まで）。結果は数によらず同じ |

## 10. 変えるとき

この約束を変えるときは、PM の承認が要る（`CLAUDE.md`）。足すだけなら PM が書く。消す・意味を変えるときは、PO がシニアPMに相談して決める（`docs/dev-plan.md` 6節）。変えたら、この文書と `docs/decisions.md` の両方を直してから、エンジンとUIの担当に伝える。

- `src/`・`tests/` の注が節の番号で指しているので、**番号は使い回さない・詰めない**。節がなくなったら、番号だけを残す
- 2026-12-28 の書き直しは、実装に合わせて、なくなった約束を消したもの。約束の意味は変えていない（M8 で変えると決めたのは D-106〜D-110）。同じ日の2回目の直し（版 0.5）も、D-127〜D-142 で決めて実装し、検証に合格したものを写しただけ

## 11. 歌手の見せ方・知らせ・履歴

11.1・11.5・11.6 は M8 でなくなったか、ほかの節に移した。

### 11.2 歌手の見せ方と企画に合うか

- `genreShort`（ジャンルの1字）・`rank`・`blurb`（乱数を引かない。同じ歌手・同じ数値なら同じ文）・`themeFit`（今年の企画の相手 `who` に当てはまるか。企画が決まる前は false）
- `view.policy.line` は、画面にそのまま出す1行

### 11.3 知らせだけの画面

- `view.notice`：押せるのが「次へ」だけで、止めなくてよい画面なら `{ only: true, holdSec }`。いまは**本番の全員のあと**だけ（`config.notice.phases`）。`holdSec` は `config.timing.noticeHold`
- 画面（`ui.notice`）：触らずに `holdSec` 秒か、画面を押せば進む。出てすぐのタップは受けない

### 11.4 履歴の大事さ（D-085）

```js
feedItem = { day, dateLabel, kind, text, delta, major, alert }   // delta はいつも null（金額の動きはなくなった）
// view.feed の月の見出し（kind 'month'）だけ minorCount も持つ
```

- `major`（主な話か）と `alert`（目立たせるか）は、行を作ったときに決めて変えない。既定は `config.feedKinds`：`month`・`event`・`trouble` が主な話、`trouble` だけ目立たせる
- 既定と違うもの：今年の8組の勢い・人気の上下は主な話、日ごとの予定の行（リハーサルなど）は小さな動き
- `minorCount`：その月の小さな動きの数（画面の「ほか○件」）

### 11.7 名物歌手

- `config.singer.stars`：最初の顔ぶれに必ず入る名物歌手（名前・ジャンル・出場回数・数値・届く世代・珍しさ・能力・顔・ひとこと）。シードごとに数値だけ少し揺れる
- 顔は `face { hair, hairColor, eyes, mouth, extra }` の番号（部品の数は `config.singer.faceParts`）。画面がドット絵を描く

## 12. 毎年ちがう企画

12.1〜12.9・12.11・12.12（声がけ制と出演交渉）は M8 でなくなった。

### 12.10 今年の空気と企画の決まり

- 今年の空気は、8年で1回ずつ回る（同じ空気は2年続かない）。シードと年だけで決まる
- 企画・司会・演出・特別ゲストの効き目は、どれも `rules` の並びで書く（13.3）。式の側は決まりの種類だけを見て、id で分けない
- 番組全体への上乗せは、見せた数がそのまま効く。空気に合う企画は `config.plan.bonus.air`、去年と同じ企画は `bonus.repeat`（いまは 0）
- 裏番組：`view.air.rival`。名前だけ出し、効き目（`drain`）は止めてある（D-110）

## 13. 5つの抽選（ガチャとルーレット。企画書17.7〜17.9。D-106〜D-142）

実装：`src/engine/draws.js`（引く・引き直す・view）、`gacha.js`（くじ）、`lineup.js`（8組の上乗せ）、`plan.js`（決まり）。数は `config.gacha` と `config.plan`。

### 13.1 局面（phase）

`year`（4月1日）→ `plan` → `sponsor` → `host` → `cast` → `stage` → `year`（10月10日〜）

- 抽選のあいだは `year` に戻らない。日付は `calendar.eventDates` の日へ飛び、飛ばした日のできごとは引かない。1つ閉じるごとに、年表へ1行
- どれも同じ2段：`ready`（引く前）→ `done`（引いたあと）。**`done` のまま何度でも引き直せる**。`proceed` を押すまで次へ進まない
- 8組の並びが、そのまま歌う順。朱組と銀組は交互

### 13.2 操作（`actions` が返すもの）

| 操作 | 出るとき | すること |
| --- | --- | --- |
| `draw` | `ready`（これだけ） | 1回引く。`cast` は8組、`stage` は演出2つとゲスト。券は使わない |
| `proceed` | `done`。**先頭** | 次へ |
| `redraw` | `done` で、券が足り、出せるものが残っているとき。`proceed` のあと | 券を使って引き直す。`cast` は `at`（0〜7）の1組、`stage` は `at`（0・1 演出、2 特別ゲスト）の1つ、ほかは `at` なしで全体 |

- 使う券は1枚。**スポンサーだけ、もらった券を返す分も入れて「1 ＋ もらった券」**
- 直前と同じものは出ない。演出は、もう1つの演出とも重ならない。**歌手は、その年に一度出た人は出ない**
- 8連は SR 以上が1組もなければ、大トリだけを SR 以上で引き直してから見せる（券は使わない）
- 天井：SR 以上が出ない歌手の引き直しが続いたら、`pity.times` 回目は必ず SR 以上。年をまたいで数える
- 候補の尽きた珍しさは残りに割りふる。確定の珍しさ以上がだれも残っていなければ、1つ下の珍しさに下げる
- 能力「段取り上手」の歌手が出ると、券がふえる。その歌手を引き直しても、ふえた券は返さない

### 13.3 config

**`config.gacha`**

| キー | 中身 |
| --- | --- |
| `tickets` | `{ start, win }`：1年目の初めの枚数、目標に届いた年にふえる枚数 |
| `steps` | 抽選と本番の並び `[{ key, label }]`（6つ） |
| `rarities` | `['N','R','SR','SSR']`（弱い順。下の配列はこの順） |
| `odds` | `{ host, singer, stage, guest }`：珍しさの重さ |
| `wheel`・`wheelSize` | ルーレットの幅（珍しさごと。企画とスポンサーで同じ表）、企画の数（6） |
| `pity` | `{ times, floor }`。`floor` は8連の「1組確定」にも使う |
| `power`・`fit` | 珍しさごとの力（%ポイント）、向きの倍率（0 合わない・1 どちらでもない・2 合う の順） |
| `grades` | 歌手の行の評価 `[{ key, label, under }]`（よい順。`best` 最高・`good` いい・`normal` ふつう・`weak` 弱い）。決め方は 13.6 |
| `pickup` | 夏フェス1位 `{ floor, weight, power }` |
| `positions` | 8つ `{ key, label, note, text, weight, good, bad }`。歌う順 |
| `abilities` | 8つ `{ key, label, text, effect }`。`effect` は `add`＋`at`・`luck`・`fit`・`all`・`tickets`。`luckStream` は運のくじの流れの名前 |
| `sponsors` | `{ id, name, rarity, tickets, promise: { who, need } \| null }` |
| `promise` | `{ weight, broken }`：約束の相手の出やすさ、守れなかったときの上乗せ（マイナス） |
| `stages`・`guests` | `{ id, name, rarity, text, rules }`。来ない年は id `nobody`（`none: true`） |
| `marksMax`・`texts` | 行の印の数の上限、抽選の画面の文 `{ sponsor, marks, fits, why, luck, groups, notes }`。`fits` は向きの言葉 `['合わない', null, '合う']`（null は書かない）、`luck` は珍しさごとのひと言（キーは `N`〜`SSR`） |

**`config.plan`**：`airs`（空気と、合う企画 `themes`）、`themes` `{ id, name, rarity, big, text, who, rules }`、`hosts` `{ id, rarity, name, short, job, ability, face, color, text, rules }`（12人。`name` は肩書きつき）、`bonus`、`policyTexts`、`offer.stream`（別の乱数の流れの名前）。

**`rules` の種類**：`power`（力の倍率）・`act`（その組に足す）・`all`（番組全体）・`without`（その珍しさがいなければ番組全体）・`roll`（本番の始めのくじ）・`close`（接戦の倍率）・`lure`（出やすさ）・`rate`（珍しさの重さ）・`sure`（場所の確定）・`sureStage`（演出の確定）。`rating`・`gens` は、口だけあって表では使っていない。

文の `{…}` は `rules` の値から埋まる（数を2か所に書かない）。歌手の珍しさは、名物歌手は表で固定、ほかは出場回数から（0回 N、1回から R、大御所で SR）。

### 13.4 state

```
tickets: 0,                                   // 通算
gacha:   { stage: 'ready'|'done', pity, wheel: [企画の id ×6], festId, seen: [歌手の id] },
choices: { theme, sponsor, host, stage: [id, id] },   // 決まる前は、どれも null
guest:   id | null,                           // 来ない年は 'nobody'
cast:    [{ id, team }],                      // 並びが歌う順。決まる前は []
```

- `pity` は「SR 以上が出ていない引き直しの、続いた回数」。年をまたいで続く。`wheel`・`festId`・`seen` は年ごとに決め直す
- `wheel` は、今年の空気に合う企画を先に入れ、残りをくじで埋めて混ぜたもの

### 13.5 イベント

- **`drawn`** `{ what, again, at, items: [{ at, id, rarity }], tickets: { before, after } }`：引いた結果。`again` は引き直しか。`at` は1つだけの引き直しの場所（ほかは null）。**`tickets.after` は、使った（返した）あと・ふえる前の枚数**。画面はこれだけを見て回す（止まる場所はもう決まっている）
- **`ticketsChanged`** `{ before, after, why, singerIds }`：券がふえた。`why` は `sponsor`・`ability`・`win`。`singerIds` は、`ability` のときの歌手の id（ほかは空の配列）。`drawn`（`win` は `yearJudged`）のすぐあと。0枚なら出ない

### 13.6 view

どれも5つの抽選のあいだだけ（ほかの phase では null）。

| キー | いつ | 中身 |
| --- | --- | --- |
| `steps` | 5つとも | `[{ key, label, state: 'done'\|'now'\|'next' }]`（6つ） |
| `draw` | 5つとも | `{ what, stage, redraw: { can, cost, after, why } }`。`cost` は使う券（スポンサーは返す分も）。`after` は使ったあとの枚数（`drawn.tickets.after` と同じ。ふえる前）で、引き直せないときは null。`why` は、`done` で引き直せない理由の文か null |
| `wheel` | `plan`・`sponsor` | `{ options: [{ id, name, text, rarity, chance, airFits, tickets, promise: { label, need } \| null, hit, luck }] }`。企画は6つ、スポンサーは全部。`ready` でも `done` でも**同じ並びで全部**。`chance` は %（合計100）で、引いたあとも最初の数のまま。`hit` は当たった1つだけ true |
| `tiles` | `host`・`stage` | 決まったものだけ `[{ at, kind: 'host'\|'stage'\|'guest', id, name, text, rarity, none, luck }]`。司会は `job`・`ability`・`face`・`color` も（`name` は短い名前）。`ready` は空 |
| `pool` | `host`・`stage` | 引く前から並べる候補の一覧。下 |
| `lineup` | `cast`・`stage` | 下 |
| `oddsTable` | 5つとも | 「出る確率」のシート。下 |

**`luck`**（ひと言。`大当たり！` など）は `wheel.options[]`・`tiles[]`・`pool[].items[]`・`lineup.rows[]` にある。珍しさだけで決まり、`config.gacha.texts.luck` のまま。**ルーレットと `pool` では、引く前から全部の行に付いている**ので、画面は止まった行・開いた札だけに出す。

**`pool`** ＝ `[{ key, label, rates: [{ rarity, chance }], items: [{ id, name, text, rarity, none, job, ability, face, color, hit, luck }] }]`

- `host` は1組、`stage` は2組（`stage` と `guest`）。`items` は候補の全部で、強い順（SSR → N。同じ珍しさは config の並び）。`name` は短い名前。`job`・`ability`・`face`・`color` は司会だけ（ほかは null）
- `rates` も SSR → N の順。引く前も後も**はじめの %**（企画の確定は入る）
- 引いたあとに変わるのは `hit`（いま引いてある中にあるか）だけ
- `oddsTable` との違い：`oddsTable` は**いまの** %（引いたものを除いた分）で、`rates` は N → SSR の順、`hit` はない（D-131 (2)）

**`lineup`** ＝ `{ rows, forecast, rarities, promise: { label, need, now } | null, pityLeft, pickupId }`

- `rows`：8行 `{ at, key, label, note, good, bad, singerId, rarity, fit: 0|1|2, fitLabel, fitWhy, ability, power, grade: { key, label }, marks, isNew, luck }`。`ready` では歌手の欄が null（`marks` は空、`isNew` は false）で、ポジションの欄だけ出る
- `power` は**ガチャの上乗せだけ**（その1組の時間に足す %ポイント。運のある能力は平均）
- `fitLabel` は「合う」「合わない」か null（どちらでもない）。`fitWhy` は合わないときの理由の言葉（「初出場」「演歌」など。ほかは null）
- `marks` は言葉の配列（夏フェス・約束・企画に合う・初出場。`marksMax` まで）。`pityLeft` は、あと何回の引き直しのうちに必ず SR 以上が出るか
- `rarities`：いまの8組の、珍しさごとの数 `[{ rarity, count }]`（SSR → N の順。引く前は全部 0）
- `forecast`：平均視聴率の見込み。8組が決まる前は `target` のほか null。届く割合は出さない

| `forecast` の項目 | 中身 |
| --- | --- |
| `base` | いま決まっているものだけの見込み |
| `stageMean` | まだ引いていない演出2つとゲストの、平均の分。引いたあとは null |
| `average` | `base` ＋ `stageMean`。画面に出すのはこれ |
| `target` | 今年の目標 |
| `left` | `average` が目標まであと何 %ポイントか。届く見込みなら 0 |
| `reach` | `average` が目標に届くか |

**評価 `grade` の決め方**（企画書17.9 (6)）

- その行を引き直したとき、**いまより力が上の人が出る確率**を出し、`config.gacha.grades` の上から見て、`under` より小さいはじめの段にする（終わりの段は残り全部）
- くじは、本物の引き直しと同じ重さ（企画の出やすさ、約束、夏フェス）。ただし**場所の確定と天井は入れない**（D-138）。**今年もう出た人も数える**（D-142）。だから、1組を引き直しても、ほかの行の評価は変わらない
- 力 ＝ `power` ＋ 番組全体に効く能力（引く手あまた）を、その1組の時間に直した分（全体の値 ÷ その組の時間の割合 `show.shares`。D-141）。約束を守れるか・企画「全員が主役」の番組全体の分は入れない
- 同じ年・同じ場所なら、力が上の人の評価が下になることはない
- **演出を引いたあと（`stage` の `done`）は、演出の分で `power` が変わり、評価も変わりうる。`stage` の画面では評価を出さない**。出すのは `cast` の行だけ

**`oddsTable`** ＝ `{ groups: [{ key, label, rates: [{ rarity, chance }] | null, items }], abilities: [{ key, label, text }], notes: [文] }`

- `items` は候補の全部 `[{ id, name, text, rarity, chance }]`。並びは config のまま（司会は強い順、演出とゲストは弱い順）。`chance` はルーレットだけ数で、ほかは null。**歌手の `items` は空**
- `rates` は珍しさごとの**いまの** %（企画・スポンサー・天井・引いた人を除いた分が入る）。ルーレットは null
- `stage` は `groups` が2つ（`stage` と `guest`）、`abilities` は歌手だけ

### 13.7 本番へのつなぎ

本番の式（`src/engine/show.js`）は変えない（`tests/engine/` の T-802a の固定値のテストが見張る）。外から足す口は2つ：

- **1組ごと**：`show.actBoost(state, forecast) → (singer, i, n) => %ポイント`。中身は `lineup.boost`（珍しさの力 × 企画の倍率 × 向き × ポジションの重さ ＋ 能力 ＋ 夏フェス ＋ 司会・演出・ゲスト）。世代の取りこぼしの係数を掛けたあとに足す
- **番組全体**：`show.programItems(state, forecast) → [{ kind, value, inside?, gens?, … }]`。空気・約束・全体に効く決まりを、1つずつ項目にする

`forecast` が true なら、運で決まるものは期待値。本番の前の view は、いつも期待値だけを見せ、どちらだったかを出さない。

`show.shares(n)` は、`n` 組のときの1組ごとの時間の割合（歌う順。合計 1）。1組の時間に足す %ポイントに掛けると、平均視聴率に足す分になる。`show.forecastAvg(state)` が、いま決まっているものだけの見込み（view の `forecast.base`）。

- 運のある能力は、本筋の乱数を進めない別の流れ（シード・年・歌手の id）で決まる。だれと出ても、何番目に歌っても同じ。当たり外れは `performed.luck`
- 司会のくじ（`roll`）は、その年の始めに決まっている。本番に入ったときの `extraItems` で分かる
- 企画「接戦」は、いまある接戦ボーナスの倍率（`plan.times(state, 'close')`）
- 止めてあるもの（式は残す。戻すかは T-816）：世代の取りこぼし（`shortfall.strength` 0）、裏番組の効き目（`drain` 0。D-110）、歌手の人気・話題の傾き（`popularityPer`・`buzzPer` 0）。強すぎる分は `show.base.start` を下げてそろえた

### 13.8 保存

8.1節。年の途中で閉じると、券もその年の始めの枚数に戻る。

### 13.9 遊び方の測り（`Dopa.sim.plays`）

- `none` 引き直さない（画面の見本もこれ）
- `spend` 歌手ガチャで、券のあるだけすぐ使う
- `save` 去年届かなかった年だけ、歌手ガチャで、見込みが目標に届くまで使う

`spend`・`save` が引き直すのは、上乗せ（`lineup.rows[].power`）のいちばん小さい1組から。歌手のほかの抽選では引き直さない。決めるときに見るのは view に出ている数だけ（速さのため `Dopa.engine.simView` で読む。3節）で、`save` の「見込みが目標に届く」は `lineup.forecast.base`（演出の平均を足す前）で見る。評価 `grade` は使わない。

不変条件（I1〜I7）は、この3つの遊び方で測る。`node tools/sim.mjs` が3つとも回し、参考の表に並べる（9.5節）。

### 13.10 引く部品（`Dopa.gacha`。`src/engine/gacha.js`）

どれも純粋な関数。渡された `rng`（`Dopa.rng.create`）だけを進め、config・候補・`opts` を書き換えない。候補は `{ id, rarity }` を持つもの、`kind` は `config.gacha.odds` のキー（`host`・`singer`・`stage`・`guest`）。

`opts`（どれも省ける）：`floor` この珍しさ以上だけ／`times` 珍しさごとの倍率（例 `{ SSR: 4 }`）／`weightOf(候補)` 同じ珍しさの中での出やすさ（1 が普通、0 は出ない）／`not` 出さない id の配列

| 関数 | 返すもの・すること |
| --- | --- |
| `isAtLeast(rarity, floor)` | その珍しさが `floor` 以上か。`floor` がない・知らないキーは N と同じ |
| `percents(weights)` | 画面に出す %。整数で合計は必ず100（重さが全部0なら全部0） |
| `rates(kind, list, opts)` | 珍しさごとの**いまの重さ**（`rarities` の順。% ではない）。候補のない珍しさは 0。`floor` 以上がだれも残っていなければ、出せるまで `floor` を1つずつ下げる。出る確率のシートは `percents(rates(…))` |
| `chances(kind, list, opts)` | `draw` で1つ引いたときの、候補1つずつの確率 `[{ item, p }]`。出るものだけで、`p` の合計は 1。出せるものがなければ空。乱数を引かない |
| `draw(rng, kind, list, opts)` | 1つ引く（珍しさのくじ → その中から1つ）。出せるものがなければ、乱数を引かずに null |
| `drawSet(rng, kind, list, floors, opts, sureAt)` | まとめて引く。`floors` の長さが引く数で、中身は1つずつの確定（null なら決まりなし）。同じものは出ない。`sureAt` を渡すと、`pity.floor` 以上が1つもないとき、その番号だけを確定で引き直す |
| `pityLeft(count)` | あと何回の引き直しのうちに必ず出るか（1 なら次で必ず）。`count` は state の `gacha.pity` |
| `pityFloor(count, floor)` | 次の引き直しの `floor`。天井と、渡した `floor` の強いほう |
| `redraw(rng, kind, list, opts, count)` | 天井つきの引き直し → `{ item, pity }`（`pity` は次の `count`）。引けなければ `item` は null で、数えない。**直前のもの・同じ年に出た人を除くのは呼ぶ側**（`opts.not`） |
| `wheelRates(options, not)` | ルーレットの幅（`options` と同じ並び。`not` の id は 0）。画面の `chance` は `percents(wheelRates(options))`（`not` は渡さない。13.6） |
| `wheelPick(rng, options, not)` | ルーレットの1つを引く。出せるものがなければ、乱数を引かずに null |
