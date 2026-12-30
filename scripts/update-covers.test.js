import assert from "node:assert/strict";
import test from "node:test";
import { items, render, updateLately } from "./update-covers.mjs";

const li = (group, title, image = `https://example.com/${title}.jpg`) =>
  `<li data-id="1" data-group="${group}">\n<a href="#"><span class="photo">${image ? `<img src="${image}" alt="">` : ""}</span>${title}</a>\n</li>`;

test("items in progress come first, and wishlists are left out", () => {
  const page = `<ul class="films books">${li("Read", "A")}${li("Want to read", "B")}${li("Reading", "C")}</ul><ul class="films" id="watchlist-list">${li("", "D")}</ul>`;
  assert.deepEqual(items(page).map(({ title }) => title), ["C", "A"]);
});

test("Lately skips an item without a cover, and a hobby without any", () => {
  const lists = { movies: items(`<ul class="films">${li("", "A", "")}${li("", "B")}</ul>`), books: [], anime: [], webtoons: [] };
  const html = updateLately('<ul class="lately">\n</ul>', lists);
  assert.ok(html.includes("B.jpg") && !html.includes("A.jpg"));
  assert.equal(html.match(/<li>/g).length, 1);
  assert.equal(updateLately(html, lists), html);
});

test("the home and Hobbies pages match the lists they come from", () => {
  for (const [path, before, after] of render()) assert.ok(before === after, `${path} is out of date. Run: node scripts/update-covers.mjs`);
});
