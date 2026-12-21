# Thank You for Watching

**A speech-recognition AI is listening to the silence around you.**

音声認識AI(Whisper)に、マイクで拾った部屋の静けさや環境音だけを聞かせ続け、書き起こされた「存在しない声」を字幕として表示・記録するWebアプリです。何も聞かせないとき、Whisper は「ご視聴ありがとうございました」「お疲れ様でした」「(音楽)」「you」といった、学習元の動画字幕の名残を書き起こします。

- 英語がデフォルトで、右上のボタンで日本語に切り替えられます。認識する言語(JA / EN)は画面下で別に選べます
- スマホ1画面で完結します(書き起こしの一覧だけが中でスクロールします)
- **音声認識エンジンは2つから選べます(`/admin` で切り替え)。** 既定は無料の **ブラウザ内 Whisper**(tiny / base、Transformers.js)で、音声も文字も端末の外に出ません。有料の **whisper-1**(OpenAI、Vercel AI Gateway 経由)に切り替えると精度が上がり、音声は3秒ごとに自サイトのサーバー経由で送られ、書き起こし後に破棄されます

## 体験

1. 入口の「マイクで聞く」を押すと、マイクの許可を求めます。許可するとすぐに入力レベルのメーターが動き始め、その間にモデルを読み込みます
2. 黒い映像フレームに字幕が出ます。3秒ごとに、その間の音を書き起こします(画面下に処理にかかった秒数が出ます)
3. 画面下に書き起こしの一覧(時刻・入力レベル dBFS)と「よく聞こえた言葉」が溜まっていきます

- **マイク**:ブラウザのエコーキャンセル・ノイズ抑制・自動ゲインをすべて切って、部屋の音をそのまま聞かせます
- **入力メーターと感度**:入力レベルをバーと数値(dBFS)で表示し、直近のピークを赤い線で示します。感度は −12〜+40 dB で調整でき、端末に保存されます
- **自動調整**(初期値オン):VOICE | NOISE の「NOISE」モードと同じ考え方で、部屋の背景音を約 −38 dBFS まで持ち上げます(最大 +36 dB、大きな音は −9 dBFS を超えないように抑えます。下げるときは速く、上げるときはゆっくり)。スマホとPCでマイクの音量が大きく違っても、機械が同じくらいの「静けさ」を聞けるようにするためです。いま何 dB 持ち上げているかを画面に表示します
- 同じ言葉が止まらなくなるループ(「お疲れ様で、お疲れ様で、…」)は「お疲れ様で ×40」のようにまとめて表示します
- 英語表示のときは、よく出る日本語の幻聴に英訳(黄色)を添えます
- タブを裏に回すと自動で止まります(電池の節約)。聞いている間は画面が消えないようにします(Wake Lock)

### イヤホンについて

マイク付きのイヤホン(AirPods などの Bluetooth イヤホン、マイク付きの有線イヤホン)をつなぐと、入力がイヤホンのマイクに切り替わります。Bluetooth のマイクは通話用で音が細く、音量も小さくなりがちです。体験するときはイヤホンを外して、端末内蔵のマイクで聞くのがおすすめです。

### 展示用

`/?autostart=1` を開くと、タップなしで聞き始めます(キオスク端末向け)。ブラウザ側でこのサイトのマイクを常に許可しておいてください。

## 検証結果(2026-12-19、Vercel Sandbox / Node.js、transformers.js 3.8.1、q8)

| 入力(10秒) | whisper-tiny / 日本語 | whisper-base / 英語 | whisper-small / 英語 |
|---|---|---|---|
| デジタル無音 | お疲れ様で、お疲れ様で、…(ループ) | you | you |
| ホワイトノイズ −60 dB | ご視聴ありがとうございました | [BLANK_AUDIO] / [silence] | [BLANK_AUDIO] |
| ホワイトノイズ −40 dB | ご視聴ありがとうございました / ループ | [water flowing] | [Birds chirping] / [Breathing] |
| ピンク・ブラウンノイズ | ご視聴ありがとうございました | (wind blowing) | [no audio] |
| 50 Hz ハム | お疲れ様でした。 | [BLANK_AUDIO] | [silence] |
| 合成の街の雑音 | (音楽) / ループ | (gun shots) | [Bell ringing] / (clock ticking) |

上の検証はブラウザ内のモデル(tiny / base / small)で行ったものです。

**無料(既定)**:一番軽い whisper-tiny(q8、encoder 10MB + decoder 31MB、約40MB)だけを使います。上の検証のとおり base / small でも無音からの幻聴は同じように出るので、余分なダウンロードはしません。初回だけダウンロードし、以後はブラウザのキャッシュから読み込みます。ダウンロード中は「ダウンロード中です。少々お待ちください」と進み具合を表示します。日本語字幕の英訳は opus-mt-ja-en(ブラウザ内)です。

**有料(`/admin` で切り替え)**:ホスト版の whisper-1 を使います。大きいモデルでも、無音や環境音から字幕の名残を書き起こす性質は残ります。

有料モードで聞いた言語と表示言語が違うときは、**Gemini 3 Flash**(Google、AI Gateway 経由)で字幕の訳を添えます。定番の幻聴フレーズは固定訳を使います。

### 利用量の上限

有料モードでは、使いすぎを防ぐため全訪問者合計で **1日1時間(3600秒、日本時間で日付が変わるとリセット)** まで聞き取ります。上限に達すると「今日の分の聞き取り時間が終わりました」と表示して止まります。費用の目安は whisper-1 が 1時間あたり約 $0.36、翻訳は1行あたり $0.001 未満です。

## 技術構成

- Next.js 16(App Router)/ React 19 / TypeScript
- 音声認識:`/api/transcribe`(Node.js の Route Handler)が 16 kHz モノラル WAV を受け取り、AI Gateway の文字起こしAPI(`openai/whisper-1`)に渡します。1度に1件だけ送り、処理中に届いた区間は捨てるので溜まりません
- 翻訳:`/api/translate` が AI Gateway の Chat Completions(`google/gemini-3-flash`)で訳します
- 上限:`src/lib/server/guard.ts`。Firestore を設定すると全サーバーで共有のカウンタ(`tyfw_counters/day-YYYYMMDD`)、未設定ならサーバーごとの概算になります
- 音声入力:AudioWorklet(`public/capture-worklet.js`)で取り込み、16 kHz に変換します
- 映像:何も再生されていない黒い画面に、字幕だけが出ます

```
public/
  capture-worklet.js   マイクの取り込み
src/
  app/                 layout / page / globals.css / OGP画像・アイコン
  app/api/transcribe   Whisper への中継(上限・レート制限つき)
  app/api/translate    字幕の翻訳
  lib/server/          AI Gateway・上限・Firestore(REST)
  components/App.tsx   画面全体
  lib/asr.ts           音声を WAV にして送る
  lib/audio.ts         マイク・感度・レベル計測・リサンプリング
  lib/text.ts          ループの整理・英訳
  lib/i18n.ts          英語・日本語のテキスト
tests/                 テキスト処理のユニットテスト
```

## ローカルで動かす

```bash
node -v            # 22.x
corepack enable
yarn install
vercel env pull    # AI_GATEWAY_API_KEY か OIDC トークンを取得
yarn dev           # http://localhost:3000
yarn test
```

マイクは `localhost` か HTTPS でしか使えません。スマホ実機では Vercel のプレビューURLで確認するのが簡単です。

## デプロイ(Vercel)

`main` にプッシュすると自動でビルド・公開されます。公開URLは https://thank-you-for-watching-jp.vercel.app です。Vercel 上では OIDC で AI Gateway に接続するので、APIキーは必須ではありません。

| 変数 | 必須 | 内容 |
|---|---|---|
| `ADMIN_PASSWORD` | 任意 | `/admin`(クレジット・使用時間・費用・上限の変更)のパスワード。未設定なら管理画面は存在しない扱い(404) |
| `DEFAULT_ENGINE` | 任意 | `/admin` で未設定のときのエンジン。`local`(既定、無料)か `cloud`(有料) |
| `DAILY_LISTEN_SECONDS` | 任意 | 1日に聞き取る秒数の上限の既定値(全員合計)。既定 3600。`/admin` で変えた値が優先されます |
| `AI_GATEWAY_API_KEY` | 任意 | OIDC を使わない場合の AI Gateway キー |
| `ASR_MODEL` / `MT_MODEL` | 任意 | 既定 `openai/whisper-1` / `google/gemini-3-flash` |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | 推奨 | Firebase のサービスアカウント鍵(JSON)の `project_id` / `client_email` / `private_key`。上限のカウンタと履歴を全サーバーで共有します(Out of Distribution と同じ値でよい)。代わりに鍵JSON全体を `FIREBASE_SERVICE_ACCOUNT` に入れても動きます |
| `NEXT_PUBLIC_SITE_URL` | 任意 | OGP用の絶対URL |
| `EMBED_ALLOWED_ORIGINS` | 任意 | iframe 埋め込みを許可するオリジン(スペース区切り)。埋め込む側の `<iframe>` にも `allow="microphone; screen-wake-lock"` が必要です |

## セキュリティ・プライバシー

- 音声は3秒ごとに自サーバー経由で AI Gateway(OpenAI)に送られ、書き起こし後に破棄されます。サーバー側で音声も文字も保存しません(Firestore に置くのは日ごとの秒数だけです)。AI Gateway を通るデータの扱いは Vercel と各プロバイダの規約に従います
- API は同一オリジンからのリクエストだけ受け付け、IPごとのレート制限、1件あたりのサイズ上限(約12秒分)、1日の総量上限があります
- CSP:`default-src 'self'`、通信先は自ドメインのみ。ほかに `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`(マイクは自ドメインのみ、カメラ・位置情報は無効)、`COOP` を設定しています

### TODO(手動作業)

- [ ] Vercel の環境変数に `ADMIN_PASSWORD` を設定し、再デプロイ後に `/admin` を開く
- [ ] Vercel の AI Gateway にクレジットがあることを確認する(Out of Distribution と同じチーム)
- [ ] 上限と履歴を正確に残すため、Vercel の環境変数に `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` を設定する(OOD と同じ値。任意、未設定でも動きます)
- [ ] 必要なら AI Gateway の予算(Budgets)でも上限をかける
- [ ] スマホ実機(iPhone Safari / Android Chrome)で、マイクの許可と読み込み時間を確認する
- [ ] ドメインを決めたら Vercel で設定する
- [ ] 展示で使う場合は、`/?autostart=1` をキオスク端末で開き、数時間動かし続けて安定性を確認する

## 今後の拡張案

- 幻聴アーカイブ:書き起こされた言葉だけ(音声なし)を、場所と時刻付きで匿名で集めて地図にする(Firebase、App Check、レート制限)
- 展示版:誰もいない展示室のマイクで聞き続け、壁に字幕を投影する
- モデル比較:whisper-1 / gpt-transcribe などを切り替えて、モデルの大きさで「聞こえるもの」がどう変わるかを見せる

---

Concept & development: [makobouzu (Makoto Amano)](https://www.mako-bouzu.com) · Speech recognition: Whisper (OpenAI) · Translation: Gemini 3 Flash (Google) · via Vercel AI Gateway
