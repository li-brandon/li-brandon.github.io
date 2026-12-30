import assert from "node:assert/strict";
import test from "node:test";
import { shader, summarize, update } from "./update-tokscale.mjs";

const day = (date, client, tokens) => ({ date, totals: { tokens }, clients: [{ client, models: { a: { tokens } } }] });
const payload = () => ({
  user: { username: "li-brandon", avatarUrl: "https://avatars.githubusercontent.com/u/15006335?v=4" },
  stats: { totalTokens: 5_958_668_684, sessionCount: 17778 },
  dateRange: { end: "2026-12-29" },
  updatedAt: "2026-12-30T02:51:08.777Z",
  contributions: [
    day("2025-10-16", "codex", 3083),
    day("2026-06-02", "openclaw", 0),
    day("2026-12-17", "cursor", 515_200_000),
    day("2026-12-29", "claude", 47_496_789),
  ],
});

const page = `<main>
  <section aria-labelledby="ai-usage">
    <h2 id="ai-usage">AI usage</h2>
    <!-- scripts/update-tokscale.mjs fills this widget from Tokscale every day. -->
    <div class="tokscale"></div>
  </section>
</main>`;

test("shades split active days into quarters and keep empty days at 0", () => {
  const shade = shader([0, 1, 2, 3, 1000]);
  assert.deepEqual([0, 1, 2, 3, 1000].map(shade), [0, 1, 2, 3, 4]);
});

test("summarize covers 53 weeks, starting on a Sunday and ending on the last day of use", () => {
  const { days, activeDays, tools } = summarize(payload());
  assert.equal(new Date(days[0].time).toISOString().slice(0, 10), "2025-12-28");
  assert.equal(new Date(days.at(-1).time).toISOString().slice(0, 10), "2026-12-29");
  assert.equal(activeDays, 2);
  assert.deepEqual(tools.map(({ name }) => name), ["Cursor", "Claude Code", "Codex", "OpenClaw"]);
});

test("update renders the widget and is idempotent", () => {
  const first = update(page, payload());
  assert.ok(first.includes('src="https://avatars.githubusercontent.com/u/15006335?v=4"'));
  assert.ok(first.includes('<strong class="mt-wpm">5.96B</strong>'));
  assert.ok(first.includes("<title>Dec 17, 2026: 515M tokens</title>"));
  assert.ok(first.includes("17,778 sessions · 2 active days in the past year"));
  assert.ok(first.includes("Updated Dec 30, 2026"));
  assert.equal(update(first, payload()), first);
});

test("nothing from the API can inject markup, and broken payloads are refused", () => {
  const bad = payload();
  bad.user.avatarUrl = 'javascript:alert("xss")';
  bad.contributions.push(day("2026-12-28", "<script>alert(1)</script>", 1e12));
  const sanitized = update(page, bad);
  assert.ok(!sanitized.includes("<script"));
  assert.ok(!sanitized.includes("javascript:"));
  assert.ok(sanitized.includes('<img class="mt-avatar" src="/images/tokscale.png"'));
  assert.throws(() => update(page, { ...payload(), user: { username: "someone" } }), /different user/);
  assert.throws(() => update(page, { ...payload(), contributions: [] }), /no usage/);
  assert.throws(() => update(page, { ...payload(), dateRange: {} }), /bad date/);
  assert.throws(() => update("<main></main>", payload()), /no AI usage section/);
});
