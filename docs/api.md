# ドパ歌 エンジンとUIの約束

持ち主：PM（変えるときは PM の承認が要る。`CLAUDE.md`）。

更新：2026-12-13（回44。T-117 の実装（`src/engine/show.js`・`config.js`・`sim.js`、`tools/sim.mjs`）に合わせて書き足した：2節に `Dopa.show` の行と T-117 の部品 `rivalYear`・`rivalAt`・`coverage`・`shortfallFactor`、3.1節に `show.shortfall`・`show.rivalYear`、7節に取りこぼしの係数がかかる数・かからない数、9.5節に stats の参考の4つ（`rivalTopMean`・`rivalTopSd`・`rivalTopMin`・`rivalTopMax`）と `tools/sim.mjs` の出力の変わったところ。どれも足しただけで、意味を変えた約束はない。`Dopa.show` の T-108 の分の細部は T-119（宿題 H-013 の (2)））

更新：2026-12-13（宿題 H-005：T-101〜T-103 の実装に追いついていなかった約束を書き足した。2節にエンジンの中の名前空間 `Dopa.singers`・`Dopa.calendar`・`Dopa.money` と `Dopa.uta.yearSeconds`、3節に「config のキー」の列と 3.1節「config のキー（表のほか）」（日付は `{ month, day }`、`periodStarts.week` は config に残す）と相性の種類、6節 `eventClosed.next` の `result` と `show` を閉じたときの並び、7節 `next.daysUntil`（エンジンへは T-104 で足す）・`singer.ranks`・`period`・`budget.lines` の符号、9.5節の秒数の材料 `state.counts`。どれも名前と形を書き足しただけで、意味を変えた約束はない）

更新：2026-12-13（M1 の計画。企画書 0.2（D-010〜D-018）に合わせて、3節〜9.5節を書き直した。季節のスピン・12月のトラブル・1組1タップの本番・8画面（D-005）の約束は消し、年の進行（月日の自動進行）とイベントの画面の約束にした。どれも M1 の実装の前で、`Dopa.uta` はまだない。2026-12-12 の版（M0 の T-002、回16）の中身は git の履歴にある。T-100 の差し戻しの直しで、歌手の格を `tier`（config は `tiers`）にし、`swapTeam` のイベントを `teamsSwapped` だけにし、出場歌手の発表の前の降板の扱いを足し、P-06〜P-08 を D-019〜D-021 に合わせた）

**いまの `src/` は、まだテンプレートの見本のゲーム（能力3つ・10スピン）です。** 見本のゲームが従っている約束は、いちばん下の「付録：見本のゲームの約束」に残しました。3節〜8節と 9.5節のドパ歌の約束は、M1（エンジン。仮の名前空間 `Dopa.uta`、D-009）と M2（画面）で実装し、M2 の最初の差し替えの回で付録を消します。

「**暫定**」と書いたところは、M1（エンジン）・M2（画面）・M3（保存）で担当が値や形を詰めるところです（一覧は `docs/decisions.md` の「M1 で決めること」と「未決事項と現案」）。暫定の中身を変えるときも、足すだけなら PM が書き、消す・意味を変えるときは 10節の手順によります。**数値・確率・名前は、見本（`docs/mock/screen-flow.html`）も企画書も仮**です。この文書は形（キー、操作、イベント、view の項目）を決め、数値は `src/engine/config.js` に置きます。

## 1. 原則

- エンジンは**純粋な関数**。状態と操作を受け取り、新しい状態とイベントを返す。DOM、`localStorage`、`Date.now()`、`Math.random()` に触らない
- 乱数はシード付き。**同じシードと同じ操作の並びなら、必ず同じ結果になる**
- UIは**ゲームのルールを持たない**。状態とイベントを描くだけ。確率の計算や判定をUI側でやり直さない
- 状態は JSON にできる素の値だけ（関数・クラス・`undefined`・循環参照を入れない）
- 数値はすべて `src/engine/config.js`（`Dopa.config`）から読む
- **月日の自動進行のタイミング（何秒ごとに進めるか、止める・早送り）は UI が持つ。** エンジンは「1歩進める」操作（`advance`）を受け取るだけで、時刻を知らない（D-014）。本番の自動進行も同じ（`perform`。D-015）

## 2. 名前空間

モジュールではなく、`globalThis.Dopa` に登録する普通のスクリプト（`docs/dev-plan.md` 8節）。読み込む順は `src/engine/order.json` → `src/ui/order.json`。

| 名前 | 中身 | 持ち主 |
| --- | --- | --- |
| `Dopa.config` | ゲームの数値 | dev-engine |
| `Dopa.util` | 共通の小道具（ランク、丸め、深いコピー） | dev-engine |
| `Dopa.rng` | シード付き乱数 | dev-engine |
| `Dopa.slot` | スロットの役の抽選 | dev-engine |
| `Dopa.engine` | 状態と操作 | dev-engine |
| `Dopa.save` | 保存の形（文字列にする／読む） | dev-engine |
| `Dopa.sim` | 多数回の自動プレイと、2つのプロデューサーの AI（`?sim` と `tools/sim.mjs` が使う） | dev-engine |
| `Dopa.ui` | 画面 | dev-ui |

エンジンの中で名前空間を足す（例：歌手の名前の抽選を `Dopa.names` に分ける）ときは、dev-engine が報告に書き、PM がこの表に行を足す。

**M1 のあいだだけ使う仮の名前空間（D-009）**

| 名前 | 中身 | 持ち主 | いつまで |
| --- | --- | --- | --- |
| `Dopa.uta` | ドパ歌のエンジン（3節の入口4つ。`create`・`apply`・`view`・`actions`）と、1年の秒数 `yearSeconds(state)`（9.5節「秒数の数え方」。T-103） | dev-engine | M1 のあいだ。M2 の最初の画面タスク（差し替えの回）で `Dopa.engine` に入れ替え、`Dopa.uta` は消す（`yearSeconds` も入口と一緒に移る） |

- M1 のあいだ `Dopa.engine` は見本のゲームのエンジンのまま（見本の UI が動き続け、画面のゲートが赤くならないように）。3節〜8節の約束は、M1 では `Dopa.uta` が従う

**ドパ歌のエンジンの中の名前空間（T-102・T-103 で足した。`Dopa.uta` が使う部品）**

| 名前 | ファイル | 中身 | 持ち主 | 差し替えの回のあと |
| --- | --- | --- | --- | --- |
| `Dopa.singers` | `singers.js`（T-102） | 歌手の生成（顔ぶれ `createRoster`・名前 `drawName`・相性 `makeRelations`）、出場回数から格 `tierOf`、数値からランク `rankOf`、`reachLabel`、7節の `singer` の形にする `view` | dev-engine | 残る（`Dopa.uta` から `Dopa.engine` に入れ替わるのは入口だけで、部品の名前空間はそのまま） |
| `Dopa.calendar` | `calendar.js`（T-103） | 暦（通し番号の day と `{ month, day }` の行き来 `dayIndex`・`dateOf`、日付の文 `dateLabel`・`weekLabel`）、進み方 `periodOf`、1歩の行き先 `stepTarget`、予定のイベントの日 `eventOn`、月の帯、履歴の行と view の形 `feedItem`・`feedView`、何も起きなかった日の抽選 `rollAmbient` | dev-engine | 残る |
| `Dopa.money` | `money.js`（T-103） | 予算の合計・使ったお金・残りの計算（4.4節の式）、予算会議のスロット `spinBudget` と当たりやすさ `oddsFor`、7節の `budget` の形にする `view` | dev-engine | 残る |
| `Dopa.show` | `show.js`（T-108。`order.json` では `trouble.js` の後、`result.js` の前） | 曲順・本番・視聴率・他局・審査。T-117 で、年ごとの他局の強さ `rivalYear`、他局の数字 `rivalAt` の2つ目の引数、世代ごとの届き方 `coverage`、世代の取りこぼしの係数 `shortfallFactor` を足した（下の「`Dopa.show` の視聴率と他局の部品」）。T-108 の分の細部（config、state の内部、`performed` の数え方など）は T-119 で書き足す（宿題 H-013 の (2)） | dev-engine | 残る |

- これらは**エンジンの中の部品**で、UI からは呼ばない（画面が要る数と言葉は、すべて view に入れる。7節）。テスト（`tests/engine/`・`tests/flow/`）と `Dopa.sim` は呼んでよい
- 関数の名前と引数は dev-engine が変えてよい（UI との約束ではない）。名前空間を足す・名前を変えるときは、dev-engine が報告に書き、PM がこの表を直す
- ファイルの分け方（案。dev-engine が変えてよい。変えたら報告に書く。T-103 までに作ったのは `singers.js`・`calendar.js`・`money.js`・`uta.js`）：`singers.js`（歌手の生成・名前・相性・育ち）、`calendar.js`（暦・進み方・予定のイベント・勝手に起きるものの抽選・履歴）、`money.js`（予算・企画・スポンサー・演出・急な話・ケチ進行）、`casting.js`（打診・お断り・組み分け・トラブル）、`show.js`（曲順・本番・視聴率・他局・審査）、`producer.js`（結果・評価・続投・年をまたぐ）、`uta.js`（入口4つ）、`ai.js`（9.5節の2つの AI）。どれも `src/engine/order.json` に足す（ビルドで dist に入るが、M1 の画面は呼ばない）
- `Dopa.sim.playRun`・`many`・`stats`・`decide`（9.5節）は M1 で `Dopa.uta` を使って作る。見本の `Dopa.sim.playOne`・`many`・`stats` と形が重なるところは、M1 のあいだ引数で分ける（`many`・`stats` は `policy` があればドパ歌の形、なければ見本の形。暫定）
- 見本のファイル（`engine.js`・`slot.js`・`save.js`・`sim.js`）は、足すだけにして見本の関数を消さない。消すのは差し替えの回（`docs/backlog.md` の「見本のゲームの片付けの計画」）
- 名前を `Dopa.uta` 以外にするときは、dev-engine が報告に書き、PM がこの表を直す

**`Dopa.show` の視聴率と他局の部品（T-117。D-024・D-026。2026-12-13 回44 に PM が足した）**

エンジンの中の部品（UI は呼ばない。画面は view の `show.curve`・`result.rivals` などを読む）。式の数値は 3.1節の `show.shortfall`・`show.rivalYear`。

```js
Dopa.show.rivalYear(seed, year) -> { r1, r2, r3 }
//   その年に、局ごとの数字へ全部の時刻で足す分（%ポイント。小数1桁に丸める）。D-026
//   seed は state.seed（create が Dopa.rng.toSeed で整数にしたもの）、year は state.year
//   state.rng は引かない。Dopa.rng.toSeed(config.show.rivalYear.stream + ':' + (seed >>> 0) + ':' + year) から作った別の乱数の流れ
//   （stream が 'rivals' なら toSeed('rivals:' + seed + ':' + year)）で、config.show.rivals の並び（r1 → r2 → r3）に、
//   局ごとに levels を rate の重みで1つ引き（weighted を1回ずつ）、lift ＋ その shift を返す
//   なので、同じ seed と year なら必ず同じ（プレイヤーの操作・出場者・曲順・出来で変わらない。state.rng の進み方も変わらない）
Dopa.show.rivalAt(minute, strength?) -> { r1, r2, r3 }
//   時刻 minute（0時からの分）の他局の数字（config.show.rivals の points を直線でつなぐ。小数1桁に丸める）
//   strength（rivalYear の戻り）を渡すと、局ごとに config の値へ strength[局] を足し、0 を下回らないように止める
//   省くと config の数字のまま（T-108 までと同じ）。本番の perform は rivalAt(分, rivalYear(state.seed, state.year)) で
//   performed.curve の r1〜r3 を作る（showEnded.rivalAvg・yearJudged.rivalTop・result.rivals はその curve から出る）
Dopa.show.coverage(state) -> [数 × 7]
//   世代ごとの届き方（generations の並び）。曲順 state.order があればその歌手、曲順がまだなければ出場者 state.cast の、reach[g] の合計
//   降板した歌手は出場者と曲順から外れているので数えず、代役は入っているので数える。出場者がいなければ全部 0
Dopa.show.shortfallFactor(state) -> 数（floor 〜 1）
//   世代の取りこぼしの係数（D-024）。式は 3.1節の show.shortfall。config.show.shortfall.strength が 0 以下（か shortfall がない）なら 1
//   乱数を引かない。本番の各 perform と曲順の見込みを出すたびに、そのときの coverage から決まる
```

- 係数がかかるもの・かからないものは 7節の注（「世代の取りこぼしの係数がかかる数」）

## 3. エンジンの入口

```js
Dopa.engine.create(options) -> state
Dopa.engine.apply(state, action) -> { state, events }
Dopa.engine.view(state) -> view        // 画面が読むための、平らにした形
Dopa.engine.actions(state) -> [action] // いま出せる操作（UI はこれでボタンを出す）
```

（M1 では `Dopa.uta.create` などで同じ形。以下 `Dopa.engine` と書くところは、M1 では `Dopa.uta` と読む）

- `apply` は渡された `state` を**書き換えない**。新しい `state` を返す
- 出せない操作を渡したら `{ state, events: [{ type: 'rejected', reason }] }` を返す（例外は投げない）。`actions()` が出した操作は、必ず断られない
- `view` と `actions` は乱数を引かない（見込みや断られる確率の目安を出しただけで、結果が変わってはいけない）
- `create` が返す状態は、1年目の **4月1日の年の進行**（phase `year`、`day` 0、まだ1歩も進めていない）。タイトルの画面はエンジンの局面ではない（UI だけのもの）
- `create` はイベントを返さない（state だけ）

### create の options

| 名前 | 中身 |
| --- | --- |
| `seed` | 整数か文字列。UI は起動時に作る（`?seed=` があればそれ） |
| `mode` | `'normal'`（MVP は通常だけ。接待・超接待は MVP の後に `'easy'`・`'veryEasy'` を足す） |

歌手の顔ぶれ（名前・経歴・数値・相性）は、`create` がシードから作る（企画書3節）。

### 暦（day の数え方）

- `day` は、その年の 4月1日を 0 とする通し番号。12月31日は 274（4月〜12月の日数の合計 − 1）。結果（1月1日）は phase `result` で表し、`day` は 274 のまま
- 月の長さ、予定のイベントの日、進み方の切りかわる日は `config.calendar` に置く（暫定の値は見本のもの。企画書 Q7）
- config には日付を `{ month, day }`（`day` はその月の何日。通し番号の `day` と取り違えない）で置き、通し番号はエンジン（`Dopa.calendar.dayIndex`）が `calendar.months` の月の長さから数える。config に通し番号を書かない（3.1節）
- 進み方（`period`。D-014）：出場歌手の発表の日まで `month`、その翌日から 12月24日まで `week`、12月25日から `day`

### 名前の約束（キー）

画面に出す言葉は、すべて `config` のラベルから view に入れる。UI はキーで分岐し、ラベルを自分で持たない。

| もの | キー（並びもこの順） | ラベル（企画書。暫定） | config のキー |
| --- | --- | --- | --- |
| 組 | `shu`、`gin` | 朱組、銀組（D-003） | `teams` |
| 届く世代 | `g10`、`g20`、`g30`、`g40`、`g50`、`g60`、`g70` | 10代〜70代 | `generations` |
| 歌手の格 | `rookie`、`regular`、`veteran` | 初出場、常連、大御所（出場回数の境目は config。0.2 で「大御所」のジャンルがなくなったので、本番の出来の `legend` と重ならないよう、格のキーを `veteran` にした。view では `singer.tier`・`tierLabel`、config では `tiers` と呼ぶ（演出の発注の `stage` と重ねない。`rank` は最終評価と Q3 の `ranks` に使う）。暫定） | `tiers`（出場回数の境目 `minAppearances`） |
| ジャンル | `enka`、`kayo`、`y90`、`y00`、`y10`、`y20`、`now` | 演歌、歌謡曲、J-POP 90年代、J-POP 2000年代、J-POP 2010年代、J-POP 2020年代、J-POP 今年（企画書3節。見本のキー） | `genres` |
| 相性の種類 | `like`、`dislike` | 仲よし、不仲（企画書3節。理由の文は架空で、`config.singer.relations.reasons` に置く。7節の `singer.relations[].kind`） | `singer.relations.kinds` |
| 進み方 | `month`、`week`、`day` | 月ごとに進む、週ごとに進む、日ごとに進む（D-014） | `periods`（切りかわる日は `calendar.periodStarts`。3.1節） |
| 予定のイベント | `budget`、`plan`、`sponsor`、`offer`、`stage`、`announce`、`order`、`show` | 予算会議、企画会議、スポンサー営業、歌手の打診、演出の発注、出場歌手の発表、曲順の発表、大晦日 本番（企画書2節「1年の流れ」。並びは日付の順） | `events`（日付は `calendar.eventDates`。3.1節） |
| 勝手に起きるイベント | `news`、`guest`、`trouble` | スポンサーのニュース、急な話、トラブル（画面が切りかわるもの。企画書2節「勝手に起きるもの」） | `randomEvents` |
| スポンサーのニュースの種類 | `boom`、`scandal` | 好調、不祥事 | `newsKinds` |
| 勢い・人気の上下（履歴だけ。D-017） | `hit`、`drama`、`slump`、`duet` | 新曲のヒット、ドラマの主題歌、ツアーの不調、共演で話題（暫定。M1 で増減してよい。増減したら報告に書く） | `momentumKinds`（`field`・`delta`・`weight`・`text`。3.1節） |
| 履歴の種類 | `month`、`world`、`singer`、`money`、`event`、`trouble` | 月の見出し、他局・世の中の動き、歌手の勢い・人気、お金の動き、イベント、トラブル | `feedKinds` |
| トラブルの重さ | `light`、`heavy` | 軽いトラブル、降板（軽いものは履歴だけ、重いものは画面が切りかわる。企画書2節。12月の抽選の `none` は 0.2 で不要） | `trouble.levels` |
| トラブルの中身 | 軽い：`tabloid`、`agency`／重い：`health`、`throat` | 週刊誌の報道、事務所とのトラブル／体調不良、喉の不調（企画書「権利」：ここまでのぼかした言い方にとどめる） | `trouble.kinds.light`・`trouble.kinds.heavy`（重さごとに分けた2つの表。重さが決まったあとに引く確率 `prob`） |
| 降板の手当て | `shrink`、`substitute` | 枠を詰める、代役を立てる | `trouble.remedies` |
| ギャラの提示 | `low`、`standard`、`high` | 相場より安く、相場どおり、上乗せ（企画書3節。倍率は config。見本は 0.8・1.0・1.3） | `offer.fees`（倍率 `rate`） |
| 打診の返事 | `accept`、`hold`、`decline` | 承諾、保留、お断り | `offer.answers` |
| ケチ進行の削り方 | `host`、`singer`、`stage`、`guest`、`reuseSet`、`borrow` | 司会を局アナに替える、歌手を安い歌手に替える、演出をとりやめる、急な話をとりやめる、セットを去年の使い回しにする、局から前借りする（`borrow` は、ほかに削る手がないときだけ出る。不足分を翌年の予算会議の額から引く。D-019） | `cut.kinds` |
| 本番の出来 | `flop`、`normal`、`good`、`great`、`legend` | 失敗、普通、好演、名演、伝説の名演 | `grades`（中くらいの歌手の確率 `prob`） |
| 最終評価 | `S`、`A`、`B`、`C`、`D` | S〜D（D-010。他局トップとの差が芯で、目標に届かなければ C 以下。境目は config） | `finalRanks` |
| 続投の判定 | `continue`、`warned`、`fired` | 続投、目標に届かず、更迭（ラベルのかっこ書き「（あと1年）」は説明の別のキー `verdictNotes` に分ける。暫定） | `verdicts`（かっこ書きの説明は `verdictNotes`。説明のある判定だけキーを置く） |
| 終わり方 | `fired`、`retired` | 更迭、勇退（プロデューサーのこと。歌手の引退は `farewell` と呼んで重ねない。暫定） | `endings` |

企画会議のテーマ・司会、スポンサー、演出、他局の裏番組、急な話の出演者は、どれも `config` に `id`・名前（架空）・数値を持つ表として置き、view に名前を入れる。見本の id（テーマ `tear`・`heisei`・`next`、司会 `big`・`pop`・`ana`、スポンサー `s1`〜`s4` と代わりの `s5`、演出 `led`・`orch`・`fire`・`drone`、他局 `r1`〜`r3`）を暫定で使う。名前は企画書「権利」のとおり架空にし、`node tools/check.mjs` の禁止語に当たらないこと。

表の「config のキー」は、`Dopa.config` の下の名前（T-101 で dev-engine が付けた）。どれも `[{ key, label, … }]` の配列で、並びは「キー」の列のとおり（`trouble.kinds` だけは重さごとに `light`・`heavy` の2つの配列に分ける）。テストは、期待するキーとラベルをこの表から写す（config から読まない）。

### 3.1 config のキー（表のほか。T-101〜T-103）

画面の言葉の表（上の表）のほかに、T-101〜T-103 で dev-engine が置いた config のキー。数値の中身は仮で、ここは**名前と形**の約束（値を動かすのは dev-engine。キーの名前を変えるときは報告に書き、PM がここを直す）。T-104 からのタスクで足したキーは、dev-engine が報告に書き、PM がこの小節に足す。

| config のキー | 形 | 中身 |
| --- | --- | --- |
| `calendar.months` | `[{ month, days, label }]`（4月〜12月の9つ） | 月の長さと月の帯のラベル。通し番号の day はこの長さから数える |
| `calendar.eventDates` | `{ <予定のイベントのキー>: { month, day } }`（`events` と同じ8つ、日付の順） | 予定のイベントの日（Q7。仮は見本の日） |
| `calendar.periodStarts` | `{ week: { month, day }, day: { month, day } }` | 週ごと・日ごとが始まる日（D-014）。月ごとは4月1日から。下の注 |
| `calendar.dailyNotes` | `[{ month, day, text }]` | 12月25日〜31日の日ごとの予定の履歴の文（架空） |
| `calendar.labels` | `{ date, week }`（ひな形。`{m}` 月、`{d}` 日、`{w}` 第何週） | 7節の `date.label`（「7月20日」）・`date.weekLabel`（「11月 第4週」） |
| `calendar.weekDays` | 数（7） | 週ごとの1歩の日数と、第何週の数え方（4.2節） |
| `singer` | `idPrefix`・`roster.perGenre`・`statRange`・`base`・`genres.<ジャンル>`（`buzz`・`appearances`・`reachCenter`・`reachWidth`・`solo`・`namePool`）・`appearanceSkew`・`tierMods`・`stability`・`fee`・`reach`・`showRanks`・`ranks`・`relations` | 歌手の生成（T-102。企画書3節）。`statRange` は4つの数値の幅で、年の途中で上下したあとも、この中に収める。`ranks` は `[{ rank, min }]`（S〜G の8段、上から見て最初に min 以上のもの。Q3 の案。見本のゲームの `config.ranks` とは別）。`relations` は組の数（`like`・`dislike`）、1人の上限、理由の条件、`kinds`（上の表）、理由の文 `reasons.like`・`reasons.dislike`（`[{ text, needs }]`） |
| `names` | `space`・`maxTries`・`solo.<classic・modern>.{family, given}`・`group.{head, tail, patterns}` | 歌手の名前の部品（架空。企画書3節・10節） |
| `momentumKinds` の項目 | `{ key, label, field, delta, weight, text }` | `field` は動かす数値（`buzz`・`popularity`）、`delta` は動く幅 `[下, 上]`（負は下がる）、`weight` は何も起きなかった日にどれを引くかの重み、`text` は履歴の文のひな形（`{name}`・`{field}`・`{before}`・`{after}`） |
| `ambient` | `{ prob, worldWeight, fieldLabels: { buzz, popularity }, world: [文] }` | 何も起きなかった日の抽選（4.2節の (4)）。`prob` はその日に何か流れる確率、`worldWeight` は他局・世の中の動きの重み（`momentumKinds` の `weight` と並べて引く）、`world` は他局・世の中の動きの文（架空） |
| `feedTexts` | `{ budgetDecided, budgetDecidedPenalty, closed: { <予定のイベントのキー>: 文 } }` | 履歴と `eventClosed.summary` の文のひな形（`{amount}`・`{penalty}` は億円）。`closed` は中身をまだ作っていないイベントの仮の素通りの文で、各タスクで中身を入れたら、そのタスクの文に替える |
| `yearView` | `{ hotCount }` | 7節の `hot` の人数 |
| `budgetMeeting` | `{ amounts: [億円], jackpotFrom, odds: [{ key, label, weights }], firstYear, byRank: { S〜D: odds のキー } }` | 予算会議のスロット（T-103。企画書2節・5節）。当たりやすさは去年の最終評価で決め、1年目は `firstYear`。7節の `budgetMeeting.odds` は `odds` の `key`・`label` |
| `money` | `{ decimals, lineLabels: { meeting, penalty } }` | お金の丸めの桁と、7節の `budget.lines` の見出し（`meeting` 予算会議の額、`penalty` 前の年の差し引き。T-104 からの行の見出しも、ここに足す） |
| `show.shortfall` | `{ need, strength, floor }`（数） | 世代の取りこぼし（D-024、企画書4節。T-117）。世代 g の届き方 ＝ `Dopa.show.coverage(state)[g]`（曲順の歌手、曲順がなければ出場者の `reach[g]` の合計。降板した歌手は外れ、代役は入る）。**係数 ＝ max(`floor`, 1 − `strength` × Σ_g max(0, `need` − 届き方_g) ÷ `need`)**（Σ は7世代）。全世代の届き方が `need` 以上なら 1（下げない）。世代の重み（`generationWeights`）はかけない（どの世代を取りこぼしても同じだけ下がる）。`strength` を 0 にすると係数はいつも 1（T-112 までの式と同じ視聴率）。値は仮（T-113 から合わせる） |
| `show.rivalYear` | `{ stream, lift, levels: [{ key, rate, shift }] }` | 年ごとの他局の強さ（D-026、企画書4節。T-117）。`stream` は別の乱数の流れの名前（シードと年の前に付ける文字。数値ではない）、`lift` は他局を全体に強くする分（%ポイント）、`levels` は局ごと・年ごとに `rate` の重みで1つ引く表（`key` は `weak`・`normal`・`strong`。画面に出す言葉ではない）、`shift` はその年に足す分（%ポイント。負は弱い年）。その年に局の数字へ全部の時刻で足す分 ＝ `lift` ＋ 引いた `shift`（足したあと 0 を下回らない）。本番の他局の数字 ＝ `config.show.rivals` の時刻の数字 ＋ この分（`Dopa.show.rivalAt`・`rivalYear`。2節）。値は仮（T-113 から合わせる） |
| `cast.perTeam`・`producer`・`rating.decimals`・`timing`・`sim.yearCap`・`storage` | （T-004・T-101 から） | 各組の数（6）、プロデューサーの評価の数値、視聴率の丸めの桁、秒数（9.5節）、sim の打ち切りの年数、保存のキー（8節） |

- **`calendar.periodStarts.week` は config に残す**（2026-12-13、PM。宿題 H-005）。エンジンは発表の翌日から計算しない。出場歌手の発表の日（`eventDates.announce`）を動かすときは、`periodStarts.week` も発表の翌日に合わせて動かす（D-014 のとおり、週ごとは発表の翌日から）。食い違えば `tests/engine/config.test.js` が落ちる（「週ごとの始まりが発表の翌日」を見ている）。理由：いまの実装とテストのままで済み、M1 の途中でエンジンを触らずに済む。月ごとの1歩が発表の日を越えないこと（4.2節）は、エンジンが `eventDates.announce` から数える
- 日付の形は `{ month, day }`、通し番号の day はエンジンが数える（3節「暦」）

## 4. 局面（phase）

phase の名前と画面の id（`listScreens()`）は同じにする（タイトルだけは phase がない）。画面の一覧は企画書11節「画面一覧」（D-018）。

| phase | 画面 | 出せる操作 | 次の phase |
| --- | --- | --- | --- |
| （なし） | `title`（タイトル） | — （UI が `create` を呼ぶ。続きからは `Dopa.save.resume`。D-004、作るのは M3） | `year` |
| `year` | `year`（年の進行：日付、予算の残りと増減、月の帯、次の予定、勢いのある歌手、履歴） | `advance` | その歩みの途中でイベントが起きたら、そのイベントの phase。12月31日に着いたら `show` |
| `budget` | `budget`（予算会議：予算のスロット） | `spinBudget`（1回だけ）→ `proceed` | `year` |
| `plan` | `plan`（企画会議：テーマと司会） | `pickTheme`、`pickHost`、`proceed`（両方を選んだあと） | `year`（予算が0を割れば `cut`） |
| `sponsor` | `sponsor`（スポンサー営業：2社まで） | `toggleSponsor`、`proceed`（0社でもよい） | `year` |
| `news` | `news`（スポンサーのニュース：好調・不祥事） | 好調：`proceed`。不祥事：`searchSponsor`（撤退があったときに1回だけ）、`proceed` | `year`（予算が0を割れば `cut`） |
| `offer` | `offer`（歌手の打診：一覧、ギャラの提示と断られる確率の目安、返事のスロット） | `offer`、`autoOffer`、`proceed`（出場者が `config.cast.perTeam` × 2 そろったら） | `year`（予算が0を割れば `cut`） |
| `stage` | `stage`（演出の発注：予算で買えるものだけ） | `toggleStage`、`proceed` | `year` |
| `guest` | `guest`（急な話：呼ぶか見送るか） | `inviteGuest`、`passGuest`（どちらもイベントを閉じる） | `year` |
| `cut` | `cut`（ケチ進行：削り方の一覧） | `cut`、`proceed`（予算の残りが0以上のときだけ） | `year`（`cut` に入る前に閉じたイベントの続きから） |
| `announce` | `announce`（出場歌手の発表：組み分け、注目度、他局の反応） | `swapTeam`、`proceed` | `year` |
| `trouble` | `trouble`（降板の知らせと手当て） | `shrink`、`substitute`（どちらもイベントを閉じる） | `year`（代役で予算が0を割れば `cut`） |
| `order` | `order`（曲順の発表：出る順番、トリと大トリ） | `swap`、`proceed` | `year` |
| `show` | `show`（本番：1組ずつの出来、分ごとの視聴率を他局と並べたグラフ、組の得点） | `perform`（UI が自動で呼ぶ。出場者の数だけ）→ 全員のあと `proceed` | `result` |
| `result` | `result`（結果：目標・他局との差・最終評価、組の勝ち負け、お金の使いみち、ケチ進行の記録、続投・更迭・勇退） | 続投・目標に届かず：`nextYear`。勇退を選べる年：`nextYear`・`retire`（D-008・D-016）。更迭：`toEnding` | `year`（次の年の4月1日）か `ending` |
| `ending` | `ending`（終わりの結果カード） | `finish`（1回だけ） | — （UI がタイトルへ戻る） |

### 4.1 進め方とタップの数

| 画面 | 止まる理由（V2） | 最少のタップ |
| --- | --- | --- |
| `year` | 止まらない（自動で進む。止める・早送りは UI だけの操作で、エンジンには届かない） | 0 |
| `budget` | スロット（1期＝1タップ）と大事な知らせ（今年の予算） | 2（`spinBudget` → `proceed`） |
| `plan` | 選択が要る | 3（`pickTheme` → `pickHost` → `proceed`） |
| `sponsor` | 選択が要る | 1（選ばずに `proceed`） |
| `news` | 大事な知らせ（予算が動く） | 1（不祥事で代わりを探すと2） |
| `offer` | 選択が要る（誰に、いくらで） | 2（`autoOffer` → `proceed`。おまかせの中で断られても、そろうまで続ける） |
| `stage` | 選択が要る | 1（選ばずに `proceed`） |
| `guest` | 選択が要る（勝手に起きたときだけ） | 1 |
| `cut` | 選択が要る（予算が0を割ったときだけ） | 削った回数 ＋ 1 |
| `announce` | 大事な知らせ（顔ぶれと組み分け）。エンジンが最初の組み分けを作るので、そのまま進める | 1 |
| `trouble` | 大事な知らせ（降板。勝手に起きたときだけ） | 1 |
| `order` | 選択が要る。エンジンが最初の曲順を作るので、そのまま進める | 1 |
| `show` | 止まらない（自動で進む。D-015）。最後に結果へ進むボタンだけ | 1 |
| `result` | 大事な知らせ（評価、続投か更迭か） | 1 |

- 何も起きない年（勝手に起きるイベントの画面がなく、ケチ進行もない年）の最少は **13タップ**（2＋3＋1＋2＋1＋1＋1＋1＋1。内訳は上の表の `budget`・`plan`・`sponsor`・`offer`・`stage`・`announce`・`order`・`show`・`result` の順。`year` は0）。1年の長さ（企画書 I5）は、タップの数ではなく、自動の進行と演出の秒数（`config.timing`）の合計で sim が測る（9.5節）
- 作らない画面（MVP）：モード選択と番組の色（D-011。モードは通常だけ）。`title` にもモードを出さない

### 4.2 年の進行（`advance`）の決まり

- `advance` は**1歩**進める。1歩の大きさは、そのときの進み方で決まる：`month` なら**その月の終わりまで**（出場歌手の発表の日を越えない）、`week` なら**7日**（12月24日を越えない）、`day` なら**1日**
- 1日進めるごとに、その日のことを順に行う：(1) 予定の履歴（12月25日〜のリハーサルなど、`config.calendar` の日ごとの文）、(2) 予定のイベントの日なら、そのイベントを開いて止まる、(3) そうでなければ勝手に起きるものの抽選（4.3節）。画面が切りかわるものが出たら、そこで止まる、(4) 何も起きなければ、勢い・人気の上下と世の中の動きの抽選（履歴だけ）
- 歩みの途中でイベントが開いたら、残りの日は進めない（次の `advance` が続きから進める）
- 12月31日（本番の日）に着くと `show` に入る
- 履歴は state に持つ（1年ぶん。年が変わったら空にする）。view には新しい順に渡し、月の見出しの行（種類 `month`）を入れる。予算が動いた行には増減（`delta`）を付ける（企画書2節）
- 予定のイベントは、毎年かならず開く（`budget`・`plan`・`sponsor`・`offer`・`stage`・`announce`・`order`・`show`）

### 4.3 勝手に起きるもの（D-013・D-017）

毎日の裏側で抽選する（画面のスロットは出さない。企画書5節）。確率と回数の上限は `config` に置く（Q6。暫定）。

| できごと | 起きうる期間（暫定） | 起きたとき |
| --- | --- | --- |
| スポンサーの好調（`news`・`boom`） | スポンサーと契約したあと。1年に1回まで | 画面 `news`。追加の協賛で予算が増える |
| スポンサーの不祥事（`news`・`scandal`） | スポンサーと契約したあと（代わりのスポンサーを除く）。1年に1回まで | 画面 `news`。協賛のいちばん大きいスポンサーが撤退し、予算が減る。代わり探しのスロットを1回回せる（`searchSponsor`） |
| 急な話（`guest`） | 演出の発注の翌日〜曲順の発表の前。1年に1回まで（D-021。予定の日には置かない） | 予算の残りが出演料以上なら画面 `guest`。足りなければ、履歴に「見送った」と流れるだけ（企画書2節） |
| 軽いトラブル（`light`） | 打診を閉じたあと（出場者が決まったあと）。出場者の誰か | 履歴だけ。週刊誌の報道は話題性が上がることもある |
| 重いトラブル（`heavy`、降板） | 打診を閉じたあと、12月30日まで（本番の前日もありうる。D-013）。1年の回数の上限は config | 画面 `trouble`。安定度が低いほど、勢いがあるほど起きやすい（式は M1。企画書5節） |
| 勢い・人気の上下（`hit`・`drama`・`slump`・`duet`） | 1年じゅう。出場者に限らない | 履歴だけ。歌手の `buzz`・`popularity` が上下する（D-017） |
| 他局・世の中の動き | 1年じゅう | 履歴だけ（数値は動かさない。暫定） |

- 同じ日に2つ以上は開かない（1日に画面が切りかわるのは1つまで。抽選の順は上の表の順。暫定）
- **出場歌手の発表の前（打診を閉じたあと〜11月の発表の日）の降板**：組はまだない（D-020）ので、`eventOpened.detail.team` と view の `trouble.team` は null。降板した歌手は出場者から外す（組み分けと曲順はまだ作られていないので、外すのは出場者からだけ）。代役は組なしの出場者として入り、発表の最初の組み分けでほかの出場者と同じに扱う。詰めたときは出場者が1人減り、最初の組み分けは残りの人数で作る（両組の差は1まで）。発表のあと〜曲順の前の降板は、その歌手の組から外し、代役はその組に入る。曲順のあとの降板は5節のとおり（暫定）

### 4.4 予算とケチ進行

- 予算の合計 ＝ 予算会議の額 ＋ スポンサーの協賛 ＋ 好調の追加 − 不祥事の撤退 ＋ その他の増減（代わりのスポンサー、セットの使い回しで浮いたお金、前借りなど）
- 使ったお金 ＝ 司会のギャラ ＋ 出場者のギャラ（提示した額）＋ 演出の代金 ＋ 急な話の出演料（違約金を含む）
- 残り ＝ 合計 − 使ったお金。予算会議の前は合計も使ったお金も0（view の `budget.decided` が false）
- **イベントを閉じたとき（`proceed`・`passGuest`・`inviteGuest`・`shrink`・`substitute`）に残りが0を割っていたら、`year` ではなく `cut` に入る**（企画書2節「ケチ進行」）。`cut` は残りが0以上に戻るまで `proceed` を出さない
- 打診と代役は、予算を超えても出せる（企画書3節。あとでケチ進行になる）。司会・演出・急な話は、残りで払えるものしか選べない（企画書2節「残りの予算で買えるものだけ」。司会は予算会議のあとなので、払えない司会は選べない。暫定）
- ケチ進行の削り方は、そのとき削れるものだけを view に並べる（`id` はエンジンが付ける文字列）。並びは**失うものの小さい順**（暫定。式は dev-engine が決める）。ほかに削る手がないときだけ `borrow`（不足分を局から前借りし、翌年の予算会議の額から引く）を出す（D-019）。どんな状態でも、`cut` には少なくとも1つ削り方がある

## 5. 操作（action）

```js
{ type: 'advance' }                               // year：1歩進める（4.2節）
{ type: 'spinBudget' }                            // budget：予算のスロット（1年に1回）
{ type: 'pickTheme', theme }                      // plan：テーマを選ぶ（選び直してよい）
{ type: 'pickHost', host }                        // plan：司会を選ぶ（残りで払えるものだけ。選び直してよい）
{ type: 'toggleSponsor', sponsor }                // sponsor：選ぶ／外す（2社まで）
{ type: 'searchSponsor' }                         // news（不祥事）：代わりのスポンサー探しのスロット（1回だけ）
{ type: 'offer', singerId, fee }                  // offer：打診する。fee は 'low' / 'standard' / 'high'。返事のスロット1回
{ type: 'autoOffer' }                             // offer：おまかせで残りの枠を埋める（返事の抽選はある）
{ type: 'toggleStage', stage }                    // stage：選ぶ／外す（残りで買えるものだけ選べる）
{ type: 'inviteGuest' }                           // guest：呼ぶ（イベントを閉じる）
{ type: 'passGuest' }                             // guest：見送る（イベントを閉じる）
{ type: 'cut', id }                               // cut：削り方を1つ実行する（id は view.cut.options の id）
{ type: 'swapTeam', a, b }                        // announce：朱組の歌手 a と銀組の歌手 b を入れ替える（各組の数は変わらない）
{ type: 'shrink' }                                // trouble：降板の枠を詰める（イベントを閉じる）
{ type: 'substitute', singerId }                  // trouble：代役を立てる（view.trouble.candidates の1人。イベントを閉じる）
{ type: 'swap', a, b }                            // order：曲順の a 番目と b 番目を入れ替える（0 から数える）
{ type: 'perform' }                               // show：次の1組が歌う（出来のスロット）。UI が自動で呼ぶ
{ type: 'proceed' }                               // イベントの画面の「決めて先へ」。出せるときだけ actions() に出る
{ type: 'nextYear' }                              // result：次の年へ（続投・目標に届かず）
{ type: 'retire' }                                // result：勇退する（取り返せない選択。UI は data-confirm の2回押し）
{ type: 'toEnding' }                              // result：更迭のとき、結果カードへ
{ type: 'finish' }                                // ending：結果カードを閉じる
```

- `proceed` が出せない理由（司会を選んでいない、出場者がそろっていない、予算が0を割っているなど）は、`actions()` に出さないうえで、view の各イベントの `blockers` に言葉で入れる（UI はそれを出す）
- 打診の返事は、承諾・保留（もう一度頼める）・お断り（その年はもう頼めない）。断られる確率は、勢い・ギャラの提示・相性（すでに出ることが決まった歌手と、不仲・仲よし）で動く（D-012。式は M1、暫定は見本の形：勢いの分 ＋ 提示の分 ＋ 相性の分を足して上下を切る）。保留の確率は config
- 打診では組を決めない（組み分けは出場歌手の発表で決める。企画書2節。D-020）。打診の画面では、そろった数を合計（`perTeam` × 2）で見せる
- `autoOffer`（おまかせ）の選び方は M1 で決める。**sim の `balanced` の AI と同じにしない**（おまかせが最善だと、企画書 I3「判断に腕が出る」が成り立たない）。暫定：残りの予算の中で、人気をギャラで割った値の高い順に相場どおりで打診し、断られたら次へ。予算の中で埋まらなければ、いちばん安い歌手で埋める（予算を超えてもよい）
- どんな打診の並びでも、出場者が `perTeam` × 2 そろえられること（歌手の数が足りなくならないこと）。足りなくなりうるときの手当ては dev-engine が決めて報告する
- 最初の組み分けは、`announce` に入るときにエンジンが作る（暫定：人気の高い順に、朱組・銀組と交互に入れる）
- 最初の曲順は、`order` に入るときにエンジンが作る（暫定：人気の低い順に並べ、組が交互になるようにする）
- 代役の候補は、出場していない・断っていない歌手（暫定：ギャラの安い順に `config` の人数まで。代役は断らない）。代役は降板した歌手の組と曲順の位置に入る（組・曲順がまだないときは 4.3節の「出場歌手の発表の前の降板」）。詰めたときは、その枠がなくなる（組の数が揃わなくなってよい）
- 選ぶ操作（`pickTheme`・`pickHost`・`toggleSponsor`・`toggleStage`・`swapTeam`・`swap`）は、何度でも出せる。決まるのは `proceed` のとき（`swapTeam`・`swap` はその場で入れ替わる）

## 6. イベント（events）

| type | いつ | 主な中身 |
| --- | --- | --- |
| `advanced` | `advance` | `from`、`to`（進めた day）、`period`（`month`・`week`・`day`） |
| `fed` | `advance`（その歩みで履歴に足した行があれば）・イベントを閉じたとき | `items: [feedItem]`（足した順） |
| `momentum` | `advance`（勢い・人気の上下が起きた歌手ごとに1つ） | `singerId`、`kind`（`hit` など）、`field`（`buzz`・`popularity`）、`before`、`after` |
| `eventOpened` | `advance`（予定のイベントの日、勝手に起きたとき）・ケチ進行に入るとき | `key`（phase の名前）、`day`、`random`（勝手に起きたものなら true）、`detail`（`news` なら `{ kind, sponsorId, delta }`、`trouble` なら `{ singerId, team, kind }`（`team` は出場歌手の発表の前なら null。4.3節）、`cut` なら `{ need }`。予定のイベントは null） |
| `budgetSpun` | `spinBudget` | `amount`、`jackpot`（大当たりの役なら true） |
| `selected` | 選ぶ操作（`pickTheme`・`pickHost`・`toggleSponsor`・`toggleStage`・`swap`。`swapTeam` は出さない） | `what`（`theme`・`host`・`sponsor`・`stage`・`order`）、`value`（`order` は入れ替えた2つの位置 `[a, b]`、ほかは id） |
| `sponsorSearched` | `searchSponsor` | `found`、`sponsorId`（見つかったとき）、`delta` |
| `offered` | `offer`・`autoOffer`（打診1回ごとに1つ） | `singerId`、`fee`（提示のキー）、`amount`（提示した額）、`p`（そのときの断られる確率）、`answer`（`accept`・`hold`・`decline`） |
| `cutDone` | `cut` | `id`、`kind`、`gain`、`left`（削ったあとの残り） |
| `guestDecided` | `inviteGuest`・`passGuest` | `invited`、`cost` |
| `teamsSwapped` | `swapTeam`（`swapTeam` が出すのはこれだけ。`selected` は出さない） | `a`、`b` |
| `troubleResolved` | `shrink`・`substitute` | `singerId`（降板した歌手）、`choice`（`shrink`・`substitute`）、`subId`（代役。詰めたら null） |
| `eventClosed` | イベントを閉じたとき（`proceed`・`inviteGuest`・`passGuest`・`shrink`・`substitute`） | `key`、`next`（`year` か `cut`。`show` を閉じたときは `result`（`cut` には入らない））、`summary`（履歴に流す一文。`fed` にも同じ行が入る）、`delta`（予算の増減。なければ0） |
| `slotsOpened` | `announce` に入るとき（最初の組み分け）・`order` に入るとき（最初の曲順） | `teams: { shu, gin }` または `slots: [{ singerId, team, time }]` |
| `showStarted` | 12月31日に着いて `show` に入るとき | `slots`、`extras`（司会・演出・急な話・使い回しのキー） |
| `performed` | `perform` | `index`、`singerId`、`team`、`grade`、`score`（審査の得点）、`scores: { shu, gin }`（この組のあと）、`ratingBefore`、`ratingAfter`、`curve: [{ minute, us, r1, r2, r3 }]`（この組の時間の分ごとの視聴率。他局も並べる）、`closeBonus`（接戦ボーナス。なければ0）、`guestBoost`（急な話の上乗せ。なければ0） |
| `showEnded` | 最後の `perform` | `scores`、`winner`（`shu`・`gin`・`draw`）、`decidedAtLast`（企画書 I2。下の注）、`avgRating`、`rivalAvg: { r1, r2, r3 }` |
| `yearJudged` | `show` の `proceed` | `avgRating`、`target`、`met`、`rivalTop`、`rivalDiff`、`rank`（`S`〜`D`）、`verdict`、`canRetire`、`sponsorChecks: [{ sponsorId, met }]` |
| `yearStarted` | `nextYear` | `year`、`target`、`budgetPenalty`（スポンサーの条件を落とした分と前借りの分。翌年の予算会議で引く）、`farewell: [singerId]`（引退した歌手） |
| `debuted` | `nextYear`（新しい歌手がデビューしたとき。いなければ出さない） | `singerIds` |
| `gameOver` | `retire`・`toEnding` | `reason`（`fired`・`retired`）、`years`、`bestRating` |
| `finished` | `finish` | — |
| `rejected` | 出せない操作 | `reason` |

- `decidedAtLast`：最後の1組が歌う前の時点で、その1組の出来しだいで勝ちの組が変わりえた（最後の組の組が負けているか同点で、差が出来の最高の得点以下）なら true（暫定。式を変えるときは dev-engine が報告に書く）
- 1回の操作で複数のイベントが出るときの並び（UI はこの順に描く）：
    - `advance`：`advanced` → `momentum`（あれば）→ `fed`（あれば）→ `eventOpened`（イベントが開いたら）。12月31日に着いたら最後に `showStarted`
    - イベントを閉じる操作：その操作のイベント（`offered`・`troubleResolved` など）→ `eventClosed` → `fed` → 残りが0を割っていれば `eventOpened`（`key: 'cut'`）
    - 最初の組み分け・曲順：`advance` の `eventOpened` → `slotsOpened`
    - 最後の `perform`：`performed` → `showEnded`
    - `show` の `proceed`：`eventClosed`（`key: 'show'`、`next: 'result'`）→ `fed` → `yearJudged`（`yearJudged` が出るのは T-109 から。T-108 までは `eventClosed` → `fed` だけで、`result` は素通り。暫定。T-109 で並びを変えるときは dev-engine が報告に書く）
    - `nextYear`：`yearStarted` → 新人がいれば `debuted`
- `feedItem = { day, dateLabel, kind, text, delta }`（`kind` は3節「履歴の種類」、`text` はエンジンが config の文のひな形から作る、`delta` は予算の増減で、なければ null）

## 7. view（画面が読む形）

```js
{
  phase, version, mode, modeLabel,
  year,                 // 何年目（1〜）
  target,               // 今年の視聴率の目標（%）
  missStreak,           // 目標を続けて下回った年数（0・1。2で更迭）
  teams: [{ key, label }],               // 朱組・銀組
  generations: [{ key, label }],         // g10〜g70
  singers: [singer],    // 今年の歌手の顔ぶれ（引退した人は入らない）。並びはエンジンが決める（暫定：人気の高い順）

  date: { day, month, dayOfMonth, label, weekLabel },   // label は「7月20日」、weekLabel は「11月 第4週」の形
  period: { key, label },                // 進み方（month・week・day）。次の1歩の進み方（day + 1 の日の進み方。T-103）なので、発表の日の画面では week、12月24日の画面では day
  daysLeft,                              // 大晦日まで あと何日
  months: [{ month, label, state }],     // 月の帯。state は 'done'・'now'・'later'
  next: { key, label, day, dateLabel, daysUntil } | null,   // 次の予定のイベント（勝手に起きるものは入れない。いま開いているもの・閉じたものは除く）。
                                         // daysUntil はそのイベントまで あと何日（next.day − date.day。UI が引き算しないため。エンジンへは T-104 で足す）
  hot: [singerId],                       // 勢いのある歌手（config の人数）
  feed: [feedItem],                      // 履歴（新しい順。月の見出しを含む）
  budget: { decided, total, spent, left, lastDelta, lines: [{ key, label, value }] },  // lines は合計と使ったお金の内訳
                                         // lines の並び：予算会議の額（key 'meeting'）→ 合計の増減（＋も−も。'penalty' など）→ 使ったお金（負の数で）。
                                         // 予算会議の前（decided が false）は空。見出しは config.money.lineLabels。lastDelta は履歴でいちばん新しい、予算が動いた行の delta（なければ null）

  budgetMeeting: { spun, amount, jackpot, lastYear: { avgRating, rivalDiff, rank } | null, odds: { key, label } } | null,  // phase budget
  plan:     { themes: [{ id, name, effects: [文], picked }], hosts: [{ id, name, cost, memo, picked, canPick }],
              canProceed, blockers: [文] } | null,                                   // phase plan
  sponsor:  { max, options: [{ id, name, industry, add, condition, picked, canPick }], addTotal } | null,  // phase sponsor
  news:     { kind, kindLabel, sponsorId, sponsorName, headline, delta,
              canSearch, searched, found, replacement: { id, name, add } | null } | null,  // phase news
  offer:    { need, count, fees: [{ key, label, rate }], last: { singerId, answer, answerLabel } | null,
              rows: [{ singerId, state, refusal: { low, standard, high } }],   // state は 'free'・'cast'・'declined'・'held'
              canProceed, blockers: [文] } | null,                                   // phase offer
              // refusal.<fee> = { amount, p, pLabel, reasons: [{ text, delta }] }（U9。乱数を引かない）
  stage:    { options: [{ id, name, cost, effect, picked, canPick }], restAfter } | null,  // phase stage
  guest:    { name, what, cost, at, atLabel, leftAfter, canInvite } | null,        // phase guest
  cut:      { left, need, options: [{ id, kind, label, gain, loss }], done: [文], canProceed } | null,  // phase cut
  announce: { teams: { shu: [singerId], gin: [singerId] }, buzz, rookieCount, rivalReaction, outlook } | null,  // phase announce
  trouble:  { singerId, team, kind, kindLabel, candidates: [{ singerId, fee }] } | null,  // phase trouble。team は出場歌手の発表の前なら null（4.3節）
  order:    { slots: [{ singerId, team, time, timeLabel }], toriIndex, ootoriIndex,
              guestAt: { time, timeLabel } | null, outlook } | null,                // phase order
  show:     { index, total, slots: [{ singerId, team, timeLabel, grade, gradeLabel, score } | 未出演は grade null],
              scores: { shu, gin }, curve: [{ minute, us, r1, r2, r3 }], rating,
              rivals: [{ key, name }], extras: [文], done } | null,                 // phase show
  result:   { avgRating, target, met, rivals: [{ key, name, avg }], rivalTop, rivalDiff, rank,
              winner, winnerLabel, scores, decidedAtLast,
              verdict, verdictLabel, verdictNote, missStreak, canRetire, nextTarget,
              spending: [{ key, label, value }], leftAtEnd, cuts: [文],
              sponsorChecks: [{ sponsorId, name, met }], nextBudgetPenalty } | null,  // phase result
  ending:   { reason, reasonLabel, years, bestRating, rivalWins, legendCount, cutCount,
              teamRecord: { shu, gin, draw } } | null                               // phase ending
}

singer = {
  id, name, genre, genreLabel, tier, tierLabel, appearances,   // tier は歌手の格（rookie・regular・veteran。3節）
  popularity, skill, buzz, stability, fee,      // 人気・歌唱力・話題性（勢い）・安定度・ギャラの相場（幅と見せ方は Q3、M1）
  ranks: { popularity, skill, buzz, stability } | null,  // ランクで見せるなら（Q3）。見せないなら null。
                                                // config.singer.showRanks が true のとき4つとも入る（値は config.singer.ranks の rank の文字。S〜G の8段）。false なら null
  reach: [数 × 7],                              // 届く世代（g10〜g70 の強さ。0〜1）
  reachLabel,                                   // 「60代〜70代」の形
  relations: [{ singerId, kind, label }],       // 相性。kind は 'like'・'dislike'、label は理由（「師匠と弟子」など。架空）
  farewellHint,                                 // 今年が最後かもしれない（引退のほのめかし）
  cast,                                         // 今年の出場者か
  team                                          // 出場が決まった組（'shu' / 'gin' / null。組み分けの前は null）
}
```

- 見込み（`outlook`）は、企画書 U9「ゴールまでの距離を確率の目安で言う」のためのもの。`{ key, label }`（暫定：`low` 厳しい・`even` 五分五分・`high` 届きそう）。出し方は M1 で dev-engine が決める。**乱数を引かない**
- **世代の取りこぼしの係数がかかる数**（D-024。T-117。2026-12-13 回44 に PM が足した。係数は 2節の `Dopa.show.shortfallFactor`、式は 3.1節の `show.shortfall`）：係数は**自局の数字にだけ**かかる（世代ごとの数字を `generationWeights` で足した自局の数字に掛け、そのあと `show.clamp` に収める）
    - かかる：`show.curve[].us`・`show.rating`、`performed` の `curve[].us`・`ratingBefore`・`ratingAfter`、`showEnded.avgRating`、`yearJudged`・`result` の `avgRating` とそこから出る `rivalDiff`・`rank`・`met`、曲順の見込み（`order.outlook`。エンジンの中の `Dopa.show.expectedAvg`・`outlook` が同じ係数を入れて見積もる）
    - かからない：世代ごとの数字（エンジンの中の `state.show.genTotals`。スポンサーの条件 `genRating` の判定が使う）、他局の数字（`curve[].r1`〜`r3`、`rivalAvg`、`result.rivals`、`rivalTop`）、出来の抽選（`grade` の確率）と審査の得点、出場歌手の発表の見込み（`announce.outlook`。人気と注目度の式で、視聴率の式を使わない）
- **他局の数字は年ごとに変わる**（D-026。T-117）：`show.curve[].r1`〜`r3`、`result.rivals[].avg`・`rivalTop` は、そのプレイのシードと年だけで決まる（9.5節「視聴率の式の変更」、2節の `Dopa.show.rivalYear`）。形は変わらない
- 予算会議の当たりやすさ（`budgetMeeting.odds`）も U9 のため（去年の結果で当たりやすさが変わる。企画書2節）
- 視聴率は % の数（例 `38.4`）、お金は億円の数（例 `2.5`）。丸めて見せる桁は `config` に置く
- 画面に出す数は、すべて view に入れる（UI で足し算や判定をしない。演出の発注の「選んだあとの残り」も `restAfter` で渡す）。足りなければ dev-ui が「エンジンに足してほしいもの」として報告し、PM がこの節に足す
- その phase でないときの各イベントの項目は null

## 8. 保存

キーは `dopautagassen.v1`（`config.storage.key`）。中身は1つの JSON。

```js
{ format: 2, best: Best | null, run: Run | null }   // 見本の形（format 1、records）から変える。読めない版は broken

Best = { years, bestRating, rivalWins, legendCount, mode }   // 最高記録（企画書9節：在任年数・最高視聴率）
Run  = state そのもの（年の始めの state）                   // D-004（年の始めにだけ保存）。作るのは M3
```

```js
Dopa.save.toBest(state) -> Best | null                // ending のときだけ。それ以外は null（M1）
Dopa.save.mergeBest(prev, best) -> Best               // 在任年数と最高視聴率を、それぞれ大きいほうで残す（M1）
Dopa.save.toRun(state) -> Run | null                  // D-004、作るのは M3。年の始め（phase year、day 0、まだ進めていない）のときだけ。それ以外は null
Dopa.save.resume(run) -> state | null                 // D-004、作るのは M3。読めなければ null
Dopa.save.serialize({ best, run }) -> string          // 差し替えの回（M2 の最初）で見本の形から変える
Dopa.save.parse(string) -> { best, run, broken }      // 壊れていても例外を投げない。読めた分を返し、broken で知らせる
```

- 読み書きは UI 側（`src/ui/storage.js`）で必ず try/catch に包む。使えなくても遊べる（`CLAUDE.md`）
- `?seed=`・`?screen=`・`?preset=`・`?selftest` で開いたときは保存しない
- D-004（作るのは M3）：遊んでいる途中のプレイは**年の始めにだけ**保存する（`create` のすぐあとと、`nextYear` のあと。どちらも 4月1日の `year`、`day` 0）。途中の抽選（打診の返事、勝手に起きるもの、本番）をやり直すための読み直しはできない。プレイが終わったら（`finish`）`run` を消す。タイトルの画面に「続きから」を出す
- M1 では `toBest`・`mergeBest` だけを足す（見本の `toRecord`・`serialize`・`parse` は差し替えの回まで残す）
- 古い形・壊れた保存データを読んでも止まらないことは、M3 で `tests/e2e/` のテストにする

## 9. 画面の約束（tools/shot.mjs と e2e と品質ゲートが読む）

| 約束 | 中身 |
| --- | --- |
| `Dopa.ui.listScreens()` | 撮れる画面の名前の配列 |
| `Dopa.ui.listPresets()` | 見本の配列（`{ screen, preset }`）。`?screen=X&preset=名前` で開ける |
| `Dopa.ui.registerSelfTest(名前, fn, { screen })` | 自己テストの項目を足す登録口（`src/ui/testapi.js`。本番の1枚にも入る）。`fn(ctx)` は `true` / `false` / 文字列（不合格の理由）/ `{ ok, detail }` を返す。Promise でもよい。`screen` を付けるとその画面のときだけ動く |
| `Dopa.ui.runSelfTest()` | 登録された項目を走らせる（`src/ui/selftest*.js`。検査用の `dist/index.test.html` にだけ入り、本番の1枚には入らない）。全画面に共通の項目は `src/ui/selftest.js` |
| `<html data-ready="1">` | 起動が終わったら立てる。失敗したら `data-ready="error"` と `data-error` |
| `<html data-selftest="running" / "pass" / "fail">` | `?selftest` のとき。項目が0件でも `fail` |
| `<pre id="selftest-result">` | 自己テストの結果の JSON（`{ screen, viewport: { width, height }, passed, failed, results: [{ name, ok, detail }] }`） |
| `#app[data-screen="名前"]` | いま出ている画面 |
| `#app[data-screen-unknown="値"]` | 知らない `?screen=` が来たとき |

### ドパ歌の画面と見本（暫定。M2 の各タスクで PM が完了条件に写す）

「（なし）」は、見本を付けない `?screen=X` で開いたときの状態（その画面のいちばんふつうの状態）。見本は、エンジンを決まったシードと決まった操作（9.5節の `Dopa.sim.decide` を使ってよい）で進めて作る。

| 画面 | 見本 | 見ておくこと |
| --- | --- | --- |
| `title` | （なし）、`returning`、`resume` | 最高記録なし／最高記録あり／続きからあり（`resume` は D-004 であるもの。作るのは M3 で、M2 の `title` のタスクでは足さない） |
| `year` | （なし）、`july`、`week`、`daily` | 1年目の4月1日（予算未定、履歴は1行）／7月20日ごろ（月ごと、履歴が流れて予算の増減がある）／12月上旬（週ごと、出場者が決まり勢いのある歌手が出る）／12月28日（日ごと、履歴がいちばん長い） |
| `budget` | （なし）、`spun` | 回す前（去年の結果と当たりやすさ）／回したあと（大当たり） |
| `plan` | （なし）、`picked` | 選ぶ前（決めて先へが押せない理由が出る）／テーマと司会を選んだ |
| `sponsor` | （なし）、`two` | 選ぶ前／2社選んで、ほかが選べない |
| `news` | （なし）、`scandal`、`found` | 好調（予算が増える）／不祥事（代わり探しの前。残りが0を割りそうな注意）／代わりが見つかった |
| `offer` | （なし）、`sheet`、`over`、`full` | 9月の打診の始め（誰も決まっていない）／ギャラの提示と断られる理由がいちばん多い1人の詳細／予算を超えた（注意が出る）／12組そろった（決めて先へが押せる） |
| `stage` | （なし）、`poor` | 予算に余裕がある／予算が少なく、買えないものが多い |
| `guest` | （なし） | 急な話（呼んだあとの残りが出る） |
| `cut` | （なし）、`done` | 削り方がいちばん多い（司会・歌手・演出・中継・使い回し）／0以上に戻った（決めて先へが押せる） |
| `announce` | （なし） | 12組の組み分けと注目度、他局の反応 |
| `trouble` | （なし）、`nosub` | 降板の知らせと代役の候補／代役の候補がいない（詰めるだけ） |
| `order` | （なし）、`after-dropout` | 最初の曲順（12組）／降板で11組になり、急な話の時刻が出ている |
| `show` | （なし）、`mid`、`ootori`、`done` | 放送開始の前／6組目のあと（グラフの途中）／大トリの直前で接戦／全員のあと（結果へ進む） |
| `result` | （なし）、`warned`、`fired`、`retire` | 続投／目標に届かず（あと1年）／更迭／勇退を選べる（記録の文字がいちばん多い） |
| `ending` | （なし）、`retired` | 更迭で終わり／長く続けて勇退（記録の文字がいちばん多い） |

プレイ中の画面（`title`・`result`・`ending` 以外）は、高さ560でも1画面に収める（`tests/e2e/support.mjs` の `SHORT_SCREENS` に足す。足すのはテストエージェント）。歌手の一覧のように縦に長くなる画面（`offer`）の扱い（一覧の枠の中だけを縦に送るか）は、M2 のそのタスクで PM が完了条件に書く（暫定）。

### 画面側の目印（自己テストが読む）

| 目印 | 中身 |
| --- | --- |
| `data-primary` | その画面でふつうに進む主ボタン（企画書 V1） |
| `data-confirm` | 2回押しのボタン（勇退する・削除など、取り返せない選択）。いちばん下の行に置かない |
| `data-nowrap` | 1行で見せる文字（数値の名前など）。折れたら不合格 |
| `data-name` | 名前（ドパ歌では歌手の名前）。`"clip"` は末尾を「…」で省いてよい小さな枠 |
| `data-allow-overflow` / `data-allow-scroll` | はみ出し／縦に1画面の検査から外す（意図したものだけ） |
| CSS の `--tap-min`・`--fs-min` | タップする場所の最小（44px）と、文字の最小（12px。企画書 U6） |

見本（`listPresets()`）は、開くたびに同じ見た目になるようにする（乱数を固定し、時刻や終わらないアニメーションを入れない。年の進行と本番の自動の進行は、見本では止めておく）。e2e が基準画像と許容0画素で比べる（S-01）。

### URL の引数

| 引数 | 中身 |
| --- | --- |
| `?screen=名前` | その画面を直接開く |
| `?preset=名前` | その画面の見本 |
| `?seed=N` | 乱数のシードを固定する（このとき保存しない） |
| `?selftest` | 画面内の自己テストを走らせる |
| `?sim` | 同じエンジンで数万人分を回し、結果を出す（ドパ歌では M5 で足すか決める） |
| `?name=long` | 名前を、いちばん長い見本にする（ドパ歌では歌手の名前。名前の折れの確認） |

## 9.5 バランス検証の入口

ドパ歌の入口（M1 で dev-engine が作る。名前と中身を変えるときは報告に書く）：

```js
Dopa.sim.decide(state, policy) -> action
//   その state で、policy の AI が選ぶ次の操作（actions(state) の1つ）。純粋な関数（乱数を引かない）。
//   playRun が使い、M2 の画面の見本づくりと、まだ画面のないイベントの仮の進め方（差し替えの回）でも使う
Dopa.sim.playRun({ seed, mode, policy }) -> RunSummary
//   policy：'balanced'（世代のバランスを取って組む）／ 'popular'（人気の上から順に取る）。企画書「バランス設計」
//   RunSummary = { seed, mode, policy, years, ended: 'fired' | 'retired' | 'cap', yearRows: [yearRow] }
//   yearRow = { year, dropout, decidedAtLast, avgRating, target, met, rivalTop, rivalDiff, rank, seconds,
//               cut, cutCount, borrowed, budgetTotal, leftAtStage, leftAtEnd,
//               offers, declines, boom, scandal, guestOffered, guestInvited, heavyTroubles }
//   dropout：その年に出場者の誰かが降板した（重いトラブルが1回以上。企画書 I1）
//   seconds：その年を、考える時間なしで遊んだときの自動の進行と演出の秒数の合計（企画書 I5。下の「秒数の数え方」）
//   cut：その年にケチ進行が起きた。leftAtStage：演出の発注を開いたときの残り（予算が潤沢かの物差し。Q6）
//   cap は無限ループの歯止め（config.sim.yearCap の年数で打ち切った）
Dopa.sim.many({ n, mode, policy, seedFrom }) -> [RunSummary]
Dopa.sim.stats(rows) -> { n, dropoutYearRate, decidedAtLastRate, avgRatingMean, survive5Rate, yearSecondsMax, unfinished,
                          // 参考（不変条件ではない。Q6 の案の材料）
                          cutYearRate, richYearRate, borrowYearRate, metRate, rivalWinRate, rankDist,
                          boomYearRate, scandalYearRate, guestYearRate, declineRate,
                          // 参考（T-117。D-026。他局の年ごとのばらつき）
                          rivalTopMean, rivalTopSd, rivalTopMin, rivalTopMax }
//   rivalTopMean・rivalTopSd・rivalTopMin・rivalTopMax：渡した rows のすべての年（すべての RunSummary の yearRow）の
//   yearRow.rivalTop（その年の他局トップの平均＝rivalAvg のいちばん高いもの）の、平均・母標準偏差・最小・最大。年が1つもなければ どれも 0。
//   年 Y の他局はシードと年だけで決まるので、rivalTopSd は「年ごと（とシードごと）の他局の強さのばらつき」
//   dropoutYearRate → I1、decidedAtLastRate → I2、avgRatingMean（policy 2つの差）→ I3、survive5Rate → I4、yearSecondsMax → I5
//   T-117 から（D-025）：cutYearRate → I6、richYearRate → I7（どちらも balanced の行。不変条件になる）。borrowYearRate は参考のまま（目安 5% 以下）
```

どの policy の行で測るか（暫定。M1 で変えるときは dev-engine が報告に書き、PM がここを直す）：

| # | 測る行 | 理由 |
| --- | --- | --- |
| I1 | `balanced` の行の `dropoutYearRate` | 降板は安定度と勢いで決まり、組み方で大きくは変わらない。ふつうに遊ぶ人に近い `balanced` を正にする |
| I2 | `balanced` の行の `decidedAtLastRate` | 企画書が「世代のバランスを取って組む AI」と名指ししている |
| I3 | `balanced` と `popular` の行の `avgRatingMean` の差 | 企画書のとおり（`balanced` が高い）。差の大きさは M1 で dev-engine が案を出し、PO が決める。→ **D-024** で決定：差（balanced − popular）が 1.0 ポイント以上（`tools/sim.mjs` の境目は T-117 から） |
| I4 | `balanced` の行の `survive5Rate` | 目標の 30〜50% は、うまく組む人が続投できる割合として読む |
| I5 | `balanced` と `popular` の両方の行の `yearSecondsMax` の大きいほう | どちらで遊んでも5分以内でなければならない（上限の条件なので、悪いほうで測る） |
| I6 | `balanced` の行の `cutYearRate`（その年にケチ進行が起きた年の割合） | D-025（予算は「ほどほど」）。10〜30%。T-117 から。ふつうに遊ぶ人に近い `balanced` を正にする（`popular` は予算を見ないので、ケチ進行がいつも多い） |
| I7 | `balanced` の行の `richYearRate`（演出の発注を開いたときの残り `leftAtStage` が、演出を全部買える額＝`config.stage.options` の代金の合計以上だった年の割合） | D-025。20〜40%。T-117 から |

前借り（`borrowYearRate`。ケチ進行の `borrow` を使った年の割合）は不変条件にせず、参考の目安 5% 以下として表の下に出す（D-025）。

**視聴率の式の変更（D-024・D-026。T-117。2026-12-13 に PM が足した）**：イベントと view の形は変えない（値が変わるだけ）。

- 世代の取りこぼし（D-024、企画書4節）：本番に出る出場者（降板した歌手は除き、代役は入れる）が届かない世代が多いほど、自局の視聴率に1以下の係数を掛ける。他局にはかけない。乱数を引かない。届かないの決め方・係数の式・config のキーは dev-engine が決め、PM が T-119 で 3.1節に足す
- 年ごとの他局（D-026、企画書4節）：他局は全体に強くし、裏番組の強さを年ごとに変える。**年 Y の他局の数字（`performed.curve` の `r1`〜`r3`、`showEnded.rivalAvg`、`result.rivals`・`rivalTop`）は、そのプレイの `seed` と年 Y だけで決まり**、プレイヤーの操作・出場者・曲順・出来で変わらない。本筋の乱数（`state.rng`）を引かない（乱数の引く順を変えない）。作り方と config のキーは dev-engine が決め、PM が T-119 で足す
- `Dopa.sim.stats` の参考に、他局の年ごとのばらつきが分かる値を足す（名前は T-117 で dev-engine が決める）
- → T-117 の実装に合わせて、2026-12-13 回44 に PM が書き足した：世代の取りこぼしの式と config は 3.1節の `show.shortfall`、年ごとの他局は 3.1節の `show.rivalYear`、部品の関数は 2節「`Dopa.show` の視聴率と他局の部品」、係数がかかる数・かからない数は 7節の注、stats の参考の名前は上の `rivalTopMean`・`rivalTopSd`・`rivalTopMin`・`rivalTopMax`（上の2つの「PM が T-119 で足す」は、この回で済んだ）

### 2つの AI の決め方（暫定。dev-engine が作りながら変えてよい。変えたら報告に書き、PM がここを直す）

どちらの AI も、`actions(state)` の中から選び、view に出ている数（断られる確率の目安、残り、`canPick` など）だけを見る（state の中の、プレイヤーに見えない値を覗かない）。

| 場面 | `balanced`（世代のバランスを取る） | `popular`（人気の上から取る） |
| --- | --- | --- |
| 予算の使い方（全体） | 予備費（`config.sim.reserve`。予算の合計に対する割合）を残すように使う | 予算を気にせず、いちばんよいものを取る（ケチ進行で削る） |
| 予算会議 | 回す | 回す |
| 企画会議 | テーマは届く世代が偏らないもの（`config.sim` に決め打ち）。司会は予備費を残して払える中で、いちばん視聴率に効くもの | テーマは最初のもの。司会は払える中でいちばん大物 |
| スポンサー営業 | 条件を満たせそうな（`condition` が出場者の作り方と合う）中で、協賛の大きい2社 | 協賛の大きい2社 |
| スポンサーのニュース | 不祥事なら代わりを探す | 不祥事なら代わりを探す |
| 歌手の打診 | 届く世代の足りないところを埋める順に、予備費を残せる範囲で、ギャラは相場どおり。断られる目安が `config.sim.refuseLimit` を超える歌手は後回し | 人気の高い順に、相場どおりで打診（予算を見ない） |
| 演出の発注 | 残りが予備費を割らない範囲で、効き目の大きい順 | 買えるものを高い順に |
| 急な話 | 呼んだあとも予備費が残るときだけ呼ぶ | 払えるなら呼ぶ |
| ケチ進行 | 並びの先頭（失うものの小さい順）から削る | 並びの先頭から削る |
| 出場歌手の発表 | 2つの組の強さ（人気と歌唱力の見込み）の差が小さくなるように入れ替える | エンジンの最初の組み分けのまま |
| トラブル | 代役を立てても残りが0以上なら代役（候補のうち届く世代が近い人）、そうでなければ詰める | いちばん人気の高い候補を代役に立てる |
| 曲順の発表 | 組が交互、同じ世代が続かない、歌唱力の高い歌手を後ろへ | エンジンの最初の曲順のまま |
| 本番 | `perform` を続け、最後に `proceed` | 同じ |
| 結果 | 続投なら `nextYear`。勇退はしない（I4 は続投できる割合を測るため）。更迭なら `toEnding` | 同じ |

- `balanced` と `autoOffer`（おまかせ）を同じ選び方にしない（5節）

### 秒数の数え方（企画書 I5。暫定）

- 1年の秒数 ＝ `advance` の歩みの回数 × その歩みの進み方の秒数（`config.timing.month`・`week`・`day`）＋ イベントが開いた回数 × `timing.eventFlash` ＋ スロットの回数 × スロットの秒数（`timing.budgetSpin`・`offerSpin`・`searchSpin`）＋ `timing.showOpen` ＋ 出場者の数 × `timing.perform` ＋ `timing.result`
- イベントの画面で考える時間は入れない（企画書 I5）。終わりの画面の `finish` は1プレイに1回なので、1年の秒数に入れない
- **材料は `state.counts`**（T-103）：`{ steps: { month, week, day }, opened, spins: { budget, offer, search }, show, performs }`。`steps` は `advance` の歩みの回数をその歩みの進み方ごとに、`opened` は `eventOpened` を出した回数（予定のイベント・勝手に起きたもの・ケチ進行）、`spins` はスロットの回数（予算会議・打診の返事・代わりのスポンサー探し）、`show` は本番に入ったら 1、`performs` は `perform` の回数。年が変わる（`nextYear`）と0に戻る
- **`Dopa.uta.yearSeconds(state)`** が、上の式のとおりに `state.counts` と `config.timing` から1年の秒数を足して返す（乱数を引かない。`show` が 1 の年は `timing.showOpen` と `timing.result` を足し、`performs` × `timing.perform` を足す）。差し替えの回で入口と一緒に `Dopa.engine` に移る
- sim（`playRun` の `yearRow.seconds`）は、年ごとに **`result` の phase で、`nextYear`（または `retire`・`toEnding`）の前に** `yearSeconds` を読む（`nextYear` のあとでは `counts` が空になっている）
- 数え始めるタスク：T-103 で `steps`・`opened`・`spins.budget`・`show` を数えている。`spins.offer` は T-105（打診の返事）、`spins.search` は T-106（代わりのスポンサー探し）、`performs` は T-108（本番）で数え始める。それまでは0のままで、`yearSeconds` はその分を足さない
- `config.timing` の値は M1 では見本の秒数を仮に使う（見本：月 1.1秒、週 0.8秒、日 0.65秒、イベントの知らせ 1秒、本番の1組 4.2秒）。M4 の演出で本物の長さに合わせる

`tools/sim.mjs`（とゲームで足すブラウザの `?sim`）が同じこのコードを使う（`docs/dev-plan.md` 8節）。

測り方の決まり（暫定。M1 で変えるときは dev-engine が報告に書き、PM がここを直す）：

- `tools/sim.mjs` は通常モード（`mode: 'normal'`）で測る。理由：MVP のモードは通常だけ（D-011）で、企画書の不変条件は通常モードで遊ぶ人の体験を言っている
- RunSummary の `ended: 'cap'` で打ち切る年数は `config.sim.yearCap`（T-004 で仮に 50）
- 不変条件の目標の数値（I1 の 20〜40% など）は、`tools/sim.mjs` に直書きせず、企画書の表と数値まで照らせる形にする（宿題 H-003 の (3)。やり方は dev-engine が決める）
- 参考の値（`cutYearRate` など）は、表の下に「参考」として出してよい。最後の「結果:」の行の数には入れない

### tools/sim.mjs の出力の約束（D-007。T-006・T-007）

- 不変条件ごとに、判定は「合格」「不合格」「未測定」の3つ。**「未測定」にしてよいのは、エンジンに上の入口（`Dopa.sim.playRun`）がまだないときだけ**（理由も出す）。入口があるのに測れない不変条件は「不合格」にする
- 最後の行は `結果: 合格数/全体 合格`。未測定があれば、その後ろに `（未測定 n：I1〜I5）` のように番号を足す
- 最後の行の前に、未測定があれば `未測定の理由: …`、不合格があれば `不合格の理由: …` の行を出す
- 終了コード：0 全部合格／1 1つでも不合格／2 道具の失敗／3 不合格はないが未測定がある
- `tools/gate.mjs` は、終了コード3を「合格」と書かず、「回していないもの」に未測定の番号と理由を出す（T-007）
- **T-117 から（D-024・D-025。2026-12-13 回44 に PM が足した）**：
    - 不変条件は **I1〜I7**（表は7行）。最後の行は `結果: n/7 合格`、未測定の番号は `（未測定 n：I1〜I7）` の形
    - 不変条件の表の下の **policy ごとの表**の列：policy、n、降板の年、最後で決着、平均視聴率、5年続投、1年の最長秒、**ケチ進行の年**（`cutYearRate`）、**潤沢な年**（`richYearRate`）、打ち切り（太字の2つを T-117 で足した）
    - **参考の表**から `cutYearRate`・`richYearRate` を外した（I6・I7 になったので、不変条件の表と policy ごとの表に出る）。前借りの行は「前借りした年（目安 5% 以下）」（`borrowYearRate`。D-025。参考なので最後の行の数に入れない）。他局の4つ（`rivalTopMean`「他局トップの平均（年ごとの平均）」、`rivalTopSd`「他局トップの平均の年ごとのばらつき（標準偏差）」、`rivalTopMin`「他局トップの平均の最小」、`rivalTopMax`「他局トップの平均の最大」）を足した。上の「測り方の決まり」の参考の例の `cutYearRate` は、T-117 からは参考ではなく I6

## 10. 変えるとき

この約束を変えるときは、PM の承認が要ります（`CLAUDE.md`）。足すだけなら PM が書きます。消す・意味を変えるときは、PO がシニアPMに相談して決めます（`docs/dev-plan.md` 6節）。変えたら、この文書と `docs/decisions.md` の両方を直してから、エンジンとUIの担当に伝えます。

2026-12-13 の書き直し（3節〜9.5節）は、企画書 0.2（D-010〜D-018）に合わせるための PO の依頼によるもの。消した約束（季節のスピン、12月のトラブルの抽選、`casting`・`trouble`・`season` の画面、1組1タップの本番、4.1節の20タップ）は、どれもエンジンに実装される前だった（`config.js` の名前の骨組みだけ。M1 の T-101 で直す）。

## 付録：見本のゲームの約束（いまの `src/` が従うもの。M2 の最初の差し替えの回で消す）

テンプレートの見本のゲーム（能力3つ・10スピンで総合を目標まで上げる）の約束です。`tests/engine/engine.test.js` などがこれを確かめています。

- 入口：3節と同じ4つ。`create` の options は `seed`、`mode`（`'normal'` / `'easy'`）、`name`（空なら `config.player.defaultName`）
- 局面：`play`（画面 `play`、操作 `spin`）→ `result`（画面 `result`、操作 `finish` を1回だけ）
- イベント：`reelStopped`（`ability`、`tier`、`growth`、`before`、`after`、`rankUp`）、`gameOver`（`cleared`、`total`）、`finished`、`rejected`（`reason`）
- view：`{ phase, version, mode, modeLabel, name, turn, turns, turnsLeft, abilities: [{ key, label, value, rank, delta }], total, totalRank, goalTotal, result: { cleared, total, totalRank } | null }`
- 保存：`Dopa.save.toRecord(state)`（クリアしていなければ null）、`serialize(records)`、`parse(string) -> { records, broken }`
- バランス検証：`Dopa.sim.playOne({ seed, mode })`、`many({ n, mode, seedFrom })`、`stats(rows) -> { n, clearRate, totalMean, spinsMin, spinsMax, unfinished }`
