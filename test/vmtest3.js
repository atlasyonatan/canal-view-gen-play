const vm=require('vm'),fs=require('fs'),path=require('path');
const PAGE=[process.env.NOTEBOOK,process.argv[2],path.join(__dirname,'..','build','canal_view_notebook.html')].filter(Boolean).find(p=>fs.existsSync(p));
if(!PAGE){console.log('Notebook page not found (run `npm run build` first). Usage: node test/vmtest3.js [path/to/canal_view_notebook.html]');process.exit(1)}
const html=fs.readFileSync(PAGE,'utf8');
const js=html.match(/<script>([\s\S]*)<\/script>/)[1];
const handlers={}, timers=[]; let now=1e12;
const stub=new Proxy(function(){},{get:(t,k)=>k==='style'?{setProperty(){},removeProperty(){}}:k==='classList'?{toggle(){}}:k==='dataset'?{}:stub,apply:()=>stub,set:()=>true});
const els={};
const el=id=>els[id]||(els[id]=new Proxy({addEventListener:(n,f)=>{handlers[id+':'+n]=f},style:{setProperty(){}},classList:{toggle(){}},add(){},set innerHTML(v){this._h=v},get innerHTML(){return this._h||''},set value(v){this._v=v},get value(){return this._v||''}},{get:(t,k)=>k in t?t[k]:stub,set:(t,k,v)=>{t[k]=v;return true}}));
const ctx={document:{querySelector:el,addEventListener(){},createElement:()=>stub,body:stub,documentElement:{style:{setProperty(){},removeProperty(){}}}},
 localStorage:{getItem:()=>null,setItem(){},removeItem(){}},getComputedStyle:()=>({getPropertyValue:()=>'#123456'}),
 innerWidth:400,innerHeight:800,addEventListener(){},setInterval(){},clearTimeout:id=>{const i=timers.findIndex(t=>t.id==id);if(i>=0)timers.splice(i,1)},
 setTimeout:(f,ms)=>{const t={id:timers.length+Math.random(),f,ms};timers.push(t);return t.id},
 Option:function(){},navigator:{},confirm:()=>true,prompt:()=>null,alert(){},console,Date:class extends Date{static now(){return now}},
 matchMedia:()=>({matches:true})};
vm.createContext(ctx); vm.runInContext(js,ctx);
const run=c=>vm.runInContext(c,ctx); let fails=0; const ok=(n,c)=>{if(!c)fails++;console.log((c?'PASS':'FAIL')+'  '+n)};
const J=JSON.stringify;
const flush=()=>{while(timers.length){const t=timers.shift();now+=300;t.f()}};
const added=[];
els['#grid']=el('#grid'); el('#grid').querySelector=()=>({classList:{add:x=>added.push(x),remove(){}}});
const tgt=c=>({closest:()=>({dataset:{c:String(c)},classList:{add:x=>added.push(x),remove(){}}})});
let pid=0, cur=null;
const dn=(c,x=10,y=10)=>{cur={id:++pid,c};handlers['#grid:pointerdown']({pointerType:'touch',pointerId:cur.id,clientX:x,clientY:y,target:tgt(c),preventDefault(){}})};
const upc=(c,dx=0)=>handlers['#grid:pointerup']({pointerType:'touch',pointerId:cur.id,clientX:10+dx,clientY:10,target:tgt(c),preventDefault(){}});
const tap=(c,dx=0)=>{dn(c);upc(c,dx)};
const val=c=>run(`layers[layers.length-1].m[${c}]`)||null; const nev=()=>run('ev.length');
const fresh=()=>{run('load(`. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .`)');timers.length=0};
const marks=()=>run('ev.filter(e=>e.type=="mark")');

fresh(); tap(15);
ok('a single tap waits for the double-tap window', val(15)==null);
ok('the tap is acknowledged at once with a ripple', added.includes('tp'));
flush(); ok('then marks shaded', val(15)==1);
now+=1000; tap(15); flush(); ok('single tap on a shaded cell clears it', val(15)==null);
now+=1000; fresh(); tap(15); tap(15);
ok('double tap marks unshaded directly', val(15)==2);
ok('a double tap never produces a shaded mark in the log', run('ev.filter(e=>e.type=="mark").length')==1 && run('ev.every(e=>!(e.type=="mark"&&e.v==1))'));
ok('undo history is clean after a double tap', run('hist.length')==2 && run('hi')==1);
now+=1000; fresh(); tap(15); now+=150; dn(15); flush();
ok('a second touch that starts inside the window holds the first tap', val(15)==null);
upc(15); ok('...and completes the double tap', val(15)==2 && run('ev.filter(e=>e.type=="mark").length')==1);
now+=1000; fresh(); tap(15); dn(15); upc(15,40);
ok('if the second touch is a swipe, the first tap still lands as shaded', val(15)==1 && run('ev.filter(e=>e.type=="mark").length')==1);
now+=1000; fresh(); tap(15); handlers['#grid:pointercancel'](); ok('a cancelled second touch settles the first tap', val(15)==1);
now+=1000; fresh(); tap(15); tap(16);
ok('touching another cell settles the pending tap immediately', val(15)==1 && val(16)==null);
flush(); ok('quick taps on different cells are two single taps', val(15)==1 && val(16)==1);
now+=1000; fresh(); dn(15); now+=600; upc(15); flush(); ok('a long press is not a tap', val(15)==null && nev()==1);
now+=1000; fresh(); tap(15,40); flush(); ok('a swipe is not a tap', val(15)==null);
now+=1000; fresh(); tap(15); flush(); now+=1000; tap(15); tap(15);
ok('double tap on a shaded cell replaces it with unshaded', val(15)==2);
now+=1000; tap(15); tap(15); ok('double tap on an unshaded cell clears it', val(15)==null);
now+=1000; fresh(); tap(15); tap(15); now+=1000; tap(15); flush();
ok('single tap on an unshaded cell replaces it with shaded', val(15)==1);
now+=1000; fresh(); tap(15); run("document.querySelector('#bNote').onclick()"); flush(); tap(15); flush();
ok('a pending tap still lands if another button is used first', val(15)==null && run('ev.filter(e=>e.type=="mark").length')==1 && run('ev.filter(e=>e.type=="unmark").length')==1);
now+=2000; fresh(); now+=2000; fresh(); handlers['#grid:mousedown']({target:tgt(15),button:0,preventDefault(){}});
ok('mouse left click still shades', val(15)==1);
handlers['#grid:mousedown']({target:tgt(16),button:2,preventDefault(){}});
ok('mouse right click still marks unshaded', val(16)==2);
now+=2000; fresh(); tap(15); handlers['#grid:mousedown']({target:tgt(15),button:0,preventDefault(){}}); flush();
ok('phantom mouse event right after a tap is ignored', val(15)==1);
now+=2000; fresh(); run('startGuess()'); tap(11); flush();
ok('single tap sets a shaded guess root', run('layers.length')==2 && run('layers[1].root.v')==1);
now+=2000; fresh(); run('startGuess()'); tap(11); tap(11);
ok('double tap sets an UNSHADED guess root with one guess event', run('layers.length')==2 && run('layers[1].root.v')==2 && run('ev.filter(e=>e.type=="guess").length')==1);
now+=2000; fresh(); run('toggleFlag()'); tap(6);
ok('flag mode reacts immediately', run('layers[0].flags.length')==1);
tap(6); ok('flag mode: a second tap unflags', run('layers[0].flags.length')==0);
now+=2000; fresh(); tap(15); tap(15); run('globalThis.__s5='+run('logJSON()')); const st1=run('JSON.stringify({l:layers.map(x=>x.m),hi,n:hist.length})'); run('restore(__s5)');
ok('save/load replay reproduces a double-tapped board', run('JSON.stringify({l:layers.map(x=>x.m),hi,n:hist.length})')==st1);
// in-page confirmations (browser confirm() is unreliable on phones)
const yes3=()=>run("document.querySelector('#cfOk').onclick()"), no3=()=>run("document.querySelector('#cfNo').onclick()");
now+=2000; fresh(); tap(15); tap(16); flush();
run("document.querySelector('#bReset').onclick()");
ok('Clear waits for confirmation (nothing cleared yet)', run('Object.keys(layers[0].m).length')==2);
ok('the confirmation dialog shows what Clear does', /Clear everything/.test(els['#cfText'].textContent||''));
no3(); ok('Cancel keeps the board', run('Object.keys(layers[0].m).length')==2);
run("document.querySelector('#bReset').onclick()"); yes3();
ok('confirming Clear resets marks, log and timer', run('Object.keys(layers[0].m).length')==0 && run('ev.length')==1 && run('done')===false && run('elapsed()')==0);
now+=2000; fresh(); run('startGuess()'); tap(11); flush(); run("document.querySelector('#bFin').onclick()");
ok('Finish with an open world asks first', run('ev[ev.length-1].type')!='finish');
no3(); ok('Cancel does not finish', run('ev[ev.length-1].type')!='finish');
run("document.querySelector('#bFin').onclick()"); yes3(); ok('confirming finishes', run('ev[ev.length-1].type')=='finish');
now+=2000; fresh(); run("document.querySelector('#bFin').onclick()"); ok('Finish with no open world needs no confirmation', run('ev[ev.length-1].type')=='finish');
now+=2000; fresh(); tap(15); flush(); run("document.querySelector('#src').value="+JSON.stringify('. . . .\n. 2 . .\n. . . .')); run("document.querySelector('#bLoad').onclick()");
ok('importing over a session in progress asks first', run('P.rows')==5);
yes3(); ok('confirming import loads the new board', run('P.rows')==3 && run('ev.length')==1);

// notes: in-page box, not prompt()
now+=2000; fresh(); run("document.querySelector('#bNote').onclick()"); run("document.querySelector('#ntText').value='my note'"); run("document.querySelector('#ntOk').onclick()");
ok('note box adds a note event', run('ev[ev.length-1].type')=='note' && run('ev[ev.length-1].text')=='my note');
const nn=nev(); run("document.querySelector('#bNote').onclick()"); run("document.querySelector('#ntText').value='   '"); run("document.querySelector('#ntOk').onclick()");
ok('an empty note is ignored', nev()==nn);

// ---- ring/mark gap, timer after finish, double-tap ripple ----
now+=2000; fresh(); run('startGuess()'); tap(11); flush();
const gh=els['#grid']._h;
ok('a guess-root cell carries the ring class that keeps a gap around its mark', /class="c rg" data-c="11"/.test(gh) && /class="sh"/.test(gh.split('data-c="11"')[1].split('data-c="12"')[0]));
ok('cells without rings do not', !/class="c rg" data-c="12"/.test(gh));
now+=2000; fresh(); added.length=0; tap(15); const r1=added.filter(x=>x=='tp').length; tap(15); const r2=added.filter(x=>x=='tp').length;
ok('first tap ripples', r1==1); ok('the double tap ripples again after the redraw', r2==3 || r2==2 && r2>r1);
now+=2000; fresh(); tap(15); flush(); run("document.querySelector('#bFin').onclick()");
const e1=run('elapsed()'); ok('finish stops the timer', run('done')===true);
now+=60000; run("document.querySelector('#bNote').onclick()"); run("document.querySelector('#ntText').value='after'"); run("document.querySelector('#ntOk').onclick()");
ok('a note after finish is logged', run('ev[ev.length-1].type')=='note' && run('ev[ev.length-1].text')=='after');
ok('a note after finish does NOT restart the timer', run('done')===true && run('elapsed()')==e1);
ok('...and its logged time stays at the finish time', run('ev[ev.length-1].ms')==run('ev[ev.length-2].ms'));
now+=5000; tap(16); flush(); ok('a board change restarts it', run('done')===false);

// ---- a deeper world cannot overwrite a mark that a lower world holds ----
const mclick=(c,b=0)=>handlers['#grid:mousedown']({target:tgt(c),button:b,preventDefault(){}});
now+=2000; fresh(); mclick(15); run('startGuess()'); mclick(11);
const nb=nev(); mclick(15,2);
ok('a guess world cannot overwrite a base-world mark', run('layers[1].m[15]')===undefined && nev()==nb && run('layers[0].m[15]')==1);
mclick(15); ok('...nor clear it', run('layers[0].m[15]')==1 && run('layers[1].m[15]')===undefined && nev()==nb);
mclick(16); ok('it can still mark its own new cells', run('layers[1].m[16]')==1);
mclick(16); ok('...and toggle them off again', run('layers[1].m[16]')===undefined);
mclick(16,2); mclick(16,2); ok('...and unmark with the same mark', run('layers[1].m[16]')===undefined);
now+=2000; fresh(); mclick(15); run('startGuess()'); const ng=nev(); mclick(15);
ok('a guess cannot be rooted on an already-marked cell', run('layers.length')==1 && nev()==ng && run('pending')===true);
mclick(16); ok('...but can be rooted on an unmarked one', run('layers.length')==2 && run('layers[1].root.c')==16);
now+=2000; fresh(); run('startGuess()'); mclick(11); run('startGuess()'); const n3=nev(); mclick(11,2);
ok('a depth-2 guess cannot sit on a depth-1 mark either', run('layers.length')==2 && run('pending')===true && nev()==n3);
mclick(12,2); ok('...but can sit on an unmarked cell (unshaded root)', run('layers.length')==3 && run('layers[2].root.v')==2 && run('layers[2].root.c')==12);
// ---- the root cell is its world's premise: bare world = same mark abandons, other mark overrides; more marks or flags lock it ----
const grid=()=>els['#grid'].innerHTML, rings=()=>(grid().match(/class="ring"/g)||[]).length;
now+=2000; fresh(); mclick(15); run('startGuess()'); mclick(11); mclick(12); mclick(16,2);
ok('(setup) a world with a root and two more marks', run('layers.length')==2 && run('layers[1].root.v')==1 && Object.keys(run('layers[1].m')).length==3);
let nr=nev(); mclick(11); mclick(11,2);
ok('a world with other marks keeps its root locked: either mark does nothing and logs nothing', run('layers.length')==2 && run('layers[1].root.v')==1 && run('layers[1].m[11]')==1 && nev()==nr);
ok('...and says why', /locked/.test(els['#msg'].textContent||''));
mclick(12); mclick(16,2);
ok('(clearing the other marks makes the world bare again)', Object.keys(run('layers[1].m')).length==1);
run('layers[1].flags.push(15)'); nr=nev(); mclick(11);
ok('a flag locks the root too', run('layers.length')==2 && nev()==nr); run('layers[1].flags.length=0');
nr=nev(); mclick(11);
ok('the same mark on a bare root abandons the guess: no world, no ring left behind', run('layers.length')==1 && rings()==0 && run('layers[0].m[11]')===undefined);
ok('...it is one logged abandon and guess mode is armed again, like the Abandon button', nev()==nr+1 && run('ev[ev.length-1].type')=='abandon' && run('ev[ev.length-1].root.c')==11 && run('ev[ev.length-1].closed')==1 && run('pending')===true);
ok('...the base world keeps its own marks', run('layers[0].m[15]')==1);
run("document.querySelector('#bUndo').onclick()");
ok('one undo brings the world back', run('layers.length')==2 && run('layers[1].root.c')==11 && rings()==1);
nr=nev(); mclick(11,2);
ok('the other mark on a bare root overrides it in place: same world, same cell, new mark', run('layers.length')==2 && run('layers[1].root.c')==11 && run('layers[1].root.v')==2 && J(run('layers[1].m'))==J({11:2}) && rings()==1);
ok('...one logged reroot (with the old root), no reguess, guess mode off', nev()==nr+1 && run('ev[ev.length-1].type')=='reroot' && run('ev[ev.length-1].v')==2 && run('ev[ev.length-1].root.v')==1 && run('pending')===false);
run("document.querySelector('#bUndo').onclick()");
ok('one undo restores the old premise', run('layers[1].root.v')==1 && run('layers[1].m[11]')==1);
run("document.querySelector('#bRedo').onclick()"); mclick(11,2);
ok('(redo, then) the same mark on an unshaded bare root abandons it too', run('layers.length')==1 && run('pending')===true);
now+=2000; fresh(); run('startGuess()'); mclick(11); mclick(11,2); run("document.querySelector('#bClose').onclick()");
ok('Contradiction after an override flips the NEW root', run('layers.length')==1 && run('layers[0].m[11]')==1);
// the bug that started this: a contradiction ring must not come back when a guess is overridden
now+=2000; fresh(); run('startGuess()'); mclick(11); run("document.querySelector('#bClose').onclick()");
ok('(setup) a contradiction leaves a ring on the flipped cell', rings()==1 && run('layers[0].m[11]')==2);
run('startGuess()'); mclick(16);
ok('guessing makes the ring disappear', rings()==1 && run('layers.length')==2);
mclick(16,2);
ok('overriding the guess does not bring the old contradiction ring back', run('layers[1].root.v')==2 && rings()==1);
now+=2000; fresh(); mclick(15); run('startGuess()'); mclick(11); mclick(12); run('startGuess()'); mclick(16); nr=nev(); mclick(12);
ok('a deeper world cannot touch the lower root; nothing is logged', run('layers.length')==3 && nev()==nr);
mclick(16);
ok('the deepest root abandons only its own world', run('layers.length')==2 && run('layers[1].root.c')==11 && run('layers[1].m[12]')==1);
now+=2000; fresh(); run('startGuess()'); mclick(11); mclick(11,2); mclick(12); mclick(16);
run('globalThis.__r7='+run('logJSON()')); const before7=run('snap()'); run('restore(__r7)');
ok('a log with abandon and reroot replays to the same state (and the same undo history)', run('snap()')==before7 && run('ev.some(e=>e.type==\"reroot\")') && run('hist.length')==run('ev.filter(e=>["mark","unmark","guess","flag","unflag","contradiction","abandon","reroot"].includes(e.type)).length')+1);
// a log written when the root restart was still `reguess` replays as it did
now+=2000; fresh();
run('globalThis.__rg='+J({puzzle:run('text'),events:[{type:'load'},{type:'guess',c:11,v:1,ms:1},{type:'mark',c:12,v:1,ms:2},{type:'reguess',c:11,v:2,ms:3}]})); run('restore(__rg)');
ok('an old log with a reguess event still loads: new world, new root, old marks dropped', run('layers.length')==2 && run('layers[1].root.v')==2 && J(run('layers[1].m'))==J({11:2}));
// old logs that did overwrite still replay faithfully
now+=2000; fresh();
const old={puzzle:run('text'),events:[{type:'load'},{type:'mark',c:15,v:1,ms:1},{type:'guess',c:11,v:2,ms:2},{type:'mark',c:15,v:2,ms:3}]};
run('globalThis.__old='+JSON.stringify(old)); run('restore(__old)');
ok('an old log containing an overwrite still loads exactly as recorded', run('layers[1].m[15]')==2 && run('layers[0].m[15]')==1);

// ---- finish writes a rule check into the log (log only, no UI) ----
const finCheck=cells=>{now+=2000;fresh();for(const c of cells)mclick(c);run("document.querySelector('#bFin').onclick()");const e=run('ev[ev.length-1]');return e};
let e1_=finCheck([0,1,2,3,4,5,10,11,12,17,18,23,24]);
ok('finish on the true solution logs check.ok', e1_.type=='finish'&&e1_.check&&e1_.check.ok===true&&e1_.check.shaded==13&&e1_.check.groups==1&&e1_.check.blocks2x2.length==0&&e1_.check.badClues.length==0);
ok('...and keeps the other finish fields', typeof e1_.solved=='string'&&typeof e1_.baseOnly=='string'&&e1_.openWorlds===0);
ok('unmarked cells are counted', e1_.check.unmarked==7);
let e2_=finCheck([10,11,15,16,0,1,2,3,4,5,12,17,18,23,24]);
ok('a shaded 2x2 block is reported with its top-left cell', e2_.check.ok===false&&e2_.check.blocks2x2.some(b=>b[0]==2&&b[1]==0));
let e3_=finCheck([0]);
ok('a wrong clue count is reported as [row,col,clue,got]', e3_.check.ok===false&&e3_.check.badClues.some(b=>b[0]==1&&b[1]==1&&b[2]==3&&b[3]==0));
let e4_=finCheck([0,24]);
ok('two separate shaded groups are reported', e4_.check.ok===false&&e4_.check.groups==2);
let e5_=finCheck([]);
ok('an empty board fails the check without errors', e5_.check.ok===false&&e5_.check.groups==0&&!e5_.check.error);
now+=2000; fresh(); const sv5=JSON.parse(run('logJSON()')); sv5.events.push({ms:5,w:1,type:'finish',depth:0,solved:'x',baseOnly:'y',openWorlds:0}); run('globalThis.__o5='+JSON.stringify(sv5)); run('restore(__o5)');
ok('an old log whose finish has no check still loads (finished, no error)', run('done')===true&&run('ev.length')==2);
now+=2000; fresh(); for(const c of [0,1,2,3,4,5,10,11,12,17,18,23,24])mclick(c); run("document.querySelector('#bFin').onclick()");
run('globalThis.__s6='+run('logJSON()')); run('restore(__s6)');
ok('the check survives save and load', run('ev[ev.length-1].check.ok')===true&&run('done')===true);
ok('the finish UI message is unchanged (no rule report shown)', !/rule|2x2|clue/i.test(els['#msg'].textContent||''));
console.log(fails?`\n${fails} FAILED`:'\nall touch tests passed');if(fails)process.exitCode=1;
