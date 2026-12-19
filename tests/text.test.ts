import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, gloss, clock } from "../src/lib/text.ts";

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

test("clock", () => {
  assert.equal(clock(3725), "1:02:05");
});
