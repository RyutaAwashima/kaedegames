# アバターモーションの利用ガイド

ゲームロジックとアバターのモーションは並行開発している。ゲーム状態・入力・経路処理と、外見・モーションの責務を分け、統合に必要な接続箇所以外は変更しない。実装前に作業先の現状を確認し、この文書とコードが異なる場合はコードを優先する。

## 現状と責務

- `avatar-animation.js`: 時間を進め、クリップから姿勢パラメーターを返す。ブラウザーの `window.KaedeAvatarAnimation` として公開。
- `avatar-model.js`: 外見と姿勢パラメーターから描画パーツを生成する。`window.KaedeAvatarModel` として公開。
- `avatar-editor-3d.js` と `avatar-editor.html`: モーションを試すプレビュー。保存した外見設定を使って確認できる。
- `index.html`: プレイヤーとお客さんの両方をクリップで描画済み。`createMotionState` でキャラクターごとにコントローラーを持ち、`setMotionClip` で状態変化時だけクリップを切り替え、`drawAvatar` が `parts()` の結果を描画する（`hair-long` と `face` を含む）。保存した外見は `kaede-dining-avatars-v1` から読み込み、プレイヤー・お客さんの両方に反映される。

現在の状態とクリップの対応は次のとおり。変更する場合は `customerMotionClip` / `render` 内のプレイヤー用クリップ選択を参照する。

| 対象 | ゲーム状態 | クリップ |
|---|---|---|
| お客さん | `arriving` / `walking` / `walking_to_register` / `leaving` | `walk` |
| お客さん | `waiting_order` | `call` |
| お客さん | `eating` | `eat` |
| お客さん | `waiting_payment` | `bill` |
| お客さん | `waiting` / `waiting_food` / `paying` | なし（姿勢のみ） |
| プレイヤー | 移動中（手持ちなし／あり） | `walk` / `carry` |
| プレイヤー | 配膳・片付けの操作直後 | `serve` / `clean`（`playPlayerAction` で一定時間） |

`listen`、`impatient`、`sit-stand`、`service` はゲーム本編では未使用で、編集画面のプレビューのみで確認できる。

モーションはモデル内の姿勢だけを変える。キャラクターのワールド座標・向き・経路、テーブルの占有、注文、待ち時間などはゲームロジック側が管理する。アニメーションの完了を、ゲーム上の接客完了として扱わない。

## モジュールと外見の準備

統合するページでは処理の前に両方を読み込む。どちらもES moduleではなく通常のスクリプト。

```html
<script src="./avatar-model.js"></script>
<script src="./avatar-animation.js"></script>
```

`KaedeAvatarModel.defaults.player` / `.customer` が既定の外見。編集画面の保存キーは `kaede-dining-avatars-v1` で、内容は `{ player, customer }`。保存値を利用するときは `KaedeAvatarModel.normalize(saved).player` / `.customer` で正規化する。保存値の読み込み失敗はゲーム側の既存方針に従い報告する。

## クリップと姿勢

`KaedeAvatarAnimation.options` は `{ id, label }` の配列。`createController(initialPose, sitTransitionSeconds)` はキャラクターごとに一つ作る。`initialPose` は `"standing"` / `"sitting"`、省略時は `"standing"`。着席遷移時間は秒単位で、既定は `0.7` 秒。

| クリップID | 内容 | クリップ中の姿勢 |
|---|---|---|
| `walk` | 歩行 | 立ち |
| `sit-stand` | 着席・立ち上がりを交互に繰り返す | 着席／立ち |
| `call` | 注文の呼び出し | 着席 |
| `listen` | 注文を聞く | 着席 |
| `carry` | 料理を運ぶ歩行 | 立ち |
| `serve` | 料理を置く | 立ち |
| `eat` | 食事 | 着席 |
| `bill` | 会計の身振り | 着席 |
| `clean` | 片付け | 立ち |
| `impatient` | 店員を待ちきれない大きな呼び出し | 着席 |
| `service` | 接客一連のプレビュー | 動作ごとに切替 |

`service` は一度再生すると完了するプレビュー用の固定シーケンスであり、ゲームの進行管理には使わない。それ以外はループする。`listen` と `bill` は現状着席ポーズなので、立っている店員・レジでの会計にそのまま使う前にプレビューで確認する。料理や食器などの小物は含まれない。

## 接続例

以下は接続の概念例。`renderPart`、`avatar`、ゲーム状態に応じた `clipId` / `basePose` は統合先で用意する。`renderPart` は下記の描画条件を満たすこと。

```js
// キャラクター作成時に一度だけ作る。キャラクターごとに独立させる。
const motion = window.KaedeAvatarAnimation.createController("standing");
let selectedClip = null;

// 状態が変わったときだけ呼ぶ。null はクリップ停止。
function setMotion(clipId) {
  if (clipId === selectedClip) return;
  if (clipId === null) {
    motion.stop();
  } else if (!motion.play(clipId)) {
    throw new Error(`Unknown avatar animation: ${clipId}`);
  }
  selectedClip = clipId;
}

// フレームごとに一度呼ぶ。deltaSeconds は秒。
function renderAvatar(avatar, deltaSeconds, basePose) {
  const frame = motion.update(deltaSeconds, { pose: basePose });
  const parts = window.KaedeAvatarModel.parts(
    avatar, frame.stride, basePose, frame.sitProgress,
    frame.action, frame.actionProgress,
  );
  for (const part of parts) renderPart(part, avatar);
}
```

- `play(id)` は成功時 `true`、不明なIDでは `false`。呼ぶたびに先頭から再生されるため、毎フレーム呼ばない。`stop()` はクリップを解除する。
- `update(deltaSeconds, { pose })` の姿勢は、クリップ停止中の目標姿勢。クリップ再生中はクリップ側の姿勢が優先される。返り値は `stride`、`sitProgress`（0〜1）、`action`、`actionProgress`、`label`、`playing`、`completed`。
- 着席／立ち上がりをゲーム状態に合わせて一方向に行うときは、`sit-stand` を使わず `stop()` 後に `pose` を目的の姿勢に変え、以後も毎フレーム `update()` する。`sit-stand` は両方向にループする。
- `update` は1回あたりの時間を最大 `0.05` 秒に制限する。秒単位で呼び、停止中は `deltaSeconds = 0` とする。`service` の完了後に再生したい場合は、状態遷移時または明示的な再生要求時に改めて `play()` する。
- 歩行中の `stride` はクリップから出力される。別途 `Math.sin(時間)` などで歩行を計算して二重適用しない。壁に阻まれた場合の歩行表現などは、実際の移動状態に応じて統合側で判断する。
- `impatient` をいつ再生するか（待ち時間の閾値を含む）はゲームロジック側の決定事項。既存の `call` から自動では切り替わらない。
- 状態からクリップへの対応、クリップ変更、着席姿勢、キャラクターの生成・退店時のコントローラー破棄は統合側で管理する。各キャラクターの `update` は同じフレーム内で一度だけ行う。

## パーツの描画

`parts()` は `{ mesh, position, scale, color, rotation }` の配列を返す。`position` はアバターのローカル座標、`rotation` はラジアンの `[x, y, z]`、`color` はRGBの0〜1。モデル行列は既存描画と同じ `ワールド位置・向き × translation × rotationZ × rotationX × rotationY × scaling` の順で合成する。パーツには `rotation` がない場合もあるため、通常パーツでは `[0, 0, 0]` を既定とする。

`mesh` は `cube`、`sphere`、`cylinder`、`torso`、`limb`、`head`、`face`、`hair-long`。`torso`、`limb`、`head`、`hair-long` はそれぞれ `KaedeAvatarModel.torsoMesh()`、`limbMesh()`、`headMesh()`、`longHairMesh()` が返す頂点データ（位置3値・法線3値を交互に並べた三角形）からメッシュを生成する。`face` は `KaedeAvatarModel.faceTexture(avatar)` と `facePatchMesh()` のUV付き頂点データ（位置3値・法線3値・UV2値）による透過描画が必要。既存の `index.html` の `drawFace` と `avatar-editor-3d.js` を参照する。`chairParts()` はプレビュー用の椅子パーツであり、店舗内の既存の椅子と重ねて描かない。

## 統合時の確認

- 編集画面で対象クリップを再生し、立ち／座り、両腕、足、顔が正しく表示される。
- ゲーム内で複数の客のアニメーションが独立し、接客状態に沿って切り替わる。呼び出し・待ち・配膳・退店の状態遷移はモーションの再生に依存しない。
- ポーズ切替と一時停止・再開、障害物への移動、既存の操作・カメラ・当たり判定が維持される。
- `node --test tests/avatar-model.test.js` で着席・立ち上がり中の腕の回転と関節位置の回帰テストを実行する。統合側の既存テストも必要に応じて実行する。
- `index.html` をブラウザーで開き、コンソールにエラーがないこと、「ゲーム開始」後に移動・操作ができることを確認する。マージ後はコンフリクトマーカー（`<<<<<<<` / `=======` / `>>>>>>>`）が残っていないことも確認する。
