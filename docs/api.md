# ドパ歌 エンジンとUIの約束

持ち主：PM（変えるときは PM の承認が要る。`CLAUDE.md`）。

更新：2026-12-27（**シニアPM の相談の結果（D-108）を 13節に写した**。PM。13.2 の天井と候補が尽きたとき、13.3 の `pity`、13.4 の `pity`、13.6 の `power`・`chance`、13.7 の50%の能力・接戦・土台、13.8 の `resume`、13.9 の sim。`src/engine/gacha.js` の関数を 13.10 に足した）

更新：2026-12-27（**計画：M8 ガチャで決める1年**。PM。企画書17.7・D-106 の約束の**案**を 13節に新しく書いた。予算・声がけ・打診・曲順・ケチ進行・縛りの節に「M8 で廃止」を付けた【変える】）

更新：2026-12-26（**計画：歌手選びを1年の4回に分ける**。PM。企画書16.12・D-093 の約束の**案**を 12.12 に足した。出演交渉を年3回にし、打診を10月へ、`board` を縮め、作戦をなくす【変える】。12.11 の作戦・上の板・札の view は使わなくなった）

更新：2026-12-26（**計画：根拠を見て選べる出演交渉**。PM。企画書16.10・D-090 の約束の**案**を 12.11 に足した。12.9 の `pickTier`・おすすめ・おまかせを置きかえる【変える】。12.10 の古い数（`clamp`・大トリ一本勝負・空気・4組以上・歌い出し勝負・平成の相手・`hitWeight`）を config に合わせた）

更新：2026-12-24（**歌手選び・履歴の大事さ・スポンサーの縛り・おすすめを実装に合わせた**。PM。T-609・T-707〜T-708・T-716〜T-719。11.4・12.5・12.9 を実装の形に書き直して「案」を外し、11.5 と、12.2・12.3・12.7 の置き換わった文を消した。11.3 (r1) のおすすめ、12.4 の宣言の確率、9節の「歌手選びの画面と部品」、9.5節の「M6・M7 で足した・なくしたもの」。10節の終わりにまとめた）

更新：2026-12-24（**M7 の計画：歌手選びは1枠3人まで**。PM。企画書16.8（ユーザーの決定 D-086）の約束の**案**を 12.9 に足した。12.2・12.3・12.7 と7節の `offer`・`booking` の選び方を置き換える【変える】。10節の終わりに変えるところをまとめた）

更新：2026-12-22（**M7 の計画：声がけ制**。PM。企画書16節（ユーザーの決定 D-073）の約束の**案**を、新しい12節「声がけ制の約束の案」にまとめて足した（どれも「案」の印付き。実装はまだない）。育成スピンを外す（【変える】12.1）、声がけ会議（12.2）、約束を守る・破る（12.3）、謹慎と引退宣言（12.4）、スポンサーの縛りを声がけに寄せる（12.5。11.5 を置き換える）、保存（12.6）、sim の2つの AI（12.7）、タップ（12.8）。11.3 の `train` の行と 11.5 は12節で置き換える。PO の判断（`docs/backlog.md` の「PO の判断（回400）」）で推奨と違うものが決まったら、回402 の pm が直す。実装のあと回484 の pm が「案」を外して各節に写す）

更新：2026-12-20（**回320-1 タップの手当て**。PM。11.3 に (r3)（知らせだけの画面に、打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとを足す）と (r4)（操作 `autoCut`＝おまかせで削る）の**案**を足し、(r2) の `cut` の注と秒数の行を合わせた。どれも【足す】（いまある操作・view の意味は変えない。`autoCut` は `actions()` の並びのいちばん後ろ）。実装は T-619（dev-engine）・T-620（dev-ui）。PO の判断 (k2)(k3)（`docs/backlog.md` の M6「タップの手当て（回320-1）」）が (b) なら、その分を消す。回362 の pm が実装に合わせて案の印を外し、4節・5節・9.5節に写す）

更新：2026-12-19（**M6 の計画**。PM。企画書15節（テストプレイからの改善。issue #1〜#7）の約束の**案**を、新しい11節「M6 の約束の案」にまとめて足した（どれも「案」の印付き。実装はまだない）。【足す】ものと、約束の意味を変える【変える】もの（11.3 の開いたときのおすすめの選択、11.5 のスポンサーの縛り）を分けて書いた。【変える】ものは PO がシニアPM に相談して決める（`docs/backlog.md` の M6 の回301）。ほかの節はまだ書き換えていない（回362 の pm が実装に合わせて写す））

更新：2026-12-16（**D-061 の T-521 の案**。PM。ユーザーの返事 Q2「代役の候補に違いを出す」（D-061）と、PO が 49fabe2 で直した企画書の「歌手のトラブル」の行から、T-521 の約束の**案**を足した（どれも「案」の印付き。実装はまだない。回293 の pm が実装に合わせて印を外す）。(1) **3.1節**：`trouble.substitute` に `kinds`・`spareLabel`。(2) **5節**：代役の候補の決め方（「ギャラの安い順に `candidates` 人」を、性格の違う枠（`cheap`・`popular`・`fill`）と埋めの `spare` に変える）。**これは約束の意味を変える**ので、PO にシニアPM への相談を頼んだ（`docs/backlog.md` の割り当て表の回228）。(3) **7節「view の書き足し（M5。T-521。案）」の (o3)**：`trouble.candidates[].kind`・`kindLabel`（足すだけ）。(4) **9.5節**：AI の「トラブル」の方針の文は変えない注。state のキーは足さない（`v` は 1 のまま）。乱数を引かない。あわせて M5 の案の「回290 の pm」を、回の番号を直した `docs/backlog.md` に合わせて「回293 の pm」にした。コミットは PO）

更新：2026-12-16（**M5 の計画**。PM。M5 の約束の**案**を足した（どれも「案」の印付き。実装はまだない。実装のあと M5 の記録の回（回290）の pm が実装に合わせて印を外す）。足すだけで、いまある約束の意味は変えていない。(1) **7節「view の書き足し（M5。T-502。案）」**：(o1) `show.winner`・`show.winnerLabel`（宿題 H-052 (4)）、(o2) `budgetMeeting.leftAfter`（宿題 H-034 (3) の見出しのため）。(2) **8.1節**：`resume` が `choices` の形も見る（宿題 H-054 (2)）。state のキーは足さない（`v` は 1 のまま）。乱数を引かない。コミットは PO（回223））

更新：2026-12-16（回221。**T-410 の記録：M4 の約束を実装に合わせ、「案」の印を外した**。PM。T-401〜T-409 の実装（`src/engine/config.js`・`singers.js`・`show.js`・`save.js`、`src/ui/fx.js`・`sound.js`・`storage.js`・`app.js`・`screen-*.js`）を読み、M4 の各回の dev-engine・dev-ui の報告（回185〜216）の「api.md に足してほしいもの」と、宿題 H-046 (3)・H-047 (1)・H-048 (3)・H-049 (8)・H-050 (7)・H-051 (8)・H-052 (11)・H-053 (8)・H-054 (5) の注を入れた。M4 の11見本は、エンジンと画面のファイル（selftest を除く）を node の vm に読み込んで作り、シードと日付と中身が 9節の表のとおりなこと、41見本・58対象を確かめた（何も書き換えていない）。(1) **3.1節**：M4 の6行の案の印を外し、`timing` のキーの並びと「`Object.keys(config.timing)` を秒数として回さない」注、T-409 で値を変えず `tests/engine/config.test.js` が値を固定したことを足した。(2) **4.1節**：M4 の注を確定にし、`year`・`show` の行の早送りの倍率の置き場所を `config.timing.fastForward` に直した。本番の最後の組のリールのあいだだけ主ボタンが「結果へ」（FX3 の例外。D-057 (1)）。(3) **7節「view の書き足し（M4）」**：案の印を外し、(n1) の式と (n2) のキーの並び。(4) **8.1節**：`resume` の確かめる順の 3 に入れ子の形（T-409。宿題 H-043）、「限界」の段落を分け直した。(5) **8.2節**：案の印を外し、読めない `prev`・`best` の決まり、画面の `ui.app.record`・`ui.recordNews`。(6) **9節**：「演出・音・振動（M4）」の案の印を外し、入口を実装に合わせた（足したもの：`ui.motion.active`・`begin`・`end`、`ui.reel.cancel`・`spinning`・`spin` の `opts`、`ui.sound.created`・`tapped`・`names`、`cue` の戻り、`ui.music` の `keys`・`maxSeconds`・`range`・`compose` の戻り・`play` の動き、`ui.vibe.supported`・`patterns`、`ui.store` の `prefsKey`・`applyPrefs`・`togglePref`、`ui.titleFace`、`ui.yearRun.state().flash`、`ui.showRun` の書き足し、`ui.recordNews`・`ui.app.record`）。演出と音・振動の表（FX8）、画面ごとの目印、M4 の11見本の作り方とシード、M4 の終わりの数（17画面・41見本・58対象・`SHORT_SCREENS` 14画面・基準画像 277枚）、`ui.phrases` を使うところ（4か所）、M4 で足したファイル（`fx.js`・`sound.js`）。(7) **9.5節**：M4 の注を確定にし、T-409 で `timing` を変えなかったこと、式と画面の秒数の違い（おまかせの打診、ケチ進行の知らせ）は式が長い安全側であることを足した。(8) **10節**：この回の段落。エンジンと UI の約束（3節〜8節）の意味を変えたものはない。コミットは PO（回221））

更新：2026-12-15（**M4 の計画**。PM。〔回221 で実装に合わせて案の印を外した。上の行〕M4 の約束の**案**を足した（どれも「案」の印付き。実装はまだない。実装のあと M4 の記録の回（回221）の pm が実装に合わせて「案」を外す）。(1) **3.1節**：`timing.fastForward`・`reducedMotion`・`effectKeys`・`reelStagger`・`gradeSpin` と `sound.tunes` の行（T-401）。(2) **4.1節**：M4 の演出でもタップの数を変えない注と、`FAST_FORWARD` を config に移す案（D-048 (8)）。(3) **7節「view の書き足し（M4。T-401）」**：`singer.tune`、`show.slots[].time`・`show.guestAt`（宿題 H-039 の (2)）。(4) **8.2節**：`Dopa.save.newBest`（最高記録の更新の知らせ。PO の判断 (12)）。(5) **9節「演出・音・振動（M4）」**：`ui.motion`・`ui.reel`・`ui.sound`・`ui.music`・`ui.vibe`・`ui.store` の設定、演出の決まり（結果を変えない、主ボタンを止める演出の秒数は config、タップを増やさない、見本は静止画、見本と自己テストでは鳴らさない、動きを減らす設定、早送り）、目印 `data-reel`・`data-fx`・`data-sound`・`data-vibe`、見本の表の M4 の行、M4 のあとの数（17画面・41見本・58対象・277枚）。(6) **9.5節**：M4 で画面が秒数を本当に使うこと、式は変えないこと。消した約束・意味を変えた約束はない（`ui.pace.fastForward` は名前と意味のまま、値の置き場所だけが config に移る）。`docs/backlog.md` の「M4 演出」の節と合わせて読む。コミットは PO（回184。M3 の D-050 (6) と同じ形）。

更新：2026-12-15（回182。**T-308 の記録：M3 の約束を実装に合わせ、「案」の印を外した**。PM。T-301〜T-307 の実装（`src/engine/save.js`・`show.js`・`uta.js`・`config.js`、`src/ui/app.js`・`storage.js`・`screen-title.js`・`screen-year.js`・`screen-show.js`・`screen-meeting.js`・`screen-result.js`）を読み、M3 の各回の dev-engine・dev-ui の報告の「api.md に足してほしいもの」と、qa（回156・160・163・167・174・178・181）の「api.md に直してほしいところ」を全部入れた。見本の47対象は、エンジンと画面のファイル（selftest を除く）を node の vm に読み込んで作り、シードと年が 9節の表のとおりなことを確かめた（何も書き換えていない）。(1) **3.1節・3.2節**：state の形の版の定数 `config.storage.stateVersion`（いまは 1。`create` が入れ、`toRun`・`resume` が読む）。(2) **4.1節**：知らせのある4月1日の注を確定にし、何も起きない年のタップを D-051 の実測（1年目 19、2年目以降ほぼ 20、続きからで始めた年は 19）に直した。(3) **7節**：「view の書き足し（M3）」の案の印を外した。(m1) の古い注を外し、(m2) の丸めを実装（`Dopa.money.left` と同じ 0.1億円）に直し、払えない司会の見せ方と (v1) の代役の注を足した。(4) **8節・8.1節**：`run` を消す時点（ending に着いたとき＝`gameOver`。D-050 (4)）と「`finish` では書かない」を確定にした。`toRun`・`resume` の決まり（年の始めの8条件、数の比べは厳密、46キーの値の種類＝`RUN_SHAPE`、確かめ方と限界）、`v` を上げる決まり、`ui.store` の道具（`loadRun`・`saveRun`・`clearRun`・`saveEnd`）、書く・読む時点、「続きから」は保存を書き直さないこと、守りが効くとき（D-052・D-053）を実装に合わせた。(5) **9節**：`ui.act`（保存の時点と守り）、M3 で足した道具（`ui.startGame`・`ui.resumeGame`・`ui.abandon`・`ui.app.live`・`ui.app.abandoned`・`ui.titleRun`・`ui.pickCost`・`ui.phraseParts`・`ui.phrases`）、`ui.route` と `ui.newYearNotice.take` の state null、知らせで止める、本番のトリ・大トリを view から読む、`ui.fmt.money` の「−」、画面と見本の表（30見本・47対象・225枚）と「M3 で決まった見本」の表。(6) **10節**：この回の段落。意味を変えたのは、M3 の計画で PO が決めた `run` を消す時点（D-050 (4)）と、9節の `ui.act` の動き（UI の中の約束）だけ。コミットは PO（回182））

更新：2026-12-15（**M3 の計画**。PM。〔回182 で実装に合わせて案の印を外した。上の行〕M3 の約束の**案**を足した（どれも「案」の印付き。実装はまだない。実装のあと回182 の pm が実装に合わせて「案」を外す）。(1) **4.1節**：年をまたいだ知らせのある4月1日は `year` を止めて始め、その年は `year` が1タップ（宿題 H-040 の (1)。T-302）。(2) **7節「view の書き足し（M3。T-301）」**：`show.toriIndex`・`ootoriIndex`（宿題 H-039 の (1)）、`plan.hosts[].leftAfter`・`plan.leftAfter`（宿題 H-034 の (2)）。(3) **8節**：D-004 の段落の `run` を消す時点を `finish` から ending に着いたとき（`gameOver`）に直す案（宿題 H-040 の (2)。`docs/backlog.md` の M3 の PO の判断 (4)）と、**8.1節「続きからと保存の時点（M3）」**（`toRun`・`resume` の決まり、state の形の版 `v`、画面が書く・読む時点、タイトルの「続きから」）。(4) **9節の画面と見本の表**：`title:resume`（T-304）、`plan:tight`・`result:penalty`（T-306）。(5) **10節**：この回の段落。足しただけ。ただし 8節の「`run` を消す時点」は、まだ実装のない文の意味を変える（10節の段落）。PO の判断で確定する。コミットは回154 の PO（M3 の PO の判断 (6)））

更新：2026-12-15（回149。**M2 の画面と見本の表・記録の整え、宿題 H-038**。PM。T-206〜T-210 の dev-ui の報告（回129・133・137・141・145）の「api.md に足してほしいもの」と、qa の報告（回131・135・139・143・147）の指摘から、`src/ui/app.js`・`screen-*.js`・`storage.js`・`src/ui/order.json`・`src/styles/`・`tests/e2e/targets.json`・`tests/e2e/support.mjs` を読んで事実に合わせた。見本は 44対象すべてを、エンジンと画面のファイル（selftest を除く）を node の vm に読み込んで作り、シードと日付が各報告と同じことを確かめた（何も書き換えていない）。(1) **4.1節**：`FAST_FORWARD` の置き場所は `app.js` の `ui.pace`（T-209）。`show` の行に本番の自動の進みの秒数。(2) **9節「画面の作りの形」**：`app.js` に足した・移した道具（`ui.run`・`ui.primaryRow`・`ui.at`・`ui.openAt`・`ui.presetAt`・`ui.findActionWith`・`ui.onNewGame`・`ui.pace`・`ui.newYearNotice`・`ui.fmt.points`、`ui.drive(until, pick?)`）、画面のファイルにある道具（`ui.yearRun`・`ui.showRun`）、**T-210 で消した `PROVISIONAL`・`ui.provisionalPhases`**、**`ui.route` の動きの変わり方**（操作を出さない。画面のない phase は例外）、「`app.js` を変えてよい範囲」の 1 は T-210 で済んだこと、ファイルの一覧（M2 の終わり）、`.pick*`・`.blockers` は `screens.css`（T-206）、縦に長い一覧の作り（`train` で決め `offer` が合わせた）、本番の自動の進み。「仮の進め方」の段落は T-210 でなくした記録にした。(3) **9節「ドパ歌の画面と見本」**：表を実際の `listPresets()` と `tests/e2e/targets.json`（44対象）に合わせ、見本の作り方の決まり（シード、`PRESET_TRIES`、`popular` の AI も使ってよい＝T-208 の `cut`）と、「T-206〜T-210 で決まった見本」の表を足した。(4) **9.5節**：`decide` の注（仮の進め方は T-210 でなくした）、「秒数の数え方」に本番の画面の秒数（全員まで 48.0秒、式は 52.2秒。回143 の qa が認めた数え方の違い）。(5) **10節**：この回の段落。どれも **UI の中の約束**（9節の頭）の書き足し・実装に合わせた直しで、エンジンと UI の約束（3節〜8節の入口・操作・イベント・view の形と意味）は変えていない。コミットしない（PO が入れる））

更新：2026-12-15（回128-1。**宿題 H-033：T-204 の実装と T-205 の画面に合わせた書き足し・書き直し**。PM。回122 の dev-engine と回125 の dev-ui の「api.md に足してほしいもの」、回123・回127 の qa の指摘から、`src/engine/`（`util.js`・`train.js`・`singers.js`・`casting.js`・`uta.js`）と `src/ui/`（`app.js`・`screen-meeting.js`・`selftest-meeting.js`）、`src/styles/` を読んで事実に合わせた。(1) **2節**：`Dopa.util` の注（T-204 で `show`・`average`・`logistic`・`keyed` を消した＝H-030。残るのは `clamp`・`find`・`clone`・`round`）、`Dopa.singers`・`Dopa.train` の表の行、`Dopa.train.view(state, list)` と `Dopa.train.rows(list)`、`shortfallCut` を `generationPick` が呼ぶ（H-021）、「T-204 の部品（案）」を「T-204 で決まった部品」に（`rankUpChance` は丸めず、役の確率は prob の合計で割る。`createRoster(rng, { longNames })` と配り方。(v5) は uta.js の中の関数）。(2) **3節**「`longNames` の決まり」：配り方が決まり、いまの config ではどのシードでも同じ24個の名前になること。(3) **7節**「view の書き足し（T-204）」：実装に合わせた（`rankUp.p` は丸めない＝画面は `pLabel` を使う、(v3) の `leftAfter`・`over` は view の `offer.rows` にだけ入り `Dopa.casting.refusal` の戻りと `offered` イベントには入らない、(v5) は uta.js の中の関数で出す）。(4) **9節**「画面の作りの形」：T-205 で `app.js` に足した `ui.eventHead`・`ui.findAction`、共通の CSS（`.ev-*`・押せないボタン）、`PROVISIONAL` の一覧（12個）、**画面のタスクが `app.js` を変えてよい範囲**（「PROVISIONAL の1行だけ」を、共通の道具を足せる形に直した）、「T-205 で決まった見本」（`budget` の（なし）は2年目、`first`、`spun` は seed 3）。どれも足した・実装に合わせて直したもので、**エンジンと UI の約束（3節〜8節の入口・操作・イベント・view の形と意味）は変えていない**（10節の段落）。コミットしない（PO が入れる））

更新：2026-12-14（回121。**T-204 の約束と T-203 の残り**。PM。足しただけ（消した約束・意味を変えた約束はない）。(1) **T-204**（実装は回122 の dev-engine。まだ実装はない）：`docs/backlog.md` の「T-204 の完了条件」の約束の案 (v1)〜(v7) を、7節の「view の書き足し（T-204）」（`singer.dropped`、`train.rows`、`offer.rows[].refusal.<fee>.leftAfter`・`over`、`news.leftAfter`・`toCut`、`trouble.candidates[].leftAfter`・`trouble.countAfterShrink`、`cut.options[].leftAfter`）、3節の `create` の options の `longNames`、2節の「T-204 の部品（案）」、9節の「URL の引数」の `?name=long` の行に書いた。名前は暫定で、dev-engine が変えたら報告に書き、PM が直す。(2) **T-203 の残り**（回117 の dev-ui の報告と回119 の qa の「api.md に足してほしいもの」。`src/ui/app.js`・`screen-year.js`・`screen-title.js` を読んで合わせた）：9節に「画面の作りの形（T-203 から）」、9節の見本の表の `year` の行と、その下の「T-203 で決まった見本」、4.1節の `year` の行に早送りの倍率（画面側の定数 `FAST_FORWARD`。D-048 (8)）。コミットしない（T-204 の分も T-203 の分も、回124 の T-204 のコミットに入れる））

更新：2026-12-14（回114。**T-201（差し替えの回）の分**。PM。回112 の dev-engine の報告の「api.md に足してほしいもの」と回113 の qa の判断から、D-009 と M2 の材料で決まっていた片付けを書いた。(1) 2節：名前空間の表から `Dopa.slot` を消し、`Dopa.util` の中身からランクを外し、`Dopa.engine` は `uta.js` に置いたドパ歌のエンジンにした。「M1 のあいだだけ使う仮の名前空間」（`Dopa.uta`）の表と注、`many`・`stats` の「policy なしは見本の形」の注、「見本のファイルは足すだけ」の注を消した。`order.json` の T-201 からの並びと `Dopa.util` の中身を書いた。(2) 3節：「M1 では `Dopa.uta` と読む」を消し、`create` の options の `mode` を `config.modes` が通常だけになった形に直した。(3) 3.1節：`version`（'0.2'）と `storage`（`key` だけ）と `modes` を書いた。3.2節の `game` の行に、T-201 のあとも `'uta'` のままを書いた。(4) 7節：view の `version` は '0.2'。(5) 8節：「いまの実装」の段落と「M1 では toBest・mergeBest だけ」を、format 2 の `serialize`・`parse` の決まりに書き換えた（JS の null・undefined は保存なしで broken false、空文字と文字列 'null' は broken。回113 の qa の判断）。(6) 9.5節：`stats([])` はドパ歌の形で率は 0、見本の `playOne` はない。`yearSeconds` は `Dopa.engine` に移った。(7) 付録「見本のゲームの約束」を消した（中身は git の履歴。f701470 より前）。どれも D-009 で決まっていた入れ替えと、見本の約束の削除で、**ドパ歌の約束の意味は変えていない**（10節の段落）。コミットしない（回115 の PO が T-201 の退避のコミットに入れる））

更新：2026-12-14（回108。T-155（M1.5 の検証）の qa の食い違いの一覧の 1 を直した。PM。2節の `Dopa.train.season(seasonKey)` の戻りを `| undefined` から、実装（`src/engine/train.js` が `Dopa.util.find` で引き、ない季節のキーなら `null`）どおり `| null` にした。書き違いの直しで、ルールと実装は変わらない。ほかの約束に食い違いはない（qa の一覧）。コミットは PO）

更新：2026-12-14（回106。M1.5 の記録の整え。PM。足しただけ（消した約束・意味を変えた約束はない）。(1) 3.1節の「値は config を見る」の段落に、T-154（調整。D-046）で動かした値（`train.outcomes` の `prob` と `popularity`、`producer.rankBorders.S`・`A`）もキーと形は変わっていないことを足した（T-154 の dev-engine の報告の「api.md に足してほしいもの」。回98 は PO の判断で飛ばしたので、ここで足した）。(2) 回96 で PO が決め直した育成スピンの細部（D-045：日は 5月26日・8月20日・10月5日のまま、降板した歌手も秋の育成スピンで選べる。確率は歌手によらない・上げるのは人気と話題性だけ、も実装のまま決めた細部に入ると PM は読んだ）と、T-154 で役の値が決まったこと（D-046）の印を、3節の役の行・3.1節の `calendar.eventDates` と `train` の行・5節「育成スピンの決まり」（選べる歌手・役・決まった中身の日）に足した（「暫定」「回96 で PO が決め直してよい」の文は残し、後ろに決まったことを書いた）。コミットは PO。T-155 の検証（回107）がこの版を `src/engine/` と突き合わせる）

更新：2026-12-14（回93。T-153 の実装（dev-engine。WIP 3cf7cb3）に合わせて、回90 で「暫定」「案」「dev-engine の案」と書いたところを、**T-153 で決まった中身**に直した。PM。`src/engine/train.js`・`uta.js`・`sim.js`・`config.js`・`rng.js`、`tools/sim.mjs` を読み、エンジンを node で読むだけで回して突き合わせた。(1) **5節「育成スピンの決まり」の乱数の誤りを直した**：回90 の「`Dopa.rng.between` は幅が1つでも1つ引く」は誤り（`between(min, max)` は max ≤ min のとき乱数を引かない。T-101 からそう）。育成スピンの幅は `between` を使わず、`train.js` の `drawIn`（`next()` を必ず1回）で引く。順は weighted（役）→ 人気の幅 → 話題性の幅の3つのまま。(2) 3.2節 `event` に `scheduled`（予定のイベントのキー。phase の名前と違うときだけ持つ）を書いた。(3) 2節に `Dopa.train`（`train.js`。`order.json` では `growth.js` の後、`uta.js` の前）と部品を足した。(4) 3.1節の `train` の形・texts のキー・`timing.trainSpin`、3.2節の `train`、6節の `trainSpun.changes` と履歴の文、7節の view の `train`、9.5節の2つの AI の決め方・`yearRow`・stats・`tools/sim.mjs` の行を、決まった中身にした。**降板した歌手も秋の育成スピンで選べる**ことは、PO の判断で暫定のまま（回96 で PO が決め直す）。消した約束・意味を変えた約束はない（10節の段落）。**コミットしない。T-153 のコミット（回96）に入れる**）

更新：2026-12-14（回90。D-041（春・夏・秋の育成スピン。ユーザーの決定）の約束を **T-153 の分**として書いた。PM。`docs/backlog.md` の「T-153 の完了条件」の約束の案、D-041・D-044（PO の判断 (1)(3)(7)）、企画書2節・5節・11節・12節から。**実装はまだない**。決まっていない中身は「暫定」「dev-engine の案」と印を付けた（T-152 の回85 と同じ扱い。実装のあと、dev-engine の報告に合わせて回93 で直す）。書いたところ：3節の名前の表（予定のイベントを11個に。季節・育成スピンの役の行を足した）、3.1節（`train`・`timing.trainSpin`、`calendar.eventDates` は11個）、3.2節（`train`、`event` の予定のイベントのキー、`done`、`counts.spins.train`）、4節の phase の表に `train`、4.1節（`train` の行、最少のタップ 13 → 19）、4.2節（毎年かならず開く予定のイベントを11個に）、5節（`spinTrain`、`actions()` の表の `train` の行、「育成スピンの決まり」）、6節（`trainSpun`、`eventOpened`・`eventClosed` の key が `train`、並び）、7節（`train`、`next`）、9節の画面と見本の表に `train`、9.5節（`yearRow`・stats の参考、2つの AI の表の行、秒数の数え方、`tools/sim.mjs` の参考の行）。**約束の意味を変えた**ところ（4.1節の最少のタップ、4.2節の毎年開く予定のイベントの一覧、3節の予定のイベントの行、予定のイベントのキーと phase の名前が同じでなくなること）の理由と扱いは 10節の段落（D-044 の (3)：シニアPMへの相談は省く）。乱数：育成スピンは `nextYear` の (2) の順（between ×3 → next を捨てる。T-152）を変えない。**コミットしない。T-153 のコミット（回96）に入れる**）

更新：2026-12-14（回87。T-152 の実装（dev-engine。8f2da3b）に合わせて、回85 で「案」「dev-engine が決めてよい」と書いたところを、決まった中身に直した。PM。`src/engine/singers.js`・`growth.js` を読んで突き合わせた。(1) 4節「`nextYear` のときに起きること」の (2) の乱数の順を「歌手ごとに between → between → between → next（使わずに捨てる）」に直した（T-151 と同じ数）。(2) 2節の部品を `feeAt(popularity, buzz, tier, jitter)`（乱数を引かない）・`drawFeeJitter(rng)`（float を1つ）・`feeOf(rng, …)`（前と同じ形。中身は drawFeeJitter → feeAt）にした。(3) 3.1節：`singer.fee` のキーは変わらない、と書いた。(4) 3.2節：個人差のキーを `feeJitter` に決めた（丸めない数、`fee` のすぐ後ろ、view に出さない、キーのない歌手は個人差 0）。(5) 4節「ギャラの相場が毎年動く決まり」：年をまたいだ比べ方は「相場を決めた時どうし（年の始め → 次の年の始め）」と書き足し、暫定の中身を決まった中身に書きかえた。回85 で書いた意味の変更（D-043）の中身を確かめて決めただけで、新しく意味を変えた約束はない（10節の段落）。**コミットしない。T-152 のコミット（回90）に入れる**）

更新：2026-12-14（回85。D-043（ギャラの相場が人気の上下に合わせて毎年動く。ユーザーの決定）の約束を **T-152 の分だけ**書いた。PM。**約束の意味を変えた**：4節「`nextYear` のときに起きること」の (2) の「ギャラの相場は引き直す」を「人気・話題性・格から決め直す（毎年の乱数を引かない）」にし、乱数の順から歌手ごとの float（ギャラの spread）を外した（案）。2節の `Dopa.singers.feeOf` の「年をまたいで引き直すとき」と、3.1節の `singer.fee.spread` の意味（生まれのときだけ引く個人差の幅）も変わる。足したもの：4節の「ギャラの相場が毎年動く決まり」（守る約束と、dev-engine が決めてよい暫定の中身を分けた）、3.2節の歌手の個人差のキー（案）、4.2節の「年の途中ではギャラの相場を動かさない」、7節の `singer.fee` の注。理由と扱いは 10節の段落（D-044 の (3)：シニアPMへの相談は省く）。**コミットしない。T-152 のコミット（回90）に入れる**）

更新：2026-12-14（回80。M1.5 の計画。D-042（勇退の条件を緩める。ユーザーの決定）の約束を **T-151 の分だけ**足した。PM。3.1節の `producer` の行に `retireNeedsMet`、5節の「勇退の条件」に「（`retireNeedsMet` が true なら）その年に目標に届いた」の条件と D-042 の値、9.5節の `yearRow.canRetire` と stats の参考 `retireYearRate`・`retireRunRate`、`tools/sim.mjs` の参考の表の2行。どれも足しただけ（読み方は 10節の段落）。**回80 の計画のコミットには入れず、T-151 のコミット（回85）に入れる**。D-041（育成スピン）・D-043（ギャラ）の約束は、それぞれの実装の前の pm の回（回90・回85）で書く）

更新：2026-12-14（回78。T-116（M1 の検証）の qa が見つけた軽い食い違い3つを直した。PM。(1) 8節 `Dopa.save.parse` の行に「差し替えの回で見本の形から変える」の印と、いまの実装（見本の `{ records, broken }`）の注を足した。(2) 3.2節の state の内部の表に、足りなかった `v`・`game`・`relations`・`nextSingerId`・`budgetPenalty`・`done`・`event`・`meeting`・`money`・`feed` を `src/engine/uta.js`・`money.js`・`singers.js`・`calendar.js` を読んで足し、M3 の `toRun`・`resume` が読む形として使うことを書いた。(3) 4.4節の最後の行「（詰めたときは 0）」に、代役のギャラが 0 という意味で、詰めたときの `eventClosed.delta` は戻った出演料の＋になる読み方を足した（`trouble.js` の `resolve` で確かめた）。どれも足しただけで、消した約束・意味を変えた約束はない）

更新：2026-12-14（回68。T-121（調整2。4432881）のあと。PM。3.1節の「値は config を見る」の段落に T-121 で動かした値のキーを足した（足しただけ。キーと形は変わっていない。意味を変えた約束はない）。T-121 の読み方は `docs/decisions.md` の D-037）

更新：2026-12-13（回63。T-120 の実装（125109d）に合わせて書き足した。PM。5節の「おまかせの選び方（D-034。T-120 から）」の世代の分がねらう世代を、dev-engine が変えた暫定の式（**見込みでも届かない世代**）に直し、「少なくとも1組」を「見込みで届かない世代があるときに1組」と読むことを書いた（**D-036**＝PO の仮の判断。読み方の扱いは 10節の段落）。2節の `Dopa.casting` に T-120 の部品 `lacking`・`outlookCoverage`・`outlookLacking`・`shortfallCut`・`generationPick` を足した（`autoPick` は T-105 のまま）。3.1節の `offer.auto` の説明を直した）

更新：2026-12-13（D-033〜D-035 のあと。PM。**5節のおまかせ（`autoOffer`）の選び方の約束の意味を変えた**（D-034＝ユーザーの決定：おまかせは世代も少し見る。「届く世代は見ない」を「押したときに届いていない世代があれば、少なくとも1組はその世代のための歌手を入れる」にした。`balanced` と同じにしない決まりは残る。理由と扱いは 10節の段落）。3.1節の `offer` の行に `auto` を足し、9.5節の `tools/sim.mjs` の参考の表の不祥事の行に「目安 2〜3割」（D-033）を足した。実装は T-120（このあとの検証の qa が、ここと実装を突き合わせる。T-120 のコミットに入れる））

更新：2026-12-13（回57。T-119：M1 の実装（T-104〜T-113）に追いついていなかった約束を書き足した。宿題 H-009 の (1)〜(6)(8)(9)、H-010 の (1)、H-011 の (1)、H-012 の (2)(3)、H-013 の (2)、H-014 の (1)、H-015 の (1)、H-017 の (2)、H-018・H-019 の api.md に関わる分。2節に部品の名前空間 `Dopa.casting`・`Dopa.trouble`・`Dopa.result`・`Dopa.growth` と部品の細部、3節の下に「若い世代」の仮の読み方、3.1節に T-104〜T-112 の config のキー、3.2節（新）に state の内部、4節〜9.5節にそれぞれの細部（「T-119 で足した」と印を付けた段落と行）。どれも足しただけで、消した約束・意味を変えた約束はない。T-113 で動かした値は config の値で、この文書は値を書かない（「値は config を見る」））

更新：2026-12-13（回44。T-117 の実装（`src/engine/show.js`・`config.js`・`sim.js`、`tools/sim.mjs`）に合わせて書き足した：2節に `Dopa.show` の行と T-117 の部品 `rivalYear`・`rivalAt`・`coverage`・`shortfallFactor`、3.1節に `show.shortfall`・`show.rivalYear`、7節に取りこぼしの係数がかかる数・かからない数、9.5節に stats の参考の4つ（`rivalTopMean`・`rivalTopSd`・`rivalTopMin`・`rivalTopMax`）と `tools/sim.mjs` の出力の変わったところ。どれも足しただけで、意味を変えた約束はない。`Dopa.show` の T-108 の分の細部は T-119（宿題 H-013 の (2)））

更新：2026-12-13（宿題 H-005：T-101〜T-103 の実装に追いついていなかった約束を書き足した。2節にエンジンの中の名前空間 `Dopa.singers`・`Dopa.calendar`・`Dopa.money` と `Dopa.uta.yearSeconds`、3節に「config のキー」の列と 3.1節「config のキー（表のほか）」（日付は `{ month, day }`、`periodStarts.week` は config に残す）と相性の種類、6節 `eventClosed.next` の `result` と `show` を閉じたときの並び、7節 `next.daysUntil`（エンジンへは T-104 で足す）・`singer.ranks`・`period`・`budget.lines` の符号、9.5節の秒数の材料 `state.counts`。どれも名前と形を書き足しただけで、意味を変えた約束はない）

更新：2026-12-13（M1 の計画。企画書 0.2（D-010〜D-018）に合わせて、3節〜9.5節を書き直した。季節のスピン・12月のトラブル・1組1タップの本番・8画面（D-005）の約束は消し、年の進行（月日の自動進行）とイベントの画面の約束にした。どれも M1 の実装の前で、`Dopa.uta` はまだない。2026-12-12 の版（M0 の T-002、回16）の中身は git の履歴にある。T-100 の差し戻しの直しで、歌手の格を `tier`（config は `tiers`）にし、`swapTeam` のイベントを `teamsSwapped` だけにし、出場歌手の発表の前の降板の扱いを足し、P-06〜P-08 を D-019〜D-021 に合わせた）

**エンジン（`src/engine/`）は、M2 の差し替えの回（T-201。D-009）でテンプレートの見本のゲーム（能力3つ・10スピン）を消し、`Dopa.engine` がドパ歌のエンジンになりました。** M1 のあいだの仮の名前空間 `Dopa.uta` はもうありません。見本のゲームの約束を残していた付録も、T-201 で消しました（中身は git の履歴）。画面（`src/ui/`）は M2 の T-203 から、3節〜9節のドパ歌の約束で作ります。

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
| `Dopa.util` | 共通の小道具（範囲に収める、丸め、表から引く、深いコピーなど。中身は下の注） | dev-engine |
| `Dopa.rng` | シード付き乱数 | dev-engine |
| `Dopa.engine` | 状態と操作（ドパ歌のエンジン。3節の入口4つ `create`・`apply`・`view`・`actions` と、1年の秒数 `yearSeconds(state)`＝9.5節「秒数の数え方」）。ファイルは `uta.js`（T-201） | dev-engine |
| `Dopa.save` | 保存の形（文字列にする／読む） | dev-engine |
| `Dopa.sim` | 多数回の自動プレイと、2つのプロデューサーの AI（`?sim` と `tools/sim.mjs` が使う） | dev-engine |
| `Dopa.ui` | 画面 | dev-ui |

エンジンの中で名前空間を足す（例：歌手の名前の抽選を `Dopa.names` に分ける）ときは、dev-engine が報告に書き、PM がこの表に行を足す。

**差し替えの回（T-201。D-009。2026-12-14 回114 に PM が書いた）**

- M1 のあいだ仮の名前空間 `Dopa.uta` に置いていたドパ歌のエンジンを、T-201 で `Dopa.engine` に入れ替えた。ファイルは `src/engine/uta.js` のまま（名前を変えると git で「全面の書き換え」に見え、名前だけの入れ替えだと確かめにくいため。ファイルの中の変数名 `uta` も同じ）で、最後の行で `Dopa.engine` に登録する。`yearSeconds` も入口と一緒に `Dopa.engine` に移った
- `Dopa.uta` はもうない（`'uta' in Dopa` が false。`tests/engine/uta.test.mjs` の入口のテストが見ている）。テンプレートの見本のエンジン（`engine.js`）とスロット（`slot.js`。`Dopa.slot`）は、ファイルごと消した（`slot.js` の関数はどれも見本の `config.reel` に依り、ドパ歌からは呼ばれていなかった）
- state の印 `state.game` は `'uta'` のまま（3.2節。D-048 の PM が決めたこと）
- **`Dopa.util` の中身（T-201 のあと）**：`clamp`（範囲に収める）・`show`（表示用に切り捨て）・`average`・`logistic`・`find`（`[{ key, … }]` の表から key で引く。なければ null）・`keyed`（表を key のオブジェクトにする）・`clone`（深いコピー）・`round`（桁を決めて丸める）。見本のランクの `rankOf`・`rankScore`・`total`・`topAverage` は T-201 で消した（歌手のランクは `Dopa.singers.rankOf`）。`show`・`average`・`logistic`・`keyed` は、いまエンジンのどこからも呼ばれていない（残すか消すかは T-204 で決める。`docs/backlog.md` の宿題 H-030）
    - **T-204 のあと（宿題 H-030。2026-12-15 回128-1 に PM が `src/engine/util.js` を読んで直した）**：どこからも呼ばれていなかった `show`・`average`・`logistic`・`keyed` は T-204 で消した（`src/`・`tests/`・`tools/` の参照0件を回122 の dev-engine と回123 の qa が確かめた）。**いまの `Dopa.util` の中身は `clamp`・`find`・`clone`・`round` の4つだけ**。UI（`src/ui/`）は `Dopa.util` を呼ばない（2節の下の注のとおり、画面が要る数と言葉は view に入れる）

**ドパ歌のエンジンの中の名前空間（T-102・T-103 で足した。`Dopa.engine` が使う部品）**

| 名前 | ファイル | 中身 | 持ち主 | 差し替えの回（T-201）で |
| --- | --- | --- | --- | --- |
| `Dopa.singers` | `singers.js`（T-102） | 歌手の生成（顔ぶれ `createRoster`（T-204 から2つ目の引数 `{ longNames }`。下の「T-204 で決まった部品」）・名前 `drawName`・相性 `makeRelations`）、出場回数から格 `tierOf`、数値からランク `rankOf`、`reachLabel`、7節の `singer` の形にする `view` | dev-engine | 残った（`Dopa.uta` から `Dopa.engine` に入れ替わったのは入口だけで、部品の名前空間はそのまま） |
| `Dopa.calendar` | `calendar.js`（T-103） | 暦（通し番号の day と `{ month, day }` の行き来 `dayIndex`・`dateOf`、日付の文 `dateLabel`・`weekLabel`）、進み方 `periodOf`、1歩の行き先 `stepTarget`、予定のイベントの日 `eventOn`、月の帯、履歴の行と view の形 `feedItem`・`feedView`、何も起きなかった日の抽選 `rollAmbient` | dev-engine | 残った |
| `Dopa.money` | `money.js`（T-103） | 予算の合計・使ったお金・残りの計算（4.4節の式）、予算会議のスロット `spinBudget` と当たりやすさ `oddsFor`、7節の `budget` の形にする `view` | dev-engine | 残った |
| `Dopa.show` | `show.js`（T-108。`order.json` では `trouble.js` の後、`result.js` の前） | 曲順・本番・視聴率・他局・審査。T-117 で、年ごとの他局の強さ `rivalYear`、他局の数字 `rivalAt` の2つ目の引数、世代ごとの届き方 `coverage`、世代の取りこぼしの係数 `shortfallFactor` を足した（下の「`Dopa.show` の視聴率と他局の部品」）。T-108 の分の細部（config、state の内部、`performed` の数え方など）は T-119 で書き足す（宿題 H-013 の (2)）→ T-119 で書き足した（下の「M1 の部品の細部」の `Dopa.show`、3.1節の `show`、3.2節の `order`・`show`、5節・6節の T-119 の段落） | dev-engine | 残った |
| `Dopa.casting` | `casting.js`（T-105。`order.json` では `money.js` の後、`trouble.js` の前） | 歌手の打診（断られる確率の目安 `refusal`、保留 `holdChance`、返事 `answerOf`、おまかせの選び方 `autoPick`、頼める歌手 `available`。T-120 で、おまかせの世代の分の部品 `lacking`・`outlookCoverage`・`outlookLacking`・`shortfallCut`・`generationPick` を足した＝下の「`Dopa.casting` のおまかせの部品」）と、出場歌手の発表（最初の組み分け `splitTeams`、話題性の動き `announceBuzz`、注目度 `attention`、組ごとの歌手 `teams`、他局の反応 `rivalReaction`、見込み `outlook`）。T-119 で足した（宿題 H-010 の (1)） | dev-engine | 残った |
| `Dopa.trouble` | `trouble.js`（T-107。`casting.js` の後、`show.js` の前） | 勝手に起きるトラブル（起きやすさ `risk`、その日の確率 `dayChance`、起きうる期間 `inPeriod`、抽選 `rollLight`・`rollHeavy`）と降板の手当て（代役の候補 `candidates`、手当て `resolve`、曲順から外す・替える `dropFromOrder`）。T-119 で足した（宿題 H-012 の (2)） | dev-engine | 残った |
| `Dopa.result` | `result.js`（T-109。`show.js` の後、`growth.js` の前） | 結果の判定（`judge`。最終評価 `rankOf`、次の年の目標 `nextTarget`、スポンサーの条件 `conditionMet`・`sponsorChecks`、翌年の予算の減り `budgetPenalty`、世代の平均視聴率 `genRating`）、年ごとの記録 `historyRow`、`yearJudged` の中身 `event`、7節の `result`・`ending` の形 `view`・`endingView`、終わりの結果カードの数 `summary`。T-119 で足した（宿題 H-014 の (1)） | dev-engine | 残った |
| `Dopa.growth` | `growth.js`（T-110。`result.js` の後、`uta.js` の前。T-153 からは `train.js` の前） | 年をまたぐ育ち（`nextYear`：出場回数・数値の動き・引退・相性の入れかわり・デビュー・相性を足す・次の年のほのめかし）、数値の目安 `anchorOf`、引退のほのめかしの確率 `hintChance`。T-119 で足した（宿題 H-015 の (1)） | dev-engine | 残った |
| `Dopa.train` | `train.js`（T-153。D-041。`order.json` では `growth.js` の後、`uta.js` の前） | 育成スピン（季節と予定のイベントのキーの対応 `seasonOfEvent`・`season`・`phaseOf`、phase `train` を開いたときの state `open`、スロット `spin`、ランクが上がったか `rankedUp`、6節 `trainSpun.changes` の形 `eventChanges`、役の幅の文 `gainText`、履歴の一文 `summary`、7節の `train` の形 `view`、上げる数値 `FIELDS`）。下の「`Dopa.train` の部品」。2026-12-14 回93 に PM が足した。**T-204 で**ランクが上がる確率 `rankUpChance`、上限に届いた数値 `capped`、7節の `train.rows` の形 `rows` を足し、`view` に2つ目の引数を足した（下の「T-204 で決まった部品」。2026-12-15 回128-1 に PM が足した） | dev-engine | 残った |

- これらは**エンジンの中の部品**で、UI からは呼ばない（画面が要る数と言葉は、すべて view に入れる。7節）。テスト（`tests/engine/`・`tests/flow/`）と `Dopa.sim` は呼んでよい
- 関数の名前と引数は dev-engine が変えてよい（UI との約束ではない）。名前空間を足す・名前を変えるときは、dev-engine が報告に書き、PM がこの表を直す
- ファイルの分け方（案。dev-engine が変えてよい。変えたら報告に書く。T-103 までに作ったのは `singers.js`・`calendar.js`・`money.js`・`uta.js`）：`singers.js`（歌手の生成・名前・相性・育ち）、`calendar.js`（暦・進み方・予定のイベント・勝手に起きるものの抽選・履歴）、`money.js`（予算・企画・スポンサー・演出・急な話・ケチ進行）、`casting.js`（打診・お断り・組み分け・トラブル）、`show.js`（曲順・本番・視聴率・他局・審査）、`producer.js`（結果・評価・続投・年をまたぐ）、`uta.js`（入口4つ）、`ai.js`（9.5節の2つの AI）。どれも `src/engine/order.json` に足す（ビルドで dist に入るが、M1 の画面は呼ばない）
- `Dopa.sim.playRun`・`many`・`stats`・`decide`（9.5節）は `Dopa.engine` を使う（M1 では `Dopa.uta` を使って作り、T-201 で `Dopa.engine` に替えた）。見本の `Dopa.sim.playOne`・`sampleMany`・`sampleStats` と、`many`・`stats` の見本の形（`policy` なし）は T-201 で消した。`many`・`stats` はドパ歌の形だけ（9.5節）
- 見本の関数と値は T-201 で消した（`docs/backlog.md` の「見本のゲームの片付けの計画」）：`engine.js`・`slot.js` はファイルごと、`save.js` の `toRecord` と format 1 の `serialize`・`parse`（8節の format 2 に替えた）、`sim.js` の上の3つ、`util.js` のランクの4つ（上の `Dopa.util` の注）、`config.js` の見本の値（3.1節の `version`・`storage`・`modes` の行）
- **M1 の終わりのファイル（T-119。2026-12-13 に PM が足した）**：上の「ファイルの分け方（案）」のうち、実際に作ったのは `singers.js`・`calendar.js`・`money.js`・`casting.js`・`trouble.js`・`show.js`・`result.js`・`growth.js`・`uta.js`。案の `producer.js` の中身は `result.js`（結果・評価・続投）と `growth.js`（年をまたぐ育ち）に、`ai.js` の中身（9.5節の2つの AI）は見本の `sim.js` の下半分（`Dopa.sim.decide`）に入った。`src/engine/order.json` の並び：`config.js` → `util.js` → `rng.js` → `slot.js` → `singers.js` → `calendar.js` → `money.js` → `casting.js` → `trouble.js` → `show.js` → `result.js` → `growth.js` → `uta.js` → `engine.js` → `save.js` → `sim.js`。**T-153 から**（2026-12-14 回93 に PM が足した）、`growth.js` と `uta.js` のあいだに `train.js`（`Dopa.train`）が入る：… → `result.js` → `growth.js` → `train.js` → `uta.js` → …
- **T-201 からの `src/engine/order.json` の並び**（2026-12-14 回114 に PM が足した。`slot.js`・`engine.js` を外した）：`config.js` → `util.js` → `rng.js` → `singers.js` → `calendar.js` → `money.js` → `casting.js` → `trouble.js` → `show.js` → `result.js` → `growth.js` → `train.js` → `uta.js`（`Dopa.engine`）→ `save.js` → `sim.js`
- **部品に足した小さな入口（T-119。宿題 H-012 の (2)、H-015 の (1)、H-017 の (2)）**：
    - `Dopa.money.withoutLine(m, key, id)`：使ったお金の行（key と id が同じ最初の1行）を外した money を返す（降板した歌手の出演料を戻すとき。T-107）
    - `Dopa.rng.SEED_SPACE`：シードの取りうる数（2^32）。`rng.int(SEED_SPACE)` で別の乱数の流れの種を1つ引く（歌手の名前の流れ。T-110）
    - ギャラの相場の部品（**T-152 から（D-043）**。4節の「ギャラの相場が毎年動く決まり」。2026-12-14 回87 に PM が実装に合わせて直した）：
        - `Dopa.singers.feeAt(popularity, buzz, tier, jitter)`：ギャラの相場の数を返す。**乱数を引かない**。式は 4節（`jitter` は歌手の個人差 `feeJitter`。3.2節）。生まれのときと、年をまたぐとき（`nextYear` の (2)）に使う
        - `Dopa.singers.drawFeeJitter(rng)`：歌手の個人差を1つ引いて返す（−`spread`〜＋`spread` の数。丸めない）。乱数を1つ（float）引く。生まれのとき（`createSinger` の「ギャラのぶれ」の位置）だけ使う
        - `Dopa.singers.feeOf(rng, popularity, buzz, tier)`：T-110〜T-151 と同じ引数と戻り（ギャラの相場。乱数を1つ引く）。中身は `drawFeeJitter` → `feeAt`。いまはエンジンのどこからも呼ばないが、約束として残す。生まれのとき~~と年をまたいで引き直すとき~~の相場。T-152 から年をまたいでは引き直さない
    - `Dopa.singers` のそのほかの部品：`stabilityAnchor(buzz, tier)`（安定度の生まれの式の、ぶれを除いた目安。年をまたいで戻る先）、`fitsReason(needs, x, y)`（相性の理由の条件 `needs` に2人が合うか）、`makeRelations(rng, list, existing, counts)` の4つ目の引数 `counts`（足す組の数 `{ like, dislike }`。省けば `config.singer.relations` の `like`・`dislike`。年をまたいで足りない分だけ足すときに渡す。T-110）
    - `Dopa.sim.policies`：`['balanced', 'popular']`（9.5節の2つの AI の名前。T-112）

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

**`Dopa.casting` のおまかせの部品（T-120。D-034・D-036。2026-12-13 回63 に PM が足した）**

エンジンの中の部品（UI は呼ばない）。おまかせ（`autoOffer`。`uta.js` の `doAutoOffer`）がどう使うかは 5節の「おまかせの選び方（D-034。T-120 から）」。どれも乱数を引かず、state を書き換えない。`need` は `config.show.shortfall.need`、届き方は `Dopa.show.coverage(state)`（打診のあいだは曲順がないので、出場者＝承諾した歌手の reach の合計）。

```js
Dopa.casting.lacking(state) -> [g]
//   いまの出場者で届いていない世代（generations の並びの番号の配列。小さい順）：coverage(state)[g] < need の g
Dopa.casting.outlookCoverage(state) -> [数 × 7]
//   見込みの届き方：coverage(state) に、頼める歌手（available）をふつうの決め方の並び（人気 ÷ ギャラの高い順、同じなら人気の高い順、顔ぶれの並び）で見ていき、
//   相場どおりの額が残り（Dopa.money.left から、見込みで足した歌手の額を引いていく）に収まる歌手だけを、収まるあいだ、
//   残りの枠 − 1 人（casting.need() − 出場者の数 − 1。いま選ぶ1人の分を除く）まで足したときの reach を足したもの。みな承諾したとして数える。
//   収まらない歌手は飛ばして次を見る。足す人数は offer.auto.generationPicks によらない
Dopa.casting.outlookLacking(state) -> [g]
//   見込みでも届かない世代（世代の分がねらう世代）：outlookCoverage(state)[g] < need の g
Dopa.casting.shortfallCut(state, singer) -> 数
//   足りない量の減り：Σ_{g ∈ outlookLacking(state)} min(singer.reach[g], need − coverage(state)[g])
//   （ねらう世代は見込みで決め、減りはいまの出場者の届き方から数える）
//   T-204 から（宿題 H-021。2026-12-15 回128-1 に PM が書いた）：式はこの関数だけに置き、generationPick も候補ごとにこれを呼ぶ
//   （T-120〜T-203 は generationPick が同じ式を内側の関数で持っていた。式と結果は変わらない＝T-204 の sim が同じ数）
Dopa.casting.generationPick(state) -> singer | null
//   世代の分の決め方で次に打診する歌手：lacking(state) が空でないとき、相場どおりの額が残りに収まる頼める歌手のうち、
//   shortfallCut がいちばん大きい歌手（同じならふつうの決め方の並び）。
//   null のとき：lacking が空（いま全世代に届いている）、残りに収まる歌手がいない、outlookLacking が空（見込みで全世代に届く）、減りがどれも 0
Dopa.casting.autoPick(state) -> singer | null
//   ふつうの決め方（T-105 のまま。5節の T-105 の中身）：残りに収まる頼める歌手のうち人気 ÷ ギャラの高い順の先頭。
//   収まる歌手がいなければ、相場どおりの額のいちばん安い歌手（同じなら人気の高い順、顔ぶれの並び。予算を超えてよい）。頼める歌手がいなければ null
```

**`Dopa.train` の部品（T-153。D-041。2026-12-14 回93 に PM が `src/engine/train.js` を読んで足した）**

エンジンの中の部品（UI は呼ばない。画面は view の `train` を読む。7節）。数値と文はすべて config（`train`・`singer.statRange`・`singer.ranks`・`singer.showRanks`・`ambient.fieldLabels`）から読む。`spin` のほかは乱数を引かず、state を書き換えない。名前と引数は dev-engine が変えてよい（上の注）。

```js
Dopa.train.FIELDS                          // 上げる数値 ['popularity', 'buzz']（並びは trainSpun.changes の並び：人気 → 話題性）
Dopa.train.seasonOfEvent(eventKey) -> { key, label, event } | null
//   予定のイベントのキー（trainSpring など）→ config.train.seasons の季節。育成スピンの予定のイベントでなければ null
Dopa.train.season(seasonKey) -> { key, label, event } | null   // 季節のキー → 季節。ない季節のキーなら null（Dopa.util.find。回108 で直した）
Dopa.train.phaseOf(eventKey) -> phase の名前
//   予定のイベントのキーが開く phase（育成スピンの3つは 'train'、ほかはキーと同じ）。uta.js の advance の (2) が使う
Dopa.train.open(seasonKey) -> { season, spun: false, singerId: null, outcome: null, changes: [] }
//   phase train を開いたときの state.train（3.2節）
Dopa.train.spin(state, rng, singerId) -> { season, singerId, outcome, changes }
//   スロットを回す。渡した state（呼んだ側が複製したもの）の歌手の数値と state.train を書き換える。
//   乱数は3つ（5節「育成スピンの決まり」の乱数）。戻りは 6節 trainSpun の中身（changes はランク付き＝eventChanges の形）
Dopa.train.eventChanges(changes) -> [{ field, before, after, rankBefore, rankAfter }]
//   state.train.changes に、その数値のランク（Dopa.singers.rankOf。showRanks が false なら null）を足したもの
Dopa.train.rankedUp(change) -> 真偽
//   1つの変化でランクが上がったか（rankAfter が config.singer.ranks の並びで rankBefore より上）。ランクが null なら false
Dopa.train.gainText(outcome) -> 文      // 役の幅の文（7節 train.odds[].gain）
Dopa.train.summary(state) -> 文         // 履歴の一文（6節 eventClosed.summary・fed の行）
Dopa.train.view(state, list?) -> 7節の train | null   // phase train でなければ null
//   T-204 から2つ目の引数 list（view の singers と同じ並びの state の歌手。train.rows の並びになる。省けば state.singers の並び）。
//   uta.js の view は人気の高い順の歌手（view の singers と同じ並び）を渡す。2026-12-15 回128-1 に PM が直した（回93 の形は view(state)）
Dopa.train.rankUpChance(singer) -> 数（0〜1）   // T-204。下の「T-204 で決まった部品」
Dopa.train.capped(singer) -> [field]            // T-204。同じ
Dopa.train.rows(list) -> 7節の train.rows       // T-204。同じ
```

- `Dopa.sim` の `playRun` は `rankedUp` で `yearRow.trainRankUps` を数える（9.5節）。テスト（`tests/engine/train.test.mjs`）も部品を呼ぶ

**M1 の部品の細部（T-119。2026-12-13 に PM が足した。宿題 H-012 の (2)、H-013 の (2)、H-014 の (1)、H-015 の (1)）**

どれもエンジンの中の部品（UI は呼ばない）。名前と引数は dev-engine が変えてよい（上の注）。ここに書くのは、テストと `Dopa.sim` が頼っている決まり。

```js
// Dopa.show（T-108）
Dopa.show.times(n) -> [分 × n]          // 出る時刻（0時からの分）。config.show の start〜end を n で等分（i 番目は start + round(i × (end − start) ÷ n)）
Dopa.show.initialOrder(state) -> [singerId]   // 最初の曲順（5節の T-119 の段落）
Dopa.show.toriIndex(n) / ootoriIndex(n) // トリ・大トリの位置。いつも最後の2組（n − 2・n − 1。1組ならトリは null）
Dopa.show.gradeProbs(state, singer)     // 出来の確率（grades の並び、合計1。3.1節の show.grade の式。乱数を引かない）
Dopa.show.maxPoints()                   // 審査の得点の最高（6節 decidedAtLast の「出来の最高の得点」）
Dopa.show.start(state) / perform(state, rng)   // 本番に入るとき・1組が歌うとき（6節の showStarted・performed・showEnded の中身を返す）
Dopa.show.expectedAvg(state) / outlook(state)  // 曲順の見込み（出来を期待値にし、接戦ボーナスと目玉は入れない。取りこぼしの係数は入れる）
// Dopa.trouble（T-107）：risk・dayChance・inPeriod・rollLight・rollHeavy・candidates・resolve・dropFromOrder（4.3節・5節の T-119 の段落）
// Dopa.result（T-109）：judge・rankOf・nextTarget・conditionMet・genRating（6節・7節の T-119 の段落）
Dopa.result.genRating(state, g) -> 数    // 世代 g の平均視聴率 ＝ state.show.genTotals[g] ÷ state.show.curve.length（本番の点がなければ 0）。
                                         // スポンサーの条件 genRating は、条件の世代のこの値を平均し、rating.decimals で丸めてから value と比べる
// Dopa.growth（T-110）：nextYear(state, rng) -> { farewell: [singerId], debuted: [singerId] }（4節の T-119 の段落）、anchorOf(singer, field)、hintChance(singer)
```

- `Dopa.trouble.dropFromOrder(state, fromId, toId)`：`state.order` が配列のときだけ働く。`toId` が null なら `fromId` の枠を消し、そうでなければ同じ位置を `toId` に替える（要素は歌手の id の文字列。`singerId` を持つオブジェクトも扱える）。降板の手当て（`resolve`）と、ケチ進行の「歌手を安い歌手に替える」（`Dopa.money.applyCut`）が呼ぶ
- 枠が消えたときの時刻は、残りの数で割り直す（`times`）。トリ・大トリはいつも最後の2組。出場者は最少で `cast.perTeam` × 2 − `trouble.heavy.maxPerYear` 組

**T-204 で決まった部品（2026-12-14 回121 に PM が案を書き、回128-1 に T-204 の実装（9848dd7）と回122 の dev-engine の報告に合わせて決まった中身に直した。宿題 H-033）**

7節の「view の書き足し（T-204）」と 3節の `longNames` のための、エンジンの中の部品。UI は呼ばない（画面は view を読む）。名前・引数・どのファイルに置くかは dev-engine が変えてよい（上の注。変えたら報告に書き、PM がここを直す）。ここに書くのは、テストと qa が頼る決まり。名前は回121 の案のまま決まった（足したのは `Dopa.train.rows` と `Dopa.train.view` の2つ目の引数）。

```js
// 育成スピンの見込み（(v2)。train.js）。どれも乱数を引かず、singer と state を書き換えない
Dopa.train.rankUpChance(singer) -> 数（0〜1）
//   その歌手で1回回したときに、人気か話題性のランクが1つ以上上がる確率。
//   Dopa.train.spin が引きうるすべての場合（役 × 人気の幅の整数 × 話題性の幅の整数。幅の整数はどれも同じ確からしさ＝drawIn）を数え上げたものと同じ数
//   （ためしに回して数えない）。役 o の確率を q(o)、その役で数値 f のランクが上がる確率を u(o, f) とすると
//   p ＝ Σ_o q(o) × (1 − (1 − u(o, 'popularity')) × (1 − u(o, 'buzz')))（人気と話題性の幅は別々に引くので）。
//   q(o) ＝ o.prob ÷（config.train.outcomes の prob の合計）（spin の weighted と同じ割り方。いまの config は合計 1 なので prob のまま）。
//   prob の合計が 0 以下なら 0。prob が 0 以下の役は数えない。
//   u(o, f)：幅の整数 add ごとに after ＝ max(before, clamp(before + add, statRange[f])) を作り、
//   Dopa.singers.rankOf(after) が rankOf(before) より上（config.singer.ranks の並びで前）になる add の割合
//   **戻りは丸めない**（浮動小数のまま。例 0.30000000000000004 になりうる）。画面は数を出さず、rows の pLabel を使う
Dopa.train.capped(singer) -> [field]
//   Dopa.train.FIELDS（人気 → 話題性の並び）のうち、数値が statRange の上（statRange[field][1]）以上のもの
Dopa.train.rows(list) -> [{ singerId, rankUp: { p, pLabel } | null, capped: [field] }]
//   7節の train.rows。list は view の singers と同じ並びの state の歌手（その並びのまま行を作る）。
//   p は rankUpChance（丸めない）、pLabel は config.train.texts.pLabel の {pct} に Math.round(p × 100) を入れた文（train.odds[].pLabel と同じ形）。
//   config.singer.showRanks が false なら rankUp は null。capped は showRanks によらない
Dopa.train.view(state, list?)            // 上の「Dopa.train の部品」。rows は train.rows(list || state.singers)

// longNames（(v7)。singers.js）。名前の流れ（本流と別）だけを使い、本流の乱数を足さない
Dopa.singers.createRoster(rng, opts?) -> { singers, relations, nextId }
//   opts は { longNames }（省けば false と同じ）。引く順は T-110 から変わらない：
//   (1) 本流から int(SEED_SPACE) を1つ引いて名前の流れの種にする（longNames でも同じ）→ (2) ジャンルの枠を混ぜる →
//   (3) 歌手ごとに createSinger（本流）と drawName（名前の流れ）→ (4) makeRelations（本流）→
//   (5) longNames が true なら、名前だけを長い名前に置きかえる（乱数を引かない。下の配り方）
//   uta.js の create は createRoster(rng, { longNames: !!options.longNames }) と呼ぶ
```

- **`longNames` の名前の配り方（T-204 で決まった。singers.js の中の関数 `longNameList`・`lengthenNames`。公開しない）**：
    - 候補：`config.names` の部品で作れる名前を**すべて**並べる（グループの名前 → ソロの名前（`config.names.solo` のキーの順。いまは classic → modern））。重なりを除き、文字数（`Array.from(name).length`＝コードポイントの数）の長い順に並べる（同じ長さなら上の並びの順）
    - 配り方：ふつうに引いた名前の**長い歌手から順に**（同じ長さなら顔ぶれの並びの順）、候補を長い順に1つずつ配る。ふつうの名前も候補の中にあり重ならないので、k 番目に長いふつうの名前は候補の k 番目より長くならない（＝どの歌手も短くならない）。候補を使い切ったときと、候補のほうが短いとき（部品を使い切って番号を付けたふつうの名前だけ）は、その歌手はふつうの名前のまま
    - **いまの config では、どのシードでも同じ24個の名前**になる（12文字の18個と11文字の6個）。シードで変わるのは、誰にどれが当たるかだけ（名前の折れの確かめには足りる。シードごとに名前を変えたくなったら、同じ長さの名前の中から名前の流れで選ぶ形にできる＝回122 の dev-engine の案。本流は変わらない。いまはしない）
- **(v3)〜(v6) の `leftAfter` の出し方（T-204 で決まった）**：どれも `Dopa.money.left(state.money)` にその操作で動く額を足したもの（7節）で、`Dopa.money.round` で丸める（`config.money.decimals`）。**部品は公開していない**（どれも `uta.js` の中の、view を作る関数の中で出す）：
    - (v3)：`uta.js` の `offerView` が、行ごと・提示ごとに `Dopa.casting.refusal(state, singer, fee)` の戻り（その場で作る新しいオブジェクト）に `leftAfter`・`over` を書き足す。**`Dopa.casting.refusal` の戻りの形と、`offered` イベント（6節。`amount`・`p` だけを写す）には入らない**
    - (v4)：`uta.js` の `newsView`。(v6)：`uta.js` の `cutView`（`cut.left` ＋ `gain`）
    - (v5)：`uta.js` の中の関数 `troubleLeftAfter(state, subId)`（`trouble.js` には置かない。T-204 のファイルの数を10個に収めるため）。`Dopa.trouble.resolve` と同じ行の出し入れ（`trouble.refundDropped` が true なら降板した歌手の `singer` の行を `Dopa.money.withoutLine` で外し、代役なら代役の出演料＝`Dopa.casting.amountOf(代役, trouble.substitute.fee)` の `singer` の行を足す）をした money の `Dopa.money.left`。`subId` が null（詰める）の数も出せるが、**view には出していない**（`shrink` のあとの残りは view にない。7節の (v5)）
- (v1) の降板した歌手は `Dopa.trouble.droppedIds(state)`（T-107 からある部品。`state.dropouts` の `singerId`）で引き、`Dopa.singers.view` の extra の `dropped` に渡す

## 3. エンジンの入口

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

```js
Dopa.engine.create(options) -> state
Dopa.engine.apply(state, action) -> { state, events }
Dopa.engine.view(state) -> view        // 画面が読むための、平らにした形
Dopa.engine.actions(state) -> [action] // いま出せる操作（UI はこれでボタンを出す）
```

- `apply` は渡された `state` を**書き換えない**。新しい `state` を返す
- 出せない操作を渡したら `{ state, events: [{ type: 'rejected', reason }] }` を返す（例外は投げない）。`actions()` が出した操作は、必ず断られない
- `view` と `actions` は乱数を引かない（見込みや断られる確率の目安を出しただけで、結果が変わってはいけない）
- `create` が返す状態は、1年目の **4月1日の年の進行**（phase `year`、`day` 0、まだ1歩も進めていない）。タイトルの画面はエンジンの局面ではない（UI だけのもの）
- `create` はイベントを返さない（state だけ）
- **受け付ける操作の決め方（T-119。宿題 H-009 の (9)）**：`apply` は、`actions(state)` が出した操作のどれかと、その操作のキー（`type` と引数）がすべて同じ値なら受け付ける。渡した操作に余分なキーが付いていても断らない（例 `{ type: 'advance', x: 1 }` も受け付ける）。UI は `actions()` が出したオブジェクトをそのまま渡す

### create の options

| 名前 | 中身 |
| --- | --- |
| `seed` | 整数か文字列。UI は起動時に作る（`?seed=` があればそれ） |
| `mode` | `'normal'`（MVP は通常だけ＝D-011。`config.modes` は T-201 から `[{ key: 'normal', label: '通常' }]` だけで、見本のモードは消した。いまのエンジンは `state.mode` をいつも `'normal'` にする＝`uta.js` の `modeOf`。接待・超接待は MVP の後に `'easy'`・`'veryEasy'` を足す） |
| `longNames` | 真偽（省けば false）。**T-204 から**（D-048 (6)。2026-12-14 回121 に PM が足した。暫定）。true のとき、顔ぶれの歌手の名前を、`config.names` の部品で作れる名前のうち**文字数の長いもの**にする（見本と確認用。9節「URL の引数」の `?name=long`）。決まりは下の「`longNames` の決まり」 |

**`longNames` の決まり（T-204。D-048 (6)。暫定。2026-12-14 回121 に PM が書いた）**

- **本流の乱数を変えない**：名前は本流（`state.rng`）と別の乱数の流れで引く（2節の `Dopa.rng.SEED_SPACE`。`createRoster` が本流から `int(SEED_SPACE)` を1つ引いて名前の流れの種にする）。`longNames` のときも、本流からこの種を**同じように1つ引く**（引かないと本流の続きがずれる）。なので、同じシードなら `longNames` のあり・なしで、名前（`singers[].name`）のほかの state（数値・ジャンル・格・相性・ギャラの相場・個人差・`rng`・顔ぶれの並び）は同じ
- **名前の決まり**：`config.names` の部品（ソロの姓・名、グループの `patterns`・`head`・`tail`）だけで作る（架空の部品だけ。CLAUDE.md「コードの決まり」）。顔ぶれの中で重ならない（ふつうの名前と同じ）。**どの歌手の名前も、同じシードの `longNames` なしのその歌手の名前より短くない**（文字数で比べる）。ジャンルに合った書き方（ソロかグループか）にそろえなくてよい
    - 注（回121 に PM が node で数えた。`docs/backlog.md` の T-204 の完了条件4の (v7)）：いまの `config.names` で作れる名前は、12文字が18個、11文字が33個。顔ぶれは24人なので、「長い順に、顔ぶれの並びの順に配る」だけだと、ふつうの名前が12文字の歌手に11文字が当たることがあり（シード 1〜2000 で 61人）、上の「短くない」を満たさない。ふつうの名前の長い歌手から順に長い名前を配る、などの形にする（どう配るかは dev-engine が決める）
    - **T-204 で決まった配り方**（2026-12-15 回128-1 に PM が書いた）：上の注のとおり、ふつうの名前の長い歌手から順に、部品で作れる名前の長い順に配る（細部は 2節「T-204 で決まった部品」）。そのため、**いまの config では、どのシードでも顔ぶれの名前は同じ24個**（12文字の18個と11文字の6個。PM が回128-1 にシード 1〜50 で読んで確かめた）。シードで変わるのは誰にどの名前が当たるかだけ。「長い名前の見本」としてはこれでよい（D-048 (6) の目的は名前の折れの確かめ）
- **効くところ**：`create` が作る1年目の顔ぶれだけ（暫定）。年をまたいでデビューする歌手（4節 `nextYear` の (5)）の名前は、ふつうの引き方のまま。`longNames` の印は state に持たない（だから `create` の戻りの state のキーは、`longNames` のあり・なしで同じ）。デビューする歌手にも効かせる形に変えるときは、dev-engine が報告に書く
- 見本（9節）と e2e の基準画像には使わない。画面の折れの確かめ（`node tools/shot.mjs --name long`）にだけ使う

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
| 予定のイベント | `budget`、`plan`、`trainSpring`、`sponsor`、`trainSummer`、`offer`、`trainAutumn`、`stage`、`announce`、`order`、`show` | 予算会議、企画会議、春の育成スピン、スポンサー営業、夏の育成スピン、歌手の打診、秋の育成スピン、演出の発注、出場歌手の発表、曲順の発表、大晦日 本番（企画書2節「1年の流れ」。並びは日付の順。**育成スピンの3つは T-153 から（D-041）**。キー `trainSpring`・`trainSummer`・`trainAutumn` は T-153 で決まった（回90 の案のまま。ラベルは `config.events` の「春の育成スピン」「夏の育成スピン」「秋の育成スピン」）。**3つとも phase `train`**（画面 `train`）を開く。ほかの8つは予定のイベントのキーと phase の名前が同じ。下の注） | `events`（日付は `calendar.eventDates`。3.1節） |
| 育成スピンの季節（T-153 から。D-041） | `spring`、`summer`、`autumn` | 春、夏、秋（企画書2節） | `train.seasons`（3.1節。`event` で予定のイベントのキーと結ぶ） |
| 育成スピンの役（T-153 から。D-041） | `jackpot`、`win`、`small`、`miss` | 大当たり、当たり、小当たり、はずれ（企画書5節の「（仮）」の名前） | `train.outcomes`（3.1節。確率と幅の値は仮で、T-154 で決める）（2026-12-14 回106：T-154 で決めた＝D-046。値は config） |
| 勝手に起きるイベント | `news`、`guest`、`trouble` | スポンサーのニュース、急な話、トラブル（画面が切りかわるもの。企画書2節「勝手に起きるもの」） | `randomEvents` |
| スポンサーのニュースの種類 | `boom`、`scandal` | 好調、不祥事 | `newsKinds` |
| 勢い・人気の上下（履歴だけ。D-017） | `hit`、`drama`、`slump`、`duet` | 新曲のヒット、ドラマの主題歌、ツアーの不調、共演で話題（暫定。M1 で増減してよい。増減したら報告に書く。D-041 の育成スピンとは別に、裏側で残る） | `momentumKinds`（`field`・`delta`・`weight`・`text`。3.1節） |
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

**企画書の「若い世代」「若い歌手」の仮の読み方（T-119。宿題 H-009 の (8)。PO の仮決め。企画書 0.3 で書く）**：スポンサーの条件などの「若い世代」は 10代〜20代（`g10`・`g20`）、演出のドローンが効く「若い歌手」はジャンル `y20`・`now`（J-POP 2020年代・今年）。config ではスポンサー `s1` の条件の `generations`、演出 `drone` の `effect.genres` に入っている

表の「config のキー」は、`Dopa.config` の下の名前（T-101 で dev-engine が付けた）。どれも `[{ key, label, … }]` の配列で、並びは「キー」の列のとおり（`trouble.kinds` だけは重さごとに `light`・`heavy` の2つの配列に分ける）。テストは、期待するキーとラベルをこの表から写す（config から読まない）。

**予定のイベントのキーと phase の名前（T-153 から。D-041。2026-12-14 回90 に PM が書いた）**：T-152 までは、予定のイベントのキーと、それが開く phase の名前がいつも同じだった。T-153 から、育成スピンの3つ（`trainSpring`・`trainSummer`・`trainAutumn`）は**どれも phase `train`** を開く。どちらを使うかは次のとおり：

- **phase の名前（`train`）を使うもの**：`state.phase`、6節の `eventOpened.key`・`eventClosed.key`、`state.event.key`、画面の id（`listScreens()` の `train`）、`actions()` と view の項目（`view.train`）
- **予定のイベントのキー（`trainSpring` など）を使うもの**：`config.events`・`calendar.eventDates`、7節の `next.key`（次の予定）、`state.done`（今年閉じた予定のイベント。3.2節）、`state.event.scheduled`（いま開いている育成スピンの予定のイベントのキー。3.2節。T-153 で決まった）
- どの季節の育成スピンかは、view の `train.season`・`seasonLabel`・`label` と、`trainSpun.season` で分かる（6節・7節）。季節と予定のイベントのキーの対応は `config.train.seasons`（3.1節）。エンジンの中では `Dopa.train.phaseOf`・`seasonOfEvent`（2節）が対応を引く

### 3.1 config のキー（表のほか。T-101〜T-103）

画面の言葉の表（上の表）のほかに、T-101〜T-103 で dev-engine が置いた config のキー。数値の中身は仮で、ここは**名前と形**の約束（値を動かすのは dev-engine。キーの名前を変えるときは報告に書き、PM がここを直す）。T-104 からのタスクで足したキーは、dev-engine が報告に書き、PM がこの小節に足す。

| config のキー | 形 | 中身 |
| --- | --- | --- |
| `calendar.months` | `[{ month, days, label }]`（4月〜12月の9つ） | 月の長さと月の帯のラベル。通し番号の day はこの長さから数える |
| `calendar.eventDates` | `{ <予定のイベントのキー>: { month, day } }`（`events` と同じ数（T-152 までは8つ、**T-153 から11**）、日付の順） | 予定のイベントの日（Q7。仮は見本の日）。育成スピンの3つは仮に 5月26日・8月20日・10月5日（企画書2節の「5月下旬・8月・10月上旬」。ほかの予定のイベントと同じ日に置かない。D-044 の (7) の暫定。回96 で PO が決め直してよい）（2026-12-14 回96：PO がこの日のまま決めた＝D-045）。日付の順の並び：予算会議 → 企画会議 → 春の育成スピン → スポンサー営業 → 夏の育成スピン → 歌手の打診 → 秋の育成スピン → 演出の発注 → 出場歌手の発表 → 曲順の発表 → 本番（3節の表）。キーの置き方は dev-engine が決めてよい |
| `calendar.periodStarts` | `{ week: { month, day }, day: { month, day } }` | 週ごと・日ごとが始まる日（D-014）。月ごとは4月1日から。下の注 |
| `calendar.dailyNotes` | `[{ month, day, text }]` | 12月25日〜31日の日ごとの予定の履歴の文（架空） |
| `calendar.labels` | `{ date, week }`（ひな形。`{m}` 月、`{d}` 日、`{w}` 第何週） | 7節の `date.label`（「7月20日」）・`date.weekLabel`（「11月 第4週」） |
| `calendar.weekDays` | 数（7） | 週ごとの1歩の日数と、第何週の数え方（4.2節） |
| `singer` | `idPrefix`・`roster.perGenre`・`statRange`・`base`・`genres.<ジャンル>`（`buzz`・`appearances`・`reachCenter`・`reachWidth`・`solo`・`namePool`）・`appearanceSkew`・`tierMods`・`stability`・`fee`・`reach`・`showRanks`・`ranks`・`relations` | 歌手の生成（T-102。企画書3節）。`statRange` は4つの数値の幅で、年の途中で上下したあとも、この中に収める。`ranks` は `[{ rank, min }]`（S〜G の8段、上から見て最初に min 以上のもの。Q3 の案。見本のゲームの `config.ranks` とは別だった。見本の `config.ranks` は T-201 で消した）。`relations` は組の数（`like`・`dislike`）、1人の上限、理由の条件、`kinds`（上の表）、理由の文 `reasons.like`・`reasons.dislike`（`[{ text, needs }]`） |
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
| **（ここから T-201 で直した行。2026-12-14 回114 に PM が足した）** | | |
| `version` | 文字（'0.2'） | 企画書1節の「バージョン」。T-201 で見本の '0.1' から '0.2' にした。7節の view の `version` はこの値（タイトルの画面に「ver 0.2」と出す） |
| `storage` | `{ key, stateVersion }` | 保存のキー（8節。`dopautagassen.v1`）。T-201 で `key` だけにした（見本の名鑑の数 `maxRecords` は、使う所がなくなったので消した）。中身の形（format 2）は `Dopa.save` が決める（8節）。**`stateVersion`（T-303。2026-12-15 回182 に PM が足した）**：state の形の版（いまは 1）。エンジンの1か所の定数で、`create` が `state.v` に入れ、`Dopa.save.toRun`・`resume` が「いまの形の版」として比べる（3.2節の `v`、8.1節） |
| `modes` | `[{ key, label }]`（`normal`「通常」の1つだけ） | 難易度モード（企画書8節、D-011）。T-201 で見本のモードの表から置き換えた。3節の `create` の options の `mode`、7節の `mode`・`modeLabel` |
| **（ここから T-119 で足した行。T-102〜T-112 で dev-engine が置いたキー）** | | |
| `singer` の中の名前（T-102。宿題 H-009 の (2)、H-015 の (1)） | `relations.{ like, dislike, maxPerSinger, seniorGap, peerGap, nearGenreGap, longCareer, tries, kinds, reasons }`、`fee.{ base, perPopularity, popularityFrom, perBuzz, buzzFrom, tierRate, spread, range, decimals }`、`stability.{ base, perBuzz, buzzMid, spread }`、`reach.{ centerJitter, widthRate, peak, floor, decimals, labelRatio }` | 相性：`like`・`dislike` は1つの顔ぶれで作る組の数、`maxPerSinger` は1人が持てる相性の数、`tries` は組を探す回数の上限（見つからなければその組は作らない）。理由の文 `reasons.like`・`reasons.dislike` は `[{ text, needs }]` で、**`needs` は条件のキーの配列**（`senior`＝出場回数の差が `seniorGap` 以上、`peer`＝差が `peerGap` 以下、`sameGenre`＝同じジャンル、`nearGenre`＝ジャンルの並びの離れが `nearGenreGap` 以下、`longCareer`＝2人とも出場回数が `longCareer` 以上。全部に合う2人にだけ付く。空の配列はだれでも。T-110）。`fee` はギャラの相場の式（`Dopa.singers.feeAt`・`drawFeeJitter`・`feeOf`。**T-152 から（D-043）**：`spread` は「生まれのときに1回だけ引く、歌手ごとの個人差（`feeJitter`。3.2節）の幅」で、年をまたいで引き直さない。ほかのキーの意味は同じ。T-152 でキーは足しも変えもしていない（回87 に PM が実装で確かめた）。4節の「ギャラの相場が毎年動く決まり」）、`stability` は安定度の生まれの式、`reach` は届く世代の山の形 |
| `plan`（T-104。宿題 H-009 の (1)） | `{ themes: [{ id, name, effectTexts: [文], effect: { generations, grade, buzz } }], hosts: [{ id, name, cost, boost, memo, anchor }], blockers: { theme, host } }` | 企画会議。`effectTexts` は view の `plan.themes[].effects`。`effect.generations` は世代ごとに足す数字（%ポイント）、`effect.grade`・`effect.buzz` は `{ genres, tiers, value }`（そのジャンルか格の歌手の出来の上振れ・発表の話題性。使わなければ null）。`hosts[].cost` はギャラ、`boost` は全体の視聴率の上乗せ、`anchor` はケチ進行の「局アナに替える」の替える先（true の司会）。`blockers` は view の `plan.blockers` の文 |
| `sponsor`（T-104・T-109。宿題 H-009 の (1)、H-014 の (1)） | `{ max, missPenaltyRate, options: [{ id, name, industry, add, spare, condition: { text, key, value, generations?, genres? } }] }` | スポンサー営業。`add` は協賛（億円）。`spare` が true のものは不祥事のときの代わりのスポンサー（営業の画面に出さない）。`condition.key` は `genRating`（`generations` の世代の平均視聴率が value 以上）・`avgRating`・`rookieCount`・`genreCount`（`genres` のジャンルの出場者が value 組以上）・`none`。`missPenaltyRate`：条件を落としたスポンサーごとに 協賛 × この割合 を翌年の予算会議の額から引く |
| `stage`（T-104。宿題 H-009 の (1)） | `{ options: [{ id, name, cost, effectText, effect: { target, genres, value } }] }` | 演出の発注。`effectText` は view の `stage.options[].effect`。`effect.target` は `all`（全体）・`genres`（`genres` のジャンルの歌手が歌う時間）・`ootori`（大トリの時間）、`value` は足す視聴率（%ポイント） |
| `money.lineLabels` の T-104〜T-106 の行（宿題 H-009 の (1)、H-010 の (1)、H-011 の (1)） | `sponsor`・`host`・`stage`・`singer`・`boom`・`scandal`・`guest`・`guestPenalty`・`reuseSet`・`borrow`（`{name}` を埋める文） | 7節 `budget.lines` の見出し。`guestPenalty` は違約金の行の見出しで、行の key は `guest`（7節の T-119 の段落） |
| `feedTexts` の T-104〜T-108 の文（宿題 H-009 の (1)、H-010 の (1)、H-011 の (1)、H-013 の (2)） | `plan`・`sponsor`・`sponsorNone`・`stage`・`stageNone`・`listSeparator`・`offer`・`announce`・`newsBoom`・`newsScandal`・`newsScandalFound`・`guestInvited`・`guestPassed`・`guestMissed`・`cut`・`order`・`show`・`winners: { shu, gin, draw }` | 履歴と `eventClosed.summary` の文のひな形。`listSeparator` は名前を並べる区切り。`guestMissed` は急な話が来たが残りが足りないときの履歴の行（画面は開かない）。`winners` は `show` の `{winner}` と view の `result.winnerLabel` の言い方。`closed` の `plan`・`sponsor`・`offer`・`announce` はそれぞれのタスクで消えた（いまは `stage` だけが残り、素通りのイベントがないので使われない） |
| `offer`（T-105。宿題 H-010 の (1)） | `{ fees, answers, refusal: { buzz: { from, per, min, max }, fee: { low, standard, high }, relation: { like, dislike }, range, decimals }, hold, holdLimit, texts: { buzz, fee: { low, high }, relation, lastResort, pLabel, need } }` | 断られる確率 ＝ 勢いの分（（話題性 − from）× per を [min, max] に収める）＋ 提示の分（`fee`）＋ 相性の分（承諾した歌手の中の相性の相手1人ごとに `relation`）を足して `range` に収め、`decimals` で丸める。`hold` は保留の確率、`holdLimit` は1人の歌手が1年に保留にできる回数。`texts` は view の理由の文・`pLabel`・`blockers`。**T-120 から（D-034）**：`auto: { generationPicks }`（数。仮 1）。おまかせ1回の中で、承諾した「世代の分」の歌手をこの人数まで入れる（見込みでも届かない世代があるときだけ。5節の T-120 の段落、D-036。0 にすると T-105 の選び方と同じ。キーの名前と形は dev-engine が変えてよい。変えたら報告に書き、PM がここを直す） |
| `announce`・`outlooks`（T-105。宿題 H-010 の (1)） | `announce = { buzz: { all, rookie }, rivalReactions: [{ minBuzz, text }], outlook: { weights: { popularity, buzz }, levels: [{ key, min }] } }`、`outlooks = [{ key, label }]` | 発表で出場者の話題性に足す分（`all`、初出場は `rookie` も）、他局の反応の文（注目度が `minBuzz` 以上の上から最初の文）、発表の見込みの点の式（人気の平均 × `weights.popularity` ＋ 注目度 × `weights.buzz`。`levels` の上から最初に min 以上のもの）。`outlooks` は見込みのキーとラベル（発表と曲順の両方で使う） |
| `news`・`guest`（T-106。宿題 H-011 の (1)） | `news = { boom: { prob, add }, scandal: { prob }, search: { prob }, headlines: { boom, scandal } }`、`guest = { prob, options: [{ id, name, what, cost, at, length, boost }], penalty, timeLabel }` | `prob` は1日に起きる確率（`search.prob` は代わりのスポンサーが見つかる確率）、`boom.add` は追加の協賛。`guest.options[].at` は本番で出る時刻（0時からの分）、`length` は出る長さ（分）、`boost` はその時間の視聴率の上乗せ。`penalty` はケチ進行でとりやめたときの違約金、`timeLabel` は view の `guest.atLabel` の形（`{h}:{mm}`） |
| `cut` の中身（T-106。宿題 H-011 の (1)） | `{ kinds, reuseSet: { gain, ratingLoss }, singerOptions, loss: { host, stage: { all, genres, ootori }, guest, reuseSet, singer }, texts }` | ケチ進行。`reuseSet.gain` は浮くお金、`ratingLoss` は使い回しで下がる視聴率。`singerOptions` は「歌手を安い歌手に替える」を出す人数（ギャラの高い順）。`loss` は失うものの大きさ（点）の重み（5節の T-119 の段落）。`texts` は view の `cut.options[].label`・`loss` と `cut.done` の文 |
| `trouble` の T-107 の値（宿題 H-012 の (2)、H-009 の (2)） | `lightBuzzDelta`、`light: { prob }`、`heavy: { base, stability: { mid, per }, buzz: { mid, per }, min, max, dayCap, maxPerYear }`、`substitute: { candidates, fee }`（T-521 から `kinds`・`spareLabel` を足す。案）、`refundDropped`、`texts: { tabloid, tabloidBuzz, agency, shrink, substitute }` | 軽いトラブルの1日の確率と、週刊誌の報道で話題性が上がる幅（両端を含む）。重いトラブルの1人の1日の起きやすさ risk ＝ `base` ＋（`stability.mid` − 安定度）× `stability.per` ＋（話題性 − `buzz.mid`）× `buzz.per` を [`min`, `max`] に収める。その日の確率は出場者の risk の合計を `dayCap` で頭打ち。1年に `maxPerYear` 回まで。代役は `candidates` 人まで、ギャラは提示 `fee`（`offer.fees` のキー）の額。**T-521（D-061。案）**：`kinds` は候補の枠の並び `[{ key, label }]`（`cheap` 安く済む人・`popular` 人気のある人・`fill` 穴を埋める人）、`spareLabel` は重なり・該当なしの埋めの字（ほかに頼める人）。名前は dev-engine が決めて報告。`refundDropped`：降板した歌手の出演料が戻るか（D-023・D-027 で true） |
| `show`（T-108・T-117。宿題 H-013 の (2)） | `{ start, end, curveStep, clamp, generationWeights, base: { start, rise }, singer: { reachBase, popularityMid, popularityPer, buzzMid, buzzPer, lateGain }, grade: { skillMid, skillPer, tilt, value, points, flat, reach, decay }, highlight: { grades, minutes, rate }, fatigue: { strongAt, grace, per, cap }, shortfall, close: { range, per }, rivals: [{ key, name, points: [{ at, value }] }], rivalYear, outlook: { high, even }, texts: { extras: { host, stage, guest, reuseSet } } }` | 本番と視聴率（式は `src/engine/config.js` の `show` の注。ここは名前の約束）。`start`・`end` は放送の時間（0時からの分）、`curveStep` は点の間隔（分）、`clamp` は自局の数字を収める幅。`grade.points` は審査の得点（Q4 の案 A：出来から決める）、`grade.value` は出来が視聴率に足す分。`close` は接戦ボーナス、`highlight` は目玉、`fatigue` は同じ世代に強い歌手が続くと離れる分。`rivals` は他局の時刻ごとの数字（あいだは直線）。`outlook` は曲順の見込みの境目（期待値の平均 − 目標）。`texts.extras` は view の `show.extras` の文 |
| `producer` の T-109 の値（宿題 H-014 の (1)） | `targetFollow`・`targetRiseMax`・`targetMissRise`・`rankBorders: { S, A, B, C }`・`missRankCap`・`legendGrade`（と T-004 からの `missLimit`・`targetStart`・`targetStep`・`retireMinYears`・`retireNeedsBest`） | 次の年の目標：届いた年は 今年の目標 ＋ （`targetStep` ＋（平均視聴率 − 目標）× `targetFollow` を `targetStep` 以上 `targetRiseMax` 以下に収めたもの）、届かなかった年は ＋ `targetMissRise`（`rating.decimals` で丸める）。`rankBorders` は最終評価の境目（他局トップとの差。S から見て差がその値以上の最初のもの、どれにも届かなければ D。決め方は下の注）。`missRankCap`：目標に届かなければこの評価より上にしない。`legendGrade`：終わりの結果カードの「伝説の名演の数」に数える出来。**`retireNeedsBest`**：true なら、勇退にはその年の平均視聴率が**前の年までの在任中の最高以上**であることが要る（同じでもよい）。**`retireNeedsMet`**（D-042。T-151 から。2026-12-14 回80 に PM が足した）：true なら、勇退にはその年に目標に届いた（`met`）ことが要る。D-042 の値は `retireMinYears` 4・`retireNeedsBest` false・`retireNeedsMet` true（企画書6節「在任4年以上で、その年に目標に届いていれば勇退を選べる（在任中の最高視聴率でなくてよい）」） |
| `growth`（T-110。宿題 H-015 の (1)） | `{ roster: { min, max }, drift: { popularity, skill, buzz: { rate, shift, noise }, stability: { rate }, veteranNoise }, farewell: { hint: { rookie, regular, veteran }, perAppearance, lowPopularity: { below, add }, max, maxPerYear, followThrough }, debut: { count, genreBase, deficit }, relations: { fade } }` | 年をまたぐ育ち（式は config の `growth` の注）。`roster` は顔ぶれの人数の幅、`drift` は数値の目安への戻りとぶれ、`farewell` は引退のほのめかしの確率と1年の人数の上限と本当に引退する確率、`debut` はデビューの人数の幅とジャンルの重み、`relations.fade` は残った相性が1つずつ消える確率 |
| `sim` の T-112 の値（宿題 H-017 の (2)） | `yearStepCap`・`surviveYears`・`reserve`・`refuseLimit`・`balanced: { theme, sponsors, offerWeights: { popularity, skill, buzz }, teamStrength: { popularity, skill }, orderKey: { popularity, skill } }` | `yearStepCap`：1年に apply する回数の上限（無限ループの歯止め。超えたら `ended: 'cap'`）。`surviveYears`：I4 の「5年」（在任年数がこれ以上のプレイを数える）。`reserve`・`refuseLimit`・`balanced` は 9.5節の2つの AI の決め方の値（9.5節の T-119 の段落） |
| **（ここから T-153 で足した行。D-041。2026-12-14 回90 に PM が案を書き、回93 に T-153 の実装（`src/engine/config.js`）に合わせて決まった中身に直した。キーの名前を変えるときは dev-engine が報告に書き、PM がここを直す）** | | |
| `train`（T-153） | `{ seasons: [{ key, label, event }], outcomes: [{ key, label, prob, popularity: [下, 上], buzz: [下, 上] }], texts: { pLabel, gainRange, gainOne, gainSeparator, gainNone, blocker, closed, closedNone, change } }` | 育成スピン（企画書2節・5節）。`seasons` は季節（3節の表の並び＝日付の順。`event` はその季節の予定のイベントのキー `trainSpring`・`trainSummer`・`trainAutumn`）。`outcomes` は役（3節の表の並び）：`prob` は出る確率（合計 1。**歌手によらない**＝D-044 の (7) の暫定）、`popularity`・`buzz` は上がる幅（両端を含む整数。**どれも 0 以上**。`miss` は `[0, 0]`）。上げるのは人気と話題性だけ（D-044 の (7) の暫定）。値は仮（T-154 で決める。目安は 9.5節の `trainRankUpRate`。T-153 の仮の値は config の注）（2026-12-14 回106：値は T-154 で決めた＝D-046。「歌手によらない」「上げるのは人気と話題性だけ」は回96 で PO が実装のまま決めた細部に入ると PM は読んだ＝D-045 の注）。`texts` は文のひな形：`pLabel`（7節 `train.odds[].pLabel`。`{pct}` は確率の百分率の整数。打診の `offer.texts.pLabel` と同じ形）、`gainRange`・`gainOne`（`train.odds[].gain` の1つの数値。幅があるとき `{field} +{min}〜{max}`、幅が1つの数のとき `{field} +{min}`）、`gainSeparator`（人気と勢いの文をつなぐ「・」。履歴の `{changes}` にも使う）、`gainNone`（どの数値も上がらない役の `gain`。「変わらない」）、`blocker`（回す前の `train.blockers`）、`closed`・`closedNone`（履歴と `eventClosed.summary`。`{season}` 季節のラベル・`{name}` 歌手の名前・`{outcome}` 役のラベル・`{changes}` 動いた数値の文。どの数値も動かなかったときは `closedNone`）、`change`（`{changes}` の1つ。`{field} {before}→{after}`）。**数値の名前（「人気」「勢い」）は `ambient.fieldLabels` を使い、`train` には持たない** |
| `timing.trainSpin`（T-153） | 数（秒） | 育成スピンのスロットの秒数（9.5節「秒数の数え方」）。仮 1.0（見本に育成スピンがないので、予算会議のスロット `budgetSpin` と同じ）。config では `timing` の `searchSpin` のすぐあとに置いた。M4 の演出で本物の長さに合わせる |
| **（ここから M4 で足した行。2026-12-15 M4 の計画で PM が案を書き、回221 に T-401（4d284ee）・T-402（d4fdd11）・T-409（0091277）の実装に合わせて案の印を外した。キーの名前・値は案のまま入った）** | | |
| `timing.fastForward`（M4。T-401） | 数（倍率） | 早送りの倍率（3）。待ちの秒数をこれで割る。M2 からの画面側の定数 `FAST_FORWARD` を config に移した（D-048 (8) の決着。D-056 (7)）。画面は T-402 から `src/ui/app.js` の `FAST_FORWARD`＝`ui.pace.fastForward` がこの値を読む（名前・意味は前のまま） |
| `timing.reducedMotion`（M4。T-401） | 数（0〜1 の倍率） | 端末が「視差効果を減らす」（`prefers-reduced-motion: reduce`）のとき、`timing.effectKeys` の秒数に掛ける倍率（0.25。D-056 (4)）。自動の進みの1歩（`month`・`week`・`day`）と本番の `showOpen`・`perform`、`result` には掛けない（9節「演出・音・振動（M4）」の「動きを減らす設定」） |
| `timing.effectKeys`（M4。T-401） | 文字列の配列 | 「演出」の秒数のキーの一覧（`reducedMotion` を掛けるもの）：`['eventFlash', 'budgetSpin', 'offerSpin', 'searchSpin', 'trainSpin', 'gradeSpin', 'reelStagger']`。画面（`ui.motion.ms`）とテスト（`tests/engine/view-t401.test.mjs`）が同じ一覧を読む（2か所に持たない）。自動の進みと `showOpen`・`perform`・`result` を入れない |
| `timing.reelStagger`（M4。T-401） | 数（秒） | リールが2本以上のとき、1本目が止まってから次のリールが止まるまでの間（0.28。見本の 280ms）。各スロットの秒数（`budgetSpin` など）の**中**に収める（`reelStagger` ＜ 各スロットの秒数。9.5節。式に足さない）。リールが2本なのは予算会議だけ |
| `timing.gradeSpin`（M4。T-401） | 数（秒） | 本番の1組の出来のリールが回って止まるまで（1.2）。`perform` の**中**に収める（`gradeSpin` ≤ `perform`。9.5節。式に足さない） |
| `sound.tunes`（M4。T-401） | 数 | ジャンルごとの曲の数（企画書3節「各ジャンル3曲ずつ」。3）。view の `singer.tune` が 1〜この数（`Dopa.singers.tuneOf`。7節 (n1)）。曲そのもの（音階・テンポ・リズムの型）は画面の持ち物（9節の `ui.music`） |

- **`timing` のキーの並び（M4 の終わり。宿題 H-046 (3)）**：`month`・`week`・`day`・`eventFlash`・`budgetSpin`・`offerSpin`・`searchSpin`・`trainSpin`・`showOpen`・`perform`・`result`（ここまでが秒数）・`fastForward`・`reducedMotion`（倍率）・`effectKeys`（配列）・`reelStagger`・`gradeSpin`（秒数）。**`Object.keys(config.timing)` を秒数として回すと、配列と倍率が混ざる**（秒数のキーを並べるときは名前で選ぶか、`effectKeys` を使う）。`tests/engine/config.test.js` がこの並びを見る
- **値（T-409。2026-12-16 回221 に PM が足した）**：T-409 は実機の返事（`docs/qa/device-check.md`）がまだないので、`timing` の値もキーも変えなかった（D-057 (6)。I5 は 125.0秒のまま）。`tests/engine/config.test.js` の「T-409 ドパ歌：秒数（config.timing）の値は M4 の仕上げの値のまま」が全部の値を固定する（宿題 H-046 (1)）。値を変えるタスクは、このテストを直し、I5 を測り直す（9.5節）

- **`calendar.periodStarts.week` は config に残す**（2026-12-13、PM。宿題 H-005）。エンジンは発表の翌日から計算しない。出場歌手の発表の日（`eventDates.announce`）を動かすときは、`periodStarts.week` も発表の翌日に合わせて動かす（D-014 のとおり、週ごとは発表の翌日から）。食い違えば `tests/engine/config.test.js` が落ちる（「週ごとの始まりが発表の翌日」を見ている）。理由：いまの実装とテストのままで済み、M1 の途中でエンジンを触らずに済む。月ごとの1歩が発表の日を越えないこと（4.2節）は、エンジンが `eventDates.announce` から数える
- 日付の形は `{ month, day }`、通し番号の day はエンジンが数える（3節「暦」）
- **値は config を見る（T-119）**：この小節は名前と形の約束で、値を書かない。T-113（調整1）で動かした値（`budgetMeeting.amounts`・`jackpotFrom`、`news` の確率、スポンサー `s5` の `add`、急な話 `slugger` の `cost`、`trouble.heavy.base`、`show.shortfall.strength`、`show.rivalYear.lift`、`producer.targetStart`、`producer.rankBorders`）も、キーは変わっていない。上の `show.shortfall`・`show.rivalYear` の行の「値は仮（T-113 から合わせる）」の、合わせた値と測った結果は `src/engine/config.js` の注にある。T-121（調整2。D-033・D-037）で動かした値（`news.scandal.prob`・`news.boom.prob`、スポンサー `s1` の `add`、`budgetMeeting.amounts`・`jackpotFrom`・`odds` の `even` と `high` の `weights`、`stage.options[].cost`、`producer.targetStart`、`producer.rankBorders.B`）も、キーは変わっていない（2026-12-14 回68 に PM が `src/engine/config.js` を読んで確かめた。形も同じ：`budgetMeeting.amounts` は5つの額、`odds[].weights` は額と同じ数の重み、`stage.options` は4つのまま）。値と理由と測った結果は config の `news`・`sponsor`・`budgetMeeting`・`stage`・`producer` の注にある。`config.sim`・`show.shortfall.strength`・`offer.auto`・`news.search.prob` は T-121 で動かしていない。T-154（M1.5 の調整。D-046）で動かした値（`train.outcomes` の `prob` と `popularity`、`producer.rankBorders.S`・`A`）も、キーは変わっていない（2026-12-14 回106 に PM が `git diff 9cdddbe 72b1d44 -- src/engine/config.js` で確かめた。注を除いて変わったのは `train.outcomes` の4行と `rankBorders` の1行だけ。形も同じ：`train.outcomes` は4つの役のまま、並びと `key`・`label`・`buzz` は同じ、`prob` の合計は 1）。値と理由と測った結果は config の `train`・`producer` の注にある。`growth.drift`・`singer.fee`・`config.sim` は T-154 で動かしていない
- **最終評価の境目（`producer.rankBorders`）の決め方（T-119。D-028・D-030・D-031、宿題 H-018 の (1)・H-019 の (1)）**：`balanced` の AI で目標に届いた年の「他局トップとの差」（`rivalDiff`）の分位に置き、0.5 刻みに丸める（S は約 85% 点、A は約 70% 点、B は約 40% 点、C は約 17% 点）。他局の強さ・目標・予算会議の額を動かしたら、同じ決め方で測り直す（測った値は config の `producer.rankBorders` の注）。合っているかの物差しは D-028 の「1つに偏りすぎない」＝ **`node tools/sim.mjs` の全部の年で、`balanced`・`popular` のどちらも S〜D のどれも 50% 以下**（D-030。参考の表の「最終評価 S/A/B/C/D」）。C と D は予算会議の当たりやすさ（`budgetMeeting.byRank`）が同じなので、C の境目だけを動かしても I1〜I7 は変わらない

### 3.2 state の内部（T-119。2026-12-13 に PM が足した。宿題 H-009 の (6)、H-010 の (1)、H-011 の (1)、H-012 の (2)、H-013 の (2)、H-014 の (1)、H-015 の (1)）

state は JSON にできる素の値だけ（1節）。下は **UI との約束ではない**（UI は state を読まず、view だけを読む。7節）。テスト（`tests/engine/`・`tests/flow/`）、`Dopa.sim` の測る読み取り（`playRun` の `yearRow`。AI の判断には使わない）、`Dopa.save`（M3 の `toRun`）が読む。形は dev-engine が変えてよい（変えたら報告に書き、PM がここを直す）。正は `src/engine/uta.js` の頭の注。

| キー | 形 | いつまで | 中身 |
| --- | --- | --- | --- |
| `choices` | `{ theme, host, sponsors: [id], stage: [id] }` | 年ごと | 今年決まったもの（`proceed` で決まる。ケチ進行で変わる。`sponsors` は不祥事で撤退したものが外れ、見つかった代わりが入る） |
| `draft` | `{ theme, host }` か `{ sponsors: [id] }` か `{ stage: [id] }` か null | そのイベントのあいだ | 企画会議・スポンサー営業・演出の発注で選んでいる途中のもの |
| `cast` | `[{ id, fee, feeKey, team }]` | 年ごと | 今年の出場者（承諾した順。`fee` は提示した額、`team` は発表の前は null。降板で外れ、代役とケチ進行の入れ替えで替わる） |
| `offers` | `{ declined: [id], holds: { id: 回数 }, last: { singerId, answer } \| null }` | 年ごと | 今年の打診の記録 |
| `happened` | `{ boom, scandal, guest, heavy }` | 年ごと | 今年もう起きた勝手に起きるもの（`boom`・`scandal`・`guest` は1年に1回までの印、`heavy` は今年の重いトラブルの回数） |
| `news` | `{ kind, sponsorId, delta, searched, found, replacementId }` か null | phase `news` のあいだ | スポンサーのニュース |
| `guestOffer` | `{ id }` か null | phase `guest` のあいだ | 急な話の出演者 |
| `guest` | `{ id, at, length }` か null | 年ごと | 呼んだ急な話（本番の時刻と長さ。ケチ進行でとりやめると null） |
| `reuseSet` | 真偽 | 年ごと | ケチ進行でセットを去年の使い回しにしたか |
| `borrow` | 億円 | 年ごと | 今年の前借りの合計（D-019。`nextYear` で翌年の `budgetPenalty` に移してから 0 に戻る） |
| `cutting` | `{ done: [文], gain }` か null | phase `cut` のあいだ | このケチ進行でやったことと戻ったお金の合計 |
| `cuts`・`cutTimes` | `[文]`・数 | 年ごと | 今年のケチ進行でやったことの全部（7節 `result.cuts`）と、ケチ進行の画面に入った回数（7節 `ending.cutCount` の材料） |
| `trouble` | `{ singerId, team, kind }` か null | phase `trouble` のあいだ | いま開いている降板（`team` は発表の前は null） |
| `dropouts` | `[{ singerId, kind, day, choice, subId }]` | 年ごと | 今年の降板（手当てを決めた順。`choice` は `shrink`・`substitute`、`subId` は代役か null） |
| `dropoutYears` | `[year]` | 年をまたぐ | 降板が起きた年（企画書 I1。9.5節 `yearRow.dropout`） |
| `order` | `[singerId]` か null | 年ごと | 曲順（出る順の歌手の id の配列。曲順の発表に入るときに作る。組は `cast` の `team`、時刻は曲順の数から毎回決める） |
| `show` | `{ index, total, scores: { shu, gin }, curve: [{ minute, us, r1, r2, r3 }], results: [{ singerId, team, grade, score }], runs: { <世代>: 数 }, lastGrade, rating, genTotals: { <世代>: 数 }, ended: { winner, decidedAtLast, avgRating, rivalAvg } \| null }` か null | 年ごと | 本番の進み（本番に入るときに作る）。`index` は次に歌う組の番号、`total` は本番に入ったときの出場者の数、`runs` は世代ごとに続けて届いていない組の数、`lastGrade` は前の組の出来、`genTotals` は世代ごとの数字を点ごとに足したもの（世代の平均視聴率 ＝ `genTotals[g]` ÷ `curve.length`。スポンサーの条件 `genRating` の判定が使う） |
| `judged` | 6節 `yearJudged` の中身に `rivalAvg`・`winner`・`scores`・`decidedAtLast`・`missStreak`・`nextTarget`・`nextBudgetPenalty`・`legends`・`cutTimes` を足したもの、か null | phase `result` のあいだ | 今年の結果の判定（本番を閉じたときに作り、`nextYear` が読んでから空になる） |
| `history` | `[{ year, avgRating, target, met, rivalDiff, rank, winner, legends, cutTimes }]` | 年をまたぐ | 年ごとの結果（終わりの結果カードと、勇退の条件の「在任中の最高」が読む） |
| `lastYear` | `{ avgRating, rivalDiff, rank }` か null | 年をまたぐ | 去年の結果（予算会議の当たりやすさ。`nextYear` で `judged` から作る。1年目は null） |
| `ending`・`finished` | `{ reason }` か null・真偽 | 年をまたぐ | `retire`・`toEnding` のあと `ending`、`finish` のあと `finished` が true |
| `farewellHints`・`farewells` | `[singerId]`・`[{ id, name, year }]` | 年をまたぐ | 今年、引退のほのめかしが立っている歌手（7節 `singer.farewellHint`）と、引退した歌手（`year` は最後に顔ぶれにいた年。名前をデビューの歌手に使い回さないために残す） |
| `counts` | 9.5節「秒数の数え方」 | 年ごと | 1年の秒数の材料（`spins.search` は代わりのスポンサー探しの回数。**T-153 から `spins.train`**＝育成スピンの回数） |
| `v` | 数（`Dopa.config.storage.stateVersion`。いまは 1） | 年をまたぐ | state の形の版。`create` が `config.storage.stateVersion` を入れ、`Dopa.save.toRun`・`resume` が同じ定数と比べて、違えば読まない（T-303。8.1節。年の進行などのエンジンの規則は読まない）。上げる決まりは 8.1節（回78 で足した。以下この表の終わりまで同じ。T-303 の分は 2026-12-15 回182 に PM が直した） |
| `game` | `'uta'` | 年をまたぐ | ドパ歌の state の印（8節の `toBest` が `game` が `'uta'` のときだけ数を返す。T-201 で名前空間を `Dopa.engine` にしたあとも `'uta'` のまま（D-048 の PM が決めたこと）。値を変えるなら `toBest` も一緒に変える） |
| `relations` | `[{ a, b, kind, reason }]` | 年をまたぐ | 歌手どうしの相性（`a`・`b` は歌手の id で、`a` は顔ぶれの並びで前の人。1組1行で、両方向で同じ。`kind` は `like`・`dislike`、`reason` は理由の文。`nextYear` で入れかわる＝`growth.relations.fade` と新しい相性。画面は 7節 `singer.relations` を読む） |
| `nextSingerId` | 数 | 年をまたぐ | 次にデビューする歌手の番号（`create` は顔ぶれの数 ＋ 1。デビューのたびに 1 増える。歌手の id は `Dopa.singers.idOf(番号)`） |
| `budgetPenalty` | 億円 | 年をまたぐ | 次の予算会議の額から引く分（D-019）。`nextYear` で、スポンサーの条件を落とした分と今年の前借り（`borrow`）の合計（`judged.nextBudgetPenalty`）を足し、予算会議の `proceed` で引いて（行 `penalty`）0 に戻す。6節 `yearStarted.budgetPenalty` はこの値 |
| `done` | `[予定のイベントのキー]` | 年ごと | 今年閉じた予定のイベント（勝手に起きたもの（`event.random` が true）と `cut` は入らない）。**T-153 から**：育成スピンは phase の名前 `train` ではなく、予定のイベントのキー（`trainSpring` など）で入る（3節の「予定のイベントのキーと phase の名前」。7節 `next` が閉じたものを除くため） |
| `event` | `{ key, day, random, scheduled? }` か null | イベントを開いているあいだ | いま開いているイベント（`key` は phase と同じ、`day` は開いた日、`random` は勝手に起きたものか。6節 `eventOpened` と同じ中身。閉じると null）。**`scheduled`（T-153 から。2026-12-14 回93 に PM が実装に合わせて書いた）**：予定のイベントのキー。**phase の名前と予定のイベントのキーが違うときだけ**持つ（いまは育成スピンの3つだけ。例 `{ key: 'train', day, random: false, scheduled: 'trainSpring' }`）。ほかの予定のイベント・勝手に起きたもの・`cut` の `event` は T-152 と同じ形で、`scheduled` を持たない。使うところ：イベントを閉じるとき `done` には `event.scheduled \|\| event.key` を入れる、7節 `next` は開いているものを `event.scheduled \|\| event.key` で除く。`advance` は予定のイベントのキーから `Dopa.train.phaseOf` で開く phase を決める（2節） |
| `train`（T-153 から） | `{ season, spun, singerId, outcome, changes: [{ field, before, after }] }` か null | phase `train` のあいだ（年の始め＝`startYear` で null、`proceed` で null に戻す） | 育成スピン（`season` は季節のキー、`spun` は回したか、回す前は `singerId`・`outcome` が null で `changes` が空。回したあとの `outcome` は役のキー、`changes` は人気 → 話題性の順に**いつも2行**（動かなかった数値も `before` ＝ `after` の行で入る。6節 `trainSpun.changes` からランクを除いたもの）。`create` のあとも null）。T-153 で決まった形（回90 の案のまま。`meeting` と同じ扱い） |
| `meeting` | `{ spun, amount, jackpot }` か null | phase `budget` のあいだ | 予算会議のスロット（`spun` は回したか、`amount` は出た額（億円。回す前は null）、`jackpot` は当たりか。`proceed` で `money` に移して null） |
| `money` | `{ decided, meeting, adjust: [{ key, label, value }], spend: [{ key, label, value }] }` | 年ごと | 予算（`Dopa.money` の形。`decided` は予算会議を閉じたか、`meeting` は予算会議の額、`adjust` は予算会議の額のほかの増減（＋も−も）、`spend` は使ったお金（正の数）。司会・スポンサー・演出・歌手の行は `id` も持つ（view の `lines` には出さない）。合計・使ったお金・残りの数え方は 4.4節。画面は 7節 `budget` を読む） |
| `feed` | `[feedItem]`（6節の形 `{ day, dateLabel, kind, text, delta }`） | 年ごと | 今年の履歴（**古い順**。月の見出しは持たず、view で新しい順にして見出しを入れる。7節） |

- 上の表にない上の階層のキー（`seed`・`rng`・`mode`・`year`・`target`・`missStreak`・`phase`・`day`・`singers`）は、3節の入口・暦・名前の約束と 7節の view の項目と同じ意味（`rng` は `Dopa.rng` の `save()` の値、`singers` は `src/engine/singers.js` の頭の注の形）。正は `src/engine/uta.js` の頭の注（回78 で足した）
- **歌手の個人差のキー `feeJitter`（D-043。T-152 から。2026-12-14 回85 に PM が案を足し、回87 に実装に合わせて決めた）**：ギャラの相場を年をまたいで決め直すために、生まれのときに `Dopa.singers.drawFeeJitter` で引いた個人差を、歌手（`singers[]` の1人）が持つ。−`singer.fee.spread`〜＋`spread` の数で、**丸めない**（生まれのときの相場を T-151 と同じ値にするため）。キーの並びは `fee` のすぐ後ろ（`id, name, genre, appearances, popularity, skill, buzz, stability, fee, feeJitter, reach`。正は `src/engine/singers.js` の頭の注）。年をまたいで残す（デビューの歌手も生まれのときに持つ）。JSON の数で、view と UI は読まない（7節の `singer` に出さない。`Dopa.singers.view` は項目を1つずつ書き出すので出ない）。**キーのない歌手（T-152 より前の形の state）は個人差 0 として扱う**（`nextYear` の (2) で相場を決め直すとき）。M3 の `toRun` はこのキーも保存する
- `Dopa.save.toRun`・`resume`（8.1節。T-303）は、この表のキーと上の階層のキー（下の段落）の全部、`create` の state の**46キー**を、年の始めの値の種類（`src/engine/save.js` の `RUN_SHAPE`）で見る。年の始めに保存するので、「そのイベントのあいだ」「phase … のあいだ」のキーは null（`event`・`ending` は null、`meeting`・`train`・`draft`・`trouble`・`news`・`guestOffer`・`guest`・`show`・`cutting`・`judged` は null かオブジェクト）。**state のキーを足す・消すタスクは、`RUN_SHAPE` も直し、`v` を上げる**（8.1節。`tests/engine/save.test.mjs` が「`create` のキーが1つでも欠けたら null」を見るので、`RUN_SHAPE` に足し忘れると落ちる）（2026-12-15 回182 に PM が T-303 の実装に合わせて直した）
- 「年ごと」は `nextYear` のあとの年の始めに空にする（`startYear`）もの、「年をまたぐ」は残すもの
- お金の費用は `proceed` のときに計上する（企画会議の司会・スポンサーの協賛・演出の代金）。打診の出演料は承諾のとき、急な話の出演料は呼んだとき（4.4節の T-119 の段落）。`choices`・`draft` は state の内部で、画面は view の `plan`・`sponsor`・`stage` を読む（宿題 H-009 の (6)）

## 4. 局面（phase）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

phase の名前と画面の id（`listScreens()`）は同じにする（タイトルだけは phase がない）。画面の一覧は企画書11節「画面一覧」（D-018）。

| phase | 画面 | 出せる操作 | 次の phase |
| --- | --- | --- | --- |
| （なし） | `title`（タイトル） | — （UI が `create` を呼ぶ。続きからは `Dopa.save.resume`。D-004、T-303・T-304 で作った。8.1節） | `year` |
| `year` | `year`（年の進行：日付、予算の残りと増減、月の帯、次の予定、勢いのある歌手、履歴） | `advance` | その歩みの途中でイベントが起きたら、そのイベントの phase。12月31日に着いたら `show` |
| `budget` | `budget`（予算会議：予算のスロット） | `spinBudget`（1回だけ）→ `proceed` | `year` |
| `plan` | `plan`（企画会議：テーマと司会） | `pickTheme`、`pickHost`、`proceed`（両方を選んだあと） | `year`（予算が0を割れば `cut`） |
| `train` | `train`（育成スピン：注目する歌手を1組選んでスロットを回す。役の確率の目安、上がった数値とランク。春・夏・秋。**T-153 から。D-041**） | `spinTrain`（1つの育成スピンで1回だけ。顔ぶれの1人を選ぶ）→ `proceed` | `year`（お金を動かさないので `cut` に入らない） |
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

**結果・終わり・年をまたぐときの細部（T-119。宿題 H-014 の (1)、H-015 の (1)）**

- `result` の `actions()` の並び：更迭（`verdict` が `fired`）なら `[toEnding]` だけ。それ以外は `[nextYear]`、勇退を選べる年（`canRetire`）は `[nextYear, retire]`（取り返せない選択なので `retire` を先頭にしない）
- `finish` のあとも phase は `ending` のままで、`actions()` は空（`[]`）。UI はタイトルへ戻る
- **`nextYear` のときに起きること（T-110。`Dopa.growth.nextYear`）**：次の年の目標・去年の結果（`lastYear`）・前の年の差し引き（`budgetPenalty` ＝ それまでの分 ＋ `judged.nextBudgetPenalty`）を入れたあと、年をまたぐ育ちを行い、年ごとのものを空にする（3.2節）。育ちの順と、乱数を引く順：
    1. 出場回数：今年の本番で歌った歌手（`state.show.results`。降板した歌手は歌っていないので数えない）の出場回数を 1 足す（格はここで変わりうる）。乱数を引かない
    2. 数値の動き：顔ぶれの並びの順に、歌手ごとに between（人気のぶれ）→ between（歌唱力のぶれ）→ between（話題性のぶれ）→ next（**使わずに捨てる**。T-151 まで引いていたギャラの float の1つぶん。`float` も `next()` を1回呼ぶだけなので、引く数と順は T-151 と同じ）。安定度は目安へ戻す（ぶれなし）。ギャラの相場は、動いたあとの人気・話題性と (1) のあとの格と、歌手の個人差（`feeJitter`。3.2節）から `Dopa.singers.feeAt` で**決め直す**（下の「ギャラの相場が毎年動く決まり」。**T-152 から。D-043**。2026-12-14 回87 に PM が実装に合わせて直した）。乱数の数と順が T-151 と同じなので、2年目の始めの乱数と、歌手の相場のほかの数値は、同じシードと操作なら T-151 と同じになる
        - ~~歌手ごとに between → between → between → float（ギャラの spread）。安定度は目安へ戻す（ぶれなし）、ギャラの相場は引き直す~~（T-110〜T-151 の形。毎年 ±`singer.fee.spread` の乱数を引き直すので、人気が上がってもギャラが下がる年があった。D-043 で変えた。理由は 10節の段落）
    3. 引退：ほのめかし（`farewellHints`）が立っていた歌手ごとに chance(`followThrough`)（1 以上なら引かない）。引退した歌手の相性も消える
    4. 相性の入れかわり：残った相性ごとに chance(`relations.fade`)（0 以下なら引かない）
    5. デビュー：between（人数）→ 1人以上なら int(`SEED_SPACE`)（名前の流れの種）→ 1人ごとに weighted（ジャンル）→ 歌手の生成（`Dopa.singers.createSinger` の順）。名前は別の流れで引く
    6. 相性を足す：仲よし・不仲の数が `config.singer.relations` の `like`・`dislike` に足りない分を `Dopa.singers.makeRelations` で足す（その順）
    7. 次の年のほのめかし：5 でデビューした歌手を除く歌手ごとに chance（確率は `hintChance`）。`maxPerYear` 人に届いたあとも、残りの歌手のぶん引く
- 1年目の顔ぶれにはほのめかしを立てない（`create` は乱数の順を変えないため）ので、**最初の引退は3年目の始め**（2年目の `nextYear` のあと）

**ギャラの相場が毎年動く決まり（D-043。T-152 から。2026-12-14 回85 に PM が書いた。企画書3節「ギャラの相場：人気に合わせて毎年動く（育てて大物になるほど高くなる）」）**

守る約束（T-152 の検証の qa が、ここと実装・テストを突き合わせる。T-152 の完了条件1〜3）：

- **動くのは年をまたぐときだけ**：歌手のギャラの相場（state の歌手の `fee`、view の `singer.fee`）が変わるのは、`nextYear` の (2) と、生まれのとき（`create`、(5) のデビュー）だけ。年の途中（4.2節の (4) の勢い・人気の上下、4.3節の軽いトラブルの週刊誌の報道、T-153 の育成スピン）で人気・話題性が動いても、相場は動かない。打診の額（相場 × `offer.fees` の倍率）、代役のギャラ（`trouble.substitute.fee` の提示の額）、ケチ進行の替わりの歌手の額（相場どおり）は、そのときの相場（今年の始めに決まった相場）から出す（T-151 までと同じ）。今年スピンや上下で人気が上がった歌手も、今年は前の相場で打診でき、翌年から上がる（D-043 の理由の文）
- **年をまたいだ比べ方（2026-12-14 回87 に PM が書き足した）**：下の「年をまたいで」「上がった」「下がった」「変わらなかった」は、**相場を決めた時どうし**（Y 年の始め → Y+1 年の始め。Y 年の始めは `create` か Y−1 年の `nextYear` のあと）の、人気・話題性・格を比べる。言いかえると、**相場はいつも、年の始めの 人気・話題性・格・個人差 だけで決まる**。年の途中で動いた人気・話題性（勢い・人気の上下、週刊誌の報道、発表の話題性、T-153 の育成スピン）は翌年の相場に入る（D-043 の「今年育てた歌手は翌年から上がる」）ので、**結果の phase（`result`）と次の年の始め（`nextYear` の前後）では比べない**。例：年の途中で人気が 50 → 60 になり、年をまたぐ戻りで 57 になった歌手は、`nextYear` の前後では人気が下がって見えるが、相場は年の始めの 50 の額から 57 の額に上がる（約束どおり）
- **毎年の乱数で引き直さない**：年をまたいで人気・話題性・格が変わらなかった歌手は、相場が変わらない
- **人気の向きに合わせる**：話題性と格が変わらず人気が上がった歌手の相場は下がらない。話題性と格が変わらず人気が下がった歌手の相場は上がらない
- **格の向き**：格が上がると相場が上がる向き（`singer.fee.tierRate`。初出場 < 常連 < 大御所）は変えない（育てて大物になるほど高くなる）
- **幅と刻み**：相場はいつも `singer.fee.range` の中で、`fee.decimals` の刻み。上の「下がらない」「上がらない」は、丸めと幅の端で同じ値になってよい
- **生まれのときは変えない**：`create` とデビューのギャラの決め方と、生まれのときの乱数の数と順（`createSinger` の「出場回数 → 人気 → 歌唱力 → 話題性 → 安定度のぶれ → ギャラのぶれ → 届く世代 …」）は T-151（00fe99f）のまま。`create` の state は T-151 と同じ（歌手の個人差のキー `feeJitter` を除いて同じ。3.2節）。1年目の乱数の固定の値（`tests/engine/` の `RNG_AT_98B0BA9`・`RNG_AT_43A2F5F`。どちらもシードごとの1年目の値）は変わらない。生まれのときに乱数を足さないと作れないなら、足す前に報告し、PO が決める
- **view の形は変えない**：`singer.fee` は「ギャラの相場」のまま（キー・意味・刻み）。個人差は view に出さない（7節）
- C6・C7（`apply` が渡した state を書き換えない、同じシードと操作で同じ、JSON で往復できる）は、足したキーにもあてはまる

T-152 で決まった中身（回85 では「暫定。dev-engine が決めてよい」と書いたところ。dev-engine が決めて報告し、2026-12-14 回87 に PM が `src/engine/singers.js`・`growth.js` と突き合わせて書いた。式・乱数の順・部品とキーの名前は、守る約束を満たすかぎり dev-engine が変えてよい。変えたら報告に書き、PM がここと 2節・3.1節・3.2節を直す）：

- **式**：相場 ＝ round（`range` に収めた（（`base` ＋ `perPopularity` ×（人気 − `popularityFrom`）＋ `perBuzz` ×（話題性 − `buzzFrom`））× `tierRate[格]` ×（1 ＋ 個人差 `feeJitter`））、`decimals`）。`Dopa.singers.feeAt` が計算する（乱数を引かない）。生まれのときも年をまたぐときも同じ式（計算の順も T-151 の `feeOf` と同じ）なので、`create` のときの相場は T-151 と同じ値になり、数値が変わらなければ相場も変わらない。`perPopularity`・`perBuzz` が 0 以上で `tierRate` が格の順に大きいあいだは、人気・話題性・格のどれも下がらなければ相場は下がらない（約束にするのは上の「人気の向き」「格の向き」だけ。話題性の向きは config の値しだい。いまは `perBuzz` が正）
- **いつ決めるか**：生まれのとき（`createSinger`：`drawFeeJitter` で個人差を1つ引いて残し、`feeAt` で相場を決める）と、`nextYear` の (2)（動いたあとの人気・話題性、(1) のあとの格、残した個人差から `feeAt` で決め直す）だけ。年の途中では相場に触らない
- **乱数の順**：生まれのときは T-151 と同じ（「ギャラのぶれ」の位置で float を1つ。`drawFeeJitter`）。年をまたぐときは (2) の歌手ごとに between → between → between → next（使わずに捨てる。T-151 と同じ数）。そのため、同じシードと操作なら、2年目の始めの乱数と歌手の相場のほかの数値は T-151 と同じ（回85 の案の「前と同じ数を引いて使わない形」を dev-engine が選んだ。I1〜I7 の動きをギャラの決め方だけのせいと読むための形で、前の順を残す値打ちは T-153 で1年目から乱数の順が変わるまで）
- **部品**：`feeAt(popularity, buzz, tier, jitter)`（乱数を引かない）、`drawFeeJitter(rng)`（float を1つ）、`feeOf(rng, popularity, buzz, tier)`（前と同じ形。中身は drawFeeJitter → feeAt）。2節
- **個人差のキー**：`feeJitter`（丸めない数。`fee` のすぐ後ろ。view に出さない。キーのない歌手は個人差 0）。3.2節
- **config**：`singer.fee` のキーは足しも変えもしていない（`spread` の意味は 3.1節）

### 4.1 進め方とタップの数

| 画面 | 止まる理由（V2） | 最少のタップ |
| --- | --- | --- |
| `year` | 止まらない（自動で進む。止める・早送りは UI だけの操作で、エンジンには届かない）。T-203 から：1歩の待ちは `config.timing[view.period.key]` 秒で、早送りのときはこれを早送りの倍率で割る。**早送りの倍率 ×3 は `config.timing.fastForward`**（M4 の T-401 で config に置き、T-402 から画面の `ui.pace.fastForward` がそれを読む。D-048 (8)・D-056 (7)。3.1節。2026-12-16 回221 に PM が直した）。~~画面側の定数 `FAST_FORWARD`（config ではない）~~（M2〜M3 の形。2026-12-14 回121 に PM が書いた）。**置き場所は T-209 から `src/ui/app.js` の `ui.pace`**（`ui.pace.fastForward`。止める・早送りの状態も `ui.pace` にあり、年の進行と本番が同じ状態を使う。9節「画面を動かす入口」。2026-12-15 回149 に PM が直した）。~~`src/ui/screen-year.js` の先頭~~（T-203〜T-208 の置き場所） | 0 |
| `budget` | スロット（1期＝1タップ）と大事な知らせ（今年の予算） | 2（`spinBudget` → `proceed`） |
| `plan` | 選択が要る | 3（`pickTheme` → `pickHost` → `proceed`） |
| `train` | スロット（1期＝1タップ）と選択（誰を育てるか）。春・夏・秋の3回（T-153 から。D-041） | 2（`spinTrain` → `proceed`）× 3 |
| `sponsor` | 選択が要る | 1（選ばずに `proceed`） |
| `news` | 大事な知らせ（予算が動く） | 1（不祥事で代わりを探すと2） |
| `offer` | 選択が要る（誰に、いくらで） | 2（`autoOffer` → `proceed`。おまかせの中で断られても、そろうまで続ける） |
| `stage` | 選択が要る | 1（選ばずに `proceed`） |
| `guest` | 選択が要る（勝手に起きたときだけ） | 1 |
| `cut` | 選択が要る（予算が0を割ったときだけ） | 削った回数 ＋ 1 |
| `announce` | 大事な知らせ（顔ぶれと組み分け）。エンジンが最初の組み分けを作るので、そのまま進める | 1 |
| `trouble` | 大事な知らせ（降板。勝手に起きたときだけ） | 1 |
| `order` | 選択が要る。エンジンが最初の曲順を作るので、そのまま進める | 1 |
| `show` | 止まらない（自動で進む。D-015）。最後に結果へ進むボタンだけ。T-209 から：最初の1組までの待ちは `config.timing.showOpen` 秒、そのあとは1組ごとに `timing.perform` 秒で `perform` を出す（早送りのときは `config.timing.fastForward` で割る＝`ui.pace.wait`。止める・早送りは `year` と同じ `ui.pace` の状態なので、年の進行で早送りにしていれば本番も早送りで始まる）。全員が歌うまで「結果へ」（`proceed`）は出ない（2026-12-15 回149 に PM が足した。秒数は 9.5節「秒数の数え方」） | 1 |
| `result` | 大事な知らせ（評価、続投か更迭か） | 1 |

- 何も起きない年（勝手に起きるイベントの画面がなく、ケチ進行もない年）の最少は **19タップ**（T-153 から。D-041。2＋3＋2＋1＋2＋2＋2＋1＋1＋1＋1＋1。内訳は日付の順に `budget`・`plan`・`train`（春）・`sponsor`・`train`（夏）・`offer`・`train`（秋）・`stage`・`announce`・`order`・`show`・`result`。`year` は0）。~~13タップ（2＋3＋1＋2＋1＋1＋1＋1＋1）~~（T-152 までの形。育成スピンの3回 × 2タップが増えた。理由は 10節の段落）。1年の長さ（企画書 I5）は、タップの数ではなく、自動の進行と演出の秒数（`config.timing`）の合計で sim が測る（9.5節）
- **年をまたいだ知らせのある4月1日（T-302。宿題 H-040 の (1)。PO の判断 2026-12-15。D-051。2026-12-15 回182 に PM が実装と実測に合わせて直した）**：結果の「次の年へ」のあと、引退・デビューの知らせ（9節 `ui.newYearNotice`）がある年は、`year` を**止めた状態で**始め、「▶ 進める」の1タップで知らせを消して自動の進みを始める（知らせは時間では消えない。早送りの切りかえでも消えず、早送りの状態も変えない＝進めたらその速さで進む）。その年は `year` が1タップ（V2 の「大事な知らせ」）。知らせのない年は今までどおり止めずに進む（`year` は0）。止める・進めるは UI だけの操作で、エンジンには届かない
    - **タップの数（D-051。回160・181 の qa の実測）**：知らせ（引退かデビュー）は2年目以降の年の始めの**ほぼ毎年**にある（`Dopa.sim.decide(…, 'balanced')` で seed 1〜300 を最後まで遊ばせて、2年目以降の年の始め 975回のうち 965回＝99.0%。`config.growth.debut.count` が [1, 3] なので、デビューがほぼ毎年ある）。だから何も起きない年の最少は、**1年目が 19タップ、2年目以降はほぼ 20タップ**（19 ＋ `year` の1）。**続きから（8.1節）で始めた年は知らせが出ない**（知らせは画面の中の記憶で、保存に入らない）ので 19。スポンサーを2社選ぶ形なら、それぞれ 21・22（`sponsor` が 1 → 3）。ユーザーの返事（D-051）で、ほぼ毎年止まるこの形のままにする
    - ~~上の何も起きない年の19タップは変わらない（知らせのある年は、2年目より後で引退かデビューがあった年だけ）~~（M3 の計画の案の文。実測でほぼ毎年だったので直した。D-051）
- **M4 の演出でもタップの数は変えない（企画書 V2。2026-12-15 M4 の計画で PM が案を書き、回221 に T-402〜T-408 の実装と回220 の qa の実測に合わせて案の印を外した）**：スロットのリール（予算会議・育成スピン・打診の返事・代わりのスポンサー探し）は押した1タップで回り、**自分で止まる**（止めるタップは要らない）。回っているあいだの主ボタンは「止める」で、押すとその場で止まって結果が出る（演出を飛ばすだけで、エンジンには何も出さず、先へも進まない。D-056 (5)）。おまかせの打診（`autoOffer`）も返事のリールは1回だけ（D-056 (6)）。イベントの知らせ（`year` の上に出る `eventFlash` 秒の知らせ）も自分で消えて、その画面に切りかわる（知らせを押せばすぐ切りかわる。主ボタンではない）。本番の出来のリールは `perform` の中で自分で止まる。**例外は1か所**：本番の最後の組のリールが回っているあいだは、主ボタンが「止める」ではなく「結果へ」のまま（`view.show.done` になった時点で出す。押すとリールと曲を止めて結果へ進み、勝ち組の発表は見ない。タップは増えない。D-057 (1)）。だから上の表の最少と、何も起きない年の 19（2年目以降はほぼ 20）・スポンサー2社の 21／22 は M4 のあとも同じ（回220 の qa が `docs/qa/min-play.tpl.js`・`resume-play.tpl.js` を、動きを減らす設定とふつうの設定（`--motion normal`）の両方で回して確かめた：seed 4・33・39 で17画面に出会い、何も起きない年 21（2社）、seed 1〜150 の0社で 19 が41回・知らせのある 20 が9回、`Dopa.sim.decide` 0回。リールは待つだけで、「止める」を押す形は数えない）
- 作らない画面（MVP）：モード選択と番組の色（D-011。モードは通常だけ）。`title` にもモードを出さない

### 4.2 年の進行（`advance`）の決まり

- `advance` は**1歩**進める。1歩の大きさは、そのときの進み方で決まる：`month` なら**その月の終わりまで**（出場歌手の発表の日を越えない）、`week` なら**7日**（12月24日を越えない）、`day` なら**1日**
- 1日進めるごとに、その日のことを順に行う：(1) 予定の履歴（12月25日〜のリハーサルなど、`config.calendar` の日ごとの文）、(2) 予定のイベントの日なら、そのイベントを開いて止まる、(3) そうでなければ勝手に起きるものの抽選（4.3節）。画面が切りかわるものが出たら、そこで止まる、(4) 何も起きなければ、勢い・人気の上下と世の中の動きの抽選（履歴だけ）
- 歩みの途中でイベントが開いたら、残りの日は進めない（次の `advance` が続きから進める）
- 12月31日（本番の日）に着くと `show` に入る
- 履歴は state に持つ（1年ぶん。年が変わったら空にする）。view には新しい順に渡し、月の見出しの行（種類 `month`）を入れる。予算が動いた行には増減（`delta`）を付ける（企画書2節）
- 予定のイベントは、毎年かならず開く（**T-153 から11個**：`budget`・`plan`・`trainSpring`・`sponsor`・`trainSummer`・`offer`・`trainAutumn`・`stage`・`announce`・`order`・`show`。日付の順。育成スピンの3つは phase `train` を開く＝3節の「予定のイベントのキーと phase の名前」）。~~8個（`budget`・`plan`・`sponsor`・`offer`・`stage`・`announce`・`order`・`show`）~~（T-152 までの形。D-041 で3つ増えた。10節の段落）
- **育成スピンの日も、ほかの予定のイベントの日と同じ**（T-153 から。D-041）：上の (2) でイベントを開いて止まるので、その日は (3) 勝手に起きるもの（好調・不祥事・急な話・軽いトラブル・重いトラブル）と (4) 勢い・人気の上下・世の中の動きの抽選をしない（乱数を引かない）。そのため T-153 から、**1年目から乱数の順が T-152 と変わる**（春・夏・秋の日に引いていた抽選がなくなり、`spinTrain` の抽選が入る。5節の「育成スピンの決まり」）
- **上限・下限で数値が動かないとき（T-119。宿題 H-015 の (1)。T-110 で宿題 H-008 の (1) を直した）**：(4) の勢い・人気の上下で、歌手の数値が `config.singer.statRange` の上限・下限で止まって動かなかったとき（「勢い 99→99」）は、履歴の行も `momentum` イベントも出さない。乱数は動いたときと同じだけ引いたあとなので、乱数の順は変わらない
- **年の途中ではギャラの相場を動かさない（D-043。T-152 から。2026-12-14 回85 に PM が足した）**：(4) の勢い・人気の上下や、4.3節の軽いトラブル（週刊誌の報道で話題性が上がる）で人気・話題性が動いても、歌手の `fee`（ギャラの相場）は動かさない。相場が動くのは `nextYear` だけ（4節の「ギャラの相場が毎年動く決まり」）。T-151 までの実装も動かしていない（書いていなかった決まりを書いた）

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

**抽選の細部（T-119。2026-12-13 に PM が足した。宿題 H-011 の (1)、H-012 の (2)(3)、H-010 の (1)）**

- 1日の抽選の順と乱数（`uta.js` の `rollRandom`。起きうる期間のものだけ引く。1つ起きたら、その日はそこで終わる）：
    1. 好調：スポンサー営業を閉じたあと、契約したスポンサーがいて、今年まだなら chance(`news.boom.prob`)。起きたら pick（どのスポンサーか）
    2. 不祥事：スポンサー営業を閉じたあと、代わりでないスポンサーがいて、今年まだなら chance(`news.scandal.prob`)。撤退するのは協賛のいちばん大きいスポンサー（同じなら config の並び。乱数なし）
    3. 急な話：演出の発注を閉じたあと、曲順の発表の日より前で、今年まだなら chance(`guest.prob`)。起きたら pick（`guest.options` のどれか）。残りが出演料に足りなければ履歴の行（`feedTexts.guestMissed`）だけで、その日は 4 以降も勢い・人気の上下も引かない（その年はもう起きない）
    4. 軽いトラブル：歌手の打診を閉じた翌日〜12月30日（本番の前日）で、出場者がいれば chance(`trouble.light.prob`)。起きたら pick（出場者の誰か）→ weighted（中身）→ 週刊誌の報道なら between（`lightBuzzDelta`）。履歴の行だけ（種類 `trouble`）で、その日は勢い・人気の上下を引かない
    5. 重いトラブル：4 と同じ期間で、今年 `trouble.heavy.maxPerYear` 回より少なければ chance(その日の確率)。その日の確率は出場者の risk（3.1節の `trouble` の式）の合計を `dayCap` で頭打ち。起きたら weighted（誰に。risk の重み）→ weighted（中身）。画面 `trouble`。本番の前日（12月30日）にも開く（D-013）
- `chance` は確率が 0 以下か 1 以上なら乱数を引かない。`pick` は候補が1つでも1つ引く。打診を閉じた翌日からは、4（と 5）の乱数を毎日引く
- 重いトラブルが起きたら、その年を `dropoutYears` に入れる（9.5節 `yearRow.dropout`）
- **週刊誌の報道で話題性が動いても、`momentum` イベントは出さない**（履歴の行だけ。宿題 H-012 の (3)：PM が決めてよいとされたもので、いまの実装のまま書く。`momentum` は勢い・人気の上下（4.2節の (4)）だけが出す）
- **出場歌手の発表に入るときの話題性の動き（T-105。宿題 H-010 の (1)）**：`announce` に入るとき、出場者それぞれの話題性に `announce.buzz.all`（初出場は `rookie` も）と、企画会議のテーマの `effect.buzz`（そのジャンルか格の歌手）を足し、`statRange` に収める。乱数を引かない。履歴の行も `momentum` イベントも出さない（画面の `announce.buzz`（注目度）に出る）

### 4.4 予算とケチ進行

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

- 予算の合計 ＝ 予算会議の額 ＋ スポンサーの協賛 ＋ 好調の追加 − 不祥事の撤退 ＋ その他の増減（代わりのスポンサー、セットの使い回しで浮いたお金、前借りなど）
- 使ったお金 ＝ 司会のギャラ ＋ 出場者のギャラ（提示した額）＋ 演出の代金 ＋ 急な話の出演料（違約金を含む）
- 残り ＝ 合計 − 使ったお金。予算会議の前は合計も使ったお金も0（view の `budget.decided` が false）
- **イベントを閉じたとき（`proceed`・`passGuest`・`inviteGuest`・`shrink`・`substitute`）に残りが0を割っていたら、`year` ではなく `cut` に入る**（企画書2節「ケチ進行」）。`cut` は残りが0以上に戻るまで `proceed` を出さない
- 打診と代役は、予算を超えても出せる（企画書3節。あとでケチ進行になる）。司会・演出・急な話は、残りで払えるものしか選べない（企画書2節「残りの予算で買えるものだけ」。司会は予算会議のあとなので、払えない司会は選べない。暫定）
- ケチ進行の削り方は、そのとき削れるものだけを view に並べる（`id` はエンジンが付ける文字列）。並びは**失うものの小さい順**（暫定。式は dev-engine が決める）。ほかに削る手がないときだけ `borrow`（不足分を局から前借りし、翌年の予算会議の額から引く）を出す（D-019）。どんな状態でも、`cut` には少なくとも1つ削り方がある

**お金が動く時刻と細部（T-119。2026-12-13 に PM が足した。宿題 H-009 の (3)(6)、H-010 の (1)、H-011 の (1)、H-012 の (2)）**

| もの | お金が動くとき | 行（7節 `budget.lines` の key） |
| --- | --- | --- |
| 予算会議の額・前の年の差し引き | 予算会議の `proceed` | `meeting`・`penalty`（−） |
| 司会のギャラ | 企画会議の `proceed`（選んでいるあいだは動かない） | `host`（使ったお金） |
| スポンサーの協賛 | スポンサー営業の `proceed` | `sponsor`（＋。1社1行） |
| 歌手の出演料（提示した額） | 打診で**承諾したとき**（その場で使ったお金に入る。履歴の行は打診を閉じるときの1行だけ） | `singer`（使ったお金。1人1行） |
| 演出の代金 | 演出の発注の `proceed` | `stage`（使ったお金。1つ1行） |
| 好調の追加・不祥事の撤退・代わりのスポンサー | ニュースの `proceed`（`searchSponsor` はお金を動かさない。`sponsorSearched.delta` は見つかった代わりの協賛の額で、入るのは `proceed` のとき） | `boom`（＋）・`scandal`（−）・`sponsor`（＋） |
| 急な話の出演料 | `inviteGuest`（`passGuest` は動かさない） | `guest`（使ったお金） |
| ケチ進行 | `cut` を1つ実行したとき（そのたび。`proceed` は動かさない） | 下の「ケチ進行の削り方」 |
| 降板した歌手の出演料の戻りと代役のギャラ | `shrink`・`substitute`（D-023・D-027：`trouble.refundDropped` が true なら、降板した歌手の `singer` の行を外す＝戻る） | 外れる `singer`、代役の `singer`（使ったお金） |

- **払える司会が1つもないとき**（前の年の差し引きで予算会議のあとの残りが司会のギャラより少ないとき）は、いちばん安い司会だけ選べる（`canPick` が true）。選ぶと残りが0を割り、企画会議の `proceed` のあとケチ進行に入る（先へ進めなくならないため。宿題 H-009 の (3)。上の「司会は、払えない司会は選べない」の、払える司会がないときの手当て）
- **ケチ進行の削り方**（`Dopa.money.cutOptions`。乱数を引かない）：
    - `host`：司会を `plan.hosts` の `anchor` の司会に替える。戻るお金はギャラの差。失うもの（点）＝ 司会の `boost` の差 × `cut.loss.host`
    - `singer`：ギャラの高い出場者 `cut.singerOptions` 人を、頼める歌手のうち相場どおりの額の安い順の歌手と1人ずつ組にする（戻るお金が正の組だけ）。替わりの歌手は断らない。点 ＝ 人気の差（下がる分だけ）× `cut.loss.singer`。曲順があれば同じ位置に入る
    - `stage`：選んだ演出を1つとりやめる。戻るお金は代金。点 ＝ `effect.value` × `cut.loss.stage[effect.target]`
    - `guest`：呼んだ急な話をとりやめる。戻るお金は 出演料 − `guest.penalty`（違約金。行は key `guest`、見出し `lineLabels.guestPenalty`）。点 ＝ 急な話の `boost` × `cut.loss.guest`
    - `reuseSet`：セットを去年の使い回しにする（1年に1回）。合計に `cut.reuseSet.gain` を足す（key `reuseSet`）。本番の全部の時刻で、世代ごとの数字から `cut.reuseSet.ratingLoss` を引く。点 ＝ `ratingLoss` × `cut.loss.reuseSet`
    - `borrow`：ほかの削り方が1つもないときだけ。足りない分をちょうど前借りする（key `borrow`。残りはちょうど 0 になる）。点 0。翌年の予算会議の額から引く（`nextYear` で `budgetPenalty` に入る）
    - 並び：点の小さい順 → 同じなら戻るお金の大きい順 → 同じなら `cut.kinds` の並び → 同じなら `id` の文字の順
- 降板の手当ての `eventClosed.delta` ＝ 戻った出演料（`refundDropped` が true のとき）− 代役のギャラ（詰めたときは 0）。0 なら履歴の行の `delta` は null（6節の T-119 の段落）
    - 読み方（2026-12-14 回78。T-116 の qa の指摘 (3)。`src/engine/trouble.js` の `resolve` で確かめた）：「（詰めたときは 0）」は**代役のギャラが 0** という意味で、`delta` が 0 になるという意味ではない。詰めた（`shrink`）ときの `delta` は戻った出演料（降板した歌手の `cast` の `fee`＝提示した額）の**＋**。代役を立てた（`substitute`）ときは 戻った出演料 − 代役のギャラ（正にも負にもなる）。`refundDropped` が false なら、詰めたときは 0、代役のときは −代役のギャラ。`delta` が 0 のときは、`eventClosed.delta` は 0、履歴の行（`fed`）の `delta` は null

## 5. 操作（action）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

```js
{ type: 'advance' }                               // year：1歩進める（4.2節）
{ type: 'spinBudget' }                            // budget：予算のスロット（1年に1回）
{ type: 'pickTheme', theme }                      // plan：テーマを選ぶ（選び直してよい）
{ type: 'pickHost', host }                        // plan：司会を選ぶ（残りで払えるものだけ。選び直してよい）
{ type: 'spinTrain', singerId }                   // train：育成スピンのスロット。顔ぶれの1人を選んで回す（1つの育成スピンで1回だけ。T-153 から。D-041）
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
- `autoOffer`（おまかせ）の選び方は M1 で決める。**sim の `balanced` の AI と同じにしない**（おまかせが最善だと、企画書 I3「判断に腕が出る」が成り立たない）。暫定：残りの予算の中で、人気をギャラで割った値の高い順に相場どおりで打診し、断られたら次へ。予算の中で埋まらなければ、いちばん安い歌手で埋める（予算を超えてもよい）。**T-120 から（D-034）**：これに「押したときに届いていない世代があれば、少なくとも1組はその世代のための歌手を入れる」を足す（中身は下の T-120 の段落）
- どんな打診の並びでも、出場者が `perTeam` × 2 そろえられること（歌手の数が足りなくならないこと）。足りなくなりうるときの手当ては dev-engine が決めて報告する
- 最初の組み分けは、`announce` に入るときにエンジンが作る（暫定：人気の高い順に、朱組・銀組と交互に入れる）
- 最初の曲順は、`order` に入るときにエンジンが作る（暫定：人気の低い順に並べ、組が交互になるようにする）
- 代役の候補は、出場していない・断っていない歌手（暫定：ギャラの安い順に `config` の人数まで。代役は断らない。**T-521 から（D-061。案）**：性格の違う枠で選ぶ＝下の「代役の候補（M5。T-521。案）」）。代役は降板した歌手の組と曲順の位置に入る（組・曲順がまだないときは 4.3節の「出場歌手の発表の前の降板」）。詰めたときは、その枠がなくなる（組の数が揃わなくなってよい）
- 選ぶ操作（`pickTheme`・`pickHost`・`toggleSponsor`・`toggleStage`・`swapTeam`・`swap`）は、何度でも出せる。決まるのは `proceed` のとき（`swapTeam`・`swap` はその場で入れ替わる）

**操作の細部（T-119。2026-12-13 に PM が足した。宿題 H-009 の (6)、H-010 の (1)、H-011 の (1)、H-012 の (2)、H-013 の (2)、H-014 の (1)、H-018 の (2)）**

- **`actions(state)[0]` は、いちばん先へ進む操作**（UI の主ボタン・見本づくり・テストの「先頭で進める」が頼る）。phase ごと：

| phase | `actions()` の並び（先頭が `[0]`） |
| --- | --- |
| `year` | `[advance]` |
| `budget` | 回す前は `[spinBudget]`、回したあとは `[proceed]` |
| `plan` | 両方選んでいれば `proceed` → テーマの `pickTheme`（config の並び）→ 選べる司会の `pickHost`。選び終わっていなければ、まだ選んでいないほうから（テーマを選んでいなければ `pickTheme` が先、選んでいれば `pickHost` が先） |
| `train`（T-153 から。D-041） | 回す前は顔ぶれの全員の `spinTrain`（view の `singers` と同じ人気の高い順。引退した人は入らない。どの季節も顔ぶれの全員なので、秋は出場が決まった歌手も入る）。**先頭（`[0]`）は人気がいちばん高い歌手の `spinTrain`**。回したあとは `[proceed]` だけ |
| `sponsor`・`stage` | `proceed` → 選べるものの `toggleSponsor`・`toggleStage`（config の並び。選んでいるもの（外せる）も入る） |
| `news` | `proceed` → 不祥事で、まだ探しておらず代わりのスポンサーが残っていれば `searchSponsor` |
| `offer` | そろうまでは `autoOffer` → 頼める歌手（人気の高い順。出場が決まった・断った歌手を除く。保留の歌手は入る）ごとに `offer` の提示3つ（`offer.fees` の並び）。**そろったあとは `[proceed]` だけ**（打診はもうできない） |
| `guest` | `passGuest` → 残りで払えるなら `inviteGuest` |
| `cut` | 残りが0を割っているあいだは削り方の `cut`（4.4節の並び。先頭は点が最小の削り方）。0以上に戻ったら `[proceed]` だけ |
| `announce` | `proceed` → `swapTeam`（朱組の a と銀組の b の全部の組。どちらも人気の高い順） |
| `trouble` | `shrink` → 代役の候補ごとに `substitute`（候補の並び）。候補がいなければ `[shrink]` だけ |
| `order` | `proceed` → `swap`（a < b の位置の組だけ。a の小さい順、同じ a なら b の小さい順） |
| `show` | 全員が歌うまでは `[perform]`、全員のあとは `[proceed]` |
| `result` | 4節の T-119 の段落 |
| `ending` | `finish` の前は `[finish]`、あとは `[]` |

- **打診の手当て（T-105。宿題 H-010 の (1)。上の「足りなくなりうるときの手当て」の、dev-engine が決めた中身）**：頼める歌手（出場が決まっていない・断っていない・今年降板していない歌手）の数が、残りの枠の数と同じになったら、その歌手たちは断らず保留にもしない（断られる確率 0。理由の行に `offer.texts.lastResort` の文が足され、その `delta` は手当ての前の確率の負の数）。お断りは「頼める歌手 > 残りの枠」のときしか起きないので、どんな打診の並びでも出場者は `perTeam` × 2 そろう
- **保留は1人の歌手に1年 `offer.holdLimit` 回まで**。使い切った歌手の返事は承諾かお断りだけ（おまかせが必ず終わるように）。返事の抽選：乱数が 断られる確率 p 未満ならお断り、p 以上 p ＋ 保留の確率 未満なら保留、それ以外は承諾
- **おまかせ（`autoOffer`）の選び方の中身（T-105）**：頼める歌手のうち、相場どおりの額が残りに収まる歌手の中で、人気 ÷ ギャラの高い順（同じなら人気の高い順、顔ぶれの並び）。収まる歌手がいなければ、相場どおりの額のいちばん安い歌手（予算を超えてよい）。提示はいつも相場どおり。~~**届く世代は見ない**~~（T-105〜T-119 の形。宿題 H-018 の (2) でユーザーに確かめ、**D-034 で下の T-120 の形に変えた**。`balanced` と同じにしない決まりは残る）
- **おまかせの選び方（D-034。T-120 から。2026-12-13 に PM が書いた。上の T-105 の中身の意味を変える）**：
    - **届いていない世代**：そのときの出場者（承諾した歌手）の届き方 `Dopa.show.coverage(state)[g]` が `show.shortfall.need` に満たない世代 g（世代の取りこぼしの係数と同じ物差し。3.1節の `show.shortfall`）
    - ~~**世代の分の1組**：`autoOffer` を押したときに届いていない世代が1つでもあれば、その `autoOffer` の中で、承諾した「世代の分」の歌手が `offer.auto.generationPicks`（仮 1）人になるまで、次に打診する歌手を「世代の分」の決め方で選ぶ。決め方（暫定）：相場どおりの額が残りに収まる頼める歌手のうち、**足りない量の減り** Σ_g min(`reach[g]`, `need` − 届き方_g)（g はそのときの届いていない世代）がいちばん大きい歌手（同じなら人気 ÷ ギャラの高い順、人気の高い順、顔ぶれの並び）。断られた・保留のときは、届いていない世代を数え直して次の歌手を同じ決め方で選ぶ。途中で届いていない世代がなくなったら、残りはふつうの決め方~~（回63 で下の3つに直した。T-120 の実装で dev-engine がねらう世代の式を変えた。いま届いていない世代をねらうと、あとの人気 ÷ ギャラの打診で届く世代に1組を使ってしまい、前のおまかせとほぼ同じ結果になるため）
    - **見込みでも届かない世代（世代の分がねらう世代。T-120 で暫定の式を変えた。D-036）**：見込み＝いまの出場者に、ふつうの決め方で残りの枠 − 1 人（いま選ぶ1人の分を除く）を足したもの（みな承諾したとして。残りの予算に収まる歌手だけを、収まるあいだ足す。収まらない歌手は飛ばす）。その届き方が `need` に満たない世代 g をねらう。見込みで足す人数は残りの枠 − 1 で、`generationPicks` によらない（2節の `Dopa.casting.outlookCoverage`・`outlookLacking`）
    - **世代の分の1組**：`autoOffer` の中で、承諾した「世代の分」の歌手が `offer.auto.generationPicks`（仮 1）人になるまでは、打診のたびに「世代の分」の決め方を試す。決め方（暫定）：いまの出場者で届いていない世代があるとき、相場どおりの額が残りに収まる頼める歌手のうち、**足りない量の減り** Σ_g min(`reach[g]`, `need` − 届き方_g)（g は見込みでも届かない世代、届き方は**いまの出場者の**届き方）がいちばん大きい歌手（同じなら人気 ÷ ギャラの高い順、人気の高い順、顔ぶれの並び）（2節の `shortfallCut`・`generationPick`）。断られた・保留のときは、次の打診でそのときの出場者・予算・頼める歌手から数え直して、また試す
    - **使えないとき**：いまの出場者で全世代に届いている、見込みで全世代に届く、残りに収まる歌手がいない、減りがどれも 0、のどれかなら、その打診はふつうの決め方で選び、**世代の分に数えない**（承諾しても数えない。承諾が `generationPicks` 人になるまでは、次の打診でまた試す）。承諾した世代の分が `generationPicks` 人になったら、残りはふつうの決め方
    - **「少なくとも1組」の読み方（D-036）**：見込みで届かない世代があるときに1組。いま届いていない世代があっても、おまかせのままで（見込みで）届くなら、世代の分を使わない
    - **ふつうの決め方**：それ以外の打診は、上の T-105 の中身のまま（人気 ÷ ギャラ。収まる歌手がいなければ、いちばん安い歌手）。押したときに届いていない世代がなければ、T-105 の形と同じ選び方になる
    - 収まる歌手がいないとき（予算が足りない）は、ふつうの決め方のいちばん安い歌手（予算を超えてよい。T-105 と同じ。世代の分には数えない。回63 で実装に合わせて直した：もとは「「世代の分」でもいちばん安い歌手」）。打診の手当て（頼める歌手 ＝ 残りの枠）・保留の上限・提示はいつも相場どおり、は変えない
    - 乱数：打診1回で1つ（いまと同じ）。選び方のために乱数を引かない
    - **`balanced` と同じにしない**（9.5節）：世代を見るのは `generationPicks` 人だけで、残りは人気 ÷ ギャラ。`balanced` は全員を「届く世代の埋まり具合 × 歌手の重み」で選び、予備費を残し、断られやすい歌手を後回しにする。**自分で世代を考えて組むほうが上手に組める差を残す**（企画書5節、D-034）
    - 2つの AI（9.5節）はおまかせを使わない（`tests/engine/sim-ai.test.mjs`）。だから、この変更で `tools/sim.mjs` の値（I1〜I7 と参考）は変わらない
    - 「暫定」の中身（足りない量の減りの式、ねらう世代の見込みの作り方、同じときの並び、`generationPicks` のキーの名前）は dev-engine が変えてよい。変えたら報告に書き、PM がここを直す。上の「届いていない世代があれば少なくとも1組」と「`balanced` と同じにしない」は変えない
- **代役の候補（T-107。宿題 H-012 の (2)）**：出場していない・断っていない・**今年降板していない**歌手のうち、`trouble.substitute.fee` の提示の額の安い順（同じなら人気の高い順、顔ぶれの並び）に `trouble.substitute.candidates` 人まで。代役のギャラはその提示の額。今年降板した歌手は、その年はもう出ない（打診・代役の候補・ケチ進行の替わりの歌手のどれにもならない）。**T-521 で並べ方を下の段落に変える（案）**。「候補のもと」（出場していない・断っていない・今年降板していない）と、代役のギャラ（提示の額）、代役は断らないことは変えない
- **代役の候補（M5。T-521。案。2026-12-16 PM。D-061、企画書の「歌手のトラブル」の行）**：候補のもと（上の段落のとおり＝`Dopa.casting.available`）から、`config.trouble.substitute.kinds` の枠の順に1人ずつ選ぶ。**先の枠で選んだ人は、あとの枠で選ばない**。払えるかでは絞らない（代役は予算を超えても立てられ、残りが0を割ればケチ進行。4.4節）。乱数を引かない。state を書き換えない
    - `cheap`（安く済む人）：提示の額の安い順（同じなら人気の高い順、顔ぶれの並び）の先頭。T-521 より前の決め方の候補の1人目と同じ人
    - `popular`（人気のある人）：人気のいちばん高い人（同じなら額の安い順、顔ぶれの並び）。その人がすでに `cheap` で選ばれていれば、この枠は `spare`
    - `fill`（穴を埋める人）：まだ選ばれていない人のうち、降板した歌手と**いちばん強く届く世代**（`reach` のいちばん大きい世代。同じなら若い世代）が同じ人か、**ジャンル**が同じ人。並び：世代が同じ人を先 → ジャンルも同じ人を先 → 降板した歌手のいちばん強く届く世代への `reach` の大きい順 → 額の安い順・人気の高い順・顔ぶれの並び。当てはまる人がいなければ、この枠は `spare`
    - `spare`（重なり・該当なしの埋め。企画書「ギャラの安い順で埋める」）：まだ選ばれていない人のうち、`cheap` と同じ並びの先頭。いなければその枠は出さない（候補が `candidates` 人より少なくなる。0人なら `actions()` は `[shrink]` だけ）
    - 数は `trouble.substitute.candidates`（3）。`kinds` より多ければ残りは `spare`、少なければ `kinds` の前から。候補の並び（view の `trouble.candidates` と `actions()` の `substitute`）は枠の順（`spare` は埋めた枠の位置）
    - いちばん強く届く世代の式は1か所に置く（`sim.js` の曲順の「同じ世代が続かない」で使う `mainGen` と同じ式）。名前と置き場所は dev-engine が決めて報告する
- **ケチ進行の `id` の形（T-106。宿題 H-011 の (1)）**：`host`、`singer:<替える歌手の id>:<替わりの歌手の id>`、`stage:<演出の id>`、`guest`、`reuseSet`、`borrow`。並びは 4.4節の T-119 の段落
- **最初の曲順の作り方（T-108。宿題 H-013 の (2)。上の暫定の中身）**：組ごとに人気の低い順（同じなら顔ぶれの並び）に並べ、残りの多い組から先に出す。残りが同じなら、直前に出た組でないほう（最初の1組だけは、次の歌手の人気が低い組。それも同じなら config の組の並び）。組の数がそろっていれば必ず交互、1組の差でも交互（多い組が最初と最後）、2組以上の差では多い組が先に続けて出る。本番に入るときに曲順が出場者と食い違っていれば作り直す
- **`swap` は a < b の組だけ**を `actions()` に出す（`{ type: 'swap', a: 3, b: 1 }` は断られる）
- **勇退の条件（T-109。宿題 H-014 の (1)）**：`canRetire` ＝ 更迭でない かつ 在任 `producer.retireMinYears` 年以上（今年が何年目か）かつ（`retireNeedsBest` が true なら）今年の平均視聴率が前の年までの在任中の最高以上（同じでもよい。1年目は前の年がないので満たす）
    - **D-042 から（T-151。2026-12-14 回80 に PM が足した）**：上の式に「かつ（`producer.retireNeedsMet` が true なら）今年の平均視聴率が今年の目標以上（`yearJudged.met`）」を足す。D-042 の値（`retireMinYears` 4・`retireNeedsBest` false・`retireNeedsMet` true）では、**在任4年以上で、その年に目標に届いた年**に勇退を選べる（届いた年は更迭にならないので、「更迭でない」はこれに含まれる）。`retireNeedsMet` を false・`retireNeedsBest` を true・`retireMinYears` を 5 にすると T-109 の条件に戻る。`result` の `actions()` の並び（`[nextYear, retire]`）、`retire` → `gameOver` の流れ、`yearJudged`・`result` の形は変えない（`canRetire` の値だけが変わる）。乱数を引かない
- **育成スピンの決まり（D-041。T-153 から。2026-12-14 回90 に PM が書いた。実装の前。企画書2節・5節「春・夏・秋に1回ずつ。選んだ歌手の勢い・人気が上がる。はずれでも下がらない」）**

    守る約束（T-153 の検証の qa が、ここと実装・テストを突き合わせる。T-153 の完了条件1〜6）：

    - **いつ**：予定のイベント `trainSpring`・`trainSummer`・`trainAutumn` の日（3.1節の `calendar.eventDates`）に、毎年1回ずつ phase `train` を開く（4.2節）。勝手には起きない
    - **選べる歌手**：顔ぶれの全員（view の `singers`。引退した人は入らない）。**秋は出場が決まった歌手も選べる**（企画書2節）。春・夏・秋のどれも、出場が決まったか・断ったか・保留かで選べる歌手を絞らない。**暫定：今年降板した歌手も顔ぶれにいるので、秋の育成スピンで選べる**（T-153 の実装もこのまま。外すかは PO の判断で暫定のまま残し、回96 で PO が決め直す。2026-12-14 回93）（2026-12-14 回96：PO が「選べるまま」に決めた＝D-045。2つの AI は出場者から選ぶ＝9.5節）
    - **1回だけ**：`spinTrain` は1つの育成スピンで1回だけ。回したあとは `[proceed]` だけ。**`rejected`** になるもの：回す前の `proceed`、2回目の `spinTrain`、顔ぶれにいない歌手（引退した歌手、ない id）の `spinTrain`、`singerId` のない `spinTrain`（`actions()` が出した操作と引数がすべて同じものだけ受け付ける、の決まりのとおり。T-153 のテストで確かめた）
    - **役**：`config.train.outcomes` から `prob` の重みで1つ引く（weighted）。確率は歌手によらない（D-044 の (7) の暫定。歌手ごとに変える案があれば dev-engine が報告に書き、PO が決める）（2026-12-14 回96：PO が「暫定の細部は T-153 の実装のまま決める」とした＝D-045。この細部もそれに入ると PM は読んだ。D-045 の注）
    - **効き目**：選んだ歌手の人気と話題性に、役の幅（`popularity`・`buzz` の `[下, 上]`）から引いた数を足し、`singer.statRange` に収める。**下げない**（はずれは変わらない。幅はどれも 0 以上）。上がる幅は役の幅の中（`statRange` の上限で止まるのは除く）。**ほかの数値（歌唱力・安定度・ギャラの相場・届く世代・相性・出場回数）は動かさない**。ギャラの相場は年をまたぐときだけ動く（4節の「ギャラの相場が毎年動く決まり」。今年育てた歌手は、今年は前の相場で打診でき、翌年から上がる）。安定度は年をまたぐときに目安へ戻る（話題性が上がると翌年の安定度の目安が下がる＝トラブルが起きやすくなる、と、打診で断られやすくなる（D-012）は、企画書どおりの副作用として残す。D-044 の (7)）
    - **ランク**：ランクは数値から決まる（`config.singer.ranks`。7節の `singer.ranks`）ので、上がった数値が境目を越えればランクが上がる。育成スピンでランクを別に動かさない
    - **本番に効く**：state の歌手の数値が変わるので、秋に出場者を育てれば、その年の本番の視聴率の式（3.1節の `show.singer`）にそのまま効く（特別な扱いはしない）
    - **お金を動かさない**：`eventClosed.delta` は 0。`cut` に入らない
    - **`momentum` イベントは出さない**（`momentum` は 4.2節の (4) の勢い・人気の上下だけが出す。育成スピンの上がり方は `trainSpun` に出る）
    - **乱数**：`spinTrain` 1回で引く数は**いつも3つ**。順は **weighted（役。`prob` の重み）→ 人気の幅 → 話題性の幅**（T-153 で決まった。`Dopa.train.spin`）。幅の数は **`Dopa.rng.between` を使わず、`train.js` の `drawIn` で引く**：`next()` を**必ず1回**引き、幅が1つの数（下 ＝ 上。はずれの `[0, 0]` など）ならその数、そうでなければ 下 ＋ floor(引いた数 ×（上 − 下 ＋ 1））（引いた数の決まりは `between` と同じ：下以上・上以下の整数）。**はずれ（`[0, 0]`）でも、`statRange` の上限で止まっても、同じ3つを引く**。~~`Dopa.rng.between` は幅が1つでも1つ引く~~（回90 の誤り。`between(min, max)` は max ≤ min のとき乱数を引かずに min を返す（T-101 から）ので、`between` で幅を引くと、はずれのときに引く数が減る。2026-12-14 回93 に PM が直した）。`proceed`・`view`・`actions` は乱数を引かない。**年をまたぐとき（4節「`nextYear` のときに起きること」）の乱数の数と順（(2) の歌手ごとの between → between → between → next を捨てる。T-152）は変えない**。育成スピンの日に勝手に起きるものの抽選をしない（4.2節）ので、1年目から乱数の順が T-152 と変わる（`tests/engine/` の1年目の乱数の固定の値 `RNG_AT_…` も変わる。T-153 の完了条件6の足場の直し）
    - **`create` は変えない**：`create` は乱数を足さない（育成スピンは4月1日には開かない）。`create` の state は T-152 と同じ（足したキー（3.2節の `train` など）を除いて同じ）
    - C6・C7（`apply` が渡した state を書き換えない、同じシードと操作で同じ、`view`・`actions` が乱数を引かない、`actions()` の操作は断られない、JSON で往復できる）は phase `train` にもあてはまる

    T-153 で決まった中身（回90 では「dev-engine が決めてよい中身（暫定）」と書いたところ。dev-engine が決めて報告し、2026-12-14 回93 に PM が `src/engine/train.js`・`uta.js`・`config.js` と突き合わせて書いた。守る約束を満たすかぎり dev-engine が変えてよい。変えたら報告に書き、PM がここと 2節・3節・3.1節・3.2節・6節・7節を直す）：

    - **乱数の順**：上の「乱数」のとおり（weighted → 人気の幅 → 話題性の幅。幅は `drawIn` で `next()` を1回ずつ）
    - **予定のイベントのキーと日**：`trainSpring`・`trainSummer`・`trainAutumn`（3節）。日は仮に 5月26日・8月20日・10月5日（3.1節の `calendar.eventDates`。D-044 の (7) の暫定。回96 で PO が決め直してよい）（2026-12-14 回96：PO がこの日のまま決めた＝D-045）
    - **キーと phase のずれの扱い**：`state.event.scheduled`（3.2節）。閉じるときは `event.scheduled || event.key` を `done` に入れ、7節 `next` は同じキーで開いているものを除く。`advance` は `Dopa.train.phaseOf` で phase を開く。ほかの予定のイベントの `event` の形は変えていない
    - **`config.train` の形**：3.1節（`seasons`・`outcomes`・`texts`。数値の名前は `ambient.fieldLabels`）。`timing.trainSpin` 1.0
    - **state**：`train`（3.2節。`startYear` と `proceed` で null）、`counts.spins.train`（9.5節）
    - **部品**：`Dopa.train`（`src/engine/train.js`。2節）
    - **履歴の文**：6節の T-119 の段落の「育成スピン」
    - **`create`**：乱数を足していない。1年目の春の育成スピンの日の前までは、育成スピンのない暦（T-152）と同じ state になる（T-153 のテストで確かめた）

## 6. イベント（events）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

| type | いつ | 主な中身 |
| --- | --- | --- |
| `advanced` | `advance` | `from`、`to`（進めた day）、`period`（`month`・`week`・`day`） |
| `fed` | `advance`（その歩みで履歴に足した行があれば）・イベントを閉じたとき | `items: [feedItem]`（足した順） |
| `momentum` | `advance`（勢い・人気の上下が起きた歌手ごとに1つ） | `singerId`、`kind`（`hit` など）、`field`（`buzz`・`popularity`）、`before`、`after` |
| `eventOpened` | `advance`（予定のイベントの日、勝手に起きたとき）・ケチ進行に入るとき | `key`（phase の名前。**育成スピンの3つは `train`**＝T-153 から。予定のイベントのキー `trainSpring` などではない。3節の「予定のイベントのキーと phase の名前」）、`day`、`random`（勝手に起きたものなら true）、`detail`（`news` なら `{ kind, sponsorId, delta }`、`trouble` なら `{ singerId, team, kind }`（`team` は出場歌手の発表の前なら null。4.3節）、`cut` なら `{ need }`。予定のイベントは null） |
| `budgetSpun` | `spinBudget` | `amount`、`jackpot`（大当たりの役なら true） |
| `trainSpun`（T-153 から。D-041） | `spinTrain` | `season`（季節のキー）、`singerId`、`outcome`（役のキー）、`changes: [{ field, before, after, rankBefore, rankAfter }]`（`field` は `popularity`・`buzz`。`rankBefore`・`rankAfter` はその数値のランクの文字（`config.singer.ranks`）で、`config.singer.showRanks` が false なら null） |
| `selected` | 選ぶ操作（`pickTheme`・`pickHost`・`toggleSponsor`・`toggleStage`・`swap`。`swapTeam` は出さない） | `what`（`theme`・`host`・`sponsor`・`stage`・`order`）、`value`（`order` は入れ替えた2つの位置 `[a, b]`、ほかは id） |
| `sponsorSearched` | `searchSponsor` | `found`、`sponsorId`（見つかったとき）、`delta` |
| `offered` | `offer`・`autoOffer`（打診1回ごとに1つ） | `singerId`、`fee`（提示のキー）、`amount`（提示した額）、`p`（そのときの断られる確率）、`answer`（`accept`・`hold`・`decline`） |
| `cutDone` | `cut` | `id`、`kind`、`gain`、`left`（削ったあとの残り） |
| `guestDecided` | `inviteGuest`・`passGuest` | `invited`、`cost` |
| `teamsSwapped` | `swapTeam`（`swapTeam` が出すのはこれだけ。`selected` は出さない） | `a`、`b` |
| `troubleResolved` | `shrink`・`substitute` | `singerId`（降板した歌手）、`choice`（`shrink`・`substitute`）、`subId`（代役。詰めたら null） |
| `eventClosed` | イベントを閉じたとき（`proceed`・`inviteGuest`・`passGuest`・`shrink`・`substitute`） | `key`（phase の名前。育成スピンは `train`）、`next`（`year` か `cut`。`show` を閉じたときは `result`（`cut` には入らない））、`summary`（履歴に流す一文。`fed` にも同じ行が入る）、`delta`（予算の増減。なければ0） |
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
    - `spinTrain`（T-153 から）：`trainSpun` だけ（`fed`・`momentum` は出さない）。`train` の `proceed`：`eventClosed`（`key: 'train'`、`next: 'year'`、`delta` 0、`summary` は履歴の一文）→ `fed`（その一文の行。種類 `singer`、`delta` null）
    - `show` の `proceed`：`eventClosed`（`key: 'show'`、`next: 'result'`）→ `fed` → `yearJudged`（`yearJudged` が出るのは T-109 から。T-108 までは `eventClosed` → `fed` だけで、`result` は素通り。暫定。T-109 で並びを変えるときは dev-engine が報告に書く）
    - `nextYear`：`yearStarted` → 新人がいれば `debuted`
- `feedItem = { day, dateLabel, kind, text, delta }`（`kind` は3節「履歴の種類」、`text` はエンジンが config の文のひな形から作る、`delta` は予算の増減で、なければ null）。**T-609 から `major`・`alert` も持つ（11.4）**

**イベントの細部（T-119。2026-12-13 に PM が足した。宿題 H-011 の (1)、H-012 の (2)、H-013 の (2)、H-014 の (1)、H-015 の (1)）**

- `eventOpened.detail`：`news` は `{ kind, sponsorId, delta }`（`delta` は好調なら＋の追加の協賛、不祥事なら−の撤退の額）、`trouble` は `{ singerId, team, kind }`、`cut` は `{ need }`、**`guest` は null**（中身は view の `guest` に出る）、予定のイベントは null
- **育成スピン（T-153 から。D-041。2026-12-14 回90 に PM が書き、回93 に実装に合わせて決まった中身に直した）**：`eventOpened` は `key: 'train'`、`random` false、`detail` null（ほかの予定のイベントと同じ。どの季節かは view の `train.season` に出る）。`trainSpun.changes` は人気 → 話題性の順に**いつも2行**（T-153 で決まった。動かなかった数値（はずれ、上限で止まった）も `before` ＝ `after` の行で入る）。`config.singer.showRanks` が false のときは `rankBefore`・`rankAfter` が null。`proceed` の履歴の行の種類は `singer`（歌手の勢い・人気。お金が動かないので `money` ではない）、`delta` は null（`eventClosed.delta` は 0）
    - **履歴の文**（`eventClosed.summary` と `fed` の行。ひな形は 3.1節の `config.train.texts`）：動いた数値があれば `closed`＝「{季節}の育成スピン：{歌手}は{役}（{動いた数値}）」。動いた数値は `change`＝「{数値の名前} {前}→{後}」を、動いたものだけ人気 → 勢いの順に「・」でつなぐ。例「春の育成スピン：〇〇は小当たり（人気 83→86・勢い 16→17）」「秋の育成スピン：〇〇は当たり（勢い 30→33）」の形（人気が上限で止まって片方だけ動いたときは、動いたほうだけ）。どの数値も動かなかったとき（はずれ、上限で止まった）は `closedNone`＝「{季節}の育成スピン：{歌手}は{役}（変わらず）」（例「夏の育成スピン：〇〇ははずれ（変わらず）」）
- 履歴の種類（`feedItem.kind`）：降板の手当ての行と軽いトラブルの行は `trouble`。お金が動いたイベントを閉じた行は `money`（司会・スポンサー・打診・演出・ニュース・急な話を呼んだとき・ケチ進行・予算会議）、動かなかった行は `event`（スポンサーなし・演出なし・発表・曲順・本番・急な話の見送り）
- 降板の手当て（`shrink`・`substitute`）の `eventClosed.delta` は 4.4節の T-119 の段落（戻った出演料 − 代役のギャラ）。履歴の行の `delta` は、0 のとき null
- `showStarted.extras` の形：**`[{ kind, id }]`**（`kind` は `host`・`stage`・`guest`・`reuseSet`、`id` はその id で `reuseSet` は null。並びは 司会 → 選んだ演出（`config.stage.options` の並び）→ 呼んだ急な話 → 使い回し）。画面に出す文は view の `show.extras`
- `performed` の数え方（T-108）：
    - 出来（`grade`）の抽選は1組1回（weighted。確率は 3.1節 `show.grade` の式）。審査の得点（`score`）は `show.grade.points[grade]`（Q4 の案 A）。ほかは乱数を引かない
    - `closeBonus` ＝ max(0, `show.close.range` − この組が歌ったあとの朱組と銀組の得点差）× `show.close.per` ×（0 から数えたこの組の番号 ＋ 1）÷ 出場者の数（後半ほど重い。`rating.decimals` で丸める）
    - `guestBoost`：この組の時間の点のどれかが急な話の時間（`at` から `length` 分）に重なれば、その急な話の `boost`。重ならなければ 0
    - `curve` はこの組の時間の点（放送の始まりから `show.curveStep` 分ごとの格子のうち、この組の時刻から次の組の時刻の前まで）。`ratingAfter` はその最後の点の `us`（点がなければ `ratingBefore` のまま）
    - `scores` はこの組の得点を足したあと。`showEnded.avgRating` は本番の全部の点の `us` の平均、`rivalAvg` は局ごとの平均（どちらも `rating.decimals` で丸める）
- `yearJudged`（T-109 から出る。上の並びの「T-108 までは」の段落は T-108 までの記録）：`show` の `proceed` で `eventClosed` → `fed` → `yearJudged` の順に出る。`rivalTop` は他局の平均（`rivalAvg`）のいちばん高いもの、`rivalDiff` ＝ `avgRating` − `rivalTop`（丸める）、`met` は `avgRating` が今年の目標以上、`rank` は 3.1節の `producer.rankBorders`（目標に届かなければ `missRankCap` より上にしない）、`verdict` は 届けば `continue`、届かなければ続けて下回った年数 ＋ 1 が `producer.missLimit` 以上で `fired`、そうでなければ `warned`、`sponsorChecks` は結果のときの今年のスポンサー（`choices.sponsors` の並び。撤退したものは外れ、見つかった代わりは入る）
- `yearStarted.farewell`（T-110 から）：その `nextYear` で引退した歌手（前の年に引退のほのめかしが立っていた歌手だけ。最初は3年目の始め。4節の T-119 の段落）。`budgetPenalty` は今年の予算会議で引く額（前の年までの分の合計）
- `debuted`（T-110 から）：`yearStarted` の後に出る（新人がいなければ出さない）
- `gameOver`：`years` は在任年数（終わった年が何年目か）、`bestRating` は在任中の年ごとの平均視聴率のいちばん高いもの（`rating.decimals` で丸める）

## 7. view（画面が読む形）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

```js
{
  phase, version, mode, modeLabel,   // version は config.version（T-201 から '0.2'。3.1節）。mode・modeLabel は config.modes の通常（'normal'・「通常」）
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
                                         // T-153 から：key は予定のイベントのキー（育成スピンは trainSpring・trainSummer・trainAutumn。phase の名前 train ではない）、
                                         // label は config.events のラベル（「春の育成スピン」など）。閉じた・いま開いている育成スピンは除く（3.2節 done・event.scheduled）
  hot: [singerId],                       // 勢いのある歌手（config の人数）
  feed: [feedItem],                      // 履歴（新しい順。月の見出しを含む）
  budget: { decided, total, spent, left, lastDelta, lines: [{ key, label, value }] },  // lines は合計と使ったお金の内訳
                                         // lines の並び：予算会議の額（key 'meeting'）→ 合計の増減（＋も−も。'penalty' など）→ 使ったお金（負の数で）。
                                         // 予算会議の前（decided が false）は空。見出しは config.money.lineLabels。lastDelta は履歴でいちばん新しい、予算が動いた行の delta（なければ null）

  budgetMeeting: { spun, amount, jackpot, lastYear: { avgRating, rivalDiff, rank } | null, odds: { key, label } } | null,  // phase budget
  plan:     { themes: [{ id, name, effects: [文], picked }], hosts: [{ id, name, cost, memo, picked, canPick }],
              canProceed, blockers: [文] } | null,                                   // phase plan
  train:    { season, seasonLabel, label, spun,                                     // phase train（T-153 から。D-041）
              odds: [{ key, label, p, pLabel, gain }],                             // 役の確率の目安（U9）。config.train.outcomes の並び。gain は上がる幅の文
              result: { singerId, outcome, outcomeLabel,
                        changes: [{ field, label, before, after, rankBefore, rankAfter }], rankUp } | null,  // 回す前は null
              canProceed, blockers: [文] } | null,
  sponsor:  { max, options: [{ id, name, industry, add, condition, picked, canPick }], addTotal } | null,  // phase sponsor
  news:     { kind, kindLabel, sponsorId, sponsorName, headline, delta,
              canSearch, searched, found, replacement: { id, name, add } | null } | null,  // phase news
  offer:    { need, count, fees: [{ key, label, rate }], last: { singerId, answer, answerLabel } | null,   // T-717 から rows・booked・demands は 12.9 の形（下の行は前の形）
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
  // T-204 から足す項目（singer.dropped、train.rows、offer の leftAfter・over、news・trouble・cut の leftAfter など）は、下の「view の書き足し（T-204）」
}

singer = {
  id, name, genre, genreLabel, tier, tierLabel, appearances,   // tier は歌手の格（rookie・regular・veteran。3節）
  popularity, skill, buzz, stability, fee,      // 人気・歌唱力・話題性（勢い）・安定度・ギャラの相場（幅と見せ方は Q3、M1）
                                                // fee は年の始めに決まり、年の途中では動かない（年をまたぐと人気・話題性・格に合わせて決め直す。D-043。4節）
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

**view の細部（T-119。2026-12-13 に PM が足した。宿題 H-009 の (4)(5)、H-010 の (1)、H-011 の (1)、H-012 の (2)、H-014 の (1)、H-015 の (1)）**

- **`budget.lines` の key**：同じ key の行が重なってよい（スポンサー2社なら `sponsor` が2行、出場者は `singer` が1人1行）。見出し（`label`）は `config.money.lineLabels` の `{name}` を埋めた文。合計の増減の行は `penalty`（−）・`sponsor`（＋。代わりのスポンサーも）・`boom`（＋）・`scandal`（−）・`reuseSet`（＋）・`borrow`（＋）、使ったお金の行（負の数で）は `host`・`singer`・`stage`・`guest`（急な話の出演料と、とりやめたときの違約金。違約金の行も key は `guest`）。降板で `singer` の行が外れ（`trouble.refundDropped` が true のとき）、代役の `singer` の行が加わる。ケチ進行で司会・歌手を替えると、元の行が外れて替わった行が後ろに加わる
- **`canPick`**：`plan.hosts[].canPick` は残りで払えるか（払える司会がなければ、いちばん安い司会だけ true。4.4節の T-119 の段落）。`sponsor.options[].canPick`・`stage.options[].canPick` は「その `toggleSponsor`・`toggleStage` を受け付けるか」で、**選んでいるもの（外せる）も true**。スポンサーは選んだ数が `sponsor.max` より少なければ選んでいないものも true、演出は代金が `restAfter`（選んだあとの残り）以下なら true
- **`offer.rows`**：T-717 から、空いた位置ごとの行と3枚までの札（12.9。顔ぶれの全員の行はなくなった）
- **`train`（T-153 から。D-041。2026-12-14 回90 に PM が書き、回93 に T-153 の実装（`Dopa.train.view`）に合わせて決まった中身に直した。形は回90 の案のまま）**：
    - `season` は季節のキー（`spring`・`summer`・`autumn`）、`seasonLabel` はそのラベル（「春」）、`label` はその予定のイベントのラベル（`config.events` の「春の育成スピン」。UI が季節のラベルから文を組み立てないため）、`spun` は回したか
    - `odds`：役ごとの確率の目安（企画書 U9）。`config.train.outcomes` の並びで、`key`・`label` は役のキーとラベル。`p` は確率（0〜1。`prob` のまま）、`pLabel` は見せる文（`config.train.texts.pLabel`＝「{pct}%」。`{pct}` は `p` × 100 を四捨五入した整数。例「10%」。打診の `refusal.<fee>.pLabel` と同じ形）、`gain` は上がる幅の文（人気 → 勢いの順に、幅があれば「人気 +6〜10」、幅が1つの数なら「人気 +3」の形で、上が 0 の数値は入れず、「・」でつなぐ。例「人気 +6〜10・勢い +4〜8」。どの数値も上がらない役（`miss`）は「変わらない」。数値の名前は `ambient.fieldLabels`。ひな形は 3.1節の `config.train.texts`）。確率は歌手によらないので、誰を選んでも同じ（D-044 の (7) の暫定）。乱数を引かない
    - 候補の一覧は view の `singers`（人気の高い順。`cast` で出場が決まったかが分かる。秋は出場者も並ぶ）。どの歌手を選ぶかは画面の中だけの選択で、エンジンには `spinTrain { singerId }` で届く（`actions()` が全員ぶんを出す。5節）
    - `result`：回したあとの結果（回す前は null）。`outcomeLabel` は役のラベル、`changes` は 6節 `trainSpun.changes` に数値の名前 `label`（`ambient.fieldLabels`）を足したもの（項目の並びは `field, label, before, after, rankBefore, rankAfter`。人気 → 話題性の順にいつも2行。T-153 で決まった）、`rankUp` は `changes` のどれかでランクが上がったか（`rankAfter` が `rankBefore` より上。`Dopa.train.rankedUp`）。`showRanks` が false のとき（`rankBefore`・`rankAfter` が null）の `rankUp` は false（T-153 で決まった。いまの config は `showRanks` true）
    - `canProceed` は回したあとだけ true。`blockers` は回す前の「スロットを回していない」の文（`config.train.texts`）。回したあとは空
    - view の `singers[].popularity`・`buzz`・`ranks` は、回したあとは上がったあとの値（state の数値を描くだけ）。`singers[].fee` は動かない（D-043。4節）
- **`announce`**：`teams.shu`・`teams.gin` は組ごとに人気の高い順。`buzz` は注目度（出場者の話題性の平均。整数）、`rookieCount` は初出場の出場者の数、`rivalReaction` は文字列（`announce.rivalReactions` の文）。`outlook` は人気と注目度の**仮の物差し**（3.1節の `announce`。視聴率の式を使わない。曲順の `order.outlook` は視聴率の式。発表の見込みを視聴率の式に替えるかは PO が決める＝宿題 H-013 の (3)）
- **`trouble.candidates`**：5節の T-119 の段落の代役の候補（`fee` はその提示の額）
- **`result` の細部（T-109）**：`spending` は使ったお金の行（`budget.lines` の使ったお金の行と同じく**負の数**）。`leftAtEnd` は結果のときの残り（`budget.left`）。`cuts` は今年のケチ進行でやったことの文の全部（やった順）。`verdictNote` は `config.verdictNotes` にある判定（`warned` の「あと1年」）だけ文で、ほかは **null**。`missStreak` は今年の結果を入れたあとの続けて下回った年数で、**更迭の年は 2**（今年の未達を含む）。`nextTarget` は次の年の目標（3.1節の `producer` の式）。`nextBudgetPenalty` は翌年の予算会議で引く額（条件を落としたスポンサーの 協賛 × `sponsor.missPenaltyRate` の合計 ＋ 今年の前借り `borrow`）
- **`ending` の数（T-109。年ごとの記録 `history` から）**：`years` は在任年数（終わった年が何年目か）、`bestRating` は年ごとの平均視聴率のいちばん高いもの、`rivalWins` は他局トップとの差（`rivalDiff`）が 0 より大きかった年の数、`legendCount` は本番の出来が `producer.legendGrade`（伝説の名演）だった組の数の合計、`cutCount` は**ケチ進行の画面に入った回数**の合計（削った回数ではない）、`teamRecord` は年ごとの勝った組の数（`shu`・`gin`・引き分け `draw`）
- **`singer.farewellHint`（T-110）**：今年、引退のほのめかしが立っている（次の `nextYear` で引退する。`growth.farewell.followThrough` が 1 なら必ず）。**`singer.appearances`** は本番の前までの出場回数で、`nextYear` のときに今年の本番で歌った歌手だけ ＋1（降板した歌手は足さない）

**view の書き足し（T-204。D-048 (5)。2026-12-14 回121 に PM が `docs/backlog.md` の「T-204 の完了条件」の約束の案から書いた。実装は回122 の dev-engine。名前は暫定で、dev-engine が変えたら報告に書き、PM が直す）（2026-12-15 回128-1：T-204（9848dd7）で、項目の名前と形は回121 のまま実装された。下の (v2)(v3)(v5) に、実装で決まった細部を足した。宿題 H-033）**

画面に出す数を UI が足し算・引き算・判定で作らないための項目（上の「画面に出す数は、すべて view に入れる」）。**どれも足すだけ**で、いまある view・actions・イベントの値の意味と形は変えない。**どれも乱数を引かず、state を書き換えない**（3節。`view` と `actions` を何度呼んでも、あとの結果は変わらない）。値はそのときの state から決まる。お金の数は `Dopa.money.round` で丸める（`config.money.decimals`）。

```js
singer = { …（上のまま）,
  dropped                                       // (v1) 今年、出場が決まったあとに降板した歌手なら true（そのとき cast は false）。ほかは false
}
train:   { …（上のまま）,
  rows: [{ singerId, rankUp: { p, pLabel } | null, capped: [field] }]   // (v2) 並びは view の singers と同じ（顔ぶれの全員）
}
offer:   { …, rows: [{ singerId, state, refusal: { low, standard, high } }] }
  // refusal.<fee> = { amount, p, pLabel, reasons, …（上のまま）, leftAfter, over }          // (v3)
news:    { …（上のまま）, leftAfter, toCut }                                               // (v4)
trouble: { …, candidates: [{ singerId, fee, leftAfter }], countAfterShrink }               // (v5)
cut:     { …, options: [{ id, kind, label, gain, loss, leftAfter }] }                      // (v6)
```

- **(v1) `singer.dropped`**：その歌手が今年の降板（3.2節 `state.dropouts`。降板の手当て `shrink`・`substitute` を決めたもの）に入っていれば true。**注（T-301。2026-12-15 回182 に PM が足した）**：1年に2人降板した年に、1人目の代役が2人目として降板することがある（回155 の dev-engine が seed で見た）。そのとき、その代役も `dropped` が true になる（「代役は false」とは限らない）。2人降板の年の例は `tests/engine/view-t301.test.mjs`（宿題 H-032）。降板した歌手と、打診していない・断った歌手（どれも `cast` が false）を見分けるため（`train` の秋の一覧、`offer` の一覧。D-045）。phase `trouble` のあいだ（手当てを決める前）は、降板する歌手もまだ `cast` が true・`dropped` が false。年をまたいで `state.dropouts` が空になると false に戻る。どの phase でも入る
- **(v2) `train.rows`**（phase `train` のときだけ。`train` が null なら、もちろんない）：
    - `rankUp.p`：その歌手で1回回したときに、人気か話題性のランクが1つ以上上がる確率（2節の `Dopa.train.rankUpChance` の式。`config.train.outcomes` の `prob` と幅、`config.singer.ranks` の境目、`statRange` の上限から）。`pLabel` は `train.odds[].pLabel` と同じ形（`config.train.texts.pLabel`＝「{pct}%」。`{pct}` は p × 100 を四捨五入した整数）
    - **`p` は丸めない**（T-204 で決まった。浮動小数のまま。例 0.30000000000000004 になりうる）。**画面は `p` を数として出さず、`pLabel` を出す**（確率の目安の文。U9）。役の確率は `prob` の合計で割ったもの（`spin` の weighted と同じ。いまの config は合計 1）
    - 並びは view の `singers` と同じ（`Dopa.engine.view` が `Dopa.train.view(state, 人気の高い順の歌手)` と呼ぶ。2節）。画面は行を `singerId` で `singers` と結ぶ（回したあとは人気が動いて `singers` の並びが変わり、`rows` も同じ並びに変わる）
    - `rankUp` は、`config.singer.showRanks` が false なら null（ランクを見せないので）
    - `capped`：上限（`statRange[field][1]`）に届いている数値の名前（`popularity`・`buzz`。人気 → 話題性の並び）。届いていなければ空の配列。`showRanks` によらない
    - 回したあと（`spun` が true）も出す（そのときの数値から。回したあとの数値で数える）
- **(v3) `offer.rows[].refusal.<fee>.leftAfter`・`over`**：`leftAfter` ＝ いまの残り（`budget.left`）− その提示の額（`amount`）。その提示で**承諾したとき**の残り（お金が動くのは承諾したときだけ。保留・お断りでは引かれない＝4.4節）。`over` は `leftAfter` < 0 のとき true。3つの提示ごと、全員の行に入る（出場が決まった・断った歌手の行にも、同じ式で入る。画面が使うのは頼める歌手の行）。見本 `offer:over`
    - **入るのは view の `offer.rows` だけ**（T-717 から `offer.rows[].cards[]`）（T-204 で決まった）：`uta.js` の `offerView` が、行ごとに `Dopa.casting.refusal` の戻りへ書き足す。`Dopa.casting.refusal` の戻りの形（2節の部品）と、`offered` イベント（6節。`amount`・`p` を写す）には `leftAfter`・`over` は入らない
- **(v4) `news.leftAfter`・`toCut`**：`leftAfter` ＝ この画面で `proceed` したあとの残り ＝ いまの残り ＋ `news.delta`（好調は＋、不祥事は撤退の額の−）＋（不祥事で代わりが見つかっていれば `replacement.add`）。代わり探しの前・見つからなかったときは撤退の額だけを引いた数。`toCut` は `leftAfter` < 0 のとき true（`proceed` で `cut` に入る＝4.4節）。見本 `news:scandal` の「残りが0を割りそうな注意」
- **(v5) `trouble.candidates[].leftAfter`・`trouble.countAfterShrink`**：`leftAfter` ＝ その候補で `substitute` したあとの残り ＝ いまの残り ＋（`config.trouble.refundDropped` が true なら降板した歌手の出演料＝`state.cast` のその歌手の `fee`）− その候補の `fee`（4.4節「降板の手当ての `eventClosed.delta`」と同じ数を足したもの）。`countAfterShrink` ＝ `shrink`（詰める）したあとの出場者の数 ＝ いまの出場者（`state.cast`。降板する歌手もまだ入っている）の数 − 1。見本 `trouble:nosub`
    - `leftAfter` は `uta.js` の中の関数（`troubleLeftAfter`。`Dopa.trouble.resolve` と同じ行の出し入れをした money の `Dopa.money.left`。2節「T-204 で決まった部品」）で出す。部品として公開していない（T-204 で決まった）。**`shrink` したあとの残り**（`refundDropped` で戻る出演料の分だけ増える）は view にない（回121 で足さないと決めた。画面に要るなら dev-ui が報告し、足す回を作る）
- **(v6) `cut.options[].leftAfter`**：その削り方をしたあとの残り ＝ `cut.left` ＋ その削り方の `gain`（戻るお金。`borrow` なら残りはちょうど 0）。失うものの点（`lossScore`）は足さない（いまの `loss` のまま）
- 確かめ方（`docs/backlog.md` の T-204 の完了条件4）：(v3)〜(v6) は、実際にその操作をしたあとの `budget.left`・出場者の数・phase と同じになること

### view の書き足し（M3。T-301。2026-12-15 M3 の計画で PM が案を書き、回182 に T-301 の実装（0e1bf2d）に合わせて案の印を外した。足すだけ）

どれも view が乱数を引かない決まり（M1 の C6）のまま。値はそのときの state から決まる。いまある項目の意味と形は変えない。名前と形は案のまま実装された（回155 の dev-engine の報告、回156 の qa の突き合わせ）。`toriIndex`・`ootoriIndex` は view の `show` の最後（`done` のあと）に入る。

```js
show: { …（上のまま）, toriIndex, ootoriIndex }                      // (m1) 宿題 H-039 の (1)
plan: { themes, hosts: [{ …（上のまま）, leftAfter }], leftAfter,    // (m2) 宿題 H-034 の (2)
        canProceed, blockers }
```

- **(m1) `show.toriIndex`・`show.ootoriIndex`**（phase `show` のとき）：`show.slots` の中のトリ・大トリの位置（0から数える）。`view.order.toriIndex`・`ootoriIndex` と同じ数で、同じ関数から出す（式を2か所に持たない）。いまの決まり（2節「いつも最後の2組」）では `slots` の数を n として n−2・n−1。出すのは `src/engine/show.js` の `show.toriIndex(n)`・`ootoriIndex(n)`（n ≥ 2 なら n−2、n ≥ 1 なら n−1、ないときは null）で、`view.order` と同じ関数。画面 `show` は、トリ・大トリの印をこれで決め、並びの位置で数えない（T-302 で直した。9節「本番の自動の進み」）。見張りは `tests/engine/view-t301.test.mjs` と `tests/flow/show-tori-position.test.js`（回156 の qa が作り直し、回160 の qa が歌手の前後の順の検査を足した）
- **(m2) `plan.hosts[].leftAfter`・`plan.leftAfter`**（phase `plan` のとき）：`hosts[].leftAfter` ＝ その司会を選んで（いま選んでいるテーマのまま）`proceed` したあとの `budget.left`。払えない司会（`canPick` が false）にも入り、0 を割る数になりうる。`plan.leftAfter` ＝ いま選んでいる司会の `leftAfter`（司会を選んでいなければ null）。**丸め**：`Dopa.money.left` と同じ丸め（0.1億円＝`config.money.decimals`。(v3)〜(v6) のほかの `leftAfter` と同じ）。出し方は `uta.js` の `planLeftAfter`（企画会議を閉じる `closePlan` と同じ司会の行 `hostLine` を足した money の `Dopa.money.left`）。~~丸めない（ほかの `leftAfter` と同じ。丸めて見せるのは画面）~~（M3 の計画の案の文。書き誤り。回156 の qa の指摘で回182 に直した）。**画面 `plan`**（T-306）：選んでいる司会の「選んだあとの残り」に `plan.leftAfter` を出す（選ぶ前の null は「—」、0 未満なら `.neg` の色）。**払えない司会（`canPick` false）の `leftAfter` は画面に出さず**、カードの額の下に「予算が足りない」と出す（`ui.pickCost`。9節）
- 確かめ方（`docs/backlog.md` の T-301 の完了条件4）：(m1) は12組の年と降板で11組になった年で `view.order` の値と同じこと、(m2) は実際にその司会で `proceed` したあとの `budget.left` と同じこと

### view の書き足し（M4。T-401。2026-12-15 M4 の計画で PM が案を書き、回221 に T-401 の実装（4d284ee）と回185 の dev-engine の報告、回186 の qa の記録に合わせて案の印を外した。足すだけ）

M4 の演出の画面が要る数。どれも view が乱数を引かない決まり（M1 の C6）のまま、そのときの state から決まる。いまある項目の意味と形は変えない。**state のキーは足さない**（state の形の版 `v` は 1 のまま。3.2節・8.1節）。名前と形は案のまま実装された。

```js
singer: { …（上のまま）, tune }                                                  // (n1) 曲の番号
show:   { …, slots: [{ singerId, team, timeLabel, grade, gradeLabel, score, time }],
          …, toriIndex, ootoriIndex, guestAt }                                    // (n2) 宿題 H-039 の (2)
```

- **(n1) `singer.tune`**（view に出る歌手のどれにも。`view.singers`・`offer.rows` の歌手など、`singer` の形のところ全部。出すのは `src/engine/singers.js` の歌手の view）：その歌手の曲の番号（1〜`config.sound.tunes`）。本番と試聴で、ジャンル（`singer.genre`）とこの番号の曲を鳴らす（9節の `ui.music`）。**式：`id` の文字の符号（`charCodeAt`）の和 % `config.sound.tunes` ＋ 1**（`Dopa.singers.tuneOf(id)`）。乱数を引かず、歌手の `id` だけから決まる（数値・ジャンル・名前・出場回数によらない）。同じ歌手はどの年もどの画面でも同じ番号。歌手を作るときに乱数を引き足さず、state にも入れない（M4 の MC1・MC3）。**歌手の形は `view.singers[]` だけが全部を持ち、ほかの所（`show.slots`・`order.slots` など）は `singerId` で `view.singers` から引く**（画面は `tune` を `view.singers` の同じ歌手から読む）。注：`tuneOf` は id の番号だけで決まり、いまの id（`sg` ＋ 番号）では「番号 % 3」と同じ。同じ年の同じジャンルの歌手が同じ曲になることがある（seed 1〜200 の初期の顔ぶれで、ジャンルの中の曲が1種類だけのものが 75／1400）。PO はこのまま許した（D-057 (7)。宿題 H-046 (2)。手ざわりは device-check #36）
- **(n2) `show.slots[].time`・`show.guestAt`**（phase `show` のとき。宿題 H-039 の (2)）：`slots[].time` は `view.order.slots[].time` と同じ（その組の時刻。0時からの分で、`curve[].minute` と同じ物差し。`timeLabel` の元）。キーの並びは上のとおり（`slots[]` は `…, score, time`、`show` は `…, ootoriIndex, guestAt`）。`show.guestAt` は `view.order.guestAt` と同じ形 `{ time, timeLabel } | null`（呼んだ急な話の時刻。呼んでいなければ null）。どちらも order と同じ関数（`show.js` の `slotViews`・`guestAtView`）から出す（式を2か所に持たない）。画面 `show` は、グラフに急な話の時刻の印（`.sh-guest[data-guest]`）を描くのに使う（T-407。9節）。急な話の時刻は、いまの config では 21:30 だけ（`config.guest.options[].at`）
- グラフの目標の線（宿題 H-039 の (3)）は、いまある `view.target` を使う（view に足していない。T-407 の `.sh-goal[data-target]`）
- 確かめ方（`tests/engine/view-t401.test.mjs`。回186 の qa が壊して効くことを確かめた）：(n1) は seed 1〜30 の1年目と3年目の全部の歌手（デビューした歌手も）で 1〜3 に入り、同じ歌手は年をまたいで同じ、7ジャンルのそれぞれで2つ以上の番号が出る、view に出る歌手の形のどこにも付き `view.singers` と同じ番号、id だけから決まる、state に入らない。(n2) は12組・11組の年で `view.order` の値と同じ（急な話を呼んだ年・呼ばなかった年）。view を何度呼んでも state とそのあとの `apply` の結果が変わらない（C6）

### view の書き足し（M5。T-502。案。2026-12-16 M5 の計画で PM が書いた。足すだけ）

M5 の画面の直し（T-503・T-505）が要る数。どれも view が乱数を引かない決まり（M1 の C6）のまま、そのときの state から決まる。いまある項目の意味と形は変えない。**state のキーは足さない**（`v` は 1 のまま）。名前は案で、dev-engine が変えたら報告に書く（回293 の pm が直す）。

```js
show:          { …（上のまま）, winner, winnerLabel }        // (o1) 宿題 H-052 (4)。キーは show の最後（guestAt のあと）
budgetMeeting: { …（上のまま）, leftAfter }                  // (o2) 宿題 H-034 (3)。キーは budgetMeeting の最後
```

- **(o1) `show.winner`・`show.winnerLabel`**（phase `show` のとき）：最後の組が歌い終えた（`show.done` が true）あとは、`showEnded` の `winner`（`shu`・`gin`・`draw`）と同じ値と、その文（`result.winnerLabel` と同じ `config.feedTexts.winners` の文）。歌い終える前は両方 null。出すのは state の本番の記録（`state.show.ended`）から（`showEnded` を作るところと式を2か所に持たない）。画面 `show` は、勝ち組の発表（`.sh-now.is-done[data-winner]`）をイベントを覚えずにこれで描く（T-503。イベントのない描き直しでも「朱組の勝ち」などが出る）
- **(o2) `budgetMeeting.leftAfter`**（phase `budget` のとき）：スロットを回したあと（`spun` が true）は、その額のまま `proceed` したあとの `budget.left`（実際に `proceed` したあとの値と同じ。`Dopa.money.round` の0.1の丸め）。回す前は null。画面 `budget` は、回したあとの見出しの「予算 残り」をこの数で出す（T-505。画面で足し引きしない＝UC2）
- 確かめ方（T-502 の完了条件）：(o1) は12組・11組の年、朱組の勝ち・銀組の勝ち・引き分けの年で `showEnded.winner` と `result.winner` と同じ、途中は null。(o2) は1年目と2年目以降（前の年の罰の行がある年を含む）で、実際に `proceed` したあとの `budget.left` と同じ。view を何度呼んでも state とそのあとの `apply` の結果が変わらない（C6）

### view の書き足し（M5。T-521。案。2026-12-16 D-061 のあと PM が書いた。足すだけ）

```js
trouble: { …（上のまま）, candidates: [{ singerId, fee, leftAfter, kind, kindLabel }], countAfterShrink }   // (o3) D-061、宿題 H-037 (3)
```

- **(o3) `trouble.candidates[].kind`・`kindLabel`**（phase `trouble` のとき）：その候補が5節「代役の候補（M5。T-521。案）」のどの枠で選ばれたか。`kind` は `cheap`・`popular`・`fill`・`spare`、`kindLabel` はその字（`config.trouble.substitute.kinds[].label`、`spare` は `spareLabel`）。キーは各候補の最後（`leftAfter` のあと）。いまある `singerId`・`fee`・`leftAfter` と `countAfterShrink` の意味と形は変えない。画面 `trouble` は、候補の行の札（`.tb-cand-kind[data-kind]`）をこれで描く（T-505。画面に同じ字を持たない）。乱数を引かない（C6）
- 確かめ方（T-521 の完了条件の 5）：3枠がそろう、重なり（いちばん人気がいちばん安い）、該当なし（`fill` に当てはまる人がいない）、もとが 2人・1人・0人、の形で `kind` の並びと人が5節のとおり。view と `actions()` の並びが同じ

## 8. 保存

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

キーは `dopautagassen.v1`（`config.storage.key`）。中身は1つの JSON。

```js
{ format: 2, best: Best | null, run: Run | null }   // T-201 で見本の形（format 1、records）から変えた。読めない版は broken

Best = { years, bestRating, rivalWins, legendCount, mode }   // 最高記録（企画書9節：在任年数・最高視聴率）
Run  = state そのもの（年の始めの state の写し）            // D-004（年の始めにだけ保存）。T-303 から（8.1節）
```

```js
Dopa.save.toBest(state) -> Best | null                // ending のときだけ。それ以外は null（M1）
Dopa.save.mergeBest(prev, best) -> Best               // 在任年数と最高視聴率を、それぞれ大きいほうで残す（M1）
Dopa.save.toRun(state) -> Run | null                  // D-004、T-303 から。年の始め（8.1節の8条件）のときだけ state の写し。それ以外は null
Dopa.save.resume(run) -> state | null                 // D-004、T-303 から。読めなければ null（例外を投げない。8.1節）
Dopa.save.serialize({ best, run }) -> string          // T-201 から。下の「serialize・parse の決まり」
Dopa.save.parse(string) -> { best, run, broken }      // T-201 から。壊れていても例外を投げない。読めた分を返し、broken で知らせる
```

- **`serialize`・`parse` の決まり（T-201。2026-12-14 回114 に PM が `src/engine/save.js` と回112 の報告・回113 の qa の判断から書いた）**：
    - `serialize({ best, run })` は、キーを `format`・`best`・`run` の3つだけ、この並びで書く（`format` は 2）。`best` は `Best` のキー（`years`・`bestRating`・`rivalWins`・`legendCount` と、あれば `mode`）だけに絞り、読めない形（4つの数のどれかが有限の数でない）なら null。`run` はオブジェクト（配列でない）ならそのまま、そうでなければ null。渡したものは書き換えない。~~M2 では `run` はいつも null~~（M3 の T-304 から、画面が年の始めの `run` を書く。8.1節）。`run` があるときもキーは `format`・`best`・`run` の3つだけ（T-303 のテスト）
    - `parse` は例外を投げない。決まりは次のとおり：
        - **JS の `null`・`undefined`**（まだ何も保存していない。UI は `localStorage.getItem` の null をそのまま渡す）→ `{ best: null, run: null, broken: false }`
        - **空文字**・JSON でない・JSON がオブジェクトでない（**文字列 `'null'`** や配列など）・`format` が 2 でない（見本の format 1、format のないもの、文字列の format も）・文字列でないもの → `best`・`run` とも null で `broken: true`
        - `format` が 2 で、`best` か `run` が読めない（`best` が読めない形、`run` がオブジェクトでない）か、キーがない → 読めたほうを返し、読めないほうは null で `broken: true`
        - `best` に余分なキーがあれば捨てて `Best` のキーだけ返す（broken にしない）
    - `run` は、オブジェクトなら中身を見ずに通す（中身を確かめるのは `resume`＝8.1節。形を見るテストは T-303 の `tests/engine/save.test.mjs` と T-305 の `tests/flow/save-*.test.js`）

- 読み書きは UI 側（`src/ui/storage.js`）で必ず try/catch に包む。使えなくても遊べる（`CLAUDE.md`）
- `?seed=`・`?screen=`・`?preset=`・`?selftest` で開いたときは保存しない
- D-004（T-303・T-304 で作った）：遊んでいる途中のプレイは**年の始めにだけ**保存する（`create` のすぐあとと、`nextYear` のあと。どちらも 4月1日の `year`、`day` 0）。途中の抽選（打診の返事、勝手に起きるもの、本番）をやり直すための読み直しはできない。プレイが終わったら、**ending に着いたとき（`gameOver`）**に最高記録を合わせて `run` を消す（D-050 (4)。宿題 H-040 の (2)。~~`finish`~~ では書かない＝M3 の計画で意味を変え、T-304 で実装した。10節の段落）。タイトルの画面に「続きから」を出す。細部は下の 8.1節
- `toBest`・`mergeBest` は M1（T-109）から、format 2 の `serialize`・`parse` は T-201 から。見本の `toRecord` と format 1 の `serialize(records)`・`parse(string) -> { records, broken }` は T-201 で消した。`toRun`・`resume` は T-303（M3）から
- **`toBest`・`mergeBest` の細部（T-109 で作った。T-119 で足した。宿題 H-014 の (1)）**：
    - `toBest(state)` は、ドパ歌の state（`game` が `'uta'`）で phase が `ending` のときだけ `Best` を返し、それ以外は null。数は 7節 `ending` と同じ（`years`・`bestRating`・`rivalWins`・`legendCount`）、`mode` は state の `mode`
    - `mergeBest(prev, best)`：`years`・`bestRating`・`rivalWins`・`legendCount` の**4つそれぞれ**大きいほうを残す（上の「在任年数と最高視聴率を大きいほうで」に、他局に勝った年の数と伝説の名演の数も同じ扱いで足した）。`mode` は今回（`best`）のもの（今回に `mode` がなければ前のもの）。片方が読めない（null か、4つの数のどれかが有限の数でない）ときは、もう片方を写して返す。両方読めなければ null。渡したものは書き換えない
- 古い形・壊れた保存データを読んでも止まらないことは、M3 では node のテスト（T-303 の `tests/engine/save.test.mjs`、T-305 の `tests/flow/save-broken.test.js`・`save-storage.test.js`）と qa の式（`docs/qa/save-check.tpl.js`）で確かめた。`tests/e2e/` のテストにするのは e2e が回せるセッション（宿題 H-029 のグループ T-304・T-308。D-050 (1)）

### 8.1 続きからと保存の時点（M3。2026-12-15 M3 の計画で PM が案を書き、回182 に T-303（44c1fd4）・T-304（04798e9）・T-306（46bd6a0）の実装と、回162・165・172 の報告、回163・167・170・174・181 の qa の指摘に合わせて案の印を外した）

**エンジン（T-303。`src/engine/save.js`）**

- **`toRun(state) -> Run | null`**：年の始めの state のときだけ、state の写し（JSON で往復できる素のオブジェクト。`JSON.parse(JSON.stringify(state))`）を返す。それ以外は null。**年の始め**とは、次の**8条件**を全部満たすとき：`game` が `'uta'`、`v` がいまの state の形の版（`config.storage.stateVersion`）、phase が `year`、`day` が 0（4月1日。その年まだ1歩も進めていない）、`done` が空の配列、`event` が null、`finished` が false、`ending` が null。数と真偽の比べは厳密（`day` が文字列の `'0'`、`v` が `'1'` は年の始めでない）。`create` のすぐあとと `nextYear` のあとの state がこれに当たる（予算会議は4月3日に開くので、`day` 0 の `year` は年の始めにしかない）。渡した state を書き換えない。乱数を引かない
- **`resume(run) -> state | null`**：例外を投げない（中で起きた例外は受けて null）。読めないときは null。読めたら run の写しの state を返す（run とは別のオブジェクト。返したあとで run を書き換えても state は変わらない）。乱数を引かない（返す state の `rng` は run のまま。同じ操作を出せば、保存しなかったときと同じ結果になる）。確かめる順と、読めない（null を返す）もの：
    1. オブジェクトでない（null・undefined・数・文字列・配列）。JSON で往復した写しを作れない（循環・BigInt・読むと例外を投げるキー）。NaN・Infinity は往復で null になり、下の 3 で落ちる
    2. 年の始めでない（`toRun` と同じ8条件。`game` が違う、`v` がない・古い・新しい、phase が `year` でない、`day` が 0 でない、`done` が空でない、`event` がある、`finished` が true、`ending` がある）
    3. **`create` の state の46キーのどれかがない、または値の種類が違う**（`save.js` の `RUN_SHAPE`。種類は 有限の数・文字列・真偽・配列・オブジェクト（null・配列でない）・それか null・null の別。例：`history` が文字列、`lastYear` が数）。`singers` が空の配列、`rng`・`seed` が有限の数でない、`year` が1以上の整数でない、`mode` が `config.modes` の `key` にない。**入れ子の形（T-409。宿題 H-043 (1)(4)。D-052 (2)。2026-12-16 回221 に PM が足した。`save.js` の `isNestedShape`）**：`money` は `decided` が真偽・`meeting` が有限の数・`adjust` と `spend` が「`value` が有限の数のオブジェクト」の配列、`counts` は `steps` に `month`・`week`・`day`、`spins` に `budget`・`offer`・`search`・`train` が全部あってどの値も有限の数（`COUNT_STEPS`・`COUNT_SPINS`）・`opened`・`show`・`performs` が有限の数、`offers` は `declined` が文字列の配列・`holds` が値が有限の数のオブジェクト・`last` が null かオブジェクト、`cast` は各要素がオブジェクトで `id` が文字列・`fee` が有限の数。形だけを見る（年の始めの値が空か0かは見ない）。**余分なキーは読める**（捨てずに残す）。数の範囲は `year` のほかは見ない（`target`・`missStreak`・`budgetPenalty`・`borrow` などは有限の数かどうかだけ。手で書き換えた意味の壊れは防がない＝D-052 (3)）
    4. **試しに動かす**：別の写し（返す state とは別）で `view` → `actions`（`advance` があるか）→ `apply(advance)` を1回（例外が出ず、`rejected` のイベントがないか）→ 進んだ state の `view`。どこかで例外か、`advance` がないか、断られたら null。試しの写しは捨てる（試しの `advance` は写しの `rng` で引くので、返す state の `rng` は run のまま）
- **`choices` の形の検査（M5。T-502。案。宿題 H-054 (2)）**：上の 3 の入れ子の形に `choices` を足す：`theme`・`host` は文字列か null、`sponsors`・`stage` は文字列の配列。違えば null（例：`choices.sponsors` がない・数・数の配列）。年の始めの `choices` は `{ theme: null, host: null, sponsors: [], stage: [] }` なので、正しい run はいまのまま通る。下の「限界」の「`choices` の中の形も見ない」は、T-502 のあとは null にするものに移る（回293 の pm が直す）
- **`COUNT_STEPS`・`COUNT_SPINS`**（`save.js`）は `create` の `counts` のキー（`uta.js` の `emptyCounts`）と同じ。state の `counts`（と `money`・`offers`・`cast` の形）を変えるタスクは、この定数と `isNestedShape`、`tests/engine/save.test.mjs`（create の形と同じかを見る）を直し、`v` を上げる（下の「state の形の版 `v`」）
- **限界（T-303。回163 の qa。T-409 で分け直した。2026-12-16 回221 に PM が直した）**：
    - **T-409 から `resume` が null にするもの**：上の 3 の入れ子の壊れ（`money.adjust` が文字列・null、`money` が `{}`、`offers` が `{}`、`counts.spins` がない、`cast` の要素に `fee` がない・`offers.holds` の値が文字列 など）。`docs/qa/save-check.tpl.js` の m9 の入れ子の6通りは、T-409 から「`resume` が null にした」で合格する
    - **いまも `resume` を通り、画面の守りで受けるもの**：上の検査にない深いところの壊れ（`history` に null、`guest` が `{}` など）は、`view` と最初の `advance`（4月3日の予算会議を開くまで）は通るので `resume` を通り、あとの操作で例外になる。これは**画面の守り**（下の「壊れたプレイの守り」。D-052 (1)）が受ける。`choices` の中（`choices.sponsors` がない・数など）の形も見ていない（いまは試しの `apply` の例外で落ちるので守れている。宿題 H-054 (2)。任意・M5）
    - **4 の確かめのうち重なっているもの（T-409 で調べた。宿題 H-043 (2)）**：2 を通った state は phase `year` なので `actions()` はいつも `[advance]` で、`apply` も断らない。だから「`actions()` に `advance` がある」「断られない」の確かめは 2 と重なっているだけ。進んだ state の `view` だけで落ちる入力も、深いところを壊した run 約9万通りでは見つからなかった（落ちたのは最初の `view` と `apply` の例外）。どれも安い守りとして外さずに残す
    - 正しい run の通過の確かめは、年の始めが `money`・`counts`・`offers`・`cast` を空に戻すので、空の形の通過にとどまる（埋まった形は `save.test.mjs` の「年の途中の本物の形」が見る。宿題 H-054 (4)）
    - 1年ぶんの試し遊びは入れない（1回 40〜80ms。D-052）
- **state の形の版 `v`**（3.1節 `storage.stateVersion`・3.2節）：いまは 1。**M3 では変えなかった**（M3 は state のキーを変えていない）。**M4 からは、state のキーを足す・消す・意味を変えるタスクが `config.storage.stateVersion` を1つ上げる**。あわせて：
    - キーを足す・消すときは `save.js` の `RUN_SHAPE` も直す（足し忘れは `tests/engine/save.test.mjs` が落とす）
    - 上げると、前の版の `run` は `resume` が null にし、タイトルに「続きから」が黙って出なくなる（D-050 (8)。読める最高記録は出る）
    - キーを足して `v` を上げ忘れても、古い `run` は「キーが足りない」で null になる。ただし、**形が変わらず意味だけが変わる変更は、`v` を上げないと古い `run` を防げない**（`resume` は意味を見ない）
- `toBest`・`mergeBest`・`serialize`・`parse` の決まり（8節）は変えていない。`serialize` は `run` があるときもキーが `format`・`best`・`run` の3つだけ
- テスト：`tests/engine/save.test.mjs`（往復、読めないもの、`RUN_SHAPE`、版の定数）、`tests/flow/uta-play.test.js`（毎年の始めに `toRun` → `serialize` → `parse` → `resume` を往復させて遊び続ける。年の始めでない局面で `toRun` が null。T-305）、`tests/flow/save-broken.test.js`（本物の保存の文字列を切る・キーを消す・型を変える）

**画面（T-304・T-306。`src/ui/storage.js`・`app.js`・`screen-title.js`）**：9節の頭のとおり **UI の中の約束**（dev-ui が名前を変えてよい。変えたら報告に書き、PM がここを直す）。

- **`ui.store` の道具**（`src/ui/storage.js`。どれも try/catch に包み、例外を投げない。`disable()` のあとは読み書きせず null か false を返す。前からある `disable`・`enabled`・`read`・`write`・`load`・`loadBest`・`saveBest` は変えていない。`saveBest` は T-304 から画面が使わない）：
    - **`loadRun()`**：保存の `run` を `Dopa.save.resume` した **state** を返す（生の `run` ではない）。ない・読めない・古い形・保存しない起動なら null
    - **`saveRun(run)`**：`{ best: loadBest() の値, run }` を書く（**読めた最高記録は残し、読めない最高記録は落とす**）。`run` が null なら続きを消す。書けたら true
    - **`clearRun()`**：`saveRun(null)` と同じ（続きを消し、最高記録は残す）。壊れたプレイの守り（`ui.abandon`）が使う
    - **`saveEnd(best)`**：`mergeBest(loadBest(), best)` にして、`run` を null で書く。`best` が null でも、前の最高記録を残して続きを消す
- **書く時点**（保存してよい起動だけ。`?seed=`・`?screen=`・`?preset=`・`?selftest` では今までどおり読み書きしない＝`ui.store.disable()`）：
    1. 新しいゲームを作ったとき（タイトルの「はじめる」・「はじめから」の2回目＝`ui.startGame`）：`saveRun(toRun(state))`
    2. `nextYear` のあと（`yearStarted` のイベント。`ui.act`）：`saveRun(toRun(state))`
    3. **ending に着いたとき（`gameOver` のイベント。`retire`・`toEnding`。`ui.act`）**：`saveEnd(toBest(state))`（宿題 H-040 の (2)。終わりの結果カードで「タイトルへ」を押さずに閉じても最高記録が残り、終わったプレイを「続きから」で開けない）。**`finish`（「タイトルへ」）では書かない**
    - 書けなくても（localStorage がない・例外・満杯）例外を投げず、遊び続けられる
    - **「続きから」は保存を書き直さない**（保存の `run` と同じ中身で始めるので。次に書くのは次の `yearStarted`。だから読めない最高記録は、次の年の始めまで保存に残る）
- **読む時点**：タイトルを出すとき（`loadBest`・`loadRun`）。最高記録は読めれば出す。`loadRun` が state を返せば「続きから」を出す。読めない `run`（`broken`、`resume` が null）は「続きから」を出さない（知らせも出さない。D-050 (8)）。読めない `run` は、次に書くときに上書きされる
- **タイトル**（D-050 (7)）：続きがあるとき、主ボタン（いちばん下、`data-primary`）は「続きから」、その上に「はじめから」（`data-confirm` の2回押し。1回目で文字が「もう一度押すと続きが消えます」に変わり、2回目で新しいゲーム。押すと続きのプレイが消える＝取り返せない選択。企画書 V1）。続きの欄に「N年目の4月から」（`loadRun` の state の view の `year`）を出す。続きがないときは今までどおり「はじめる」だけ。1回押したあと（armed）の見た目は見本・基準画像にしない（D-053 (2)。device-check #26）
- **続きから**：`ui.resumeGame(state)` で `ui.app.state` を `loadRun` の state にし、`ui.yearRun.reset(false)` で自動の進みを進めて `year` を出す（「はじめる」と同じ）。画面の中だけの選択は捨てる（`ui.onNewGame` の関数を呼ぶ）。年をまたいだ知らせ（`ui.newYearNotice`）は画面の中の記憶で保存に入らないので、続きからでは出ない（4.1節のタップの数）。入口で例外が出たら `ui.abandon`
- **壊れたプレイの守り（D-052 (1)・D-053 (1)。9節 `ui.act`・`ui.abandon`）**：守りが効くのは、**遊んでいるプレイ（`ui.startGame`・`ui.resumeGame` で始めた＝`ui.app.live` が true）で、保存してよい起動（`ui.store.enabled()`）のときだけ**。そのとき、エンジンの呼び出し（`apply`・`view`・`actions`。描く途中も）が例外を投げたら、続きを消して（最高記録は残す）タイトルに戻し、「続きから」を出さない。操作が断られた（`rejected`）ときは、タイトルに戻すが**続きは消さない**（年の始めの `run` は形が正しいので残す。D-053）。守りが効かないとき（`?seed=` などの確かめる起動、見本、`?screen=`）は、どちらも今までどおり例外をそのまま出す（テストとゲートが不具合を見落とさないため）
- **やり直しの範囲**（D-004 のとおり）：年の途中で閉じて開き直すと、その年の4月1日から続く。乱数の状態も保存に入るので、同じ選び方なら同じ結果になり、途中の抽選だけを引き直すことはできない。結果の画面で更迭の判定が出たあと「結果カードへ」を押さずに閉じたときも、その年の4月1日から続く（ユーザーの返事で、これでよい。D-050 の U3）
- 確かめ方（M3）：古い形・壊れた保存・localStorage が使えないときに止まらないことは、node のテスト（T-303 の `tests/engine/save.test.mjs`、T-305 の `tests/flow/save-broken.test.js`・`save-storage.test.js`。`src/ui/storage.js` を vm で読み、localStorage を ふつう・例外・ない・満杯・壊れた中身 の5通りにする）と、qa の式（`docs/qa/save-check.tpl.js`＝保存の【動き】m1〜m9・a1〜a3、`docs/qa/resume-play.tpl.js`＝毎年の始めに開き直して「続きから」で通しプレイを続ける。どちらも `tools/shot.mjs title --no-presets --eval` で srcdoc の iframe を使う）で確かめた（回167・170・174・181 の qa）。`tests/e2e/` のテストにするのは e2e が回せるセッション（宿題 H-029 のグループ T-304・T-308。D-050 (1)）

### 8.2 最高記録の更新の知らせ（M4。T-401・T-408。D-056 (12)。2026-12-15 M4 の計画で PM が案を書き、回221 に T-401（4d284ee）・T-408（070e33d）の実装と回185・212 の報告、回186・214 の qa の記録に合わせて案の印を外した）

```js
Dopa.save.newBest(prev, best) -> { years: boolean, rating: boolean }   // M4、T-401 から
```

- 終わりの結果カード（`ending`）で「最高記録を更新」を出すかを、**画面で数を比べずに**決めるための関数（UC2）。`prev` は前の最高記録（null でもよい）、`best` は今回の `Dopa.save.toBest(state)`。`years` は今回の在任年数が前より長い、`rating` は今回の最高視聴率（`bestRating`）が前より高い（同じなら false）。比べ方は `mergeBest` と同じ（`mergeBest` が前の値から変えるときに true）。`rivalWins`・`legendCount`・`mode` では決まらない。乱数を引かない。渡したものを書き換えない
    - **`best` が読めない**（null・4つの数のどれかが有限の数でない）→ 両方 false
    - **`prev` が読めない**（null・形が違う）で `best` が読める → 両方 true（`mergeBest` が `best` を写すのと同じ）。だから**初めて遊んだとき（前の最高記録なし）も「最高記録を更新」と出る**（PO はこの決まりのまま、文言も変えないと決めた。D-057 (3)。気持ちは実機 #64 で見る）
- **画面（T-408。UI の中の約束）**：`ui.act` が `gameOver` のイベントで、保存を書く（`saveEnd`）**前に**前の最高記録（`ui.store.loadBest()`）を読み、`ui.app.record` に `ui.recordNews(prev, best, state)` の戻り `{ state, prev, years, rating }` を置く（書いたあとに読むと、いつも同じになる）。`ui.recordNews` は `Dopa.save.newBest` の結果を写すだけで、例外を投げない（作れなければ両方 false）。`ui.app.record` は `ui.newGame`・`ui.resumeGame` で null に戻る。ending を終えて「タイトルへ」を押したあとも参照ごと残るが、画面は `state` の一致を見て使うので出ない（宿題 H-053 (5)。害なし）
- **確認用の URL**（`?seed=` など。保存を読まない＝`loadBest` が null）では前の最高記録が null なので、終わるたびに「最高記録を更新」が出る（上の決まりどおり）
- **見本**：`ending:record` は、見本の中で決めた前の最高記録 `{ years: 1, bestRating: 20, rivalWins: 0, legendCount: 0, mode }`（`screen-result.js` の `RECORD_PRESET_PREV`。今回より短く低い）を渡し、両方 true の印を出す。ほかの `ending` の見本（（なし）・`retired`）は前の最高記録を今回と同じにして印を出さない（9節の見本の表）
- state も保存の形（`format: 2`）も変えない
- 確かめ方：`tests/engine/view-t401.test.mjs` の (iv)（前が null・前より長い・前より高い・同じ・前より短く低い・`best` が null の6通り、読めない形、`mergeBest` と同じ比べ方、書き換えない）。画面の保存の時点は `docs/qa/save-check.tpl.js` の m11（iframe。前より長い・前より短く低い。回214 の qa）

## 9. 画面の約束（tools/shot.mjs と e2e と品質ゲートが読む）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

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

### 画面の作りの形（T-203 から。2026-12-14 回121 に PM が足した）

回117 の dev-ui が T-203 で決め、回119 の qa が合格にした形（`src/ui/app.js` の先頭の注と実装から写した）。T-205〜T-210 の画面のタスクはこれに合わせた（M2 の終わりの形は、2026-12-15 回149 に PM が T-206〜T-210 の実装に合わせて直した。M3 の画面のタスク T-302・T-304・T-306・T-307 もこれに合わせ、**M3 の終わりの形は 2026-12-15 回182 に PM が `src/ui/app.js`・`storage.js`・`screen-title.js`・`screen-year.js`・`screen-show.js`・`screen-meeting.js` と M3 の dev-ui の報告（回158・165・172・176）から直した**。M4 からの画面のタスクもこれに合わせる）。**UI の中の約束**で、エンジンとの約束（3節〜8節）ではない。dev-ui が変えてよい（変えたら報告の「api.md に足してほしいもの」に書き、PM がここを直す）。tools/shot.mjs と e2e が読むのは、上の表の `listScreens`・`listPresets`・`registerSelfTest`・目印だけ。

- **土台は `src/ui/app.js`**：起動、画面の切りかえ、見本の登録口と見本の作り方、数の見せ方、自動の進みの速さ（`ui.pace`。T-209 から）、画面に共通の道具（T-205 から）を持つ（~~仮の進め方~~は T-210 でなくした。下の「仮の進め方」）。~~画面のタスクは、ふつうは `app.js` を変えない。変えるのは、作った画面の phase を `PROVISIONAL`（下）から外す1行だけ~~（T-203〜T-204 の形。T-205 が共通の道具 `ui.eventHead`・`ui.findAction` を足したので、2026-12-15 回128-1 に PM が下の「`app.js` を変えてよい範囲」に直した。宿題 H-033）
- **画面のタスク（T-206〜T-210）が `app.js` を変えてよい範囲**（2026-12-15 回128-1 に PM が書いた。M3 からの画面のタスクも 2・3 と「守ること」に合わせる）：
    1. 作った画面の phase を `PROVISIONAL`（下）から外す（1行）。T-210 は仮の進め方そのものを消す（T-210 の完了条件4：`PROVISIONAL`・`ui.provisionalPhases`・`ui.route` の仮の進めの分。消したら `ui.route` の説明の直しを報告に書く）→ **T-210 で済んだ**（T-206〜T-209 が1つずつ外し、T-210 が仕組みごと消した。回147 の qa が合格にした。M3 からは、この 1 はない。2026-12-15 回149 に PM が足した）
    2. **2つ以上の画面が使う道具を、`ui.<名前>` として足す**（T-205 の `ui.eventHead`・`ui.findAction` と同じ形）。画面のファイルの中にある道具を、ほかの画面でも使うために `app.js` に移すのも同じ扱い（例：`screen-meeting.js` の中の `primary`（主ボタンの行）・`run`（`ui.act` → `ui.route`）・`at`・`openAt`・`presetAt`（その phase と年に着く見本の作り方）・`points`（他局との差の「pt」の文）。T-209 の本番が年の進行と同じ早送り・止める状態を使うなら、`screen-year.js` の `FAST_FORWARD`・`ui.yearRun` の仕組み）。**1つの画面しか使わない道具は、その画面のファイルに置く**（M2 で足した・移した道具は、下の「画面を動かす入口」の各行に T-番号を付けた）
    3. 1・2 のための注の行の直し
    - 守ること：
        - **いまある道具を変えない・消さない**：`ui.defineScreen`・`listScreens`・`listPresets`・`newGame`・`act`・`route`・`drive`・`findSeed`・`el`・`fmt`・`eventHead`・`findAction`・`show`・`render`・`app`・`params`・`still`・`startSeed`・`DEFAULT_SEED` の名前・引数・戻り・動き（と `eventHead` の見た目）は変えない。**M2 の終わり（2026-12-15 回149）からは**、T-206〜T-210 で足した `run`・`primaryRow`・`at`・`openAt`・`presetAt`・`findActionWith`・`onNewGame`・`pace`・`newYearNotice`・`fmt.points` と、画面のファイルにある `yearRun`・`showRun` も「いまある道具」に入る。~~`provisionalPhases`~~ は T-210 で消した（例外として消してよいと決めていたもの）。`route` の動きは T-210 で変わった（下の「画面を動かす入口」）。**M3 の終わり（2026-12-15 回182）からは**、T-304・T-306・T-307 で足した `startGame`・`resumeGame`・`abandon`・`pickCost`・`phraseParts`・`phrases`・`titleRun`、`app` の `live`・`abandoned`、`store` の `loadRun`・`saveRun`・`clearRun`・`saveEnd` も「いまある道具」に入る。`act` の動き（保存の時点と守り）は T-304・T-306 で、`newYearNotice` を描く `year` の動き（知らせで止める）は T-302 で変わった（M3 の計画で決めた変更。下の「画面を動かす入口」）。引数を足すのは、省いたときに前と同じ動きのときだけ。変えたい・消したいときは、そのタスクでは変えず、報告の「api.md に足してほしいもの」に書く（PM が割り当てを決める。T-210 の仮の進め方を消すのは例外）。理由：`tools/shot.mjs`・e2e と、前のタスクの画面と見本がこれに頼る
        - 道具もゲームのルールを持たない（UC2）：view と `actions()` を読むだけ。数は config から、画面だけの数は名前付きの定数（UC6）
        - 道具を足す・移すことで、前のタスクの画面・見本の見た目と動きを変えない（UC12）。移したら、元の画面の見本の画像が前と同じことを報告に書く（`cmp`）
        - `app.js` も UC11 の「変えるファイルは10個まで」に数える
        - 足した・移した道具は、名前・引数・戻り・使う画面を報告の「api.md に足してほしいもの」に書く（PM が下の「画面を動かす入口」に足す）
- **画面の登録**：`Dopa.ui.defineScreen(名前, { render, presets, open?, leave? })`。画面のファイル（下）を読み込むときに呼ぶ。同じ名前を2回登録すると例外
    - 画面の名前は phase の名前と同じ（4節。`title` だけは phase がない）
    - `render(root, ctx)`：`#app` の中を描く。`ctx` は `{ state, events }`（`state` はいまのエンジンの state、`events` は直前の `ui.act` のイベント）。画面は `Dopa.engine.view(state)` を読んで描く
    - `presets: { 見本名: function (seed) { … } }`：見本の作り方。`Dopa.ui.app.state` を見本の state にして **true** を返す（作れなければ false。そのとき起動は `data-ready="error"`（「知らない見本」））。`seed` は `?seed=` か、なければ `Dopa.ui.DEFAULT_SEED`（1）。**見本は `presets` のキーで登録する**（`listPresets()` は、登録した画面の順に、その画面の `presets` のキーの順で `{ screen, preset }` を並べる。見本なし（`?screen=X` だけ）は `listPresets()` に入らない）
    - `open(seed)`（任意）：見本なしの `?screen=X` で開いたときの state を作る。ないときは `Dopa.ui.newGame(seed)`（1年目の4月1日）。`title` は state を作らない
    - `leave()`（任意）：画面を離れるときに呼ぶ（タイマーを止める）
    - `listScreens()` は登録した順（＝`src/ui/order.json` に載せた画面のファイルの順）
- **画面を動かす入口**（`Dopa.ui` の中。画面と見本が使う。**M2 の終わりの形**：2026-12-15 回149 に PM が `src/ui/app.js`・`screen-year.js`・`screen-show.js`・`storage.js` を読んで、T-206〜T-210 の dev-ui の報告と合わせて写した。**M3 の終わりの形**：2026-12-15 回182 に PM が T-302〜T-307 の実装と報告に合わせて直した。行の頭の T-番号は、その道具を足した・移したタスク。「使う画面」は回149（M3 で足した道具は回182）の時点）：
    - **状態とエンジン**（`app.js`）
        - `ui.newGame(seed)`：`Dopa.engine.create({ seed })` で新しいゲームを作る（seed が null なら起動ごとの乱数のシード）。T-205 から `?name=long` のとき `longNames: true` も渡す（9節「URL の引数」）。T-208 から、作ったあとに `ui.onNewGame` で登録した関数を登録の順に呼ぶ。T-210 から、年をまたいだ知らせ（`ui.newYearNotice`）も消す。**T-304 から `ui.app.live` を false にする**（見本と `?screen=` は `ui.newGame` で作るので「遊んでいるプレイ」にならない。遊ぶプレイは下の `ui.startGame` で始める）。保存は書かない
        - **`ui.act(action)`**：`actions()` が出したオブジェクトをそのまま `Dopa.engine.apply` に渡す（3節）。`action` が null なら例外。**保存（T-304。8.1節の書く時点 2・3）**：イベントに `yearStarted` があれば `ui.store.saveRun(Dopa.save.toRun(state))`、`gameOver` があれば `ui.store.saveEnd(Dopa.save.toBest(state))` を書く（保存を止めているときは `ui.store` が書かない）。**`finish` では書かない**（~~`finished` のイベントで `ui.store.saveBest`~~ は T-304 で `gameOver` の `saveEnd` に移した。D-050 (4)）。**守り（T-304・T-306。D-052 (1)・D-053 (1)）**：守りが効くとき（遊んでいるプレイ＝`ui.app.live` が true で、保存してよい起動＝`ui.store.enabled()`。8.1節）は、`apply` が例外を投げたら `ui.abandon(err)`（続きを消してタイトルへ）、断られた（`rejected` のイベント）ときは `ui.abandon(err, { keepRun: true })`（続きも最高記録も残してタイトルへ）を呼び、**null を返す**（state は変えない）。守りが効かないとき（`?seed=`・`?screen=`・`?preset=`・`?selftest` の起動、見本の作り方）は、今までどおり例外を投げる（断られた操作も例外）。ふつうは `{ state, events }` を返す
        - **`ui.startGame(seed)`**（T-304）：タイトルの「はじめる」・「はじめから」の2回目が呼ぶ。`ui.newGame(seed)` のあと `ui.app.live` を true にし、`ui.store.saveRun(Dopa.save.toRun(state))` を書く（8.1節の書く時点 1）。`seed` は `ui.startSeed`（`?seed=` の数。なければ null＝起動ごとの乱数）。state を返す
        - **`ui.resumeGame(state)`**（T-304）：タイトルの「続きから」が呼ぶ（`state` は `ui.store.loadRun()` の戻り）。`ui.app.state` を置き、`events` と年をまたいだ知らせを空にし、`ui.app.seed` を `state.seed` にし、`ui.onNewGame` の関数を登録の順に呼んで（画面の中だけの選択を捨てる）、`ui.app.live` を true にする。**保存は書き直さない**（8.1節）。state を返す
        - **`ui.abandon(err, opts?)`**（T-304。`opts.keepRun` は T-306）：続けられないプレイを捨ててタイトルに戻す（D-052 (1)）。`ui.app.abandoned` に例外の文を残し、`console.warn` を1行出す（`console.error` は出さない）。`opts.keepRun` が true でなければ `ui.store.clearRun()` で続きを消す（最高記録は残す。`keepRun` は `rejected` のとき＝D-053 (1)）。`ui.app` の `state` を null、`events` を空、`live` を false にし、知らせを消して `title` を出す。呼ぶのは `ui.act`・`ui.findAction`・`ui.findActionWith`・`ui.route`・描く途中（`ui.show`）の守りと、タイトルの「続きから」の入口（`resumeGame` → `yearRun.reset(false)` → `route` を try/catch で包む）
        - **`ui.run(action)`**（T-206。`screen-meeting.js` の `run` を移した）：`ui.act(action)` → `ui.route()`。`action` が null（押せない）なら何もしない。ボタンの操作はふつうこれで出す。使う画面：`train`・`stage`・`guest`・`offer`・`announce`・`news`・`cut`・`trouble`・`order`・`show`（`perform` の自動の進みも）・`result`（と `ui.primaryRow` を使う全部の画面）
        - **`ui.onNewGame(fn)`**（T-208。宿題 H-036 の (1)）：`fn`（引数なし、戻りなし）を登録する。`ui.newGame` が state を作ったあと、登録の順に呼ぶ。画面の中だけの選択（一覧で選んでいる歌手、詳細の歌手と一覧の送り位置、選びかけ、1回押した「勇退する」など）を、同じシードで新しいゲームを始めたときに捨てるため。**T-304 から `ui.resumeGame` も呼ぶ**（続きからでも選択を捨てる）。使う画面：`train`・`offer`・`announce`・`order`・`show`・`result`
        - **`ui.route()`**：phase に合う画面へ切りかえる。操作を出したあとは `ui.act(…)` → `ui.route()`（＝`ui.run`）の順に呼ぶ。**T-210 から操作を1つも出さず**、次の3つだけをする：(1) `ending` で `finish` したあと（`actions()` が空）は、state を捨てて `title` に戻る（**T-304 から `ui.app.live` も false にする**。保存は `gameOver` のときに `ui.act` が済ませている＝`finish` では書かない）、(2) それ以外は phase と同じ名前の画面を出す、(3) 画面のない phase は例外（「画面のない phase です」）。**T-304 から**：state が null（`ui.abandon` で捨てたあと）なら、`title` を出す（もう出ていればそのまま）。`ending` の `actions()` も守りの中で呼ぶ（例外なら `ui.abandon`）。~~phase が `PROVISIONAL` に入っていれば、仮の進め方（下）で画面のある phase に着くまで進める~~（T-203〜T-209 の動き。T-210 で消した。2026-12-15 回149 に PM が直した）
    - **見本の作り方**（`app.js`。見本と見本なしの `?screen=` の `open` だけが使い、遊んでいる道では使わない。`tests/static/screens-cover.test.js` が見張る）
        - **`ui.drive(until, pick?)`**：`until(view, state)` が true になるまで、phase が `year` なら `actions()[0]`（`advance`）、ほかの phase なら `pick(state, actions())` が返した操作（`actions()` のオブジェクト）を、`pick` を省いたか null を返したときは `Dopa.sim.decide(state, PRESET_POLICY)`（`PRESET_POLICY` は `'balanced'`。9.5節）を、1つずつ出す。着いたら true、`actions()` が空になるか上限（`DRIVE_CAP` 20000歩。止まらない作りの見張りで、ゲームの数ではない）に届いたら false。**`pick` は T-210 で足した**（任意。省けば前と同じ動き。使うのは `ending:retired`＝勇退を選べる年に `retire` を選ぶ）。T-209 までの名前 `PROVISIONAL_POLICY` は `PRESET_POLICY` になった
        - `ui.findSeed(from, count, until)`：シードを `from` から `count` 個、順に `ui.newGame` → `ui.drive(until)` で試し、着いた最初のシードを返す（なければ null）。見本が決まった操作で作れないとき（`year:july` など）に使う
        - **`ui.at(phase, year)`**（T-206。`screen-meeting.js` の `at` を移した）：`ui.drive` に渡す条件 `function (v, s)`（`s.phase === phase` かつ `v.year === year`）を返す。使う画面：`budget`・`plan`・`sponsor`・`offer`・`news`・`order`・`show`
        - **`ui.openAt(phase, year)`**（T-206。同じ）：定義の `open` に使う `function (seed)` を返す。`ui.newGame(seed)` → `ui.drive(ui.at(phase, year))`。着かなければ例外。使う画面：`budget`（2年目）・`plan`・`sponsor`・`stage`・`offer`・`announce`
        - **`ui.presetAt(phase, year, then?)`**（T-206。同じ）：定義の `presets` に使う `function (seed)` を返す。`ui.newGame(seed)` → `ui.drive(ui.at(phase, year))`。着かなければ false、着いたら `then` があれば `then()` の戻り、なければ true。使う見本：`budget:first`・`plan:picked`・`sponsor:two`・`offer:sheet`・`offer:full`
        - 画面のファイルの中の見本の進め方（公開していない）：`screen-show.js` の `driveWith`（`ui.drive` と同じ形。`order:after-dropout` が使う）、`screen-incident.js` の `drivePolicy`（`year` 以外を `Dopa.sim.decide(state, policy)` で出す。`cut` が `popular` で使う）
    - **操作を引く**（`app.js`）
        - **`ui.findAction(type, key?, value?)`**（T-205。2026-12-15 回128-1 に PM が `app.js` から写した）：いまの `Dopa.engine.actions(ui.app.state)` の中から、`type` が同じで、`key` を渡したときは `action[key] === value` の最初の操作を返す（なければ null）。返すのは `actions()` が出したオブジェクトそのもの（UC2。3節「受け付ける操作の決め方」）。null のときはボタンを押せない形にする（例 `disabled: !action`）。引数の2つまでしか見ないので、2つのキーで決まる操作は下の `ui.findActionWith` を使う（T-207 で足した道具。上の「`app.js` を変えてよい範囲」の 2）。**T-304 から**、守りが効くときに `actions()` が例外を投げたら `ui.abandon` して null を返す（`ui.findActionWith` も同じ）
        - **`ui.findActionWith(type, fields)`**（T-207）：いまの `actions()` の中から、`type` が同じで、`fields` のキーがすべて `===` で同じ値の最初の操作を返す（なければ null）。返すのは `actions()` のオブジェクトそのもの（UC2）。使う画面：`offer`（`offer { singerId, fee }`）・`announce`（`swapTeam { a, b }`）・`order`（`swap { a, b }`）
    - **描く道具**（`app.js`）
        - **`ui.eventHead(v, 題, 説明)`**（T-205。2026-12-15 回128-1 に PM が `app.js` から写した）：イベントの画面に共通の見出し（`<header class="ev-head">`）を返す。`v` は `Dopa.engine.view(state)`。中身は「`v.year` 年目　`v.date.label`」（小さい行）、題（`h2`）、予算の残り（`v.budget.decided` なら `ui.fmt.money(v.budget.left)`、0未満なら `.neg` の色。決まる前は「未定」）、説明（`説明` を渡したときだけ）。見出しの文字には `data-nowrap` が付く。見た目は `screens.css` の `.ev-*`。使う画面：`budget`・`plan`・`sponsor`・`train`・`stage`・`guest`・`offer`・`announce`・`news`・`cut`・`trouble`・`order`（`show` と `result` は自分の見出しを持つ）。予算会議を閉じるまで（`budget.decided` が false）は、回したあとも「未定」のまま（宿題 H-034 の (3)。実機で見る）
        - **`ui.primaryRow(label, action, extra?)`**（T-206。`screen-meeting.js` の `primary` を移した）：`.actions` の中に `button.primary[data-primary]` を1つ置いた要素を返す。押すと `ui.run(action)`。`action` が null なら押せない（`disabled`）。`extra` は button に足す属性。使う画面：`budget`・`plan`・`sponsor`・`train`（回したあと）・`stage`・`offer`・`announce`・`news`・`cut`・`trouble`・`order`・`show`（「結果へ」）・`ending`（`train` の「回す」、`guest` の「見送る」、`result` の主ボタンは、画面が自分で `button.primary[data-primary]` を作る）
        - **`ui.pickCost(text, short)`**（T-306。D-054 (2) の折れの直しは T-307）：選ぶカードの額の欄を返す。`short` が偽なら `span.pick-cost[data-nowrap]`（`text`＝額の文）だけ、真（払えない＝view の `canPick` が false）なら `span.pick-price` の中に額と「予算が足りない」（`span.pick-short[data-nowrap]`。12px＝`--fs-min`、`--lose` の色）を縦に並べる（`docs/mock/screen-flow.html` の演出の発注）。見た目は `screens.css` の `.pick-price`・`.pick-short`。使う画面：`plan`（司会。`!canPick`）・`stage`（演出。選んでいない演出で `!canPick` のとき）
        - **`ui.phraseParts(text)`・`ui.phrases(text)`**（T-307。宿題 H-041 の (1)・D-054 (2)）：日本語の文を、行を折ってよい切れ目で区切る。`phraseParts` は区切った文字列の配列（つなげると元の文と同じ）、`phrases` はそれを区切りごとに折れない箱（`span.phrase`。`screens.css` の `display: inline-block; max-width: 100%`。1つの区切りが1行より長いときはその中で折れる）にした要素の配列（`textContent` は元の文と同じ）。**区切りの決まり**：句読点など（`。`・`、`・`！`・`？`・`・`・`）`）のあと、漢字・カタカナのあとに付いた助詞1字（`の`・`が`・`で`・`を`・`に`・`は`・`と`・`も`・`へ`）のあと（前の字か次の字がかな、または次の字が句読点なら切らない）。狭い幅で「ヒッ／ト！」「ギャ／ラ」のように語の途中で折れないための見た目の道具で、文の中身は変えない。使うところ：`news` の見出しと `plan` の司会の説明（`h.memo`）、**T-405 から** `announce` の他局の反応（宿題 H-044 (3)）と `trouble` の「が○○で降板」の**4か所**（2026-12-16 回221 に PM が足した。宿題 H-050 (7)）。注：区切りの箱は「。」の直後の字詰めが効かなくなる（Chrome で数画素。宿題 H-044 の (4)。増やすときに見る）
        - `ui.fmt`（下の「数の見せ方」。`ui.fmt.points` は T-210）
    - **自動の進みの速さ**
        - **`ui.pace`**（T-209。`screen-year.js` の `FAST_FORWARD` と止める・早送りの状態を `app.js` に移した）：`fastForward`（早送りの倍率 3＝`FAST_FORWARD`。**T-402 から `config.timing.fastForward` を読む**＝D-056 (7)。4.1節）、`reset(paused)`（止めるか進めるかを決め、早送りをやめる）、`paused()`、`fast()`、`togglePaused()`、`toggleFast()`、`wait(秒)`（`config.timing` の秒数を、いまの速さの待ちのミリ秒にする。早送りなら 1/3）。状態は1つで、年の進行と本番が共有し、画面を離れても残る（年の進行で早送りにしていれば本番も早送りで始まる）。タイマーは各画面が持ち、`leave()` で止める。エンジンには届かない（4.1節）。使う画面：`year`・`show`
        - `ui.yearRun`（`screen-year.js`。T-203 からの名前・引数・戻り・動きのまま、T-209 から `ui.pace` を読む）：`reset(paused)`（年の進行のタイマーを止めて `ui.pace.reset(paused)`）、`state()`（`{ paused, fast, ticking }`。`ticking` は年の進行のタイマーが動いているか）、`fastForward`。`title` の「はじめる」（`reset(false)`＝進める）、`year` の見本と `open`（`reset(true)`）、自己テストが使う。**T-406 から `state()` に `flash`**（出ているイベントの知らせ `{ kind（event・alarm）, key（開いた phase の名前）, name, frozen, left（残りのミリ秒） } | null`。9節「演出・音・振動（M4）」の year の行）
        - **`ui.showRun`**（`screen-show.js`。T-209）：`state()`（`{ paused, fast, ticking }`。`ticking` は本番のタイマーが動いているか）。自己テストが使う。**T-407 から** `state()` に `stage`（直前の `perform` の見せ方 `{ index, singerId, grade, mode（spin・frozen・sung） } | null`）・`waitLeft`（いまの待ちの残りのミリ秒）・`song`（鳴らしている曲 `{ genre, tune, seconds } | null`）を足し、`shown()`（いま描いている show の値。リールが回っている途中は `perform` の前の view）・`chartTop()`（グラフの上端の視聴率＝画面だけの数 `CHART_TOP`）を足した（宿題 H-052 (11)）
    - **年をまたいだ知らせ**
        - **`ui.newYearNotice`**（T-210。宿題 H-015 の (2)。`app.js`）：`take(before, events)`：`nextYear` を出す前の view（`before`）と `nextYear` の `apply` のイベント（`yearStarted.farewell`・`debuted.singerIds`）から、知らせ `{ year, farewell: [{ id, name }], debuted: [{ id, name }] }` を作って覚え、返す（引退もデビューもなければ null。V3）。引退した歌手は `nextYear` のあとの view にいないので、名前は `before` から引く（id を名前にするだけ。UC2）。`get()`：覚えている知らせ。`clear()`：消す。使う画面：`result`（「次の年へ」で `take`）と `year`（`get` で描く。見本 `year:newyear`）。**T-302 から（宿題 H-040 の (1)。4.1節）**：知らせがあるあいだ、`year` は描くときに `ui.pace` を止める（早送りの状態は変えない）。**消えるのは「▶ 進める」を押したときだけ**（止めているのでタイマーが動かない。`tick` の `clear` は念のため残した。早送りの切りかえでは消えない）。`ui.newGame`・`ui.resumeGame`・`ui.abandon` でも消える（だから続きからでは出ない）。**T-304 から `take` は、state が null（`ui.abandon` のあと）なら null を返す**
    - そのほか：`ui.el`（要素を作る）、`ui.show(名前)`（その画面を描き直す）、`ui.render`（起動）、`ui.app`（`{ state, events, screen, seed, live, abandoned }`。**`live`**（T-304）：遊んでいるプレイ（`ui.startGame`・`ui.resumeGame` で始めた）なら true、見本・`?screen=` で作った state と、捨てたあと・終わったあとは false。守りが効くかを決める。**`abandoned`**（T-304）：`ui.abandon` で捨てたときの例外の文（なければ null。確かめる人と qa の式が読む））、`ui.params`（`{ screen, preset, seed, name, selftest }`）、`ui.still`（`?screen=`・`?preset=` で開いた＝自動の進みを止めて開く）、`ui.startSeed`（`?seed=` の数。なければ null）、`ui.DEFAULT_SEED`（1）、`ui.fmt`（下）、`ui.store`（`src/ui/storage.js`：`disable`・`enabled`・`read`・`write`・`load`・`loadBest`・`saveBest`、**T-304 から `loadRun`・`saveRun`・`clearRun`・`saveEnd`**（8.1節）。読み書きは try/catch。確認用の URL では読み書きしない。8節）、`ui.titleBest`（`screen-title.js`。いま出している最高記録。自己テストが読む）、**`ui.titleRun`**（T-304。`screen-title.js`。いまタイトルが出している続きの state（`loadRun` の戻りか見本の state）。なければ null。自己テストが読む。**T-403 でも意味は変えていない**）、**`ui.titleFace`**（T-403。`screen-title.js`。タイトルの面 `main`・`sounds`・`howto`。画面の根の `data-face` と同じ。自己テストと qa の式が読む。宿題 H-048 (3)）。**M4 で足した `ui.app` のキー**：`record`（T-408。最高記録の更新の知らせ `{ state, prev, years, rating } | null`。8.2節）。**M4 で足した `ui.store` の道具**（T-403）：`prefsKey`・`loadPrefs`・`savePrefs`・`applyPrefs`・`togglePref`（9節「演出・音・振動（M4）」の `ui.store` の設定）。**M4 で足した道具**：`ui.recordNews`（T-408。8.2節）、`ui.motion`・`ui.reel`・`ui.vibe`（`fx.js`。T-402）、`ui.sound`・`ui.music`（`sound.js`。T-402・T-403）（9節「演出・音・振動（M4）」）
- **仮の進め方（`PROVISIONAL`）は T-210 でなくした**（2026-12-15 回149 に PM が、T-203〜T-209 の段落をこの記録に書き直した。前の段落の中身は 91a9cfd の版の api.md）：T-203 で、まだ画面のない phase を遊んでいるときに `Dopa.sim.decide(state, 'balanced')` で画面のある phase まで進める一覧 `PROVISIONAL` と、その写し `ui.provisionalPhases()` を `app.js` に置いた。本物の画面を作ったタスクが phase を1つずつ外した（T-203 のあと15個 → T-205 のあと12個 → T-206 のあと9個 → T-207 のあと7個 → T-208 のあと4個 → T-209 のあと2個（`result`・`ending`））。**T-210 で全部の phase に画面ができたので、`PROVISIONAL`・`PROVISIONAL_POLICY`・`ui.provisionalPhases`・`ui.route` の仮の進めの分を消した**（T-210 の完了条件4。回147 の qa が合格）。いまは遊んでいる道（`ui.route`・`ui.run`・`ui.act`、`year` と `show` のタイマー）に `Dopa.sim` はなく、`Dopa.sim.decide` を呼ぶのは見本の作り方の3つの関数だけ（`app.js` の `autoStep`＝`ui.drive` の中、`screen-show.js` の `driveWith`、`screen-incident.js` の `drivePolicy`）。見張りは `tests/static/screens-cover.test.js`（全 phase に画面がある、`PROVISIONAL`・`provisionalPhases` が戻っていない、`Dopa.sim` は見本の作り方の中だけ、遊ぶ道は見本の作り方を呼ばず `ui.route` は操作を出さない。宿題 H-031。別の関数を挟む間接の呼び方は捕まえない＝宿題 H-040 の (3)。T-211 の通しプレイでも捕まる）
    - **T-205 のあと**（2026-12-15 回128-1 に PM が `app.js` から写した）：`train`・`news`・`offer`・`stage`・`guest`・`cut`・`announce`・`trouble`・`order`・`show`・`result`・`ending` の**12個**（T-205 で `budget`・`plan`・`sponsor` を外した）。T-206 で `train`・`stage`・`guest`、T-207 で `offer`・`announce`、T-208 で `news`・`cut`・`trouble`、T-209 で `order`・`show` を外し、T-210 で残りの `result`・`ending` とともに仕組みごと消す
- **ファイルの分け方**：
    - 画面：`src/ui/screen-<名前>.js`（いくつかの画面を1ファイルにまとめてよい）
    - 見た目：`src/styles/<名前>.css`。`src/styles/order.json` の `screens.css` の後ろに足す。画面に共通の部品は `screens.css`：`.screen`、`.screen.fit`（プレイ中の画面。高さを表示領域に合わせる）、`.scroll`（縦に長い一覧は、この箱の中だけを送る。flex: 1、min-height: 0）、`.actions`（横並びは `.actions.row`）、`button.primary`、`button.ghost`、`.chip`、`.chip.gold`、`.delta.up`、`.delta.down`、`.note`
        - **T-205 で `screens.css` に足した共通の部品**（2026-12-15 回128-1 に PM が写した）：`ui.eventHead` の見出し `.ev-head`・`.ev-top`・`.ev-title`・`.ev-kicker`・`.ev-budget`・`.ev-label`・`.ev-left`（`.neg`）・`.ev-desc`、押せないボタンの薄い見た目 `.screen button:disabled`（title・year には押せないボタンがないので見た目は変わらない＝回125・回127 で `cmp`）
        - **T-205 の画面だけの見た目は `meeting.css`**：選ぶカードの一覧 `.pick-list`・`.pick-head`・`.pick-group`・`button.pick`（`.picked`・`.off`）・`.pick-main`・`.pick-title`・`.pick-name`・`.pick-tags`・`.pick-memo`・`.pick-cost`・`.pick-mark`、押せない理由 `.blockers`、予算会議の `.bm-*`、スポンサーの `.sp-*`。CSS は1枚にまとまるので、ほかの画面からも同じクラスは効くが、**ほかの画面でも使うなら `screens.css` に移す**（`meeting.css` に頼らない。移すときは UC12 の確かめ。T-206 の `stage`・`train` の一覧が同じカードを使うなら、ここ）→ **T-206 で `.pick*`（`.pick-list` から `.pick-mark` まで）と `.blockers` を `screens.css` に移した**（回131 の qa が、`budget`・`plan`・`sponsor` の見本の画像が前と同じことを `cmp` で確かめた）。`meeting.css` に残るのは予算会議の `.bm-*` とスポンサーの `.sp-*` など、T-205 の画面だけの見た目（2026-12-15 回149 に PM が足した）
    - 自己テスト：`src/ui/selftest-<名前>.js`。`registerSelfTest(名前, fn, { screen })` で、その画面のときだけ動く項目として登録する。検査用の1枚（`dist/index.test.html`）にだけ入る。いちばん下の行のボタンを返す道具 `ui.bottomButtons(root)` は `selftest-title.js` にある（検査用の1枚にだけ入る）
        - `ui.bottomButtons` は**押せないボタン（disabled）を数えない**。**T-403 から、`.scroll` の箱で切った下端で比べ、箱の外に隠れたボタンを数えない**（宿題 H-048 (3)。year・result の自己テストも合格のまま）。押せない「決めて先へ」がいちばん下にある画面（T-205 の `plan` など）は、`selftest-meeting.js` の中の関数 `lowestRow`（押せないボタンも数える。公開していない）で見ている。ほかの画面でも要るなら、`ui.<名前>` として `selftest.js` か `selftest-*.js` に出してよい（検査用の1枚にだけ入る。いまある `ui.bottomButtons` の動きは変えない）。M2 の終わり（回149）では公開されず、同じ形の `lowestRow` が `selftest-meeting.js`・`selftest-prep.js`・`selftest-cast.js`・`selftest-incident.js`・`selftest-show.js` の5つにそれぞれある（まとめるかは M3 からの画面のタスクで dev-ui が決めてよい）
        - 全画面に共通の項目と道具は `selftest.js`（`ui.fitProblems`・`ui.nameFitProblems`・`ui.nowrapProblems`・`ui.bottomActionProblems`）
    - `src/ui/order.json` の並び：`testapi.js` → `storage.js` → `app.js` → `screen-*.js` → `selftest.js` → `selftest-*.js`（起動は DOMContentLoaded のあとなので、画面のファイルは `app.js` より後ろでよい）
    - **T-205 のあとのファイル**（2026-12-15 回128-1 に PM が写した）：`src/ui/order.json` は `testapi.js`・`storage.js`・`app.js`・`screen-title.js`・`screen-year.js`・`screen-meeting.js`（`budget`・`plan`・`sponsor` の3画面を1ファイル。この順に `defineScreen`）・`selftest.js`・`selftest-title.js`・`selftest-year.js`・`selftest-meeting.js`。`src/styles/order.json` は `base.css`・`screens.css`・`year.css`・`meeting.css`。`listScreens()` は `title`・`year`・`budget`・`plan`・`sponsor`（T-205 のあとの形。下の「M2 の終わりのファイル」に置き換わった）
    - **M2 の終わりのファイル**（T-210 のあと。2026-12-15 回149 に PM が `src/ui/order.json`・`src/styles/order.json` と T-206〜T-210 の報告から写した）：

        | 画面（`defineScreen` の順） | 画面のファイル | 自己テスト | 見た目 | 作ったタスク |
        | --- | --- | --- | --- | --- |
        | `title` | `screen-title.js` | `selftest-title.js` | `screens.css`（タイトルも） | T-203 |
        | `year` | `screen-year.js` | `selftest-year.js` | `year.css` | T-203（知らせ `.y-news*` は T-210） |
        | `budget`・`plan`・`sponsor` | `screen-meeting.js` | `selftest-meeting.js` | `meeting.css` | T-205 |
        | `train`・`stage`・`guest` | `screen-prep.js` | `selftest-prep.js` | `prep.css` | T-206 |
        | `offer`・`announce` | `screen-cast.js` | `selftest-cast.js` | `cast.css` | T-207 |
        | `news`・`cut`・`trouble` | `screen-incident.js` | `selftest-incident.js` | `incident.css` | T-208 |
        | `order`・`show` | `screen-show.js` | `selftest-show.js` | `show.css` | T-209 |
        | `result`・`ending` | `screen-result.js` | `selftest-result.js` | `result.css` | T-210 |

        - `src/ui/order.json`：`testapi.js`・`storage.js`・`app.js`・`screen-title.js`・`screen-year.js`・`screen-meeting.js`・`screen-prep.js`・`screen-cast.js`・`screen-incident.js`・`screen-show.js`・`screen-result.js`・`selftest.js`・`selftest-title.js`・`selftest-year.js`・`selftest-meeting.js`・`selftest-prep.js`・`selftest-cast.js`・`selftest-incident.js`・`selftest-show.js`・`selftest-result.js`
        - `src/styles/order.json`：`base.css`・`screens.css`・`year.css`・`meeting.css`・`prep.css`・`cast.css`・`incident.css`・`show.css`・`result.css`
        - **M4 で足したファイル（2026-12-16 回221 に PM が足した）**：`src/ui/fx.js`（`ui.motion`・`ui.reel`・`ui.vibe`。T-402）と `src/ui/sound.js`（`ui.sound`・`ui.music`。T-402・T-403）。`src/ui/order.json` の `app.js` のすぐあとに `fx.js`・`sound.js` の順（画面のファイルより前）。どちらも2つ以上の画面が使う道具で、「`app.js` を変えてよい範囲」の 2 と同じ扱い。見た目のファイル（`src/styles/order.json`）は足していない（演出の見た目は各画面の CSS と `base.css` の `@media (prefers-reduced-motion: reduce)`）。M4 で `app.js` を変えたのは T-402（`ui.pace` が config の倍率を読む）、T-403（起動のときに `ui.store.applyPrefs()` で音と振動の設定を入れる）と T-408（`ui.act` の `gameOver` で前の最高記録を読む・`ui.recordNews`・`ui.app.record`。D-057 (5)）
        - **M3 ではファイルを足していない**（T-302〜T-307 は上のファイルの中で直した。M3 で `screens.css` に足した共通の見た目：続きの欄 `.resume`・`.resume-year`、「はじめから」の `.tt-restart`（`.armed`）、区切りの箱 `.phrase`、額の欄 `.pick-price`・`.pick-short`。2026-12-15 回182 に PM が足した）
        - `listScreens()` は企画書11節の**17画面**：`title`・`year`・`budget`・`plan`・`sponsor`・`train`・`stage`・`guest`・`offer`・`announce`・`news`・`cut`・`trouble`・`order`・`show`・`result`・`ending`（この順。4節の phase の表の全部と `title`）
- **縦に長い一覧の作り**（T-206 の `train` で決め、T-207 の `offer` が合わせた。回129・133 の dev-ui の報告から、2026-12-15 回149 に PM が写した。宿題 H-038 の (7)）：
    - 一覧は `.scroll.pick-list` の箱（`train` は `.tr-list`、`offer` は `.of-list`）に、view の並び（`train` は `singers`、`offer` は `offer.rows`）で全員を並べ、動くのはこの箱の中だけ。箱は `position: relative`（行の `offsetTop` を箱から数えるため）
    - 箱の外に置くもの：見出し（`ui.eventHead`）、その画面の大事な数（`train` は役の確率の目安と選んでいる歌手、`offer` はそろった数・直前の返事・`blockers`・おまかせ）、主ボタン。高さ560でも見える（自己テストで見る）
    - 行：押せる行は `button.pick` の形（`train` は `button.pick.tr-row[data-singer=id]`、`offer` は `actions()` にその歌手の `offer` があるときだけ `button.pick.of-row`）、押せない行は `div.…row.still`。名前は `data-name="clip"`
    - 行を押したときは、描き直さずに印（`.picked`・`aria-pressed`）だけを付け替えるか（`train`）、詳細に替えて戻るときに送り位置を戻す（`offer`）。どちらも箱の送り位置を保つ
    - 選んでいる歌手は画面の中だけの状態（ルールではない）。回したあとに並びが変わるので id で追い、見えていなければ箱の中を送る。新しいゲームでは捨てる（`ui.onNewGame`）
    - ほかの一覧（`year` の履歴、`cut` の削り方、`trouble` の候補、`order` の曲順、`show` の出来、`result` の記録）も、`.scroll` の箱だけを送る形（UC4）
- **数の見せ方**：`ui.fmt.money`（「8.0億円」）・`ui.fmt.delta`（「+1.0億円」「−1.0億円」「±0.0億円」）・`ui.fmt.rating`（「27.6%」）。丸めの桁は `config.money.decimals`・`config.rating.decimals`（7節「丸めて見せる桁は config に置く」）。**`ui.fmt.money` の負の数は「−」（U+2212）**（T-306。宿題 H-034 の (4)・H-037 の (1)。`ui.fmt.delta`・`ui.fmt.points` と同じ字。`toFixed` の頭の ASCII の「-」を置き換える。正の数と0は前と同じで、0 は「0.0億円」）。見張りは `tests/flow/ui-fmt.test.js`（回178 の qa。ASCII に戻すと落ちる）。注：`ui.fmt.money(-0.04)` は「−0.0億円」と出る（`toFixed` の丸め。エンジンの額は 0.1億円に丸めてあるので、いまは出会わない）。~~注（回127 の qa）：`ui.fmt.money` は負の数を ASCII の「-」で出し…~~（M2 の終わりまでの形）。**`ui.fmt.points`**（T-210。`screen-meeting.js` の `points` を移した）：視聴率の差「+1.0pt」「−1.0pt」「±0.0pt」（桁は `config.rating.decimals`。マイナスは「−」）。使う画面：`budget`・`result`
- **年の進行の自動の進み**（`src/ui/screen-year.js`）：1歩の待ちは `config.timing[view.period.key]` 秒（早送りのときは `FAST_FORWARD`＝3（T-402 から `config.timing.fastForward`）で割る。4.1節。T-209 から `ui.pace.wait`）。タイマーはいつも1つだけで、`leave()` でも止める。止める・早送りの状態（T-209 から `ui.pace`。`ui.yearRun.state()` でも読める）は画面を離れても残し、イベントの画面から `year` に戻ると同じ速さで続ける。「はじめる」で、進む・早送りなしに戻す（`ui.yearRun.reset(false)`）。`?screen=`・`?preset=` で開いたときは止めて開く（見本は開くたびに同じ見た目。下の段落）。T-210 から、年をまたいだ4月1日には引退・デビューの知らせ（`ui.newYearNotice`）を出す。**T-302 から、知らせのある4月1日は止めた状態で始め、「▶ 進める」で知らせを消して進む**（4.1節。知らせのない年は止めずに進む。`ui.yearRun.state().paused` が true＝自己テスト「年をまたいだ知らせが出ているあいだは止まっている」）。~~その年の最初の `advance` か、止める・進めるの操作で消す~~（T-210〜T-301 の形）。**T-406 から、自動の進みの `advance` でイベントが開いたら、その画面へ移る前にイベントの知らせを `eventFlash` 秒出す**（9節「演出・音・振動（M4）」の year の行。タイマーは進みの1歩と知らせで同じ1つ）
- **本番の自動の進み**（`src/ui/screen-show.js`。T-209。2026-12-15 回149 に PM が写した）：最初の1組までの待ちは `config.timing.showOpen` 秒、そのあとは1組ごとに `timing.perform` 秒で `perform`（`ui.findAction('perform')` を `ui.run`）を出す。待ちは `ui.pace.wait`（早送りなら 1/3）。**T-407 から、`perform` の待ちは `perform` を出した時刻から数える**（前は描いた時刻から。値は同じ 4.2秒。出来のリールはこの待ちの中）。止める・早送りは `year` と同じ `ui.pace` の状態。タイマーはいつも1つで、`leave()` で止める。全員が歌ったあと（`show.done`）は主ボタン「結果へ」（`proceed`）を出し、それまでは出さない。`?screen=`・`?preset=` で開いたときは `ui.pace.reset(true)` で止めて開く。グラフは SVG の折れ線を文字列で作る（外部の資源なし。名前空間の URL を成果物に入れないため）。画面だけの数（`CHART_TOP` 60・`CHART_LINES`・`CHART_W`・`CHART_H`・`MID_AFTER` 6・`PRESET_TRIES` 200・`STEP_CAP`）はファイルの先頭。**トリ・大トリの印は `view.show.toriIndex`・`ootoriIndex` で決める**（T-302。`toriOf` が view を読む。UI で位置を数えない＝UC2。宿題 H-039 の (1)。自己テスト「トリ・大トリの印のある行が view.show.toriIndex・ootoriIndex の行」）。~~並びの位置（最後の2組）で決めている~~（T-209〜T-301 の形）。1回の本番の秒数は 9.5節「秒数の数え方」

### ドパ歌の画面と見本（M4 の終わり。2026-12-15 回149 に PM が M2 の終わりの `listPresets()` と `tests/e2e/targets.json` に合わせ、回182 に M3 の3見本、2026-12-16 回221 に M4 の11見本を足した）

~~暫定。M2 の各タスクで PM が完了条件に写す~~（M2 の計画の版の見出し。回149 で、T-203〜T-210 の実装に合わせた表にした。前の表の中身は 91a9cfd の版の api.md）

「（なし）」は、見本を付けない `?screen=X` で開いたときの状態（定義の `open`。その画面のいちばんふつうの状態）。勝手に起きる画面（`guest`・`news`・`trouble`）と、決まった操作で着けない状態の画面（`cut`・`result`・`ending`）は、`open` もシードを順に試して作る（下の「T-206〜T-210 で決まった見本」）。

**一覧の数（M2 の終わり）**：`listScreens()` は17画面、`listPresets()` は27見本。「（なし）」の17と合わせて **44対象**で、`tests/e2e/targets.json`（回146 の e2e が手で合わせた）の44対象と、並び（画面ごとに、画面そのもの → 見本の順。`tests/e2e/support.mjs` の `toTargets`）まで同じ（回147 の qa が shot の一覧と diff し、回149 の PM が `listPresets()` と突き合わせた）。基準画像は、`SHORT_SCREENS`（14画面。下の段落）の36対象 × 5枚（4環境 ＋ 360×560）＝180枚と、`title`・`result`・`ending` の8対象 × 4枚＝32枚で、**合わせて212枚**。M2 の終わりにリポジトリにある基準画像は0枚（e2e が回せないセッションだったため。宿題 H-029）。

**一覧の数（M3 の終わり。2026-12-15 回182 に PM が直した）**：`title:resume`（T-304）・`plan:tight`・`result:penalty`（T-306）を足して、`listScreens()` は17画面のまま、`listPresets()` は **30見本**、「（なし）」17 と合わせて **47対象**（回181 の qa が `--eval` で取った一覧と `tests/e2e/targets.json` の47対象が1つずつ合うことを確かめた。回182 に PM が47対象を vm で作り、シードと年が下の表のとおりなことを確かめた）。`SHORT_SCREENS` は14画面のまま（`plan` はもう入っている）。基準画像は `plan:tight` 5枚（`SHORT_SCREENS` の画面）と `title:resume`・`result:penalty` 各4枚が増えて **225枚**（212 ＋ 13）。M3 の終わりにリポジトリにある基準画像は0枚（e2e が回せないセッションだった。宿題 H-029。D-050 (1)(2)）。M3 で見た目が変わった見本（基準画像を初めて作るときに中身を見る）：T-306 の `plan`・`plan:picked`・`stage`・`stage:poor`・`offer:over`・`news:scandal`・`cut`、T-307 の `announce`・`offer:sheet`・`offer:over`・`news`・`plan`・`plan:picked`・`plan:tight`・`trouble`・`trouble:nosub`（幅320 と `--name long` の見た目）

**一覧の数（M4 の終わり。2026-12-16 回221 に PM が直した）**：M4 の11見本（`budget:spinning`（T-402）、`title:sounds`・`title:howto`（T-403）、`train:spinning`・`offer:spinning`（T-404）、`news:searching`（T-405）、`year:flash`・`year:alarm`（T-406）、`show:grade`・`show:legend`（T-407）、`ending:record`（T-408））を足して、`listScreens()` は17画面のまま、`listPresets()` は **41見本**、「（なし）」17 と合わせて **58対象**。`SHORT_SCREENS` は**14画面のまま**（画面は増えず、見本を足しただけ）。回220 の qa が、shot の撮った一覧と `tests/e2e/targets.json` の58対象が並び（画面 → 見本）まで1つずつ合うことを確かめ、回221 に PM が58対象を vm で作り、M4 の11見本のシードと日付が下の「M4 で決まった見本」のとおりなことを確かめた。基準画像は、`SHORT_SCREENS` の画面の M4 の見本 8つ（`budget`・`train`・`offer`・`news`・`year` 2・`show` 2）× 5枚 ＝ 40 と、`title` の2つ・`ending` の1つ × 4枚 ＝ 12 が増えて **277枚**（225 ＋ 52。58対象 × 4環境 ＝ 232 と、`SHORT_SCREENS` の45対象 × 360×560 ＝ 45）。M4 の終わりにリポジトリにある基準画像は0枚（e2e が回せないセッションだった。宿題 H-029。D-056 (9)）。**M4 で見た目が変わった見本**（基準画像を初めて作るときに中身を見る。各タスクの dev-ui が `cmp` で一覧にした）：T-402 の `budget`（3つ）、T-403 の `title`（3つ）、T-404 の `train`（3つ）・`offer` の試聴のボタンが出るもの、T-405 の `news`（3つ）・`trouble`（2つ）・`announce`（幅320 の他局の反応の折れ）、T-406 の `year`（5つ。音の切りかえと履歴の箱の高さ）、T-407 の `show`（4つ。目標の線・急な話の印・出来の見せ方・勝ち組の発表）、T-408 の `result`（5つ）・`ending`（2つ）（評価の印）。`plan`・`sponsor`・`stage`・`guest`・`cut`・`order` は M4 で変わっていない

| 画面 | 見本（`listPresets()` の順。「（なし）」を含む） | 見ておくこと | タスク |
| --- | --- | --- | --- |
| `title` | （なし）、`returning`、`resume`、`sounds`、`howto` | 最高記録なし／最高記録あり／**続きがある（3年目の4月1日。最高記録もある。主ボタン「続きから」、その上に2回押しの「はじめから」）**（`resume` は T-304。D-004。8.1節）／**サウンドの試聴の面**（7ジャンル × 3曲のボタン。何も鳴っていない。主ボタン「もどる」）／**遊び方の面**（見出しと文の組が11。`.scroll` の箱。主ボタン「もどる」）（`sounds`・`howto` は T-403。新しい画面にせずタイトルの中の面。D-056 (3)） | T-203、`resume` は T-304、`sounds`・`howto` は T-403 |
| `year` | （なし）、`july`、`week`、`daily`、`flash`、`alarm`、`newyear` | 1年目の4月1日（予算未定、**履歴は0行**）／7月の途中（月ごと、履歴が流れて予算の増減がある、次の予定は夏の育成スピン）／12月上旬（週ごと、出場者が決まり勢いのある歌手が出る）／12月28日（日ごと、履歴がいちばん長い）／**予定のイベントの知らせ**（「予算会議」が `eventFlash` のあいだ出ている静止画）／**勝手に起きた降板の赤い知らせ**（`flash`・`alarm` は T-406）／2年目以降の4月1日で、引退とデビューの知らせが出ている（T-210。宿題 H-015 の (2)）。T-406 から、どの見本にも音の切りかえ（`.y-sound[data-sound]`） | T-203（`newyear` は T-210、`flash`・`alarm` は T-406） |
| `budget` | （なし）、`first`、`spinning`、`spun` | **2年目**の回す前（去年の結果と当たりやすさ）／1年目の回す前（去年の結果なし）／**予算のリールが回っている途中**（決まった字で止めた静止画。主ボタン「止める」）（`spinning` は T-402）／回したあと（大当たり） | T-205、`spinning` は T-402 |
| `plan` | （なし）、`picked`、`tight` | 選ぶ前（決めて先へが押せない理由が出る。「選んだあとの残り —」）／テーマと司会を選んだ（選んだあとの残り）／**残りが少なく、払えない司会がある（`canPick` false で「予算が足りない」。選んだあとの残り＝7節 (m2)）**（`tight` は T-306。宿題 H-034 の (1)(2)） | T-205、`tight` は T-306 |
| `sponsor` | （なし）、`two` | 選ぶ前／2社選んで、ほかが選べない | T-205 |
| `train` | （なし）、`spinning`、`spun`、`autumn` | 春の育成スピンの回す前（顔ぶれの全員の一覧、役の確率の目安＝U9。主ボタンは「回す」）／**育成スピンのリールが回っている途中**（選んだ歌手。主ボタン「止める」）（`spinning` は T-404）／大当たりでランクが上がった（変わった数値とランクの行。決めて先へが押せる）／秋の育成スピンの回す前（出場が決まった歌手と降板した歌手が一覧にいて、それと分かる。D-045） | T-206、`spinning` は T-404 |
| `stage` | （なし）、`poor` | 予算に余裕がある／予算が少なく、買えないものが多い | T-206 |
| `guest` | （なし） | 急な話（呼んだあとの残りが出る） | T-206 |
| `offer` | （なし）、`sheet`、`spinning`、`over`、`full` | 9月の打診の始め（誰も決まっていない）／ギャラの提示と断られる理由がいちばん多い1人の詳細／**打診の返事のリールが回っている途中**（打診した歌手と提示。主ボタン「止める」）（`spinning` は T-404）／予算を超える提示の注意が出ている／12組そろった（決めて先へが押せる） | T-207、`spinning` は T-404 |
| `announce` | （なし） | 12組の組み分けと注目度、初出場、見込み、他局の反応 | T-207 |
| `news` | （なし）、`scandal`、`searching`、`found` | 好調（予算が増える）／不祥事（代わり探しの前。残りが0を割る注意）／**代わりのスポンサー探しのリールが回っている途中**（押す前の残り。主ボタン「止める」）（`searching` は T-405）／代わりが見つかった | T-208、`searching` は T-405 |
| `cut` | （なし）、`done` | 削り方がいちばん多い（司会・歌手・演出・中継・使い回し）／0以上に戻った（決めて先へが押せる） | T-208 |
| `trouble` | （なし）、`nosub` | 降板の知らせと代役の候補／代役の候補がいない（詰めるだけ） | T-208 |
| `order` | （なし）、`after-dropout` | 最初の曲順（12組）／降板で11組になり、急な話の時刻が出ている | T-209 |
| `show` | （なし）、`mid`、`ootori`、`done`、`grade`、`legend` | 放送開始の前／6組目のあと（グラフの途中）／大トリの直前で接戦／全員のあと（結果へ進む。T-407 から勝ち組の発表）／**1組の出来のリールが回っている途中**（グラフと得点はその組の前まで）／**伝説の名演が出た直後**（金の光と「★ 伝説の名演 ★」の静止画）（`grade`・`legend` は T-407。T-407 から、どの見本にもグラフの目標の線、急な話を呼んだ年は急な話の印） | T-209、`grade`・`legend` は T-407 |
| `result` | （なし）、`warned`、`fired`、`retire`、`penalty` | 続投／目標に届かず（あと1年）／更迭／勇退を選べる（記録の文字がいちばん多い。「勇退する」は2回押し）／**スポンサーの条件を落とし、翌年の差し引き（`nextBudgetPenalty`）が0でない**（`penalty` は T-306。宿題 H-040 の (4)。スポンサーの条件と差し引きは記録の `.rs-detail` の下のほうにあり、初めの見た目には写らない。自己テストが view と同じことを見る＝D-054 (1)） | T-210、`penalty` は T-306 |
| `ending` | （なし）、`retired`、`record` | 更迭で終わり／長く続けて勇退／**最高記録を更新した終わり**（「最高記録を更新」の印と前の最高記録。8.2節）（`record` は T-408） | T-210、`record` は T-408 |

M2 の計画の表（91a9cfd の版）から変わったところ：`year` の（なし）の履歴は「1行」ではなく0行（下の「T-203 で決まった見本」）、`budget` に `first` を足して（なし）を2年目にした（T-205）、`year:july` の次の予定は夏の育成スピン、`year:newyear` を足した（T-210）、`train:autumn` は降板した歌手の印も見える（T-206）。M2 の計画の `docs/backlog.md`「画面と見本」の表と同じ44対象（M2 の計画の本文の「50見本」は数え違いで、44対象が正）。

**見本の作り方の決まり**（UC5。T-203〜T-210 で決まった形。2026-12-15 回149 に PM が各タスクの報告と `src/ui/screen-*.js` から写した。宿題 H-038 の (5)(6)）：

- シードは、`?seed=` がなければ `Dopa.ui.DEFAULT_SEED`（1）、あれば その数から。下の表のシードは、どれも `?seed=` なしのとき
- 状態は決まったシードと決まった操作で作る：`year` は `advance`、その画面の操作（`actions()` のオブジェクト）、ほかのイベントは `ui.drive` の `Dopa.sim.decide(state, 'balanced')`（9.5節）。**`popular` の AI も使ってよい**（T-208 の `cut`：`balanced` は急な話を呼ばないので、中継の削り方が出ない）。決まった操作を足すときは `ui.drive` の `pick`（T-210）か、画面のファイルの中の進め方（`driveWith`・`drivePolicy`）
- 決まった操作で作れない状態は、決まった範囲のシードを順に試して、着いた最初のシードを使う（`ui.findSeed` か同じ形のループ）。範囲は画面だけの定数で、`PRESET_TRIES` 200（`train`・`stage`・`guest`・`offer`・`news`・`cut`・`trouble`・`order`・`show`・`result`（`penalty` を含む）・`ending`・`year:newyear`、T-304 から `title:resume`）、`JACKPOT_TRIES` 200（`budget:spun`）、`TIGHT_TRIES` 200（`plan:tight`。T-306）、`year:july` 200・`year:week` 50・`year:daily` 50。ほかの画面だけの数：`RESUME_YEAR` 3（`title:resume` の続きの年）、`TIGHT_SKIP` 1（`plan:tight` の決まった操作でスポンサー営業の先頭から飛ばす数）。勝手に起きるものを探す見本は**1年目に限る**（2年目に入ったら次のシード）
- **エンジンの乱数の引く順や規則が変わると、着くシードと中身が変わる**（e2e の基準画像も変わる）。そのときは画面のタスクの報告に書き、PM がここを直す
- 見本は開くたびに同じ見た目（下の段落）。年の進行と本番の自動の進みは止めて開く（`ui.yearRun.reset(true)`・`ui.pace.reset(true)`）。画面の中だけの選択（一覧で選んでいる歌手、開いた詳細と提示、送り位置）も、見本の作り方の中で決める
- T-210 の見本は `?name=long` でも同じシードで作れた（回145 の報告）。ほかの見本の `?name=long` の撮り方は各タスクの qa が見た（基準画像にはしない）

**T-203 で決まった見本（2026-12-14 回121 に PM が足した。回117 の dev-ui の報告と `src/ui/screen-title.js`・`screen-year.js` から。シードは `?seed=` なしのとき＝`Dopa.ui.DEFAULT_SEED` の 1 から探す）**：

| 見本 | 中身 |
| --- | --- |
| `title` | 最高記録なし |
| `title:returning` | seed 1 を `ending` まで進めた state の `Dopa.save.toBest`（在任2年、最高視聴率 27.6%） |
| `year` | seed 1 の1年目の4月1日。予算は未定。**履歴は0行**（`create` のすぐあとの `view.feed` は空。画面は「まだ履歴はありません」。上の表の「履歴は1行」は、実装と回119 の qa の合格のとおり0行と読む） |
| `year:july` | **seed 80 の 7月21日**。条件は「1年目の `year` で 7月17日〜7月23日、予算の増減がある（`budget.lastDelta` が null でない）、次の予定が夏の育成スピン（`next.key` が `trainSummer`）」で、seed 1 から順に 200個まで試して最初に着いたもの。月ごとの1歩は月の終わりまで進む（4.2節）ので、**7月の途中の `year` は、その日に勝手に起きるもの（4.3節）が開いたシードでしか作れない**。だから seed 1 では作れず、seed 80 になった。エンジンの乱数の引く順が変わると、着くシードと日付が変わる（そのときは画面のタスクの報告に書く） |
| `year:week` | seed 1 の 12月4日（週ごと） |
| `year:daily` | seed 1 の 12月28日（日ごと） |

**T-205 で決まった見本（2026-12-15 回128-1 に PM が足した。回125 の dev-ui の報告、回127 の qa の記録と `src/ui/screen-meeting.js` から。どれも `?seed=` なし＝`DEFAULT_SEED` の 1 から）**：

| 見本 | 中身 |
| --- | --- |
| `budget` | seed 1 の**2年目**の予算会議の回す前（`open`。去年の結果がある：27.6%・他局トップとの差 +1.0pt・最終評価 D、当たりやすさ「当たりにくい」）。上の表の「回す前（去年の結果と当たりやすさ）」を、去年の結果が出る2年目で作った |
| `budget:first` | seed 1 の1年目の予算会議の回す前（去年の結果なし＝「はじめての年」、当たりやすさ「ふつう」）。T-205 で足した見本（上の表にない） |
| `budget:spun` | 1年目の予算会議で `spinBudget` を出して大当たり（`budgetMeeting.jackpot`）になる最初のシードを、seed から順に200個まで試したもの（`JACKPOT_TRIES`。画面だけの数）。**seed 3**（8.0億円の大当たり）。エンジンの乱数の引く順が変わると、着くシードが変わる（そのときは画面のタスクの報告に書く） |
| `plan` | seed 1 の1年目の企画会議の選ぶ前（`open`。押せない理由「テーマを選んでいない・司会を選んでいない」が出て、決めて先へは押せない） |
| `plan:picked` | seed 1 の1年目の企画会議で `actions()[0]` を2回出した（テーマ「涙と感動の名曲」→ 司会「大物司会者 天野まさる」。決めて先へが押せる）。注：残りが 7.0億円で全員払えるので、押せない司会（`canPick` が false）は見本にない（宿題 H-034 の (1)） |
| `sponsor` | seed 1 の1年目のスポンサー営業の選ぶ前（`open`。4社、0／2社） |
| `sponsor:two` | seed 1 の1年目で、`actions()` の `toggleSponsor` のはじめの2社（`s1`・`s2`）を選んだ（ほかの2社は押せない。協賛の合計 +10.0億円） |

**T-206〜T-210 で決まった見本**（2026-12-15 回149 に PM が足した。回129・133・137・141・145 の dev-ui の報告と、回131〜147 の qa の記録、`src/ui/screen-prep.js`・`screen-cast.js`・`screen-incident.js`・`screen-show.js`・`screen-result.js`・`screen-year.js` から。どれも `?seed=` なし＝`DEFAULT_SEED` の 1 から。回149 で PM が44対象を vm で作り、シードと日付と残りが下のとおりなことを確かめた）：

| 見本 | 作り方 | 中身 |
| --- | --- | --- |
| `train` | seed 1 の1年目の春の育成スピンの回す前（`open`） | 5月26日。初めに選んでいるのは `actions()[0]`＝人気がいちばん高い歌手（花綴つむぎ） |
| `train:spun` | 1年目の春の育成スピンで大当たりになる最初のシードで、`actions()` の並びの歌手を順に試し、ランクが上がる最初の歌手で回す（役は歌手によらないので、先頭の歌手で大当たりでないシードは飛ばす） | **seed 8**。sg2「錦川 菊乃」：人気 81→94（A→S）、勢い 34→38（F→E） |
| `train:autumn` | 10月5日より前に降板した歌手がいる最初のシードの、秋の育成スピンの回す前。一覧でその歌手（並びで最初の降板した歌手）を選んでおき、見える位置まで送る（降板した歌手も選べる。D-045） | **seed 7**、10月5日。390×844 では「出場」と「降板」の印の両方、360×560・320×568 では「降板」の行だけが見える |
| `stage` | seed 1 の1年目の演出の発注（`open`） | 10月18日。残り 7.0億円で4つとも選べる |
| `stage:poor` | 押せない演出が `POOR_OFF_MIN`（3）個以上の最初のシード | **seed 6**。残り 1.0億円で4つとも押せない |
| `guest` | 1年目に急な話が開く最初のシード（見本なしの `open`。見本はない） | **seed 2**、10月28日。出演料 1.5億円、出る時刻 21:30、呼んだあとの残り 0.2億円（seed 1 では開かない）。主ボタン（いちばん下）は「見送る」（`passGuest`＝`actions()[0]`。V1） |
| `offer` | seed 1 の1年目の打診の始め（`open`） | 9月5日。0／12組、残り 14.0億円 |
| `offer:sheet` | 相場どおり（`standard`）で人気の高い順に打診していき、頼める歌手の理由の数（提示3つの合計）が最初にいちばん多くなった state で、その歌手の詳細を開く。提示はその歌手の理由がいちばん多い提示 | **seed 1**、1人決まったあと（残り 13.0億円）。sg17「綿雲しずく」、提示「相場より安く」（`low`）、理由3行、断られる確率 50% |
| `offer:over` | シードを順に試し、上乗せ（`high`）で人気の高い順に打診していって、頼める歌手に `over` の提示が出た最初の state で、その歌手の詳細を開く（提示は、相場どおりが超えるなら相場どおり） | **seed 6**（9人決まり、残り 0.0億円）。sg14「北風 千鶴」、相場どおりで承諾したときの残り −0.4億円の注意 |
| `offer:full` | seed 1 で `autoOffer` を1回 | 12／12組、残り 9.7億円、決めて先へが押せる |
| `announce` | seed 1 の1年目の出場歌手の発表（`open`） | 11月20日。朱6・銀6、注目度 46、初出場1組、見込み「五分五分」 |
| `news` | 1年目に好調のニュースが開く最初のシード（`open`） | **seed 1**、12月30日。残り 2.7 → 先へ進んだあとの残り 5.2（+2.5億円） |
| `news:scandal` | 1年目の不祥事で、探す前・`toCut` かつ `canSearch` の最初のシード | **seed 10**、10月10日。残り 5.7、−6.0億円 → −0.3（ケチ進行に入る注意） |
| `news:found` | 1年目の不祥事で `searchSponsor` を出すと見つかる最初のシード（探したあと） | **seed 11**、7月6日。代わり +1.0億円、先へ進んだあとの残り 9.0 |
| `cut` | **人気の上から取る AI**（`Dopa.sim.decide(state, 'popular')`。`CUT_POLICY`）で進め、1年目に削り方の種類が `CUT_KINDS_MIN`（5：司会・歌手・演出・中継・使い回し）そろう最初のシード（`open`） | **seed 13**、12月15日。削り方10行、残り −4.1億円（足りない 4.1億円） |
| `cut:done` | `cut` の状態から `actions()[0]`（失うものがいちばん小さい削り方）を、決めて先へが押せるまで出し続ける | seed 13。6回削って残り 0.5億円。削り方の一覧は空 |
| `trouble` | 1年目に降板が起き、代役の候補がいる最初のシード（`open`） | **seed 5**、10月14日。sg4・喉の不調、組は発表の前、候補3人、詰めると11組 |
| `trouble:nosub` | 打診で「相場より安く」を断られる確率のいちばん高い歌手に出し続け（断った歌手で顔ぶれを埋める決まった操作）、そのあと `balanced` で進めて、1年目に候補なしの降板が起きる最初のシード | **seed 1**、9月8日。sg10、候補0人 |
| `order` | seed 1 の1年目の曲順の発表（`open`） | 12月24日。12組、見込み「厳しい」、急な話なし |
| `order:after-dropout` | 降板の知らせでは `shrink`、急な話では `inviteGuest`、ほかは `balanced` で進め（`driveWith`）、1年目の曲順の発表で組数が `config.cast.perTeam` × 2 − 1 で `guestAt` がある最初のシード | **seed 5**。11組、急な話 21:30、見込み「届きそう」、残り 1.1億円 |
| `show` | seed 1 の本番の始まる前（index 0。`open`） | 視聴率 17.1% |
| `show:mid` | seed 1 で `perform` を `MID_AFTER`（6）回 | 6／12、朱8−銀8、28.3% |
| `show:ootori` | 1年目の本番で、トリまで歌ったときの組の得点の差が `config.show.close.range`（いま 8）以内の最初のシード | **seed 1**。11／12、朱17−銀14、34.5% |
| `show:done` | seed 1 で全員が歌ったあと | 朱17−銀16、33.0% |
| `result` | 続投（`verdict` が `continue`）の結果に着く最初のシード（`open`） | **seed 3**、1年目 |
| `result:warned` | 目標に届かずの最初のシード | seed 1、1年目。27.6%、D、あと1年 |
| `result:fired` | 更迭の最初のシード | seed 1、2年目。26.7%、D、ケチ進行あり |
| `result:retire` | `canRetire` の最初のシード | **seed 5**、4年目。34.2%、S |
| `ending` | 更迭で終わる最初のシード（`open`） | seed 1。在任2年、最高 27.6% |
| `ending:retired` | 勇退を選べる年に `retire` を選ぶ決まった操作（`ui.drive` の `pick`）で、勇退で終わった最初のシード | **seed 5**。在任4年、34.2% |
| `year:newyear` | シードを順に試し、結果の画面で `nextYear` を出したとき、引退（`yearStarted.farewell`）とデビュー（`debuted`）の両方が起きた最初の年（ほかは見本の決まった進め方） | **seed 3**、3年目の4月1日。引退3人・デビュー2人 |

**M3 で決まった見本**（2026-12-15 回182 に PM が足した。回165・172 の dev-ui の報告、回167・174 の qa の記録、`src/ui/screen-title.js`・`screen-meeting.js`・`screen-result.js` から。どれも `?seed=` なし＝`DEFAULT_SEED` の 1 から。回182 で PM が vm で作り、シードと年と数が下のとおりなことを確かめた）：

| 見本 | 作り方 | 中身 |
| --- | --- | --- |
| `title:resume` | seed から順に `PRESET_TRIES` 個、見本の決まった進め方で `RESUME_YEAR`（3）年目の年の始め（`toRun` が null でない）に着く最初のシードで、その state を `toRun` → `resume` した続きを出す。同じプレイを ending まで進めた `toBest` を最高記録に出す（最高記録の欄も出る＝いちばん文字が多い）。本物の保存は読まない | **seed 3**。続き「3年目の4月から」、最高記録 在任5年・35.4%。いちばん下が主ボタン「続きから」、その上が「はじめから」（赤い枠と字） |
| `plan:tight` | seed から順に `TIGHT_TRIES` 個、決まった操作 `tightPick`（スポンサー営業では `view.sponsor.options` の並びの先頭 `TIGHT_SKIP`（1）社を飛ばし、選べるものを順に上限まで選んで進む。ほかの phase は `ui.drive` の既定）で進め、払えない司会（`canPick` false）がある企画会議に着いた最初のシード。着いたら、はじめのテーマと、はじめの選べる司会を選ぶ。`balanced` の進め方だけでは seed 1〜300 で払えない司会が出なかった（回172）ので、スポンサーの条件を落として翌年の予算を減らす形にした | **seed 31 の4年目**、5月12日。残り 1.0億円で、大物司会（2.0億円）が払えない（「予算が足りない」）。人気アナを選んで、選んだあとの残り 0.2億円。**config のスポンサーの並びに依存する**（config を変える M4 のタスクの qa は、見本が空振りしていない＝自己テスト「見本 tight では1人以上」が合格のままなことを見る） |
| `result:penalty` | `resultWhere`（`PRESET_TRIES`）で、`nextBudgetPenalty` > 0 かつ `sponsorChecks` に未達がある結果に着いた最初のシード | **seed 7 の5年目**。目標に届かず（あと1年）、20.3%。こがね食品の条件が未達、翌年の差し引き 1.5億円 |

**M4 で決まった見本**（2026-12-16 回221 に PM が足した。回188〜212 の dev-ui の報告、回190〜214 の qa の記録、`src/ui/screen-*.js` から。どれも `?seed=` なし＝`DEFAULT_SEED` の 1 から。回221 で PM が vm で作り、シードと日付と中身が下のとおりなことを確かめた。演出の途中の見本は**決まった字で止めた静止画**（`ui.reel.freeze`。タイマーを動かさない。止めた字は画面だけの数で、エンジンの結果とは別。FX6。回220 の qa が、動きを減らす設定と `--motion normal` で画像が1枚も違わないことを `cmp` で確かめた）。見本では音を求めず振動させない（`ui.sound.log`・`ui.vibe.log` に行がない。FX7・EV10）：

| 見本 | 作り方 | 中身 |
| --- | --- | --- |
| `budget:spinning` | `budget:first` と同じ1年目の予算会議で `spinBudget` を出した直後（リールは止めた静止画） | seed 1、4月3日。エンジンの額は 7.0億円（大当たりでない）。止めた字は「6」「2」（`screen-meeting.js` の `BUDGET_FREEZE`）。主ボタン「止める」 |
| `title:sounds` | `title:returning` と同じ作り方（`withBest`：決まったシードで ending まで進めた `toBest` を最高記録に出し、続きはなし）で、面を `sounds` にする | 最高記録あり。7ジャンル × 3曲のボタン（`.tt-tune[data-genre][data-tune]`）。何も鳴っていない（「再生中」の印なし）。主ボタン「もどる」 |
| `title:howto` | 同じ作り方で、面を `howto` にする | 遊び方の面のいちばん上（見出しと文の組が11：ゴール・1年の流れ・スロット・歌手を育てる・打診と出場者・2つの組と接戦・ケチ進行・勝手に起きること・本番と結果・終わり方・ボタン。数値を書かない）。主ボタン「もどる」 |
| `train:spinning` | `train`（なし）と同じ歌手（`actions()[0]`）で `spinTrain` を出した直後。一覧は押す前の view | seed 1、5月26日。花綴つむぎ（エンジンの役は当たり・ランクが上がる）。止めた字は「当たり」（`config.train.outcomes` の2番目のラベル。`screen-prep.js` の `TRAIN_FREEZE` 1）。主ボタン「止める」 |
| `offer:spinning` | `offer:sheet` と同じ歌手・提示で `offer` を出した直後 | seed 1、9月5日。sg17「綿雲しずく」、提示「相場より安く」（エンジンの返事は保留）。止めた字は「保留」（`config.offer.answers` の2番目のラベル。`screen-cast.js` の `OFFER_FREEZE` 1）。主ボタン「止める」 |
| `news:searching` | `news:scandal` と同じシードで `searchSponsor` を出した直後 | **seed 10**、10月10日。エンジンの結果は「見つからない」。止めた字は「？」（`screen-incident.js` の `SEARCH_FREEZE`）。残りは押す前の 5.7億円。主ボタン「止める」。見つかる側の見本はない（宿題 H-050 (2)。M5 で決める） |
| `year:flash` | seed 1 の1年目を `advance` で進め、予定のイベント「予算会議」が開いた直後の知らせ（止めた静止画） | seed 1、4月3日（day 2）。`data-flash="event"`・`data-flash-key="budget"`・`data-mode="frozen"` |
| `year:alarm` | シードを順に試し（`PRESET_TRIES`）、1年目に降板が起き代役の候補がいる最初のシードの、降板の赤い知らせ（止めた静止画） | **seed 5**、10月14日（day 196）。sg4・喉の不調。見本 `trouble` と同じシード・同じ state。`data-flash="alarm"` |
| `show:grade` | `show:mid` と同じ seed 1 で、次の1組（7組目）の `perform` を出した直後の出来のリール（止めた静止画。グラフと得点はその組の前まで） | seed 1。7組目 sg11「雪代 辰也」（エンジンの出来は失敗）。止めた字は「好演」（`screen-show.js` の `GRADE_FREEZE`） |
| `show:legend` | シードを順に試し（`PRESET_TRIES`）、1年目の本番で出来が伝説の名演（`config.producer.legendGrade`）の組が出た最初のシードの、その組が歌った直後 | **seed 4**。7組目 sg9「夕凪 源次」が伝説の名演 +12（朱13−銀20、40.9%） |
| `ending:record` | `ending`（なし）と同じ更迭の終わり（seed から順に試して更迭で終わる最初のシード）に、見本の中で決めた前の最高記録 `RECORD_PRESET_PREV`（`{ years: 1, bestRating: 20, rivalWins: 0, legendCount: 0 }` ＋ その state の `mode`）を渡す。両方が更新でなければ作らない | seed 1。在任2年・最高 27.6%（前の最高記録 1年・20.0%）。「最高記録を更新」の印、在任年数と最高視聴率の両方に「更新」の札 |

見本にない状態（M4 の終わり。2026-12-16 回221 に PM が足した）：急な話の印（`.sh-guest`）が出る `show` の見本（PO の判断で M5 で足す。D-057 (2)。いまは `docs/qa/fx-check.tpl.js` の showguest が守る）。代わり探しで「見つかった」側の回っている途中（宿題 H-050 (2)）。打診の返事が止まった直後の箱 `.of-last-reel`（見本には出ない）。好調のニュース・急な話・育成スピンの知らせ（自己テストの知らせの名前の確かめは `flash`・`alarm` の2つだけで、ほかは fx-check が見る。宿題 H-051 (7)）。結果の評価の印と数え上げの動きの途中、終わりのカードが出る動き（どれも主ボタンを止めない飾り）。

見本にない状態（M3 の終わり。2026-12-15 回182 に PM が直した）：「はじめから」を1回押したあと（armed）の `title`（D-053 (2)。device-check #26）。`announce` で行を押して入れ替えに選んだあとの案内と「▼ 下に続く」の札（幅320の初めの状態では札が出る＝T-307。自己テスト「「下に続く」の札は、組の箱の下に隠れた行があるときだけ見える」）。~~`result` の翌年の差し引きが0でない年、スポンサーの条件に届かなかった年~~ は `result:penalty`、~~`plan` の押せない司会~~ は `plan:tight` で見本になった（T-306）。~~`guest` の `canInvite` が false~~ の分岐は、エンジンがその状態で急な話を開かないので T-306 で消した（宿題 H-035 の (1)）。

（M2 の終わりの記録）見本にない状態（回147 の qa が式で確かめた。見本を足すかは M3 の計画で決める＝宿題 H-040 の (4)）：`result` の翌年の差し引きが0でない年、スポンサーの条件に届かなかった年。`guest` の `canInvite` が false（エンジンがその状態で急な話を開かない＝宿題 H-035 の (1)）。`plan` の押せない司会（宿題 H-034 の (1)）。

プレイ中の画面（`title`・`result`・`ending` 以外）は、高さ560でも1画面に収める（`tests/e2e/support.mjs` の `SHORT_SCREENS` に足す。足すのはテストエージェント）。~~歌手の一覧のように縦に長くなる画面（`offer`、T-153 からは `train` も）の扱い（一覧の枠の中だけを縦に送るか）は、M2 のそのタスクで PM が完了条件に書く（暫定。`offer` と `train` は同じ決め方にそろえる）~~ → M2 の計画で「一覧の箱（`.scroll`）だけを縦に送る」と決め（`docs/backlog.md` の M2 の「PM が決めたこと」と UC4）、`train`（T-206）で作り `offer`（T-207）が合わせた（上の「縦に長い一覧の作り」）。**M2 の終わりの `SHORT_SCREENS` は14画面**：`year`・`budget`・`plan`・`sponsor`・`train`・`stage`・`guest`・`offer`・`announce`・`news`・`cut`・`trouble`・`order`・`show`（`result`・`ending` は `.scroll` の箱で各環境の1画面に収め、`SHORT_SCREENS` には入れない。T-210 の完了条件7）。

### 演出・音・振動（M4。2026-12-15 M4 の計画で PM が案を書き、T-402〜T-408 で作った。回221 に PM が実装（`src/ui/fx.js`・`sound.js`・`storage.js`・`app.js`・`screen-*.js`）と回188〜212 の dev-ui の報告、回190〜220 の qa の記録、宿題 H-047 (1)・H-048 (3)・H-049 (8)・H-050 (7)・H-051 (8)・H-052 (11)・H-053 (8) に合わせて案の印を外した）

**UI の中の約束**（上の「画面の作りの形」と同じ扱い）。dev-ui が名前・引数を変えたら報告の「api.md に足してほしいもの」に書く。ただし次は qa の式（`docs/qa/fx-check.tpl.js`・`save-check.tpl.js`・`min-play.tpl.js`）と e2e のテスト（宿題 H-029）が頼るので、**変えるときは PM に上げる**：`ui.motion.live`・`ui.motion.log`・`ui.sound.log`・`ui.vibe.log`・`ui.sound.created`、目印 `data-reel`・`data-fx`・`data-sound`・`data-vibe`、下の表の演出の名前。置き場所：`src/ui/fx.js`（`ui.motion`・`ui.reel`・`ui.vibe`）と `src/ui/sound.js`（`ui.sound`・`ui.music`）。`src/ui/order.json` の `app.js` のすぐあと。

**決まり（M4 のどの演出にも。`docs/backlog.md` の M4 の共通の完了条件 FX1〜FX9 が同じことを言う）**

- **演出は結果を変えない**：操作は押した瞬間に今までどおり `ui.act` で1回だけエンジンに出す。演出は、その結果（イベント）を**見せるのを遅らせるだけ**。リールの止まる字は、エンジンのイベント・view の値を画面が渡す（回っている途中の字も決まった順。乱数を使わない）。演出を飛ばしても、動きを減らしても、早送りでも、state と view は同じ。画面を離れる（`leave()`）と、演出のタイマーと鳴っている音を止める（タイマーは画面ごとにいつも1つずつ）。止まった直後の描き直しでは音を止めない（止まった音と結果の音が切れないように）
- **主ボタンを止める演出**（リールが止まるまで、イベントの知らせ、本番の出来のリール。下の表の7つ）の長さは `config.timing` のキーから `ui.motion.ms` で取る（9.5節。I5 の式と同じ秒数）。**止めない飾り**（大当たりの光、ランクが上がる光、拍手、グラフの線の伸び、評価の印、数の数え上げ、終わりのカードが出る動き）は画面だけの数（UC6。CSS か名前付きの定数）で、主ボタンを止めず、`ui.motion.log` に入らない
- **タップを増やさない**（4.1節の M4 の注）：リールは自分で止まる。回っているあいだの主ボタンは「止める」（押すとその場で止まり結果が出る。進まない）。止まったら主ボタンは今までの「決めて先へ」などに戻る。**例外**：本番の最後の組のリールのあいだは「結果へ」（D-057 (1)）
- **見本は静止画**（UC5）：演出の途中の見本（`budget:spinning` など）は、決まった字のリールを止めて描く（`ui.reel.freeze`）。タイマー・`setInterval`・終わらないアニメーションを動かさない。`ui.still`（`?screen=`・`?preset=` で開いた）のあいだは、操作のあとの演出も動かさない（`ui.motion.active()` が false）。ただし `ui.motion.live(true)` を呼んだあとは動かす（qa の式と e2e のテストのため。ゲームは呼ばない）
- **見本・自己テスト・起動の直後には、音を出さず、振動させない**：`AudioContext` は、ユーザーの最初のタップ（文書の `pointerdown`・`click` を capture で受け、`navigator.userActivation.hasBeenActive` が true のとき。それがない端末ではタップの処理の中）でだけ作る（`ui.sound.unlock`）。`ui.still` のあいだと `?selftest` では作らない。`navigator.vibrate` は、ある端末で、タップのあと（`hasBeenActive`。ないときは `ui.sound.tapped()`）で、振動の設定がオンのときだけ呼ぶ。console に警告・エラーを出さない（e2e は console.error を落とす。`tests/e2e/support.mjs` の `guard` は userActivation を「操作なし」に固める）。画面を裏に回したら（`visibilitychange` で hidden）鳴っている音と曲を止め、`AudioContext` を止める
- **鳴らさない理由**（`ui.sound.log`・`ui.vibe.log` の `why`）：重なったときは **off → unsupported → still → locked** の順で1つだけ記録する。`off` は設定がオフ、`unsupported` は Web Audio・`navigator.vibrate` がない（iPhone の Safari は振動が `unsupported`）、`still` は `ui.still` か `?selftest`、`locked` はまだタップがない
- **外部の資源を使わない**：音はファイルを持たず、Web Audio の発振器・雑音・フィルタでその場で作る。`<audio>`・`data:` の音・`new Audio(`・外部の URL を使わない（`tools/check.mjs` が `http://`・`https://` を見る。回220 の qa が dist に3つとも0件を確かめた）。実在の曲を使わない（企画書3節）。曲は音階・テンポ・リズムの型から決まった手順で組む。端末の乱数（`Math.random`）を使わない（雑音のバッファと曲は決まった自前の乱数 mulberry32。D-056）
- **動きを減らす設定**（`prefers-reduced-motion: reduce`。企画書11節「演出を短くする」。D-056 (4)）：`config.timing.effectKeys` の秒数に `timing.reducedMotion`（0.25）を掛ける（`ui.motion.ms` がする）。リールの字は回さず（「？」などのまま）、揺れ・点滅・光・画面の揺れ・ずっと動く飾りを出さない（CSS は `src/styles/base.css` の `@media (prefers-reduced-motion: reduce)` が動きの長さを 0.001ms にし、JS で動かすもの（光の class、数え上げ）は `ui.motion.reduced()` を見る）。回220 の qa は、40ms ごとの `document.getAnimations()` の標本で、reduce では @keyframes が走った標本が0、normal では走ることを確かめた。自動の進みの1歩、本番の `showOpen`・`perform`、`result` の秒数は変えない（進みの速さは早送りで変える）。音と振動は動きではないので、設定どおりに鳴らす
- **早送り**（`ui.pace.fast()`）：主ボタンを止める演出の秒数も `timing.fastForward` で割る（`ui.motion.ms` がする。動きを減らす設定と重なれば両方かける）。出ている演出の長さは、切りかえた時点では変えない（次の演出から効く。year の知らせと本番の待ちは「残り」を持ち越す）。本番の曲は、その組の待ち（早送りなら 1/3）のあいだだけ鳴らす

**演出と音・振動の表（FX8。2026-12-16 回221 に PM が T-402〜T-408 の報告から写した。回220 の qa が `docs/qa/fx-check.tpl.js` の全節37回（既定と `--motion normal`）で、この表のとおりに求めていることを確かめた。聞こえ方・振動の強さは実機。device-check）**

主ボタンを止める演出（`ui.motion.log` の `name` と画面の根 `.screen` の `data-fx`。`ms` の値は `--motion normal` ／動きを減らす設定。早送りはさらに ÷3）：

| 演出の名前 | 秒数のキー | `ms` | どの操作で | 求める音（`ui.sound.log` の順） | 求める振動 | タスク |
| --- | --- | --- | --- | --- | --- | --- |
| `reel:budget` | `budgetSpin`（リール2本。2本目は `reelStagger` 遅れて止まる） | 1000／250 | 予算会議の「回す」 | `tick`（回り始めに1回。長さは回る長さ）→ `stop`（1本止まるごとに1回。2本で2回）→ 大当たりなら `jackpot` | 大当たりなら `jackpot` | T-402 |
| `reel:train` | `trainSpin`（リール1本） | 1000／250 | 育成スピンの「回す」 | `tick` → `stop` → 大当たり `jackpot`／当たり・小当たり `win`／はずれ `miss` | 大当たりなら `jackpot`、ランクが上がったら（`view.train.result.rankUp`）`rank`（両方なら jackpot → rank） | T-404 |
| `reel:offer` | `offerSpin`（リール1本） | 700／175 | 打診の詳細の「この条件で打診する」。**おまかせ（`autoOffer`）もリールは1回だけ**で、止まる字と音は最後の `offered` の返事（D-056 (6)） | `tick` → `stop` → 承諾 `win`／保留 `stop`／お断り `miss` | なし | T-404 |
| `reel:search` | `searchSpin`（リール1本） | 800／200 | news の「代わりのスポンサーを探す」 | `tick` → `stop` → 見つかった `win`／見つからない `miss` | なし | T-405 |
| `flash:event` | `eventFlash` | 1000／250 | 年の進行の自動の `advance` で予定のイベント（予算会議〜大晦日 本番の11個）・好調のニュース・急な話が開いた | `event` | なし | T-406 |
| `flash:alarm` | `eventFlash` | 1000／250 | 年の進行の自動の `advance` で降板（`trouble`）・不祥事のニュース（news の scandal）が開いた（赤い知らせ） | `alarm` | `alarm` | T-406 |
| `reel:grade` | `gradeSpin`（`perform` の待ちの中） | 1200／300 | 本番の自動の `perform`（1組ごと） | 曲 `music:<genre>:<tune>`（`perform` を出したとき。`seconds` はその組の待ち＝`ui.pace.wait('perform')`）→ `tick` → `stop`（リールが止まる）→ 出来の音：失敗 `miss`／普通 `stop`／好演 `win`／名演 `cheer`／伝説の名演 `jackpot`。最後の組のリールが止まったあと `fanfare`（勝ち組の発表） | 伝説の名演だけ `legend` | T-407 |

- **「止める」で飛ばしたとき**：リールは止まっていない分をまとめて止め、`stop` は1回だけ。そのあと結果の音（上の表のとおり）。`ui.motion.log` の行は `skipped` が true。本番の「■ 止める」は出来のリールをその場で止めて出来の音を鳴らし、曲を止め、待ちの残りを持つ（「▶ 進める」で残りから続く）
- **イベントの知らせを押したとき**：すぐその画面へ移る（`skipped` true）。音・振動は足さない（鳴らしたものは止めない）。止めているあいだは知らせも止まる（残りを覚え、「▶ 進める」で残りから続く。`endedAt − startedAt` は止めていた時間だけ長くなり、`skipped` は false）
- **降板・不祥事の音と振動は、年の進行の赤い知らせで1回だけ**（`news`・`trouble` の画面は開いても音・振動を求めない＝二重にしない。PM が決めたこと。D-056）
- **手で `advance` を出す道**（見本の作り方・qa の式の `ui.act` ＋ `ui.route`）では、知らせを出さず、音も求めない

主ボタンを止めない演出（飾り。`ui.motion.log` に入らない。`data-fx` なし）：

| 操作 | 飾り | 求める音 | 求める振動 | タスク |
| --- | --- | --- | --- | --- |
| 本番の「結果へ」で `result` に着く | 評価の印（`rs-stamp-in`）と平均の数え上げ（700ms、1こま 40ms） | 目標に届いた（`met`）なら `fanfare`、ほかは `low` | 評価 S なら `rank` | T-408 |
| 「勇退する」の1回目 | なし | なし | なし | T-408 |
| 勇退の2回目、または「結果カードへ」で `ending` に着く | カードが出る動き（`ed-enter`） | 勇退なら `fanfare`、更迭なら `low`。最高記録の更新があれば 650ms 後に `jackpot` | なし | T-408 |
| 試聴（タイトルの試聴の面の曲のボタン、打診の詳細の「♪ 試聴」） | 「再生中」の印 | `music:<genre>:<tune>`（打診はその歌手の view の `genre`・`tune`） | なし | T-403・T-404 |

- 結果の `fanfare` は、すぐ「次の年へ」を押すと `leave` で止まってよい（FX1。D-057 (4)）
- 動きを減らす設定では、飾りの動き（印・数え上げ・カード・光・揺れ）を出さない。音と振動は鳴らす

**入口（`Dopa.ui` の中）**

- **`ui.motion`**（`fx.js`。T-402）
    - `reduced()`：端末が動きを減らす設定か（`matchMedia('(prefers-reduced-motion: reduce)')`。ないときは false）
    - `ms(key)`：`config.timing[key]` 秒を、いまの動きの設定（`key` が `timing.effectKeys` にあれば `reducedMotion` を掛ける）と速さ（早送りなら `fastForward` で割る）で直したミリ秒。`config.timing` にないキーは例外。リールでは、これが**最後のリールが止まるまでの全体の長さ**（`reelStagger` を含む。n 本のとき i 本目（0から）は `ms(key) − (n−1−i) × ms('reelStagger')` で止まる）
    - `live(on)`：`ui.still` のあいだも、操作のあとの演出を本物の秒数で動かす（qa の `tools/shot.mjs --eval` の式と e2e のテストが使う。ゲームは呼ばない）。見本の最初の描き方は変えない。引数なしで呼ぶといまの値
    - `active()`：操作のあとの演出を動かすか（`ui.still` でない、または `live(true)` のあと）
    - `begin(name, key, root)`：演出を始める（記録に1行足し、`root` に `data-fx` を付ける）。戻りの行を `end` に渡す。`end(entry, skipped)`：終わり（`endedAt`・`skipped` を入れ、`data-fx` を外す）
    - `log`：演出の記録（新しいほうから 50 件まで）`[{ name, key, ms, reduced, fast, startedAt, endedAt, skipped }]`。`name` は上の表の演出の名前、`ms` は予定、`endedAt − startedAt` が実際（時刻は `performance.now`）、`skipped` は「止める」・知らせを押す・画面を離れるで飛ばしたか
- **`ui.reel`**（`fx.js`。T-402。2つ以上の画面が使う道具）：リールの部品。回っているリールはいつも1組
    - `create(opts)`：リールの箱（`span.reel`、`data-reel="idle"`）。`opts.glyph`（回す前の字。既定「？」）、`opts.class`
    - `spin(boxes, finals, key, done, opts)`：`ui.motion.ms(key)` で回し、2本目からは `reelStagger` ずつ遅れて止まり、`finals` の字で止まる。回っているあいだ `data-reel="spinning"`、止まったら `"stopped"`。止まったら `done({ skipped })`。`opts`：`fx`（演出の名前）、`root`（`data-fx` を付ける画面の根）、`glyphs`（回っている途中に決まった順で出す字。文字列か配列。既定は数字。T-404 の役・返事のリールは config のラベル）。`tick` を1回（長さは回る長さ）、1本止まるごとに `stop` を求める
    - `stop()`：回っているリールをその場で止める（「止める」のボタン）。止めたものがあれば true
    - `cancel()`：画面を離れるとき（`leave()`）。タイマーを止め、`done` は呼ばない（記録は `skipped` true で閉じる）
    - `spinning()`：回っているリールがあるか
    - `freeze(boxes, glyphs)`：見本の静止画（`data-reel="spinning"` の見た目で、決まった字で止める。動かない）
- **`ui.sound`**（`sound.js`。T-402）
    - `on()`・`set(on)`：音の設定（初めはオン。D-056 (2)。オフにすると鳴っている音と曲を止める）。保存は下の `ui.store` の設定
    - `unlock()`：タップの処理から呼ぶ。`AudioContext` を作る・再開する（上の決まり）。何度呼んでもよい。使えるようになったら true。文書の最初の `pointerdown`・`click` で `sound.js` が自分で呼ぶ
    - `created()`：`AudioContext` を作ったか（自己テストと qa の式が「見本・自己テストでは作らない」を見る入口。EV10）。`tapped()`：文書の最初のタップがあったか（userActivation のない端末の振動が見る）
    - `names`：効果音の名前の一覧 `tick`（リールが回る）、`stop`（リールが1本止まる・保留・普通の出来）、`win`（当たり・小当たり・承諾・見つかった・好演）、`jackpot`（大当たり・伝説の名演・最高記録の更新）、`miss`（はずれ・お断り・見つからない・失敗）、`event`（イベントの知らせ）、`alarm`（降板・不祥事）、`cheer`（名演）、`fanfare`（目標に届いた・勝ち組の発表・勇退）、`low`（目標に届かず・更迭）。音は短く（1つ 1.5秒まで）
    - `cue(name, opts)`：効果音を求める。知らない名前は例外。`opts.seconds` は `tick` の長さ。戻りは `{ stop() }`（鳴らさなかったときも同じ形）。同じ名前の音がまだ鳴っていれば前のほうを止めてから鳴らす（連打で重ならない）
    - `stopAll()`：鳴っている音を全部止める。曲（`ui.music`）も止める（画面の `leave()` と「音 オフ」から）
    - `log`：求めた音の記録（新しいほうから 50 件まで）`[{ name, at, played, why }]`。`played` は本当に鳴らしたか、`why` は鳴らさなかった理由（上の「鳴らさない理由」）。曲は `name` が `music:<genre>:<tune>`。qa と e2e は、どの操作のあとにどの音を求めたかをこれで見る（実際に聞こえるかは実機。device-check）
- **`ui.music`**（`sound.js`。T-403）：ジャンルごとの曲（企画書3節。7種類 × `config.sound.tunes` 曲）
    - `genres`：ジャンルのキーごとの型（`sub`（試聴に出す型のひとこと）・`bpm`・`root`・`scale`・`bars`・`progs`・`keys`・`lead`・`bass`・`drums`・`pad`・`rhythms`）。キーは `config.genres` のキーと同じ7つで同じ順（`enka`・`kayo`・`y90`・`y00`・`y10`・`y20`・`now`）。下敷きは見本 `docs/mock/screen-flow.html` の `GENRES`（曲の番号ごとに和音の進行と調を替えたところが見本と違う）。`keys`：ジャンルのキーの並び。`maxSeconds`：1曲の長さの上限（16秒）。`range`：メロディの高さの幅 `{ lo: 48, hi: 88 }`（MIDI の番号。外れたらオクターブで折り返す）
    - `compose(genre, tune)`：**音を出さずに**曲を組んで返す `{ genre, tune, bpm, step, bars, length, notes: [{ t, d, m }], backing: [{ t, d, m, part }], drums: [{ t, k }] }`（`t`・`d` は秒、`m` は MIDI の音の高さ。`notes` はメロディ、`backing` は伴奏で `part` は `pad` か `bass`）。乱数は mulberry32 で、種は `'dopauta:' + genre + ':' + tune` の FNV-1a（`Math.random` を使わない）。同じ引数なら同じ曲、21曲はどれも違う。知らないジャンルや1以上の整数でない番号は例外。DOM と `AudioContext` に触らない（node で `Dopa = { ui: {} }` だけを置いて `src/ui/sound.js` を読んで確かめられる。`tests/flow/music.test.js`）
    - `play(genre, tune, opts?)`：曲を鳴らす。`opts.seconds` で頭からその秒数だけ鳴らして小さくして止める（本番の1組の待ちに使う）。`opts.onEnd` は、曲が自分で終わったとき・音をオフにしたとき・画面を裏に回したとき・`ui.sound.stopAll` のときに呼ぶ（`ui.music.stop` では呼ばない）。求めた曲は `ui.sound.log` に `music:<genre>:<tune>` で残す。音がオフ（`off`）・Web Audio がない（`unsupported`）ときは鳴らさず `playing()` は null のまま。見本（`still`）・タップの前（`locked`）は音を出さないが、曲の長さのあいだ `playing()` が `{ genre, tune }` を返す（画面の「再生中」の印と qa の式のため）。戻りは `playing()` に入ったか
    - `stop()`：鳴っている曲を止める（`onEnd` は呼ばない。画面の「もどる」・`leave()`・同じボタンをもう一度）。`playing()`：`{ genre, tune } | null`
    - 曲の終わりの小さくなる時間（0.15秒）は、本番で次の組の曲の始まりと最長 0.23秒重なる（宿題 H-052 (6)。device-check #57）
- **`ui.vibe`**（`fx.js`。T-402）：`on()`・`set(on)`（振動の設定。初めはオン。保存は `prefs`）、`supported()`（`navigator.vibrate` があるか。iPhone の Safari は false。振動の切りかえ `data-vibe` は true の端末だけに出す＝T-403）、`patterns`（振動のパターン（ミリ秒。振動・休み・振動…）：`jackpot` [60, 40, 60, 40, 120]、`legend` [90, 40, 90, 40, 140]、`alarm` [180, 80, 120]、`rank` [40, 30, 40]。どれも 400ms まで。画面だけの数）、`buzz(name)`（振動を求める。知らない名前は例外）、`log`（`[{ name, at, done, why }]`。新しいほうから 50 件まで。`why` は上の「鳴らさない理由」）
- **`ui.store` の設定**（`storage.js`。T-403。D-056 (1)(2)）：キーは最高記録と続きと**別**の `dopautagassen.v1.prefs`（`prefsKey()` ＝ `config.storage.key` ＋ `.prefs`）。中身は `{"sound": 真偽, "vibe": 真偽}`。`loadPrefs()`：`{ sound, vibe }`。読めない・ない・形が違うときは**項目ごとに**初めの値（真偽でなければオン）。`savePrefs(p)`：書けたら true。`applyPrefs()`：保存の設定を `ui.sound`・`ui.vibe` に入れる（`app.js` が起動のときに呼ぶ）。`togglePref(name)`：`'sound'` か `'vibe'` を切りかえて保存し、新しい値を返す（知らない名前は例外）。**書くのは切りかえを押したときだけ**。try/catch で包む。確認用の URL（`?seed=`・`?screen=`・`?preset=`・`?selftest`）では読まず（初めの値）書かない（いまの `ui.store` の決まりのまま）。`Dopa.save`（`{ format: 2, best, run }`）と `dopautagassen.v1` のキーは変えない（`docs/qa/save-check.tpl.js` の m10）
- 画面ごとの演出の道具：`ui.titleFace`（T-403。上の「そのほか」）、`ui.yearRun.state().flash`（T-406）、`ui.showRun` の `stage`・`waitLeft`・`song`・`shown()`・`chartTop()`（T-407）、`ui.recordNews`・`ui.app.record`（T-408。8.2節）。どれも上の「画面を動かす入口」

**画面ごとの演出の細部**

- **`title`（T-403）**：面は `main`・`sounds`（サウンドの試聴）・`howto`（遊び方）。新しい画面にせず、タイトルの中の面（D-056 (3)。`tests/static/screens-cover.test.js` が「`title` のほかの画面の名前は phase の名前」を見ているため）。面は `screen-title.js` の中の記憶で、`ui.titleFace` と画面の根の `data-face` に出す（**`ui.titleRun` の意味は変えていない**。M4 の計画の案の「`ui.titleRun` に面の状態を持つ」は実装で `ui.titleFace` になった。宿題 H-048 (3)）。面を切りかえると曲を止め、2回押しの「はじめから」の1回目を取り消す。`main` の上に音・振動の切りかえ（`data-sound`・`data-vibe`）、主ボタンの上に「♪ サウンドの試聴」「遊び方」（`data-face-open`。主ボタンでも2回押しでもない）。試聴・遊び方の面のいちばん下は主ボタン「もどる」（`data-back`）だけ。遊び方の文は企画書の言葉から作り、数値を書かない（`tests/flow/howto-text.test.js`）
- **`budget`（T-402）**：リール2本（`.bm-amount [data-reel]`）。止まったら描き直さずにその場で大当たりの飾りと主ボタンを替える
- **`train`（T-404）**：リール1本（`.tr-slot`、`data-mode` は `idle`・`spinning`・`frozen`・`stopped`）。止まると結果が跳ねて出る。リールの箱の歌手の名前は幅320の長い名前で「…」で切れる（`data-name="clip"`。一覧には全部出る）
- **`offer`**：T-719 で作り直した（下の「歌手選びの画面と部品」）
- **`news`（T-405）**：回っている途中の箱 `.nw-spin`、結果の箱 `.nw-result [data-reel="stopped"]`（字は「見つかった」「見つからない」。画面の言葉で、config に置くかは M5＝宿題 H-050 (6)）。開いた最初の揺れ・光（`.enter`）は見本の画像に出ない。`news`・`trouble` は開いても音・振動を求めない（上の表）
- **`year`（T-406）**：知らせ `.y-flash`（button。`data-flash`＝`event`・`alarm`、`data-flash-key`＝開いた phase の名前、`data-mode`＝`live`・`frozen`）、`.y-flash-name`・`.y-flash-sub`・`.y-flash-band`（赤い帯）、幕 `.y-flash-veil`、音の切りかえ `.y-sound[data-sound]`（目標の行の右。title と同じ設定。振動の切りかえは year にない）。**知らせの名前の出どころ**：予定のイベントは `advance` の**前**の `view.next.label`（育成スピンは `view.train.label`）、勝手に起きたものは開いた view の `news.kindLabel`・`headline`、`guest.name`・`what`、`trouble.kindLabel`。**止める**：知らせも止まる（残りから続く）。**早送り**：早送りの切りかえは、出ている知らせの長さを変えない。切りかえの時点で残りを数え、残りのまま続ける。新しい速さは次の1歩と次の知らせから効く。止めているあいだに切りかえても、知らせの残りは変わらない（回206 の差し戻しで直した）。**画面を離れる**（title へ移る・捨てる）：知らせを捨て、記録を `skipped` true で閉じ、`ui.sound.stopAll()` を呼ぶ。知らせが自分で終わったとき・押したときは音を止めない（動きを減らす設定の 0.25秒の知らせで `alarm` の音（約0.8秒）が切れないように。device-check #55）。年をまたいだ知らせ（`ui.newYearNotice`）とは重ならない（知らせのある4月1日は止めて始まり、そのあいだ `advance` がない）。**守り**：年の進みのタイマーから view を呼んで例外が出たら、知らせを出さずに `ui.route` へ渡し、描くところの守り（D-052 (1)）でタイトルに戻す（`tick`・`tickShow` の最初の view の try/catch も守り。効く場面は `docs/qa/save-check.tpl.js` の m12。D-058 (2)）。知らせのあいだは音の切りかえが幕の下で押せない（device-check #54）
- **`show`（T-407）**：1組ごとに、紹介 → 曲（`perform` を出した時刻から）→ 出来のリール（`.sh-reel[data-reel]`、根の `data-fx="reel:grade"`）→ 出来・得点・線が伸びる。リールのあいだ、得点・視聴率・グラフ・一覧は `perform` の前の view で描く（`ui.showRun.shown()`）。目印：`.sh-now[data-singing]`（歌っている組）、`.sh-goal[data-target]`（目標の線。`view.target`）、`.sh-guest[data-guest]`（急な話の印。`view.show.guestAt` があるときだけ、その時刻の位置）、`.sh-now.is-done[data-winner]`（勝ち組の発表）、名演の金の縁、伝説の名演の `.sh-legend-glow`・`.sh-legend-tag`（「★ 伝説の名演 ★」。「次」の行の場所に出す）。勝ち組は `showEnded.winner` を覚えて描く（イベントのない描き直しでは「結果発表へ」。`view.show.winner` をエンジンに足すかは M5＝宿題 H-052 (4)）。**止める**：リールをその場で止めて出来の音を鳴らし、曲を止め、待ちの残りを持つ。**早送りの切りかえ**：いまの待ちとリールは変えず、次の組から。**`leave`**：リール・曲・タイマーを捨てる
- **`result`・`ending`（T-408）**：目印 `.rs-rank-letter[data-rank]`・`.rs-rank-glyph`・`.rs-stamp-in`（評価の印）、`.ed-record`・`.ed-record-label`・`.ed-record-prev`・`.ed-record-chip[data-record="years" / "rating"]`・`.ed-new`・`.ed-years.is-new`・`.ed-stat.is-new`（最高記録の更新）、`.ed-enter`（カードが出る動き）。結果は「待つ形」で、止める形はない（宿題 H-053 (6)）。最高記録の更新は 8.2節

**目印（自己テストと qa の式が読む。M4 で足したもの）**

| 目印 | 中身 |
| --- | --- |
| `data-reel="idle" / "spinning" / "stopped"` | リールの箱の状態（`ui.reel`）。各リールの箱に付ける（束ねる入れ物には付けない） |
| `data-fx="名前"` | 主ボタンを止める演出が動いているあいだ、その画面の根（`.screen`）に付く（`ui.motion.log` の `name` と同じ。上の表の7つと、M7 の `booking`）。終わったら外す |
| `data-sound="on" / "off"`・`data-vibe="on" / "off"` | 音・振動の切りかえのボタン（`title` は両方（振動は `ui.vibe.supported()` の端末だけ）、`year` は音だけ）。押すたびに切りかわる（取り返せる選択なので2回押しにしない。主ボタンにしない） |
| `data-face`（`title` の根）・`data-face-open`・`data-back` | タイトルの面（`main`・`sounds`・`howto`）、面を開くボタン、面から戻る主ボタン |
| `.tt-tune[data-genre][data-tune]`・`[data-listen][data-genre][data-tune]` | 試聴のボタン（タイトルの試聴の面・打診の詳細） |
| `data-flash`・`data-flash-key`・`data-mode`（`.y-flash`） | 年の進行の知らせ（上の year の行） |
| 画面ごとの目印 | 上の「画面ごとの演出の細部」 |

**M4 の終わりの数（2026-12-16 回221 に PM が確かめた）**：`listScreens()` は17画面のまま、`listPresets()` は **41見本**（30 ＋ 11）、「（なし）」17 と合わせて **58対象**。`SHORT_SCREENS` は14画面のまま。基準画像は **277枚**（225 ＋ 52。e2e が回せず、全部が宿題 H-029）。見本ごとの中身とシードは上の「ドパ歌の画面と見本」の表と「M4 で決まった見本」。

### 歌手選びの画面と部品（M7。T-718 `booking`・T-719 `offer`・回511-1。2026-12-24 PM が 8d2b76f の `src/ui/` に合わせて書いた）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

**UI の中の約束**（上の「画面の作りの形」と同じ扱い）。上の表・段落の `offer`・`train` の行のうち、ここと食い違うところはここが正（`train` の画面・演出・見本は 12.1 でなくなった）。

**部品**（`src/ui/cards.js`・`src/styles/cards.css`。春と秋で使う。字は呼ぶ側が渡す）

- `ui.singerCard(singer, { tone, cap, big, sub, tags, pressed, disabled, onclick, attrs })`：札 `button.sc[data-singer]`。選んでいれば `aria-pressed="true"` と ✓（左下の角）。`tags` は `[{ mark, key, label, wide }]`（並べる順に渡す。`mark` は「指名」「約束」などの印で `data-mark`、ひと言は `data-label`）
- `ui.cardRow({ key, label, note, keepNote, badge, right, cls, wide }, kids)`：行 `section.cr[data-row="<行のキー>"]`。見出しの高さは固定（印や補足の有無で札が動かない）
- `ui.cardHead`（見出し）、`ui.cardInfo`（最後に押した歌手の1行 `[data-last]`）、`ui.cardMore`（「くわしく」`[data-info]`）、`ui.fitName`・`ui.fitNames(root)`（長い名前は「…」で切らず、字の幅を詰める。描いたあとに呼ぶ）
- **印の場所**：どの大きさでも、印と ✓ を**顔に重ねない**。印とひと言は合わせて2つまで（印が先）。下の段に並べる。例外は**高さ839以下の春**：「指名」「約束」を顔と大きい数の間に置く（2文字が入らない幅では1文字）
- **「約束」の印は、まだ足りない要求の分だけ**：春は `demands[].lack` > 0 の会社が `card.demandedBy` にあるとき（足りれば消え、外して足りなくなればまた出る）、秋は `ocard.demandedBy` が空でないとき
- `src/ui/binds.js`：`ui.demandLine(demands, 字)`（見出しの約束の1行。`ok` が false の会社だけを知らせる）、`ui.bindLabel(sponsorId, key)`（縛りの呼び名）、`ui.breakBox`・`ui.breakRow(label, breaks, paint)`（12.5 の見込みと2回押しの主ボタン。`paint(ボタン)` は字の下に足すもの）、`ui.slotNominee(v, singerId)`（**枠を求められた**指名の行。曲順の「指名」の札に使う。枠が自由・もう来ないときは null）。`sponsorBroken` は `ui.run` が覚え、次に年の進行へ入ったときに知らせる
- `src/ui/singer.js`：`ui.hitChip(boost)`（「当たり +8」`[data-hit]`。狭い所は「当+8」）、`ui.singerInfo.footWith(fn)`：`fn(view, singerId)` → `{ top, node, onClose }` か null（`top` はシートの中身の先頭、`node` は「閉じる」の上）
- `src/ui/app.js`：`ui.pace.fastButton(cls, onclick)`・`ui.pace.paintFast(b)`（早送りのボタン。字はいつも「早送り ×3」、早送り中は `aria-pressed="true"` と小さな「オン」。年の進行と本番に共通）

**春の画面 `booking`**（`#app[data-stage]` は `view.booking.stage` と同じ `pick`・`spun`）

- `pick`：5行の札 `[data-singer][data-tier]`、列の見出し `[data-tier-all="<段>"]`、主ボタン「声をかけて回す」（`breaks` があれば2回押し）
- `spun`：行の場所で、選んだ組が曲順の前から1組ずつ回る（`[data-play="<歌手>"][data-state="wait / spin / reach / win / big / miss"]`、結果 `[data-result="hit / miss"]`）。画面の根の `data-spin` は `run` → 全部出たら `done`。回っているあいだにどこかを押すと、残りの結果が全部出る（エンジンには何も出さない。回し始めの二度押しは受けない）。そのあと `ui.notice.arm`（`[data-notice]`）で、触らなければ自分で進む
- はじめの2つがそろった組は、当たりも外れも同じ見せ方（音 `reach`）。1本目・2本目の止まる時は画面だけの数で、大穴だけ早く止める
- 確かめる口 `ui.bookingRun`：`state()`・`startedAt()`・`finish()`

**秋の画面 `offer`**（`.offer[data-mode]` は `list`・`spin`）

- 上に声がけ済みの顔の1段 `[data-booked="<枠>"]`（押すとシート。取り消し `[data-release]` はその中だけ、2回押し）。空いた枠ごとの行に、札 `[data-singer][data-state]`。1行に1人まで選べる
- 主ボタン：選んでいれば「選んだ○組に頼む」、いなければ「おまかせで残りを埋める」（`[data-auto]`）、そろったら「決めて先へ」（知らせだけの画面）。まとめて頼むと、`offer` を行の並びで全部出し、返事を札の場所で1人ずつ見せる。前の返事で札から外れた歌手は飛ばす
- 提示（`.of-feebtn[data-fee]`。無理な演出は `stage`）・断られる理由・試聴は、「くわしく」のシートの先頭
- 残った札は、前に描いた列のまま動かさない（新しい札は空いた列へ）。札が入れかわった行は「○枚入れかわった」「次の候補に入れかわった」。札が消えた・ほかの行へ移った歌手の選びは捨てる
- 確かめる口 `ui.offerRun`：`state()`・`picks()`・`doneAt()` など

**演出**（上の「演出と音・振動の表」に足す・直す）

| 演出の名前 | 秒数のキー | `ms` | どの操作で | 求める音 | 求める振動 |
| --- | --- | --- | --- | --- | --- |
| `booking`（1組ごと） | `bookingSpin`（リール3本）。はじめの2つがそろえば ＋`bookingReach`。次の組まで `bookingGap`、大穴が当たったあとだけ `eventFlash` | 1200 か 2000／300 か 500 | 出演交渉の「声をかけて回す」 | `tick` → `stop` ×3（2つそろえば2本目のあとに `reach`）→ 当たり `win`・大穴の当たり `jackpot`・外れは音なし | 大穴の当たりだけ `jackpot` |
| `reel:offer`（直し） | `offerSpin` | 700／175 | 「選んだ○組に頼む」は1人ずつ。おまかせは空いた行ごとに1本を同時に回す。無理な演出は回さない | `tick` → `stop` → 承諾 `win`／保留 `stop`／お断り `miss`（おまかせは `win`） | なし |

- `ui.reel.spin` の `opts` に足したもの：`stopAt`（1本ずつの止まる時。ミリ秒。渡すと、全体の長さと記録の `ms` はそのいちばん遅いもの）、`onStop(i)`（1本止まるごと）、`paint(箱, 目)`（字の描き方。既定は字をそのまま）
- 効果音 `reach` を足した（`ui.sound.names` は11個）。`ui.notice.phases` は `budget`・`booking`・`news`・`offer`・`show`・`cut`

**見本**（8d2b76f の `tests/e2e/targets.json`：17画面・97対象）

| 画面 | 見本（（なし）を含む） |
| --- | --- |
| `booking` | （なし）、`longshot`、`empty`、`nominee`、`breaks`、`tight`、`info`、`spinning`、`spun`（`pick` は消した） |
| `offer` | （なし）、`picked`、`sheet`、`spinning`、`over`、`info`、`release`、`breaks`、`retire`、`farewell`、`grudge`、`declined`、`fresh`、`demand`、`many`、`full` |
| `show` | `hit` を足した |

### 画面側の目印（自己テストが読む）

| 目印 | 中身 |
| --- | --- |
| `data-primary` | その画面でふつうに進む主ボタン（企画書 V1） |
| `data-confirm` | 2回押しのボタン（勇退する・削除など、取り返せない選択）。いちばん下の行に置かない |
| `data-nowrap` | 1行で見せる文字（数値の名前など）。折れたら不合格 |
| `data-name` | 名前（ドパ歌では歌手の名前）。`"clip"` は末尾を「…」で省いてよい小さな枠。`"fit"` は字の幅を詰めて全部見せる名前（`ui.fitName`） |
| `data-clip` | 中身を切る枠（`overflow: hidden`）。「はみ出しなし」が、中の物が**縦に**全部入っているかも見る（回511-1。出演交渉のスロットの枠） |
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
| `?name=long` | 名前を、いちばん長い見本にする（ドパ歌では歌手の名前。名前の折れの確認）。**T-204 から**（D-048 (6)。2026-12-14 回121 に PM が足した）：エンジンの `create` の options `longNames: true`（3節「`longNames` の決まり」）。UI がつなぐのは T-205（`?name=long` のとき、UI がゲームを作る `create` に `longNames: true` を渡す。見本（`?preset=`）・`?screen=`・`?seed=` と一緒に使える）（T-205 でつないだ：`app.js` の `ui.newGame` が `ui.params.name === 'long'` のとき渡す。見本も `ui.newGame` で作るので効く。2026-12-15 回128-1 に PM が足した）。`node tools/shot.mjs --name long` で撮って目で見る（画像は `-namelong-` の付いた名前で、ふつうの画像を上書きしない）。**e2e の基準画像には使わない**。`?name=` のほかの値は、ないときと同じ（ふつうの名前） |

## 9.5 バランス検証の入口

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

ドパ歌の入口（M1 で dev-engine が作る。名前と中身を変えるときは報告に書く）：

```js
Dopa.sim.decide(state, policy) -> action
//   その state で、policy の AI が選ぶ次の操作（actions(state) の1つ）。純粋な関数（乱数を引かない）。
//   playRun が使い、M2 の画面の見本づくりと、まだ画面のないイベントの仮の進め方（差し替えの回）でも使う
//   （仮の進め方は T-210 でなくした。いま画面で使うのは見本の作り方だけ＝9節「仮の進め方（PROVISIONAL）は T-210 でなくした」。
//    見本は 'balanced' がふつうで、'popular' も使ってよい＝T-208 の cut。2026-12-15 回149 に PM が足した）
Dopa.sim.playRun({ seed, mode, policy }) -> RunSummary
//   policy：'balanced'（世代のバランスを取って組む）／ 'popular'（人気の上から順に取る）。企画書「バランス設計」
//   RunSummary = { seed, mode, policy, years, ended: 'fired' | 'retired' | 'cap', yearRows: [yearRow] }
//   yearRow = { year, dropout, decidedAtLast, avgRating, target, met, rivalTop, rivalDiff, rank, seconds,
//               cut, cutCount, borrowed, budgetTotal, leftAtStage, leftAtEnd,
//               offers, declines, boom, scandal, guestOffered, guestInvited, heavyTroubles,
//               canRetire,    // canRetire は T-151 から（D-042）：その年の result の canRetire（2つの AI は勇退しないので、選べた年も nextYear で続ける）
//               trainSpins, trainRankUps, trainOutcomes }
//   T-153 から（D-041。2026-12-14 回90 に PM が案を書き、回93 に実装に合わせて直した。名前と形は案のまま決まった）：
//   playRun がその年の trainSpun のイベントから数える（state は読まない）。
//   trainSpins：その年の育成スピンの回数（spinTrain の数。ふつうは3）。trainRankUps：そのうち、ランクが1つ以上上がった回数
//   （trainSpun.changes のどれかで Dopa.train.rankedUp が true。人気と話題性の両方が上がっても1回と数える）。
//   trainOutcomes：役ごとの出た回数 { jackpot, win, small, miss }（キーの並びは config.train.outcomes の並び。出なかった役も 0 で入る。
//   stats の trainOutcomeDist の材料）
//   dropout：その年に出場者の誰かが降板した（重いトラブルが1回以上。企画書 I1）
//   seconds：その年を、考える時間なしで遊んだときの自動の進行と演出の秒数の合計（企画書 I5。下の「秒数の数え方」）
//   cut：その年にケチ進行が起きた。leftAtStage：演出の発注を開いたときの残り（予算が潤沢かの物差し。Q6）
//   cap は無限ループの歯止め（config.sim.yearCap の年数で打ち切った）
Dopa.sim.many({ n, mode, policy, seedFrom }) -> [RunSummary]
//   T-201 から many・stats はドパ歌の形だけ（見本の playOne・sampleMany・sampleStats と、policy なしの見本の形は消した）。
//   seedFrom を省くと 1。stats([])（行がない）もドパ歌の形で、n と率はどれも 0
Dopa.sim.stats(rows) -> { n, dropoutYearRate, decidedAtLastRate, avgRatingMean, survive5Rate, yearSecondsMax, unfinished,
                          // 参考（不変条件ではない。Q6 の案の材料）
                          cutYearRate, richYearRate, borrowYearRate, metRate, rivalWinRate, rankDist,
                          boomYearRate, scandalYearRate, guestYearRate, declineRate,
                          // 参考（T-117。D-026。他局の年ごとのばらつき）
                          rivalTopMean, rivalTopSd, rivalTopMin, rivalTopMax,
                          // 参考（T-151。D-042。勇退の条件を緩めたことの確かめ）
                          retireYearRate, retireRunRate,
                          // 参考（T-153。D-041。育成スピンの手ざわり）
                          trainRankUpRate, trainOutcomeDist }
//   rivalTopMean・rivalTopSd・rivalTopMin・rivalTopMax：渡した rows のすべての年（すべての RunSummary の yearRow）の
//   yearRow.rivalTop（その年の他局トップの平均＝rivalAvg のいちばん高いもの）の、平均・母標準偏差・最小・最大。年が1つもなければ どれも 0。
//   年 Y の他局はシードと年だけで決まるので、rivalTopSd は「年ごと（とシードごと）の他局の強さのばらつき」
//   dropoutYearRate → I1、decidedAtLastRate → I2、avgRatingMean（policy 2つの差）→ I3、survive5Rate → I4、yearSecondsMax → I5
//   T-117 から（D-025）：cutYearRate → I6、richYearRate → I7（どちらも balanced の行。不変条件になる）。borrowYearRate は参考のまま（目安 5% 以下）
//   T-151 から（D-042）：retireYearRate は yearRow.canRetire が true の年 ÷ すべての年。retireRunRate は canRetire が true の年が
//   1回でもあったプレイ ÷ プレイの数。2つの AI は勇退しない（下の「2つの AI の決め方」の結果の行）ので、retireRunRate は
//   「最初に選べた年に勇退する人なら、勇退で終わる割合」と読む（選べた年までの進み方は、勇退しても続けても同じ）。どちらも不変条件にしない。
//   目安は PO が決めて企画書12節に足す（docs/backlog.md の T-151 の完了条件7）→ D-044 の (2) で 20〜40% に決まった（企画書12節。T-151 で tools/sim.mjs の見出しに入った）
//   T-153 から（D-041）：trainRankUpRate は Σ yearRow.trainRankUps ÷ Σ yearRow.trainSpins（スピンが1つもなければ 0）。
//   trainOutcomeDist は役ごとの出た割合 { jackpot, win, small, miss }（Σ trainOutcomes[役] ÷ Σ trainSpins。スピンが1つもなければ どれも 0。
//   キーの並びは config.train.outcomes の並び）。名前と形は T-153 で決まった（回90 の案のまま）。
//   どちらも不変条件にしない。trainRankUpRate の目安は 30〜50%（D-044 の (4)。企画書12節）。目安で見るのは balanced の列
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

**stats と playRun の細部（T-112。T-119 で足した。宿題 H-017 の (2)、H-012 の (2)）**

- `Dopa.sim.stats` が返す参考の値のうち、上の形に書いていなかったもの：`years`（渡した rows のすべての年の数）、`yearsMean`（在任年数の平均）、`firstYearRatingMean`（1年目の平均視聴率の平均）、`yearSecondsMean`（1年の秒数の平均）、`guestInviteRate`（急な話を呼んだ年の割合）、`leftAtStageMean`（演出の発注を開いたときの残りの平均。億円）、`heavyPerYear`（1年あたりの重いトラブルの回数）
- 率の分母：年の率（`dropoutYearRate`・`cutYearRate`・`richYearRate`・`borrowYearRate`・`metRate`・`rivalWinRate`・`rankDist`・`boomYearRate` など）は年の数、プレイの率（`survive5Rate`）はプレイの数、`declineRate` は打診の回数（断られた数 ÷ 打診の回数）
- 定義：
    - `survive5Rate`：在任年数（`RunSummary.years` ＝ `yearRows` の数。**更迭の年を含む**）が `config.sim.surviveYears`（5）以上のプレイの割合（「5年目に更迭」は在任5年に数える）
    - `avgRatingMean`：年ごとの平均視聴率（`yearRow.avgRating`）の、すべての年の平均（プレイごとの平均の平均ではない）
    - `richYearRate`：`yearRow.leftAtStage`（演出の発注を開いたときの残り）が `config.stage.options` の代金の合計以上だった年の割合（I7）
    - `rivalWinRate`：`rivalDiff` が 0 より大きかった年の割合
    - `unfinished`：`ended` が `'cap'` のプレイの数。`cap` になるのは、`config.sim.yearCap` 年に届いたとき、1年の apply が `config.sim.yearStepCap` 回に届いたとき、`decide` が操作を返さなかったとき、**`apply` が操作を断ったとき**（`rejected`）
- `yearRow.dropout` は `state.dropoutYears` にその年があるか（重いトラブルが起きた年。4.3節）。`yearRow` は `result` の phase で（`nextYear`・`toEnding` の前に）作る。`playRun` は `mode` を省くと `'normal'`
- `Dopa.sim.decide` は `actions(state)` が返したオブジェクトそのものを返す（操作が1つしかないときは view を作らずにそれを返す）

**視聴率の式の変更（D-024・D-026。T-117。2026-12-13 に PM が足した）**：イベントと view の形は変えない（値が変わるだけ）。

- 世代の取りこぼし（D-024、企画書4節）：本番に出る出場者（降板した歌手は除き、代役は入れる）が届かない世代が多いほど、自局の視聴率に1以下の係数を掛ける。他局にはかけない。乱数を引かない。届かないの決め方・係数の式・config のキーは dev-engine が決め、PM が T-119 で 3.1節に足す
- 年ごとの他局（D-026、企画書4節）：他局は全体に強くし、裏番組の強さを年ごとに変える。**年 Y の他局の数字（`performed.curve` の `r1`〜`r3`、`showEnded.rivalAvg`、`result.rivals`・`rivalTop`）は、そのプレイの `seed` と年 Y だけで決まり**、プレイヤーの操作・出場者・曲順・出来で変わらない。本筋の乱数（`state.rng`）を引かない（乱数の引く順を変えない）。作り方と config のキーは dev-engine が決め、PM が T-119 で足す
- `Dopa.sim.stats` の参考に、他局の年ごとのばらつきが分かる値を足す（名前は T-117 で dev-engine が決める）
- → T-117 の実装に合わせて、2026-12-13 回44 に PM が書き足した：世代の取りこぼしの式と config は 3.1節の `show.shortfall`、年ごとの他局は 3.1節の `show.rivalYear`、部品の関数は 2節「`Dopa.show` の視聴率と他局の部品」、係数がかかる数・かからない数は 7節の注、stats の参考の名前は上の `rivalTopMean`・`rivalTopSd`・`rivalTopMin`・`rivalTopMax`（上の2つの「PM が T-119 で足す」は、この回で済んだ）

### M6・M7 で足した・なくしたもの（2026-12-24 PM が `src/engine/sim.js`・`tools/sim.mjs` に合わせて書いた。上の一覧に足して読む）

```js
Dopa.sim.policies -> ['balanced', 'popular']      Dopa.sim.styles -> ['mainButton', 'recommended', 'favorite', 'longshot']
Dopa.sim.decide(state, policy, style?)   Dopa.sim.playRun({ seed, mode, policy, style? })   Dopa.sim.many({ n, mode, policy, seedFrom, style? })
//   style は遊び方（12.9 の終わり）。省けば policy の決め方
yearRow += { rosterSize, rosterGenres, rosterStars, subCandidates, cutOpened, cutSingerOffered,           // 顔ぶれ・代役の候補・安い歌手に替える（T-602・T-617）
             booked, bookedAsRecommended, spun, hits, hitBoost, hitsPlayed, hitBoostPlayed,             // 声がけと出演交渉の当たり（T-703・T-716）
             bookingsMoved, bookingsReleased, surges, surgesBooked, surgesToInvite,                     // 約束と急上昇（T-704）
             retires, retiresBooked, retiresAway, lastStagesBooked, lastStagesInvited,                  // 引退宣言（T-705）
             suspendedBefore, suspendedAfter, sponsorsBroken }                                          // 活動自粛・縛り（T-706・T-707）
stats   += { rosterSizeMean, rosterSizeMin, rosterSizeMax, rosterGenreMean, subZeroRate, subShortRate, cutSingerRate, bookedMean, bookedSameFirstRate,
             hitsMean, hitRate, hitBoostMean, hitsPlayedMean, hitBoostPlayedMean, movedYearRate, releasedYearRate, surgeMean, surgeBookedRate,
             surgeInviteYearRate, retireAnnounceYearRate, lastStageYearRate, lastStageBookedYearRate, lastStageInvitedYearRate, retireAwayRate,
             retireInviteRate, suspendYearRate, suspendBeforeYearRate, suspendAfterYearRate, brokenYearRate }   // どれも参考（不変条件にしない）
```

- `spun`・`hits`・`hitBoost` は回した組・当たった組・上乗せの合計（%ポイント）。`hitsPlayed`・`hitBoostPlayed` は、そのうち本番で歌った分（活動自粛・来ない引退・取り消し・降板で消えた分を除く）
- なくしたもの（12.1）：`yearRow` の `trainSpins`・`trainRankUps`・`trainOutcomes`、`stats` の `trainRankUpRate`・`trainOutcomeDist`、`timing.trainSpin`、`counts.spins.train`
- **`yearSeconds` の式**に足したもの：出演交渉の分（12.9「出演交渉のスロット」）と、知らせだけの画面の回数 × `noticeHold`（11.3 (r2)(r3)）
- **`tools/sim.mjs`**：`--only` がなければ、不変条件のほかに**遊び方ごとの表**（人数の4分の1ずつ × 4つ。平均視聴率・5年続投・目標に届いた年・他局トップに勝った年・当たった組・上乗せ・ケチ進行・縛りを破った年・最長秒）も回して出す（そのぶん時間が延びる）。最後の「結果:」の行には入れない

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
| 育成スピン（T-153 から。D-041・D-044 の (1)。T-153 で決まった） | 下の「育成スピンの決め方」の点がいちばん高い歌手を選んで回し、`proceed` | 人気が上限（`singer.statRange.popularity` の上）に届いていない歌手のうち、人気がいちばん高い歌手を選んで回し、`proceed` |
| 本番 | `perform` を続け、最後に `proceed` | 同じ |
| 結果 | 続投なら `nextYear`。勇退はしない（I4 は続投できる割合を測るため）。更迭なら `toEnding` | 同じ |

- `balanced` と `autoOffer`（おまかせ）を同じ選び方にしない（5節）
- **上の表と実装の違い・表に書いていない細部（T-112 で dev-engine が決めた。T-119 で足した。宿題 H-017 の (2)。どれも view に数が出ていないための読み替え）**：
    - 司会の「視聴率に効く」と演出の「効き目」は、view に数がない（`memo`・`effect` は文）ので、ギャラ・代金の高さで読む（大物・高いほど効く）
    - `balanced` のテーマは `config.sim.balanced.theme`（いまは `heisei`）。スポンサーの「条件を満たせそう」は view に文でしか出ないので、`config.sim.balanced.sponsors`（いまは `s1`・`s3`・`s4`）に決め打ちし、その中で協賛の大きい順に2社
    - 予備費 ＝ view の `budget.total` × `config.sim.reserve`
    - `balanced` の打診の点 ＝ 届く世代の埋まり具合 × 歌手の重み。埋まり具合 ＝ Σ 世代 g の（歌手の `reach[g]` ÷（1 ＋ すでに決まった出場者の `reach[g]` の合計））（足りない世代ほど高い）、歌手の重み ＝ 人気 × `offerWeights.popularity` ＋ 歌唱力 × `offerWeights.skill` ＋ 話題性 × `offerWeights.buzz`。断られる目安（`refusal.standard.p`）が `config.sim.refuseLimit` を超える歌手は後回し
    - `balanced` の組み分け：組の強さ ＝ 出場者の（人気 × `teamStrength.popularity` ＋ 歌唱力 × `teamStrength.skill`）の合計。差が小さくなるように入れ替える
    - `balanced` の曲順：組が交互・同じ世代（いちばん強く届く世代）が続かないのを先に守り、組の中では点（人気 × `orderKey.popularity` ＋ 歌唱力 × `orderKey.skill`）の低い順に前から
    - `balanced` の代役の「残りが0以上」は、降板した歌手の出演料が戻る分（view に出ない）を入れずに、view の `budget.left` − 代役のギャラで見る
    - **T-521（D-061。案）で代役の候補が性格の違う枠になっても、2つの AI の「トラブル」の方針の文と式は変えない**（物差し）。`balanced` は、残り（`budget.left` − 代役のギャラ。T-204 から view に戻る分を入れた `leftAfter` があるが、読みは変えない）が0以上の候補のうち届く世代が近い人（たいてい `fill` か `cheap`）、`popular` は候補でいちばん人気の高い人（たいてい `popular`）を選ぶ。PM の見積もり（メモリの中だけで当てはめて 4000人）：I3 の差が 1.15 → 1.05 に縮む（popular が「人気のある人」を取れるため）。`leftAfter` で読む形にしても 1.07 でほとんど変わらない
    - 2つの AI の値（`config.sim` の `reserve`・`refuseLimit`・`balanced`）は物差しなので、調整の回（T-113〜T-115）では動かさない
- **育成スピンの決め方（D-044 の (1)。T-153 から。2026-12-14 回90 に PM が案を書き、回93 に T-153 の実装（`src/engine/sim.js` の `decideTrain`）に合わせて決まった中身に直した。調整の回（T-154・T-156）で動かさない＝物差し。変えるときは dev-engine が報告に書き、PM がここを直す）**：
    - どちらも `actions()` の `spinTrain` の1つを返す（view の数と config だけを見る。乱数を引かない。state を覗かない）。回したあとは `proceed`（操作が1つなので `decide` の決まりのとおり）。同じ点・同じ人気なら view の `singers` の並び（人気の高い順）で前の歌手
    - **候補**：view の `singers` に出場者（`cast` が true）が1人でもいれば**出場者だけ**、いなければ顔ぶれの全員（どちらも `actions()` に `spinTrain` がある歌手）。**秋かどうかは季節のキー（`train.season`）で決め打ちせず、`cast` で読む**（秋の育成スピンは打診のあとなので出場者がいる。春・夏はいない）。そのため、AI は秋に降板した歌手（出場者から外れている）を選ばない
    - `balanced`：候補のうち、上の「`balanced` の打診の点」（届く世代の埋まり具合 × 歌手の重み `config.sim.balanced.offerWeights`。埋まり具合は**そのときの出場者**（view の `singers` の `cast`）の `reach` で数える）がいちばん高い歌手。春・夏はまだ出場者がいないので「打診でいちばん先に取りたい歌手」になる。秋は出場者の中で点がいちばん高い歌手（**その歌手自身も出場者に数える**）。打診の点の予備費と断られる目安（`refuseLimit`）の絞り込みは、育成スピンには使わない
    - `popular`：候補のうち、人気が `singer.statRange.popularity` の上限に届いていない歌手の中で、人気がいちばん高い歌手（秋は出場者の中で）。上限の歌手を選んで上がる分を捨てる、という物差しのゆがみを作らないため
    - 候補がいないとき（`popular` でみな上限など）は `actions()[0]`（人気がいちばん高い歌手）
    - `balanced` と `popular` で違う歌手を選びうる（T-153 の完了条件10 のテストで確かめた）。**config のキーは足していない**（`config.sim` の既存の `reserve`・`refuseLimit`・`balanced` の値も動かしていない）

### 秒数の数え方（企画書 I5。暫定）

- 1年の秒数 ＝ `advance` の歩みの回数 × その歩みの進み方の秒数（`config.timing.month`・`week`・`day`）＋ イベントが開いた回数 × `timing.eventFlash` ＋ スロットの回数 × スロットの秒数（`timing.budgetSpin`・`offerSpin`・`searchSpin`、**T-153 から `trainSpin`**）＋ `timing.showOpen` ＋ 出場者の数 × `timing.perform` ＋ `timing.result`
    - T-153 から（D-041）：育成スピンは1回ごとに、イベントが開いた1回（`eventFlash`）と、スロット1回（`trainSpin`）を足す。仮の値（`eventFlash` 1.0・`trainSpin` 1.0）では1年に 3 ×（1.0 ＋ 1.0）＝ 6 秒延びる（月ごとの歩みは育成スピンの日で一度止まるので、`steps.month` も1年に最大3つ増え、そのぶん `timing.month` も足される）
- イベントの画面で考える時間は入れない（企画書 I5）。終わりの画面の `finish` は1プレイに1回なので、1年の秒数に入れない
- **材料は `state.counts`**（T-103）：`{ steps: { month, week, day }, opened, spins: { budget, offer, search, train }, show, performs }`（`spins.train` は T-153 から。`spinTrain` 1回ごとに 1）。`steps` は `advance` の歩みの回数をその歩みの進み方ごとに、`opened` は `eventOpened` を出した回数（予定のイベント・勝手に起きたもの・ケチ進行）、`spins` はスロットの回数（予算会議・打診の返事・代わりのスポンサー探し）、`show` は本番に入ったら 1、`performs` は `perform` の回数。年が変わる（`nextYear`）と0に戻る
- **`Dopa.engine.yearSeconds(state)`**（M1 では `Dopa.uta.yearSeconds`。T-201 で入口と一緒に `Dopa.engine` に移った）が、上の式のとおりに `state.counts` と `config.timing` から1年の秒数を足して返す（乱数を引かない。`show` が 1 の年は `timing.showOpen` と `timing.result` を足し、`performs` × `timing.perform` を足す）
- sim（`playRun` の `yearRow.seconds`）は、年ごとに **`result` の phase で、`nextYear`（または `retire`・`toEnding`）の前に** `yearSeconds` を読む（`nextYear` のあとでは `counts` が空になっている）
- 数え始めるタスク：T-103 で `steps`・`opened`・`spins.budget`・`show` を数えている。`spins.offer` は T-105（打診の返事）、`spins.search` は T-106（代わりのスポンサー探し）、`performs` は T-108（本番）で数え始める。それまでは0のままで、`yearSeconds` はその分を足さない（T-119：M1 の終わりには、どれも数えている。`spins.offer` は打診1回（おまかせの中の1回ずつも）ごと、`performs` は `perform` 1回ごと。宿題 H-013 の (2)）
- `config.timing` の値は M1 では見本の秒数を仮に使う（見本：月 1.1秒、週 0.8秒、日 0.65秒、イベントの知らせ 1秒、本番の1組 4.2秒）。M4 の演出で本物の長さに合わせる
    - **M4 で画面がこの秒数を本当に使う（2026-12-15 M4 の計画で PM が案を書き、回221 に T-401〜T-409 の実装と回220 の qa の実測に合わせて案の印を外した）**：M3 までの画面は、スロットの結果を押した直後に一度に出し、イベントの知らせ（`eventFlash`）も出していなかった（式は数えているのに、画面はその秒数を使っていなかった）。M4 から、画面は**主ボタンを止める演出**（リールが回って止まるまで、イベントの知らせ、出来のリール）の長さを `config.timing` のキーから取る（9節「演出・音・振動（M4）」の `ui.motion.ms`。名前とキーの対応は 9節の表：`reel:budget`＝`budgetSpin`、`reel:train`＝`trainSpin`、`reel:offer`＝`offerSpin`、`reel:search`＝`searchSpin`、`flash:event`・`flash:alarm`＝`eventFlash`、`reel:grade`＝`gradeSpin`）。主ボタンを止めない飾りの演出（大当たりの光、拍手、グラフの線の伸び、評価の印、数え上げ）は画面だけの数で、この式に入れない。回220 の qa が、7つの演出の予定の `ms` が config のキー × 倍率と同じで、実際の長さが予定 ＋0〜5ms なことを確かめた
    - **式は変えない**：M4 で足したキーのうち `reelStagger`（2本目からのリールが止まるまでの間）は各スロットの秒数（`budgetSpin` など）の**中**、`gradeSpin`（本番の出来のリール）は `perform` の**中**に収める約束なので、足さない（`tests/engine/view-t401.test.mjs` の「yearSeconds の式は M4 のキーを足さない」）。`fastForward`・`reducedMotion` は待ちを縮める倍率で、I5 は倍率をかけない（ふつうの速さ・動きを減らさない設定）で測る。だから M4 で I5 の値は変わっていない（**最長 125.0秒**＝balanced 123.7／popular 125.0。T-155 の記録と同じ。回220 の qa）。画面の担当が主ボタンを止める新しい演出（ここにないもの）を要るときは、画面だけの数で止めず、報告の「エンジン・api.md に足してほしいもの」に書く（dev-engine がキーと式に足し、I5 を測り直す）
    - **T-409 で `timing` を変えなかった（D-057 (6)。2026-12-16 回221 に PM が足した）**：T-402〜T-408 の画面の担当から秒数の要望はなく（「足りる見込み、実機しだい」だけ）、実機の返事（device-check）もまだないので、`config.timing` の値もキーも変えなかった。`tests/engine/config.test.js` が値を全部固定している（3.1節）。M5 で実機の返事しだいで、赤い知らせだけ長くする別のキー（入れるなら I5 の式にも入る）や `gradeSpin` を 1.5秒前後まで延ばすこと（`perform` 4.2秒の中に収まる）を考える。変えるときは `config.test.js` の固定のテストも直し、I5 を測り直す（宿題 H-054 (1)）
    - **式と画面の数え方の違い（M4。どれも式が長い向き＝I5 には安全側で、式は直さない。2026-12-16 回221 に PM が足した）**：
        - **おまかせの打診**（T-404。D-056 (6)。宿題 H-049 (8)）：画面はおまかせ1回につき `offerSpin` を**1回**だけ（0.7秒）、式は打診ごとに `offerSpin` を数える（おまかせの中の1回ずつも）。seed 1〜200 の1年目の打診の始めで `autoOffer` を1回出したときの `offered` は最少12・中央16・最多25・平均16.70（popular 16.62）で、差は平均 10.99秒（最大 16.8秒）、画面が短い。I5 の AI（`balanced`・`popular`）は `autoOffer` を使わないので、差はおまかせを使う人だけ
        - **ケチ進行の知らせ**（T-406。宿題 H-051 (5)）：式は `counts.opened` を、ケチ進行（`cut`）が開いた回も含めて `eventFlash` に数えるが、画面は `year` の自動の `advance` で開いたイベントにしか知らせを出さない（ケチ進行の画面の前には知らせがない）
        - 本番（下の段落）は M2 からの違いのまま
    - **知らせの回数と長さ**（T-406。宿題 H-051 (6)）：1年の知らせは約11回で、ふつうの設定では1年が約 +11秒（年の進行の歩み 26.15秒の約 +42%）、動きを減らす設定では +2.75秒。釣り合いは実機（device-check #51・#52）で見る
- **本番の画面の秒数と、この式の数え方の違い**（T-209。回141 の dev-ui が測り、回143 の qa が本物のタイマーで確かめて認めた。2026-12-15 回149 に PM が足した。宿題 H-038）：この式は本番を `timing.showOpen` ＋ 出場者の数 × `timing.perform` と数える（12組なら 1.8 ＋ 12 × 4.2 ＝ **52.2秒**）。画面（`screen-show.js`）は、最初の1組の `perform` までを `showOpen` 秒、そのあとの11組を `perform` 秒ずつ待つので、**全員が歌うまでの自動の秒数は 1.8 ＋ 11 × 4.2 ＝ 48.0秒**（測った値 48.1秒。早送りなら 16.0秒）。差の 4.2秒（最後の組の1回ぶん）は、画面では最後の組が歌ったあと「結果へ」を押すまでの時間（考える時間）になる。**式のほうが長い向き**なので、I5（1年 5分以内）には安全側で、式は直さない（`yearSeconds` はエンジンの数え方のまま。画面の秒数に合わせるかは M4 の演出で本物の長さを決めるときに見る）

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
- **出力と引数の細部（T-112・T-117。T-119 で足した。宿題 H-017 の (2)）**：
    - 引数：`--n N`（policy ごとの人数。既定は 4000＝`RECOMMENDED_N`）、`--quick`（300人で形だけ見る）、`--only I1,I3`（出す不変条件を絞る。測るのは全部で、最後の行も全部で数える）、`--workers N`（並べて回すスレッドの数。既定は CPU の数で 4 まで、1 なら並べない。**結果はスレッドの数によらず同じ**）。調整の途中は `--n 1000`、報告と qa の確かめは既定の 4000人（`docs/backlog.md` の T-113〜T-115 の完了条件5）
    - 出す順：見出しの行（policy ごとの人数と秒数）→ 人数が 4000人 未満なら「率は当てにならない」の注意の行 → 不変条件の表（I1〜I7）→ policy ごとの表（上の列）→ 参考の表（`balanced`・`popular` の2列。前借りした年・目標に届いた年・他局トップに勝った年・他局の4つ・最終評価 S/A/B/C/D・スポンサーの好調・不祥事・急な話が来た年・呼んだ年・1年あたりの降板の回数・打診が断られた割合・演出の前の残りの平均・在任年数の平均・1年目の平均視聴率・1年の秒数の平均）→ `未測定の理由:`・`不合格の理由:` の行（あれば）→ `結果:` の行
    - 不変条件の目標の数は `tools/sim.mjs` の `GOALS` に置き、`tests/engine/sim-goals.test.mjs` が企画書12節の表の数と照らす（上の「測り方の決まり」の宿題 H-003 の (3) のやり方）
- **T-120 から（D-033。2026-12-13 に PM が足した）**：参考の表のスポンサーの不祥事の行の見出しを「スポンサーの不祥事が起きた年（目安 2〜3割）」にする（`scandalYearRate`。前借りの行と同じ形の参考の目安。不変条件にしない。最後の行の数に入れない）。目安で見るのは `balanced` の列
- **T-151 から（D-042。2026-12-14 回80 に PM が足した）**：参考の表に2行を足す：「勇退を選べる年」（`retireYearRate`）、「勇退を選べる年があったプレイ（最初に選べた年に勇退すれば勇退で終わる）」（`retireRunRate`）。参考なので最後の行の数に入れない。PO が目安を決めたら、`retireRunRate` の見出しに「（目安 …）」を足す（前借り・不祥事の行と同じ形）。目安で見るのは `balanced` の列
- **T-153 から（D-041。2026-12-14 回90 に PM が足し、回93 に実装（`tools/sim.mjs`）に合わせて直した）**：参考の表に2行を足した：「育成スピンでランクが上がった割合（目安 30〜50%）」（`trainRankUpRate`。目安は D-044 の (4)）と、「育成スピンの役 大当たり/当たり/小当たり/はずれ」（`trainOutcomeDist`。**役の割合を1行に**「10.4/24.6/40.3/24.7%」の形で並べる。並びは `jackpot`・`win`・`small`・`miss`＝いまの `config.train.outcomes` の並び。`tools/sim.mjs` はこの4つのキーを決め打ちしているので、役を増やす・並びを変えるときは `tools/sim.mjs` の行も直す）。参考なので最後の行の数に入れない。目安で見るのは `balanced` の列

## 10. 変えるとき

この約束を変えるときは、PM の承認が要ります（`CLAUDE.md`）。足すだけなら PM が書きます。消す・意味を変えるときは、PO がシニアPMに相談して決めます（`docs/dev-plan.md` 6節）。変えたら、この文書と `docs/decisions.md` の両方を直してから、エンジンとUIの担当に伝えます。

2026-12-13 の書き直し（3節〜9.5節）は、企画書 0.2（D-010〜D-018）に合わせるための PO の依頼によるもの。消した約束（季節のスピン、12月のトラブルの抽選、`casting`・`trouble`・`season` の画面、1組1タップの本番、4.1節の20タップ）は、どれもエンジンに実装される前だった（`config.js` の名前の骨組みだけ。M1 の T-101 で直す）。

2026-12-13 の5節のおまかせ（`autoOffer`）の選び方の変更（「届く世代は見ない」→「届いていない世代があれば少なくとも1組」）は、**約束の意味を変える**。理由：ユーザーの決定 D-034（企画書5節＝0502df9）。T-105 で実装した中身は「暫定」で、この文書自身が「直すかは PO がユーザーに確かめる」と書いていた（宿題 H-018 の (2)）。画面はまだおまかせを使っていない（M2 から）ので、画面の側に直すものはない。PO の依頼で PM が書いた。シニアPMへの相談を省くかは PO が決める（PM の推奨：D-022 と同じく省く）。`balanced` と同じにしない決まり（5節・9.5節）は残す。

2026-12-13 回63 の5節の書き足し（T-120 の実装に合わせる）：ねらう世代の式（暫定の中身。dev-engine が変えてよいと書いていたところ）を「見込みでも届かない世代」に直した。あわせて、D-034 の「届いていない世代があれば少なくとも1組」を「**見込みで届かない世代があるときに1組**」と読む（PO の仮の判断 **D-036**）。いま届いていなくても見込みで届く年は世代の分を使わないので、約束の読みを狭める。シニアPMへの相談を省くかは PO が決める（PM の推奨：D-034 と同じく、ユーザーの決定の読み方なので省き、調整のあとの質問の束でユーザーに確かめる）。「`balanced` と同じにしない」は変えていない（世代を見るのは `generationPicks` 人だけ）。画面はまだおまかせを使っていない（M2 から）

2026-12-14 回80 の5節・3.1節・9.5節の書き足し（D-042。T-151）：勇退の条件の式に、config で切りかえる条件（`retireNeedsMet`）を1つ足した。`retireNeedsMet` が false なら前の式と同じなので、PM は**足す**と読んで書いた（式の形とキーは残り、`retireMinYears`・`retireNeedsBest` の値は config＝dev-engine の持ち場）。ただし、遊ぶ人から見た勇退の条件（D-008 の中身）は D-042 で変わる。ユーザーが直接決めたこと（U-13 の (b)）なので、意味の変更と読む場合も、シニアPMへの相談を省くかは PO が決める（PM の推奨：D-022・D-034 と同じく省く。`docs/backlog.md` の回80 の PO の判断 (3)）

2026-12-14 回85 の 2節・3.1節・3.2節・4節・4.2節・7節の書き直し（D-043。T-152）：**約束の意味を変える**。4節「`nextYear` のときに起きること」の (2) の「ギャラの相場は引き直す」（毎年 ±`singer.fee.spread` の乱数）を「動いたあとの人気・話題性と格から決め直す（乱数を引かない）」にし、(2) の乱数の順から歌手ごとの float（ギャラの spread）を外した（外すのは案。dev-engine が「引いて使わない」形にしたら回87 で直す）。あわせて、2節の `feeOf` の「年をまたいで引き直すとき」を消し、3.1節の `fee.spread` の意味を「生まれのときだけ引く個人差の幅」にした。理由：ユーザーの決定 D-043（U-19 の (b)。企画書3節＝efc6e4d）。毎年引き直すと、人気が上がってもギャラが下がる年があり、「育てて大物になるほど高くなる」にならない。扱い：ユーザーが直接決めたことなので、シニアPMへの相談は省く（PO の判断 **D-044 の (3)**。D-022・D-034 と同じ）。足したもの：守る約束の一覧（4節「ギャラの相場が毎年動く決まり」）、年の途中ではギャラを動かさない決まり（4.2節。T-151 までの実装も動かしていない。書いていなかった決まりを書いた）、歌手の個人差のキー（3.2節。案）。式・乱数の順・部品とキーの名前は暫定で dev-engine が決めてよく、守る約束（年をまたぐときだけ動く、人気・話題性・格が変わらなければ変わらない、人気の向きと格の向き、幅と刻み、`create` の state と1年目の乱数は変わらない、view の形は変わらない）とは分けて書いた。影響：2年目より後の乱数の順が変わる（float をやめる案のとき）ので、同じシードの2年目からの結果は T-151 と変わる。`create` と1年目は変わらない。画面はまだ歌手のギャラを描いていない（M2 から）ので、画面の側に直すものはない。view の `singer.fee` の形と意味（そのときの相場）は変わらない。保存（M3）はまだないので、古い state（個人差のキーがない歌手）を読む手当ては要らない

2026-12-14 回87 の 2節・3.1節・3.2節・4節の書き直し（T-152 の実装 8f2da3b に合わせる）：回85 で「案」「dev-engine が決めてよい」と書いたところを、dev-engine の報告と `src/engine/singers.js`・`growth.js` を読んで、決まった中身に直した。(2) の乱数の順は、回85 で消した float の位置に `next`（使わずに捨てる）を置く形になり、引く数と順は T-151 と同じに戻った（回85 の「2年目より後の乱数の順が変わる」は起きない。2年目からの結果が T-151 と変わるのは、ギャラの相場が変わって打診などが変わる分だけ）。部品（`feeAt`・`drawFeeJitter`、`feeOf` は形を残す）と個人差のキー（`feeJitter`）は、回85 の案の名前のまま。4節「ギャラの相場が毎年動く決まり」の比べ方（相場を決めた時どうし＝年の始めどうし）は、D-043 の「今年育てた歌手は翌年から上がる」から読める比べ方を、書いていなかったので書いた（`result` と次の年の始めで比べると、年の途中の伸びが翌年の相場に入るので、人気が下がって見えて相場が上がる歌手が出る。dev-engine の測りで 522 人中 37 人）。どれも回85 で決めた意味の変更（D-043）の中身を確かめて書いたもので、新しく消した約束・意味を変えた約束はない

2026-12-14 回90 の 3節・3.1節・3.2節・4節・4.1節・4.2節・5節・6節・7節・9節・9.5節の書き足しと書き直し（D-041。T-153）：**約束の意味を変える**ところがある。(1) 4.1節の何も起きない年の最少のタップを 13 → **19** にした（育成スピン3回 × 2タップ）。(2) 4.2節の「予定のイベントは毎年かならず開く」の一覧を8個 → **11個**にした（`trainSpring`・`trainSummer`・`trainAutumn`）。あわせて、育成スピンの日は勝手に起きるものと勢い・人気の上下の抽選をしないので、**1年目から乱数の順が T-152 と変わる**（同じシードでも1年目からの結果が変わる。`tests/engine/` の1年目の乱数の固定の値も変わる）。(3) 3節の予定のイベントの行に3つ足した。これまで「予定のイベントのキー ＝ それが開く phase の名前」だったのが、育成スピンの3つは**どれも phase `train`** を開くので、同じでなくなる（どこでどちらを使うかは 3節の注。`eventOpened.key`・`eventClosed.key`・`state.event.key` は phase の名前、`next.key`・`state.done`・`config.events`・`calendar.eventDates` は予定のイベントのキー）。(4) 3.1節の `calendar.eventDates` を11個にした。理由：ユーザーの決定 D-041（U-31 の (b)。企画書2節・5節・11節・13節＝efc6e4d。D-017 を置き換える）。扱い：ユーザーが直接決めたことなので、シニアPMへの相談は省く（PO の判断 **D-044 の (3)**。D-022・D-034 と同じ）。足したもの（意味の変更ではない）：phase `train`（4節）、操作 `spinTrain` と `actions()` の `train` の行と「育成スピンの決まり」（5節）、イベント `trainSpun`（6節）、view の `train`（7節）、config の `train`・`timing.trainSpin`（3.1節）、state の `train`・`counts.spins.train`（3.2節・9.5節）、画面 `train` と見本（9節）、2つの AI の育成スピンの決め方（9.5節。D-044 の (1)）、`yearRow` の `trainSpins`・`trainRankUps`・`trainOutcomes` と stats の参考 `trainRankUpRate`・`trainOutcomeDist`（9.5節。目安は D-044 の (4)）、秒数の `spins.train × timing.trainSpin`（9.5節）。変えないもの：`nextYear` のときに起きることと乱数の数と順（4節の (1)〜(7)。(2) は T-152 の between → between → between → next を捨てる）、ギャラの相場は年をまたぐときだけ動く（D-043。育成スピンで動かさない）、`create`（乱数を足さない）、ほかの phase の操作とイベントと view の形。実装はまだない（`Dopa.uta` にも `Dopa.engine` にも phase `train` はない）。決まっていない中身（日付は D-044 の (7) の暫定、役のキーと確率と幅、config のキーの形、state の形、乱数の順の細部、view の文、`trainSpun.changes` をいつも2行にするか、2つの AI の決め方の細部、`yearRow` の名前）は「暫定」「dev-engine の案」と印を付けた。dev-engine が T-153（回91）で決めて報告し、PM が回93 で実装に合わせて直す（T-152 の回85 → 回87 と同じ形）。画面はまだ育成スピンを描いていない（M2 から。見本の案は 9節）ので、画面の側に直すものはない。保存（M3）はまだないので、古い state（`train` のキーがない）を読む手当ては要らない

2026-12-14 回93 の 2節・3節・3.1節・3.2節・5節・6節・7節・9.5節の書き直し（T-153 の実装 3cf7cb3 に合わせる）：回90 で「暫定」「案」「dev-engine の案」と書いたところを、dev-engine の報告と `src/engine/train.js`・`uta.js`・`sim.js`・`config.js`・`rng.js`、`tools/sim.mjs` を読んで、決まった中身に直した（T-152 の回85 → 回87 と同じ形）。形と名前は、どれも回90 の案のまま決まった（`state.event` に足したキーの名前 `scheduled` と、`Dopa.train` の部品の名前は、回90 が dev-engine に任せていたところ）。**5節「育成スピンの決まり」の乱数の段落の誤りを直した**：回90 の「`Dopa.rng.between` は幅が1つでも1つ引く」は、いまの `Dopa.rng`（T-101 から、`between(min, max)` は max ≤ min のとき乱数を引かない）と合わない、PM の書き誤り。守る約束（`spinTrain` 1回で引く数は決まっている、はずれでも上限で止まっても同じ数を引く、順は 役 → 人気の幅 → 話題性の幅）は変えず、それを満たす引き方（`train.js` の `drawIn`：`next()` を必ず1回）を書いた。`Dopa.rng.between` の意味は変えていない。どれも回90 で決めた意味の変更（D-041）の中身を確かめて書いたもので、新しく消した約束・意味を変えた約束はない。暫定のまま残したもの：降板した歌手も秋の育成スピンで選べること（PO の判断。回96 で PO が決め直す）、育成スピンの日（D-044 の (7)）、役の確率と幅の値（T-154）、確率が歌手によらないこと・上げるのが人気と話題性だけであること（D-044 の (7)）

2026-12-14 回114 の 2節・3節・3.1節・3.2節・7節・8節・9.5節の直しと付録の削除（T-201。D-009）：消した約束は、M1 のあいだだけの仮の名前空間 `Dopa.uta`（2節の表と注、3節の「M1 では `Dopa.uta` と読む」）、`Dopa.slot`、`Dopa.util` のランクの関数、`Dopa.sim` の見本の形（`playOne`・policy なしの `many`・`stats`）、8節の「いまの実装」（見本の format 1）、付録「見本のゲームの約束」。どれも D-009 と M2 の材料（`docs/backlog.md` の「見本のゲームの片付けの計画」）で、差し替えの回に消すと決まっていた見本のゲームと仮の名前の約束で、ドパ歌の約束ではない。ドパ歌の入口4つと `yearSeconds` の形と意味、view・actions・イベント・state の形、`toBest`・`mergeBest`、8節の `{ format: 2, best, run }` の形は変えていない（`Dopa.uta` と書いていたものを `Dopa.engine` と書いただけ）。8節の `serialize`・`parse` の細部（null・undefined、空文字、キーがないとき、余分なキー）は、8節が「読めた分を返し、broken で知らせる」としか書いていなかったところを、T-201 の実装と回113 の qa の判断で決めて足した（足しただけ）。なので、シニアPMへの相談は要らないと PM は読んだ

2026-12-15 回128-1 の 2節・3節・7節・9節の書き足しと書き直し（宿題 H-033。T-204 の実装 9848dd7 と T-205 の実装 321de62 に合わせる）：消した約束・意味を変えた約束はない、と PM は読んだ。理由：(1) 2節で `Dopa.util` から `show`・`average`・`logistic`・`keyed` を外したのは、2節の注のとおり「エンジンの中の部品で UI からは呼ばない、名前と引数は dev-engine が変えてよい」もので、T-204 で消すと決まっていた（宿題 H-030）。(2) 2節の `Dopa.train.view` の2つ目の引数と `Dopa.train.rows`、`createRoster` の2つ目の引数、`shortfallCut` を `generationPick` が呼ぶことは、エンジンの中の部品の細部（引数は省けば前と同じ。式と結果は同じ＝T-204 の sim が同じ数）。(3) 3節「`longNames` の決まり」と 7節「view の書き足し（T-204）」は、回121 の約束の項目・形・意味のまま実装されたので、実装で決まった細部（丸めない、どこにだけ入るか、どの関数で出すか、配り方）を書き足しただけ。(4) 9節「画面の作りの形」は、9節の頭のとおり **UI の中の約束**（dev-ui が変えてよく、PM が写す）で、エンジンとの約束ではない。「`app.js` を変えるのは PROVISIONAL の1行だけ」を「共通の道具を足せる」に広げたのは、T-205 で `ui.eventHead`・`ui.findAction` を足したことを回127 の qa が合格にした事実に合わせたもの。広げた範囲には「いまある道具を変えない・消さない」を付けたので、`tools/shot.mjs`・e2e が読む約束（9節の表の `listScreens`・`listPresets`・`registerSelfTest`・目印）は変わらない。なので、シニアPMへの相談は要らないと PM は読んだ

2026-12-15 回149 の 4.1節・9節・9.5節の書き足しと書き直し（宿題 H-038。T-206〜T-210 の実装 a57293a・eaa0bb8・34af263・4afbcc7・71cef39 に合わせる）：**消した道具**は `PROVISIONAL`（と `PROVISIONAL_POLICY`）・`ui.provisionalPhases()`、**動きが変わった道具**は `ui.route()`（T-210 から操作を出さず、画面のない phase は例外）。どちらも 9節の頭のとおり **UI の中の約束**（dev-ui が変えてよく、PM が写す）で、T-210 の完了条件4と回128-1 の「`app.js` を変えてよい範囲」の 1 で、消すと前もって決めていた例外。`tools/shot.mjs`・e2e が読む約束（9節の表の `listScreens`・`listPresets`・`registerSelfTest`・目印・URL の引数）は変わらない。足した道具（`ui.run`・`ui.primaryRow`・`ui.at`・`ui.openAt`・`ui.presetAt`・`ui.findActionWith`・`ui.onNewGame`・`ui.pace`・`ui.newYearNotice`・`ui.fmt.points`、`ui.drive` の任意の引数 `pick`、`ui.showRun`）は、どれも足しただけか、画面のファイルの中にあったものを名前と動きを変えずに `app.js` に移したもの（回131〜147 の qa が、前の画面の見本の画像が `cmp` で同じことを確かめた）。`FAST_FORWARD` の置き場所（`screen-year.js` → `app.js` の `ui.pace`）は値（3）と意味が同じで、置き場所の直し。画面と見本の表は、M2 の計画の表を実装（44対象）に合わせたもので、見本の名前はどれも計画のとおり。9.5節の本番の秒数は、エンジンの `yearSeconds` の式を変えず、画面との数え方の違いを書いただけ。エンジンと UI の約束（3節〜8節の入口・操作・イベント・view の形と意味）は変えていないので、シニアPMへの相談は要らないと PM は読んだ

2026-12-15 M3 の計画の 4.1節・7節・8節・8.1節・9節の書き足し（案。実装はまだない。〔回182 で実装に合わせて確定した。下の段落〕）：足したもの＝4.1節の知らせのある4月1日の注（UI だけの操作。エンジンの約束ではない）、7節「view の書き足し（M3。T-301）」（view に足すだけ。乱数を引かない）、8.1節（`toRun`・`resume` は 8節が「作るのは M3」と前から名前と形を決めていたものの細部。画面の分は 9節の頭のとおり UI の中の約束）、9節の見本の表の3行。**意味を変える案が1つ**：8節の D-004 の段落の「プレイが終わったら（`finish`）`run` を消す」を「ending に着いたとき（`gameOver`）」に直す。理由：宿題 H-040 の (2)（ending で閉じると最高記録が残らない）と同じ時点にそろえ、終わったプレイの `run`（その年の4月1日）が残って「続きから」で終わった年をやり直せることを防ぐ。`run` はいままでいつも null で、この文の実装はまだない（画面にも道具にも、この時点に頼るものがない）。なので、シニアPMへの相談は要らないと PM は読んだ（決めるのは PO。`docs/backlog.md` の M3 の PO の判断 (4)）。あわせて、9節「画面を動かす入口」の `ui.act` の「`finished` で最高記録を保存する」も `gameOver` に移る（UI の中の約束。T-304 の dev-ui の報告を見て回182 の pm が 9節を直す）

2026-12-15 回182 の 3.1節・3.2節・4.1節・7節・8節・8.1節・9節の直し（T-308 の記録。M3 の案の印を外した。T-301〜T-307 の実装 0e1bf2d・7f382b4・44c1fd4・04798e9・f093305・46bd6a0・705c0f6 に合わせる）：**意味を変えたもの**は2つで、どちらも前もって決めていたもの。(1) 8節の D-004 の段落の「プレイが終わったら（`finish`）`run` を消す」を「ending に着いたとき（`gameOver`）」にした（M3 の計画の段落（下の1つ前）で案として書き、PO が D-050 (4) で決め、T-304 で実装した）。(2) 9節の `ui.act`：`finished` で `saveBest` を書くのをやめ、`yearStarted` で `saveRun`、`gameOver` で `saveEnd` を書き、守りが効くときは例外と `rejected` で null を返す（D-052 (1)・D-053 (1)。9節の頭のとおり **UI の中の約束**。守りが効かない確かめる起動では、前と同じく例外を投げる）。あわせて 9節の `ui.newYearNotice` を描く `year` の動き（知らせで止め、「▶ 進める」でだけ消える）は H-040 の (1) の PO の判断のとおり、4.1節のタップの数は D-051（ユーザーの返事）の実測に直した。**足したもの**：3.1節の `storage.stateVersion`、8.1節の `toRun`・`resume` の細部（8条件、数の比べは厳密、46キーの値の種類、試しに動かす確かめ方と限界、`v` を上げる決まり。8節が名前と形を前から決めていたものの細部で、案より厳しくした分も「読めないものを null にする」の範囲）、`ui.store` の `loadRun`・`saveRun`・`clearRun`・`saveEnd`、9節の `ui.startGame`・`ui.resumeGame`・`ui.abandon`・`ui.app.live`・`ui.app.abandoned`・`ui.titleRun`・`ui.pickCost`・`ui.phraseParts`・`ui.phrases`、7節の (m1) (m2) の細部と (v1) の注、見本の表の3行と「M3 で決まった見本」。**書き誤りを直したもの**：7節 (m2) の「丸めない」（実装と (v3)〜(v6) は 0.1億円に丸める。回156 の qa）。エンジンの入口・操作・イベント・view の項目の意味と形（3節〜7節）と、`tools/shot.mjs`・e2e が読む 9節の表の約束（`listScreens`・`listPresets`・`registerSelfTest`・目印・URL の引数）は変えていないので、シニアPMへの相談は要らないと PM は読んだ。コミットは PO（回182）

2026-12-15 M4 の計画の 3.1節・4.1節・7節・8.2節・9節・9.5節の書き足し（案。実装はまだない。〔回221 で実装に合わせて確定した。下の段落〕）：足したもの＝3.1節の `timing` の5つのキーと `sound.tunes`、4.1節の M4 の演出でもタップを増やさない注と `FAST_FORWARD` を config に移す案、7節「view の書き足し（M4）」（view に足すだけ。乱数を引かない）、8.2節の `Dopa.save.newBest`（足すだけ。保存の形と state を変えない）、9節「演出・音・振動（M4）」（UI の中の約束）、9.5節の M4 の注（式を変えない）。消した約束・意味を変えた約束はなかった（`ui.pace.fastForward` は名前と意味のまま、値の置き場所だけが config に移る）。コミットは PO（回184。D-056 (10)）

2026-12-16 回221 の 3.1節・4.1節・7節・8節・8.1節・8.2節・9節・9.5節の直し（T-410 の記録。M4 の案の印を外した。T-401〜T-409 の実装 4d284ee・d4fdd11・0fb3038・4b8e654・cebc0b3・98b1c9f・dfc1ea1・070e33d・0091277 に合わせる）：**足したもの**：3.1節の `timing` のキーの並びと「秒数として回さない」注、T-409 で値を固定したこと。7節 (n1) の式（`id` の符号の和 % `tunes` ＋ 1）と (n2) のキーの並び。8.1節の `resume` の入れ子の形の検査（T-409。D-052 (2) が任意の安い守りとして宿題 H-043 に回していたもの。読めないものを null にする範囲が広がっただけで、読める run は前と同じ＝T-303・T-305 のテストと通しプレイ1万回の毎年の往復が合格）と、`COUNT_STEPS`・`COUNT_SPINS` の決まり。8.2節の読めない `prev`・`best` の決まり（案の「前が null なら true」を、`mergeBest` と同じ比べ方として書き足した）と画面の `ui.app.record`・`ui.recordNews`。9節の入口（`ui.motion.active`・`begin`・`end`、`ui.reel.cancel`・`spinning`・`spin` の `opts`、`ui.sound.created`・`tapped`・`names`・`cue` の戻り、`ui.music` の `keys`・`maxSeconds`・`range`・`compose` の戻り・`play` の動き、`ui.vibe.supported`・`patterns`、`ui.store` の `prefsKey`・`applyPrefs`・`togglePref`、`ui.titleFace`、`ui.yearRun.state().flash`、`ui.showRun` の書き足し）、演出と音・振動の表、画面ごとの目印、M4 の11見本とシード、M4 で足したファイル、`ui.phrases` を使うところ、`ui.bottomButtons` の比べ方。9.5節の T-409 の記録と、式と画面の数え方の違い。**案から実装で変わったもの**：(1) 9節の「`ui.titleRun` に面の状態を持つ」（案）は、実装で別の `ui.titleFace` になった（`ui.titleRun` の意味は M3 のまま。案の文の書き直しで、実装の前に何も頼っていなかった）。(2) 9節の `ui.music.compose` の戻りの形は、案の `{ bpm, length, notes }` にキー（`genre`・`tune`・`step`・`bars`・`backing`・`drums`）が足された（足しただけ）。(3) 4.1節に、本番の最後の組のリールのあいだだけ主ボタンが「結果へ」の例外を書いた（FX3 の例外。タップの数は変わらない。PO の判断 D-057 (1)）。エンジンの入口・操作・イベント・view の項目の意味と形（3節〜7節）と、`tools/shot.mjs`・e2e が読む 9節の表の約束（`listScreens`・`listPresets`・`registerSelfTest`・目印・URL の引数）は変えていないので、シニアPMへの相談は要らないと PM は読んだ。コミットは PO（回221）

2026-12-19 M6 の計画の11節の書き足し（案。実装はまだない）：**約束の意味を変える案**が2つある。(1) 11.3 の (r1') `plan`・`sponsor`・`stage` を開いたときにおすすめを選んだ state で始める（4.1節の `plan` 3タップと5節の `actions()` の `plan` の行の意味が変わる）。(2) 11.5 のスポンサーの縛り（`condition` を `binds` に替える、`missPenaltyRate`・`sponsorChecks` をなくす、指名の歌手への打診は必ず承諾、`offer.rows` の並びで指名の歌手が先、`stageBan` の演出は選べない、発表・曲順の `proceed` で撤退が起きる、スポンサー営業から先の乱数の順が変わる）。理由：企画書15.3・15.6（ユーザーの issue #1・#7。PO 2026-12-19）。ほかの案（11.1 の値、11.2・11.4 の view、11.3 の `recommended`・`notice`、11.5 の `nominatedBy`・`breaks`・`policy.binds`・`sponsorBroken`）は足すだけと PM は読んだ。PO がシニアPM に相談して決める（`docs/backlog.md` の M6 の回301）

2026-12-24 の 12.9 の書き足し（企画書16.8・D-086。案。実装はまだない）：**約束の意味を変える**。(1) 春：操作 `pickBooking`・`clearBooking` をなくして `toggleCandidate`・`pickTier` に、`booking.rows` を顔ぶれの全員から5行×3枚に、`proceed` を2段（回す → 閉じる）に。(2) 秋：`offer.rows` を顔ぶれの全員から空いた枠ごとの3枚に、`release` を `offer.booked` へ。頼めるのは札の歌手だけ。(3) sim の2つの AI の選び方（T-703 で「変えない」とした決め方）。(4) 乱数を引く順（会議の1回目の `proceed` で組の数だけ増える）。理由：ユーザーの決定 D-086。

2026-12-24 の 11.3・11.4・11.5・12節・9節・9.5節の直し（T-609・T-707〜T-708・T-716〜T-719 の実装に合わせる）：上の段落の形で作った。**計画の案から変わったもの**：(1) `spins[].reach` は外れのリーチだけ、`counts.spins.bookingReach` は当たりも入れて数える。`timing.bookingGap` を足した。(2) `demands[].ok` は春も秋も `cards.plan`（本当に果たせるか）で決める。(3) 出演の要求の値の上限に「去年の約束を破られた歌手を除いた人数」を足した（12.5）。(4) 札を選ぶ順の「1行に同じ種類を固めない」は「ほか」の中だけにし、保留・引退宣言・今年の話題は必ず札に出す。(5) 断られた札が替わる例外を3つ決めた（F2。F4 で保留だけのときは PO が認めた）。(6) 約束の最後の1人の決まりを「抜けると果たせなくなる人」まで広げた。(7) `openSlots` は一覧でなくひな形。(8) `labels[].offerText`。(9) 目立つ行（`alert`）は D-085 で絞った。(10) 11.5 の案（必ず承諾・`orderSlot`・`offer.breaks`）は作らなかった。(11) おすすめの決まり（11.3 (r1)）を回454-1 で作り直した。

2026-12-26 の 12.11 の書き足し（企画書16.10・D-090。案。実装はまだない）：**約束の意味を変える**：操作 `pickTier` をなくして `pickTactic` に、`booking.recommended` の決め方（使える額 `share`・`soloTiers` → 作戦の「おすすめ」）、`autoOffer` の選び方（世代の分は1人だけ → 足りない世代があるあいだずっと）、`sim.styles` の `favorite`・`longshot` → `safe`・`big`。**足すだけ**：`Dopa.engine.board`・`boardChange`、`booking.tactics`、札の `cost`・`fit`・`reach`、`offer.rows[].recommended`、`show.avg`・`performed.avgAfter`、`config.forecast`、`tools/sim.mjs --forecast`。

2026-12-27 の 13節（M8。企画書17.7・D-106）は、**約束の意味を変える・消す**。シニアPM の相談は回567-1 で済み、結果は D-108（13節に写した）。食い違うときは 13節が正

## 11. M6 の約束の案（テストプレイからの改善。2026-12-19 PM。**案**）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

企画書15節（issue #1〜#7。2026-12-19 PO）のための約束の**案**（**11.3 (r1)・11.4・11.5 は 2026-12-24 に実装に合わせた**。ほかの節も実装は済んでいて、食い違えば実装の頭の注が正）。M6 の記録の回（`docs/backlog.md` の M6 の割り当て表の回362）の pm が実装と報告に合わせて「案」の印を外し、関係する節（3.1節・4.1節・5節・7節・9節・9.5節）に書き写す。名前は案で、dev-engine が変えたら報告に書く。

**印**：【足す】＝いまある値の意味と形を変えない。【変える】＝約束の意味を変える・消す（10節。PO がシニアPM に相談して決める。M6 の割り当て表の回301）。回301 の相談の結果は D-066 と、11.1・11.5 に写した（回302。2026-12-19）。

どの案にも共通：view と `actions()` は乱数を引かず state を書き換えない（M1 の C6）。保存の形の版 `v` は 1 のまま（保存は年の始めだけで、下で足す state のキーは年の始めには空か既定の値。8.1節の形の検査に足すだけにし、M5 の形の保存も読めること）。

### 11.1 顔ぶれと出場の数（企画書15.1。T-602。D-066）

- 【足す・値】`config.singer.roster.perGenre` は合計16組。内訳は**古いジャンル寄り**（企画書15.1 の例：演歌2・歌謡曲3・90年代3・2000年代2・2010年代2・2020年代2・今年2。仮。各ジャンル2以上。sim で決める）。`config.growth.roster`（年の始めの人数の幅）・`debut`（`count`・`genreBase`・`deficit`）は、16組前後に保ち、デビューで内訳が新しいジャンルへ戻っていかない値（dev-engine の案。sim の参考の行で年の始めの人数と内訳を見る）
- 【足す・値】`config.cast.perTeam` は **4**（出場は計8組。回301 のシニアPM の見積もりで、各組5組では I3 が約0になるため。D-066）。4節の `offer` の `proceed` の条件、5節の「`perTeam` × 2」、7節の `offer.need`・`announce.teams`・`order.slots`・`show.slots` の数は、この値から決まる（式は変えない）。トリ・大トリはいまと同じ「最後の2組」（3.1節の T-301 (m1)）
- 【足す・値】`config.show.shortfall.need` は出場の数に比例させる（2.0 × 出場の数 ÷ 12 の ±0.15。8組なら 1.18〜1.48）。`strength`・`floor` は変えない
- 予備の案（B案。D-066）：3回の調整で I1〜I7 がそろわなければ、顔ぶれ19組・`perTeam` 5（計10組）に切りかえる（PO が決める）。そのときは回362 の pm がこの節を書き直す
- この文書の例の「12組」「11組」「6組ずつ」は、回362 の pm が「`perTeam` × 2」の言い方に直す（約束の意味は変えない）

### 11.2 歌手の見せ方とテーマに合うか（企画書15.2・15.5。T-603）

```js
singer = { …（7節のまま）,
  genreShort,              // (q1) ジャンルの短い字（config.genres[].short。演・歌・90・00・10・20・今）
  rank,                    // (q2) ひと目のランク（G〜S の字。config.singer.ranks の境目。何のランクかは PO の判断 (5)）
  blurb,                   // (q3) キャラ付けの一文
  themeFit                 // (q4) 今年のテーマに合うか（テーマを決める前は false）
}
policy: { theme: { id, name, favors } | null, host: { id, name } | null, target, line, binds: [] }   // (q5) どの phase でも
plan:   { themes: [{ …, effects, favors }], … }                                                   // (q6)
```

- 【足す】(q1) `genreShort`：`config.genres` に `short` を足す。色は画面がジャンルのキー（`genre`）で決める（色は view に入れない）
- 【足す】(q2) `rank`：1つのランクの字。`config.singer.showRanks` が false なら null
- 【足す】(q3) `blurb`：ジャンル・格（初出場・常連・大御所）・目立つ数値（人気・歌唱力・勢い・安定度のいちばん高いもの・低いもの）から、`config.singer.blurbs` のひな形で作る一文。**乱数を引かない**（同じ歌手・同じ数値なら同じ文）。架空で、実在の歌手を思わせない（`tools/check-words.mjs` に通る）。長さの上限は config に置く（案：全角24字まで＝幅320で2行まで）。名物歌手は固定の文（11.7。企画書15.2a）
- 【足す】(q4) `themeFit`：企画会議でテーマを決めたあと（`plan` を閉じたあと）、そのテーマの `effect` に当てはまる歌手なら true。当てはまる＝ `effect.generations` にその歌手の**いちばん強く届く世代**（5節の代役の候補の「いちばん強く届く世代」と同じ式）が入る、または `effect.grade`・`effect.buzz` の `genres` にジャンルが入る、または `tiers` に格が入る。phase `plan` のあいだは、いま選んでいるテーマで出す（選び直すと変わる）
- 【足す】(q5) `view.policy`：今年の方針。`line` は画面にそのまま出す1行の文（例「テーマ：涙と感動の名曲（50代以上・演歌/歌謡曲が強い）｜司会：早瀬あかり｜目標 28.0%」。テーマを決める前は `config` の「テーマはまだ決めていない」の文）。`favors` は「だれに効くか」の短い文。`binds` はスポンサーの縛り（11.5。T-612 までは空）
- 【足す・文】(q6) `plan.themes[].effects`（config の `effectTexts`）を「これを選ぶと何が有利か」が分かる文に直し、`favors` を足す。数値（`effect`）は変えない
- 確かめ方（T-603）：sim の出力が前と一字も同じ（乱数を引かない・足すだけ）。7ジャンル×3格で `blurb` が作れて上限に収まる。`themeFit` がテーマごとに定義どおり

### 11.3 タップを減らすための既定と知らせ（企画書15.3。T-606）

```js
plan:    { …, recommended: { theme, host, reason } }          // (r1)
sponsor: { …, recommended: { ids: [id], reason } }            // (r1)
stage:   { …, recommended: { ids: [id], reason } }            // (r1)（booking は 12.9）
notice:  { only, holdSec } | null                             // (r2) どの phase でも。(r3) で phase を足す（T-619）
{ type: 'autoCut' }                                           // (r4) cut：おまかせで削る（T-619）
```

- 【足す】(r1) `recommended`：その画面の「おすすめ」と、一言の理由（`reason`。`config.recommend.texts`）。**本筋の乱数（`state.rng`）を引かない**。`config.sim` も sim の AI も読まない（おすすめが最善だと、企画書 I3「判断に腕が出る」が成り立たない。PO の判断 (2)）。残りの予算で払える（企画会議・スポンサー営業・演出の発注のおすすめだけで `cut` に入らない）。決まり（回454-1。値は `config.recommend`。出演交渉のおすすめは 12.9）：
    - **テーマ**：合う歌手（`themeFit`）がいちばん多いもの。同じ数なら**くじ**（シードと年から作る別の流れ。同じシードの同じ年なら同じ。1年目はどのテーマも同じ人数なので、いつもくじ）
    - **司会**：残り × `host.share`（0.35）までの出演料で、いちばん効く（`boost` の大きい）人。同じなら安い人。1人もいなければ、いちばん安い司会
    - **スポンサー**：協賛の**大きい2社**（`sponsor.max`）。人気が顔ぶれの下半分（`weakFrom`）の歌手を指名する会社は、協賛を `weakCost`（3.5億円）少なく見て比べる。縛りで会社を外すことはしない（春の候補で必ず果たせる＝12.9 の K4）
    - **演出**：禁止された演出を除き、安い順に、合計が残りの**9割**（`stage.share`）に収まるあいだ足す
    - ねらい：主ボタンだけで進める人の5年続投が 20〜35%（9.5節の遊び方 `mainButton`）
- 【変える】(r1') **開いたときに、おすすめを選んだ状態にする**：`plan`・`sponsor`・`stage` は開いたとき（phase に入ったとき）に `recommended` を選んだ state で始まる。だから開いた直後の `actions()[0]` は `proceed`、`plan.blockers` は空（いまは「テーマを選んでいない」から始まる＝4.1節の `plan` 3タップ、5節の `actions()` の並びの `plan` の行の意味が変わる）。選び直しは自由（`pickTheme`・`pickHost`・`toggleSponsor`・`toggleStage` はいまのまま）。`booking` も同じ（12.9。開いたときに選ぶ phase は `config.recommend.preselect`）。`order` の最初の曲順はいまと同じくエンジンが作る（それが曲順のおすすめ）。`announce` の最初の組み分けも同じ
- 【足す】(r2) `notice`：いまの phase が**知らせだけ**（企画書15.3：押せるのが「OK」「次へ」だけ）で、止める画面にしないものなら `{ only: true, holdSec }`。当てはまるのは：`news` の好調（`boom`）、`budget` の回したあと、`booking` の回したあと（12.9。T-716）と (r3) の3つ（`config.notice.phases`）。`holdSec` は `config.timing.noticeHold`（2.5秒）。それ以外は null。画面は `only` のとき、年の進行の上に短く出して、`holdSec` 秒か次のタップで `proceed` を出す（`proceed` は画面が出す。エンジンはいまと同じく `proceed` で閉じる。取り返しのつかない知らせ（`result`）と選択が要るもの（`trouble`・不祥事の `news`・`guest`・`cut`）は `null` のまま止める。`cut` は0を割っているあいだ。0以上に戻ったあとは (r3)）
- 【足す】(r3) **知らせだけの画面を3つ足す**（回320-1 のタップの手当て。T-619。PO の判断 (k2)）：(a) `offer` の出場者がそろったあと（`releaseBooking` を除いて `actions()` が `[proceed]` だけ。**出演の要求が足りないままそろっても止めない**＝縛りの判定は発表の確定）、(b) `show` の全員が歌ったあと（`view.show.done`）、(c) `cut` の残りが0以上に戻ったあと（`actions()` が `[proceed]` だけ）も `{ only: true, holdSec }`。どれも、押せるのが「決めて先へ」「結果へ」だけの画面（企画書15.3 の1つ目の決まり）。そろう前・歌っている途中・0を割っているあいだは null（判断の場面なので止める）。画面は T-620
- 【足す】(r4) **`autoCut`**（おまかせで削る。T-619。PO の判断 (k3)）：`cut` で残りが0を割っているあいだだけ `actions()` に出る（**並びはいちばん後ろ**。`actions()[0]` は前と同じく点のいちばん小さい削り方）。「`view.cut.options` の先頭（4.4節の並び）を実行する」を残りが0以上になるまで繰り返す。結果（state・`budget.lines`・イベントの並び）は先頭の `cut` を1つずつ続けて出したときと同じ。乱数を引かない。前借りしか残っていなければ前借りする。sim の2つの AI は使わない（I3 の測り方は変わらない。削り方の選び方は AI の `decideCut` と同じだが、ケチ進行は戻すための操作で、5節の「おまかせを最善にしない」の考えには当たらない＝回320-1 の PM の判断）。5節の操作の一覧と `actions()` の並びの `cut` の行には、回362 の pm が写す
- 【足す・秒数】`config.timing.noticeHold`。sim の1年の秒数（9.5節「秒数の数え方」）に、知らせだけで自分で戻る待ち（回したあとの予算会議・出演交渉、好調。T-619 から打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあと）の分を足す（I5）
- **好調の phase は残す**（エンジンは `news` を開くまま。止めない形にするのは画面）。こうすると乱数の順・イベントの並び・保存・通しテストの phase の流れが変わらない（PM の案。phase を開かずに履歴の行だけにする案は、5節・6節・通しテストを広く変えるので採らない）
- 確かめ方（T-606）：sim の出力が前（T-603 のあと）と I5 の行（と秒数の参考の行）のほかは一字も同じ（sim の AI は、開いたときに選ばれているものを自分の選び方に合わせて外し・足すので、決まるものは前と同じ）。`recommended` がおすすめの決まりどおりで、balanced の選択と同じでない年がある（同じ年の割合を報告）

### 11.4 履歴の大事さ（企画書15.4。D-085。T-609。2026-12-24 実装に合わせた）

```js
feedItem = { day, dateLabel, kind, text, delta, major, alert }   // state.feed・fed の items・view.feed で同じ形
// view.feed の月の見出し（kind 'month'）だけ minorCount も持つ（state には持たない）
```

- `major`（主な話か）と `alert`（目立たせるか）は**行を作ったときに決め、あとで変えない**（あとで声がけ・出場が変わっても同じ）。種類ごとの既定は `config.feedKinds[]` の `major`・`alert`
- **`major`**：既定は `money`・`event`・`trouble`・`month` が true、`world`・`singer` が false。`delta` が null でない行はいつも true。既定と違うのは次の3つ
    - (a) `singer` の勢い・人気の上下のうち、声がけした・出場が決まった・保留（**打診を閉じるまで**）・契約した会社の指名の歌手の行は true（活動自粛・ほかの場での引退・降板で、今年もう来ない指名の歌手は除く）
    - (b) 急上昇と引退宣言は、だれでも true
    - (c) 日ごとの予定の行（`calendar.dailyNotes`。リハーサルなど）は `event` でも false
- **`alert`**：自分で決めていないのに起きた困りごとだけ true（D-085）：`trouble` の全部（軽いトラブル・活動自粛・降板の手当て。既定）、引退宣言、縛りを破った知らせ、スポンサーの不祥事（代わりが見つかっても）、予算会議で**前の年の差し引きがあった**行（`penalty` > 0。差し引いても合計が増える年も）。自分で決めた支払い（司会・声がけ・ギャラ・演出・急な話・調整費・取り消し）とケチ進行は、`delta` が負でも false。`major` が false の行はいつも false
- 月の見出しの行は `major` true・`alert` false・`minorCount`（その月の `major` が false の行の数。0 もある）。画面は「ほか○件」に使う
- 1年に流れる主な話の数の目安は 31.6 行以下（`docs/qa/feed-count.mjs`。T-609 のとき平均 25.5 行）

### 11.5 スポンサーの縛り（企画書15.6。**正は 12.5**）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

T-612 の案（条件を `binds` に替える。指名への打診は必ず承諾、曲順の要求 `orderSlot`、`offer.breaks` など）は実装せず、T-707 で 12.5 の形にして作った。印 (t1)〜(t9) の約束は 12.5 にある。

### 11.6 画面だけの約束（M6。エンジンの約束ではない）

- 歌手の印（顔・ジャンルの印・ランク・持ち味の札・★テーマ・指名。顔と持ち味は 11.7、企画書15.2a）と、くわしく見るシートは、画面の共通の部品で描く（T-604）。狭い画面（本番のグラフ、結果の表など）は 顔・ジャンルの印・ランク までの形でよい。顔は view の `face` の番号からドット絵を描く（外部の画像を使わない。同じ番号なら同じ絵。色はジャンルのキーで決める）。名前を出すところでは必ず印を付ける（自己テストで見る）。シートは view の `singers` から描く（画面で数値を作らない）
- くわしく見るシートを開く・閉じるのは画面だけの操作で、エンジンには届かない。開くのは任意で、企画書 V2 のタップの数に入れない
- 知らせだけの画面（11.3 の `notice.only`）で画面が出す `proceed`、年をまたいだ知らせ（9節 `ui.newYearNotice`）を止めない形にすること（4.1節の「知らせのある4月1日」の意味が変わる）は、T-607 で作り、回362 で 4.1節に写す

### 11.7 名物歌手と持ち味（企画書15.2a。T-617・T-603。D-067。2026-12-20 PM。**案**）

ユーザーの声（2026-12-20）「歌手がパラパラあるけどよくわからない」「歌手ごとに特徴もないし覚えてらんない」から、PO が企画書15.2a に書いた。最初の顔ぶれ16組を毎回同じ名物歌手にし、どの歌手も効き目のある持ち味を1つ持つ。名前・キー・数は案で、dev-engine が変えたら報告に書く（回362 の pm が写す）。

```js
config.singer.stars = [{                 // (u0) 名物歌手 16組。並びが id の順（sg1〜sg16）
  key, name, genre, appearances,         //   固定（appearances から格が決まる）
  popularity, skill, buzz, stability,    //   数値の出だし（starJitter の幅で少し揺らす）
  reach,                                 //   届く世代の形（ジャンルの型に沿う。7つの数か、中心・広さ・山の高さ。形は dev-engine の案）
  trait, face, blurb                     //   持ち味のキー・顔の番号・紹介の一文（固定）
}]
config.singer.starJitter = { popularity, skill, buzz, stability }   // 揺れの幅（± の整数）
config.singer.traits = [{ key, label, short, text, debutWeight, effect }]   // 持ち味 8種
config.singer.faceParts = { hair, hairColor, eyes, mouth, extra }           // 顔の部品ごとの数（番号は 0〜数−1）

state singer = { …（いまのまま）, star: key | null, trait: key, face: { hair, hairColor, eyes, mouth, extra } }   // (u1) T-617
view  singer = { …（7節・11.2）, star: bool, trait: { key, label, short, text }, face: { … } }                     // (u2) T-603
```

- 【変える・乱数】(u1) **最初の顔ぶれは名物歌手**：`createRoster` は `stars` の並びで顔ぶれを作る（混ぜない。id は sg1〜sg16 が `stars` の並び）。名前・ジャンル・出場回数（格）・持ち味・顔・紹介の一文は固定。人気・歌唱力・勢い・安定度は `stars` の値に `starJitter` の幅の揺れ（乱数）を足して `statRange` に収める。ギャラの相場は `feeAt` の式のまま（個人差 `feeJitter` は引く）。相性（仲よし・不仲）はいまどおり抽選。**乱数を引く順が変わる**（顔ぶれを作るところから先の全部。1節。新しい順は `singers.js` の頭の注に書き、回362 で1節に写す）。`singer.roster.perGenre` は `stars` のジャンルの数と同じ（T-602 で決めた内訳）。`opts.longNames`（見本の `--name long`）はいまどおり名前を長くする
- 【足す】`star`：名物歌手なら `stars[].key`、そうでなければ null。名物歌手も年ごとの育ち・勢いの上下・引退はいまの仕組みのまま（企画書15.2a）。引退した名物歌手は戻らない
- 【足す・乱数】**新人**（デビュー）はいまどおり抽選で作り、持ち味を `debutWeight` の重みで抽選する。案：名前の流れ（`nameRng`）で名前のあとに引く（本流の乱数の順を変えない）。顔は id とジャンルから乱数を引かずに決める（`tuneOf` と同じ考え）。新人の名前は名物歌手の名前（引退したあとも）と重ならない
- 【足す】**顔**：番号だけをエンジンが持ち、絵は画面が描く（外部の画像を使わない。色はジャンルのキーで画面が決める。11.6）。名物歌手16組の顔の番号の組はどれも違う
- 【変える】(u3) **持ち味の効き目**（企画書15.2a。式は次の表の形。大きさは `traits[].effect` に置き、sim で決める。持ち味のない歌手・知らないキーは効き目なし）：

| 持ち味（キーは案） | 効くところ | 効き方（案） | 確かめ方（持ち味だけが違う同じ歌手と比べる） |
| --- | --- | --- | --- |
| 本番で化ける `clutch` | `show.gradeProbs` | 失敗〜名演の確率を、それぞれ `effect.value` の割合だけ1つ上の出来へ寄せる（テーマの `effect.grade` と同じ形。重ねて効く） | 名演・伝説の名演の確率の和が大きい |
| ムラがある `erratic` | `show.gradeProbs` | 失敗と伝説の名演の確率を × `effect.rate`（残りで合計1に直す） | 失敗も伝説の名演も確率が大きい |
| お騒がせ `scandal` | `trouble.rollLight` | 軽いトラブルが誰に起きるかの重みを × `effect.weight`。週刊誌の報道のとき、話題性の上がり幅に `effect.buzz` を足す。降板（重いトラブル）には効かない | 起きる重みが大きい。報道のときの話題性の上がりが大きい。`trouble.risk` は同じ |
| 若者に刺さる `youth` | 歌手を作るときの `reach` | 10代・20代の届き方に `effect.add` を足す（1 まで） | 10代・20代の `reach` が大きい |
| お茶の間の顔 `broad` | 歌手を作るときの `reach` | どの世代の届き方も、いちばん強い世代の × `effect.floor` 以上にする | `reach` のいちばん小さい世代が大きい。`reachLabel` の幅が広いか同じ |
| 堅実で安い `thrifty` | `singers.feeAt`・`stabilityAnchor`・生まれの安定度 | ギャラの相場を × `effect.feeRate`。安定度（生まれと、年をまたいで戻る先）に ＋ `effect.stability` | 相場が安い。安定度が高い（だから降板しにくい） |
| 大トリの貫禄 `closer` | `show.gradeProbs` | その歌手がトリか大トリのときだけ、`clutch` と同じ形で `effect.value` | トリ・大トリでだけ名演以上が大きい。ほかの出番では同じ |
| 引く手あまた `soughtAfter` | `casting.refusal`・`casting.announceBuzz` | 断られる確率に ＋ `effect.refusal`（理由の行を出す。例「引く手あまた（忙しい）」。「ほかに頼める歌手が残っていない」ときは断らないのはいまのまま）。出場歌手の発表で話題性に ＋ `effect.buzz` | 断られる確率が高い。発表の話題性の上がりが大きい |

- 届く世代に効く持ち味（若者に刺さる・お茶の間の顔）は、歌手を作るとき（名物歌手は `stars` の形に、新人は生まれの式に）`reach` に入れる。あとから足さない（view・視聴率・世代の取りこぼし・AI・代役の候補が同じ `reach` を見る）
- 【足す】(u2) view（T-603。足すだけ。乱数を引かない）：`star`（名物歌手なら true）、`trait`（`label` は持ち味の名前、`short` は札に出す短い字（案：全角4字まで）、`text` は効き目の一文＝くわしい面に出す）、`face`（state の番号の写し）。`blurb`（11.2 (q3)）は、名物歌手なら `stars[].blurb`（固定）、新人は (q3) の作り方
- 名前・紹介の一文・持ち味の字は架空で、実在の歌手・グループ・曲を思わせない（企画書10節。`tools/check-words.mjs` と qa の目）。名物歌手の名前の文字数は、名前の部品で作れるいちばん長い名前を超えない
- **保存**（8.1節）：版 `v` は 1 のまま（`RUN_SHAPE` の上の形は変えない）。**M5 の形の保存**（`star`・`trait`・`face` のない歌手）は、`resume` で全員の `trait` と `face` を id から乱数を引かずに埋め（`star` は null）、遊び続けられる。埋め方は dev-engine の案
- sim（9.5節）：2つの AI は持ち味を見ない（`config.sim` と決め方を変えない。企画書15.2a。持ち味を見る AI は足さない＝PM の決定、2026-12-20）。持ち味を考えて使う人が少し得をするのはよい
- バランスで動かしてよい値と順、I3 が割れたときの手順は `docs/backlog.md` の「T-617 の完了条件」（持ち味の効き目の大きさを最初に動かす。回301 の推奨と同じ考え）
- 確かめ方（T-617）：I1〜I7 が 7/7。名物歌手の固定・新人の持ち味と顔・8種がそれぞれ名前どおりに効く（上の表の「確かめ方」）・M5 の形の保存の読み込みを `tests/engine/` で。T-603：sim の出力が前と一字も同じ

## 12. 声がけ制の約束の案（M7。企画書16節。D-073。2026-12-22 PM。**案**）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

企画書16節（ユーザーの決定 D-073。16節は前の節（15節を含む）より優先）のための約束の**案**。**12.5・12.9 は 2026-12-24 に実装に合わせた。ほかの節（12.1〜12.4・12.6〜12.8）も実装は済んでいて、食い違えば `src/engine/` の頭の注が正**。名前・キー・数は案で、dev-engine が変えたら報告に書く（M7 の記録の回＝`docs/backlog.md` の M7 の割り当て表の回484 の pm が、実装と報告に合わせて「案」を外し、1節・3節・3.1節・3.2節・4節・4.1節・5節・6節・7節・8.1節・9節・9.5節に写す）。PO の判断（`docs/backlog.md` の「PO の判断（回400）」の (b1)〜(b19)）は19件とも推奨の (a) に決まった（D-074）。回401 のシニアPM の相談の結果（D-075 の H1・H2・H3・H5 とバランスの守り）を、回402 の pm がこの節に写した（2026-12-22。12.2・12.3・12.4・12.7・12.8）。

**印**は 11節と同じ：【足す】＝いまある値の意味と形を変えない。【変える】＝約束の意味を変える・消す（10節。PO がシニアPM に相談して決める。M7 の割り当て表の回401）。**数値はすべて仮**（`node tools/sim.mjs` で決める。決めるのは T-708）。

どの案にも共通：view と `actions()` は乱数を引かず state を書き換えない（M1 の C6）。保存の形の版 `v` は 1 のまま（保存は年の始めだけで、下で足す state のキーは年の始めには空か既定の値）。11.5（スポンサーの縛り）は 12.5 で置き換えた。11節のほかの節はそのまま。

### 12.1 育成スピンを外す（企画書16.1。T-701・T-702）

- 【変える】予定のイベント `trainSpring`・`trainSummer`・`trainAutumn` と phase `train` をなくす（`config.events`・`calendar.eventDates`・`config.train`・`timing.trainSpin`・`notice.phases` の `train` の行・`recommend.texts.train`・`trainCast`）。操作 `spinTrain`、イベント `trainSpun`、view の `train`、state の `train`、`counts.spins.train`、`Dopa.train`（`src/engine/train.js`）、sim の `decideTrain`・`trainSpins`・`trainRankUps`・`trainOutcomes`・stats の `trainRankUpRate`・`trainOutcomeDist`（`tools/sim.mjs` の参考の行）、11.3 (r1) の `train.recommended`、(r2) の `train` の回したあとをなくす
- 歌手の数値は、年の中のできごと（勢い・人気の上下。4.3節）と、毎年の伸び・衰え（`growth`。4節「`nextYear` のときに起きること」）だけで動く（企画書16.1）。どちらの式も変えない（バランスで動かすのは T-708）
- **乱数の順**：育成スピンの日（5月26日・8月20日・10月5日）は、いまは開いて止まるのでその日の (3)(4) の乱数を引かない（4.2節）。なくすと、その日もほかの日と同じく (3)(4) を引く。**乱数を引く順が変わる**（5月26日から先の全部。1節。新しい順は `uta.js` の頭の注に書き、回484 で 1節に写す）
- 画面：画面 `train` と見本 `train`・`train:spinning`・`train:spun`・`train:autumn`・`train:info` をなくす（`listScreens()` から外す。`tests/e2e/targets.json` から5つ消す）
- 保存（8.1節）：M6 の形の保存（年の始め。`train` は null、`done` は空）は、`train` のキーがあってもなくても読む（読んだら捨てる）。`counts` に `spins.train` があってもよい

### 12.2 声がけ会議（企画書16.2・16.3。T-703）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

> **だれをどの枠に選ぶか（候補・操作・おすすめ・`state.booking`・view の `booking`）は 12.9 が正**。ここに残すのは、枠・お金・残りの取り分け・合流・イベント枠の効き目。

```js
config.events: [budget, plan, sponsor, booking, offer, stage, announce, order, show]   // (v0) sponsor → booking の順（PO の判断 (b3)。D-074）
config.calendar.eventDates.booking = { month: 5, day: 26 }                           //     sponsor は 5月19日へ（(b3)。企画書16.2）
config.booking = {                                                                     // (v1)
  slots: [ { key, label, short, note } ],   // 6つ。並びは曲順の前から：opener1 はじめの1組目・opener2 はじめの2組目・midpoint 中締め・
                                        //   feature イベント枠・tori トリ・ootori 大トリ
  depositRate: 0.3,                     // 声がけ料 ＝ 年の初めの相場 × これ（企画書16.3「3割ほど」。T-708 でも動かさない＝D-075）
  totalRate: 0.9,                       // 声がけの合計（声がけ料＋残り）＝ 年の初めの相場 × これ（企画書16.7「声がけの得」。D-075 H1。率は T-708）
  feature: { grade, rating },           // イベント枠にテーマに合う歌手を入れたときの効き目（企画書16.2。T-708 で 0.1・0.5）
  share,                                // おすすめの声がけ料＋残りの合計の上限（予算に対する割合。12.9）
  texts: { … }
}
state.bookings = [{ slot, singerId, base, deposit, rest, moved, mood }]   // (v2) 今年の声がけ（年の始めに []）
singer(view)   = { …, booked: slotKey | null }                            // (v3)
// イベント bookingClosed { picks: [{ slot, singerId, deposit, rest }], deposit, rest }（と eventClosed）
// 予算の行（使ったお金）：booking「声がけ料（{name}）」・bookingRest「出演料の残り（{name}。発表で払う）」→ 発表で「出演料の残り（{name}）」
budget(view).lines[] = { key, label, value, pending? }                  // (v7) pending：true なら払う予定で取り分けた行（bookingRest の発表の前）
```

- 【足す】(v0) 予定のイベント `booking`（声がけ会議）と phase `booking`。企画会議（5月12日）→ スポンサー営業（5月19日）→ 声がけ会議（5月26日）の順（PO の判断 (b3)。企画書16.2）
- 【足す】(v1) **枠と曲順の位置**：出場者が n 組のとき、`opener1` は1番目、`opener2` は2番目、`midpoint` は前半の最後（⌈n÷2⌉番目）、`feature` は後ろから3番目、`tori` は後ろから2番目、`ootori` は最後（8組なら 1・2・4・6・7・8番目。空く3番目と5番目は、声がけの枠でない位置）。中締めとイベント枠の位置は PO の判断 (b2)。式は `Dopa.show.slotIndex(slotKey, n)` の1か所に置く（出場者は最少で6組＝`perTeam × 2 − trouble.heavy.maxPerYear`。6組でも位置は重ならない）。トリ・大トリが最後の2組なのはいまと同じ
- 【足す】(v2) **声がけ**：顔ぶれの歌手を1つの枠に1組（1組は1つの枠まで）。6つ全部埋めなくてよい。声がけでは打診のスロットを回さない（断られない。企画書16.2）。選んで回したあと（12.9）、閉じる `proceed` で**声がけ料（年の初めの相場 × `depositRate`。お金の桁で丸める）をその場で払う**（予算の行 `booking`）。`base` は年の初めの相場（4月1日の `singer.fee`）、**`rest` は `base × totalRate − deposit`**（お金の桁で丸める。声がけの合計 `deposit ＋ rest` は年の初めの相場の約 `totalRate` 倍＝企画書16.7「声がけの得」。D-075 H1）。「引く手あまた」は `deposit`・`rest` の両方に `effect.bookingRate` を掛ける（(b15)）
- 【足す】**残りの取り分け**（D-075 H2。企画書16.7「予算の残りの見せ方」）：閉じる `proceed` のとき、声がけ料の行と一緒に、**発表で払う予定の残りの行** `bookingRest`（`pending: true`。見出し「出演料の残り（{name}。発表で払う）」）を使ったお金に入れる。だから **`budget.left` は発表で払う予定の残りを先に引いた数**（使い道の決まっていないお金）で、`Dopa.money.left` の式は変えない（`budget.spent` にも取り分けた残りが入る。4.4節の数え方はそのまま）。予算の行は「声がけ料（払った）」と「出演料の残り（発表で払う）」の2つに分かれて見える。**払えない声がけ**（`budget.left` が0を割る）は、声がけ会議を閉じた**すぐあと**にケチ進行（`closeEvent` のいまの決まりのまま。打診まで待たない）。`bookingClosed` と `eventClosed` の `delta` は `−(声がけ料の合計 ＋ 残りの合計)`（`budget.left` が動いた分）
- 【足す】**残りの払い**：出場歌手の発表（`announce`）の `proceed` で、出場者のうち声がけした歌手の `bookingRest` の行を払ったことにする（`pending` を外し、見出しを「出演料の残り（{name}）」に。額は約束の額のまま＝年の途中で相場が上がっても高くならない＝企画書16.3。相場が年の途中で上がるのは 12.3 の急上昇だけ）。`budget.left` はこのとき動かない（取り分けてあるので）。発表の閉じる行の文に「出演料の残り {amount}億円を払った」を足してよい（`delta` は 0）。機嫌の値上がり（12.3）は調整費に含める
- 【足す】**声がけした歌手が来なくなったとき**（D-075 H3）：降板（4.3節）・謹慎（12.4）では、**声がけ料の行は残し（戻らない）、`bookingRest` の行を外す（残りは払わない）**。発表のあとで払ったことになっていても外す（`trouble.refundDropped` と同じ考え）。打診での取り消し（12.3）は `bookingRest` の行を外して違約金の行を足す（声がけ料は戻らない）。引退宣言で来ない（12.4）ときだけ、声がけ料の行も外す（戻す）
- 【足す】**ケチ進行と声がけ**（D-075 H3）：`cut` の「歌手を安い歌手に替える」（`singer`）では、声がけした歌手を**替えられる側にも替わりの歌手にも出さない**（声がけを外せるのは打診の画面だけ＝(b8)）。声がけ会議のすぐあとのケチ進行では出場者がまだいないので、`singer` の削り方は出ない（司会・セット・前借りなど）。おすすめの額（`recommend.host.share`・`stage.share`）は `budget.left` から出すので、取り分けた残りを引いた数で決まる（式は変えない）
- 【足す】**打診を閉じる行の額**（D-075 H3。`config.feedTexts.offer`「出場{count}組が決まった（ギャラ {amount}億円）」）：`{amount}` は**声がけの分を入れない**（打診で呼んだ歌手のギャラの合計＝そのとき動いたお金で、`delta` と同じ）。声がけした組があるときは文を `feedTexts.offerBooked`「出場{count}組が決まった（声がけ{booked}組・打診のギャラ {amount}億円）」にする（キーと文は案）。声がけの分は、声がけ会議の閉じる行（声がけ料と取り分けた残り）と発表の閉じる行に出る
- 【足す】**打診への合流**：打診（`offer`）に入ったとき、声がけした歌手を出場者（`state.cast`）に入れる（`{ id, fee: 0, feeKey: 'booked', team: null, booked: slot }`。返事のスロットを回さない）。`offer.need` は前と同じ（`perTeam × 2`）。残りの枠（声がけで埋めなかった枠と、声がけの枠でない位置）を打診で埋める（企画書16.2）。声がけした歌手は `offer.booked` に出る（12.9。`rows` には出ない）。`autoOffer` は残りの枠だけを埋める
- 【足す】**最初の曲順**：曲順の発表に入るとき、声がけした歌手をその枠の位置（`slotIndex`）に置き、打診で入った歌手をその行の位置（12.9 の `place`）に、残りをいまの決まり（人気の低い順・組が交互になるように）で並べる。打診で呼んだ歌手を空いた声がけの枠の位置に置いても、お金はかからない（PO の判断 (b6)）。組（朱組・銀組）は発表のとき自由に決める（声がけは組を決めない。PO の判断 (b18)）
- 【足す】**イベント枠の効き目**（企画書16.2）：イベント枠の位置で歌う歌手がテーマに合う（11.2 (q4) `themeFit`）とき、本番の効き目が大きい（`config.booking.feature`：`grade` は1つ上の出来への寄せ、`rating` はその時間の視聴率の上乗せ）。**声がけしていなくても、その位置で歌う歌手がテーマに合えば効く**（位置の効き目。PO の判断 (b2)）
- 【足す】(v7) `budget.lines[].pending`：払う予定で取り分けた行（いまは発表の前の `bookingRest` だけ）に true。ほかの行には付けない（いまの行の形は変えない）。画面は「（発表で払う）」が見出しの字に入っているので、`pending` を読まなくてもよい
- 【足す】(v3) view の `singer.booked`：今年声をかけた枠のキー（なければ null）。くわしく見るシート（11.6）に「声がけ：大トリ」などを出す
- 【変える】4.1節の1年の最少タップに `booking` の 1（おすすめのまま「声をかけて回す」。結果は知らせだけの画面なので0）を足し、`train` の 3 を消す

### 12.3 約束を守る・破る（企画書16.3・16.4。T-704）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

```js
state.bookings[].moved, mood                                             // (w1) 動かした・機嫌の下がり（0 か負の数）
state.grudges = [{ singerId, year }]                                     // (w2) 外された歌手（年をまたいで残す。翌年の分だけ効く）
offer(view)   = { …, booked: [{ singerId, slot, release: { penalty, leftAfter, breaks, leftAfterBreaks } | null }] }   // (w3)
{ type: 'releaseBooking', singerId }                                     // (w4) 打診の画面で、声がけを取り消す
order(view)   = { …, slots: [{ …, slotKey, booked }], adjust: [{ singerId, slot, cost, mood }], adjustCost, leftAfterAdjust }   // (w5)
config.booking.move    = { fixed, restRate, moodGrade }                  //   調整費 ＝ fixed ＋ rest × restRate、機嫌で出来を下へ寄せる割合
config.booking.release = { rate, refusal }                               //   違約金 ＝ rest × rate、翌年の打診のお断りの上乗せ
// 予算の行（使ったお金）：adjust「調整費（{name}）」・bookingPenalty「違約金（{name}）」。イベント bookingMoved・bookingReleased
```

- 【足す】(w5) **動かす**：曲順の発表の `proceed`（確定）のとき、声がけした歌手が自分の枠の位置（`slotIndex`）にいなければ「動かした」とする。その歌手ごとに**調整費**（`fixed ＋ rest × restRate`。予算の行 `adjust`）を払い、機嫌が1段下がる（`mood −1`）。**判定は曲順の確定の1回だけ**（`swap` のたびには払わない）。`order.adjust` は「いまのまま確定したら払う」一覧（乱数を引かない）、`leftAfterAdjust` はそのときの残り。画面は `adjust` があるとき確定を2回押しにする（企画書16.4「決める前に見せる（2回押し。V1）」）
- 【足す】**機嫌**：`mood` が負の歌手は、本番の出来が下振れしやすい（`show.gradeProbs` で、`moodGrade × |mood|` の割合だけ1つ下の出来へ寄せる。持ち味の `clutch` の逆の形）。機嫌の下がりの値上がり（企画書16.3「残りの払いが値上がりする」）は調整費の `rest × restRate` で表す（残りは発表で払い済みなので、別の行にしない）
- 【足す】(w3)(w4) **外す**：打診の画面で、声がけした歌手のシートに「声がけを取り消す」（`releaseBooking`）。押すと出場者と `bookings` から外し、**違約金**（`rest × release.rate`。予算の行 `bookingPenalty`）を払う。払った声がけ料は戻らない。取り分けた残りの行（`bookingRest`。12.2）は外す。空いた枠は打診の行が増えて、打診で埋める。`booked[].release` は「いま取り消したら」の違約金・残り・降りる会社（12.5）で、取り消せないとき（残りの枠を埋める歌手が足りなくなるとき）は null（乱数を引かない）。画面は2回押し（取り返せない選択。V1）。外せるのは**打診の画面だけ**（PO の判断 (b8)）
- 【足す】(w2) **翌年**：外された歌手は `grudges` に入り、**翌年**は春の候補に出ず（12.9 の K1）、スポンサーも指名せず（12.5）、打診のお断りに ＋ `release.refusal`（理由の行「去年、約束を破られた」）。その次の年からは効かない。PO の判断 (b7)
- 【足す】**破ったことにしないとき**（プレイヤーのせいでない）：降板（4.3節）・謹慎（12.5）で枠が詰まって位置がずれた、引退宣言の歌手が来ない（12.5）。このとき調整費・機嫌・違約金はない。ただし引退宣言の歌手を呼んで大トリを求められ、声がけした歌手が動いたとき（12.5 のしわ寄せ）は、プレイヤーの選択なので**動かした**とする
- 【足す】**16.4 急上昇**：勢い・人気の上下（`momentumKinds`）に「急上昇」（`surge`。新曲の大ヒットなど。人気と勢いの両方が大きく上がる）を足す。**声がけした歌手にも、声がけしていない歌手にも起きる**（D-075 H1。打診で出場が決まった歌手にも起きてよい）。履歴の主な話（11.4 (s1) の `major`）。1年の回数と幅は config（T-708）。**乱数を引く順が変わる**（勢い・人気の上下を引くところ。4.2節の (4)）
- 【変える】**急上昇は相場を決め直す**（D-075 H1。企画書16.7「声がけの得」）：急上昇が起きた歌手だけ、その場でギャラの相場（`singer.fee`）を、上がったあとの人気・話題性から生まれの式（`singer.fee`。`growth` の年をまたぐ決め直しと同じ式・同じ個人差 `feeJitter`）で決め直す。**上がるだけ**（決め直した額がいまの相場より低ければ、いまのまま）。ふつうの勢い・人気の上下では、相場は年の途中で動かない（D-043 のまま。4.3節）。だから、相場が年の途中で動くのは急上昇だけ。決め直した相場はそのあとの打診の提示・代役・ケチ進行の額に効く。**声がけ済みの歌手**の `deposit`・`rest` は約束の額のまま（`bookings[].base` は年の初めの相場のまま。早く声をかけた得が画面で見える）。打診で出場が決まった歌手のギャラ（`cast[].fee`）も決まった額のまま。乱数は引かない（決め直しは式だけ）
- sim の2つの AI は自分から約束を破らない（PO の判断 (b11)）。参考の行「声がけを動かした年」「声がけを外した年」

### 12.4 謹慎と引退宣言（企画書16.5。T-705 引退宣言・T-706 謹慎）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

```js
config.trouble.kinds.heavy += { key: 'suspension', label: '活動自粛' }        // (x1) 画面の字は PO の判断 (b10)
config.trouble.suspension = { … }                                          //      起きやすさ（持ち味 scandal で ×）・起きうる期間・1年の上限
state.retiring = [{ singerId, day, lastStage, away }]                             // (x2) 今年、引退を宣言した歌手
singer(view)   = { …, retiring: bool, lastStage: bool, retireAway: bool }   // (x3)
config.offer.farewell = { fee: { key: 'farewell', label, rate }, refusal, stageCost }   // (x4) view は offer.farewellFee（fees には入れない）。 引退を宣言した・声がけしていない歌手だけ
offer(view).rows[].cards[].farewellStage = { fee, cost, leftAfter, over } | null   // 無理な演出を約束して頼む（必ず承諾）。displaces は受けると大トリから動く歌手の見込み
{ type: 'offer', singerId, fee: 'farewell' }   { type: 'offerFarewellStage', singerId }   // (x5)
config.growth.farewell.announce = { rate, from, to, lastStageBooked }       //      宣言する確率（0.45。T-708 で 0.5 から）・時期（6月1日〜9月4日。D-082 (1)）・声がけしていればラストステージにしてくれる確率
config.show.lastStage = { value, closing }                                  //      ラストステージの視聴率の上乗せ（トリ・大トリでさらに）
// イベント retireAnnounced { singerId, booked, lastStage }・suspended { singerId, booked, before }
```

- 【足す】(x2) **引退宣言**（D-075 H5 で【変える】から【足す】に直した）：いまの「引退のほのめかし」（`farewellHint`。年の始めに立ち、次の年の始めに引退する）は**意味を変えずに残す**。ほのめかしの立った歌手のうち、**`announce.rate`（0.45）の確率で**、その年の途中（`announce.from`〜`to`：6月1日〜9月4日＝打診の前の日）のある日に「今年で引退」と宣言する（履歴の主な話・`alert`。止めない知らせ）。**宣言しなかった歌手は、いまどおり**次の年の始めに引退する（`followThrough` のまま）。宣言した歌手は次の年の始めに必ず引退する（`followThrough` は宣言した歌手には効かない）。参考の目安：引退宣言のある年 30〜40%（企画書16.7「引退宣言の頻度」。合否に入れない。sim の参考の行）。大御所ほど起きやすいのは、いまのほのめかしの確率（格ごと）のまま。ほのめかしは view の `singer.farewellHint` に出ている（声がけ会議で「引退のうわさ」として見せる＝画面の案。PO の判断 (b9)）
- 【足す】**声がけしていれば**：`lastStageBooked`（案 0.95）の確率でラストステージになる（`lastStage`。その歌手の時間の視聴率に ＋`show.lastStage.value`、トリ・大トリなら ＋`closing`）。残り（案 5%）は「ほかの場で最後を迎える」として来ない：声がけから外れ、**払った声がけ料を戻し**（声がけ料の行と取り分けた `bookingRest` の行の両方を外す）、破ったことにしない（PO の判断 (b9)）
- 【足す】(x4)(x5) **声がけしていなければ**：打診はできるが、お断りに ＋（`farewell.refusal`。理由の行「引退の場は選びたい」）。受けてもらうには、**特別な上乗せ**（提示 `farewell`：相場 × `rate`。お断りを大きく下げる）か、**無理な演出**（`offerFarewellStage`：相場どおりのギャラ ＋ 演出の代金 `cost`。必ず承諾。予算の行 `farewellStage`）。受けたら `lastStage`。**しわ寄せ**：ラストステージの歌手は大トリを求める（最初の曲順で大トリの位置に置く）。そこに声がけした歌手がいれば、その歌手は動いたことになる（12.3 の調整費・機嫌。曲順の確定で判定し、`order.adjust` に出る）。PO の判断 (b9)
- 【足す】(x1) **謹慎**（企画書16.5）：重いトラブルの種類に `suspension` を足す。**声がけした歌手**（声がけ会議のあと〜打診の前）と**出場者**（打診のあと〜本番の前日）に起きる。起きやすさは持ち味「お騒がせ」（`scandal`）で上がる（`effect` に重みを足す）。1年の上限は config。**打診の前**なら、止めない知らせ（履歴の主な話・`alert`）で、声がけから外れ、枠が空く（打診で埋める）。**打診のあと**なら、いまの降板と同じ phase `trouble`（枠を詰める・代役の候補3人。4.3節・5節）。どちらも**払った声がけ料は戻らない**、**残りは払わない**（取り分けた `bookingRest` の行を外す。発表のあとでも外す。12.2「声がけした歌手が来なくなったとき」。D-075 H3）。プレイヤーのせいでないので約束を破ったことにしない。企画書 I1（降板する年）に数えるのは**打診のあと**の謹慎だけ（PO の判断 (b10)）
- 【足す】(x3) view の `singer.retiring`（今年引退を宣言した）・`lastStage`。結果（`result`）にラストステージの歌手を出す（画面の案）
- **乱数を引く順が変わる**（引退宣言の日と、声がけしていたときのラストステージの抽選、謹慎の抽選。新しい順は `growth.js`・`trouble.js` の頭の注に書く。引退宣言の日は年の始めに決めてよい）
- 持ち味（11.7 (u3)）：「大トリの貫禄」はいまどおり（トリ・大トリの枠で光る）。「引く手あまた」は声がけ料・残りが高い（相場 × `effect.bookingRate`。PO の判断 (b15)）。「お騒がせ」は謹慎になりやすい（いまの軽いトラブルの重みに加えて）

### 12.5 スポンサーの縛り（企画書15.6・16.6・16.7。D-065・D-074 (b3)(b4)。T-707。2026-12-24 実装に合わせた）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

決まりの正は `src/engine/binds.js` の頭の注。11.5 の案を置き換える。

```js
config.sponsor.options[] = { id, name, industry, add, spare, binds: [bind] }                     // (t1) 1社に1つか2つ。代わりの会社（spare）は縛りなし
bind = { key: 'nominate', slots?: [枠のキー] }                                                    //   指名「この歌手を（この枠に）声がけしろ」。slots がなければ枠は自由
     | { key: 'castCount', genres?: [genre], tiers?: [tier], label, value }                      //   出演の要求（value 組以上。genres と tiers の両方があれば両方に当てはまる歌手）
     | { key: 'stageBan', stage }                                                                //   演出の禁止
config.sponsor.industryFit・nominate { stream, weights, place }・bindTexts・bindScreens
state.binds  = [{ sponsorId, key, … }]        // nominate：singerId・slot（自由なら null）／castCount：genres・tiers・label・value（今年の値）／stageBan：stage
state.broken = [brk]                          // 今年降りた会社（降りた順。1社1行）
brk = { sponsorId, name, bindKey, text, amount }                                                 // amount は予算から減った協賛（億円。正の数）
sponsor(view).options[]  += { binds: [{ key, text }], nominee: { singerId, slot } | null }       // (t2) 契約の前に見せる
singer(view)             += { nominatedBy: sponsorId | null }                                    // (t3) 契約した会社だけ
stage(view).options[]    += { banned, banReason }                                                // (t5)
booking・announce・order（view） += { breaks: [brk], leftAfterBreaks }                            // (t6) offer では booked[].release の中（12.3）
policy(view).binds = [{ sponsorId, key, text, screens: [phase], … }]                             // (t7)
result(view).sponsorBroken = [brk]                                                               // (t8)
{ type: 'sponsorBroken', sponsorId, name, bindKey, text, amount }                                // (t9) イベント
```

- **決める時**：スポンサー営業を**開いたとき**に全社分（`spare` を除く）を決め、閉じるときに契約した会社の分だけ残す。**本筋の乱数を引かない**（指名の歌手と枠は、シード・年・会社の id から作る別の流れ）
- **指名の歌手**：業種に合う歌手（`industryFit` のジャンルか格。いなければ全員）から、ギャラの高い・安定度の低い人に寄せて1人。**去年の約束を破られた歌手は指名しない**。同じ人・同じ枠を2社に出さない。`slots` があれば、その中の1つの枠を求める
- **どの枠に入れておくか**（`binds.nominations` の `place`。ここの1か所）：求められた枠。枠が自由なら、テーマに合う歌手はイベント枠、ほか（とイベント枠が埋まっているとき）は `nominate.place` の並びで空いている最初の枠（いまは、はじめの2組目が先頭）。春の候補の行はこれで決まる（12.9 の K3）
- **出演の要求の今年の値**：`value`、「いまの顔ぶれで当てはまる人数 − 1」、「**去年の約束を破られた歌手を除いた**当てはまる人数」のいちばん小さい数。0 以下なら、その年はその縛りを付けない（満たせない縛りを出さない）
- **演出の禁止**：その演出は `canPick` false・`banned` true・`banReason`（理由の文）で、`toggleStage` を受け付けない。おすすめにも入らない。破りようがない
- **破ったかを見るのは次の4つの確定だけ**（その操作をしたあとの state で見る。ほかの場面で破ったことにしない）

| 場面 | 破ったことになるとき |
| --- | --- |
| 出演交渉の確定（2回目の `proceed`。だれも選んでいなければ1回目） | 指名の歌手がどの枠にもいない、または求められた枠にいない |
| 打診での `releaseBooking` | 指名の歌手の声がけを取り消した |
| 発表の `proceed` | 出演の要求の数に足りない |
| 曲順の `proceed` | 指名の歌手が、求められた枠の位置（いまの組の数で数えた `slotIndex`）にいない |

- **破ったら**：その会社が今年のスポンサーから外れ、縛りも全部消える。予算の行 `broken`（−`add`。好調の追加の協賛は引かない）。同じ場面で2つ破っても1社1回。イベント `sponsorBroken` は1社に1つで、その操作のイベントのあと・`eventClosed` の前（取り消しでは `fed` の前）。`eventClosed.delta` に撤退の分は入れない。履歴は目立つ行（11.4）。残りが0を割れば、そのイベントを閉じたときにケチ進行（取り消しで割ったときは、打診を閉じたとき）
- **押す前の見込み**：`breaks` は「いまのまま確定したら降りる会社」、`leftAfterBreaks` はその協賛も引いた、確定のあとの `budget.left`。確定と同じ関数から出す。画面は `breaks` があるとき2回押し（V1）。打診を閉じるところでは判定しないので `offer.breaks` はない（足りないことは 12.9 の `offer.demands` で知らせる）
- **破ったことにしないとき**：指名の歌手が活動自粛・ほかの場での引退・降板で来ないとき（指名は判定しない。出演の要求には、来るはずだった歌手として**数える**）。先に降りた会社（不祥事も）の縛りは、その場で消える
- **指名の歌手への打診は、ふつうの打診**（必ず承諾の決まりはない）
- **`policy.binds[]`** の足したキー：指名は `singerId`・`slot`・`off`（もう来ないので判定しない）・`offText`（その短い文か null）、出演の要求は `genres`・`tiers`・`value`・`count`（いま当てはまる組数。打診の前は声がけした歌手で数える）。`screens` は `config.sponsor.bindScreens`（指名は `booking`・`offer`・`order`、出演の要求は `offer`・`announce`、演出の禁止は `stage`）
- 契約したとき、指名があれば履歴に「○○の指名：…」の行を1つずつ足す（`eventClosed` と同じ `fed` の中）
- **おまかせの打診**は、まだ果たせる出演の要求に当てはまる歌手を先に頼む（12.9）
- **なくなったもの**：結果を見てからの判定（`missPenaltyRate`・`Dopa.result.conditionMet`・翌年の予算の減り）。`nextBudgetPenalty`・`budgetPenalty` は前借りの分だけ（形は残る。古い保存に入っている分は、そのまま引く）。`sponsor.options[].condition`（縛りの文をつないだ1行）と `result.sponsorChecks`（いつも空）は、いまはどの画面も読まない名残
- sim の2つの AI は縛りを守る（守れないときは破る）。参考の行「縛りを破った年」（目安：balanced で5%以下。合否に入れない）

### 12.6 保存（企画書16.6 の最後の行。8.1節）

- 版 `v` は 1 のまま。年の始めの state に足すキー：`bookings: []`、`booking: null`、`grudges`（去年の分。年をまたいで残す）、`surged: []`、`retiring: []`、`suspended: []`、`binds: []`、`broken: []`、`counts.spins.booking`・`bookingReach`（0）。8.1節の形の検査に足す
- 【足す】**M6 の形の保存**（育成スピンのある版の年の始め）は、そのまま続けられる：年の始めには育成スピンも声がけもまだないので、足したキーがなければ既定の値で埋める（`grudges` は空）。`train`・`counts.spins.train` があれば読んで捨てる。`farewellHints` はそのまま（その年の途中で引退宣言になる）。「声がけなしの年」は作らない（保存は年の始めだけなので要らない。PO の判断 (b12)）
- M5 の形の保存（11.5・11.7 の手当て）も、いまどおり読める

### 12.7 sim の2つの AI（9.5節。T-703〜T-707）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

> **声がけと打診の選び方は 12.9 の終わりが正**（候補の札の中から選ぶ）。

- どちらも：自分から約束を破らない（急上昇の歌手のために動かさない・外さない）。曲順の入れ替え（`decideOrder`）は、声がけした歌手とラストステージの歌手の位置を動かさない範囲で行う。引退宣言の歌手（声がけしていない）は、balanced は予備費の中で「特別な上乗せ」が払えるなら頼む（しわ寄せの調整費を見込む）、popular は人気が高ければ特別な上乗せで頼む。枠を求められた指名の歌手を大トリから動かすことになるなら、ほかに頼める人がいるあいだ頼まない。活動自粛・降板はいまどおり
- `config.sim` のいまあるキーは動かさない
- `tools/sim.mjs` の参考の行（不変条件にしない）：声がけした枠の数、約束を動かした年・外した年、引退宣言の年・ラストステージの年、活動自粛の年（打診の前・あと）、急上昇の回数、縛りを破った年、popular の5年続投、おすすめと balanced の声がけが同じ年（1年目。目安は置かず、数だけ）、12.9 の当たりの行

### 12.8 タップ（企画書15.3・16.6。4.1節）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

- 1年の最少のタップ：`train` の 3 をなくし、`booking` の 1 を足す（おすすめを選んだ状態で開くので「声をかけて回す」1つ。だれも選んでいなくても1つ）
- T-601 の道具（`docs/qa/tap-count.tpl.js`）の「何を1タップと数えるか」の表：育成スピンの行を消し、声がけ会議の行を足す（**PO の判断 (b14)**。おまかせ：主ボタン1。手で決める：balanced の AI の選び方になる最少の数の、列の見出し1・札1と、主ボタン1）。**打診の行**（T-719）：おまかせ1。手で決める：札1（1行に1人）、主ボタン1、提示を変えるなら くわしく1＋提示1＋閉じる1。**手で決める通し方では、声がけ会議を閉じたときの声がけ（枠と歌手）が balanced の AI の声がけと同じことを道具が確かめる**（違えば道具の誤りとして止まる。D-075）。**M7 で足した止まる画面**（声がけ会議・取り消しや調整の2回押し・引退の歌手の提示・謹慎の降板の画面など）は、**押した数で数える**、の1行を表に足す（D-075）。目標（M6 の前の基準から手で決める3割・おまかせ4割）は変えない（企画書16.6）

### 12.9 歌手選びは1枠3人まで（企画書16.8。D-086・D-087。T-716 春・T-717 秋。2026-12-24 実装に合わせた）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

春と秋の歌手選び（画面の行・操作・おすすめ・AI の選び方）はこの節が正。前の形（12.2 の `pickBooking`・`clearBooking`、顔ぶれの全員が並ぶ `booking.rows`・`offer.rows`、12.7 の AI の声がけ）はなくなった。お金・約束・引退宣言・活動自粛・急上昇・スポンサーの判定（12.2〜12.5）は変えていない。決まりの正は `src/engine/` の `booking.js`（春）・`cards.js`（秋）の頭の注。

```js
// ---- config ----
config.booking.rows   = [ { key, label, note, slots: [枠のキー] } ]     // openers［opener1・opener2］・midpoint・feature・tori・ootori。選べる数 take ＝ slots の数
config.booking.cards  = 3                                             // 1行の札の上限（秋も同じ）
config.booking.tiers  = [ { key, label, prob, value, symbol } ]       // favorite 本命 0.7・+1／rival 対抗 0.4・+2.5／longshot 大穴 0.15・+8
config.booking.build  = { first: [行のキー], shrink: [行のキー] }        // 候補を作る行の順・札が足りない年に減らす順
config.booking.spin   = { symbols: [目のキー], reachRate }             // reachRate は外れのうちリーチになる割合
config.booking.labels = [ { key, label, text, offerText?, when } ]    // ひと言の札（下の表）
config.booking.labelMax = 2
config.offer.openSlots = { key: 'pos{n}', label: '{n}番目', note }     // 声がけの枠でない位置の行のひな形（一覧ではない。n は曲順の位置）
config.timing.bookingSpin・bookingReach・bookingGap                     // 1組の回る秒数・はじめの2つがそろった組（当たり・リーチ）で延びる秒数・組と組の間（どれも effectKeys）
config.momentumKinds の surge.likely                                   // 「急上昇の予感」の歌手が急上昇の相手に選ばれる重み（3倍）
// ---- state ----
state.booking    = { stage: 'pick'|'spun', rows: [{ key, cards: [{ singerId, tier }], picks: [singerId（選んだ順）] }], spins: [spin] | null } | null
state.bookings[] += { tier, prob, hit, boost }                        // 12.2 (v2) の行に足す。boost は当たれば tiers の value、外れれば 0
state.offers.rows = [{ key, cards: [singerId], filledBy: singerId | null }]   // 打診を開いたときに作る（年の始めの形にはない）
state.cast[]     += { place }                                         // 打診で入った歌手の行のキー（代役・ケチ進行の替わり・声がけした歌手にはない）
counts.spins.booking・bookingReach                                     // 回した組の数・はじめの2つがそろった組（当たり・リーチ）の数
// ---- 操作 ----
{ type: 'toggleCandidate', singerId }  { type: 'pickTier', tier }  { type: 'proceed' }      // 春
{ type: 'offer', singerId, fee }・offerFarewellStage・autoOffer・releaseBooking・proceed       // 秋（頼めるのは札の歌手だけ）
// ---- view ----
booking = { stage, rows: [{ key, label, note, take, cards: [card] }], spins: [spin] | null, hits: { count, total } | null, demands: [demand],
            slots: [{ key, label, short, note, index, singerId, deposit, rest, nominatedBy }],   // 6つの枠。index は8組のときの曲順の位置（1から）。空きは null
            totals: { deposit, rest }, leftAfter, breaks, leftAfterBreaks,
            recommended: { picks: { <行のキー>: [singerId] }, reason }, blockers: []（いつも空） }
card    = { singerId, tier, prob, value, labels: [{ key, label, text }]（1〜2）, deposit, rest, picked, slot, nominatedBy, demandedBy: [sponsorId] }
demand  = { sponsorId, text, value, count, lack, ok }
spin    = { slot, singerId, tier, prob, value, hit, reach, reels: [目のキー ×3] }                 // 並びは回る順＝曲順の前から
offer   = { need, count, fees, farewellFee, last, demands: [demand], booked: [{ singerId, slot, release }], rows: [orow], canProceed, blockers }
orow    = { key, label, note, filledBy: singerId | null, demand: bool, cards: [ocard] }
ocard   = { singerId, state: 'free'|'held'|'declined'|'cast', refusal, farewellStage, displaces, labels, demandedBy: [sponsorId], boost: number | null }
singer  += hit: { tier, boost } | null      order・show の slots[] += hitBoost      showStarted.extras に kind 'hit'（view の show.extras は文）
// ---- イベント ----
bookingSpun { spins: [spin], count, total }     selected { what: 'booking', value: { row, picks } }     performed += { hit: bool, hitBoost }
```

**春の候補**

- **開いたときに1回だけ決めて `state.booking.rows` に持つ**（乱数を引かない。選んでいる途中で変わらない）
- 必ず守ること（`tests/engine/spring-rows-*.test.mjs`）：
    - **K1** 1行に3枚まで、1人は1行だけ、どの行も1枚以上（`openers` は2枚以上）。去年の約束を破られた歌手は出さない（だから view に `canPick`・`reason` はない）
    - **K2** 行の中は人気の高い順で、前から本命・対抗・大穴
    - **K3** 契約した会社の指名の歌手は、`binds.nominations` の `place` の枠がある行にいる
    - **K4** 指名を守ったまま、**春の6枠の選び方だけで**、契約した会社の出演の要求を全部果たせる組み合わせがある（要求の値の上限＝12.5 と組で成り立つ）
    - **K5** `feature` の行に、テーマに合う歌手がいれば1人以上（指名・約束の歌手で3枚が埋まる年を除く）
- 札が15枚に足りない年は、3枚目から `build.shrink` の順に1枚ずつ減らす。2枚の行は本命・対抗

**春の操作**

- `actions()`：`pick` では `proceed` → 札ごとの `toggleCandidate`（行・札の並び）→ `pickTier` ×3。`spun` では `proceed` だけ
- `toggleCandidate`：選んでいれば外す（空き＝9月に探す）。いなければ入れ、満杯なら先に選んだ人と入れ替わる（指名の歌手は後回し）。`selected` を1つ出す
- `pickTier`：全部の行でその段を選ぶ。その段がない行と `openers` の2人目は、左の段から近い順、なければ右の段。残すのは**いま選んでいる**指名の歌手だけ（自分で外した指名の歌手は戻らない）。`selected` を行ごとに1つ（5つ）出す
- `openers` で2人選ぶと人気の低いほうが `opener1`、1人なら `opener1`（枠を求められた指名の歌手がいれば、その枠が先）
- **おすすめ**（開いたときの選び）：指名の歌手（額によらず）→ イベント枠のテーマに合う人 → 大トリの行から前へ、行の中の人気の高い順に、使える額（予算の合計 × `booking.share` と残りの少ないほう）に収まる人。収まる人がいない行は、いちばん安い人が残りに収まればその人、だめなら空き。出演の要求の席を残せなくなる人は飛ばす
- **`demands`**：契約した会社の出演の要求の見込み（春も秋も同じ形）。`count` はいまの選び方で当てはまる組数。**`ok` は、足りているか、残りの席と、選んでいない頼める歌手で本当に果たせるか**（`cards.plan`。1人が2社に当てはまる場合も数える）。2社とも果たすのは無理なら、協賛の大きい会社だけ true。false でも進める（判定は発表の確定＝12.5）。画面が選ぶ場面で知らせるための値
- 札の `demandedBy` は、春は当てはまる要求の会社を全部（足りていても）、秋は**まだ足りない**要求の会社だけ

**出演交渉のスロット**

- **1回目の `proceed`（`pick`）**：選んだ歌手ごとに本筋の乱数を1つずつ（回る順）引いて `spins` を決め、`stage: 'spun'`。イベントは `bookingSpun` だけ。もう選び直せない。**お金・約束・縛りはまだ動かない**が、`leftAfter`・`breaks` は回す前後で同じなので、画面の2回押しと見込みはここに付ける。だれも選んでいなければ、回さずに（乱数も引かずに）そのまま閉じる
- **2回目の `proceed`（`spun`）**：閉じる。`bookingClosed` →（`sponsorBroken` →）`eventClosed` → `fed` → 0を割ればケチ進行。`singers[].hit` はここから付く。当たりがある年の履歴の文は `feedTexts.bookingHit`（当たった組の数と上乗せの合計入り）
- 1つの乱数 r から全部決める：r < `prob` なら当たり（3つともその段の `symbol`）。外れのうち `reachRate` はリーチ（**はじめの2つがその段の `symbol`**、3つ目がほかの目）、残りはとなりあう目がどれも違う。`reach` は**外れのリーチだけ** true（当たりも、はじめの2つがそろう）
- `view.booking.spins`・`hits` には、回した直後から**全部の結果が入っている**。画面は、見せ終わるまで先に出さない。リーチの見せ方は `reach` ではなく「はじめの2つがそろったか」で決める（`reach` で決めると、必ず外れだと分かる）
- `spun` は知らせだけの画面（11.3 (r2)）。待ちは、結果を全部見せたあとから数える
- `yearSeconds`（9.5節）：回した組の数 × `bookingSpin` ＋ はじめの2つがそろった組 × `bookingReach` ＋（回した組の数 − 1）× `bookingGap` ＋ `noticeHold`（回した年に1回）。画面では、大穴が当たったあとの間だけ `eventFlash` で、式は1回につき 0.72秒少なく数える

**本番の上乗せ**

- 当たった歌手が歌う時間の自局の数字に、`boost` を**世代の取りこぼしの係数を掛けたあとに**足す（札の数字のとおりに効く。D-087 (1)）。位置によらない。乱数を引かない
- 活動自粛・ほかの場での引退・取り消し・降板で約束の行が外れると消える。枠を動かしただけなら残る。今年だけ
- `show.extras` の文は `show.texts.extras.hit`「出演交渉の当たり：{names}」（ラストステージ・今年の話題のあと、1行にまとめる）

**ひと言の札**（`labels`。`when` のどれか1つに当てはまれば付く。上から2つまで。`feature` の行だけ「テーマに合う」を先頭に。持ち味8つがどれかに入るので、どの歌手にも1つ以上付く）

| キー | 札 | 当てはまる歌手（仮） |
| --- | --- | --- |
| `scandal` | お騒がせ | 持ち味 `scandal` |
| `surge` | 急上昇の予感 | 勢いが60以上、または持ち味 `soughtAfter` |
| `swing` | 化けるかも | 持ち味 `clutch`・`erratic` |
| `young` | 若者に人気 | 持ち味 `youth`、またはいちばん届く世代が10代・20代 |
| `everyone` | 全世代に人気 | 持ち味 `broad` |
| `veteran` | 重鎮 | 格が大御所、または持ち味 `closer` |
| `theme` | テーマに合う | `themeFit` |
| `steady` | 安定感 | 持ち味 `thrifty`、または安定度が70以上 |

- view の `labels[].text` は「くわしく」の説明。**打診のあいだは、`offerText` があればそれ**（`surge` だけ。「先に決めておけば」は秋には合わないため）
- **「急上昇の予感」は本当に急上昇しやすい**：急上昇の相手を引くときだけ、この札の条件に当てはまる歌手の重みを `surge.likely` 倍にする（起きる回数も、引く乱数の数も変えない）

**秋の候補**

- 打診に入ったとき、空いている位置ごとに1行（曲順の前から）。声がけの枠なら枠のキー・`label`・`note`、ほかの位置は `openSlots` のひな形（8組なら `pos3`・`pos5`）。`releaseBooking` で空いた枠は、その位置に行が増える。春を全部空けた年は8行
- 歌手が決まった行は `filledBy` を持って**その場に残る**。残る札は、決まった歌手（`cast`）と断られた札だけ。ほかの頼める人は**控え**（頼めるのに、どの行の札にもいない人）に戻る
- 必ず守ること（打診を開いたとき・頼んだあと・取り消したあと。`tests/engine/autumn-rows-*.test.mjs`）：
    - **F1** 1行に3枚まで、1人は1行だけ。決まっていないどの行にも、頼める札（`free`・`held`）が1枚以上
    - **F2** 断られた札（`declined`）はその場に残り、**位置も動かさない**。行に頼める札がなくなったら、その行の札を全部入れかえる。断られた札が替わる・動くのは次の3つだけ：(a) 約束の行に、当てはまる歌手を足すとき（F3）、(b) F4 で替えてよい頼める札がどこにもないとき、(c) 控えがいなくて、断られた札より前の札をほかの行へ移すとき（1つ前へずれる）
    - **F3** 果たせる出演の要求に足りない組数だけ、**約束の行**（`demand: true`）があり、当てはまる頼める札が1枚以上ずつある。約束の行の札は、当てはまる歌手が2枚以上（控えにいるだけ）、ほかの頼める歌手は1枚まで。2社とも果たすのが無理なら、協賛の大きい会社の分だけ
    - **F4** 予算の残りに相場どおりで収まる頼める歌手がいれば、頼める札のどれかに1人はいる。入れるときは、行の空き → まだ頼める札（保留のほか）→ 断られた札 の順に替える。**替えてよい頼める札が保留だけのときは、保留を守り、断られた札を替える**（ごくまれな例外として PO が認めた）
- **札を選ぶ順**：保留 → 引退を宣言した歌手 → 今年の話題（急上昇）→ 約束に要る歌手 → ほか。はじめの3つは、頼める状態で席に収まるかぎり**必ずどれかの行の札に出す**（F1〜F4 が先）。行が決まって控えに戻ったときは、ほかの行の「ほか」の札と入れかわる。「ほか」の中だけ、1行に同じ種類を固めない（人気・勢い・安さを1枚ずつ）。配るのは後ろの行（大トリ）から、約束の行は前から取る。乱数は引かない
- だから、**1手のあとに、頼んでいない行の札が替わることがある**（画面は全部の行を描き直す）
- **約束の最後の1人は断らない**（D-087 (3)）：出演の要求に当てはまる頼める歌手が、足りない組数以下のとき、または**その人が抜けると、いま果たせる約束が果たせなくなる**とき、お断りと保留を 0 にする（理由の行 `offer.texts.promise`「スポンサーとの約束のため」）。だから、秋に入ったときに果たせる約束が、お断りで果たせなくなることはない
- `autoOffer`：頼める札の歌手から、約束 → 届いていない世代 → 人気÷ギャラ の順（引退を宣言した歌手は、ほかに頼める人がいるあいだ頼まない）で、そろうまで続ける。果たせる約束に当てはまる歌手か、引退を宣言していない歌手が控えにしかいなければ、1枚入れてから頼む（画面には出ない）
- **最初の曲順**：打診で入った歌手は `place` の位置に置く（出場者がそろっているときだけ。降板で減ったあとは前の決まり）。約束ではないので、動かしても調整費はない。ラストステージの歌手が大トリを求める決まり（12.4）が先
- `boost`：今年の話題の歌手がその行の位置で歌うときの上乗せ（ほかの歌手は null）。世代の取りこぼしの係数を**掛ける前**の数で、実際に効くのはこれ以下（効く分は曲順の `surgedBoost`）。春の当たりは秋にはない
- `offer.booked`：声がけ済みの歌手（曲順の並び）。`release` は 12.3 の見込み（取り消せなければ null）。声がけ済みの歌手は `rows` には出ない
- **ケチ進行の「安い歌手に替える」**：替えられる人が最大 `cut.singerOptions`（3人）、相手は1人ずつ。選べる相手は3人まで

**保存**：版 `v` は 1 のまま。`counts.spins.booking`・`bookingReach` のない古い保存には 0 を入れる（`save.js` の `fillNew`）。候補・スロット・打診の行は年の始めにはないので、手当ては要らない

**sim の2つの AI**（スロットの期待値は見ない。**T-717 のあとは変えない**）

- **balanced**（春）：指名の歌手（払えるときだけ）のあと、1組選ぶたびに点を数え直し、選べる数の残る行の札のうち、払える範囲で点のいちばん高い人を選ぶ。点＝Σ 世代の（届き方 ÷（1 ＋ 選んだ歌手の届き方の合計））× `offerWeights`。払える＝残り − 選んだ歌手の全額（声がけ料＋残り）− 埋まらない出場の枠をいちばん安い歌手で埋めた額 が、予備費（`config.sim.reserve` × 予算の合計）以上
- **popular**（春）：指名の歌手のあと、選べる数の残る行の札のうち、人気の高い順（払えるかは見ない）
- どちらも、出演の要求の席を残せなくなる人は選ばない。打診は、相手を頼める札に限るほかは前の決め方のまま
- **遊び方**（参考。9.5節の `style`）：`mainButton`（どの画面も `actions()` の先頭を選ぶ＝主ボタンだけの人。5年続投の目安 20〜35%）、`recommended`（出演交渉だけ、おすすめのまま）、`favorite`・`longshot`（出演交渉だけ、その列でまとめて選ぶ）。あとの3つは、ほかの場面を balanced で決める

### 12.10 毎年ちがう企画会議（企画書16.9。T-721〜T-728。1回目の決まりと数は 2026-12-26 に T-721〜T-723 の実装に合わせた。「数」の節と「M2」は計画のときのまま）

**M8 で一部廃止（2026-12-27 の計画）。食い違うところは 13節が正**

企画書2節・15.5 の企画会議（テーマ3つ・司会3人）を置きかえる。見た目と動きの正は `docs/mock/plan-meeting.html`（**数は見本の仮**。正はこの節と sim）。内部の名前は `theme`・`pickTheme`・`choices.theme` のまま使い、**画面の字は「企画」にそろえる**。【変える】＝いまの `plan.themes[].effect`・`effectTexts`（世代 +1・出来・話題性）、`themeFit` の中身、`recommended` の決め方、司会の `boost` だけの効き目、`spinOf` に渡す段の数。乱数の本筋（`state.rng`）の順は、下に書いた1か所のほか変えない。

**1回目（M1）**＝空気8・企画9・司会7・裏番組3。**2回目（M2）**＝企画3つ（手作りの年越し・サプライズ中継・さよならステージ）。M2 の決まりは最後にまとめる。

```js
// ---- 新しいファイル src/engine/plan.js（Dopa.plan）。order.json は money.js の前。いま show・booking・binds・casting・uta にある themeOf を、ここの1つに寄せる ----
// ---- config ----
config.plan.airs   = [ { key, label, text, themes: [企画の id] } ]                    // 8つ。どの空気にも M1 の企画が2つ以上
config.plan.themes = [ { id, name, big, text, note, who, need, rules: [rule] } ]    // big 大きい字・text 決まり・note どんな年か。{…} は rules・need の数で埋める（数を2か所に書かない）
//   who  = { genres?, tiers? } | null    企画の相手（どれか1つに当てはまれば）。themeFit・「テーマに合う」の札・★・イベント枠の効き目・K5 はこれだけを見る
//   need = その年に出せる条件：who に当てはまる歌手の人数の下限（省けば 0＝いつでも出せる）
config.plan.hosts  = [ { id, name, short, cost, anchor, text, worth, rules: [rule] } ]   // worth は「だいたい何ポイント分か」（おすすめ・AI・ケチ進行の失うものの大きさ。画面に出さない）
config.plan.offer  = { themes: 3, hosts: 3, fits: [1, 2], cheapHost: 1.1, stream: 'plan' }   // fits 空気に合う企画の数・cheapHost 局アナのほかの1人の出演料の上限
config.plan.bonus  = { air: 0.5, repeat: -1 }                                         // 番組全体（%ポイント）。見本の +3・−2 は使わない（下の「数」）
config.show.rivals[].ura = { label, text, gens?: [世代], until?: 分, drain, guard: 'reach'|'hit' }     config.show.rivalYear.quiet = { rate: 0.5, label, text }
config.show.clamp  = [5, 95]                                                         // 55 → 95。大トリ一本勝負の大穴（+32）が上限で切れ、札の数がうそになるため
// ---- state ----
state.air      = { key, themes: [id ×3], hosts: [id ×3] }       // 年の始め（create・nextYear の最後）に決める。並びは画面の並び
state.lastPlan = { theme, themes, hosts } | null                  // 去年の企画と、去年出た3つずつ（1年目は null。nextYear で startYear の前に入れる）
state.hitCount = 0                                                // 出演交渉で当たった組の数。回したときに決まり、そのあと歌手が来なくなっても変えない
// ---- 操作は増やさない ----   pickTheme・pickHost は今年の3つだけを受け付ける。それ以外は rejected
// ---- view ----
air        = { key, label, text, rival: { key: 'r1'|'r2'|'r3'|null, label, text } }       // どの phase でも（4月1日から見える）。rival.key が null なら「静かな年」
plan       = { themes: [{ id, name, big, text, note, picked, air, repeat, fitCount }],     // air・repeat は上乗せの数（なければ 0）。fitCount は相手が顔ぶれに何人いるか（who がなければ null）
               hosts: [{ id, name, cost, text, picked, canPick, leftAfter }],
               odds: { note, tiers: [{ key, label, prob, value, changed }] },              // 「この企画の年の出演交渉」。選んでいる企画の、決まりの効く相手の数。note はだれ・どの枠の数か
               leftAfter, canProceed, blockers, recommended: { theme, host, reason } }
policy     = { theme: { id, name, big, text, favors } | null, host, target, line, binds }  // favors は相手の短い文（「演歌・歌謡曲」など。いなければ ''）。line「企画：{name}（{big}）｜司会：{host}｜目標 28.0%」
booking    += { tiers: [{ key, label, off }], bonus: { need, value, got } | null }         // off＝今年はどの札も当たりなしの段。bonus は「○組以上当たると」の企画だけ（got は回したあと。回す前は null）
card       の prob・value は決まりを入れたあとの数。当たりなしなら両方 0       orow・ocard（秋）は変えない（秋は当たりがない）
stage.options[].cost は決まりを入れたあとの代金。+= baseCost（元の代金）
planHistory = [{ year, themeId, name, big, avg }]（去年までの企画。どの phase でも）   show・result の extraItems = [{ kind, text, value }]（extras に種類と上乗せの数を付けたもの）
show.extras の文 += 空気に合う・去年と同じ・○組当たり・司会の当たり外れ・裏番組   showStarted.extras += { kind: 'air'|'repeat'|'hits'|'roll'|'ura', id: null }
// ---- イベント ----
bookingSpun += { bonus: { need, value, got } | null }       yearStarted += { air: key }
```

**今年の空気・3つの企画・3人の司会**（どれも本筋の乱数を引かない。`rivalYear` と同じ作り）

- **乱数の流れ**は `[stream, シード, 年]`。空気だけは `[stream, シード, 何巡目か]` で8つを混ぜた並びから順に取る（8年で8つが1回ずつ。巡の変わり目で同じ空気が続くときは、次の巡の1つ目と2つ目を入れかえる）
- **出せる企画**：`need` を満たすもの。顔ぶれは年の始めに決まる（ジャンルと格は年の途中で変わらない）
- **必ず守ること**（テストで見る。seed 1〜300 × 10年 × 2つの AI）：
    - **A1** 3つは全部ちがう。今年の空気に合う企画が1つ以上2つ以下
    - **A2** 合うもののうち1つ以上は、去年選んだ企画ではない（例外：合うほかの企画が `need` を満たさない年だけ。そのときは去年の企画が合うものとして出る）
    - **A3** 去年と同じ3つの組は出ない。去年の企画は、ほかの2つに入ってよい（選べば `bonus.repeat`）
    - **A4** 出た企画の `need` は必ず満たされている
    - **A5** 司会3人のうち1人は局アナ（`anchor`）。ほかの2人のうち1人は出演料 1.1億円以下。局アナのほかの2人が、去年と同じ2人にならない
- 並び：企画はくじの並びのまま（合うものを先頭に固めない）。司会は出演料の高い順
- `state.air` は決めたものを持つ（続きから・config の直しで変わらないため）。空気の文と裏番組は 4月1日から view にあり、年の進行に1行、企画会議の上に大きく出す

**裏番組**：新しいくじを足さず、いまの `rivalYear`（局ごとの強い・ふつう・弱い）から決める。**目玉の局＝いちばん強い段の局**（同じなら別の流れのくじ）。強い段の局がない年は `quiet.rate` の割合で「静かな年」。だから、見えている裏番組と、本番の他局の強さが食いちがわない。

| 局 | 見出し | だれ・いつ | 取られない時間 |
| --- | --- | --- | --- |
| r1 | 裏は大御所のお笑い特番 | 50代以上 −1.5 | その世代に強く届く（`fatigue.strongAt` 以上）歌手の時間（`guard: 'reach'`） |
| r2 | 裏は若者向けの格闘特番 | 10代・20代 −3.0 | 同じ |
| r3 | 裏は話題のドラマ一挙放送 | 21時まで、全世代 −1.5 | 出演交渉で当たった歌手の時間（`guard: 'hit'`） |

- `drain` は世代ごとの数字から引く。「取られない時間」があるので、だれを呼ぶか・どの企画にするかの答えが年で変わる（ただ引くだけだと、どれを選んでも同じだけ下がり、判断に効かない）

**効き方（`rules` の種類）**。1つの企画・司会＝行の並び。`plan.js` の `rulesOf(state)` が企画と司会の行を合わせて返し、式の側は**種類だけ**を見る（企画の id で分けない）

| 種類 | 形 | どこに効くか |
| --- | --- | --- |
| `odds` | `{ who?, rows?, tiers?, prob?, value? }` | 出演交渉の札とスロット。全部の条件に当てはまる札の、当たりの確率・上乗せを何倍にするか。`prob: 0` は当たりなし。確率の上限は 0.95 |
| `hits` | `{ atLeast, value }` | 当たりが `atLeast` 組以上なら、番組全体に `value` |
| `close` | `{ times }` | 接戦ボーナス（`show.close.per`）を何倍 |
| `stagePrice` | `{ times }` | 演出の代金を何倍（`money.decimals` で丸める） |
| `rating` | `{ value }` | 番組全体に `value`（いまの司会の `boost`） |
| `gens` | `{ gens, value }` | その世代の数字に `value` |
| `roll` | `{ prob, hit, miss }` | 本番の始めに、シードと年から決まるくじで `hit` か `miss` を番組全体に |
| M2 | `stageOff`・`budget { value }`・`guest { count, times }`・`farewell { rate, times }` | 下の「M2」 |

- **札の数はそのとおりに効かせる**（D-087 (1) と同じ）：空気・去年と同じ・`hits`・`roll` は、世代の取りこぼしの係数を掛けた**あと**に足す。`rating`・`gens`・裏番組は、いまの司会と同じく掛ける前
- `odds` の式は `plan.odds(state, singer, rowKey, tier)` の1か所。候補の札（view）・`entriesOf`・`spin`・おすすめ・AI が同じ関数を使う
- **当たりなしの札は回さない**：`spins` に入らず、乱数も引かない（**本筋の乱数の数が変わる1か所**）。選んだ歌手が全員当たりなしなら、だれも選ばないときと同じく、回さずに閉じる。出演はいつもどおり決まる。`hits.total` は回した組の数

**企画（M1 の9つ）と空気**（数は T-723 で決めたもの。正は `config.plan`。「合う相手」がない企画は `who: null`）

| id | 企画 | 決まり（仮の数） | 相手 `who` | `need` | 合う空気 |
| --- | --- | --- | --- | --- | --- |
| `tear` | 涙と感動の名曲 | 演歌・歌謡曲の上乗せ ×2 | 演歌・歌謡曲 | 3 | `showa`・`family` |
| `heisei` | 平成リバイバル | 90〜2010年代の上乗せ ×2 | 90〜2010年代 | 3 | `heisei` |
| `next` | 次世代ブレイク | 初出場の確率 ×2 | 初出場 | 3 | `oshi`・`viral` |
| `finale` | 大トリ一本勝負 | 大トリの上乗せ ×4・確率 ×2、ほかの枠は当たりなし | なし | — | `music`・`rich` |
| `longshot` | 大穴まつり | 大穴の確率 ×2、本命は当たりなし | なし | — | `viral`・`music`・`poor` |
| `open` | 歌い出し勝負 | はじめの2組の確率 ×2・上乗せ ×2 | なし | — | `oshi`・`heisei` |
| `all` | 全員が主役 | 4組以上当たると全体 +1.5 | なし | — | `family`・`oshi`・`poor` |
| `rivalry` | 朱銀ガチ対決 | 接戦ボーナス ×1.5 | なし | — | `music`・`showa` |
| `set` | 豪華セット大作戦 | 演出の代金 半額 | なし | — | `rich` |

司会（M1 の7人。数は `config.plan.hosts`。女優の数と人気アナの名前は 12.11 で変わる）：`big` 天野まさる 2.0億・全体 +1.5／`actress` 女優 白石のぞみ 1.4億・50代以上 +2／`idol` 元アイドル 月野 1.1億・10〜30代 +3／`doku` 毒舌芸人 黒部 1.0億・`roll`（35%で +4、外れで −1）／`pop` 早瀬あかり 0.8億・全体 +0.7／`twin` 双子の漫才師 0.6億・接戦ボーナス ×1.25／`ana` 局アナ（若手）0.2億・なし。

**合う相手のない企画**（6つ）のとき

- `themeFit` は全員 false。★・「テーマに合う」の札・`featureFit`・イベント枠の効き目（`booking.feature`）は出ない。`rows` の `feature` の `note` は「テーマの見せ場」の代わりに `noteFree`「番組の見せ場」
- **K5 は「合う相手のいる企画の年だけ」**。候補を作る順（`booking.build.first`）は、合う相手のない年はイベント枠を先頭に置かず `ootori`・`tori`・`midpoint`・`feature`・`openers`（いまの順のままだと、いちばん人気の歌手がイベント枠に入り、大トリが弱くなる）
- **K6（新しい）**：春の15枚の札を合わせて、顔ぶれにいるかぎり、**どの世代にも強く届く（`fatigue.strongAt` 以上）歌手が1人以上**いる（K1〜K5 が先。④の2枚目・3枚目で足す）。理由：PM の試しで、相手を世代で広く取る（いまの `heisei`）のをやめただけで、1年目の取りこぼしの係数が 0.898 → 0.85〜0.86、平均視聴率が約 −1.5 になった。**企画の決まりより、候補の顔ぶれの偏りのほうが大きく効いてしまう**
- 指名の枠（12.5 の `nominate`）：当たりのある行が1つだけの企画（`finale`）では、その行の枠を指名の枠に選ばない（1回だけの勝負の相手をスポンサーが決めてしまうため）

**スポンサー・ケチ進行とぶつかるところ**

- 演出の禁止 × 半額：禁止の演出は選べないまま、ほかが半額。ケチ進行の「演出をとりやめる」で戻る額・`restAfter`・おすすめ・AI・I7 の「全部買える額」は、**払う額**（`plan.stagePrice(option)`）で数える（いまは `option.cost` を4か所で読む）
- 出演の要求・指名と `odds`：約束が先（K3・K4 は変えない）。約束の歌手が当たりなしの段になることはある（縛りの重さとして残す。札に見えている）
- ケチ進行の「司会を局アナに替える」は、その司会の `rules` が消える。失うものの文は司会の `text`、大きさは `worth`

**おすすめ**（開いたときの選び。11.3 (r1) の企画と司会を置きかえる。`config.sim` は読まない）

- **企画**：今年の空気に合うもの。2つあれば、去年と同じでないほう → `fitCount` の多いほう（`who` がなければ 0）→ 並びの前。理由「今年の空気に合う企画と、予算の3分の1ほどで呼べる司会」
- **司会**：残り × `recommend.host.share` までの出演料で、`worth` のいちばん大きい人（同じなら安い人）。`roll` の司会はおすすめにしない（賭けは自分で選ぶもの）
- **出演交渉**：いまの決まりのまま。ただし行の中で**当たりのある札を先に**見る（大穴まつりで本命ばかりを選ばない）

**sim の2つの AI**（9.5節・12.9 の「T-717 のあとは変えない」を、ここだけ変える）

- **balanced**：企画＝ `空気 + 去年と同じ + config.sim.balanced.themeWorth[id]`（T-723 の表で測った平均。運を見ない知識の人）のいちばん大きいもの。司会＝予備費を残して払える `worth` の大きい人（`roll` は期待値）。出演交渉＝いまの点 ×（1 ＋ `config.sim.balanced.hitWeight` ×（**企画で変わった分**の 確率×上乗せ））。企画で変わらない札は、いまと同じ点（`hitWeight` 0.15）
- **popular**：企画は並びの先頭、司会は払えるいちばん高い人、出演交渉はいまのまま（企画を見ない人）
- 遊び方（`style`）に足す：`theme:<id>`（その企画が出た年は必ず選ぶ。ほかは空気に合うもの）・`planAir`（いつも空気に合うもの）・`planRandom`
- `yearRow` に足す：`air`・`theme`・`host`・`themeAir`・`themeRepeat`・`hitsBonus`。`tools/sim.mjs --plans` は T-723

**保存**：版 `v` は 1 のまま。`fillNew`：`lastPlan` null、`hitCount` 0、`air` は同じ関数で作る（`lastPlan` null のまま）。形の検査：`air` の `themes`・`hosts` が config にある id の3つ（なければ作り直す）。古い id の企画は年の始めの保存に入らない（`choices.theme` は null）

**数**（計画のときの PM の試し。いまの数ではない。作業ツリーの外の書き捨て。balanced 400プレイずつ、**毎年その決まりだけ**。誤差は平均で約 ±0.25、5年続投で約 ±5pt。司会・裏番組・K6 は入れていない。合否ではない）

| 毎年その決まり | 平均視聴率（決まりなしとの差） | 5年続投 | 読み方 |
| --- | --- | --- | --- |
| 決まりなし（イベント枠を後ろに） | 30.43（0） | 29% | 比べるもと。いまの本物（テーマの世代 +1 など込み）は 31.68・42% |
| 空気 **+3**／+1 | +3.6／+1.2 | **62%**／42% | +3 は、ほかのどの決まりよりも大きい。**見本の数のままだと「空気に合う札を選ぶだけ」になる** |
| 4組以上 **+5**／4組以上 +2／5組以上 +3 | +2.7／+1.1／+0.5 | 51%／39%／34% | 本命6人なら4組以上は約7割で当たる。+5 はいつも正解になる |
| 大トリ ×3／×5（ほかは当たりなし） | **−0.9**／−0.7 | 26%／28% | 5つの枠の当たりを捨てる損のほうが大きい。→ 仮の数に「確率 ×2」を足した |
| 大穴 ×2・本命なし | +1.0（主ボタンだけの人は −0.4） | 49% | 選び方しだいで得にも損にもなる。よい形 |
| はじめの2組 確率×2／確率×2・上乗せ×2 | +0.9／+1.4 | 40%／49% | |
| 接戦 ×1.5／×2 | +0.9／+1.7 | 37%／47% | |
| 演出 半額 | +0.7（主ボタンだけの人 +0.6） | 36% | 演出を全部買える年（I7）が 35% → 81% |
| 初出場の確率 ×2 | +1.9 | 47% | 決まりより、若い世代に届く札が増える分が大きい（K6 で小さくなる見込み） |
| 90年代・2000年代の上乗せ ×2 | **−0.8** | 27% | 同じ理由で逆に下がる（K6） |
| 演出なし・予算 +3億円 | **−1.1**（主ボタンだけの人 −0.7） | **10%** | お金があっても、視聴率に替える先が少ない。M2 で数を直してから入れる |

**M2（あとで足す3つ）**：1回目を見せたあと、同じ形で足す。遊び方の外側（年の流れ・急な話・引退）に手が入るので分けた

- `hand` 手作りの年越し（合う空気：`poor`・`family`）＝`stageOff` ＋ `budget`。`stageOff`：演出の発注の日は**画面を開かずに閉じ**、履歴に1行（4.2節「予定のイベントは毎年かならず開く」の例外。タップが1つ減る）。`done` に `stage` を入れる（急な話の抽選はその翌日から、いまと同じ）。`budget` は企画会議の確定で予算の合計に足す行（`adjust`）。**企画会議の司会の `canPick`・`leftAfter` は、選んでいる企画の `budget` を足した残りで数える**。企画を替えて、選んだ司会が払えなくなったら、払えるいちばん `worth` の大きい司会に替わる。演出の禁止だけの縛りは守れる（スポンサー営業に「今年は演出を使わない」）。引退の歌手の「無理な演出」の代金（12.4）は演出の発注ではないので、いつもどおり。I7 はこの年を分母から外す
- `surprise` サプライズ中継（`viral`・`rich`）＝`guest`。急な話が2回来て、呼ぶと上乗せ ×2。`state.guest` を1つから並び（`guests`）にする（view の `show.guestAt`・`order.guestAt` も並び）。`guest.options` を4人に増やし、2回は別の人・別の時刻。2回とも必ず来るように、日を別の流れで先に決める
- `farewell` さよならステージ（`showa`）＝`farewell`。引退宣言の確率 ×2・ラストステージの上乗せ ×2。相手は「引退のうわさがある歌手」（`who: { hint: true }`）、`need` 1（1年目は出ない）
- ほかに：裏番組の見出しを局ごとに3つ、毒舌芸人の当たり外れの見せ場（本番の始めのリール）

**置きかわるところ**（T-728 のあとの記録の回で写す）：7節の `plan`・`policy`、11.2 の (q4)(q5)(q6)、11.3 (r1) の企画と司会、12.9 の `tiers` の読み方・K5・おすすめ・AI、9.5節の「2つの AI の決め方」、3.1節の `plan`・`show.clamp`。

### 12.11 根拠を見て選べる出演交渉（企画書16.10・D-090。T-729〜T-733。2026-12-26 PM。**案**。T-729・T-730 の実装で直す）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

> **D-093（企画書16.12）で、作戦・上の板・札の view は使わなくなった。正は 12.12**。この節で生きているのは「見込みの出し方」「札の予想」「世代の升」「おまかせ（秋）」「正しさの物差し」と `show.avg`・`performed.avgAfter`。

札に「だれか・いくらか・選ぶとどうなるか」、画面の上に「いまの組み合わせで目標に届くか」を出す。見た目と動きの正は `docs/mock/singer-pick-2.html`（**見込みの式は見本の概算を使わない**。正はこの節）。【変える】＝操作 `pickTier`・おすすめの決め方・おまかせの選び方（下の「置きかわるところ」）。ほかは【足す】。

```js
// ---- 新しいファイル src/engine/forecast.js（Dopa.forecast。order.json は show.js の次） ----
// ---- 画面が呼ぶ口（Dopa.engine に足す2つ。state を書き換えない・本筋の乱数を引かない・同じ引数なら同じ答え） ----
Dopa.engine.board(state, asks?)  -> board | null      // 出演交渉の選ぶ場面（stage 'pick'）と打診（phase 'offer'）だけ。ほかの場面と、回したあと（'spun'）は null
//   春：asks は渡さない（いまの state.booking の選び方で数える）
//   秋：asks ＝ 画面で選んでいる歌手への操作そのもの [{ type: 'offer', singerId, fee } | { type: 'offerFarewellStage', singerId }]。空・省くと「おまかせで埋めたら」
Dopa.engine.boardChange(before, after) -> change       // 2つの board の差（下の「直前に押した札の差」）
board  = { chance,                                     // 目標に届く見込み（%。1〜99 の整数）
           target,                                     // 今年の目標
           mid, low, high,                             // 平均視聴率（小数1桁）。mid 期待／low 全部はずれ／high 全部当たり。秋は low・high とも null（当たりはもう決まっている）
           gens: [{ key, label, state: 'ok'|'half'|'no' }],   // 7世代。label は '10'〜'70'
           fills: { <歌手>: [世代のキー] },              // まだ選んでいない札のうち、state 'no' の世代に強く届くもの（赤く光らせる升）。なければキーがない
           cards: { <歌手>: { rating, hitRating } } }   // 札の数（下の「札の予想」）。秋の hitRating は null。秋は頼める札だけ
change = { chance, mid, high,                          // after − before（画面に出ている数どうしの差。high は秋は null）
           lost: [世代のキー], got: [世代のキー] }       // lost 'no' になった・got 'no' でなくなった
// ---- state ----
state.booking.tactics = [{ key, picks: { <行のキー>: [singerId] } }]     // 作戦3つ。出演交渉を開いたときに1回だけ決める（rows と同じ。保存には入らない）
// ---- 操作 ----
{ type: 'pickTactic', tactic: 'safe'|'rec'|'big' }                       // pickTier の代わり。actions() の並びも pickTier のあった所（札ごとの toggleCandidate のあとに3つ）
// ---- view（足すだけ。軽い数だけ） ----
booking += { tactics: [{ key, label, picks, on }] }                      // on は、いまの選び方と同じか（2つ以上が同じ組なら、どれも true）
card    += { cost, fit, reach }                                          // cost ＝ deposit ＋ rest／fit 今年の企画の決まりで、確率か上乗せがいつもの年より大きい（当たりなしは false）
                                                                         // reach ＝ 7世代の ['strong'|'some'|'none']。ジャンルは singers[] の genreLabel・genreShort のまま
ocard   += { reach }                                                     // 値段・断られる確率は、いまの refusal[提示]（amount・p・pLabel）のまま
orow    += { recommended: singerId | null }                              // その行でおまかせが決めるつもりの歌手（全員が受けたとき）。決まった行は null
show    += { avg }      performed += { avgAfter }                        // 自局のここまでの平均（show.avgRating と同じ関数。はじめの組の前は null）。H-079 (3)
// ---- config ----
config.forecast = {
  samples: 12, stream: 'forecast',     // 秋を何回試すか・乱数の流れの名前
  drop: 0.3,                           // 打診のあと、大晦日までに1組が来なくなる割合（主ボタンだけの人の実測 7組 26%・6組 4%）
  gap: 4,                              // 接戦ボーナスを見込むときの、組の得点差
  sd: 1.9, lift: 0,                    // 1年の残りのばらつき・本番との平均のずれ（%ポイント）。--forecast の表で合わせる
  chance: [1, 99], some: 0.3, half: 0.55,          // 見込みの上下・「少し届く」の下限・世代の △ の下限（下の線に対する割合）
  tactics: [{ key: 'safe', label: '手堅く' }, { key: 'rec', label: 'おすすめ' }, { key: 'big', label: '一発狙い' }],
}
```

**なぜ view でなく `board` か**：1回に数ミリ秒かかる（秋を12回試すため）。`view` は1回の描き直しで何度も呼ばれ、sim も毎手呼ぶ。だから重い数は `board` に分け、**画面は1回の描き直しで1回だけ呼んで持つ**。

**見込みの出し方**（PM が作業ツリーの外の書き捨てで試した形。数の根拠は最後の表）

1. **これから先は「おすすめのまま（主ボタン）進めたら」で数える**。おまかせで残りを埋め、演出はおすすめ、代役は立てない
2. **秋の空きは、実際の打診の部品で試す**：`cards.open`・`autoPick` ほか・`refusal`・`holdChance`・`answerOf` をそのまま使い、別の乱数の流れ `[stream, シード, 年, 何回目か]` で `samples` 回。だから「10代に届く人は断られやすい」が見込みに入る。流れは選び方によらず同じ（札を1枚替えたときの差が、くじの違いで動かない）。その年の本当の返事とは別のくじなので、先が読めることはない
    - **見本のように「残りの枠には、いちばん穴を埋める人が必ず来る」と数えてはいけない**：試すと、見込みの上では 100% の年で穴がなくなるが、本番では 43% の年に残った
    - 秋の `asks` は、先にその人たちへ頼み（断られる確率は同じ `refusal`）、受けなかった行をおまかせで埋める
3. 出場者がそろった形（仮の state）を作り、`show.js` の本番の式で平均を出す。`expectedAvg` を「組ごとの分・係数の前」まで返せるように分け、**式は `show.js` の1か所のまま**（`forecast.js` に視聴率・取りこぼし・当たりの式を書かない）。1回の試しごとに違うのは取りこぼしの係数だけとみてよい（演出・並びは1回目の試しの形で1回だけ数える）
4. 期待値で入れるもの：出来（いまの `expectedAvg` と同じ）、目玉（前の組が名演・伝説の名演になる確率 × 押し上げ。config の `highlight`）、接戦（得点差 `gap` で `closeBonusOf`。企画・司会の倍率も効く）、演出（**声がけの残りを引いたあとの残りで `recommendStage`**。だから高い歌手を選ぶと演出が減って見込みに出る）、降りるスポンサーの協賛（`leftAfterBreaks` と同じ関数の残りで数える）
5. 場合分けで入れるもの：**当たりの組み合わせ全部**（最大 2^6）×「○組以上」の上乗せ × 毒舌芸人の当たり外れ（2とおり。どちらだったかは見せない）× 秋の試し × 1組来ない場合（`drop`。来ないのはだれか1人）。それぞれの平均と目標の差を、ばらつき `sd` の正規分布の式で確率にして足す
6. 入れないもの：急な話、急上昇、引退宣言、ニュース、人に頼らない小さなゆれ。平均のずれは `lift`、ばらつきは `sd` に含める

**札の予想**（`cards[].rating`・`hitRating`）

- その歌手がその行の枠で歌うあいだの、自局の数字の平均。**どの札を選んでも動かない**：ほかの出場者によらない分だけで数える（取りこぼしの係数は 1＝全世代に届いたとき、前の組の影響と演出なし、空気・司会・裏番組は入れる）。同じ物差しで15枚を比べるため。世代の穴で下がる分は上の板が受け持つ
- はじめの2組は、1組目と2組目の枠の平均。`hitRating` は当たったときの同じ数（裏番組の「当たった歌手の時間は取られない」も入る）。当たりなしの札は `hitRating` が null
- 画面では整数に丸めて出してよい（`rating`・`hitRating` を別々に丸める）

**世代の升**（`gens[].state`）

- 決まっている歌手（春は選んだ歌手、秋は出場者と `asks` の歌手）の届き方の合計を、線 ＝ `show.shortfall.need` ×（決まった組数。6より少なければ 6）÷ 8 と比べる。線以上 `ok`、線 × `half` 以上 `half`、それより下 `no`（春はいまの値で 0.9 と約 0.5）
- 札の `reach`：`show.fatigue.strongAt` 以上 `strong`、`some` 以上 `some`、ほかは `none`

**直前に押した札の差**：**押した歌手と、押す前の board は画面が持ち、引き算はエンジンの `boardChange`**。春も秋も同じ形にするため（秋の選びは画面の中だけにあり、state にない）。state・保存・イベントは増えない。作戦を押したとき・開いたとき・頼んだあとは差を出さない

**作戦**（`forecast.tactics`。春だけ。乱数を引かない）

- 札の組み合わせ全部（最大 243）を、**軽い点**（札の予想・届き方の足し算・当たりの確率・残りで買える演出）で比べる。重い `board` を総当たりに使わない。まだ決まっていない2組は、顔ぶれの平均の届き方で数える
- 守る順：**T1** 指名の歌手を必ず入れる → **T2** 出演の要求を果たせる（`demands` が全部 `ok`。もともと果たせない会社は除く） → **T3** 声がけの合計が残りに収まる → **T4** `gens` に `no` を残さない（避けられなければ、いちばん少ない組）。T3 に収まる組がなければ、予算に収まるまで行を空ける（空けるのは、指名のない行から）
- 選び方：**手堅く**＝全部はずれの平均がいちばん高い／**おすすめ**＝見込みがいちばん高い／**一発狙い**＝全部当たりがいちばん高い（全部はずれが目標より大きく下がる組は避ける）
- 大トリ一本勝負の年：見込みで選んでも、おすすめの大トリが 95% の本命ばかりになるなら（対抗が半分未満）、その枠だけ対抗を先に見る決まりを残す（1回勝負がはらはらしないため。T-723 の PO の判断）
- 開いたときの選びは「おすすめ」。`recommended`（`{ picks, reason }`）は「おすすめ」の作戦と同じもの。押すと `selected` が行ごとに1つ（いままでの `pickTier` と同じ）。`balanced`・`popular` の選び方は変えない（作戦を見ない）
- 作戦の見込みと最高は、画面が開いたときに1回だけ、`board` を作戦ごとの state（`apply` で `pickTactic` したもの）に当てて出し、年が替わるまで持つ

**おまかせ（秋）**：約束の分（いまのまま先）→ **足りない世代があるあいだはずっと世代の分** → 人気÷ギャラ。`config.offer.auto` の「1人だけ」をやめる。選び方：札の中で、残りの行が全員受けたときに穴がいちばん小さくなる組を考え、その中の**減りの大きい人から**頼む（断られても、まだ替えがきく）。約束の人も、当てはまる中で減りの大きい人から。1手ごとに決め直す。`orow.recommended` は同じ関数を「全員が受ける」として回したもの

**重さ**：この環境の node で、`board` の中央値 8ms 以内（どの枠も選んでいないときは 16ms 以内）、作戦を決めるのに中央値 5ms 以内。スマホは約5倍とみて、1回押して 50ms 以内が目安。足りなければ `samples` を減らす（正しさの物差しを満たす範囲で）

**正しさの物差し**（`node tools/sim.mjs --forecast`。ふだんの出力とゲートには入れない。5分以内）

- 選び方4とおり（作戦3つと、札をくじで選ぶ）× 各600人 × 4年目まで。出演交渉を回す直前の `chance` を書きとめ、あとを**主ボタンだけ**で進めて、目標に届いたかを数える。10%ごとに、出した見込みの平均と、届いた割合を並べる
- **100件以上の区切りは、全部 ±10 ポイント以内**（選び方ごとの表と、合わせた表の両方）。秋の見込み（打診を開いた直後の `board(state, [])`）も同じ表を1つ
- 参考の行：あとを `balanced` で進めた年（見込みより高く出るはず）

**保存**：版 `v` は 1 のまま。年の始めの保存に足すものはない（`booking` は年の途中だけ）。古い保存の司会の id は変わらない

**一緒に直す数**（H-079）：女優 白石のぞみ 50代以上 +2 → **+2.5**（`worth` 1.0 → 1.3。1.4億円に見合う差）。人気アナの名前 → **湊川ことり**（`name` 人気アナ 湊川ことり・`short` 湊川ことり。id は `pop` のまま）

**PM の試し**（2026-12-26。HEAD 50c2e9d の `src/` を読むだけの書き捨て。800人・主ボタンだけ・4〜5年目まで。合否ではない）

| 何を | 結果 | 読み方 |
| --- | --- | --- |
| 秋を「いちばんよい2人」で埋める見込み | 65% と出た年に届いたのは 37% | 見本の数え方は使えない |
| 秋を12回試す見込み。いまのおすすめ | 3→8・15→18・25→23・35→36・45→45・55→50・65→51・74→65 | 合わせる前から、ほぼ ±10 の中。上のほうだけ高く出る |
| 同じ。札をくじで選ぶ人 | 3→2・16→12・25→12・35→15・45→16・55→26・64→33 | 約束を外して会社が降りる分を入れていなかった（上の 4 で入れる） |
| 見込みで選ぶおすすめ（T4 あり） | 本番に穴が残る年 38% → 27%、平均 29.8 → 31.5、5年目に入れた人 28.6% → 36.7% | 目標 33.5 で 26.4%、34.0 で 18.8%。**目標は +0.5 ほどが目安** |
| おまかせだけを穴埋めに | 打診のあとの穴 31% → 27% | 効くのは春の選び方のほう |
| 重さ（この環境） | 板 中央 4.9ms（全部空き 14.6ms）、作戦 3.6ms | 上の「重さ」の数の元 |

**置きかわるところ**（最後の記録の回で写す）：12.9 の春の操作 `pickTier`・「おすすめ」・秋の `autoOffer`・遊び方の `favorite`／`longshot`、9節の `[data-tier-all]`・見本 `booking:longshot`・`ui.singerCard` の引数、5節のおまかせ、3.1節の `booking.share`・`soloTiers`・`offer.auto`。消すもの：`booking.pickTier`、`config.booking.share`・`soloTiers`、使わなくなった `booking.texts` の文、`offer.auto.generationPicks`

### 12.12 歌手選びを1年の4回に分ける（企画書16.12・D-093。T-734〜T-740。2026-12-26 PM。**案**。T-734・T-735・T-739 の実装で直す）

**M8 で廃止（2026-12-27 の計画。T-802・T-803 で消す）。正は 13節**

1回の画面で見る視点を1つにする。見た目と流れの正は `docs/mock/singer-pick-4.html`（**見込みの式・当たりの数・顔ぶれは見本の概算を使わない**）。【変える】＝出演交渉を年1回 → 3回、打診の日、`board` の形、おすすめの決め方、指名の判定の時、イベント枠の効き目の相手。【消す】＝作戦（`pickTactic`・`tactics`）、`boardChange`、最後の「消すもの」。(f1)〜(f9) は `docs/backlog.md` の同じ名前の節の PO の判断（ここは推奨の形で書いた。違う返事ならここを直す）。

**暦**（日は仮）

| 日 | 予定のイベントのキー → phase | 決める枠（行） | 視点 `eye.key` |
| --- | --- | --- | --- |
| 5/12・5/19 | `plan`・`sponsor`（いまのまま。**契約と縛りは、5月の出演交渉より前に決まっている**） | — | — |
| 5/26 | `booking` → `booking` | `ootori`・`tori`・`midpoint` から1人ずつ | `theme` 今年の企画 |
| **8/25** | `summer` → `booking` | `openers` 3組から2組 | `summer` 夏フェスとスポンサーの推し |
| **9/20** | `trend` → `booking` | `feature` から1人 | `trend` 今年の流行り |
| **10/10**（いま 9/5） | `offer` → `offer` | 残り2組（`pos3`・`pos5`）と、それまでに空けた枠 | `gens` まだ届いていない世代 |
| 10/18・11/20 | `stage`・`announce`（いまのまま） | — | — |

- 1つの phase を別の日に3回開く形は、前の育成スピンと同じ（3節「予定のイベントのキーと phase の名前」）。**phase の名前**を使う：`state.phase`・`eventOpened.key`・`eventClosed.key`・画面の id。**予定のキー**を使う：`config.events`・`eventDates`・`next.key`・`state.done`・`state.event.scheduled`
- 打診の日に合わせて動くもの：引退宣言の終わり `farewell.announce.to` 9/4 → **10/9**、打診の前と後で分ける活動自粛（式はそのまま）。打診のあとのトラブルの期間が約35日短くなる（I1 が下がる。直すのは T-739）
- 急上昇は、いまと同じく `done` に `booking`（5月）が入ったあとから

```js
// ---- config ----
config.booking.rounds = [ { key: 'booking'|'summer'|'trend', month: '5月', label: 'トリ・中締め', rows: [行のキー], eye } ]   // 4つ目（10月・残り）は打診の分。見出しの帯にも使う
config.season = {                                            // 新しいまとまり（式は src/engine/season.js か booking.js。dev-engine が決める）
  stream: 'season',
  fest:  { crowd: [[下, 上] ×3]（万人。1位から）, prob: 2 },            // 1位の当たりの確率を何倍
  trend: { value: 2, kinds: [ { key, title, text, who: { genres? | gens? }, lit: 'genre'|'gens' } ] },   // 8つ。合うのは曲（ジャンル）か、強く届く世代だけ（札に見えている項目で決める）
}
config.booking.reasons = [ { key, text, lit: [項目], when } ]      // 理由（下の表。並びが優先順）
config.plan.themes[] += star: { kind, text, lit }                  // 5月の ★ の付け方（下の表）
// ---- state ----
state.booking = { round, stage: 'pick'|'spun', rows: [{ key, cards: [{ singerId, tier, rating, reason }], picks }], rec: { <行のキー>: [singerId] }, spins } | null   // 開いたときに1回だけ決める
state.season  = { fest: [{ singerId, crowd }]（1位から3つ）| null, trend: <流行りのキー> | null }   // 年の始めは両方 null
state.shown   = [singerId]                                         // 今年の出演交渉の札にもう出た歌手（年の始めに []）
state.offers.notes = { gens, cards: { <歌手>: { rating, reason } } }  // 打診の札の数と理由（開いたとき・頼んだあと・取り消したあとに決め直す）
state.bookings・hitCount は回ごとに足していく　　history[] += { trend }（去年の流行りを知るため）
// ---- 操作（足さない。pickTactic を消す） ----  toggleCandidate・proceed（回す → 閉じる）が3回。打診はいまのまま
// ---- 口 ----
Dopa.engine.board(state, asks?) -> { chance, gens: [{ key, label, state }] } | null    // 出演交渉（pick と **spun** も）と打診。ほかは null。差は、画面に出ている整数どうしを画面が引く
// ---- view ----
steps    = [{ key, month, label, state: 'done'|'now'|'later' }]（4つ）                 // booking と offer のあいだだけ（ほかは null）
eye      = { key, lead, title, strong, text, fest: [{ rank, singerId, crowd }]|null, gens: [{ key, label, state }]|null }   // booking.eye・offer.eye。title の中の strong が金色の字
booking  = { round, stage, eye, items: [項目], rows: [{ key, label, note, take, cards: [card] }], spins, hits, bonus: { need, value, now, got }|null,
             demands, totals, leftAfter, breaks, leftAfterBreaks, later（このあと決める組数）, recommended: { picks }, blockers: [] }
card     = { singerId, tier, picked, slot, reason: { key, text, star, lit: [項目] },
             rating, prob, value, cost, deposit, rest, gens: { from, to }（強く届く世代の端。なければ null）, reach,
             fest: { rank, crowd }|null, pact: { sponsorId, add }|null, demandedBy, needed, labels }
offer    += { eye, items }　orow.recommended（いまのまま）　ocard += { reason, rating, gens, reply（1 − 断られる確率。％の整数） }
trend    = { key, title, who } | null（9月に決まったあと、どの phase でも）
項目 = 'fest'（8月）・'pact'（8月。推しのいる年だけ）・'genre'・'gens'・'cost'・'rating'・'hit'（春〜9月）・'reply'（10月）　　items の並びが札の行の並び
// ---- イベント ----
eventOpened（booking）+= { scheduled, detail: { fest }|{ trend }|null }　　bookingSpun・bookingClosed += { round }
```

**4回のつながり**

- **お金**：声がけ料・残りの取り分けは、回ごとに閉じるときに動く（16.3・16.7 のまま）。値段は**その日の相場**から数える（5月は年の初めの相場。急上昇した歌手は8月・9月には高い）。0を割れば、その回のすぐあとにケチ進行。調整費・違約金・取り消しは打診と曲順の画面だけ（いまのまま）
- **空けた枠**は、次の回には出さず、10月の打診の行になる。4回とも同じ
- **指名（推し）は8月だけに出す**。5月と9月の札には出さない（「8月に出ます」は出さない。スポンサー営業と方針の行で見えている）。判定は**8月を閉じたとき**（`BROKEN.booking` を、その歌手の行がある回だけで見る）。指名の歌手は、8月を閉じるまで引退を宣言しない（守れない指名を作らない）
- (f2)：指名を持つ会社は `s2` だけにする（いまは s1・s2 の両方と契約する年が 43%。8月の3枚のうち2枚が推しになり、選ぶ所がなくなる）。s1 は出演の要求だけ
- **引退**：宣言した歌手（声がけしていない人）は8月・9月の候補に出さない（10月に特別な頼み方。12.4 のまま）。うわさの人を先に選べばラストステージになりうる
- **早く決める得・待つ得**：早い＝相場が上がる前・ラストステージ／待つ＝夏フェス・流行り・世代が見えてから、活動自粛の期間が短い。新しい仕組みは足さない
- **○組以上**：3回の当たりの合計で数える。`bonus.now` はいままでの数、`got` は9月を回し終わるまで null（先に届けば true）

**候補**（回を開いたときに決める。本筋の乱数を引かない）

- **R1** 1行3枚まで。同じ画面で1人は1行だけ。声がけ済み・去年の約束を破られた・引退を宣言した・（8月のほかは）指名の歌手は出さない。前から人気の高い順に本命・対抗・大穴（段は当たりの数のため。画面に字は出さない）
- **R2** まだ札に出ていない歌手を先に。足りないときだけ、前の回で選ばなかった歌手がまた出る（5月の9枚＋8月・9月の6枚。10月は残った全員から）
- **R3（約束）** どの回でも、その回の札から選べば、あとの回と10月で契約した会社の出演の要求を全部果たせる（K4 の代わり）。足りない組数があとの席の数より多くなる回では、要る組数の行に当てはまる歌手を出し、`needed: true`（だれも選ばないと果たせなくなる）。`demands[].ok` はいまの意味のまま（あとの席＝あとの回＋10月）。10月に入ってからは 12.9 の F3・「最後の1人は断らない」のまま
- **R4（★がある）** 5月：相手のいる企画なら、大トリ → トリ → 中締めの順に各行1枚（顔ぶれにいるかぎり。1行に2枚まで）。8月：1位がいつも1枚。9月：流行りに合う人が1枚か2枚
- **R5** 5月の9枚の中に、顔ぶれにいるかぎり、どの世代にも強く届く人が1人以上（K6 の代わり）

**夏フェスと流行り**（どちらも別の乱数の流れ `[stream, 何の, シード, 年]`。本筋を引かない）

- **夏フェス**：8月の3枚が、その年の1〜3位。勢いを重みに1位から引き、動員は順位ごとの幅から。札に出す3人だけの順位なので「1位なのに候補にいない」が起きない
- **流行り**：9月を開くときに、合う人が候補にいる種類から引く。去年と同じもの・今年の企画の相手と同じジャンルのものは避ける（なければ去年と同じ以外）。だから、どの年も合う人が1人以上
- どちらも、その日の履歴に主な話を1行（kind `world`・major）。`ambient.world` の「昭和歌謡が静かなブーム」「夏フェスで2010年代の曲」「短い動画で90年代の曲」は食いちがうので、**行の数を変えずに**文だけ替える（数を変えると本筋の結果がずれる）
- **本筋の乱数**：5月の `proceed` の前までは、1年目はいまと同じ。そのあとは、回す日が3つに分かれ、8/25・9/20・10/10 が「開いて止まる日」に、9/5 がふつうの日になるので変わる。引く場所と、1日の中の順は変えない

**当たりの数**（`plan.odds` の1か所のまま。季節も `odds` の決まりとして足す）

- 1位は確率 ×2、流行りに合えば上乗せ ×2。企画の決まりとは**掛け合わせる**。確率の上限は 0.95（`plan.probMax`）
- (f3)：季節の効き目が付く札は、企画の「当たりなし」を受けない（大トリ一本勝負の年でも、1位と流行りの人は回る）。上の見出しの「1位は当たりやすさ2倍」がどの年もうそにならない
- (f4)：イベント枠の効き目（`booking.feature`）の相手を、企画から**流行り**に替える。曲順・本番の印（`featureFit`）も同じ

**理由**（1枚に1つ。エンジンが開いたときに決め、画面は描くだけ）

- 決め方：①`needed` → 「約束に要る人」（★）②今回の視点に合う → ★ ③下の表を上から見て、**同じ行でまだ使っていない**最初のもの。同じ画面で同じ理由は（★を除き）2枚まで。どの理由も札の数で確かめられる本当のこと。字は全角7字まで（★を除く。半角は半分）。出演の要求には短い呼び名 `short`（演歌・初出場・J-POP）を足す
- `lit` は光らせる項目。★ は金色、ほかはうすい青

| 視点 | ★ になる札 | 文 | 光る項目 |
| --- | --- | --- | --- |
| 5月 `who` のある企画（涙・平成・次世代） | 相手の歌手 | 企画に合う！ | genre・hit（次世代は hit だけ） |
| 5月 `finale` | 大トリの行で、確率5割以上のうち上乗せがいちばん大きい札（ほかの行は★なし） | 大勝負の切り札 | hit |
| 5月 `longshot` | 大穴の札 | 大穴の年！ | hit |
| 5月 `all` | 行の中で確率がいちばん高い札 | 当たりやすい！ | hit |
| 5月 `rivalry` | 行の中で安定度がいちばん高い札 | 接戦に強い | rating |
| 5月 `set` | 演出（オーケストラ・ドローン）の効くジャンル。1行1枚まで | 演出が映える | genre |
| 5月 `open` | 行の中でいちばん安い札（見出し「勝負は8月。ここは堅く」） | 8月のため節約 | cost |
| 8月 | 1位／推し | フェスで1位！／スポンサー推し（1位で推しなら1位を先に。pact も光る） | fest・hit／pact |
| 9月 | 流行りに合う | 流行りど真ん中 | genre か gens・hit |
| 10月 | 足りない世代（`gens` が ok でない）に強く届く（減りの大きい順に行で2枚まで） | 10・70代に届く | gens |

| ③の表（上から） | 当てはまる札 | 光る項目 |
| --- | --- | --- |
| いま急上昇 | 今年急上昇した | rating |
| 約束の{演歌など} | まだ足りない出演の要求に当てはまる | genre |
| 最後の舞台かも | 引退のうわさ（10月は、宣言した人の「最後の舞台」） | rating |
| 企画に合う | 8月・9月に、企画の決まりで当たりがよくなる | hit |
| 数字はいちばん／当たれば大きい／幅広い世代に／10代に強い・70代に強い／いちばん安い／当たりやすい | 行の中でいちばん・4世代以上・確率7割以上 | rating／hit／gens／gens／cost／hit |
| 手堅い数字 | 残り | rating |

- 10月に足りない世代がない年は★なし。見出しは「全世代に届く！ あとは好みで」
- 協賛の字は「外すと −4億」（契約の協賛はもう予算に入っている。選んで増えるのではなく、外すと減る。(f8)）

**おすすめ**（開いたときの選び。(f1)）：推しを入れる → 出演の要求を果たせる（できれば、あとの席に1つ余りを残す）→ あとの席の分のお金を残して払える → **★の枚数がいちばん多い** → その中で見込みがいちばん高い組。払えなければ行を空ける。10月はおまかせのまま（`orow.recommended`）で、画面は最初からその札を選んでおき、替えていなければ主ボタンは `autoOffer`

**見込み**（12.11 の「見込みの出し方」のまま。変わる所だけ）

- まだ開いていない回は、「軽いおすすめ」（推し → 要る人 → ★ → 予想の高い人。払える範囲）で進めた仮の state を作る。**夏フェスと流行りも見込み用の別の流れで引く**（その年の本当の結果が見込みに漏れない）。その回の当たりも場合分けに入れる
- 回したあと（spun）は、出た当たりを入れて数え直す（当たった分だけ見込みが上がる）
- `chance` と `gens` だけを返す。札の `rating` は開いたときに1回数えて state に持つ（ほかの札で動かない。D-091 (e1)・D-092 (2) のまま）
- 重さ（この環境の node の中央値）：`board` 15ms 以内、回を開くとき 60ms 以内

**sim**：`balanced` は★を見ず、見込みのいちばん高い組を選ぶ（回ごとに、軽い点の上から `recheck` 組を測り直す）。`popular` は推し → 人気の高い順。`mainButton` はおすすめのまま。`--forecast` の表は**5月・8月・9月・10月の4つ**。新しい `--stars` は「★の物差し」（T-739）

**保存**：年の始めだけのまま、版 `v` は 1。`fillNew` に `season`・`shown`・`counts` の足りない分。前の版（回534・回513 の形）の年の始めから、新しい暦で続けられる

**yearSeconds・知らせ**：回した組の数の式はいまのまま。知らせの待ちは回した**回数**（1年に最大3）。`counts.spins.bookingRounds` を足す

**消すもの**：`forecast` の作戦3つ・`bigLoss`・`tactics`・`boardChange`、`board` の `target`・`mid`・`low`・`high`・`fills`・`cards`（sim と式の中で要る分は中だけに残す）、`booking.tiers[].off`・`booking.tactics`・`booking.slots`・`recommended.reason`・`card.fit` のうち読む所のないもの、使わなくなった `booking.texts`・feedTexts

**置きかわるところ**（最後の記録の回で写す）：12.2 の日と「1回で6枠」、12.5 の指名の枠と判定、12.9 の候補（K1〜K6）・春の操作・スロットの回数、12.10 の K5・K6・イベント枠・おすすめ、12.11 の口・作戦・view、9節の `booking`・`offer` の目印と見本、9.5節の `style`・`--forecast`

## 13. M8 ガチャの約束（企画書17.7・D-106・D-108。2026-12-27 PM。区切りAに要る分だけ。13.10 と `config.gacha` の4つは実装ずみ（T-801）、ほかは**案**）

企画書17.7 のための約束。**1〜12節と食い違うときは、この節が正。** 名前・キーは dev-engine が変えてよい（変えたら報告に書き、記録の回で pm がここを直す）。**数はすべて仮**で、見本 `docs/mock/gacha-3.html` の値を種にする。変わらない約束：エンジンは純粋な関数、乱数は state の rng と、`seed`・`year`・id から作る別の流れだけ、`view` と `actions` は乱数を引かず state を書き換えない（C6・C7）、イベント `eventOpened`・`eventClosed`・`fed` の形、本番と結果の view のうち下に書かないもの。

### 13.1 局面（phase）

`year`（4月1日。引退・デビュー・目標の知らせ。保存はここ）→ `plan` → `sponsor` → `host` → `cast` → `stage` → `year`（10月〜大晦日の年表が自動で流れる）→ `show` → `result` →（`year` か `ending`）

- 抽選の5つのあいだは `year` に戻らず次へ直に進む。日付は `calendar.eventDates` の日へ飛ばす。飛ばした日の小さなできごとは引かない。抽選ごとに年表へ1行
- 抽選の5つは、どれも同じ2段：`ready`（引く前）→ `done`（引いたあと。引き直すか次へ）。**`done` のままで引き直せる**（ルーレットの画面は `proceed` を押すまで変わらない）
- なくなる phase：`budget`・`booking`・`offer`・`guest`・`news`・`cut`・`announce`・`trouble`・`order`。曲順は歌手ガチャの行の順そのもの

### 13.2 操作（`actions` が返すもの）

| 操作 | 出るとき | すること |
| --- | --- | --- |
| `draw` | 抽選の `ready` | 1回引く（`cast` は8組、`stage` は演出2つとゲスト）。券は使わない |
| `redraw` | 抽選の `done`、券が足りるとき | 券を1枚使って引き直す。`cast` は `at`（0〜7）の1組だけ、`stage` は `at`（0〜2）の1つだけ、ほかは全体。直前と同じものは出ない |
| `proceed` | 抽選の `done` | 次へ。先頭（`actions()[0]`）はいつもこれ |
| `advance`・`perform`・`nextYear`・`retire`・`toEnding`・`finish` | いままでどおり | いままでどおり |

- スポンサーの `redraw` は、もらった券を返したうえで1枚使う（`cost` ＝ もらった券＋1）。持っている券が `cost` より少なければ出さない
- `cast` の `redraw`：同じ年に一度出た歌手は出ない。SR 以上が出ない引き直しが続いたら、`config.gacha.pity.times` 回目は必ず SR 以上（年をまたいで数える）。候補が尽きた珍しさは、残りの珍しさに割りふる。確定（天井・企画）の珍しさ以上がだれも残っていなければ、1つ下の珍しさに下げる。**出せる人が1人もいなければ `redraw` を出さない**
- 8連で SR 以上が0組なら、大トリを SR 以上で引き直してから見せる（券は使わない）
- 出せない `redraw`（券が足りない・`ready`・範囲の外の `at`）を渡したら、ほかの不正な操作と同じ扱い

### 13.3 config（`src/engine/config.js` の `gacha`）

| キー | 中身 |
| --- | --- |
| `tickets` | `{ start, win }`：1年目の初めの枚数、目標に届いた年の枚数 |
| `rarities` | 並び `['N','R','SR','SSR']`（弱い順。ほかの表の配列はこの順） |
| `power`・`fit` | 珍しさごとの力、向き △○◎ の倍率 |
| `odds` | `{ host, singer, stage, guest }`：珍しさの重さ。`wheel`：ルーレットの幅（企画の珍しさごと） |
| `pity` | 天井 `{ times, floor }`：引き直しの `times` 回目までに `floor`（SR）以上が必ず1回出る。`floor` は8連の「1組確定」にも使う |
| `pickup` | 夏フェス1位の `{ weight, power }` |
| `positions` | 8つ `{ key, label, note, weight, good, bad }`（`good`・`bad` は世代か出場回数の決まり）。並びは歌う順 |
| `abilities` | 8つ `{ key, label, text, effect }` |
| `plans`・`sponsors`・`hosts`・`stages`・`guests` | 出るもの `{ id, name, text, rarity, effect }`。`plans` は `airs`（合う空気）、`sponsors` は `tickets`・`promise{ group, need }` も |
| `promiseBroken`・`airBonus` | 約束を守れないときと、空気に合う企画のときの、番組全体の上乗せ |

名物歌手の珍しさは `singer.stars[].rarity`。ほかの歌手は出場回数から決まる（`rarityOf(singer)` の1か所。0回 N、1回から R、大御所で SR）。持ち味 `traits` は `abilities` に置きかわる。

### 13.4 state

```
tickets: 0,                       // 通算。年をまたいで残る
gacha: { stage: 'ready'|'done', pity: 0, wheel: [id×6], festId, seen: [歌手id] },
choices: { plan, sponsor, host, stage: [id, id] }, guest: id|null,
cast: [{ id, team }] ×8,          // 並びが歌う順。朱組・銀組は交互
```

- `pity` は「SR 以上が出ていない引き直しの、続いた回数」（始めは 0、SR 以上が出たら 0。残りの回数ではない）。年をまたいで続き、`wheel`・`festId`・`seen` は年ごとに決め直す。`wheel` の6つは「今年の空気に合うもの」を先に入れ、残りをくじで埋める
- なくなる：`money`・`budgetPenalty`・`borrow`・`cuts` ほか予算、`booking`・`bookings`・`offers`・`season`・`binds`・`broken`・`grudges`・`suspended`・`trouble`・`dropouts`・`news`・`guestOffer`・`reuseSet`・`surged`

### 13.5 イベント

- `drawn` `{ what: 'plan'|'sponsor'|'host'|'cast'|'stage', again, at|null, items: [{ at, id, rarity }], tickets: { before, after } }`：引いた結果。画面のリールとルーレットはこれだけを見て回す（止まる場所はもう決まっている）
- `ticketsChanged` `{ before, after, why: 'sponsor'|'win'|'ability' }`：引き直しのほかで券が動いたとき

### 13.6 view

| キー | いつ | 中身 |
| --- | --- | --- |
| `tickets` | いつも | 残りの枚数 |
| `steps` | 抽選の5つ | `[{ key, label, state: 'done'|'now'|'next' }]`（企画・スポンサー・司会・歌手・演出・本番の6つ） |
| `draw` | 抽選の5つ | `{ what, stage, redraw: { can, cost, why } }`（`why` は引き直せない理由の言葉か null） |
| `wheel` | `plan`・`sponsor` | `{ options: [{ id, name, text, rarity, chance, airFits, tickets, promise, hit }] }`。`chance` は %（合計100）で、**止まったあとも最初の数のまま**（引き直しでいまの1つを除いた数に直さない。一覧が変わらないほうが分かりやすい）。`ready` でも `done` でも**同じ並びで全部**出す。`hit` は当たった1つだけ true |
| `tiles` | `host`・`stage` | `[{ at, kind: 'host'|'stage'|'guest', id, name, text, rarity, none }]`。`ready` は空 |
| `lineup` | `cast`・`stage` | `{ rows: [{ at, key, label, note, good, bad, singerId, rarity, fit: 0|1|2, ability, power, marks, isNew }], forecast: { average, target }, promise: { label, need, now }|null, pityLeft, pickupId }`。`ready` では歌手の欄が null で、ポジションの欄だけ出る |
| `oddsTable` | 抽選の5つ | 出る確率のシートの中身：珍しさごとの %、能力の説明、企画・スポンサー・天井を入れた**いまの**確率。ルーレットは `wheel` と同じ最初の数で、「引き直しでは、いまのもの以外から出る」とひと言添える（PM の補い） |
| `singers[].rarity`・`ability` | いつも | 能力は R 以上だけ `{ key, label, text }`、N は null |
| `result.tickets` | `result` | `{ gained, now }` |

- `power` は**ガチャの上乗せだけ**（その1組の時間に足す視聴率。運のある能力は平均）。**届く世代の分は含まない**。`forecast.average` は、その人たちで本番をしたときの平均視聴率の見込み（運は平均）。「届く割合」は出さない
- 夏フェス・約束・初出場などの印は `marks`（言葉の配列、2つまで）
- なくなる：`budget`・`booking`・`offer`・`order`・`board`・`cut`・`trouble`・`news`・`guest` の view、`singer` のギャラ・声がけの欄、`noticeWhens` のうち `show` の全員のあとのほか

### 13.7 本番へのつなぎ

本番の式（`src/engine/show.js`）は変えない（T-802a の固定値のテストで見張る）。入れるのは2か所：

- **1組ごと**（いまの声がけの当たりの場所 `effects(…).hit`）：口は **`(singer, i, n)`** を受ける形にする（向き・ポジションの重さ・`at` の効き目に、歌う順が要る）。中身は、珍しさの力 × 企画の倍率 × 向き × ポジションの重さ ＋ 能力 ＋ 夏フェス ＋ 司会・演出・ゲスト
- **番組全体**（いまの `extraItems` の場所）：空気・約束・全体に効く企画と司会と演出。並べて見せられるように1つずつ項目にする
- **50%などの運の能力**（化ける・ムラ・お騒がせ）は **`state.rng` を進めない**。別の乱数の流れ（シード・年・歌手の id。`plan.js` の `streamOf` と同じ作り）で決め、`performed` に当たり外れを入れる。司会の運は、いまある `plan.js` の `roll`（`rollOf`）を使う。どちらも本番の前の view には、どちらだったかを出さない（期待値だけ）
- 企画「朱銀ガチ対決」は、いまある接戦ボーナスの倍率（`plan.times(state, 'close')`）。見本の「トリと大トリに +8」はやめる
- 点は見本のまま使い、強すぎる分は `config.show.base.start` を下げてそろえる。歌手の人気・話題の傾き（`config.show.singer.popularityPer`・`buzzPer`）は A では 0
- 取りこぼしの係数は A では 0（config だけ。式は残す）、裏番組の効き目と流行りはつながない

### 13.8 保存

- `config.storage.stateVersion` を 2 に上げる。版が違う続きは読まない（タイトルは「はじめる」だけ）。**最高記録（`best`）は残す**。古い state を直して続ける道（`dropOld`・`fillNew`）は消す
- 書くのは年の始めだけのまま（D-004）。`tickets` と `pity` は続きに入る。年の途中で閉じると、その年の始めから（券もその時点の枚数に戻る）。塞ぐか（抽選ごと＋年表に入った時点で書く）は、A を出すときにユーザーに聞く
- **`resume` は乱数を進めない**

### 13.9 遊び方の測り（`Dopa.sim`）

`decide(state, policy)` の policy は3つ：`none`（引き直さない＝主ボタンだけ）、`spend`（引ければすぐ使う。いちばん足しの小さい1組から）、`save`（去年届かなかった年だけ、見込みが目標に届くまで使う）。`playRun` は続いた年数・平均視聴率・届いた年・残った券を返す。不変条件の判定（`tools/sim.mjs`）は B で作り直す。画面の見本（`ui.drive`）は `none` を使う。

- **B までのあいだ、`Dopa.sim.many`・`stats`・`styles` は、いまの `tools/sim.mjs` の呼び方で例外を出さない**（policy が `balanced`・`popular`、style が `sim.styles` のどれか。T-802 から）。`tests/engine/sim-invariants.test.mjs` は直さない。なくなった値は `stats` に入れず、「不合格」と出るのはよい（**0 で埋めない**。0 が目標の中に入ると、測っていないのに合格と出る）
- そのあいだに `tools/sim.mjs` が出す合否は、どちらも使わない。**バランスは「未測定」**と書く

### 13.10 引く部品（`Dopa.gacha`。`src/engine/gacha.js`。T-801 で実装ずみ）

どれも純粋な関数。渡された `rng`（`Dopa.rng.create`）だけを進め、config・候補・`opts` を書き換えない。候補は `{ id, rarity }` を持つもの、`kind` は `config.gacha.odds` のキー（`host`・`singer`・`stage`・`guest`）。

`opts`（どれも省ける）：`floor` この珍しさ以上だけ／`times` 珍しさごとの倍率（例 `{ SSR: 4 }`）／`weightOf(候補)` 同じ珍しさの中での出やすさ（1 が普通、0 は出ない）／`not` 出さない id の配列

| 関数 | 返すもの・すること |
| --- | --- |
| `isAtLeast(rarity, floor)` | その珍しさが `floor` 以上か。`floor` がない・知らないキーは N と同じ |
| `percents(weights)` | 画面に出す %。整数で合計は必ず100（重さが全部0なら全部0） |
| `rates(kind, list, opts)` | 珍しさごとの**いまの重さ**（`rarities` の順。% ではない）。候補のない珍しさは 0。`floor` 以上がだれも残っていなければ、出せるまで `floor` を1つずつ下げる。出る確率のシートは `percents(rates(…))` |
| `draw(rng, kind, list, opts)` | 1つ引く（珍しさのくじ → その中から1つ）。出せるものがなければ、乱数を引かずに null |
| `drawSet(rng, kind, list, floors, opts, sureAt)` | まとめて引く。`floors` の長さが引く数で、中身は1つずつの確定（null なら決まりなし）。同じものは出ない。`sureAt` を渡すと、`pity.floor` 以上が1つもないとき、その番号だけを確定で引き直す |
| `pityLeft(count)` | あと何回の引き直しのうちに必ず出るか（1 なら次で必ず）。`count` は state の `gacha.pity` |
| `pityFloor(count, floor)` | 次の引き直しの `floor`。天井と、渡した `floor` の強いほう |
| `redraw(rng, kind, list, opts, count)` | 天井つきの引き直し → `{ item, pity }`（`pity` は次の `count`）。引けなければ `item` は null で、数えない。**直前のもの・同じ年に出た人を除くのは呼ぶ側**（`opts.not`） |
| `wheelRates(options, not)` | ルーレットの幅（`options` と同じ並び。`not` の id は 0）。画面の `chance` は `percents(wheelRates(options))`（`not` は渡さない。13.6） |
| `wheelPick(rng, options, not)` | ルーレットの1つを引く。出せるものがなければ、乱数を引かずに null |
