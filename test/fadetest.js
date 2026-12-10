// Satisfied numbers fade, and follow guess worlds, undo and redo.
const h = require('./harness')();
h.run(`load('2 . . .\\n. . ? .')`);
const faded = () => { h.run('draw()'); return h.els['#grid'].innerHTML.includes('clue done'); };
const mark = (c, v) => h.run(`apply({type:'mark',c:${c},v:${v}});commit(true)`);
mark(1, 1); mark(2, 1); mark(4, 2);
h.ok('right count with an open end stays solid', !faded());
h.run(`apply({type:'guess',c:3,v:2});commit(true)`);
h.ok('a dot placed as a guess closes the view and fades it', faded());
h.run('go(-1)'); h.ok('undo brings it back', !faded());
h.run('go(1)'); h.ok('redo fades it again', faded());
h.run(`apply({type:'abandon'});commit(true)`); h.ok('abandoning the guess brings it back', !faded());
h.run(`apply({type:'guess',c:3,v:1});commit(true)`); h.ok('too many stays solid', !faded());
h.run(`apply({type:'contradiction'});commit(true)`); h.ok('closing it flips to a dot and fades', faded());
h.ok('? never fades', !h.run('satisfied(6)'));
h.done('fade');
