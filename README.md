# li-brandon.github.io

Brandon Li's personal site: one static page, with no JavaScript, no build step and no dependencies.

The page has a photo and a short introduction, then work experience and projects. Each entry has a logo or an icon.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | All the content |
| `style.css` | Styles, with light and dark colors at the top |
| `images/` | The photo, the company logos and the project icons |
| `og.png` | The preview image shown when someone shares the link |

## Run it locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000.

## Deploy

GitHub Pages serves the root of `main`. A push to `main` publishes the site.

## Add an entry

Copy an `<li>` in `index.html` and change its text. Put its logo in `images/` as a square SVG, or as a PNG at least 144 pixels wide. The page shows it at 48 pixels with rounded corners.

The Fidelity and Fidelity Labs logos are trademarks of FMR LLC. They are here only to name Brandon's employers.
