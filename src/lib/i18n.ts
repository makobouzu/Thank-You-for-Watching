export type Lang = "en" | "ja";

export const SITE_TITLE = "Thank You for Watching";
/** ≤ 200 chars — X / social cards */
export const SITE_DESCRIPTION =
  "A speech-recognition AI listens to the silence around you, writes down what it hears and translates it, bringing out the habits and errors of machine listening.";

const en = {
  lead: "A speech-recognition AI is listening to the silence around you.",
  sub: "Leave it running. It writes down everything it hears.",
  startMic: "Listen with your microphone",
  notice: "First time only: downloads a 40 MB speech model (Whisper tiny), then cached. On devices with WebGPU a larger model loads quietly in the background. Your audio never leaves this device.",
  loading: (pct: number) => `Loading the model… ${pct}%`,
  preparing: "Preparing…",
  micDenied: "The microphone is not available. Allow microphone access for this site and try again.",
  failed: "The model could not be loaded on this device.",
  about: "About",
  close: "Close",
  langLabel: "日本語",
  live: "Live",
  listening: "listening…",
  heardNothing: "(nothing)",
  hearingIn: "Hearing in",
  ja: "日本語",
  en: "English",
  stop: "Stop",
  resume: "Listen",
  log: "Transcript",
  heardMost: "Heard most",
  times: (n: number) => `×${n}`,
  level: "Input",
  gain: "Gain",
  auto: "Auto level",
  micOn: "Microphone",
  empty: "Captions will appear here. Stay quiet.",
  thinking: "transcribing…",
  took: (s: string) => `${s} s`,
  aboutTitle: "About the work",
  statement: [
    "Speech recognition and machine translation are trained on enormous amounts of audio and text, much of it gathered from video subtitles. They do not simply write down what they hear; they write what they have learned to expect. Given only silence, Whisper, one of the most widely used models, fills it with words: “Thank you for watching.” “Please subscribe.” “(music)”.",
    "Thank You for Watching lets the machine listen to nothing but the silence and the sound of the room, writes down what it hears, and translates it. Phrases that were never spoken, mishearings, meanings that drift in translation: what appears on the screen is the residue of the platforms the models learned from, and the habits and errors of machine listening.",
    "These systems now write captions, medical notes and court transcripts. When the world is quiet, what are they adding to it?",
  ],
  credits:
    "Speech model: Whisper base on the GPU where WebGPU is available, Whisper tiny otherwise (OpenAI, MIT License). English translations of Japanese captions: opus-mt-ja-en (Helsinki-NLP, CC BY 4.0), about 100 MB, loaded on first use. All via Transformers.js (Hugging Face) and ONNX Runtime, in your browser; no audio or text is sent anywhere.",
};

type Dict = typeof en;

const ja: Dict = {
  lead: "音声認識AIが、あなたのまわりの静けさを聞いています。",
  sub: "そのまま置いておいてください。聞こえたものをすべて書き起こします。",
  startMic: "マイクで聞く",
  notice: "初回のみ40MBの音声認識モデル(Whisper tiny)をダウンロードし、以降は端末に保存されます。WebGPU対応端末では、より大きいモデルを裏で読み込んで切り替えます。音声が端末の外に出ることはありません。",
  loading: (pct) => `モデルを読み込み中… ${pct}%`,
  preparing: "準備中…",
  micDenied: "マイクが使えません。このサイトにマイクの使用を許可して、もう一度お試しください。",
  failed: "この端末ではモデルを読み込めませんでした。",
  about: "作品について",
  close: "閉じる",
  langLabel: "English",
  live: "ライブ",
  listening: "聞いています…",
  heardNothing: "(なし)",
  hearingIn: "認識する言語",
  ja: "日本語",
  en: "English",
  stop: "停止",
  resume: "聞く",
  log: "書き起こし",
  heardMost: "よく聞こえた言葉",
  times: (n) => `×${n}`,
  level: "入力",
  gain: "感度",
  auto: "自動調整",
  micOn: "マイク",
  empty: "ここに字幕が出ます。静かにしていてください。",
  thinking: "書き起こし中…",
  took: (s) => `${s} 秒`,
  aboutTitle: "作品について",
  statement: [
    "音声認識や機械翻訳は、膨大な音声と文字の組から学習して作られている。その多くは動画の字幕から集められたものだ。それらは聞こえたものをそのまま書くのではなく、学習してきた「ありそうな言葉」を書く。最も広く使われているモデルのひとつWhisperは、静けさだけを聞かせると、それを言葉で埋める。「ご視聴ありがとうございました」「チャンネル登録お願いします」「(音楽)」。",
    "本作品は、機械に静けさと部屋の音だけを聞かせ、聞こえたものを書き起こし、翻訳する。誰も話していない言葉、聞き違い、訳すたびにずれていく意味。画面に現れるのは、モデルが学んだプラットフォームの残響であり、AIによる認識と翻訳の癖や誤差である。",
    "こうしたシステムは今、字幕や医療記録、裁判の記録を書いている。世界が静かなとき、それは世界に何を書き足しているのだろうか。",
  ],
  credits:
    "音声モデル:WebGPU対応端末では Whisper base(GPU)、それ以外は Whisper tiny(OpenAI、MIT License)。日本語字幕の英訳:opus-mt-ja-en(Helsinki-NLP、CC BY 4.0、約100MB、初回使用時に読み込み)。いずれも Transformers.js(Hugging Face)と ONNX Runtime でブラウザ内で動作し、音声も文字もどこにも送信しません。",
};

export const DICT: Record<Lang, Dict> = { en, ja };
export type T = Dict;
