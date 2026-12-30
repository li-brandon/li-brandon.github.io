import assert from "node:assert/strict";
import test from "node:test";
import { put, refresh } from "./update-watched.mjs";

const page = '<ul class="films">\n  </ul>';
const poster = (name) => `https://static.tvmaze.com/uploads/images/medium_portrait/1/${name}.jpg`;
const show = (id, title = "Show", name = "1") => ({ id, title, poster: poster(name) });
const two = put(put(page, "kdramas", show(1, "One & only $& <b>"), "finished", 4.5), "kdramas", show(2), "watching");

test("a new title goes to the top, made safe, with its status and stars", () => {
  assert.ok(two.indexOf('data-id="2" data-group="Watching"') < two.indexOf('data-id="1" data-group="Finished"'), two);
  assert.ok(two.includes("One &amp; only $&amp; &lt;b&gt;</a>"), two);
  assert.equal(two.match(/--rating: 4\.5/g).length, 1);
  assert.ok(two.includes('href="https://www.tvmaze.com/shows/1"'));
});

test("putting a title that is there changes only what was given, in place", () => {
  assert.equal(put(two, "kdramas", show(1, "Other"), "finished"), two);
  const dropped = put(two, "kdramas", show(1, "Other"), "dropped");
  assert.equal(dropped, two.replaceAll("Finished", "Dropped"));
  assert.equal(put(two, "kdramas", show(1), "finished", 0, "Mine"), two.replace(/ *<span class="rating".*\n/, "").replace(/One &amp;.*?<\/a>/, "Mine</a>"));
});

test("a refresh changes only the posters it has a usable one for", () => {
  assert.equal(refresh(two, "shows", [show(1, "Other", "2")]), two.replace(/(data-id="1"[\s\S]*?)\/1\.jpg/, "$1/2.jpg"));
  assert.equal(refresh(two, "shows", [{ id: 1, poster: undefined }]), two);
});

test("a status, rating or poster the page can't show is refused", () => {
  assert.throws(() => put(two, "shows", show(3), "paused"), /status/);
  for (const stars of [-1, 5.5, 4.2, NaN]) assert.throws(() => put(two, "shows", show(3), "finished", stars), /half stars/);
  assert.throws(() => put(two, "shows", { ...show(3), poster: '"onerror="x' }, "finished"), /poster/);
  assert.throws(() => put(two, "anime", show(3), "finished"), /poster/);
});
