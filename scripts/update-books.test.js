import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanIsbn,
  existingCovers,
  goodreadsCoverFromHtml,
  normalizeLibrary,
  parseCsv,
  refreshCovers,
  update,
} from "./update-books.mjs";

const SHELL = `<main>
  <ul class="films books">
  </ul>
</main>
`;

test("parseCsv handles quoted fields, escaped quotes, and Goodreads ISBN formulas", () => {
  const csv = [
    'Book Id,Title,Author,ISBN,ISBN13,My Rating,Date Read,Date Added,Exclusive Shelf',
    '43419431,"Dune (Dune, #1)",Frank Herbert,"=""""","=""9780441013593""",5.0,2026/11/20,2021/11/06,read',
    '1,"Book ""Quoted"", Vol. 1",Jane   Doe,"=""0140283331""","=""""",0,,2026/01/02,to-read',
  ].join("\n");

  const rows = parseCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].Title, "Dune (Dune, #1)");
  assert.equal(cleanIsbn(rows[0].ISBN), "");
  assert.equal(cleanIsbn(rows[0].ISBN13), "9780441013593");
  assert.equal(rows[1].Title, 'Book "Quoted", Vol. 1');
  assert.equal(cleanIsbn(rows[1].ISBN), "0140283331");
});

test("normalizeLibrary deduplicates editions, prefers read over to-read, and orders by shelf", () => {
  const rows = [
    {
      "Book Id": "37751074",
      Title: "The Simple Path to Wealth",
      Author: "J.L. Collins",
      ISBN: '="1543697976"',
      ISBN13: '="9781543697971"',
      "My Rating": "0",
      "Date Read": "",
      "Date Added": "2026/11/20",
      "Exclusive Shelf": "to-read",
    },
    {
      "Book Id": "223695960",
      Title: "The Simple Path to Wealth: Your Road Map to Financial Independence",
      Author: "J.L. Collins",
      ISBN: '=""',
      ISBN13: '="9798893310856"',
      "My Rating": "5.0",
      "Date Read": "2026/12/01",
      "Date Added": "2026/11/20",
      "Exclusive Shelf": "read",
    },
    {
      "Book Id": "40121378",
      Title: "Atomic Habits",
      Author: "James   Clear",
      ISBN: '=""',
      ISBN13: '=""',
      "My Rating": "0",
      "Date Read": "",
      "Date Added": "2026/11/20",
      "Exclusive Shelf": "currently-reading",
    },
    {
      "Book Id": "9963483",
      Title: "Falling Upward: A Spirituality for the Two Halves of Life",
      Author: "Richard Rohr",
      ISBN: '=""',
      ISBN13: '="9780470907757"',
      "My Rating": "0",
      "Date Read": "",
      "Date Added": "2026/11/20",
      "Exclusive Shelf": "to-read",
    },
    {
      "Book Id": "15869149",
      Title: "Falling Upward: A Spirituality for the Two Halves of Life -- A Companion Journal",
      Author: "Richard Rohr",
      ISBN: '=""',
      ISBN13: '="9781118428566"',
      "My Rating": "0",
      "Date Read": "",
      "Date Added": "2026/11/20",
      "Exclusive Shelf": "to-read",
    },
  ];

  const books = normalizeLibrary(rows);
  assert.equal(books.length, 4);
  assert.equal(books[0].id, "40121378");
  assert.equal(books[0].group, "Reading");
  assert.equal(books[0].author, "James Clear");
  assert.equal(books[1].id, "223695960");
  assert.equal(books[1].group, "Read");
  assert.equal(books[1].rating, 5);
  assert.deepEqual(
    books.slice(2).map((b) => b.id),
    ["9963483", "15869149"],
  );
});

test("update escapes markup, renders stars and fallback covers, and caches covers", () => {
  const html = update(SHELL, [
    {
      id: "40121378",
      title: "Atomic <Habits> & Notes",
      author: "James Clear",
      link: "https://www.goodreads.com/book/show/40121378",
      group: "Read",
      rating: 5,
      cover: "https://covers.openlibrary.org/b/id/12539702-L.jpg",
    },
    {
      id: "243774062",
      title: "Dungeon Crawler Carl (Graphic Novel #1)",
      author: "Tevagah",
      link: "https://www.goodreads.com/book/show/243774062",
      group: "Reading",
      rating: 0,
      cover: null,
    },
  ]);

  assert.match(html, /Atomic &lt;Habits&gt; &amp; Notes/);
  assert.match(html, /--rating: 5/);
  assert.match(html, /class="photo book-fallback"/);
  assert.equal(existingCovers(html).get("40121378"), "https://covers.openlibrary.org/b/id/12539702-L.jpg");
  assert.equal(existingCovers(html).has("243774062"), false);

  assert.throws(() => update(SHELL, []), /empty/);
  assert.throws(
    () =>
      update(SHELL, [
        {
          id: "1",
          title: "Bad Cover",
          author: "Test",
          link: "https://www.goodreads.com/book/show/1",
          group: "Read",
          rating: 0,
          cover: "https://evil.example/cover.jpg",
        },
      ]),
    /Unusable cover/,
  );
});

test("goodreadsCoverFromHtml extracts and sizes Goodreads covers and rejects placeholders", () => {
  assert.equal(
    goodreadsCoverFromHtml(
      '<meta property="og:image" content="https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1762760756i/243774062.jpg"/>',
    ),
    "https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1762760756i/243774062._SY600_.jpg",
  );
  assert.equal(
    goodreadsCoverFromHtml(
      '<meta content="https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1559832581i/8117884._SX318_.jpg" property="og:image"/>',
    ),
    "https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1559832581i/8117884._SY600_.jpg",
  );
  assert.equal(
    goodreadsCoverFromHtml('<meta property="og:image" content="https://s.gr-assets.com/assets/nophoto/book/111x148.png"/>'),
    null,
  );
  assert.equal(
    goodreadsCoverFromHtml('<meta property="og:image" content="https://evil.example/cover.jpg"/>'),
    null,
  );
});

test("refreshCovers replaces fallback and Open Library covers while keeping other entries intact", () => {
  const initial = update(SHELL, [
    {
      id: "243774062",
      title: "Dungeon Crawler Carl",
      author: "Tevagah",
      link: "https://www.goodreads.com/book/show/243774062",
      group: "Read",
      rating: 5,
      cover: null,
    },
    {
      id: "8117884",
      title: "Children of Dune",
      author: "Frank Herbert",
      link: "https://www.goodreads.com/book/show/8117884",
      group: "Reading",
      rating: 0,
      cover: "https://covers.openlibrary.org/b/isbn/9781440630514-L.jpg",
    },
  ]);

  const refreshed = refreshCovers(initial, [
    {
      id: "243774062",
      cover: "https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1762760756i/243774062._SY600_.jpg",
    },
    {
      id: "8117884",
      cover: "https://m.media-amazon.com/images/S/compressed.photo.goodreads.com/books/1559832581i/8117884._SY600_.jpg",
    },
  ]);

  assert.doesNotMatch(refreshed, /book-fallback/);
  assert.doesNotMatch(refreshed, /covers\.openlibrary\.org/);
  assert.match(refreshed, /243774062\._SY600_\.jpg/);
  assert.match(refreshed, /8117884\._SY600_\.jpg/);
  assert.match(refreshed, /<\/span>Dungeon Crawler Carl<\/a>/);
  assert.match(refreshed, /<\/span>Children of Dune<\/a>/);
});
