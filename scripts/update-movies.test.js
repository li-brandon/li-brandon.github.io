import assert from "node:assert/strict";
import test from "node:test";
import { films, update } from "./update-movies.mjs";

const item = (id, { title = "Film", watched = "2026-12-01", rating = "3.5", kind = "watch", words = "Watched on Tuesday." } = {}) => `<item>
  <link>https://letterboxd.com/bli0706/film/film/</link> <guid isPermaLink="false">letterboxd-${kind}-${id}</guid>
  <letterboxd:watchedDate>${watched}</letterboxd:watchedDate> <letterboxd:filmTitle>${title}</letterboxd:filmTitle>
  ${rating && `<letterboxd:memberRating>${rating}</letterboxd:memberRating>`}
  <description><![CDATA[ <p><img src="https://a.ltrbxd.com/resized/a-0-600-0-900-crop.jpg?v=1"/></p> <p>${words}</p> ]]></description> </item>`;
const page = '<ul class="films">\n  </ul>';
const ids = (html) => [...html.matchAll(/data-id="(\d+)"/g)].map(([, id]) => Number(id));

test("a review shows its words, and a plain entry or a spoiler does not", () => {
  const review = (words) => films(item(1, { kind: "review", words }))[0].review;
  assert.equal(review("Fun &amp; <b>loud</b>"), "Fun &amp; loud");
  assert.equal(review("This review may contain spoilers.</p><p>The end"), "");
  assert.equal(films(item(1))[0].review, "");
});

test("nothing from the feed can add its own markup", () => {
  const html = update(page, item(1, { title: '"><script>x</script>', kind: "review", words: '<img src=x onerror="x"> <<b>script>' }));
  assert.ok(!/<script|onerror/.test(html), html);
});

test("lists are skipped and an entry can have no rating", () => {
  const list = "<item><title>A list</title><guid>letterboxd-list-9</guid></item>";
  const html = update(page, list + item(1, { rating: "" }));
  assert.deepEqual(ids(html), [1]);
  assert.ok(!html.includes("rating"));
});

test("films are in the order watched, and older ones stay once the feed drops them", () => {
  const before = update(page, item(1, { watched: "2026-01-01" }) + item(2, { watched: "2026-03-01" }) + item(3, { watched: "2026-02-01" }));
  assert.deepEqual(ids(before), [2, 3, 1]);
  // Entry 3 was deleted on Letterboxd. Entry 1 is older than anything in the feed.
  const after = update(before, item(2, { watched: "2026-03-01" }) + item(4, { watched: "2026-04-01" }));
  assert.deepEqual(ids(after), [4, 2, 1]);
  assert.equal(update(after, item(2, { watched: "2026-03-01" }) + item(4, { watched: "2026-04-01" })), after);
});

test("the date watched is the same day in every time zone, and can be missing", () => {
  assert.ok(update(page, item(1, { watched: "2026-12-01" })).includes('<time datetime="2026-12-01"><span class="sr">Watched </span>Dec 1, 2026</time>'));
  assert.ok(!update(page, item(1, { watched: "" })).includes("<time"));
  assert.ok(!update(page, item(1, { watched: "", rating: "" })).includes("seen"));
});

test("an empty feed leaves the page alone", () => {
  assert.throws(() => update(page, "<rss></rss>"), /no films/);
});
