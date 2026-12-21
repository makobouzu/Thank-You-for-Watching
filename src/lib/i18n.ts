export type Lang = "en" | "ja";

export const SITE_TITLE = "Thank You for Watching";
/** ≤ 200 chars — X / social cards */
export const SITE_DESCRIPTION =
  "A speech-recognition AI listens to the sound around you, transcribing and translating it, and writes down what it has learned to expect.";

const en = {
  lead: "A speech-recognition AI is listening to the sound around you.",
  sub: "Leave your device where it is. It writes down everything it hears.",
  startMic: "Listen with your microphone",
  openTab: "Open full screen ↗",
  notice: "First time only: downloads a 40 MB speech model (Whisper tiny), then cached. On devices with WebGPU a larger model loads quietly in the background. Your audio never leaves this device.",
  noticeCloud: "Sound from your microphone is sent in short pieces to a speech recognition model (OpenAI Whisper) and transcribed. It is not recorded or stored, and is discarded once transcribed. Listening time is limited each day.",
  closedToday: "Today’s listening time has run out. Come back tomorrow.",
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
  creditTitle: "Credits",
  statement: [
    "Automatic speech recognition (ASR) and machine translation models learn from vast pairings of audio and text, much of it derived from the subtitles of video platforms. Rather than describing the input as it is, they output the sequence most plausible under their training data. Fed silence, Whisper, one of the most widely used models, is known to produce utterances that never occurred: “Thank you for watching.” “Please subscribe.”",
    "This work takes in the sound of the space around the viewer through the microphone, and keeps presenting the model’s transcription and translation. Stock phrases appearing where no one speaks, ambient sounds misheard as words, meanings that drift in translation: what surfaces on the screen is not only the sound of the space but also the traces of the platforms inscribed in the training data, the habits and errors of machine recognition and translation themselves.",
    "Such systems are already used to generate captions, medical records and meeting minutes. When the input is “nothing”, what are they adding to the world?",
  ],
  credits:
    "Speech model: Whisper base on the GPU where WebGPU is available, Whisper tiny otherwise (OpenAI, MIT License). English translations of Japanese captions: opus-mt-ja-en (Helsinki-NLP, CC BY 4.0), about 100 MB, loaded on first use. All via Transformers.js (Hugging Face) and ONNX Runtime, in your browser; no audio or text is sent anywhere.",
  creditsCloud:
    "Speech recognition: Whisper (whisper-1, OpenAI). Caption translation: Gemini 3 Flash (Google). Both via Vercel AI Gateway. Audio is sent only to be transcribed and is never stored.",
};

type Dict = typeof en;

const ja: Dict = {
  lead: "音声認識AIが、あなたのまわりの環境音を聞いています。",
  sub: "デバイスをそのまま置いておいてください。聞こえたものをすべて書き起こします。",
  startMic: "マイクで聞く",
  openTab: "全画面で開く ↗",
  notice: "初回のみ40MBの音声認識モデル(Whisper tiny)をダウンロードし、以降は端末に保存されます。WebGPU対応端末では、より大きいモデルを裏で読み込んで切り替えます。音声が端末の外に出ることはありません。",
  noticeCloud: "マイクの音は短い区切りごとに音声認識モデル(OpenAI Whisper)へ送られ、書き起こされます。音声は録音・保存されず、書き起こし後に破棄されます。1日に聞ける時間には上限があります。",
  closedToday: "今日の分の聞き取り時間が終わりました。また明日どうぞ。",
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
  creditTitle: "クレジット",
  statement: [
    "自動音声認識(ASR)や機械翻訳のモデルは、大量の音声とテキストの対応関係から学習される。その学習データの多くは動画プラットフォームの字幕に由来しており、モデルは入力をそのまま記述するのではなく、学習データ上でもっともらしい系列を出力する。広く用いられているWhisperに無音を入力すると、「ご視聴ありがとうございました」「チャンネル登録お願いします」といった、存在しない発話が生成されることが知られている。",
    "本作品は、鑑賞者のいる空間の音をマイクから取り込み、モデルによる書き起こしと翻訳を提示し続ける。発話のない区間に現れる定型句、環境音の聞き違い、翻訳の過程で生じる意味のずれ。画面上に現れるのはその場の音だけではなく、学習データに刻まれたプラットフォームの痕跡であり、AIによる認識と翻訳の癖や誤差そのものである。",
    "こうしたシステムはすでに、字幕生成や医療記録、議事録の作成に用いられている。入力が「何もない」とき、それらは世界に何を書き足しているのだろうか。",
  ],
  credits:
    "音声モデル:WebGPU対応端末では Whisper base(GPU)、それ以外は Whisper tiny(OpenAI、MIT License)。日本語字幕の英訳:opus-mt-ja-en(Helsinki-NLP、CC BY 4.0、約100MB、初回使用時に読み込み)。いずれも Transformers.js(Hugging Face)と ONNX Runtime でブラウザ内で動作し、音声も文字もどこにも送信しません。",
  creditsCloud:
    "音声認識:Whisper(whisper-1、OpenAI)。字幕の翻訳:Gemini 3 Flash(Google)。いずれも Vercel AI Gateway 経由。音声は書き起こしのためにのみ送信され、保存されません。",
};

export const DICT: Record<Lang, Dict> = { en, ja };
export type T = Dict;
