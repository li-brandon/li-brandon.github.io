# AGENTS.md

This is a static personal site that GitHub Pages serves from the root of `main`. Read `README.md` for the files, the commands and how to add content.

- Keep it plain HTML, CSS and JavaScript. Do not add a framework, a build step or a dependency.
- Every push to `main` goes live. Run `node --test` and check the page in a browser first, in light and dark and at phone width.
- Every page carries the same `<header class="site">`. Change it in every HTML file at once; only `aria-current` differs.
- Start every link and picture path from the root (`/style.css`), because pages sit at different depths.
- Text and photos must show without JavaScript. Scripts add to a page that already works. The Pokémon binder is the one exception.
- Anything that moves must also work with reduced motion, by skipping the movement.
- The text and background are neutral. Take new shades from `--text` and `--bg` with `color-mix`. Only pictures, logos and icons carry color.
- Link only to pages that a signed-out visitor can open.
- Photos must not hold a GPS location. `node --test` checks JPEG files only, so use JPEG.
