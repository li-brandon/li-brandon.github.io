// Fills movies/index.html from Brandon's Letterboxd feed.
//
//   node scripts/update-movies.mjs
//
// .github/workflows/movies.yml runs this every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const FEED = "https://letterboxd.com/bli0706/rss/";
const PAGE = new URL("../movies/index.html", import.meta.url);
const LIST = /(<ul class="films">\n)[\s\S]*?( *<\/ul>)/;

/** Text from the feed, made safe to place in the page. It is already escaped, apart from its tags and quotes. */
const safe = (text) => text.replace(/<[^>]*>/g, " ").replace(/[<>]/g, "").replace(/"/g, "&quot;").replace(/\s+/g, " ").trim();

/** The films in the feed, which also holds lists. */
export function films(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const field = (name) => item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1].trim() ?? "";
    const title = safe(field("letterboxd:filmTitle"));
    const [, kind, id] = field("guid").match(/^letterboxd-(watch|review)-(\d+)$/) ?? [];
    const link = field("link").match(/^https:\/\/letterboxd\.com\/[\w/-]+$/)?.[0];
    const poster = item.match(/<img src="(https:\/\/a\.ltrbxd\.com\/[\w/.?=-]+)"/)?.[1];
    if (!title || !id || !link || !poster) return [];
    const words = safe(field("description").replace(/<!\[CDATA\[|\]\]>/g, ""));
    return {
      id: Number(id),
      title,
      link,
      poster,
      year: safe(field("letterboxd:filmYear")),
      watched: safe(field("letterboxd:watchedDate")),
      rating: Number(field("letterboxd:memberRating")),
      review: kind === "review" && !/may contain spoilers/i.test(words) ? words : "",
    };
  });
}

const day = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

function entry({ id, title, link, poster, year, watched, rating, review }) {
  const lines = [
    `<li data-id="${id}" data-watched="${watched}">`,
    `  <a href="${link}"><span class="photo"><img src="${poster}" width="600" height="900" alt="" loading="lazy"></span>${title}</a> <span class="quiet">${year}</span>`,
    watched && `  <p class="quiet"><span class="sr">Watched </span><time datetime="${watched}">${day.format(new Date(watched))}</time></p>`,
    rating && `  <p class="rating" style="--rating: ${rating}"><span class="sr">Rated </span>${rating}<span class="sr"> out of 5</span></p>`,
    review && `  <p class="review">${review}</p>`,
    "</li>",
  ];
  return lines.filter(Boolean).map((line) => `    ${line}\n`).join("");
}

/** The page with the feed's films in its list, last watched first. */
export function update(html, xml) {
  const fresh = films(xml);
  // An empty feed means something broke at Letterboxd, so leave the page alone.
  if (!fresh.length) throw new Error("The Letterboxd feed has no films in it");
  if (!LIST.test(html)) throw new Error("The page has no list of films");
  // The feed holds only the newest entries, so older ones stay as the page has them.
  const oldest = Math.min(...fresh.map(({ id }) => id));
  const kept = [...html.matchAll(/ *<li data-id="(\d+)" data-watched="([^"]*)">[\s\S]*?<\/li>\n/g)]
    .map(([text, id, watched]) => ({ id: Number(id), watched, text }))
    .filter(({ id }) => id < oldest);
  const all = [...fresh.map((film) => ({ ...film, text: entry(film) })), ...kept];
  all.sort((a, b) => b.watched.localeCompare(a.watched) || b.id - a.id);
  return html.replace(LIST, (_, open, close) => open + all.map(({ text }) => text).join("") + close);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const response = await fetch(FEED);
  if (!response.ok) throw new Error(`Letterboxd returned ${response.status}`);
  const html = await readFile(PAGE, "utf8");
  const next = update(html, await response.text());
  if (next !== html) await writeFile(PAGE, next);
  console.log(next === html ? "No new films." : "Updated movies/index.html.");
}
