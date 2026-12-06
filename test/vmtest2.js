const vm=require('vm'),fs=require('fs'),path=require('path');
const PAGE=[process.env.NOTEBOOK,process.argv[2],path.join(__dirname,'..','build','canal_view_notebook.html')].filter(Boolean).find(p=>fs.existsSync(p));
if(!PAGE){console.log('Notebook page not found (run `npm run build` first). Usage: node test/vmtest2.js [path/to/canal_view_notebook.html]');process.exit(1)}
const html=fs.readFileSync(PAGE,'utf8');
const js=html.match(/<script>([\s\S]*)<\/script>/)[1];
const handlers={};
const stub=new Proxy(function(){},{get:(t,k)=>k==='style'?{setProperty(){},removeProperty(){}}:k==='classList'?{toggle(){}}:k==='dataset'?{}:stub,apply:()=>stub,set:()=>true});
const els={};
const el=id=>els[id]||(els[id]=new Proxy({addEventListener:(n,f)=>{handlers[id+':'+n]=f},style:{setProperty(){}},classList:{toggle(){}},add(){},set innerHTML(v){this._h=v},get innerHTML(){return this._h||''},set value(v){this._v=v},get value(){return this._v||''}},{get:(t,k)=>k in t?t[k]:stub,set:(t,k,v)=>{t[k]=v;return true}}));
let now=1e12; const RD=Date.now; 
const ctx={document:{querySelector:el,addEventListener(){},createElement:()=>stub,body:stub,documentElement:{style:{setProperty(){},removeProperty(){}}}},
 localStorage:{getItem:()=>null,setItem(){},removeItem(){}},getComputedStyle:()=>({getPropertyValue:()=>'#123456'}),
 innerWidth:1400,innerHeight:900,addEventListener(){},setInterval(){},setTimeout(){},clearTimeout(){},Option:function(){},
 navigator:{},confirm:()=>true,prompt:()=>null,alert(){},console,Date:class extends Date{static now(){return now}}};
vm.createContext(ctx); vm.runInContext(js,ctx);
const run=c=>vm.runInContext(c,ctx); const ok=(n,c)=>{if(!c)process.exitCode=1;console.log((c?'PASS':'FAIL')+'  '+n)};
const yes=()=>run("document.querySelector('#cfOk').onclick()");

// 1. restore the user's real 12x12 log by replay
const FIX=[process.env.FIXTURE_12X12,path.join(__dirname,'fixtures','log-12x12-long-session.json')].filter(Boolean).find(p=>fs.existsSync(p));
const o=FIX?JSON.parse(fs.readFileSync(FIX,'utf8')):null;   // optional fixture: the 12x12 log from the user's first long session
if(!o)console.log('SKIP  checks that need the 12x12 fixture log (not found; they are optional)');
if(o){
run('globalThis.__o='+JSON.stringify(o)); run('restore(__o)');
ok('open worlds = 4', run('layers.length-1')==4);
ok('blue marks = 64', run('Object.keys(layers[0].m).length')==64);
const eff=run('(()=>{let n=0;for(let c=0;c<P.cells.length;c++)if(P.cells[c]===null&&eff(c))n++;return n})()');
ok('effective free cells marked = 119 (all but the ambiguous one)', eff==119);
ok('events preserved = '+o.events.length, run('ev.length')==o.events.length);
ok('finished flag set from the finish event', run('done')===true);
ok('timer frozen after finish', (()=>{const a=run('elapsed()');now+=600000;return run('elapsed()')==a})());
}

// 2. new behaviours on a fresh 5x5
run('load(`. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .`)');
ok('load resets the timer and done flag', run('done')===false && run('elapsed()')==0);
const click=(c,b=0)=>handlers['#grid:mousedown']({target:{closest:()=>({dataset:{c:String(c)}})},button:b,preventDefault(){}});
click(15,2); run('startGuess()'); click(11,2);               // guess root unshaded
click(8,0);
run('closeWorld(true)');
ok('flip wrote the opposite into the base world', run('layers[0].m[11]')==1);
ok('flip ring shown right after the flip', run('Object.keys(layers[0].fl).length')==1);
click(21,2);
ok('ring gone after one more turn', run('Object.keys(layers[0].fl).length')==0);
run('go(-1)');
ok('undo that turn brings the ring back', run('Object.keys(layers[0].fl).length')==1);
run('startGuess()'); click(4,0); run('closeWorld(false)');
ok('abandon re-arms guess mode', run('pending')===true && run('layers.length')==1);
run('pending=false');
// 3. save -> restore round trip reproduces state exactly
const before=run('JSON.stringify({l:layers,hi,n:hist.length})'); const saved=run('logJSON()');
run('globalThis.__s='+saved); run('restore(__s)');
ok('save then load reproduces the same state and undo history', run('JSON.stringify({l:layers,hi,n:hist.length})')==before);
// 4. palette parsing
ok('palette accepts a comma line', run('parsePal("#1f5fd0,#d33a2c, 2e8b57;#8a4fc7").length')==4);
ok('palette rejects bad input', (()=>{try{run('parsePal("red,blue")');return false}catch{return true}})());
// 5. log header content
const lg=JSON.parse(saved);
ok('log starts with the unsolved board', lg.events[0].type=='load' && lg.events[0].board.includes('0 . 4 . .'));
run("document.querySelector('#bFin').onclick()");yes();
const fin=JSON.parse(run('logJSON()')).events.pop();
ok('finish event carries the solved-board text', fin.type=='finish' && fin.solved.split('\n').length==5);
console.log('\nfinish.solved =\n'+fin.solved);
// extra: round trip on the user's real 12x12 log, and undo history has no phantom steps
if(o){
run('restore(__o)'); const a1=run('JSON.stringify({l:layers,hi,n:hist.length})'); const sv=run('logJSON()');
run('globalThis.__s2='+sv); run('restore(__s2)');
ok('12x12 log: save then load reproduces state and undo history', run('JSON.stringify({l:layers,hi,n:hist.length})')==a1);
const moves=o.events.filter(e=>['mark','unmark','guess','flag','unflag','contradiction','abandon'].includes(e.type)).length;
ok('12x12 log: history length = moves (no phantom steps for notes/aha)', run('hist.length')<=moves+1);
}
// abandon restores the flip ring (as if the guess were undone), for one turn only
run('load(`. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .`)');
run('startGuess()'); click(11,2); click(8,0); run('closeWorld(true)');
ok('ring visible after a flip', run('Object.keys(layers[0].fl).length')==1);
run('startGuess()'); click(4,0);
ok('ring hidden once you start the next guess', run('Object.keys(layers[0].fl).length')==0);
run('closeWorld(false)');
ok('abandon brings the flip ring back', run('Object.keys(layers[0].fl).length')==1);
click(21,2);
ok('and it disappears again after the next turn', run('Object.keys(layers[0].fl).length')==0);
const b2=run('JSON.stringify({l:layers.map(x=>({m:x.m,fl:x.fl})),hi,n:hist.length})'); run('globalThis.__s3='+run('logJSON()')); run('restore(__s3)');
ok('save/load replay keeps the same ring state', run('JSON.stringify({l:layers.map(x=>({m:x.m,fl:x.fl})),hi,n:hist.length})')==b2);
// finish no longer locks the board; any later action or undo resumes the timer; Clear resets everything
run('load(`. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .`)'); click(15,2); run("document.querySelector('#bFin').onclick()");yes();
ok('finish stops the timer', run('done')===true);
const n0=run('ev.length'); click(21,2);
ok('can mark the board after finish', run('ev.length')==n0+1 && run('ev[ev.length-1].type')=='mark');
ok('timer resumes after a mark', run('done')===false);
run("document.querySelector('#bFin').onclick()");yes(); run('go(-1)');
ok('undo after finish resumes the timer', run('done')===false);
run('startGuess()'); click(11,2); run("document.querySelector('#bFin').onclick()");yes(); run('closeWorld(true)');
ok('close-and-flip after finish resumes the timer', run('done')===false);
run("document.querySelector('#bReset').onclick()");yes();
ok('Clear reloads the initial board with an empty log', run('ev.length')==1 && run('Object.keys(layers[0].m).length')==0 && run('layers.length')==1);
