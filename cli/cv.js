#!/usr/bin/env node
// Canal View command line. Usage: node cli/cv.js generate [flags]   (node cli/cv.js --help)
// stdout: the puzzle (board + property sections, ready for the notebook's Import) or, with --json, one JSON line.
// stderr: meta info (name, seed, profile, stats) and, with --solution, the solution board.
// Exit codes: 0 ok, 1 no puzzle met the settings, 2 bad usage or settings.
'use strict';
const CV = require('../src/engine.js');

const USAGE = `usage: node cli/cv.js generate [flags]

size and seed
  --rows N  --cols N          board size, at least 3 (default 8 x 8)
  --seed N                    whole number; same seed + flags = same puzzle and name (default: random, reported on stderr)
guess depth
  --max-depth N|any           most nested guesses logic may need; "any" = just unique (default 1)
  --min-depth N               require at least this many (default 0)
quality (numbers from 0 to 1)
  --interest-bias B           keep 1s, big numbers and edge clues (default 0)
  --avoid-saturated           reject a puzzle with a clue whose number alone settles all its cells
  --min-open F                least share of free cells still undecided after plain deduction (default 0)
  --question-clues            clue ladder number -> ? -> none: a clue that cannot go may keep only a ? (an unshaded cell with a hidden number)
canal shape (numbers from 0 to 1)
  --fill-min F  --fill-max F  canal size as a share of the board (default 0.38 and 0.52)
  --loops P  --snake P        canal knobs (default 0.15 and 0.6)
output
  --json                      one JSON line {rows, cols, clues:[[r,c,v]..], name, seed} on stdout instead of the board
                              (plus unknown:[[r,c]..] when the puzzle has ? clues)
  --solution                  also print the solution board on stderr
  --no-source --no-params --no-report
                              leave out the [source], [spoiler:generator-params] or [spoiler:generator-report] section
                              (the [name] section is always written; the flags do not apply to --json)
  -h, --help                  this text
`;

class UsageError extends Error {}
const fail = msg => { throw new UsageError(msg); };

// flag name -> [kind, key]; kinds: int, float, depth (int or "any"), bool
const FLAGS = {
  'rows': ['int', 'rows'], 'cols': ['int', 'cols'], 'seed': ['int', 'seed'],
  'max-depth': ['depth', 'maxDepth'], 'min-depth': ['int', 'minDepth'],
  'interest-bias': ['float', 'interestBias'], 'min-open': ['float', 'minOpen'],
  'fill-min': ['float', 'fillMin'], 'fill-max': ['float', 'fillMax'],
  'loops': ['float', 'loopProb'], 'snake': ['float', 'snake'],
  'avoid-saturated': ['bool', 'avoidSaturated'], 'question-clues': ['bool', 'questionClues'], 'solution': ['bool', 'solution'], 'json': ['bool', 'json'],
  'no-source': ['bool', 'noSource'], 'no-params': ['bool', 'noParams'], 'no-report': ['bool', 'noReport'],
};

function parseInteger(flag, text) {
  if (!/^\d+$/.test(text)) fail(`--${flag} must be a whole number, got "${text}"`);
  const v = Number(text);
  if (!Number.isSafeInteger(v)) fail(`--${flag} is too large: "${text}"`);
  return v;
}
function parseFloatArg(flag, text) {
  const v = text.trim() === '' ? NaN : Number(text);
  if (!Number.isFinite(v)) fail(`--${flag} must be a number, got "${text}"`);
  if (v < 0 || v > 1) fail(`--${flag} must be from 0 to 1, got "${text}"`);
  return v;
}

// argv (after the command word) -> settings for the engine plus output options
function parseGenerateArgs(args) {
  const o = { rows: 8, cols: 8, seed: null, maxDepth: 1, minDepth: 0, interestBias: 0, fillMin: 0.38, fillMax: 0.52,
              avoidSaturated: false, questionClues: false, minOpen: 0, loopProb: 0.15, snake: 0.6, solution: false, json: false,
              noSource: false, noParams: false, noReport: false };
  for (let i = 0; i < args.length; i++) {
    let a = args[i], inline = null;
    if (!a.startsWith('--')) fail(`unexpected argument "${a}"`);
    const eq = a.indexOf('=');
    if (eq > 0) { inline = a.slice(eq + 1); a = a.slice(0, eq); }
    const flag = a.slice(2), spec = FLAGS[flag];
    if (!spec) fail(`unknown flag --${flag}`);
    const [kind, key] = spec;
    if (kind === 'bool') {
      if (inline !== null) fail(`--${flag} does not take a value`);
      o[key] = true; continue;
    }
    let text = inline;
    if (text === null) { if (i + 1 >= args.length) fail(`--${flag} needs a value`); text = args[++i]; }
    if (kind === 'int') o[key] = parseInteger(flag, text);
    else if (kind === 'float') o[key] = parseFloatArg(flag, text);
    else o[key] = text === 'any' ? null : parseInteger(flag, text);                     // depth
  }
  if (o.rows < 3 || o.cols < 3) fail('board is too small: rows and cols must be at least 3');
  if (o.fillMin > o.fillMax) fail('--fill-min is larger than --fill-max');
  if (o.maxDepth !== null && o.minDepth > o.maxDepth) fail('--min-depth is larger than --max-depth');
  return o;
}

function stats(r) {
  const p = r.profile, g = r.grade;
  return [
    `name: ${r.name}   seed: ${r.seed}`,
    `clue values: ${p.values.join(' ')}   big (4+): ${p.big}   ones: ${p.ones}   twos and threes: ${p.small}   on the edge: ${p.edge}`,
    `clues: ${r.clues.length + r.unknown.length}/${r.rows * r.cols}`
      + (r.settings.questionClues ? `   ? clues: ${r.unknown.length}` : '') + `   guess depth: ${g.solved ? g.depth : g.depth + '+ (logic alone does not finish)'}`
      + `   open after plain deduction: ${Math.round(r.openShare * 100)}%   giveaway clues: ${r.saturated}   attempts: ${r.attempts}`,
  ].join('\n');
}

function generate(args, io) {
  const o = parseGenerateArgs(args);
  let gen;
  try {
    gen = CV.makeGenerator({ rows: o.rows, cols: o.cols, seed: o.seed, maxDepth: o.maxDepth, minDepth: o.minDepth,
      interestBias: o.interestBias, fill: [o.fillMin, o.fillMax], avoidSaturated: o.avoidSaturated, minOpen: o.minOpen,
      loopProb: o.loopProb, snake: o.snake, questionClues: o.questionClues });
  } catch (e) { fail(e.message); }                                                       // the engine refuses impossible settings
  let r;
  for (;;) {
    r = gen.step();
    if (r.status === 'ok') break;
    if (r.status === 'giveup') {
      io.err(`no puzzle met the settings in ${r.attempts} attempts (name ${gen.name}, seed ${gen.seed}); try another seed or relax a filter`);
      return 1;
    }
  }
  if (o.json) {
    const clues = r.clues.slice().sort((a, b) => a[0] - b[0]).map(([i, v]) => [Math.floor(i / r.cols), i % r.cols, v]);
    const out = { rows: r.rows, cols: r.cols, clues, name: r.name, seed: r.seed };
    if (r.unknown.length) out.unknown = r.unknown.map(i => [Math.floor(i / r.cols), i % r.cols]);      // the notebook reads these as ? cells
    io.out(JSON.stringify(out));
  } else {
    io.out(CV.withProperties(r, { source: !o.noSource, params: !o.noParams, report: !o.noReport }));
  }
  io.err(stats(r));
  if (o.solution) io.err('\nsolution:\n' + r.solutionText);
  return 0;
}

function main(argv, io) {
  const cmd = argv[0];
  if (cmd === undefined || cmd === '-h' || cmd === '--help') {
    (cmd === undefined ? io.err : io.out)(USAGE.replace(/\n$/, ''));
    return cmd === undefined ? 2 : 0;
  }
  try {
    if (cmd !== 'generate') fail(`unknown command "${cmd}" (only "generate" exists)`);
    const rest = argv.slice(1);
    if (rest.includes('-h') || rest.includes('--help')) { io.out(USAGE.replace(/\n$/, '')); return 0; }
    return generate(rest, io);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    io.err(`cv: ${e.message}\n(node cli/cv.js --help lists the flags)`);
    return 2;
  }
}

if (require.main === module) {
  // process.exitCode (not process.exit) so output piped to a file or another program is flushed
  process.exitCode = main(process.argv.slice(2), { out: s => process.stdout.write(s + '\n'), err: s => process.stderr.write(s + '\n') });
}
module.exports = { main, parseGenerateArgs };
