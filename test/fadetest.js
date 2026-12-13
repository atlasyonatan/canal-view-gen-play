// Satisfied numbers fade (unmarked cells count as unshaded), and follow guess worlds, undo and redo.
const h = require('./harness')();
const faded = () => { h.run('draw()'); return h.els['#grid'].innerHTML.includes('clue done'); };
const mark = (c, v) => h.run(`apply({type:'mark',c:${c},v:${v}});commit(true)`);

h.run(`load('2 . . .\\n. . ? .')`);
h.ok('nothing marked, count 0 of 2: solid', !faded());
mark(1, 1);
h.ok('too few: solid', !faded());
mark(2, 1);
h.ok('right count, the next cell unmarked: fades', faded());
mark(4, 2);
h.ok('a dot elsewhere changes nothing', faded());
mark(3, 1);
h.ok('too many: solid', !faded());
h.run('go(-1)'); h.ok('undo brings the fade back', faded());
h.run('go(1)'); h.ok('redo takes it away again', !faded());
h.run('go(-1)');

// guess worlds
h.run(`apply({type:'guess',c:3,v:1});commit(true)`); h.ok('a shaded guess mark counts: too many, solid', !faded());
h.run('go(-1)'); h.ok('undo of the guess fades it again', faded());
h.run('go(1)'); h.ok('redo of the guess makes it solid', !faded());
h.run(`apply({type:'contradiction'});commit(true)`); h.ok('closing the guess flips to a dot: fades', faded());
h.run(`apply({type:'guess',c:3,v:1});commit(true)`);
h.run(`apply({type:'abandon'});commit(true)`); h.ok('abandoning the guess brings the fade back', faded());

h.ok('? never fades', !h.run('satisfied(6)'));

// an unmarked cell ends the view: a shaded cell beyond it is not seen
h.run(`load('1 . . .\\n. . . .')`);
mark(1, 1); mark(3, 1);
h.ok('shaded cell behind an unmarked one is not counted', faded());
mark(2, 1);
h.ok('filling the gap joins the runs: 3 seen, solid', !faded());

// a 0 with nothing shaded around it is satisfied from the start
h.run(`load('0 . .\\n. . .')`);
h.ok('0 with nothing shaded fades', faded());
mark(1, 1);
h.ok('0 with a shaded neighbour is solid', !faded());
h.done('fade');
