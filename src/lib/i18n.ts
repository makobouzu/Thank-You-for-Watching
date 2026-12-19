export type Lang = "en" | "ja";

export const SITE_TITLE = "Thank You for Watching";
/** ≤ 200 chars — X / social cards */
export const SITE_DESCRIPTION =
  "A speech-recognition AI listens to the silence around you and writes down what it hears. Leave it running.";

const en = {
  lead: "A speech-recognition AI is listening to the silence around you.",
  sub: "Leave it running. It writes down everything it hears.",
  startMic: "Listen with your microphone",
  startRoom: "Listen to an empty room",
  roomNote: "No microphone needed: a quiet room, synthesised",
  notice: "First time only: downloads a 40 MB speech model (Whisper tiny), then cached. Your audio never leaves this device.",
  loading: (pct: number) => `Loading the model… ${pct}%`,
  preparing: "Preparing…",
  micDenied: "Microphone not available. You can still listen to an empty room.",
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
  mic: "Microphone",
  room: "Empty room",
  stop: "Stop",
  resume: "Listen",
  srt: "Save as .srt",
  log: "Transcript",
  heardMost: "Heard most",
  times: (n: number) => `×${n}`,
  level: "input",
  empty: "Captions will appear here. Stay quiet.",
  thinking: "transcribing…",
  took: (s: string) => `${s} s`,
  aboutTitle: "About the work",
  statement: [
    "Speech recognition is trained on enormous amounts of audio paired with text, much of it taken from video subtitles. When it is given nothing to hear, it does not hear nothing. Whisper, one of the most widely used models, fills silence with words: “Thank you for watching.” “Please subscribe.” “(music)”.",
    "Thank You for Watching gives the machine only silence and the sound of the room, and writes down what it hears. The voice that appears is not in the room. It is the residue of the platforms the model learned from — the closing lines of countless videos, surfacing in a room where no one is speaking.",
    "These systems now write medical notes, captions and court transcripts. What do they add to the world when the world is quiet?",
  ],
  credits:
    "Speech model: Whisper tiny (OpenAI, MIT License) via Transformers.js (Hugging Face) and ONNX Runtime. Everything runs in your browser; no audio or text is sent anywhere.",
};

type Dict = typeof en;

const ja: Dict = {
  lead: "音声認識AIが、あなたのまわりの静けさを聞いています。",
  sub: "そのまま置いておいてください。聞こえたものをすべて書き起こします。",
  startMic: "マイクで聞く",
  startRoom: "誰もいない部屋を聞く",
  roomNote: "マイク不要:合成した静かな部屋",
  notice: "初回のみ40MBの音声認識モデル(Whisper tiny)をダウンロードし、以降は端末に保存されます。音声が端末の外に出ることはありません。",
  loading: (pct) => `モデルを読み込み中… ${pct}%`,
  preparing: "準備中…",
  micDenied: "マイクが使えません。誰もいない部屋を聞くことはできます。",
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
  mic: "マイク",
  room: "無人の部屋",
  stop: "停止",
  resume: "聞く",
  srt: ".srt で保存",
  log: "書き起こし",
  heardMost: "よく聞こえた言葉",
  times: (n) => `×${n}`,
  level: "入力",
  empty: "ここに字幕が出ます。静かにしていてください。",
  thinking: "書き起こし中…",
  took: (s) => `${s} 秒`,
  aboutTitle: "作品について",
  statement: [
    "音声認識は、音声と文字の組を膨大に学習して作られています。その多くは動画の字幕から集められたものです。何も聞かせないとき、音声認識は「何も聞こえない」とは書きません。最も広く使われているモデルのひとつ Whisper は、静けさを言葉で埋めます。「ご視聴ありがとうございました」「チャンネル登録お願いします」「(音楽)」。",
    "『Thank You for Watching』は、機械に静けさと部屋の音だけを聞かせ、聞こえたものを書き起こします。現れる声は、その部屋にはありません。モデルが学んだプラットフォームの残響、つまり無数の動画の締めくくりの言葉が、誰も話していない部屋に浮かび上がるのです。",
    "こうしたシステムは今、医療記録や字幕、裁判の記録を書いています。世界が静かなとき、それは世界に何を書き足しているのでしょうか。",
  ],
  credits:
    "音声モデル:Whisper tiny(OpenAI、MIT License)。Transformers.js(Hugging Face)と ONNX Runtime でブラウザ内で動作します。音声も文字もどこにも送信しません。",
};

export const DICT: Record<Lang, Dict> = { en, ja };
export type T = Dict;
