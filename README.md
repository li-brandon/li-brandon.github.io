# li-brandon.github.io

Brandon Li's personal site. It is plain HTML, CSS and JavaScript, with no build step and no dependencies.

## Pages

| Page | File | What it holds |
| --- | --- | --- |
| Home | `index.html` | Photo, introduction, work, education, projects and the latest cover from a few hobbies |
| Hobbies | `hobbies/index.html` | A count and a few covers for each hobby |
| Stats | `stats/index.html` | AI usage and typing stats |
| About | `about/index.html` | Sends the old address to Home |
| Blog | `blog/index.html` | The list of posts. Each post is a folder next to it |
| Travel | `travel/index.html` | Trips, each with notes and photos |
| Restaurants | `restaurants/index.html` | Reviews, grouped by city |
| Movies | `movies/index.html` | Films and watchlist from Letterboxd, updated every day |
| Anime | `anime/index.html` | Anime from MyAnimeList, updated every day |
| Books | `books/index.html` | Books Brandon is reading, has read, and wants to read, from Goodreads |
| Games | `games/index.html` | Nintendo Switch and Switch 2 games from Deku Deals |
| K-dramas | `kdramas/index.html` | K-dramas Brandon has watched, with details from TVmaze |
| Webtoons | `webtoons/index.html` | Webtoons Brandon is reading, with a status from AniList that updates every day |
| Pokémon | `pokemon/index.html` | A binder of cards, read from `pokemon/cards.json` |

Blog and Restaurants hold only sample content, so nothing links to them yet. When one has a real entry, remove its samples and link to it: Blog in the header of every page, Restaurants in `hobbies/index.html`, next to Travel, below the list that the script fills.

Shared files:

| File | Purpose |
| --- | --- |
| `style.css` | Styles for every page, with the light and dark colors at the top |
| `site.js` | The light and dark button, and GoatCounter tracking |
| `home.js`, `typing.js` | The sentence on the home page that types itself |
| `visitors.js` | Loads the unique visitor count from GoatCounter into the home page footer |
| `monkeytype.js` | Mode tabs, personal best details, pace preview and live refresh for the Monkeytype widget |
| `lightbox.js` | Opens a photo over the page, on Travel and Restaurants |
| `pokemon/binder.js`, `pokemon/binder.css` | The binder and the opened card |
| `filter.js` | The buttons that show one year of films, or titles with one status |
| `movies.js` | Switches between Watched and Watchlist on Movies |
| `images/` | The photo of Brandon, logos, icons and sample pictures |
| `og.png` | The preview image shown when someone shares a link |

## Run it locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. Start the server in this folder, because every link on the site starts from the root (`/style.css`).

## Run the tests

This needs Node.js 22.7 or later.

```sh
node --test
```

The tests check that every page has the same header, that every link and picture points at a file, that every card has its details, that films from Letterboxd webtoons from AniList, anime from MyAnimeList, and K-dramas from TVmaze are handled correctly, and that no photo holds a GPS location.

## Change the styles or scripts

After you change a `.css` or `.js` file, run this and commit the pages it updates:

```sh
node scripts/stamp-styles.mjs
```

It puts a hash of the file in every link to it (`/style.css?v=…`). GitHub Pages lets browsers keep a file for 10 minutes, so without a new address a visitor can get a new page with old styles or scripts. `node --test` fails if you forget.

## Deploy

GitHub Pages serves the root of `main`. A push to `main` publishes the site.

## Add content

Each page has a comment that marks where new content goes.

### Hobby covers

The covers on Home and Hobbies come from the pages of each hobby. After you change one of those lists, run this and commit the pages it updates:

```sh
node scripts/update-covers.mjs
```

The daily workflows run it for you. `node --test` fails if you forget.

### A blog post

1. Copy the `blog/sample-post` folder and rename it. The folder name becomes the address, such as `/blog/my-post/`.
2. Change the title, the date, the text and the addresses in its `<head>`.
3. Add a line for it to the list in `blog/index.html`, newest first.

### A trip

1. Make a folder for its photos, such as `travel/kyoto-2027/`.
2. Copy an `<article>` in `travel/index.html` and change its name, dates and notes.
3. Point each photo's `href` and `src` at a file in the folder, and describe the photo in `alt`. The description also shows under the opened photo.
4. Update the number of trips on the Travel line in `hobbies/index.html`.

### A restaurant review

1. Copy an `<article>` in `restaurants/index.html` into the right city, best first.
2. Set the rating in both places on its `rating` line. Half stars work, such as `3.5`.
3. Put photos in a folder such as `restaurants/name-of-place/`. A review can have no photos.

For a new city, copy a whole `<section>`, give it a new `id`, and add a link to it in the list under the page's title.

### Photos

Export photos as JPEG, about 1600 pixels on the long side, **without location details**. In the Photos app on a Mac, choose File, Export, and untick "Location Information". `node --test` fails if a JPEG still holds a GPS location.

### A book

Export your library from [Goodreads](https://www.goodreads.com/review/import) (**My Books** → **Import and export** → **Export Library**), then run:

```sh
node scripts/update-books.mjs path/to/goodreads_library_export.csv
```

This updates `books/index.html` with your Reading, Read, and Want to read shelves, deduplicating multiple editions and fetching book covers from Goodreads, Apple Books, and Open Library. Run it with no arguments to refresh missing or Open Library covers already on `books/index.html`.

### A movie

Log it or add it to your watchlist on [Letterboxd](https://letterboxd.com/bli0706/). The `Movies` workflow in `.github/workflows/movies.yml` copies new watched entries and your current watchlist into `movies/index.html` once a day. To update sooner, run the workflow from the Actions tab, or run this and push the change:

```sh
node scripts/update-movies.mjs
```

Letterboxd shares only the newest entries, so the page keeps the older ones it already has. To remove one of those, delete its `<li>`. Reviews marked as spoilers show without their text.

### An anime

Add it to [MyAnimeList](https://myanimelist.net/animelist/librandon0706). The `Anime` workflow in `.github/workflows/anime.yml` copies the list into `anime/index.html` once a day, without anything marked "Plan to Watch". Scores out of 10 become stars out of 5. To update sooner, run the workflow from the Actions tab, or run this and push the change:

```sh
node scripts/update-anime.mjs
```

### Games

Export your collection as JSON from Deku Deals and pass the file to the script:

```sh
node scripts/update-games.mjs path/to/collection.json
```

Run it with no arguments to refresh cover art from Deku Deals for the games already on `games/index.html`.

### A K-drama

Look up its [TVmaze](https://www.tvmaze.com) ID by name, then add it with a status of `watching`, `finished` or `dropped`:

```sh
node scripts/update-kdramas.mjs "goblin"
node scripts/update-kdramas.mjs 16150 finished
```

You can add a rating up to 5 stars, in quarters, or 0 for none, and then a title of your own:

```sh
node scripts/update-kdramas.mjs 16150 finished 4.5 "Goblin"
```

Run it again with the same ID to change the status, rating or title. To remove one, delete its `<li>`. The `K-dramas` workflow in `.github/workflows/kdramas.yml` refreshes the posters once a day.

### A webtoon

Look up its [AniList](https://anilist.co) ID by name, then add it to the top of the page:

```sh
node scripts/update-webtoons.mjs "nano machine"
node scripts/update-webtoons.mjs 120980
```

To show a different title from AniList's, put it after the ID: `node scripts/update-webtoons.mjs 120980 "Nano Machine"`.

To rate one from 0.5 to 5 stars, use its ID. A rating of 0 takes the stars away:

```sh
node scripts/update-webtoons.mjs rate 120980 4.5
```

To remove a webtoon, delete its `<li>`. The `Webtoons` workflow in `.github/workflows/webtoons.yml` refreshes every status and cover once a day. To do that sooner, run the script with nothing after it.

### A Pokémon card

Look up the card's ID by name, then add it:

```sh
node scripts/add-card.mjs spinarak
node scripts/add-card.mjs me06-058
```

This adds the card to the end of `pokemon/cards.json`, with its set, number, rarity, artist and pictures from [TCGdex](https://tcgdex.dev). The binder shows the cards in the file's order, nine to a page.

You can also edit `pokemon/cards.json` by hand:

- Add `"note"` to a card to show a line of your own when the card is open.
- Set `"image"` yourself when TCGdex has no picture of a card. It can be a file in this repository, such as `/pokemon/my-card.jpg`.

## Update the typing stats

The `Monkeytype` workflow in `.github/workflows/monkeytype.yml` refreshes the typing widget in `stats/index.html` and the best speed in `index.html` from [Monkeytype](https://monkeytype.com/profile/li-brandon) once a day. To update sooner, run the workflow from the Actions tab, or run this and push the change:

```sh
node scripts/update-monkeytype.mjs
```

## Update the AI usage

The `Tokscale` workflow in `.github/workflows/tokscale.yml` refreshes the AI usage widget in `stats/index.html` from [Tokscale](https://tokscale.ai/u/li-brandon) once a day. Tokscale only knows what you have submitted to it, so the widget's "Updated" date is the date of your last submission. To update sooner, run the workflow from the Actions tab, or run this and push the change:

```sh
node scripts/update-tokscale.mjs
```

## Credits

The Fidelity and Fidelity Labs logos are trademarks of FMR LLC. The WashU shield is a trademark of Washington University in St. Louis. They are here only to name Brandon's employers and college.

Movie posters load from Letterboxd, webtoon covers from AniList, anime posters from MyAnimeList, and game covers from Deku Deals. K-drama details and posters come from [TVmaze](https://www.tvmaze.com), under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/).

The Pokémon page is unofficial and not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company. Card pictures load from TCGdex and the [Pokémon TCG API](https://pokemontcg.io).
