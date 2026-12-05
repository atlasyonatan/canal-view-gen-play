# Disclaimer
Made with [claude.ai](https://claude.ai).

# Canal View
A generator of Canal View puzzles and a notebook to solve them. Both are single HTML files that work offline, on a phone or a computer, with no installation.

**Canal View rules.** Shade empty cells so that the shaded cells form one orthogonally connected group, no clue cell is shaded, no 2x2 block is fully shaded, and each clue's number equals the total length of the shaded runs leaving it in the four directions (a run stops at an unshaded cell, another clue or the edge). A `?` clue is an unshaded cell with a hidden number.

## Use it
Open `dist/canal_view_generator.html` to generate a puzzle (same seed + settings = same puzzle and same name), copy it, then open `dist/canal_view_notebook.html` and use *Import board* to solve it.

## Layout
| Path | What |
|---|---|
| `src/` | sources: `engine.js` (generator and solver), `notebook.html`, `generator.template.html` |
| `dist/` | the built standalone pages (committed, so the files can be used as they are) |
| `tools/build.js` | builds `dist/` from `src/` (`npm run build`) |
| `test/` | node tests; `npm install` once for jsdom, then `npm test` |
| `python/` | the original Python implementation, kept until the port is finished (tag `python-final` marks its last state) |
| `NOTES.md` | project notes: design decisions, what the author found fun, open ideas |

## Status
Hobby project, work in progress. See `NOTES.md`.

## License
[PolyForm Noncommercial 1.0.0](LICENSE): you may use, copy and modify this for any noncommercial purpose (hobby, study, education, charity and so on). Commercial use needs the author's separate permission.
