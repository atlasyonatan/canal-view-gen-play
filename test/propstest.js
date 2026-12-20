// Generator properties: sections written by the engine, checked against the notebook's real parser.
const CV = require('../src/engine.js'), h = require('./harness')(), run = h.run, ok = h.ok;
const J = JSON.stringify;
const SETS = {
  c10: { rows: 10, cols: 10, seed: 208, maxDepth: 1, minDepth: 1, interestBias: 0.7, fill: [0.5, 0.6], avoidSaturated: true, minOpen: 0.7 },
  d12: { rows: 12, cols: 12, seed: 131, maxDepth: 1, minDepth: 1, interestBias: 0.3, fill: [0.45, 0.55], avoidSaturated: true, minOpen: 0.6 },
  b8: { rows: 8, cols: 8, seed: 171, maxDepth: 2, minDepth: 1, interestBias: 0.8, fill: [0.5, 0.6], avoidSaturated: true, minOpen: 0.5 },
  any6: { rows: 6, cols: 6, seed: 9, maxDepth: null, minDepth: 0, interestBias: 0, fill: [0.38, 0.52], avoidSaturated: false, minOpen: 0 },
  q8: { rows: 8, cols: 8, seed: 71, maxDepth: 2, minDepth: 1, interestBias: 0.8, fill: [0.5, 0.6], avoidSaturated: true, minOpen: 0.5, questionClues: true },
};
const gen = s => { const g = CV.makeGenerator(s); let r; do { r = g.step(); } while (r.status === 'retry'); return r; };
const parse = t => run('(()=>{const p=parse(' + J(t) + ');return JSON.stringify({rows:p.rows,cols:p.cols,cells:p.cells,props:p.props})})()');
const R = {}; for (const k in SETS) R[k] = gen(SETS[k]);

// ---- golden text (seed 208 recipe, all sections)
const GOLDEN = ` 4  .  .  .  .  0  .  .  .  1
 .  .  .  1  .  .  .  4  .  .
 .  .  .  .  .  .  .  .  . 12
 .  .  .  4  .  .  .  .  .  .
 .  7  .  .  .  .  .  .  8  .
 5  .  .  .  .  . 10  .  .  .
 .  .  5  .  7  .  .  .  .  .
 .  .  .  .  .  .  8  .  .  .
 .  .  .  .  .  .  .  6  .  .
 0  .  7  .  .  .  .  .  .  .

[name]
10x10-glacier-cypress-banjo

[source]
generator: canal-view 2

[spoiler:generator-params]
rows: 10
cols: 10
seed: 208
max_depth: 1
min_depth: 1
interest_bias: 0.7
fill_min: 0.5
fill_max: 0.6
avoid_saturated: true
min_open: 0.7
loops: 0.15
snake: 0.6

[spoiler:generator-report]
clues: 17 of 100
guess depth: 1
clue values: 0 0 1 1 4 4 4 5 5 6 7 7 7 8 8 10 12
big clues (4 or more): 13
ones: 2
twos and threes: 0
clues on the edge: 7
giveaway clues: 0
open after plain deduction: 73%
attempts: 1`;
ok('full text for the seed-208 recipe matches the golden text', CV.withProperties(R.c10) === GOLDEN);
ok('the board part is the plain board, unchanged', CV.withProperties(R.c10).startsWith(R.c10.text + '\n\n[name]\n'));

// ---- options
const keys = (r, o) => (CV.propertySections(r, o).match(/^\[[^\]]+\]$/gm) || []).join(' ');
ok('default: name, source, both spoiler sections', keys(R.c10) === '[name] [source] [spoiler:generator-params] [spoiler:generator-report]');
ok('source off', keys(R.c10, { source: false }) === '[name] [spoiler:generator-params] [spoiler:generator-report]');
ok('settings off', keys(R.c10, { params: false }) === '[name] [source] [spoiler:generator-report]');
ok('report off', keys(R.c10, { report: false }) === '[name] [source] [spoiler:generator-params]');
ok('everything off still has the name', keys(R.c10, { source: false, params: false, report: false }) === '[name]');
ok('no [description] is ever written (the generator has no human text)', !/\[description\]/.test(CV.withProperties(R.c10)));
ok('engine version in [source] follows ENGINE_VERSION', CV.withProperties(R.c10).includes('generator: canal-view ' + CV.ENGINE_VERSION));

// ---- the notebook's real parser reads what the generator wrote
for (const k in SETS) {
  const r = R[k], text = CV.withProperties(r), p = JSON.parse(parse(text));
  const cells = Array(r.rows * r.cols).fill(null); for (const [i, v] of r.clues) cells[i] = v; for (const i of r.unknown) cells[i] = '?';
  ok(`${k}: notebook parses board size and every clue (and every ?)`, p.rows === r.rows && p.cols === r.cols && J(p.cells) === J(cells));
  ok(`${k}: sections and spoiler marks are read as intended`, J(p.props.map(x => (x.spoiler ? '!' : '') + x.key)) === J(['name', 'source', '!generator-params', '!generator-report']));
  ok(`${k}: name property is the generated name`, p.props[0].text === r.name);
  ok(`${k}: with every option off the notebook sees only the name`, JSON.parse(parse(CV.withProperties(r, { source: false, params: false, report: false }))).props.length === 1);

  // the settings written under [spoiler:generator-params] are enough to regenerate the identical puzzle and name
  const kv = {}; for (const line of p.props[2].text.split('\n')) { const i = line.indexOf(': '); kv[line.slice(0, i)] = line.slice(i + 2); }
  const S = { rows: +kv.rows, cols: +kv.cols, seed: +kv.seed, maxDepth: kv.max_depth === 'any' ? null : +kv.max_depth, minDepth: +kv.min_depth,
    interestBias: +kv.interest_bias, fill: [+kv.fill_min, +kv.fill_max], avoidSaturated: kv.avoid_saturated === 'true', minOpen: +kv.min_open, loopProb: +kv.loops, snake: +kv.snake,
    questionClues: kv.question_clues === 'true' };     // absent = off
  const again = gen(S);
  ok(`${k}: reloading the written settings regenerates the same puzzle and name`, again.text === r.text && again.name === r.name && again.seed === r.seed);
}
// ---- the report is the user-visible fact sheet
const rep = JSON.parse(parse(CV.withProperties(R.c10))).props[3].text;
ok('report numbers agree with the result object', rep.includes(`clues: ${R.c10.clues.length} of 100`) && rep.includes(`giveaway clues: ${R.c10.saturated}`) && rep.includes(`big clues (4 or more): ${R.c10.profile.big}`));
// ---- ? clues: written only when the setting is on
{
  const on = CV.withProperties(R.q8), off = CV.withProperties(R.c10), p = JSON.parse(parse(on)), repQ = p.props[3].text;
  ok('q8 has ? cells to test with', R.q8.unknown.length >= 1);
  ok('? clues on: the settings carry question_clues: true (last line) and the report counts ? clues', p.props[2].text.endsWith('\nquestion_clues: true') && repQ.includes(`? clues: ${R.q8.unknown.length}`));
  ok('? clues on: the report counts every clue cell, numbers and ?', repQ.includes(`clues: ${R.q8.clues.length + R.q8.unknown.length} of 64`));
  ok('? clues off: neither section mentions them (older puzzles read exactly as before)', !/question_clues|\? clues/.test(off));
  ok('the notebook reads each ? as a ? cell, and the board text shows it', JSON.parse(parse(on)).cells.filter(x => x === '?').length === R.q8.unknown.length && on.split('\n\n[')[0].split(/\s+/).filter(x => x === '?').length === R.q8.unknown.length);
  ok('? clues on: a different name than the same settings with it off', R.q8.name !== gen(Object.assign({}, SETS.q8, { questionClues: false })).name);
}
ok('a long board does not break the format (12x12)', JSON.parse(parse(CV.withProperties(R.d12))).props.length === 4);
h.done('generator properties');
