// Shared helpers for the engine tests: tiny test runner, brute-force enumeration, an INDEPENDENT rule checker.
const assert = require('assert');
const CV = require('../src/engine.js');
const { SH, WH, UNK } = CV;

let fails = 0, passes = 0;
function T(name, fn) {
  try { fn(); passes++; console.log('PASS  ' + name); }
  catch (e) { fails++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 4).join('\n        ')); }
}
function done(label) { console.log(fails ? `\n${fails} FAILED` : `\nall ${label} tests passed (${passes})`); if (fails) process.exitCode = 1; }

const key = s => Array.from(s).join('');
const keys = list => new Set(list.map(key));

// Every valid shaded set (non-empty, connected, no 2x2) of an R x C board, by exhaustive enumeration (R*C <= 24).
const canalCache = new Map();
function allCanals(R, C) {
  const id = R + 'x' + C; if (canalCache.has(id)) return canalCache.get(id);
  const n = R * C, win = [], out = [];
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const i = r * C + c; win.push((1 << i) | (1 << (i + 1)) | (1 << (i + C)) | (1 << (i + C + 1))); }
  let notLeft = 0, notRight = 0;                                    // masks to stop bit shifts wrapping across rows
  for (let i = 0; i < n; i++) { if (i % C !== 0) notLeft |= 1 << i; if (i % C !== C - 1) notRight |= 1 << i; }
  for (let m = 1; m < (1 << n); m++) {
    let bad = false; for (const w of win) if ((m & w) === w) { bad = true; break; }
    if (bad) continue;
    let seen = m & -m;
    for (;;) {
      const grow = (((seen << 1) & notLeft) | ((seen >> 1) & notRight) | (seen << C) | (seen >> C)) & m | seen;
      if (grow === seen) break; seen = grow;
    }
    if (seen === m) { const s = new Uint8Array(n); for (let i = 0; i < n; i++) s[i] = (m >> i) & 1 ? SH : WH; out.push(s); }
  }
  canalCache.set(id, out); return out;
}
// Clue constraints applied by the ENGINE's runTotal (the quantity under test elsewhere is verify below, which is independent)
function bruteSolutions(p) {
  return allCanals(p.rows, p.cols).filter(s => [...p.clues.keys()].every(i => s[i] === WH) &&
    [...p.clues].every(([i, v]) => CV.runTotal(p.rows, p.cols, s, i) === v));
}
function randomPuzzle(R, C, rng, density) {
  const canals = allCanals(R, C), sol = canals[rng.randbelow(canals.length)], clues = new Map();
  for (let i = 0; i < R * C; i++) if (sol[i] === WH && rng.random() < density) clues.set(i, CV.runTotal(R, C, sol, i));
  return [new CV.Puzzle(R, C, clues), sol];
}
function allCluePuzzle(R, C, S) {
  const clues = new Map(); for (let i = 0; i < R * C; i++) if (S[i] === WH) clues.set(i, CV.runTotal(R, C, S, i));
  return new CV.Puzzle(R, C, clues);
}

// Independent rule checker: shaded set non-empty and orthogonally connected, no 2x2, clue cells unshaded,
// every clue equals the total length of the shaded runs leaving it in the four directions.
function verify(p, s) {
  const R = p.rows, C = p.cols, n = R * C;
  if (s.length !== n) return false;
  for (const i of p.clues.keys()) if (s[i] === SH) return false;
  const at = (r, c) => r >= 0 && r < R && c >= 0 && c < C && s[r * C + c] === SH;
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) if (at(r, c) && at(r + 1, c) && at(r, c + 1) && at(r + 1, c + 1)) return false;
  for (const [i, v] of p.clues) {
    let tot = 0; const r0 = Math.floor(i / C), c0 = i % C;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let r = r0 + dr, c = c0 + dc; at(r, c); r += dr, c += dc) tot++;
    if (tot !== v) return false;
  }
  const cells = []; for (let i = 0; i < n; i++) if (s[i] === SH) cells.push(i);
  if (!cells.length) return false;
  const seen = new Set([cells[0]]), stack = [cells[0]];
  while (stack.length) { const i = stack.pop(), r = Math.floor(i / C), c = i % C;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(r + dr, c + dc) && !seen.has((r + dr) * C + c + dc)) { seen.add((r + dr) * C + c + dc); stack.push((r + dr) * C + c + dc); } }
  return seen.size === cells.length;
}

// settings written as `key: value` params (CLI-style keys) -> engine settings
function settingsFromParams(kv) {
  return { rows: +kv.rows, cols: +kv.cols, seed: +kv.seed, maxDepth: kv.max_depth === 'any' || kv.max_depth === null ? null : +kv.max_depth,
    minDepth: +kv.min_depth, interestBias: +kv.interest_bias, fill: [+kv.fill_min, +kv.fill_max], avoidSaturated: kv.avoid_saturated === true || kv.avoid_saturated === 'true',
    minOpen: +kv.min_open, loopProb: +kv.loops, snake: +kv.snake };
}
const profileOf = r => r;

module.exports = { assert, CV, SH, WH, UNK, T, done, key, keys, allCanals, bruteSolutions, randomPuzzle, allCluePuzzle, verify, settingsFromParams };
