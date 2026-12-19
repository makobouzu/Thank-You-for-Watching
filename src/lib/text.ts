/** Tidy a raw transcription and recognise the machine's favourite phrases. */

export interface Clean {
  text: string; // display text (long loops collapsed)
  loop: number; // how many times a phrase repeated itself (1 = no loop)
  key: string; // normalised, for counting
}

export function clean(raw: string): Clean {
  let text = raw.replace(/\s+/g, " ").trim();
  let loop = 1;
  // the model sometimes gets stuck: "お疲れ様で、お疲れ様で、お疲れ様で…"
  const m = text.match(/^(.{1,24}?)(?:[、,。.\s]*\1){2,}/u);
  if (m) {
    const unit = m[1];
    const re = new RegExp(unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gu");
    loop = (text.match(re) || []).length;
    text = unit.replace(/[、,\s]+$/u, "");
  }
  if (text.length > 80) text = text.slice(0, 80) + "…";
  const key = text.replace(/[。、.,!?！？\s「」"]/gu, "").toLowerCase();
  return { text, loop, key };
}

/** English glosses for phrases that recur in silence (shown under Japanese captions). */
const GLOSS: Record<string, string> = {
  ご視聴ありがとうございました: "Thank you for watching.",
  ご視聴ありがとうございます: "Thank you for watching.",
  お疲れ様でした: "Thanks for your hard work.",
  お疲れ様で: "Thanks for your hard…",
  チャンネル登録お願いします: "Please subscribe.",
  チャンネル登録よろしくお願いします: "Please subscribe.",
  "(音楽)": "(music)",
  "（音楽）": "(music)",
  "(拍手)": "(applause)",
  ん: "Mm.",
  次回もお楽しみに: "See you next time.",
  最後までご視聴いただきありがとうございました: "Thank you for watching to the end.",
  ご清聴ありがとうございました: "Thank you for listening.",
  "(笑)": "(laughter)",
  "(笑い)": "(laughter)",
  "(雨の音)": "(sound of rain)",
  "(風の音)": "(sound of wind)",
  おやすみなさい: "Good night.",
};

/** Notes for English output that only makes sense once you know the source. */
const NOTE_EN: Record<string, string> = {
  you: "…the last word of “Thank you.”",
  "[blank_audio]": "a subtitle file’s tag for silence",
  "[silence]": "a subtitle file’s tag for silence",
  "[music]": "a subtitle file’s tag for music",
  "(music)": "a subtitle file’s tag for music",
};

export function gloss(c: Clean): string | null {
  const plain = c.text.replace(/[。.]$/u, "");
  if (GLOSS[plain]) return GLOSS[plain];
  if (GLOSS[c.text]) return GLOSS[c.text];
  const k = c.text.toLowerCase().replace(/[.!]$/u, "");
  return NOTE_EN[k] ?? null;
}

export const clock = (s: number) => {
  const t = Math.floor(s);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};
