// Finish counts unmarked cells as unshaded and never asks about them: the check sees only shaded marks,
// a dot and a blank cell give the same verdict, and Finish opens no dialog when cells are unmarked.
const h = require('./harness')();
const BOARD = '. . . . .\\n. 3 . . 1\\n. . . 5 .\\n. . . . .\\n0 . 4 . .';
const CLUES = [6, 9, 13, 20, 22], SOLUTION = [0, 1, 2, 3, 4, 5, 10, 11, 12, 17, 18, 23, 24];
const FREE = [...Array(25).keys()].filter(i => !CLUES.includes(i));
const mark = (c, v) => h.run(`apply({type:'mark',c:${c},v:${v}});commit(true)`);
const finish = (shaded, dotted = []) => {
  for (const k of Object.keys(h.shown)) delete h.shown[k];
  h.run(`load('${BOARD}')`);
  shaded.forEach(c => mark(c, 1)); dotted.forEach(c => mark(c, 2));
  h.run("$('#bFin').onclick()");
  return h.run('ev[ev.length-1]');
};
const clue6 = e => e.check.badClues.find(b => b[0] == 1 && b[1] == 1);

let a = finish(SOLUTION);
h.ok('the solution with no dots at all passes the check', a.type == 'finish' && a.check.ok === true && a.check.unmarked == 7);
h.ok('Finish with unmarked cells opens no dialog and finishes at once', !h.shown['#cf'] && h.run('done') === true);
h.ok('...with the plain finished message', (h.els['#msg'] || {}).textContent === 'Finished. Save to file or copy the log to share it.');

let b = finish(SOLUTION, FREE.filter(c => !SOLUTION.includes(c)));
h.ok('the same board with every other cell dotted gives the same verdict',
  b.check.ok === true && b.check.shaded == a.check.shaded && b.check.groups == a.check.groups && b.check.unmarked == 0);

// the 3 at (1,1) with shaded cells above and below, but an unmarked cell in the way down
let c = finish([1, 11, 21]);
h.ok('an unmarked cell ends a view: the shaded cell behind it is not counted', clue6(c) && clue6(c)[2] == 3 && clue6(c)[3] == 2);
let d = finish([1, 11, 21], [16]);
h.ok('...exactly as an explicit dot does', clue6(d) && clue6(d)[3] == 2);
let e = finish([1, 11, 16]);
h.ok('a run over shaded cells that then meets an unmarked one is counted whole: the 3 is satisfied', clue6(e) === undefined);

let f = finish([]);
h.ok('this board with nothing shaded fails the check because its clues want shaded cells, without a dialog', f.check.ok === false && f.check.groups == 0 && f.check.badClues.length == 4 && !h.shown['#cf']);

// no shaded cell at all is connected (rules page: all shaded cells must connect): the rules alone decide
const finishBoard = board => { h.run(`load('${board}')`); h.run("$('#bFin').onclick()"); return h.run('ev[ev.length-1]'); };
let g = finishBoard('. . .\\n. . .\\n. . .');
h.ok('a board with no clues and nothing shaded is valid', g.check.ok === true && g.check.groups == 0 && g.check.shaded == 0 && g.check.unmarked == 9);
let g0 = finishBoard('. 0 .\\n. . .');
h.ok('...and so is one whose only clue is a 0', g0.check.ok === true && g0.check.groups == 0);

// loading a log: it is finished when the last board event is the finish, whatever notes or Info views follow it
const reload = () => { h.run("restore({puzzle:text,events:JSON.parse(JSON.stringify(ev))})"); return h.run('done'); };
finish(SOLUTION);
h.ok('a saved log that ends with the finish loads as finished', reload() === true);
h.run("log('note',{text:'after'});log('info',{spoilers:false,keys:[]})");
h.ok('...also with a note and an Info view after the finish', reload() === true);
h.run('mark(0,2)');
h.ok('...but not when a mark follows the finish', reload() === false);
h.done('finish');
