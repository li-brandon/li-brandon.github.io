// Keeps the Anime, K-dramas and Shows pages, with details from AniList and TVmaze.
//
//   node scripts/update-watched.mjs                                      refreshes every poster
//   node scripts/update-watched.mjs kdramas "goblin"                     lists the titles with that name
//   node scripts/update-watched.mjs kdramas 16150 finished               adds that one to the top of the page
//   node scripts/update-watched.mjs kdramas 16150 finished 4.5 "Goblin"  with stars, or 0 for none, and a title of your own
//
// Adding a title that is on the page already changes its status, and its stars and title if you give them.
// .github/workflows/watched.yml runs the first one every day.

import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { anilist, byIds, ENTRY, escape, ids, withStars } from "./update-webtoons.mjs";

const OPEN = '<ul class="films">\n';
const STATUS = { watching: "Watching", finished: "Finished", dropped: "Dropped" };

async function tvmaze(path) {
  const response = await fetch(`https://api.tvmaze.com${path}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`TVmaze returned ${response.status} for ${path}`);
  return response.json();
}

const ANILIST = {
  link: "https://anilist.co/anime/",
  poster: /^https:\/\/s4\.anilist\.co\/[\w/.-]+$/,
  item: ({ id, title, coverImage }) => ({ id, title: title.english ?? title.romaji, poster: coverImage?.extraLarge }),
  search: (name) => anilist(`search: ${JSON.stringify(name)}`, "type: ANIME"),
  find: (all) => byIds(all, "type: ANIME"),
};

const TVMAZE = {
  link: "https://www.tvmaze.com/shows/",
  poster: /^https:\/\/static\.tvmaze\.com\/[\w/.-]+$/,
  // The only larger picture TVmaze has is the original, which can be 2 MB.
  item: ({ id, name, language, premiered, image }) => ({ id, title: name, poster: image?.medium, about: [language, premiered?.slice(0, 4)].filter(Boolean).join(", ") }),
  search: async (name) => (await tvmaze(`/search/shows?q=${encodeURIComponent(name)}`)).map(({ show }) => show),
  async find(all) {
    const found = [];
    for (const id of all) {
      if (found.length) await wait(500); // TVmaze allows 20 requests in 10 seconds.
      found.push(await tvmaze(`/shows/${id}`));
    }
    return found.filter(Boolean);
  },
};

const PAGES = { anime: ANILIST, kdramas: TVMAZE, shows: TVMAZE };
const file = (page) => new URL(`../${page}/index.html`, import.meta.url);

/** The page with this title in it: at the top if it is new, or changed where it is. */
export function put(html, page, { id, title, poster }, status, stars, name) {
  if (!Object.hasOwn(STATUS, status)) throw new Error(`The status is one of ${Object.keys(STATUS).join(", ")}`);
  if (stars !== undefined && !(stars >= 0 && stars <= 5 && Number.isInteger(stars * 2))) throw new Error("A rating is 0 to 5, in half stars");
  const entry = (title, stars) =>
    withStars(
      `    <li data-id="${id}" data-group="${STATUS[status]}">
      <a href="${PAGES[page].link}${id}"><span class="photo"><img src="${poster}" width="460" height="690" alt="" loading="lazy"></span>${title}</a>
      <p class="seen">
        <span class="quiet">${STATUS[status]}</span>
      </p>
    </li>
`,
      stars,
    );
  if (!PAGES[page].poster.test(poster)) throw new Error(`There is no usable poster for ${id}`);
  if (ids(html).includes(id)) {
    return html.replace(ENTRY, (text, other, old) =>
      Number(other) === id ? entry(name ? escape(name) : old, stars ?? Number(text.match(/--rating: ([\d.]+)/)?.[1] ?? 0)) : text,
    );
  }
  if (!html.includes(OPEN)) throw new Error("The page has no list");
  return html.replace(OPEN, () => OPEN + entry(escape(name ?? title), stars ?? 0));
}

/** The page with the posters these titles have now. Everything else stays. */
export function refresh(html, page, found) {
  const posters = new Map(found.map(({ id, poster }) => [id, poster]));
  return html.replace(ENTRY, (text, id) => {
    const poster = posters.get(Number(id));
    return PAGES[page].poster.test(poster) ? text.replace(/(<img src=")[^"]*/, (_, open) => open + poster) : text;
  });
}

async function save(page, html, next) {
  if (next !== html) await writeFile(file(page), next);
  console.log(next === html ? `Nothing changed in ${page}.` : `Updated ${page}/index.html.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [page, wanted, status, stars, name] = process.argv.slice(2);
  if (!page) {
    for (const [page, source] of Object.entries(PAGES)) {
      const html = await readFile(file(page), "utf8");
      const all = ids(html);
      const found = all.length ? (await source.find(all)).map(source.item) : [];
      for (const id of all) if (!found.some((item) => item.id === id)) console.warn(`${page}: ${id} is gone from its source, so it stays as it was.`);
      await save(page, html, refresh(html, page, found));
    }
  } else if (!Object.hasOwn(PAGES, page) || !wanted) {
    throw new Error(`Give a page (${Object.keys(PAGES).join(", ")}), then a name to look up or an ID to add`);
  } else if (/^\d+$/.test(wanted) && status) {
    const id = Number(wanted);
    for (const [other, source] of Object.entries(PAGES)) {
      if (other !== page && source === PAGES[page] && ids(await readFile(file(other), "utf8")).includes(id)) throw new Error(`${id} is already on the ${other} page`);
    }
    const [item] = (await PAGES[page].find([id])).map(PAGES[page].item);
    if (!item) throw new Error(`There is no title with the ID ${id}`);
    const html = await readFile(file(page), "utf8");
    await save(page, html, put(html, page, item, status, stars === undefined ? undefined : Number(stars || NaN), name));
  } else {
    // A number with no status is a name, such as 1883.
    const matches = (await PAGES[page].search(wanted)).map(PAGES[page].item);
    console.log(matches.length ? `Titles named "${wanted}":` : `Nothing is named "${wanted}".`);
    for (const { id, title, about } of matches) console.log(`  ${String(id).padEnd(8)} ${title}${about ? ` (${about})` : ""}`);
  }
}
