// Adds cards to the binder in pokemon/cards.json, with details from TCGdex.
//
//   node scripts/add-card.mjs spinarak    lists every card with that name
//   node scripts/add-card.mjs me06-058    adds that card to the end of the binder

import { readFile, writeFile } from "node:fs/promises";

const API = "https://api.tcgdex.net/v2/en";
const FILE = new URL("../pokemon/cards.json", import.meta.url);

/** The parsed answer, or null when TCGdex has nothing at that path. */
async function get(path) {
  const response = await fetch(API + path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`TCGdex returned ${response.status} for ${path}`);
  return response.json();
}

const queries = process.argv.slice(2);
if (!queries.length) {
  console.error("Give a card name to look up, or a card ID to add. For example: node scripts/add-card.mjs me06-058");
  process.exit(1);
}

const cards = JSON.parse(await readFile(FILE, "utf8"));

for (const query of queries) {
  // Names can hold hyphens too (Ho-Oh), so anything TCGdex doesn't know as an ID is treated as a name.
  // TCGdex also answers some names there, with one card picked for you, so the ID has to match.
  const card = /\s/.test(query) ? null : await get(`/cards/${encodeURIComponent(query)}`);
  if (card?.id.toLowerCase() !== query.toLowerCase()) {
    const matches = (await get(`/cards?name=${encodeURIComponent(query)}`)) ?? [];
    console.log(matches.length ? `Cards named "${query}":` : `TCGdex has no card with the ID or name "${query}".`);
    for (const { id, name } of matches) console.log(`  ${id.padEnd(16)} ${name}`);
    continue;
  }
  if (cards.some(({ id }) => id === card.id)) {
    console.log(`${card.id} is already in the binder.`);
    continue;
  }
  const set = await get(`/sets/${encodeURIComponent(card.set.id)}`);
  cards.push({
    id: card.id,
    name: card.name,
    set: card.set.name,
    number: `${card.localId}/${card.set.cardCount.official}`,
    rarity: card.rarity,
    artist: card.illustrator,
    year: set?.releaseDate?.slice(0, 4),
    image: card.image && `${card.image}/high.webp`,
    thumb: card.image && `${card.image}/low.webp`,
    logo: set?.logo && `${set.logo}.webp`,
  });
  console.log(`Added ${card.name} (${card.set.name} ${card.localId}).`);
  if (!card.image) console.log(`  TCGdex has no picture of it, so set "image" in the file yourself.`);
}

await writeFile(FILE, JSON.stringify(cards, null, 2) + "\n");
