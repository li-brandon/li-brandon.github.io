import assert from "node:assert/strict";
import test from "node:test";
import { formatBreakdown, formatDuration, formatTopPercent, pickBest, summarizeProfile } from "../monkeytype.js";
import { update, updateBest } from "./update-monkeytype.mjs";

const samplePayload = () => ({
  message: "Profile retrieved",
  data: {
    name: "li-brandon",
    discordId: "131947649061486592",
    discordAvatar: "0db0b254ee99ff0c4c58844ae9c95ca7",
    typingStats: { completedTests: 1383, startedTests: 1990, timeTyping: 19181.85 },
    maxStreak: 34,
    details: { keyboard: "Apple Magic Keyboard (Touch ID)" },
    personalBests: {
      time: {
        15: [{ wpm: 175.29, raw: 182.49, acc: 97.81, consistency: 90.33, language: "english", difficulty: "normal", punctuation: false, numbers: false, lazyMode: false, timestamp: 1768685500601 }],
        30: [{ wpm: 147.22, raw: 163.22, acc: 94.4, consistency: 88.99, language: "english", difficulty: "normal", punctuation: false, numbers: false, lazyMode: false, timestamp: 1769317495357 }],
      },
      words: {
        10: [
          { wpm: 101.87, raw: 148.88, acc: 84.48, consistency: 74.84, language: "english", difficulty: "normal", punctuation: true, numbers: false, lazyMode: false, timestamp: 1764700195866 },
          { wpm: 204.14, raw: 204.14, acc: 100, consistency: 95, language: "english", difficulty: "normal", punctuation: false, numbers: false, lazyMode: false, timestamp: 1765994980929 },
        ],
      },
    },
    allTimeLbs: {
      time: {
        15: { english: { rank: 8887, count: 552013 } },
      },
    },
  },
});

const page = `<main>
  <section aria-labelledby="typing">
    <h2 id="typing">Typing</h2>
    <!-- scripts/update-monkeytype.mjs fills this widget from Monkeytype every day. -->
    <div class="monkeytype"></div>
  </section>
</main>`;

test("pickBest prefers standard English runs without punctuation or numbers", () => {
  const best = pickBest([
    { wpm: 220, language: "english", punctuation: true, numbers: false, difficulty: "normal" },
    { wpm: 175, language: "english", punctuation: false, numbers: false, difficulty: "normal" },
  ]);
  assert.equal(best.wpm, 175);
  assert.equal(pickBest([{ wpm: 140, language: "english_1k", punctuation: true }]).wpm, 140);
  assert.equal(pickBest([]), null);
});

test("formatting helpers handle duration, leaderboard percentiles, and UTC dates", () => {
  assert.equal(formatDuration(19181.85), "5h 20m");
  assert.equal(formatDuration(3600), "1h");
  assert.equal(formatDuration(900), "15m");
  assert.equal(formatTopPercent(8887, 552013), "Top 1.6%");
  assert.equal(formatTopPercent(120, 500000), "Top 0.1%");
  assert.equal(formatTopPercent(60000, 500000), "Top 12%");

  const summary = summarizeProfile(samplePayload());
  assert.equal(summary.time[0].date, "Jan 17, 2026");
  assert.equal(summary.time[0].iso, "2026-01-17");
  assert.equal(summary.heroBest, 175);

  const detail = formatBreakdown(summary.time[0]);
  assert.equal(detail.metrics, "175.3 wpm · 182.5 raw · 97.8% acc · 90.3% consistency · 14.6 keys/s");
  assert.equal(detail.meta, "Rank #8,887 of 552,013 (Top 1.6%) · Jan 17, 2026");
});

test("update renders the widget and is idempotent", () => {
  const first = update(page, samplePayload());
  assert.ok(first.includes('src="https://cdn.discordapp.com/avatars/131947649061486592/0db0b254ee99ff0c4c58844ae9c95ca7.png?size=128"'));
  assert.ok(first.includes('<strong class="mt-wpm">175</strong>'));
  assert.ok(first.includes('<strong class="mt-wpm">204</strong>'));
  assert.ok(first.includes("Top 1.6%"));
  assert.ok(first.includes("1,383 tests · 5h 20m typed · 34-day best streak"));
  assert.ok(first.includes("Apple Magic Keyboard (Touch ID)"));
  assert.equal(update(first, samplePayload()), first);
});

test("updateBest syncs the best speed on the home page", () => {
  const home = '<span id="status" role="status" data-best="150">I type up to 150 words per minute.</span>';
  assert.equal(updateBest(home, samplePayload()), home.replaceAll("150", "175"));
  assert.throws(() => updateBest("<main></main>", samplePayload()), /no typing record/);
});

test("nothing from the API can inject markup, and broken payloads are refused", () => {
  const payload = samplePayload();
  payload.data.details.keyboard = '"><script>alert(1)</script> & Board';
  payload.data.discordAvatar = '../"onerror="alert(1)';
  const html = update(page, payload);
  assert.ok(!/<script|onerror/.test(html), html);
  assert.ok(html.includes('class="mt-avatar" src="/images/monkeytype.svg"'));
  assert.ok(html.includes("&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; Board"));

  assert.throws(() => update(page, { data: { name: "li-brandon", personalBests: {} } }), /no personal bests/);
  assert.throws(() => update(page, { data: { name: "bad name!", personalBests: samplePayload().data.personalBests } }), /username/);
});
