import assert from "node:assert/strict";
import test from "node:test";
import { coverFromHtml, normalizeCollection, refresh, slugFromLink, update } from "./update-games.mjs";

const page = '<ul class="films games">\n  </ul>';
const cover = (id) => `https://cdn.dekudeals.com/images/${id}/w540.jpg`;

test("slugFromLink accepts only public Deku Deals item URLs", () => {
  assert.equal(slugFromLink("https://www.dekudeals.com/items/mario-kart-world"), "mario-kart-world");
  assert.equal(slugFromLink("https://www.dekudeals.com/collection"), null);
  assert.equal(slugFromLink("https://example.com/items/mario"), null);
});

test("coverFromHtml prefers the primary box art and falls back to og:image", () => {
  const html = `<meta content='${cover("og1")}' property='og:image'><img class='responsive-img shadow-img shadow-img-large' src='${cover("box1")}' width='540' height='540'>`;
  assert.equal(coverFromHtml(html), cover("box1"));
  assert.equal(coverFromHtml(`<meta property="og:image" content="${cover("og2")}">`), cover("og2"));
  assert.equal(coverFromHtml(`<img class="shadow-img-large" src="https://evil.example/a.jpg">`), null);
});

test("normalizeCollection skips hardware, defaults missing status to Owned, and orders by status, rating, then date", () => {
  const games = normalizeCollection({
    items: [
      { name: "Pro Controller", link: "https://www.dekudeals.com/items/pro-controller", added_at: "2020-01-01T00:00:00+00:00" },
      { name: "Abandoned Game", link: "https://www.dekudeals.com/items/abandoned-game", status: "abandoned", added_at: "2026-01-01T00:00:00+00:00" },
      { name: "Owned Game", link: "https://www.dekudeals.com/items/owned-game", added_at: "2020-05-01T00:00:00+00:00" },
      { name: "Playing Unrated", link: "https://www.dekudeals.com/items/playing-unrated", status: "playing", added_at: "2026-10-18T03:20:00+00:00" },
      { name: "Playing Rated", link: "https://www.dekudeals.com/items/playing-rated", status: "playing", rating: 5, added_at: "2026-10-18T03:10:00+00:00" },
    ],
  });
  assert.deepEqual(
    games.map(({ id, group }) => [id, group]),
    [
      ["playing-rated", "Playing"],
      ["playing-unrated", "Playing"],
      ["owned-game", "Owned"],
      ["abandoned-game", "Abandoned"],
    ],
  );
});

test("update renders games safely and refresh updates only valid covers", () => {
  const next = update(page, [
    {
      id: "mario-kart-world",
      name: "Mario & Luigi <2>",
      link: "https://www.dekudeals.com/items/mario-kart-world",
      group: "Playing",
      rating: 5,
      cover: cover("abc"),
    },
  ]);
  assert.ok(next.includes("Mario &amp; Luigi &lt;2&gt;</a>"), next);
  assert.ok(next.includes("--rating: 5"), next);
  assert.ok(next.includes(`src="${cover("abc")}"`), next);

  const refreshed = refresh(next, [{ id: "mario-kart-world", cover: cover("def") }]);
  assert.ok(refreshed.includes(`src="${cover("def")}"`), refreshed);
  assert.equal(refresh(next, [{ id: "mario-kart-world", cover: '"onerror="x' }]), next);
  assert.throws(() => update(page, []), /empty/);
});
