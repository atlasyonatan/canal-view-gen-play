// The marking setting: "direct" (left/right click, tap/double-tap) and "cycle" (every click or tap steps
// unmarked -> shaded -> unshaded -> unmarked, right click does nothing). Runs the REAL page script in the stub DOM.
const make = require('./harness');
const BOARD = '. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .';
let storage = {}, h, added, pid = 0, cur = null;
const boot = st => {
  h = make({ storage: st });
  added = [];
  h.els['#grid'].querySelector = () => ({ classList: { add: x => added.push(x), remove() {} } });   // records ripples
  return h;
};
let fails = 0, passes = 0;   // one tally for all the page instances booted below
const run = c => h.run(c), ok = (n, c) => { if (c) passes++; else fails++; console.log((c ? 'PASS' : 'FAIL') + '  ' + n) };
const tgt = c => ({ closest: () => ({ dataset: { c: String(c) }, classList: { add: x => added.push(x), remove() {} } }) });
const dn = (c, x = 10, y = 10) => { cur = { id: ++pid, c }; h.handlers['#grid:pointerdown']({ pointerType: 'touch', pointerId: cur.id, clientX: x, clientY: y, target: tgt(c), preventDefault() {} }) };
const upc = (c, dx = 0) => h.handlers['#grid:pointerup']({ pointerType: 'touch', pointerId: cur.id, clientX: 10 + dx, clientY: 10, target: tgt(c), preventDefault() {} });
const tap = (c, dx = 0) => { dn(c); upc(c, dx) };
const click = (c, button = 0) => { h.advance(1000); h.handlers['#grid:mousedown']({ target: tgt(c), button, preventDefault() {} }) };
const val = c => run(`layers[layers.length-1].m[${c}]`) || null;
const types = () => run('ev.map(e=>e.type).join()');
const fresh = () => { run('load(`' + BOARD + '`)'); run('pending=flagMode=false;pend=null'); added.length = 0; h.advance(1000) };
const btn = () => run("document.querySelector('#bScheme').onclick()");
const text = id => h.els[id].textContent || '';

console.log('--- default and the button');
boot(storage);
ok('the default scheme is direct', run('scheme') === 'direct' && text('#bScheme') === 'Marking: direct');
fresh(); click(15, 0); ok('direct: left click shades', val(15) === 1);
click(16, 2); ok('direct: right click marks unshaded', val(16) === 2);
ok('direct help text has a Marking section: double-tap and the root rule', text('#mName') === 'Marking (direct):' && /double-tap/.test(text('#mHelp')) && /abandons/.test(text('#mHelp')));
run('(()=>{const o=msg;globalThis.__msgs=[];msg=t=>{__msgs.push(t);o(t)}})()');   // records toasts
btn();
ok('swapping shows no message: the help text already says it', run('__msgs.filter(m=>/^Marking/.test(m)).length') === 0);
ok('the button switches to cycle', run('scheme') === 'cycle' && text('#bScheme') === 'Marking: cycle');
ok('...and saves it on this device', storage['cvn-scheme'] === 'cycle');
ok('the Marking section is updated: name, the cycle, right click, the root rule', text('#mName') === 'Marking (cycle):' && /unmarked to shaded to unshaded/.test(text('#mHelp')) && /Right click does nothing/.test(text('#mHelp')) && /makes it unshaded/.test(text('#mHelp')) && /locked/.test(text('#mHelp')));
ok('the scheme is not in the log', !/cycle|scheme/.test(run('logJSON()')));

console.log('--- cycle with the mouse');
fresh(); click(15);
ok('click 1: shaded', val(15) === 1);
click(15); ok('click 2: unshaded (replaces, one move)', val(15) === 2);
click(15); ok('click 3: unmarked again', val(15) === null);
ok('the log holds ordinary events: mark, mark, unmark', types() === 'load,mark,mark,unmark');
ok('the second event is a plain unshaded mark', run('ev[2].v') === 2 && run('ev[1].v') === 1);
click(15); ok('...and the cycle starts over', val(15) === 1);
const n = run('ev.length'), hl = run('hist.length');
click(16, 2); click(16, 1); click(16, 2);
ok('right click does nothing (no mark, no event, no undo step)', val(16) === null && run('ev.length') === n && run('hist.length') === hl);
click(14, 1); ok('a middle click does nothing either', val(14) === null);
click(6); ok('a number cell is not markable', val(6) === null);
fresh(); click(15); click(15); run('go(-1)'); ok('undo steps back one stage: unshaded -> shaded', val(15) === 1);
run('go(-1)'); ok('...and again: shaded -> unmarked', val(15) === null);
run('go(1)'); run('go(1)'); ok('redo goes forward again', val(15) === 2);

console.log('--- cycle with touch');
fresh(); tap(15);
ok('a tap lands at once, no waiting for a second tap', val(15) === 1);
ok('no ripple in the cycle scheme', added.length === 0);
tap(15); ok('second tap: unshaded', val(15) === 2);
tap(15); ok('third tap: unmarked', val(15) === null);
ok('a double tap is just two taps: unmarked -> unshaded in two moves', (fresh(), tap(15), tap(15), val(15) === 2 && types() === 'load,mark,mark'));
fresh(); tap(15, 40); ok('a swipe is not a tap', val(15) === null && types() === 'load');
dn(15); h.advance(600); upc(15); ok('a long press is not a tap', val(15) === null && types() === 'load');
fresh(); tap(15); tap(16); ok('taps on different cells are independent', val(15) === 1 && val(16) === 1);
fresh(); tap(15); h.handlers['#grid:mousedown']({ target: tgt(15), button: 0, preventDefault() {} });
ok('the phantom mouse event after a tap is ignored', val(15) === 1);
fresh(); tap(15); tap(15); run('globalThis.__s=' + run('logJSON()')); const st = run('JSON.stringify({l:layers.map(x=>x.m),hi,n:hist.length})'); run('restore(__s)');
ok('save/load replay reproduces a cycled board', run('JSON.stringify({l:layers.map(x=>x.m),hi,n:hist.length})') === st);

console.log('--- flags are unaffected');
fresh(); run('toggleFlag()'); tap(6);
ok('flag mode: a tap flags at once', run('layers[0].flags.length') === 1);
tap(6); ok('flag mode: the next tap unflags (no cycle)', run('layers[0].flags.length') === 0);
click(6); ok('flag mode: left click flags', run('layers[0].flags.length') === 1);
click(6, 2); ok('flag mode: right click does nothing', run('layers[0].flags.length') === 1);
click(6); ok('flag mode: left click unflags', run('layers[0].flags.length') === 0);
ok('flag mode never marks cells', val(6) === null && run('ev.filter(e=>e.type=="mark").length') === 0);

console.log('--- cycle and guess worlds');
fresh(); run('startGuess()'); ok('the root hint says it starts shaded', /starts shaded, tap again for unshaded/.test(h.els['#status'].innerHTML));
tap(11); ok('guess: the first tap sets a shaded root', run('layers.length') === 2 && run('layers[1].root.v') === 1);
tap(11); ok('the second tap on a bare root overrides it to unshaded (one reroot, same world)', run('layers.length') === 2 && run('layers[1].root.v') === 2 && run('layers[1].m[11]') === 2 && types().endsWith('guess,reroot'));
tap(11); ok('the third tap abandons the guess and re-arms Guess mode', run('layers.length') === 1 && run('pending') === true && types().endsWith('reroot,abandon'));
ok('...the world\'s marks are gone', val(11) === null);
fresh(); run('startGuess()'); click(11); click(11); click(11);
ok('same with the mouse: shaded root, unshaded root, abandoned', run('layers.length') === 1 && types().endsWith('guess,reroot,abandon'));
fresh(); run('startGuess()'); tap(11); tap(16); const nl = run('ev.length'); tap(11);
ok('a root with another mark in its world is locked in cycle mode too (nothing logged)', run('layers.length') === 2 && run('layers[1].root.v') === 1 && run('ev.length') === nl && /locked/.test(run('__msgs[__msgs.length-1]')));
tap(16); tap(16); tap(11);
ok('...and once the other marks are gone it cycles again', run('layers.length') === 2 && run('layers[1].root.v') === 2);
fresh(); tap(15); run('startGuess()'); tap(16); tap(15);
ok('a cell marked in the world below cannot be cycled from a deeper world', run('layers.length') === 2 && run('layers[1].m[15]') === undefined && val(16) === 1);
fresh(); tap(15); run('startGuess()'); const ne = run('ev.length'); tap(15);
ok('...nor chosen as a root (nothing is logged)', run('layers.length') === 1 && run('pending') === true && run('ev.length') === ne);
fresh(); run('startGuess()'); tap(11); tap(16); tap(16); tap(16);
ok('inside a world the cycle works on the world\'s own marks', run('layers.length') === 2 && val(16) === null && run('layers[1].root.c') === 11);
run('closeWorld(true)');
ok('contradiction still writes the opposite of the root below', run('layers.length') === 1 && val(11) === 2);

console.log('--- back to direct');
fresh(); btn();
ok('the button switches back', run('scheme') === 'direct' && storage['cvn-scheme'] === 'direct' && text('#bScheme') === 'Marking: direct');
ok('...and restores the direct Marking section', text('#mName') === 'Marking (direct):' && /double-tap/.test(text('#mHelp')) && /abandons it; the other mark overrides/.test(text('#mHelp')) && run('__msgs.filter(m=>/^Marking/.test(m)).length') === 0);
click(15, 0); click(16, 2); ok('direct again: left shades, right unshades', val(15) === 1 && val(16) === 2);
click(16, 2); ok('direct again: the same mark clears', val(16) === null);
fresh(); tap(15); ok('direct again: a tap waits for a possible second tap', val(15) === null);
ok('(and ripples)', added.includes('tp'));
fresh(); tap(15); btn(); ok('switching schemes settles a pending tap', val(15) === 1);
btn(); fresh(); tap(15); tap(15); ok('cycle -> two taps: shaded then unshaded', val(15) === 2);

console.log('--- the saved setting');
storage = { 'cvn-scheme': 'cycle' }; boot(storage);
ok('a saved cycle is used on the next visit', run('scheme') === 'cycle' && text('#bScheme') === 'Marking: cycle' && /unmarked to shaded/.test(text('#mHelp')) && text('#mName') === 'Marking (cycle):');
fresh(); tap(15); ok('...and it works at once', val(15) === 1);
storage = { 'cvn-scheme': 'direct' }; boot(storage); ok('a saved direct is used', run('scheme') === 'direct');
storage = { 'cvn-scheme': 'banana' }; boot(storage); ok('an unknown value means direct', run('scheme') === 'direct');
storage = {}; boot(storage); ok('nothing saved means direct', run('scheme') === 'direct' && !('cvn-scheme' in storage));
const bad = make({ storage: { 'cvn-scheme': 'cycle' } }); ok('a second page instance reads it too', bad.run('scheme') === 'cycle');

console.log(fails ? `\n${fails} FAILED` : `\nall marking scheme tests passed (${passes})`); if (fails) process.exitCode = 1;
