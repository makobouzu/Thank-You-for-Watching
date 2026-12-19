import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, gloss, toSrt, clock } from "../src/lib/text.ts";

test("collapses the machine's loops", () => {
  const c = clean("お疲れ様で、".repeat(60));
  assert.equal(c.text, "お疲れ様で");
  assert.ok(c.loop >= 50);
});

test("keeps ordinary phrases and glosses the known ones", () => {
  const c = clean("ご視聴ありがとうございました");
  assert.equal(c.loop, 1);
  assert.equal(gloss(c), "Thank you for watching.");
  assert.equal(gloss(clean(" you")), "…the last word of “Thank you.”");
  assert.equal(gloss(clean("(音楽)")), "(music)");
});

test("srt and clock", () => {
  const s = toSrt([{ start: 0, end: 8, text: "a" }, { start: 8, end: 16.5, text: "b" }]);
  assert.match(s, /^1\n00:00:00,000 --> 00:00:08,000\na\n\n2\n00:00:08,000 --> 00:00:16,500\nb\n$/);
  assert.equal(clock(3725), "1:02:05");
});
