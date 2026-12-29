import assert from "node:assert/strict";
import test from "node:test";
import { add, ids, refresh } from "./update-webtoons.mjs";

const webtoon = (id, status = "RELEASING", cover = "a.jpg") => ({ id, status, coverImage: { extraLarge: `https://s4.anilist.co/${cover}` } });
const page = '<ul class="films">\n  </ul>';
const two = add(add(page, webtoon(1), "One & only $& <b>"), webtoon(2), "Two");

test("a new webtoon goes to the top, once, with its title made safe", () => {
  assert.deepEqual(ids(two), [2, 1]);
  assert.ok(two.includes("One &amp; only $&amp; &lt;b&gt;</a>"), two);
  assert.throws(() => add(two, webtoon(1), "One"), /already/);
});

test("a refresh changes the status and cover, and keeps the titles and order", () => {
  const after = refresh(two, [webtoon(1, "FINISHED", "b.jpg"), webtoon(2)]);
  assert.equal(after, two.replace(/(data-id="1" data-group=")Ongoing([\s\S]*?)a\.jpg([\s\S]*?)Ongoing/, "$1Completed$2b.jpg$3Completed"));
  assert.notEqual(after, two);
});

test("a webtoon AniList no longer has stays as it was", () => {
  assert.equal(refresh(two, [webtoon(2)]), two);
});

test("a status or cover the page can't show is refused", () => {
  assert.throws(() => refresh(two, [webtoon(1, "PAUSED")]), /unknown status/);
  assert.throws(() => refresh(two, [webtoon(1, "FINISHED", '"onerror="x')]), /cover/);
});
