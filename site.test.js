// Checks that hold the hand-written pages together. Run with: node --test
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { stamp } from "./scripts/stamp-styles.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));

/** Every file under the site whose name ends a given way, as a path from the root. */
function files(ending, dir = root) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(ending, path);
    return ending.test(entry.name) ? [relative(root, path)] : [];
  });
}

const pages = files(/\.html$/).map((path) => ({ path, html: readFileSync(join(root, path), "utf8") }));

test("every page has the same header", () => {
  const header = ({ html }) => html.match(/<header class="site">[\s\S]*?<\/header>/)?.[0].replace(/ aria-current="\w+"/g, "");
  const home = header(pages.find(({ path }) => path === "index.html"));
  assert.ok(home, "index.html has no site header");
  for (const page of pages) assert.equal(header(page), home, `${page.path} has a different header`);
});

test("every link and picture on the site points at a file", () => {
  for (const { path, html } of pages) {
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      if (/^(https?:|mailto:|#)/.test(url)) continue;
      // Pages sit at different depths, so a path has to start from the root to work on all of them.
      assert.ok(url.startsWith("/"), `${path} links to "${url}", which does not start with /`);
      const target = join(root, url.replace(/[#?].*/, ""));
      assert.ok(existsSync(url.endsWith("/") ? join(target, "index.html") : target), `${path} links to ${url}, which does not exist`);
    }
  }
});

test("every page asks for the current stylesheets and scripts", () => {
  for (const { path, html } of pages) {
    assert.match(html, /href="\/style\.css\?v=\w{8}"/, `${path} has no hash on /style.css. Run: node scripts/stamp-styles.mjs`);
    assert.doesNotMatch(html, /<script[^>]*src="\/[^"?]*"/, `${path} has a script with no hash. Run: node scripts/stamp-styles.mjs`);
    assert.ok(html === stamp(html), `${path} links to an old stylesheet or script. Run: node scripts/stamp-styles.mjs`);
  }
});

test("every card has what the binder shows", () => {
  const cards = JSON.parse(readFileSync(join(root, "pokemon/cards.json"), "utf8"));
  for (const card of cards) {
    for (const field of ["id", "name", "set", "number", "artist", "image"]) assert.ok(card[field], `${card.id ?? card.name} has no ${field}`);
  }
  assert.equal(new Set(cards.map(({ id }) => id)).size, cards.length, "a card is in the binder twice");
});

/** True when a JPEG's details say where it was taken. */
function hasLocation(data) {
  let at = 2;
  while (at + 4 <= data.length && data[at] === 0xff && data[at + 1] !== 0xda) {
    if (data[at + 1] === 0xe1 && data.toString("latin1", at + 4, at + 10) === "Exif\0\0") {
      const start = at + 10;
      const little = data.toString("latin1", start, start + 2) === "II";
      const short = (offset) => (little ? data.readUInt16LE(start + offset) : data.readUInt16BE(start + offset));
      const first = little ? data.readUInt32LE(start + 4) : data.readUInt32BE(start + 4);
      // 0x8825 is the entry that points at the GPS details.
      for (let i = 0; i < short(first); i++) if (short(first + 2 + i * 12) === 0x8825) return true;
    }
    at += 2 + data.readUInt16BE(at + 2);
  }
  return false;
}

test("no photo says where it was taken", () => {
  const withLocation = Buffer.from("ffd8ffe1001c4578696600004d4d002a000000080001882500040000000100000000ffd9", "hex");
  assert.ok(hasLocation(withLocation), "the check misses a photo that has a location");
  for (const path of files(/\.jpe?g$/i)) {
    assert.ok(!hasLocation(readFileSync(join(root, path))), `${path} holds a GPS location. Export it again without location details.`);
  }
});
