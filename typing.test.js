import assert from "node:assert/strict";
import test from "node:test";
import { charsAt, matched, wpm } from "./typing.js";

test("matched stops at the first wrong character and ignores case", () => {
  assert.equal(matched("", "Brandon"), 0);
  assert.equal(matched("bran", "Brandon"), 4);
  assert.equal(matched("brxndon", "Brandon"), 2);
  assert.equal(matched("Brandon Li", "Brandon"), 7);
});

test("wpm counts five characters as a word", () => {
  assert.equal(wpm(875, 60_000), 175);
  assert.equal(wpm(50, 30_000), 20);
});

test("charsAt keeps pace with wpm and never passes the end", () => {
  assert.equal(charsAt(0, 175, 86), 0);
  assert.equal(wpm(charsAt(60_000, 175, 1000), 60_000), 175);
  assert.equal(charsAt(60_000, 175, 86), 86);
});
