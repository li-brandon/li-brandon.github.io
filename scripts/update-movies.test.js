import assert from "node:assert/strict";
import test from "node:test";
import {
  candidatePoster,
  existingWatchlistPosters,
  filmPoster,
  films,
  update,
  updateWatchlist,
  watchlistPage,
} from "./update-movies.mjs";

const item = (id, { title = "Film", watched = "2026-12-01", rating = "3.5", kind = "watch", words = "Watched on Tuesday." } = {}) => `<item>
  <link>https://letterboxd.com/bli0706/film/film/</link> <guid isPermaLink="false">letterboxd-${kind}-${id}</guid>
  <letterboxd:watchedDate>${watched}</letterboxd:watchedDate> <letterboxd:filmTitle>${title}</letterboxd:filmTitle>
  ${rating && `<letterboxd:memberRating>${rating}</letterboxd:memberRating>`}
  <description><![CDATA[ <p><img src="https://a.ltrbxd.com/resized/a-0-600-0-900-crop.jpg?v=1"/></p> <p>${words}</p> ]]></description> </item>`;
const page = '<ul class="films">\n  </ul>';
const fullPage = '<ul class="films" id="watched-list">\n    </ul>\n<ul class="films" id="watchlist-list">\n    </ul>';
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

test("watchlistPage parses films, years, apostrophes and next page links", () => {
  const markup = `
    <li class="griditem">
      <div class="react-component" data-item-name="Tom Clancy&#039;s Jack Ryan (2026)" data-item-slug="jack-ryan" data-item-link="/film/jack-ryan/" data-resolvable-poster-path='{&quot;postered&quot;:{&quot;uid&quot;:&quot;film:1266204&quot;},&quot;hasDefaultPoster&quot;:true,&quot;cacheBustingKey&quot;:&quot;abcd1234&quot;}'></div>
    </li>
    <li class="griditem">
      <div class="react-component" data-item-name="Untitled Film" data-item-slug="untitled" data-item-link="/film/untitled/" data-resolvable-poster-path='{&quot;postered&quot;:{&quot;uid&quot;:&quot;film:42&quot;},&quot;hasDefaultPoster&quot;:false}'></div>
    </li>
    <div class="paginate-nextprev"><a class="next" href="/bli0706/watchlist/page/2/">Older</a></div>
  `;
  const parsed = watchlistPage(markup);
  assert.equal(parsed.next, "/bli0706/watchlist/page/2/");
  assert.deepEqual(parsed.items, [
    {
      id: 1266204,
      slug: "jack-ryan",
      title: "Tom Clancy's Jack Ryan",
      year: "2026",
      link: "https://letterboxd.com/film/jack-ryan/",
      cacheKey: "abcd1234",
      hasDefaultPoster: true,
    },
    {
      id: 42,
      slug: "untitled",
      title: "Untitled Film",
      year: "",
      link: "https://letterboxd.com/film/untitled/",
      cacheKey: "",
      hasDefaultPoster: false,
    },
  ]);
  assert.equal(
    candidatePoster(parsed.items[0]),
    "https://a.ltrbxd.com/resized/film-poster/1/2/6/6/2/0/4/1266204-jack-ryan-0-600-0-900-crop.jpg?v=abcd1234",
  );
});

test("filmPoster reads the poster URL from JSON-LD and ignores untrusted hosts", () => {
  const valid = '<script type="application/ld+json">{"image":"https://a.ltrbxd.com/resized/sm/upload/lt/cd/x2-0-600-0-900-crop.jpg?v=141895ae80"}</script>';
  const bad = '<script type="application/ld+json">{"image":"https://evil.example/a.jpg"}</script>';
  assert.equal(filmPoster(valid), "https://a.ltrbxd.com/resized/sm/upload/lt/cd/x2-0-600-0-900-crop.jpg?v=141895ae80");
  assert.equal(filmPoster(bad), "");
});

test("updateWatchlist renders watchlist items safely, caches posters, and leaves watched films untouched", () => {
  const watchlist = [
    {
      id: 1040290,
      title: 'Street Fighter <script>x</script>',
      year: "2026",
      link: "https://letterboxd.com/film/street-fighter-2026/",
      poster: "https://a.ltrbxd.com/resized/film-poster/1/0/4/0/2/9/0/1040290-street-fighter-2026-0-600-0-900-crop.jpg?v=7744b37c",
    },
    {
      id: 42,
      title: "No Poster Yet",
      year: "",
      link: "https://letterboxd.com/film/no-poster-yet/",
      poster: "javascript:alert(1)",
    },
  ];
  const html = update(fullPage, item(1, { watched: "2026-12-01" }), watchlist);
  assert.deepEqual(ids(html), [1, 1040290, 42]);
  assert.ok(!/<script|javascript:/.test(html), html);
  assert.ok(html.includes('<span class="quiet year">2026</span>'));
  assert.ok(html.includes('<span class="photo"></span>No Poster Yet'));
  assert.equal(
    existingWatchlistPosters(html).get(1040290),
    "https://a.ltrbxd.com/resized/film-poster/1/0/4/0/2/9/0/1040290-street-fighter-2026-0-600-0-900-crop.jpg?v=7744b37c",
  );
  assert.throws(() => updateWatchlist(fullPage, []), /no films/);
});
