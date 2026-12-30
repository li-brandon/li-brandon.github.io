// Keeps webtoons/index.html up to date with AniList.
//
//   node scripts/update-webtoons.mjs                     refreshes every status and cover
//   node scripts/update-webtoons.mjs "nano machine"      lists the webtoons with that name
//   node scripts/update-webtoons.mjs 120980              adds that one to the top of the page
//   node scripts/update-webtoons.mjs 120980 "My title"   adds it under a title of your own
//   node scripts/update-webtoons.mjs rate 120980 4.5     gives it that many stars, or none with 0
//
// .github/workflows/webtoons.yml runs the first one every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const PAGE = new URL("../webtoons/index.html", import.meta.url);
const OPEN = '<ul class="films">\n';
export const ENTRY = / *<li data-id="(\d+)" data-group="[^"]*">\n *<a [^>]*>.*<\/span>(.*)<\/a>\n[\s\S]*?<\/li>\n/g;
const STATUS = { RELEASING: "Ongoing", FINISHED: "Completed", HIATUS: "Hiatus", CANCELLED: "Cancelled", NOT_YET_RELEASED: "Upcoming" };

export const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One webtoon's part of the page. The title is HTML already. */
function entry({ id, status, coverImage }, title) {
  const cover = coverImage?.extraLarge;
  if (!STATUS[status]) throw new Error(`AniList gave ${id} the unknown status "${status}"`);
  if (!/^https:\/\/s4\.anilist\.co\/[\w/.-]+$/.test(cover)) throw new Error(`AniList has no usable cover for ${id}`);
  return `    <li data-id="${id}" data-group="${STATUS[status]}">
      <a href="https://anilist.co/manga/${id}"><span class="photo"><img src="${cover}" width="460" height="690" alt="" loading="lazy"></span>${title}</a>
      <p class="seen">
        <span class="quiet">${STATUS[status]}</span>
      </p>
    </li>
`;
}

/** A webtoon's part of the page with this many stars in place of any it had. */
export function withStars(text, stars) {
  const line = `        <span class="rating" style="--rating: ${stars}"><span class="sr">Rated ${stars} out of 5</span></span>\n`;
  return text.replace(/ *<span class="rating".*\n/, "").replace('<p class="seen">\n', (open) => open + (stars ? line : ""));
}

/** The AniList IDs on the page, in order. */
export const ids = (html) => [...html.matchAll(ENTRY)].map(([, id]) => Number(id));

/** The page with the status and cover AniList has now. Titles and ratings stay. A webtoon AniList no longer has stays as it was. */
export function refresh(html, found) {
  const byId = new Map(found.map((webtoon) => [webtoon.id, webtoon]));
  return html.replace(ENTRY, (text, id, title) => {
    if (!byId.has(Number(id))) return text;
    return withStars(entry(byId.get(Number(id)), title), Number(text.match(/--rating: ([\d.]+)/)?.[1] ?? 0));
  });
}

/** The page with one webtoon's rating changed. */
export function rate(html, id, stars) {
  if (!ids(html).includes(id)) throw new Error(`${id} is not on the page`);
  if (!(stars >= 0 && stars <= 5 && Number.isInteger(stars * 2))) throw new Error("A rating is 0 to 5, in half stars");
  return html.replace(ENTRY, (text, other) => (Number(other) === id ? withStars(text, stars) : text));
}

/** The page with one more webtoon at the top. */
export function add(html, webtoon, title) {
  if (ids(html).includes(webtoon.id)) throw new Error(`${webtoon.id} is already on the page`);
  if (!html.includes(OPEN)) throw new Error("The page has no list of webtoons");
  return html.replace(OPEN, () => OPEN + entry(webtoon, escape(title)));
}

/** The titles of one kind on AniList that match, 50 at most. */
export async function anilist(filter, kind = "type: MANGA, format_not: NOVEL") {
  const query = `{ Page(perPage: 50) { media(${filter}, ${kind}) {
    id status title { english romaji } synonyms coverImage { extraLarge } } } }`;
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(`AniList returned ${response.status}`);
  return (await response.json()).data.Page.media;
}

export async function byIds(all, kind) {
  const found = [];
  for (let i = 0; i < all.length; i += 50) found.push(...(await anilist(`id_in: ${JSON.stringify(all.slice(i, i + 50))}`, kind)));
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [wanted, title, stars] = process.argv.slice(2);
  const html = await readFile(PAGE, "utf8");
  let next = html;
  if (!wanted) {
    const all = ids(html);
    const found = await byIds(all);
    if (!found.length) throw new Error("AniList has none of the webtoons on the page");
    for (const id of all) if (!found.some((webtoon) => webtoon.id === id)) console.warn(`AniList no longer has ${id}, so it stays as it was.`);
    next = refresh(html, found);
    console.log(next === html ? "Nothing changed." : "Updated webtoons/index.html.");
  } else if (wanted === "rate") {
    next = rate(html, Number(title), Number(stars || NaN));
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
