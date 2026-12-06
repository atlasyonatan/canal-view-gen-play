// Builds the two standalone pages plus the index page in build/ from src/ (build/ is cleared first, gitignored, and is the artifact the tests run on).  Usage: node tools/build.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); console.log(p, s.length, 'bytes'); };

fs.rmSync(path.join(ROOT, 'build'), { recursive: true, force: true });
const engine = read('src/engine.js'), tpl = read('src/generator.template.html');
if (engine.includes('</script')) throw new Error('engine.js must not contain "</script"');
if (!tpl.includes('/*ENGINE*/')) throw new Error('generator.template.html lost its /*ENGINE*/ marker');
write('build/canal_view_generator.html', tpl.replace('/*ENGINE*/', () => engine.replace(/\n$/, '')));
write('build/canal_view_notebook.html', read('src/notebook.html'));
write('build/index.html', read('src/index.html'));
