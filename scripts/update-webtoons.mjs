// Keeps webtoons/index.html up to date with AniList.
//
//   node scripts/update-webtoons.mjs                     refreshes every status and cover
//   node scripts/update-webtoons.mjs "nano machine"      lists the webtoons with that name
//   node scripts/update-webtoons.mjs 120980              adds that one to the top of the page
//   node scripts/update-webtoons.mjs 120980 "My title"   adds it under a title of your own
//
// .github/workflows/webtoons.yml runs the first one every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const PAGE = new URL("../webtoons/index.html", import.meta.url);
const OPEN = '<ul class="films">\n';
const ENTRY = / *<li data-id="(\d+)" data-group="[^"]*">\n *<a [^>]*>.*<\/span>(.*)<\/a>\n[\s\S]*?<\/li>\n/g;
const STATUS = { RELEASING: "Ongoing", FINISHED: "Completed", HIATUS: "Hiatus", CANCELLED: "Cancelled", NOT_YET_RELEASED: "Upcoming" };

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One webtoon's part of the page. The title is HTML already. */
function entry({ id, status, coverImage }, title) {
  const cover = coverImage?.extraLarge;
  if (!STATUS[status]) throw new Error(`AniList gave ${id} the unknown status "${status}"`);
  if (!/^https:\/\/s4\.anilist\.co\/[\w/.-]+$/.test(cover)) throw new Error(`AniList has no usable cover for ${id}`);
  return `    <li data-id="${id}" data-group="${STATUS[status]}">
      <a href="https://anilist.co/manga/${id}"><span class="photo"><img src="${cover}" width="460" height="690" alt="" loading="lazy"></span>${title}</a>
      <p class="quiet">${STATUS[status]}</p>
    </li>
`;
}

/** The AniList IDs on the page, in order. */
export const ids = (html) => [...html.matchAll(ENTRY)].map(([, id]) => Number(id));

/** The page with the status and cover AniList has now. A webtoon AniList no longer has stays as it was. */
export function refresh(html, found) {
  const byId = new Map(found.map((webtoon) => [webtoon.id, webtoon]));
  return html.replace(ENTRY, (text, id, title) => (byId.has(Number(id)) ? entry(byId.get(Number(id)), title) : text));
}

/** The page with one more webtoon at the top. */
export function add(html, webtoon, title) {
  if (ids(html).includes(webtoon.id)) throw new Error(`${webtoon.id} is already on the page`);
  if (!html.includes(OPEN)) throw new Error("The page has no list of webtoons");
  return html.replace(OPEN, () => OPEN + entry(webtoon, escape(title)));
}

/** The webtoons on AniList that match, 50 at most. */
async function anilist(filter) {
  const query = `{ Page(perPage: 50) { media(${filter}, type: MANGA, format_not: NOVEL) {
    id status title { english romaji } synonyms coverImage { extraLarge } } } }`;
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(`AniList returned ${response.status}`);
  return (await response.json()).data.Page.media;
}

async function byIds(all) {
  const found = [];
  for (let i = 0; i < all.length; i += 50) found.push(...(await anilist(`id_in: ${JSON.stringify(all.slice(i, i + 50))}`)));
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [wanted, title] = process.argv.slice(2);
  const html = await readFile(PAGE, "utf8");
  let next = html;
  if (!wanted) {
    const all = ids(html);
    const found = await byIds(all);
    if (!found.length) throw new Error("AniList has none of the webtoons on the page");
    for (const id of all) if (!found.some((webtoon) => webtoon.id === id)) console.warn(`AniList no longer has ${id}, so it stays as it was.`);
    next = refresh(html, found);
    console.log(next === html ? "Nothing changed." : "Updated webtoons/index.html.");
  } else if (/^\d+$/.test(wanted)) {
    const [webtoon] = await byIds([Number(wanted)]);
    if (!webtoon) throw new Error(`AniList has no webtoon with the ID ${wanted}`);
    const name = title ?? webtoon.title.english ?? webtoon.title.romaji;
    next = add(html, webtoon, name);
    console.log(`Added ${name}.`);
  } else {
    const matches = await anilist(`search: ${JSON.stringify(wanted)}`);
    console.log(matches.length ? `Webtoons named "${wanted}":` : `AniList has no webtoon named "${wanted}".`);
    for (const { id, title, synonyms } of matches) console.log(`  ${String(id).padEnd(8)} ${[title.english ?? title.romaji, ...synonyms].join(" / ")}`);
  }
  if (next !== html) await writeFile(PAGE, next);
}
