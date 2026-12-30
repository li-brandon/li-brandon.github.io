// Fills "Lately" in index.html and the list in hobbies/index.html from the pages that hold each hobby.
//
//   node scripts/update-covers.mjs     run after changing a list by hand or with a script
//
// The workflows that refresh movies, anime, K-dramas and webtoons run this too.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const COVERS = 4;
// In alphabetical order, which both pages follow.
const HOBBIES = [
  { path: "anime", name: "Anime", unit: "shows", lately: "Anime" },
  { path: "books", name: "Books", unit: "books", lately: "Book" },
  { path: "games", name: "Games", unit: "games" },
  { path: "kdramas", name: "K-dramas", unit: "shows" },
  { path: "movies", name: "Movies", unit: "films", lately: "Movie" },
  { path: "pokemon", name: "Pokémon", unit: "cards" },
  { path: "webtoons", name: "Webtoons", unit: "series", lately: "Webtoon" },
];
const LATELY = /(<ul class="lately">\n)[\s\S]*?( *<\/ul>)/;
const LIST = /(<ul class="hobbies">\n)[\s\S]*?( *<\/ul>)/;

const escape = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** What a hobby's page lists, in its order but with anything in progress first. Titles stay escaped, as the page has them. */
export function items(html) {
  // Movies keeps its watchlist in a second list, after this one.
  const list = html.match(/<ul class="films[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? "";
  const all = [...list.matchAll(/<li ([^>]*)>([\s\S]*?)<\/li>/g)]
    .map(([, attributes, item]) => ({
      group: attributes.match(/data-group="([^"]*)"/)?.[1] ?? "",
      image: item.match(/<img src="([^"]+)"/)?.[1],
      title: item.match(/<\/span>([^<]*)<\/a>/)?.[1] ?? "",
    }))
    .filter(({ group }) => group !== "Want to read");
  const active = ({ group }) => ["Watching", "Reading", "Playing"].includes(group);
  return [...all.filter(active), ...all.filter((item) => !active(item))];
}

function fill(html, pattern, lines) {
  if (!pattern.test(html)) throw new Error(`The page has no list that matches ${pattern}`);
  return html.replace(pattern, (_, open, close) => open + lines.map((line) => `${line}\n`).join("") + close);
}

/** The home page with the newest cover from each of a few hobbies. `lists` maps a hobby's path to its items. */
export function updateLately(html, lists) {
  const lines = HOBBIES.filter(({ lately }) => lately).flatMap(({ path, lately }) => {
    const item = lists[path].find(({ image }) => image);
    return item
      ? `      <li><a href="/${path}/"><img src="${item.image}" width="460" height="690" alt="">${lately}<span class="sr">: ${item.title}</span></a></li>`
      : [];
  });
  return fill(html, LATELY, lines);
}

/** The Hobbies page with a count and a few covers for each hobby. */
export function updateHobbies(html, lists) {
  const lines = HOBBIES.flatMap(({ path, name, unit }) => [
    "    <li>",
    `      <div><h2><a href="/${path}/">${name}</a></h2><p class="quiet">${lists[path].length} ${unit}</p></div>`,
    ...lists[path]
      .filter(({ image }) => image)
      .slice(0, COVERS)
      .map(({ image }) => `      <img src="${image}" alt="" loading="lazy">`),
    "    </li>",
  ]);
  return fill(html, LIST, lines);
}

/** Both pages as they should be now, as [address, text on disk, new text]. */
export function render() {
  const read = (path) => readFileSync(new URL(path, ROOT), "utf8");
  const lists = Object.fromEntries(
    HOBBIES.map(({ path }) => [
      path,
      path === "pokemon"
        ? JSON.parse(read("pokemon/cards.json")).map(({ thumb, image, name }) => ({ image: escape(thumb ?? image), title: escape(name) }))
        : items(read(`${path}/index.html`)),
    ]),
  );
  return [
    ["index.html", updateLately],
    ["hobbies/index.html", updateHobbies],
  ].map(([path, update]) => [path, read(path), update(read(path), lists)]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, before, after] of render()) {
    if (after !== before) writeFileSync(new URL(path, ROOT), after);
    console.log(after === before ? `No change to ${path}.` : `Updated ${path}.`);
  }
}
