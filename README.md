# li-brandon.github.io

Brandon Li's personal site: one static page, with no build step and no dependencies.

The headline types itself at 175 words per minute, Brandon's best on a 15-second [Monkeytype](https://monkeytype.com/profile/li-brandon) test. Visitors can type the same sentence and compare.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | All the content, and the script that runs the headline |
| `style.css` | Styles, with light and dark colors at the top |
| `typing.js` | Typing speed and matching functions |
| `typing.test.js` | Tests for `typing.js` |
| `familjen-grotesk.woff2` | The typeface, [Familjen Grotesk](https://github.com/Familjen/Familjen-Grotesk), under the SIL Open Font License |

## Run it locally

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. Opening `index.html` as a file does not work, because browsers block module scripts there.

## Run the tests

This needs Node.js 22.7 or later.

```sh
node --test
```

## Deploy

GitHub Pages serves the root of `main`. A push to `main` publishes the site.

## Update the typing record

Change `175` in two places in `index.html`: the `#status` text and the `BEST` constant.
