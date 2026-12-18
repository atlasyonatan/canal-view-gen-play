// Builds the standalone pages plus the index page in build/ from src/ (build/ is cleared first, gitignored, and is the artifact the tests run on).  Usage: node tools/build.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROOT, p)), { recursive: true }); fs.writeFileSync(path.join(ROOT, p), s); console.log(p, s.length, 'bytes'); };

// the navigation bar goes into every page, with that page's own tab marked
const nav = read('src/nav.html').replace(/\n$/, '');
// theme.js goes into every page's <head> (so a saved Light/Dark choice is applied before the first paint); the toggle button is in nav.html
const themejs = read('src/theme.js').replace(/\n$/, '');
if (themejs.includes('</script')) throw new Error('theme.js must not contain "</script"');
const page = (file, html) => {
  if (!html.includes('<!--NAV-->')) throw new Error(file + ' lost its <!--NAV--> marker');
  if (!html.includes('<!--THEME-->')) throw new Error(file + ' lost its <!--THEME--> marker');
  write('build/' + file, html.replace('<!--THEME-->', () => '<script id="theme">' + themejs + '</script>').replace('<!--NAV-->', () => nav.replace(`href="${file}"`, `href="${file}" aria-current="page"`)));
};

// link.js (puzzle text <-> link) is pasted into the notebook and the generator where they mark it, so each stays one file
const linkjs = read('src/link.js').replace(/\n$/, '');
const withLink = (file, html) => { if (!html.includes('/*LINK*/')) throw new Error(file + ' lost its /*LINK*/ marker'); return html.replace('/*LINK*/', () => linkjs); };

fs.rmSync(path.join(ROOT, 'build'), { recursive: true, force: true });
const engine = read('src/engine.js'), tpl = read('src/generator.template.html');
if (engine.includes('</script')) throw new Error('engine.js must not contain "</script"');
if (!tpl.includes('/*ENGINE*/')) throw new Error('generator.template.html lost its /*ENGINE*/ marker');
page('canal_view_generator.html', withLink('src/generator.template.html', tpl.replace('/*ENGINE*/', () => engine.replace(/\n$/, ''))));
// shared.css (palette, then board cells) is pasted into the pages that mark where, so each stays one file
const [palette, cells] = read('src/shared.css').split('/*--cells--*/\n').map(s => s.replace(/\n$/, ''));
const styled = p => { const s = read(p); if (!s.includes('/*PALETTE*/') || !s.includes('/*CELLS*/')) throw new Error(p + ' lost a style marker'); return s.replace('/*PALETTE*/', () => palette).replace('/*CELLS*/', () => cells); };
page('canal_view_notebook.html', withLink('src/notebook.html', styled('src/notebook.html')));
page('canal_view_rules.html', styled('src/rules.html'));
page('index.html', read('src/index.html'));
