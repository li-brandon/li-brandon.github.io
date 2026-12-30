// Fills anime/index.html from Brandon's MyAnimeList.
//
//   node scripts/update-anime.mjs
//
// .github/workflows/anime.yml runs this every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { escape, withStars } from "./update-webtoons.mjs";

// The data behind the list's own page. The official API needs a key.
const LIST_URL = "https://myanimelist.net/animelist/librandon0706/load.json?status=7&offset=";
const PAGE = new URL("../anime/index.html", import.meta.url);
const LIST = /(<ul class="films">\n)[\s\S]*?( *<\/ul>)/;
const STATUS = { 1: "Watching", 2: "Finished", 3: "On hold", 4: "Dropped" };
const PLANNED = 6;

function entry({ anime_id: id, anime_title, anime_title_eng, anime_image_path, status, score }) {
  if (!STATUS[status]) throw new Error(`MyAnimeList gave ${id} the unknown status "${status}"`);
  const [, poster] = anime_image_path.match(/^https:\/\/cdn\.myanimelist\.net\/(?:r\/\d+x\d+\/)?(images\/anime\/\d+\/\d+)\.\w+(?:\?|$)/) ?? [];
  if (!poster) throw new Error(`MyAnimeList has no usable poster for ${id}`);
  const text = `    <li data-id="${id}" data-group="${STATUS[status]}">
      <a href="https://myanimelist.net/anime/${id}"><span class="photo"><img src="https://cdn.myanimelist.net/${poster}l.jpg" width="460" height="690" alt="" loading="lazy"></span>${escape(String(anime_title_eng || anime_title))}</a>
      <p class="seen">
        <span class="quiet">${STATUS[status]}</span>
      </p>
    </li>
`;
  return withStars(text, score / 2);
}

/** The page with this list in it, last changed first. */
export function update(html, list) {
  const seen = list.filter(({ status }) => status !== PLANNED).sort((a, b) => b.updated_at - a.updated_at);
  // An empty list means something broke or went private, so leave the page alone.
  if (!seen.length) throw new Error("MyAnimeList gave no anime");
  if (!LIST.test(html)) throw new Error("The page has no list of anime");
  return html.replace(LIST, (_, open, close) => open + seen.map(entry).join("") + close);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const list = [];
  for (let part; !part || part.length === 300; list.push(...part)) {
    const response = await fetch(LIST_URL + list.length);
    if (!response.ok) throw new Error(`MyAnimeList returned ${response.status}`);
    part = await response.json(); // 300 at most
  }
  const html = await readFile(PAGE, "utf8");
  const next = update(html, list);
  if (next !== html) await writeFile(PAGE, next);
  console.log(next === html ? "No new anime." : "Updated anime/index.html.");
}
