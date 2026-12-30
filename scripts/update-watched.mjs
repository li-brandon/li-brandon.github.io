// Keeps the K-dramas and Shows pages, with details from TVmaze.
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
import { ENTRY, escape, ids, withStars } from "./update-webtoons.mjs";

const PAGES = ["kdramas", "shows"];
const OPEN = '<ul class="films">\n';
const POSTER = /^https:\/\/static\.tvmaze\.com\/[\w/.-]+$/;
const STATUS = { watching: "Watching", finished: "Finished", dropped: "Dropped" };

const file = (page) => new URL(`../${page}/index.html`, import.meta.url);

async function tvmaze(path) {
  const response = await fetch(`https://api.tvmaze.com${path}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`TVmaze returned ${response.status} for ${path}`);
  return response.json();
}

/** The titles TVmaze has out of these IDs. */
async function find(all) {
  const found = [];
  for (const id of all) {
    if (found.length) await wait(500); // TVmaze allows 20 requests in 10 seconds.
    found.push(await tvmaze(`/shows/${id}`));
  }
  // The only larger picture TVmaze has is the original, which can be 2 MB.
  return found.filter(Boolean).map(({ id, name, image }) => ({ id, title: name, poster: image?.medium }));
}

/** The page with this title in it: at the top if it is new, or changed where it is. */
export function put(html, { id, title, poster }, status, stars, name) {
  if (!Object.hasOwn(STATUS, status)) throw new Error(`The status is one of ${Object.keys(STATUS).join(", ")}`);
  if (stars !== undefined && !(stars >= 0 && stars <= 5 && Number.isInteger(stars * 2))) throw new Error("A rating is 0 to 5, in half stars");
  if (!POSTER.test(poster)) throw new Error(`There is no usable poster for ${id}`);
  const entry = (title, stars) =>
    withStars(
      `    <li data-id="${id}" data-group="${STATUS[status]}">
      <a href="https://www.tvmaze.com/shows/${id}"><span class="photo"><img src="${poster}" width="460" height="690" alt="" loading="lazy"></span>${title}</a>
      <p class="seen">
        <span class="quiet">${STATUS[status]}</span>
      </p>
    </li>
`,
      stars,
    );
  if (ids(html).includes(id)) {
    return html.replace(ENTRY, (text, other, old) =>
      Number(other) === id ? entry(name ? escape(name) : old, stars ?? Number(text.match(/--rating: ([\d.]+)/)?.[1] ?? 0)) : text,
    );
  }
  if (!html.includes(OPEN)) throw new Error("The page has no list");
  return html.replace(OPEN, () => OPEN + entry(escape(name ?? title), stars ?? 0));
}

/** The page with the posters these titles have now. Everything else stays. */
export function refresh(html, found) {
  const posters = new Map(found.map(({ id, poster }) => [id, poster]));
  return html.replace(ENTRY, (text, id) => {
    const poster = posters.get(Number(id));
    return POSTER.test(poster) ? text.replace(/(<img src=")[^"]*/, (_, open) => open + poster) : text;
  });
}

async function save(page, html, next) {
  if (next !== html) await writeFile(file(page), next);
  console.log(next === html ? `Nothing changed in ${page}.` : `Updated ${page}/index.html.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [page, wanted, status, stars, name] = process.argv.slice(2);
  if (!page) {
    for (const page of PAGES) {
      const html = await readFile(file(page), "utf8");
      const all = ids(html);
      const found = await find(all);
      for (const id of all) if (!found.some((show) => show.id === id)) console.warn(`TVmaze no longer has ${id}, so it stays as it was.`);
      await save(page, html, refresh(html, found));
    }
  } else if (!PAGES.includes(page) || !wanted) {
    throw new Error(`Give a page (${PAGES.join(" or ")}), then a name to look up or an ID to add`);
  } else if (/^\d+$/.test(wanted) && status) {
    const id = Number(wanted);
    const other = PAGES.find((name) => name !== page);
    if (ids(await readFile(file(other), "utf8")).includes(id)) throw new Error(`${id} is already on the ${other} page`);
    const [show] = await find([id]);
    if (!show) throw new Error(`TVmaze has no title with the ID ${id}`);
    const html = await readFile(file(page), "utf8");
    await save(page, html, put(html, show, status, stars === undefined ? undefined : Number(stars || NaN), name));
  } else {
    // A number with no status is a name, such as 1883.
    const matches = await tvmaze(`/search/shows?q=${encodeURIComponent(wanted)}`);
    console.log(matches.length ? `Titles named "${wanted}":` : `TVmaze has nothing named "${wanted}".`);
    for (const { show } of matches) console.log(`  ${String(show.id).padEnd(8)} ${show.name} (${show.language ?? "no language"}, ${show.premiered?.slice(0, 4) ?? "no date"})`);
  }
}
