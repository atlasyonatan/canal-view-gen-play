# Dropped features

The original implementation of Canal View was Python. Its generator was ported to JavaScript (`src/engine.js`) and the Python code was then removed from `main`. Everything the port left behind is listed here, so any of it can be revisited later.

**Where the old code is:** the git tag `python-final`.
```
git show python-final:python/canalview/generator.py      # read one file
git checkout python-final -- python                      # restore the whole tree into the working copy
git ls-tree -r python-final --name-only | grep python/   # list its files
```
Files at the tag: `python/canal_view.py` (entry point), `python/canalview/{rules,reasoning,puzzle,naming,generator,cli}.py`, `python/qlib.py`, `python/test_canal_view.py`.

What was **ported** (and is checked against data recorded from Python, `test/fixtures/golden.json`): the solver (propagation, exact search, guess-depth reasoning, grading), the generator and its knobs `max_depth`, `min_depth`, `interest_bias`, `avoid_saturated`, `min_open`, `fill`, `loops`, `snake`, `seed`, the quality helpers, and puzzle names.

## Not ported

| Feature | What it did | Why it was dropped | Where it lived at `python-final` |
|---|---|---|---|
| **Exact minimum clue count** (`minimum=True`, `--minimum`) | Found the fewest clues that make a given canal unique, using an implicit hitting set: a clue "kills" an alternative canal if its cell is shaded there or it sees a different total; alternatives are found lazily with the exact solver, then a minimum hitting set over the kill-sets is recomputed until no alternative survives. Needed `--max-depth any`, because the fewest clues usually need deep guessing. | Not used by any recipe that played well; minimal clue sets need deep guesses, which the reviews rejected. | `generator.py`: `minimum_clue_set`, `min_hitting_set`. Tests: `TestMinimumClues` (3), including an exhaustive subset search as ground truth (`brute_min_size`). |
| **Relaxed uniqueness** (`max_solutions`, `max_diff`, `ambiguity_window`; `--max-solutions`, `--max-diff`, `--ambiguity-window`) | Tolerated puzzles with several solutions that differ in only a few cells all inside one small window ("one local fork"). Depth-limited logic had to reduce the puzzle to exactly that ambiguity. Born from a real 12x12 puzzle with 3 solutions (kept as `test/fixtures/hempuli-12x12.txt`, still used as a solver calibration test). | Reviews call puzzles with extra solutions bad; a solution-count meta rule rarely matters. | `reasoning.py`: `solves(max_depth, max_solutions, max_diff, window)`, `grade(..., allow_unknown)`; `rules.py`: `ambiguous_cells`, `fits_window`, `ambiguity_box`; `generator.py`: the relaxed branch of `generate`. Tests: `TestRelaxedUniqueness` (11). The JS `Puzzle.grade(maxDepth, allowUnknown)` still accepts `allowUnknown`, but nothing uses it. |
| **`max_spots`** ("clever spot" knob, `--max-spots`) | At the hardest logical step at most N (cell, assumption) probes may succeed: small N means the clever guess is rare and hard to find. Implied `min_depth >= 1`. | Not used by liked recipes. | `generator.py` (`generate`), `reasoning.py` (`Grade.hardest_spots`). Test: `test_max_spots_knob`. |
| **Yield filter** (`min_mean_yield`, `--min-yield`) | Required that on average each refuting guess settles at least Y cells immediately. Implied `min_depth >= 1`. | The user rejected filtering on yield: "fun puzzles fight back". (The JS grader still computes `meanYield`, for reporting only.) | `generator.py`, `reasoning.py` (`Grade.mean_yield`). |
| **z3 export** (`--constants`, `Puzzle.to_z3_constants`) | Printed the clues as a `WIDTH, HEIGHT = ...` / `CONSTANTS = {(x, y): n}` block for an external z3 solver script (`canal_view_z3/solve.py`, not part of this repo) so puzzles could be cross-checked by a second solver. | Nothing in this repo uses it; the exact solver and the independent rule checker cover the same ground. | `puzzle.py`: `to_z3_constants`. Test: `test_z3_constants_export`. |
| **`solve` command** (`solve --limit N`, `solve --grade D`) | Read a puzzle from stdin, count its solutions up to N, and report the logical difficulty (guess depth needed up to D, probe steps, cells undecided by logic). | The JS CLI (`cli/cv.js`) has `generate` only. A `solve` can be added on top of `Puzzle.parse`, `solutions` and `grade`, which all exist in the engine. | `cli.py` (`solve` subparser). |
| **`?` clue analysis** (`qlib.py`) | `QPuzzle`: a puzzle class where `?` cells are unshaded but carry no count (roadblocks). Analysis only; the generator never produced `?` clues. | Parked until `?` clues reach the generator (idea: a clue ladder number, then `?`, then no clue). The notebook already supports `?` cells. | `python/qlib.py`. To revive: `initial_state` marks `?` cells unshaded, the parser accepts `?`, the checker also requires every `?` cell to be unshaded. |

## Python tests that were not ported
The Python suite had 44 tests. 28 node tests replace it (`test/enginetest.js`), plus golden tests (`test/goldentest.js`), property tests (`test/propstest.js`) and the page tests.

| Python test class | Result |
|---|---|
| `TestRules`, `TestSolverVsBruteForce`, `TestPropagationSound` (7 tests) | ported unchanged in intent: exhaustive enumeration of every canal on boards up to 4x5, the independent rule checker, solver vs brute force, soundness of propagation and reasoning, monotone depth |
| `TestHempuliReferencePuzzle` (3) | the 3 solutions and their differences ported; the two relaxed-uniqueness checks merged into one test about the local fork and what depth 2 can settle |
| `TestInterestBias`, `TestQualityFilters`, `TestInvisibleCellRegression` (7) | ported; the regression test injects the bad canal through the `deps.randomCanal` hook instead of Python's `mock.patch` |
| `TestGenerator` (6) | 4 ported (small boards vs brute force, generic sizes with minimality, random canals valid, text round trip); `test_max_spots_knob` and `test_z3_constants_export` went with their features |
| `TestNaming` (7) | 6 ported (word list, format and determinism, every setting changes the name, name and seed reported, explicit defaults share a name, drawn seed reproduces); the CLI/JSON test is now `test/clitest.js` (`--json` carries name and seed, a drawn seed is reported and reproduces) |
| `TestMinimumClues` (3), `TestRelaxedUniqueness` (11) | not ported: they test dropped features |

New in the JS suite: give-up behaviour, refusal of impossible settings (min depth above max depth, tiny boards), ragged board text, and the golden tests. The golden fixture (31 complete puzzles, CPython random streams, SHA-256 vectors, names) was recorded from the Python implementation with `test/fixtures/make_golden.py`; see that file for how to regenerate it.
