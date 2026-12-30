// Keeps games/index.html up to date with a Deku Deals collection export.
//
//   node scripts/update-games.mjs                   refreshes every cover from Deku Deals
//   node scripts/update-games.mjs collection.json   replaces the list from a Deku Deals JSON export

import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { escape, withStars } from "./update-webtoons.mjs";

const PAGE = new URL("../games/index.html", import.meta.url);
const OPEN = '<ul class="films games">\n';
const CLOSE = "  </ul>";
const COVER = /^https:\/\/cdn\.dekudeals\.com\/images\/[\w/.-]+$/;
const ITEM_URL = /^https:\/\/www\.dekudeals\.com\/items\/([\w-]+)$/;
const ENTRY = / *<li data-id="([\w-]+)" data-group="[^"]*">\n *<a [^>]*>.*<\/span>(.*)<\/a>\n[\s\S]*?<\/li>\n/g;

const STATUS = {
  playing: "Playing",
  completed: "Completed",
  to_play: "To play",
  owned: "Owned",
  abandoned: "Abandoned",
};

const STATUS_ORDER = ["Playing", "Completed", "To play", "Owned", "Abandoned"];
const EXCLUDED_SLUGS = new Set(["pro-controller"]);

/** Extracts the Deku Deals item slug from a public item URL. */
export function slugFromLink(link) {
  return typeof link === "string" ? link.match(ITEM_URL)?.[1] ?? null : null;
}

/** Extracts the primary box art URL from a Deku Deals item page. */
export function coverFromHtml(html) {
  const img = html.match(/<img[^>]*shadow-img-large[^>]*>/)?.[0];
  const src = img?.match(/\bsrc=['"]([^'"]+)['"]/)?.[1];
  if (src && COVER.test(src)) return src;
  const og =
    html.match(/<meta[^>]*property=['"]og:image['"][^>]*content=['"]([^'"]+)['"]/)?.[1] ??
    html.match(/<meta[^>]*content=['"]([^'"]+)['"][^>]*property=['"]og:image['"]/)?.[1];
  return og && COVER.test(og) ? og : null;
}

/** Fetches the primary cover image for a Deku Deals item slug. */
async function fetchCover(slug) {
  const response = await fetch(`https://www.dekudeals.com/items/${slug}`, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; li-brandon.github.io)" },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Deku Deals returned ${response.status} for ${slug}`);
  return coverFromHtml(await response.text());
}

/** Normalizes and sorts items from a Deku Deals collection JSON export. */
export function normalizeCollection(payload) {
  if (!payload || !Array.isArray(payload.items) || !payload.items.length) {
    throw new Error("The collection export has no items");
  }
  const seen = new Set();
  const games = [];
  for (const item of payload.items) {
    const slug = slugFromLink(item.link);
    if (!slug || EXCLUDED_SLUGS.has(slug) || seen.has(slug)) continue;
    seen.add(slug);
    const statusKey = item.status ?? "owned";
    const group = STATUS[statusKey];
    if (!group) throw new Error(`Unknown status "${item.status}" for ${slug}`);
    const rating = item.rating ?? 0;
    if (!(rating >= 0 && rating <= 5 && Number.isInteger(rating * 2))) {
      throw new Error(`Invalid rating "${item.rating}" for ${slug}`);
    }
    games.push({
      id: slug,
      name: String(item.name ?? "").trim(),
      link: `https://www.dekudeals.com/items/${slug}`,
      group,
      rating,
      addedAt: String(item.added_at ?? ""),
      platform: item.platform ?? "",
    });
  }
  games.sort((a, b) => {
    const statusDiff = STATUS_ORDER.indexOf(a.group) - STATUS_ORDER.indexOf(b.group);
    if (statusDiff) return statusDiff;
    const ratingDiff = b.rating - a.rating;
    if (ratingDiff) return ratingDiff;
    const addedDiff = b.addedAt.localeCompare(a.addedAt);
    if (addedDiff) return addedDiff;
    return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  });
  return games;
}

/** Renders one game item's HTML. */
function renderEntry({ id, name, link, group, rating, cover }) {
  if (!COVER.test(cover)) throw new Error(`There is no usable cover for ${id}`);
  if (!name) throw new Error(`Game ${id} has no name`);
  return withStars(
    `    <li data-id="${id}" data-group="${group}">
      <a href="${link}"><span class="photo"><img src="${cover}" width="540" height="540" alt="" loading="lazy"></span>${escape(name)}</a>
      <p class="seen">
        <span class="quiet">${group}</span>
      </p>
    </li>
`,
    rating,
  );
}

/** Replaces the games list in games/index.html. */
export function update(html, games) {
  if (!games.length) throw new Error("Refusing to write an empty games list");
  const start = html.indexOf(OPEN);
  if (start === -1) throw new Error("The page has no games list");
  const end = html.indexOf(CLOSE, start);
  if (end === -1) throw new Error("The games list is not closed");
  const body = games.map(renderEntry).join("");
  return html.slice(0, start + OPEN.length) + body + html.slice(end);
}

/** Refreshes only the cover URLs for games already on the page. */
export function refresh(html, covers) {
  const byId = new Map(covers.map(({ id, cover }) => [id, cover]));
  return html.replace(ENTRY, (text, id) => {
    const cover = byId.get(id);
    return cover && COVER.test(cover) ? text.replace(/(<img src=")[^"]*/, (_, open) => open + cover) : text;
  });
}

/** Slugs currently on the page, in order. */
export const slugs = (html) => [...html.matchAll(ENTRY)].map(([, id]) => id);

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [source] = process.argv.slice(2);
  const html = await readFile(PAGE, "utf8");
  let next = html;

  if (source) {
    const payload = JSON.parse(await readFile(source, "utf8"));
    const games = normalizeCollection(payload);
    const enriched = [];
    for (const game of games) {
      if (enriched.length) await wait(150);
      const cover = await fetchCover(game.id);
      if (!cover) throw new Error(`Deku Deals has no cover for ${game.id}`);
      enriched.push({ ...game, cover });
    }
    next = update(html, enriched);
  } else {
    const ids = slugs(html);
    const covers = [];
    for (const id of ids) {
      if (covers.length) await wait(150);
      const cover = await fetchCover(id);
      if (!cover) console.warn(`Deku Deals has no cover for ${id}, so it stays as it was.`);
      covers.push({ id, cover });
    }
    next = refresh(html, covers);
  }

  console.log(next === html ? "Nothing changed." : "Updated games/index.html.");
  if (next !== html) await writeFile(PAGE, next);
}
