// Fills movies/index.html from Brandon's Letterboxd feed and watchlist.
//
//   node scripts/update-movies.mjs
//
// .github/workflows/movies.yml runs this every day.

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const USER = "bli0706";
const FEED = `https://letterboxd.com/${USER}/rss/`;
const WATCHLIST = `https://letterboxd.com/${USER}/watchlist/`;
const PAGE = new URL("../movies/index.html", import.meta.url);
const WATCHED_LIST = /(<ul class="films"(?: id="watched-list")?>\n)[\s\S]*?( *<\/ul>)/;
const WATCHLIST_LIST = /(<ul class="films" id="watchlist-list">\n)[\s\S]*?( *<\/ul>)/;
const MAX_WATCHLIST_PAGES = 50;

/** Text from Letterboxd, made safe to place in the page. It is already escaped, apart from its tags and quotes. */
const safe = (text) =>
  text
    .replace(/<[^>]*>/g, " ")
    .replace(/[<>]/g, "")
    .replace(/&#0?39;/g, "'")
    .replace(/"/g, "&quot;")
    .replace(/\s+/g, " ")
    .trim();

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
      watched: safe(field("letterboxd:watchedDate")),
      rating: Number(field("letterboxd:memberRating")),
      review: kind === "review" && !/may contain spoilers/i.test(words) ? words : "",
    };
  });
}

/** One page of a public Letterboxd watchlist: its film stubs and the next page path, if any. */
export function watchlistPage(html) {
  const items = [...html.matchAll(/<li class="griditem">([\s\S]*?)<\/li>/g)].flatMap(([, item]) => {
    const attr = (name) =>
      item.match(new RegExp(`data-${name}="([^"]*)"`))?.[1] ??
      item.match(new RegExp(`data-${name}='([^']*)'`))?.[1] ??
      "";
    const slug = attr("item-slug").match(/^[\w-]+$/)?.[0];
    const path = attr("item-link").match(/^\/film\/[\w-]+\/$/)?.[0];
    const rawName = attr("item-name");
    let resolvable = null;
    try {
      const encoded = attr("resolvable-poster-path").replace(/&quot;/g, '"');
      if (encoded) resolvable = JSON.parse(encoded);
    } catch {
      resolvable = null;
    }
    const id = resolvable?.postered?.uid?.match(/^film:(\d+)$/)?.[1];
    if (!id || !slug || !path || !rawName) return [];
    const [, bareTitle, year = ""] = rawName.match(/^([\s\S]*?)(?:\s+\((\d{4})\))?$/) ?? [];
    const title = safe(bareTitle ?? rawName);
    if (!title) return [];
    const cacheKey = typeof resolvable.cacheBustingKey === "string" && /^[\w-]+$/.test(resolvable.cacheBustingKey)
      ? resolvable.cacheBustingKey
      : "";
    return {
      id: Number(id),
      slug,
      title,
      year,
      link: `https://letterboxd.com${path}`,
      cacheKey,
      hasDefaultPoster: resolvable.hasDefaultPoster !== false,
    };
  });
  const next = html.match(/<a class="next" href="(\/[\w-]+\/watchlist\/page\/\d+\/)">/)?.[1] ?? null;
  return { items, next };
}

/** Builds the standard Letterboxd CDN poster URL from a film's numeric ID and slug. */
export function candidatePoster({ id, slug, cacheKey = "" }) {
  const digits = [...String(id)].join("/");
  return `https://a.ltrbxd.com/resized/film-poster/${digits}/${id}-${slug}-0-600-0-900-crop.jpg${cacheKey ? `?v=${cacheKey}` : ""}`;
}

/** Extracts the 600x900 poster URL from a Letterboxd film page's JSON-LD metadata. */
export function filmPoster(html) {
  const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  if (!block) return "";
  const url = block.match(/"image"\s*:\s*"(https:\/\/a\.ltrbxd\.com\/[\w/.?=-]+)"/)?.[1] ?? "";
  return url;
}

/** Reads the poster URLs already stored in the page's watchlist so unchanged films need no extra requests. */
export function existingWatchlistPosters(html) {
  const section = html.match(WATCHLIST_LIST)?.[0] ?? "";
  const posters = new Map();
  for (const [, id, poster] of section.matchAll(/<li data-id="(\d+)">[\s\S]*?<img src="(https:\/\/a\.ltrbxd\.com\/[\w/.?=-]+)"/g)) {
    posters.set(Number(id), poster);
  }
  return posters;
}

const day = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

function entry({ id, title, link, poster, watched, rating, review }) {
  const lines = [
    `<li data-id="${id}" data-watched="${watched}">`,
    `  <a href="${link}"><span class="photo"><img src="${poster}" width="600" height="900" alt="" loading="lazy"></span>${title}</a>`,
    (rating || watched) && '  <p class="seen">',
    rating && `    <span class="rating" style="--rating: ${rating}"><span class="sr">Rated ${rating} out of 5</span></span>`,
    watched && `    <time datetime="${watched}"><span class="sr">Watched </span>${day.format(new Date(watched))}</time>`,
    (rating || watched) && "  </p>",
    review && `  <p class="review">${review}</p>`,
    "</li>",
  ];
  return lines.filter(Boolean).map((line) => `      ${line}\n`).join("");
}

function watchlistEntry({ id, title, link, poster = "", year = "" }) {
  const cleanTitle = safe(title);
  const cleanLink = link.match(/^https:\/\/letterboxd\.com\/[\w/-]+$/)?.[0];
  const cleanPoster = poster.match(/^https:\/\/a\.ltrbxd\.com\/[\w/.?=-]+$/)?.[0] ?? "";
  const cleanYear = /^\d{4}$/.test(String(year)) ? String(year) : "";
  if (!Number.isInteger(id) || id <= 0 || !cleanTitle || !cleanLink) return "";
  const photo = cleanPoster
    ? `<span class="photo"><img src="${cleanPoster}" width="600" height="900" alt="" loading="lazy"></span>`
    : '<span class="photo"></span>';
  const lines = [
    `<li data-id="${id}">`,
    `  <a href="${cleanLink}">${photo}${cleanTitle}</a>`,
    cleanYear && '  <p class="seen">',
    cleanYear && `    <span class="quiet year">${cleanYear}</span>`,
    cleanYear && "  </p>",
    "</li>",
  ];
  return lines.filter(Boolean).map((line) => `      ${line}\n`).join("");
}

/** The page with the watchlist replaced by the current Letterboxd watchlist, newest added first. */
export function updateWatchlist(html, items) {
  if (!WATCHLIST_LIST.test(html)) throw new Error("The page has no watchlist");
  const seen = new Set();
  const rendered = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    const text = watchlistEntry(item);
    if (!text) continue;
    seen.add(item.id);
    rendered.push(text);
  }
  if (!rendered.length) throw new Error("The Letterboxd watchlist has no films in it");
  return html.replace(WATCHLIST_LIST, (_, open, close) => open + rendered.join("") + close);
}

/** The page with the feed's films in its list, last watched first, and optional watchlist update. */
export function update(html, xml, watchlist) {
  const fresh = films(xml);
  // An empty feed means something broke at Letterboxd, so leave the page alone.
  if (!fresh.length) throw new Error("The Letterboxd feed has no films in it");
  if (!WATCHED_LIST.test(html)) throw new Error("The page has no list of films");
  // The feed holds only the newest entries, so older ones stay as the page has them.
  const oldest = Math.min(...fresh.map(({ id }) => id));
  const kept = [...html.matchAll(/ *<li data-id="(\d+)" data-watched="([^"]*)">[\s\S]*?<\/li>\n/g)]
    .map(([text, id, watched]) => ({ id: Number(id), watched, text }))
    .filter(({ id }) => id < oldest);
  const all = [...fresh.map((film) => ({ ...film, text: entry(film) })), ...kept];
  all.sort((a, b) => b.watched.localeCompare(a.watched) || b.id - a.id);
  let next = html.replace(WATCHED_LIST, (_, open, close) => open + all.map(({ text }) => text).join("") + close);
  if (watchlist !== undefined) next = updateWatchlist(next, watchlist);
  return next;
}

async function fetchWatchlist(existingPosters) {
  const stubs = [];
  const visited = new Set();
  let url = WATCHLIST;
  while (url && !visited.has(url) && visited.size < MAX_WATCHLIST_PAGES) {
    visited.add(url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Letterboxd watchlist returned ${response.status}`);
    const page = watchlistPage(await response.text());
    stubs.push(...page.items);
    url = page.next ? `https://letterboxd.com${page.next}` : null;
  }

  // Resolve posters with bounded concurrency, reusing URLs already saved on the page.
  const results = new Array(stubs.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < stubs.length) {
      const index = cursor++;
      const stub = stubs[index];
      let poster = existingPosters.get(stub.id) ?? "";
      if (!poster && stub.hasDefaultPoster) {
        const candidate = candidatePoster(stub);
        const head = await fetch(candidate, { method: "HEAD" });
        if (head.ok) poster = candidate;
      }
      if (!poster) {
        const filmResponse = await fetch(stub.link);
        if (filmResponse.ok) poster = filmPoster(await filmResponse.text());
      }
      results[index] = { ...stub, poster };
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, stubs.length) }, worker));
  return results;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const html = await readFile(PAGE, "utf8");
  const [feedResponse, watchlist] = await Promise.all([
    fetch(FEED),
    fetchWatchlist(existingWatchlistPosters(html)),
  ]);
  if (!feedResponse.ok) throw new Error(`Letterboxd returned ${feedResponse.status}`);
  const next = update(html, await feedResponse.text(), watchlist);
  if (next !== html) await writeFile(PAGE, next);
  console.log(next === html ? "No movie updates." : "Updated movies/index.html.");
}
