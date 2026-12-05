const CV=require('../src/engine.js'),fs=require('fs'),path=require('path');
const ref=JSON.parse(fs.readFileSync(path.join(__dirname,'ref.json'),'utf8'));
let fails=0;const ok=(n,c)=>{if(!c){fails++;console.log('FAIL  '+n)}};
const eqArr=(a,b)=>a.length==b.length&&a.every((x,i)=>x===b[i]);
// RNG
for(const c of ref.rng){
  const r=new CV.PyRandom(c.seed);
  ok('random() seed '+c.seed, eqArr(Array.from({length:6},()=>r.random()),c.random));
  const bl=[];for(const n of [1,2,3,7,10,100,144,1000,65536,100000])for(let k=0;k<2;k++)bl.push(r.randbelow(n));
  ok('randbelow seed '+c.seed, eqArr(bl,c.below));
  const xs=[...Array(12).keys()];r.shuffle(xs);ok('shuffle seed '+c.seed,eqArr(xs,c.shuffle));
  const pool=[...Array(40).keys()].map(i=>i+50);ok('choice seed '+c.seed,eqArr(Array.from({length:5},()=>r.choice(pool)),c.choice));
  ok('uniform seed '+c.seed,eqArr(Array.from({length:3},()=>r.uniform(0.5,0.6)),c.uniform));
  ok('round-half-even seed '+c.seed,eqArr(Array.from({length:3},()=>{const x=r.uniform(0.5,0.6)*100;const f=Math.floor(x),d=x-f;return d<0.5?f:d>0.5?f+1:(f%2?f+1:f)}),c.round));
  let last=[];for(let i=0;i<700;i++)last.push(r.random());ok('stream after MT reload seed '+c.seed,eqArr(last.slice(-3),c.after));
}
console.log('rng cases',ref.rng.length);
// SHA
const hex=u=>[...u].map(b=>b.toString(16).padStart(2,'0')).join('');
for(const [m,h] of ref.sha){const bytes=Uint8Array.from(m.match(/../g)||[],x=>parseInt(x,16));ok('sha256 len '+bytes.length,hex(CV.sha256(bytes))==h)}
console.log('sha cases',ref.sha.length);
// names
const toS=kw=>({seed:kw.seed,maxDepth:kw.max_depth===undefined?1:kw.max_depth,minDepth:kw.min_depth||0,interestBias:kw.interest_bias||0,avoidSaturated:!!kw.avoid_saturated,minOpen:kw.min_open||0,fill:kw.fill||[0.38,0.52],loopProb:0.15,snake:0.6});
for(const n of ref.names){const kw=n.kw;ok('name '+n.name,CV.puzzleName(kw.rows,kw.cols,toS(kw))===n.name)}
console.log('name cases',ref.names.length);
// generation
for(const g of ref.gens){
  const kw=g.kw,S=Object.assign(toS(kw),{rows:kw.rows,cols:kw.cols,fill:kw.fill||[0.38,0.52]});
  const t=Date.now();const gen=CV.makeGenerator(S);let r;do{r=gen.step()}while(r.status=='retry');
  const tag=`${kw.rows}x${kw.cols} seed ${kw.seed}`;
  if(!g.ok){ok(tag+' python gave up, JS must too',r.status=='giveup');continue}
  ok(tag+' generated',r.status=='ok');if(r.status!='ok')continue;
  ok(tag+' same puzzle text',r.text===g.text);
  ok(tag+' same canal',eqArr(r.solution,g.solution));
  ok(tag+' same attempts ('+r.attempts+')',r.attempts===g.attempts);
  ok(tag+' same depth',r.grade.depth===g.depth&&r.grade.probeSteps===g.probe);
  ok(tag+' same mean yield',(r.grade.meanYield===null&&g.mean===null)||Math.abs(r.grade.meanYield-g.mean)<1e-9);
  ok(tag+' same name '+r.name,r.name===g.name&&r.seed===g.seed);
  console.log(`  ${tag}: js ${Date.now()-t} ms (python ${g.secs}s)`);
}
// giving up after max attempts, like the Python RuntimeError
{const g=ref.gens.find(x=>x.ok&&x.attempts>1);if(g){const kw=g.kw,S=Object.assign(toS(kw),{rows:kw.rows,cols:kw.cols,fill:kw.fill||[0.38,0.52],maxAttempts:g.attempts-1});
  const gen=CV.makeGenerator(S);let r,n=0;do{r=gen.step();n++}while(r.status=='retry');ok('gives up when maxAttempts is too small ('+(g.attempts-1)+')',r.status=='giveup'&&r.attempts==g.attempts-1)}}
ok('min depth > max depth is refused',(()=>{try{CV.makeGenerator({rows:6,cols:6,maxDepth:1,minDepth:2});return false}catch{return true}})());
console.log(fails?`\n${fails} FAILED`:'\nall parity checks passed');
