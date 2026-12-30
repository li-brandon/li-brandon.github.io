// Keeps books/index.html up to date with a Goodreads library CSV export.
//
//   node scripts/update-books.mjs                             refreshes missing and Open Library covers
//   node scripts/update-books.mjs goodreads_library_export.csv
//
// Export from Goodreads -> My Books -> Import and export -> Export Library.

import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { escape, withStars } from "./update-webtoons.mjs";

const PAGE = new URL("../books/index.html", import.meta.url);
const OPEN = '<ul class="films books">\n';
const CLOSE = "  </ul>";
const COVER =
  /^https:\/\/(m\.media-amazon\.com\/images\/S\/compressed\.photo\.goodreads\.com\/books\/[\w/.-]+|is\d+-ssl\.mzstatic\.com\/image\/thumb\/[\w/.-]+|covers\.openlibrary\.org\/b\/[\w/.-]+)$/;
const GOODREADS_COVER = /^https:\/\/m\.media-amazon\.com\/images\/S\/compressed\.photo\.goodreads\.com\/books\/[\w/.-]+$/;
const OPEN_LIBRARY_COVER = /^https:\/\/covers\.openlibrary\.org\//;
const ENTRY = / *<li data-id="(\d+)" data-group="[^"]*">[\s\S]*?<\/li>\n/g;

const SHELF = {
  "currently-reading": "Reading",
  read: "Read",
  "to-read": "Want to read",
};

const SHELF_ORDER = ["Reading", "Read", "Want to read"];

/** Parses RFC 4180 CSV text into an array of objects keyed by the header row. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    if (row.some((cell) => cell !== "")) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const record = {};
    for (let i = 0; i < headers.length; i++) record[headers[i]] = cells[i] ?? "";
    return record;
  });
}

/** Strips Goodreads' ="..." Excel formula wrapper around ISBN cells. */
export function cleanIsbn(value) {
  const digits = String(value ?? "").replace(/^="?|"?$/g, "").replace(/[^0-9Xx]/g, "").toUpperCase();
  return digits.length === 10 || digits.length === 13 ? digits : "";
}

/** Collapses extra whitespace in Goodreads text fields. */
const cleanText = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

/** Key used to deduplicate multiple Goodreads editions of the same book. */
function dedupeKey(title, author) {
  const lower = title.toLowerCase();
  const base = /\b(companion journal|workbook|summary)\b/.test(lower)
    ? lower
    : lower.replace(/\s*\([^)]*\)\s*/g, " ").split(":")[0];
  const normTitle = base.replace(/[^a-z0-9]+/g, " ").trim();
  const normAuthor = author.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return `${normTitle}|${normAuthor}`;
}

/** Normalizes, deduplicates, and sorts books from parsed Goodreads CSV rows. */
export function normalizeLibrary(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error("The Goodreads export has no books");
  const byKey = new Map();

  for (const row of rows) {
    const id = cleanText(row["Book Id"]);
    const title = cleanText(row["Title"]);
    const author = cleanText(row["Author"]);
    const shelfKey = cleanText(row["Exclusive Shelf"]);
    if (!/^\d+$/.test(id) || !title) continue;

    const group = SHELF[shelfKey] ?? (shelfKey ? shelfKey[0].toUpperCase() + shelfKey.slice(1).replace(/-/g, " ") : "Read");
    const rating = Number(row["My Rating"] || 0);
    if (!(rating >= 0 && rating <= 5 && Number.isInteger(rating * 2))) {
      throw new Error(`Invalid rating "${row["My Rating"]}" for ${id}`);
    }

    const book = {
      id,
      title,
      author,
      link: `https://www.goodreads.com/book/show/${id}`,
      group,
      rating,
      isbn13: cleanIsbn(row["ISBN13"]),
      isbn: cleanIsbn(row["ISBN"]),
      dateRead: cleanText(row["Date Read"]).replace(/\//g, "-"),
      dateAdded: cleanText(row["Date Added"]).replace(/\//g, "-"),
    };

    const key = dedupeKey(title, author);
    const existing = byKey.get(key);
    if (!existing || isBetterEdition(book, existing)) {
      byKey.set(key, book);
    }
  }

  const books = [...byKey.values()];
  books.sort((a, b) => {
    const shelfDiff = shelfRank(a.group) - shelfRank(b.group);
    if (shelfDiff) return shelfDiff;
    if (a.group === "Read") {
      const readDiff = b.dateRead.localeCompare(a.dateRead);
      if (readDiff) return readDiff;
      const ratingDiff = b.rating - a.rating;
      if (ratingDiff) return ratingDiff;
    }
    const addedDiff = b.dateAdded.localeCompare(a.dateAdded);
    if (addedDiff) return addedDiff;
    return a.title.localeCompare(b.title, "en", { sensitivity: "base" });
  });
  return books;
}

const shelfRank = (group) => {
  const index = SHELF_ORDER.indexOf(group);
  return index === -1 ? SHELF_ORDER.length : index;
};

function isBetterEdition(next, prev) {
  const shelfDiff = shelfRank(next.group) - shelfRank(prev.group);
  if (shelfDiff !== 0) return shelfDiff < 0;
  if (next.rating !== prev.rating) return next.rating > prev.rating;
  if (Boolean(next.dateRead) !== Boolean(prev.dateRead)) return Boolean(next.dateRead);
  const nextIsbn = Boolean(next.isbn13 || next.isbn);
  const prevIsbn = Boolean(prev.isbn13 || prev.isbn);
  if (nextIsbn !== prevIsbn) return nextIsbn;
  return next.dateAdded.localeCompare(prev.dateAdded) > 0;
}

/** Reads existing cover URLs from books/index.html so unchanged books need no network calls. */
export function existingCovers(html) {
  const covers = new Map();
  for (const [entry, id] of html.matchAll(ENTRY)) {
    const src = entry.match(/<img src="([^"]+)"/)?.[1];
    if (src && COVER.test(src)) covers.set(id, src);
  }
  return covers;
}

/** Short title without Goodreads series suffix or long subtitle, for cover search queries. */
function searchTitle(title) {
  return title.replace(/\s*\([^)]*\)\s*/g, " ").split(":")[0].replace(/\s+/g, " ").trim();
}

/** Extracts a Goodreads cover image URL from a Goodreads book page's HTML. */
export function goodreadsCoverFromHtml(html) {
  const og =
    html.match(/<meta[^>]*property=['"]og:image['"][^>]*content=['"]([^'"]+)['"]/)?.[1] ??
    html.match(/<meta[^>]*content=['"]([^'"]+)['"][^>]*property=['"]og:image['"]/)?.[1];
  if (!og || /nophoto/i.test(og) || !GOODREADS_COVER.test(og)) return null;
  const sized = og.replace(/(?:\._S[XY]\d+_)?\.jpg$/i, "._SY600_.jpg");
  return GOODREADS_COVER.test(sized) ? sized : og;
}

/** Fetches the edition's cover URL from its public Goodreads page. */
async function goodreadsCover(id) {
  if (!/^\d+$/.test(String(id ?? ""))) return null;
  try {
    const res = await fetch(`https://www.goodreads.com/book/show/${id}`, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; li-brandon.github.io)" },
    });
    if (!res.ok) return null;
    return goodreadsCoverFromHtml(await res.text());
  } catch {
    return null;
  }
}

/** Checks if an Open Library ISBN cover exists. */
async function openLibraryIsbnCover(isbn) {
  if (!isbn) return null;
  const url = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "manual" });
    if (res.status === 200 || res.status === 302) return `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
  } catch {
    return null;
  }
  return null;
}

/** Searches Apple Books (iTunes Search API) for a high-resolution cover. */
async function appleBooksCover(book) {
  const query = `${searchTitle(book.title)} ${book.author}`.trim();
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=ebook&limit=5`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const targetTitle = searchTitle(book.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const authorLast = book.author.toLowerCase().split(/\s+/).at(-1) ?? "";
    const match = (data.results ?? []).find((item) => {
      const name = String(item.trackName ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const artist = String(item.artistName ?? "").toLowerCase();
      return (name.includes(targetTitle) || targetTitle.includes(name)) && (!authorLast || artist.includes(authorLast));
    }) ?? data.results?.[0];
    const art = match?.artworkUrl100;
    if (!art) return null;
    const large = art.replace(/100x100bb\.jpg$/, "600x900bb.jpg");
    return COVER.test(large) ? large : null;
  } catch {
    return null;
  }
}

/** Searches Open Library by title and author for a cover ID. */
async function openLibrarySearchCover(book) {
  const params = new URLSearchParams({ title: searchTitle(book.title), limit: "3" });
  if (book.author) params.set("author", book.author);
  try {
    const res = await fetch(`https://openlibrary.org/search.json?${params}`);
    if (!res.ok) return null;
    const data = await res.json();
    const doc = (data.docs ?? []).find((d) => d.cover_i);
    return doc ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null;
  } catch {
    return null;
  }
}

/** Finds a usable cover URL for a book, preferring Goodreads and Apple Books over Open Library. */
async function fetchCover(book) {
  return (
    (await goodreadsCover(book.id)) ??
    (await appleBooksCover(book)) ??
    (await openLibraryIsbnCover(book.isbn13)) ??
    (await openLibraryIsbnCover(book.isbn)) ??
    (await openLibrarySearchCover(book))
  );
}

/** Renders one book item's HTML. */
function renderEntry({ id, title, author, link, group, rating, cover }) {
  if (!title) throw new Error(`Book ${id} has no title`);
  if (cover && !COVER.test(cover)) throw new Error(`Unusable cover for ${id}: ${cover}`);
  const media = cover
    ? `<span class="photo"><img src="${cover}" width="460" height="690" alt="" loading="lazy"></span>`
    : `<span class="photo book-fallback" aria-hidden="true"><span>${escape(searchTitle(title))}</span></span>`;
  const authorLine = author ? `\n      <p class="author">${escape(author)}</p>` : "";
  return withStars(
    `    <li data-id="${id}" data-group="${escape(group)}">
      <a href="${link}">${media}${escape(title)}</a>${authorLine}
      <p class="seen">
        <span class="quiet">${escape(group)}</span>
      </p>
    </li>
`,
    rating,
  );
}

/** Replaces the books list in books/index.html. */
export function update(html, books) {
  if (!books.length) throw new Error("Refusing to write an empty books list");
  const start = html.indexOf(OPEN);
  if (start === -1) throw new Error("The page has no books list");
  const end = html.indexOf(CLOSE, start);
  if (end === -1) throw new Error("The books list is not closed");
  const body = books.map(renderEntry).join("");
  return html.slice(0, start + OPEN.length) + body + html.slice(end);
}

/** Replaces the cover markup for specific book IDs already on the page. */
export function refreshCovers(html, covers) {
  const byId = new Map(covers.map(({ id, cover }) => [id, cover]));
  return html.replace(ENTRY, (entry, id) => {
    const cover = byId.get(id);
    if (!cover || !COVER.test(cover)) return entry;
    const img = `<span class="photo"><img src="${cover}" width="460" height="690" alt="" loading="lazy"></span>`;
    return entry.replace(
      /<span class="photo(?: book-fallback)?"[^>]*>[\s\S]*?<\/span>(?:<\/span>)?/,
      img,
    );
  });
}

/** Extracts minimal book metadata for entries currently on the page. */
function pageBooks(html) {
  const unescape = (s) =>
    s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  return [...html.matchAll(ENTRY)].map(([entry, id]) => ({
    id,
    title: unescape(entry.match(/<\/span>([^<]+)<\/a>/)?.[1] ?? ""),
    author: unescape(entry.match(/<p class="author">([^<]+)<\/p>/)?.[1] ?? ""),
    cover: entry.match(/<img src="([^"]+)"/)?.[1] ?? null,
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [csvPath] = process.argv.slice(2);
  const html = await readFile(PAGE, "utf8");

  if (!csvPath) {
    const targets = pageBooks(html).filter((b) => !b.cover || OPEN_LIBRARY_COVER.test(b.cover));
    const updates = [];
    let resolved = 0;
    for (const book of targets) {
      if (updates.length) await wait(150);
      const cover = (await goodreadsCover(book.id)) ?? (await appleBooksCover(book));
      if (cover) {
        updates.push({ id: book.id, cover });
        resolved++;
      } else {
        console.warn(`No reliable cover found for ${book.id} (${book.title})`);
      }
    }
    const next = refreshCovers(html, updates);
    if (next !== html) await writeFile(PAGE, next);
    console.log(`Refreshed ${resolved} of ${targets.length} book covers.`);
  } else {
    const cached = existingCovers(html);
    const rows = parseCsv(await readFile(csvPath, "utf8"));
    const books = normalizeLibrary(rows);

    const enriched = [];
    let fetched = 0;
    let missing = 0;
    for (const book of books) {
      let cover = cached.get(book.id) ?? null;
      if (!cover || OPEN_LIBRARY_COVER.test(cover)) {
        cover = (await fetchCover(book)) ?? cover;
        fetched++;
        if (fetched % 5 === 0) await wait(150);
      }
      if (!cover) {
        missing++;
        console.warn(`No cover found for ${book.id} (${book.title})`);
      }
      enriched.push({ ...book, cover });
    }

    const next = update(html, enriched);
    if (next !== html) await writeFile(PAGE, next);
    console.log(`Updated books/index.html with ${enriched.length} books (${enriched.length - missing} with covers, ${missing} fallback).`);
  }
}
