// Puts a hash of each stylesheet and script in the links to it, so a browser never pairs a new page with an old, cached file.
// shortcut: files that a script imports (typing.js) get no hash, so rename one if a change to it breaks the old script.
//
//   node scripts/stamp-styles.mjs     run after changing a .css or .js file
import { createHash } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);

/** The page with every stylesheet and script link carrying the hash of the file as it is now. */
export function stamp(html) {
  return html.replace(/(<(?:link rel="stylesheet" href|script(?: type="module")? src)="\/)([^"?]+\.(?:css|js))(?:\?[^"]*)?"/g, (_, start, path) => {
    const hash = createHash("sha256").update(readFileSync(new URL(path, ROOT))).digest("hex").slice(0, 8);
    return `${start}${path}?v=${hash}"`;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const path of globSync("**/*.html", { cwd: fileURLToPath(ROOT), exclude: (name) => name === "node_modules" })) {
    const page = new URL(path, ROOT);
    const html = readFileSync(page, "utf8");
    if (stamp(html) !== html) writeFileSync(page, stamp(html));
  }
}
