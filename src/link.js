// Puzzle text <-> link, shared by the notebook and the generator (tools/build.js pastes this file where they say /*LINK*/).
const HDR=/^\[(spoiler:)?([a-z][a-z0-9_-]*)\]$/i;   // a whole line like [name] or [spoiler:generator-params]
// One board row as cell tokens. With spaces: "1 . 12 ?". Without: "1.(12)?" (one character per cell, (n) when a number has 2+ digits).
const rowTokens=l=>{l=l.trim();return(/\s/.test(l)||l.length<2?l.split(/\s+/):l.match(/\(\d+\)|./g)).map(t=>/^\(\d+\)$/.test(t)?t.slice(1,-1):t)};
// The text as board rows (tokens) plus the lines from the first [header] on. Code-fence lines are ignored.
function splitPuzzle(s){const all=s.trim().split(/\r?\n/).filter(l=>!l.trim().startsWith('```')),h=all.findIndex(l=>HDR.test(l.trim()));
  return{rows:(h<0?all:all.slice(0,h)).filter(l=>l.trim()).map(rowTokens),rest:h<0?[]:all.slice(h)}}
// The puzzle text with its board written compactly (no spaces) or spaced and aligned the way the generator writes it. Sections stay as they are.
function boardStyle(text,compact){const t=text.trim();if(t[0]=='{')return t;
  const{rows,rest}=splitPuzzle(t);if(!rows.length)return t;
  const cells=rows.map(r=>r.map(x=>/^\d+$/.test(x)?x:x=='?'?'?':'.')),w=Math.max(...cells.flat().map(x=>x.length));
  const b=cells.map(r=>compact?r.map(x=>x.length>1?'('+x+')':x).join(''):r.map(x=>x.padStart(w)).join(' ')).join('\n');
  return rest.length?b+'\n\n'+rest.join('\n'):b}
// Link form (what follows #p=): compact board, space -> +, line break -> /, and letters, digits and . - _ ! * ' ( ) : ? , left readable.
// Every other character is written as ~XX per UTF-8 byte (so [name] is ~5Bname~5D). The link holds no % at all: phones and chat apps
// unescape %25 or escape % again, which broke links; ~ is a character URLs never rewrite. A link that would end in punctuation gets a
// closing / so chat apps do not cut it off there.
const linkEncode=text=>{const s=[...boardStyle(text,true)].map(c=>c=='\n'?'/':c==' '?'+':/[A-Za-z0-9.\-_!*'():?,]/.test(c)?c:c=='~'?'~7E':encodeURIComponent(c).replace(/%/g,'~')).join('');
  return /[a-z0-9\/]$/i.test(s)?s:s+'/'};
// Percent-decoding that never throws, for the older links (#puzzle=, and #p= before ~XX). Some phones and chat apps turn %25 back into a bare %
// ("80%25/attempts" arrives as "80%/attempts"), which makes decodeURIComponent fail on the whole link. Only well-formed %XX runs are decoded;
// a stray % stays a %.
const percentDecode=s=>s.replace(/(?:%[0-9a-f]{2})+/gi,m=>{try{return decodeURIComponent(m)}catch{return m}});
// Link -> puzzle text. A link with a % is an older one; otherwise ~XX runs are decoded the same way (a stray ~ stays a ~).
const linkDecode=s=>(s.includes('%')?percentDecode(s.replace(/\+/g,'%20').replace(/\//g,'%0A'))
  :s.replace(/\+/g,' ').replace(/\//g,'\n').replace(/(?:~[0-9a-f]{2})+/gi,m=>{try{return decodeURIComponent(m.replace(/~/g,'%'))}catch{return m}})).replace(/\n+$/,'');
