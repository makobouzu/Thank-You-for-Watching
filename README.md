# Thank You for Watching

**A speech-recognition AI is listening to the silence around you.**

音声認識AI(Whisper)に、マイクで拾った部屋の静けさや環境音だけを聞かせ続け、書き起こされた「存在しない声」を字幕として表示・記録するWebアプリです。何も聞かせないとき、Whisper は「ご視聴ありがとうございました」「お疲れ様でした」「(音楽)」「you」といった、学習元の動画字幕の名残を書き起こします。

- 英語がデフォルトで、右上のボタンで日本語に切り替えられます。認識する言語(JA / EN)は画面下で別に選べます
- スマホ1画面で完結します(書き起こしの一覧だけが中でスクロールします)
- **音声認識はすべてブラウザ内で動きます。音声も文字もどこにも送信しません。** 外部から取得するのは、Hugging Face のモデルファイル(初回のみ約40MB、以後は端末にキャッシュ)だけです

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

すぐ体験できるよう、まず一番軽い **whisper-tiny**(約40MB)を CPU で動かして聞き始めます。WebGPU が使える端末(iOS 26以降の Safari、最近の Chrome など)では、その間に **whisper-base** を裏で読み込み、準備ができたら GPU で動く base に切り替えます。どちらも無音から幻聴を出します。

英語表示で日本語字幕を読むときは、ブラウザ内の翻訳モデル **opus-mt-ja-en**(Helsinki-NLP、CC BY 4.0、約100MB、初回のみ)で英訳を添えます。定番の幻聴フレーズは固定訳を使います。

## 技術構成

- Next.js 16(App Router)/ React 19 / TypeScript
- 音声認識:[Transformers.js](https://github.com/huggingface/transformers.js) 3.8.1 + ONNX Runtime Web(wasm)。モデルは WebGPU 時 `onnx-community/whisper-base`(encoder fp32 / decoder q4)、それ以外 `onnx-community/whisper-tiny`(q8)。区切りは3秒ごと。英訳は `Xenova/opus-mt-ja-en`(q8、別ワーカー)
  - `scripts/vendor.mjs` が、ビルド前に `node_modules` から transformers.js のブラウザ版と ONNX Runtime の wasm を `public/vendor/<version>/` にコピーします。コードは CDN から読まず、すべて自前のドメインから配信します
  - 認識は Web Worker(`public/asr-worker.js`)で行い、画面は固まりません。処理が追いつかないときは古い区間を捨てるので、遅い端末でも溜まりません
  - ページを cross-origin isolated(COOP `same-origin` + COEP `require-corp`)にしているので、ONNX Runtime が最大4スレッドで動きます
- 音声入力:AudioWorklet(`public/capture-worklet.js`)で取り込み、16 kHz に変換します
- 映像:何も再生されていない黒い画面に、字幕だけが出ます

```
public/
  asr-worker.js        Whisper を動かす Web Worker
  capture-worklet.js   マイクの取り込み
  vendor/<version>/    ビルド時にコピー(Git管理外)
scripts/vendor.mjs     transformers.js と ONNX Runtime をコピー
src/
  app/                 layout / page / globals.css / OGP画像・アイコン
  components/App.tsx   画面全体
  lib/asr.ts           Worker とのやり取り
  lib/audio.ts         マイク・感度・レベル計測・リサンプリング
  lib/text.ts          ループの整理・英訳
  lib/i18n.ts          英語・日本語のテキスト
tests/                 テキスト処理のユニットテスト
```

## ローカルで動かす

```bash
node -v            # 22.x
corepack enable
yarn install       # 初回に yarn.lock が生成されるのでコミットしてください
yarn dev           # http://localhost:3000(predev で vendor がコピーされます)
yarn test
```

マイクは `localhost` か HTTPS でしか使えません。スマホ実機では Vercel のプレビューURLで確認するのが簡単です。

## デプロイ(Vercel)

`main` にプッシュすると自動でビルド・公開されます。公開URLは https://thank-you-for-watching-jp.vercel.app です。必須の環境変数はありません。

| 変数 | 必須 | 内容 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 任意 | OGP用の絶対URL |
| `EMBED_ALLOWED_ORIGINS` | 任意 | iframe 埋め込みを許可するオリジン(スペース区切り)。埋め込む側の `<iframe>` にも `allow="microphone; screen-wake-lock"` が必要です |

## セキュリティ・プライバシー

- サーバー処理・DB はありません。音声と書き起こしは端末のメモリ内だけにあり、ページを閉じると消えます
- CSP:`default-src 'self'`。スクリプトは自ドメインのみ(wasm の実行に `'wasm-unsafe-eval'`)、通信先は自ドメインと Hugging Face(モデルの取得)のみです。ほかに `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`(マイクは自ドメインのみ、カメラ・位置情報は無効)、`COOP` を設定しています
- モデルは Hugging Face から取得します。完全に自前にしたい場合は、モデルファイルを Vercel Blob などに置いて `asr-worker.js` の `env.remoteHost` を変えてください

### TODO(手動作業)

- [ ] `yarn install` を一度実行し、生成された `yarn.lock` をコミットする
- [ ] スマホ実機(iPhone Safari / Android Chrome)で、マイクの許可と読み込み時間を確認する
- [ ] ドメインを決めたら Vercel で設定する
- [ ] 展示で使う場合は、`/?autostart=1` をキオスク端末で開き、数時間動かし続けて安定性を確認する

## 今後の拡張案

- 幻聴アーカイブ:書き起こされた言葉だけ(音声なし)を、場所と時刻付きで匿名で集めて地図にする(Firebase、App Check、レート制限)
- 展示版:誰もいない展示室のマイクで聞き続け、壁に字幕を投影する
- モデル比較:tiny / base / small を切り替えて、モデルの大きさで「聞こえるもの」がどう変わるかを見せる

---

Concept & development: [makobouzu (Makoto Amano)](https://www.mako-bouzu.com) · Speech model: Whisper (OpenAI, MIT License) via Transformers.js
