# Disclaimer
Made with [claude.ai](https://claude.ai).

# Canal View
A generator of Canal View puzzles and a notebook to solve them. Both, and the rules page, are single HTML files that work offline, on a phone or a computer, with no installation.

<details>
<summary><b>Canal View rules</b></summary>

Shade some empty cells to make a canal. Numbered cells are never shaded.

**1. What numbers see**<br>
A number counts the shaded cells it can see: up, down, left and right, added together.<br>
The view stops at a cell that isn’t shaded, at another number, or at the edge.

**2. Connected**<br>
All shaded cells must connect to each other.<br>
Cells connect through their sides. Touching only at a corner doesn’t count.

**3. No pools**<br>
Never shade all four cells of a 2×2 area.<br>
Three out of four is fine.

**?** is a number with a hidden value: never shaded, nothing to count, but it still stops the view.

</details>

[Rules with example boards](https://atlasyonatan.github.io/canal-view-gen-play/canal_view_rules.html)

## Use it
**Online:** <https://atlasyonatan.github.io/canal-view-gen-play/> (GitHub Pages; CI publishes it from `main` after the tests pass, so the hosted pages are always the tested ones).

**Locally:** Build the standalone pages once with `npm run build` (needs Node; they land in `build/`). Open `build/canal_view_generator.html` to generate a puzzle (same seed + settings = same puzzle and same name) and press *Play*, which opens it in `build/canal_view_notebook.html` (keep the files in the same folder). You can also copy the puzzle and use *Import board* in the notebook. Copy the `.html` files anywhere to use them without the repo.

The generator also runs from the command line: `node cli/cv.js generate --rows 10 --cols 10 --seed 208 --max-depth 1 --min-depth 1 --interest-bias 0.7 --fill-min 0.5 --fill-max 0.6 --avoid-saturated --min-open 0.7 > puzzle.txt` (the puzzle goes to stdout, meta info to stderr).

## Layout
| Path | What |
|---|---|
| `src/` | sources: `engine.js` (generator and solver), `notebook.html`, `generator.template.html`, `rules.html`, `nav.html` (the top bar, pasted into every page), `shared.css` (pasted into the notebook and rules page at build time) |
| `cli/` | `cv.js`: command line generator, `node cli/cv.js generate --help` |
| `.github/workflows/` | `pages.yml`: tests, then publishes `build/` to GitHub Pages |
| `build/` | the built site: the three standalone pages plus `index.html`; gitignored, made by `npm run build` (the tests run on them, CI publishes it) |
| `tools/build.js` | builds `build/` from `src/` (`npm run build`) |
| `test/` | node tests; `npm install` once for jsdom, then `npm test` |
| `docs/` | dropped features |
| `NOTES.md` | project notes: design decisions, what the author found fun, open ideas |

## Credits
`test/fixtures/hempuli-12x12.txt` is a 12x12 puzzle by Hempuli, and `test/fixtures/log-12x12-long-session.json` is a solving log played on it. They are included only as test fixtures (the solver is calibrated against this puzzle). The puzzle itself remains Hempuli's work: this repository's license does not cover it. The puzzle source: https://www.hempuli.com/blog/index.php?rule=id&ruleid=516

## Status
Hobby project, work in progress. See `NOTES.md`.

## License
[PolyForm Noncommercial 1.0.0](LICENSE): you may use, copy and modify this for any noncommercial purpose (hobby, study, education, charity and so on). Commercial use needs the author's separate permission.
