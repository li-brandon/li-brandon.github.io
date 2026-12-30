import assert from "node:assert/strict";
import test from "node:test";
import { update } from "./update-anime.mjs";

const page = '<ul class="films">\n    <li>old</li>\n  </ul>';
const anime = (id, status, more) => ({
  anime_id: id,
  anime_title: "Romaji",
  anime_title_eng: "One & only $& <b>",
  anime_image_path: `https://cdn.myanimelist.net/r/192x272/images/anime/1/${id}.jpg?s=abc`,
  status,
  score: 0,
  updated_at: id,
  ...more,
});

test("the list replaces the page's, last changed first, without what is only planned", () => {
  const html = update(page, [anime(1, 2, { score: 9 }), anime(2, 6), anime(3, 1, { anime_title_eng: "" }), anime(4, 3), anime(5, 4)]);
  assert.deepEqual([...html.matchAll(/data-id="(\d+)" data-group="([^"]+)"/g)].map(([, id, group]) => `${id} ${group}`), ["5 Dropped", "4 On hold", "3 Watching", "1 Finished"]);
  assert.ok(!html.includes("<li>old"));
  assert.ok(html.includes("One &amp; only $&amp; &lt;b&gt;</a>"), html);
  assert.ok(html.includes("Romaji</a>"), "no English title falls back to the original");
  assert.equal(html.match(/--rating: /g).length, 1);
  assert.ok(html.includes("--rating: 4.5"));
  assert.ok(html.includes('src="https://cdn.myanimelist.net/images/anime/1/1l.jpg"'));
});

test("an empty list, or a status or poster the page can't show, is refused", () => {
  assert.throws(() => update(page, []), /no anime/);
  assert.throws(() => update(page, [anime(1, 2), anime(2, 5)]), /unknown status/);
  assert.throws(() => update(page, [anime(1, 2, { anime_image_path: '"onerror="x' })]), /poster/);
});
