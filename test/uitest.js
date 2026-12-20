const {JSDOM}=require('jsdom'),fs=require('fs');
const PAGE=process.argv[2]||require('path').join(__dirname,'..','build','canal_view_generator.html');
if(!fs.existsSync(PAGE)){console.log('Generator page not found (run `npm run build` first). Usage: node test/uitest.js [path/to/canal_view_generator.html]');process.exit(1)}
const html=fs.readFileSync(PAGE,'utf8');
let fails=0;const ok=(n,c)=>{if(!c)fails++;console.log((c?'PASS':'FAIL')+'  '+n)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=20000)=>{const t=Date.now();while(Date.now()-t<ms){if(f())return true;await sleep(20)}return false};
(async()=>{
  const errs=[];const copied=[];let clipFail=false;
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.org/',
    beforeParse(w){w.addEventListener('error',e=>errs.push(e.message));w.console.error=m=>errs.push(String(m));
      Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async t=>{if(clipFail)throw new Error('blocked');copied.push(t)}}})}});
  const w=dom.window,d=w.document,$=s=>d.querySelector(s);
  ok('page loads without script errors',errs.length==0);
  ok('no Worker in this environment: the timer fallback is what gets tested',typeof w.Worker==='undefined');
  ok('default preset is the 10×10 recipe',$('#preset').value.startsWith('10×10')&&$('#rows').value=='10'&&$('#open').value=='70'&&$('#sat').checked&&$('#mind').value=='1');
  ok('result box is hidden before generating',$('#res').hidden===true);
  ok('the Play link lives in the result box, so it is hidden too',$('#play')&&$('#play').closest('#res')===$('#res'));
  const ENC=t=>w.eval('linkEncode('+JSON.stringify(t)+')');       // the page's own encoder (the format is pinned in test/linktest.js)
  const FRAG=()=>{const h=$('#play').getAttribute('href'),i=h.indexOf('#p=');return i<0?null:w.eval('boardStyle(linkDecode('+JSON.stringify(h.slice(i+3))+'),false)')};
  // seed 208 reproduces the CLI puzzle
  $('#seed').value='208';$('#go').click();
  ok('buttons switch to running state',$('#go').disabled&&!$('#stop').disabled);
  ok('a finished puzzle appears',await until(()=>!$('#res').hidden));
  const py=JSON.parse(fs.readFileSync(require('path').join(__dirname,'fixtures','golden.json'),'utf8')).puzzles.find(x=>x.settings.seed===208&&x.settings.rows===10).text;
  ok('same name as the golden fixture',$('#name').textContent==='10x10-glacier-cypress-banjo');
  ok('same board as the recorded reference puzzle (golden)',$('#txt').value.startsWith(py+'\n\n[name]\n'));
  const T=()=>$('#txt').value,has=x=>T().includes(x);
  ok('text carries name, source, settings and report by default',has('[name]\n10x10-glacier-cypress-banjo')&&has('[source]\ngenerator: canal-view 2')&&has('[spoiler:generator-params]\nrows: 10')&&has('[spoiler:generator-report]\nclues: 17 of 100'));
  ok('Play link: a relative link to the notebook next to this page, same tab',/^canal_view_notebook\.html#p=/.test($('#play').getAttribute('href'))&&!$('#play').hasAttribute('target')&&$('#play').textContent==='Play');
  ok('Play link carries exactly the text shown (board plus all sections)',FRAG()===T()&&FRAG().startsWith(py+'\n\n[name]\n')&&FRAG().includes('[spoiler:generator-params]'));
  ok('the link is short and has no whitespace: the seed 208 puzzle with all sections fits in 700 characters (it was 1500)',!/[\s]/.test($('#play').getAttribute('href'))&&$('#play').getAttribute('href').length<700&&$('#play').getAttribute('href').startsWith('canal_view_notebook.html#p=4....0...1/...1...4../'));
  ok('all three option boxes start checked',$('#osrc').checked&&$('#opar').checked&&$('#orep').checked);
  ok('board has 100 cells and 17 clue circles',d.querySelectorAll('#board .c').length==100&&d.querySelectorAll('#board .clue').length==17);
  ok('solution is hidden by default',d.querySelectorAll('#board .sh').length==0&&$('#sol').textContent=='Show solution');
  $('#sol').click();const nsh=d.querySelectorAll('#board .sh').length;
  ok('Show solution shades the canal',nsh>20&&$('#sol').textContent=='Hide solution');
  $('#sol').click();ok('Hide solution hides it again',d.querySelectorAll('#board .sh').length==0);
  ok('buttons are back to idle',!$('#go').disabled&&$('#stop').disabled);
  ok('meta line shows the settings',/seed 208/.test($('#meta').textContent)&&/open ≥ 70%/.test($('#meta').textContent));
  ok('stats show clue count and giveaway clues 0',/17 clues of 100/.test($('#stats').textContent)&&/giveaway clues 0/.test($('#stats').textContent));
  $('#copy').click();await sleep(20);ok('Copy puzzle copies exactly the text shown (board plus sections)',copied.length==1&&copied[0]===T()&&copied[0].startsWith(py));
  const tog=(id,v)=>{$('#'+id).checked=v;$('#'+id).dispatchEvent(new w.Event('change'))};
  tog('opar',false);ok('unchecking settings removes that section at once, keeps the others',!has('generator-params')&&has('generator-report')&&has('[source]')&&has('[name]'));
  ok('...and the Play link follows at once',FRAG()===T()&&!FRAG().includes('generator-params'));
  tog('osrc',false);tog('orep',false);ok('with all options off only the name is added',T()===py+'\n\n[name]\n10x10-glacier-cypress-banjo');
  ok('...the Play link carries just that',FRAG()===T());
  $('#copy').click();await sleep(20);ok('Copy follows the options',copied.length==2&&copied[1]===T());
  ok('the options are remembered in localStorage',(l=>l&&l.osrc===false&&l.opar===false&&l.orep===false)(JSON.parse(w.localStorage.getItem('cvg'))));
  tog('osrc',true);tog('opar',true);tog('orep',true);ok('re-checking restores everything',has('[source]')&&has('generator-params')&&has('generator-report')&&FRAG()===T());
  // Share puzzle copies the Play link as an absolute link
  {const n=copied.length;$('#share').click();await sleep(20);
   ok('Share puzzle copies the Play link, made absolute, with exactly the text shown',copied.length==n+1&&copied[n]==='https://example.org/canal_view_notebook.html#p='+ENC(T())&&copied[n]===$('#play').href);
   ok('...says so, as a normal (not error) status',/^Link copied\./.test($('#status').textContent)&&$('#status').className===''&&!/local file/.test($('#status').textContent));
   tog('opar',false);$('#share').click();await sleep(20);
   ok('Share follows the option checkboxes like Copy and Play',copied.length==n+2&&copied[n+1]==='https://example.org/canal_view_notebook.html#p='+ENC(T())&&!decodeURIComponent(copied[n+1]).includes('generator-params'));
   tog('opar',true);clipFail=true;$('#share').click();await sleep(20);clipFail=false;
   ok('when copying is blocked nothing is copied and the status is an error pointing at the Play button',copied.length==n+2&&/^Copy blocked/.test($('#status').textContent)&&/Play/.test($('#status').textContent)&&$('#status').className==='err');}
  // next seed
  $('#next').click();ok('Next seed uses seed+1',$('#seed').value=='209');
  ok('...and generates another puzzle',await until(()=>!$('#go').disabled)&&$('#name').textContent!=='10x10-glacier-cypress-banjo'&&/seed 209/.test($('#meta').textContent));
  ok('a new puzzle gets a new Play link (seed 209, its own name)',FRAG()===T()&&FRAG().includes('seed: 209')&&FRAG().includes('[name]\n'+$('#name').textContent)&&!FRAG().includes('glacier-cypress-banjo'));
  // empty seed = random: reports the seed it used
  $('#seed').value='';$('#go').click();await until(()=>!$('#go').disabled);
  ok('empty seed draws a random one and reports it',/seed \d+/.test($('#meta').textContent)&&$('#seed').value==='');
  // presets and custom
  $('#preset').value='8×8 (like B2)';$('#preset').dispatchEvent(new w.Event('change'));
  ok('choosing a preset fills the form',$('#rows').value=='8'&&$('#maxd').value=='2'&&$('#open').value=='50');
  $('#rows').value='9';$('#rows').dispatchEvent(new w.Event('input'));
  ok('editing a field switches to Custom',$('#preset').value=='Custom');
  // validation
  const bad=(id,val,rx,label)=>{const old=$('#'+id).value;$('#'+id).value=val;$('#go').click();const m=$('#status').textContent;const good=rx.test(m)&&$('#status').className=='err'&&!$('#go').disabled;$('#'+id).value=old;ok(label,good)};
  bad('rows','2',/Rows/,'rows out of range is rejected');
  bad('cols','abc',/Columns/,'non-numeric columns are rejected');
  bad('seed','-3',/Seed/,'negative seed is rejected');
  bad('seed','1.5',/Seed/,'fractional seed is rejected');
  bad('open','150',/open/i,'min open above 100 is rejected');
  $('#flo').value='60';$('#fhi').value='50';$('#go').click();ok('fill min > max is rejected',/Fill min/.test($('#status').textContent));$('#flo').value='50';$('#fhi').value='60';
  $('#maxd').value='1';$('#mind').value='2';$('#go').click();ok('min depth > max depth is rejected',/Min guess depth/.test($('#status').textContent));$('#mind').value='1';
  // stop
  $('#preset').value='12×12 (like D2)';$('#preset').dispatchEvent(new w.Event('change'));$('#seed').value='5';$('#go').click();$('#stop').click();
  ok('Stop ends the run and says so',$('#status').textContent=='Stopped.'&&!$('#go').disabled&&$('#stop').disabled);
  await sleep(300);ok('a stopped run never delivers a late result',$('#status').textContent=='Stopped.');
  // settings are remembered
  const ls=JSON.parse(w.localStorage.getItem('cvg'));ok('form is saved to localStorage',ls&&ls.rows=='12');
  // 'any' depth (exact search) works on a small board
  $('#rows').value='6';$('#cols').value='6';$('#maxd').value='any';$('#mind').value='0';$('#open').value='0';$('#sat').checked=false;$('#seed').value='9';$('#go').click();
  ok('max depth "any" generates',await until(()=>!$('#go').disabled)&&!$('#res').hidden&&/seed 9 /.test($('#meta').textContent)&&/depth 0–any/.test($('#meta').textContent));
  {// the same button on a local file: the link is a file: link and the message says it only opens on this device
    const c2=[],e2=[];const d2=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'file:///tmp/site/canal_view_generator.html',
      beforeParse(w2){w2.addEventListener('error',e=>e2.push(e.message));Object.defineProperty(w2.navigator,'clipboard',{value:{writeText:async t=>{c2.push(t)}}})}});
    const q=s=>d2.window.document.querySelector(s);
    q('#rows').value='5';q('#cols').value='5';q('#maxd').value='1';q('#mind').value='0';q('#open').value='0';q('#sat').checked=false;q('#seed').value='4';q('#go').click();
    ok('(page opened from a local file) generates',await until(()=>!q('#go').disabled)&&!q('#res').hidden&&e2.length==0);
    q('#share').click();await sleep(20);
    ok('...Share copies a file: link to the sibling notebook and warns that it only opens on this device',c2.length==1&&c2[0].startsWith('file:///tmp/site/canal_view_notebook.html#p=')&&/only opens on this device/.test(q('#status').textContent));
    d2.window.close()}
  {// ? clues toggle
    const e3=[];const mk=pre=>new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.org/',beforeParse(w3){w3.addEventListener('error',e=>e3.push(e.message));if(pre)w3.localStorage.setItem('cvg',JSON.stringify(pre))}});
    const dm=mk(),qd=dm.window.document,q=s=>qd.querySelector(s);
    ok('(? toggle) there is a toggle for ? clues, off by default, with the label',!!q('#qc')&&q('#qc').type=='checkbox'&&!q('#qc').checked&&/\? clues/.test(q('#qc').closest('label').textContent));
    ok('(? toggle) the default preset still matches with it off',q('#preset').value.startsWith('10×10'));
    q('#qc').checked=true;q('#qc').dispatchEvent(new dm.window.Event('input'));
    ok('(? toggle) switching it on makes the form Custom and is saved',q('#preset').value=='Custom'&&JSON.parse(dm.window.localStorage.getItem('cvg')).qc===true);
    q('#qc').checked=false;q('#qc').dispatchEvent(new dm.window.Event('input'));
    ok('(? toggle) switching it off again finds the preset again',q('#preset').value.startsWith('10×10')&&JSON.parse(dm.window.localStorage.getItem('cvg')).qc===false);
    q('#preset').value='8×8 (like B2)';q('#preset').dispatchEvent(new dm.window.Event('change'));
    q('#qc').checked=true;q('#seed').value='71';q('#go').click();
    ok('(? toggle) generating with it on finishes',await until(()=>!q('#res').hidden&&!q('#go').disabled)&&e3.length==0);
    const circ=[...qd.querySelectorAll('#board .clue')].filter(x=>x.textContent=='?').length,nums=qd.querySelectorAll('#board .clue').length-circ;
    const TX=q('#txt').value;
    ok('(? toggle) the board shows the ? clues as circles, next to the numbers',circ>=1&&nums>=5&&qd.querySelectorAll('#board .c').length==64);
    ok('(? toggle) the text has the ? in the board and records the setting and the count',TX.split('\n\n[')[0].split(/\s+/).filter(x=>x=='?').length==circ&&TX.includes('question_clues: true')&&TX.includes('? clues: '+circ));
    ok('(? toggle) the meta line and stats say ? clues are on and how many',/\? clues allowed/.test(q('#meta').textContent)&&q('#stats').textContent.includes(`(${circ} with ?)`)&&q('#stats').textContent.includes(`${circ+nums} clues of 64`));
    const h=q('#play').getAttribute('href'),back=dm.window.eval('boardStyle(linkDecode('+JSON.stringify(h.slice(h.indexOf('#p=')+3))+'),false)');
    ok('(? toggle) the Play link carries the same text, ? included',back===TX);
    q('#sol').click();ok('(? toggle) a ? is never shaded in the solution view',qd.querySelectorAll('#board .sh').length>10&&[...qd.querySelectorAll('#board .c')].every(c=>!(c.querySelector('.clue')&&c.querySelector('.sh'))));
    dm.window.close();
    // the saved setting comes back, and a last puzzle saved before this feature (no unknown list) still shows
    const dr=mk({rows:'8',cols:'8',maxd:'2',mind:'1',bias:'8',flo:'50',fhi:'60',open:'50',sat:true,qc:true,seed:'71'}),rq=dr.window.document;
    ok('(? toggle) a saved form with it on restores the checkbox',rq.querySelector('#qc').checked&&rq.querySelector('#preset').value=='Custom');
    dr.window.close();
    const CVe=require('../src/engine.js'),oldR=CVe.generate({rows:6,cols:6,seed:3,maxDepth:1});delete oldR.unknown;          // what an older page stored: no unknown list
    const dl=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.org/',beforeParse(w4){
      w4.localStorage.setItem('cvg-last',JSON.stringify({r:oldR,S:{rows:6,cols:6,minDepth:0,maxDepth:1,interestBias:0,fill:[.38,.52],avoidSaturated:false,minOpen:0},secs:1}))}});
    ok('(? toggle) a last puzzle saved before this feature (no unknown list, no setting) still shows',dl.window.document.querySelector('#res').hidden===false&&dl.window.document.querySelector('#board .clue')&&!/\? clues allowed/.test(dl.window.document.querySelector('#meta').textContent)&&dl.window.document.querySelector('#stats').textContent.includes(oldR.clues.length+' clues of 36'));
    dl.window.close();
  }
  ok('no script errors during the whole run',errs.length==0);
  console.log(fails?`\n${fails} FAILED`:'\nall UI tests passed');if(fails)process.exitCode=1;w.close();
})();
