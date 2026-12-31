// node build.mjs -> dist/index.html, the working copy with the presenter's notes. PUBLIC=1 -> dist/public.html without them.
// One file, no network: code, fonts and icon are inside. Fonts: fonts/<Name>-<weight>.woff2, used in src/show.js by the name;
// a variable font is Name-400-900.woff2, a font cut by alphabets is Name-700.latin.woff2 and Name-700.cyrillic.woff2.
import * as esbuild from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(fileURLToPath(import.meta.url)), at = p => path.join(ROOT, p), PUBLIC = process.env.PUBLIC === '1';
if (process.env.PUBLIC && !['0', '1'].includes(process.env.PUBLIC)) throw new Error('Use PUBLIC=1 for the public copy or PUBLIC=0 for the presenter.');
const { title, lang, icon, background } = (await import('./src/about.mjs')).default, esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const r = await esbuild.build({
  absWorkingDir: ROOT, entryPoints: [at('src/main.js')], bundle: true, format: 'iife', minify: true,
  write: false, target: 'es2022', legalComments: 'inline', metafile: true,
  loader: { '.mp3': 'binary', '.wav': 'binary', '.mp4': 'binary' },
  alias: { '#notes': at(PUBLIC ? 'src/no-notes.js' : 'src/notes.js') },
});
// Catch an accidental direct import even when the words never appear on screen.
if (PUBLIC && r.metafile.inputs['src/notes.js']) throw new Error('Public build imports src/notes.js. Use #notes.');
const modules = new Set(Object.values(r.metafile.outputs).flatMap(o => Object.keys(o.inputs).map(f => path.basename(f))));
const notices = new Set(['licenses/LICENSE-cinematic-deck', 'node_modules/three/LICENSE']);
for (const [file, licence] of Object.entries({
  'soft-shadow.js': 'scenewright', 'air.js': 'michaelheina-threejs-cinematic',
  'clear-water.js': 'clearwater', 'weather.js': 'rover-rally', 'see-through.js': 'rover-rally hash-without-sine', 'procedural-worlds.js': 'hash-without-sine',
})) if (modules.has(file)) for (const name of licence.split(' ')) notices.add('licenses/LICENSE-' + name);
const licences = [...notices].map(file => fs.readFileSync(at(file), 'utf8').trim()).join('\n\n');
const fonts = fs.readdirSync(at('fonts')).filter(f => /\.(woff2|ttf|otf)$/.test(f)).map(f => { const m = f.match(/^(.+?)-(\d{3})(?:-(\d{3}))?(?:\.[\w-]+)?\.(woff2|ttf|otf)$/); if (!m) throw new Error(`fonts/${f}: name it Name-700.woff2, Name-400-900.woff2 or Name-700.latin.woff2`); return `@font-face{font-family:"${m[1]}";font-weight:${m[2]}${m[3] ? ' ' + m[3] : ''};src:url(data:font/${m[4]};base64,${fs.readFileSync(at('fonts/' + f)).toString('base64')}) format("${{ woff2: 'woff2', ttf: 'truetype', otf: 'opentype' }[m[4]]}")}`; }).join('');
const html = `<!doctype html><html lang="${lang}" data-audience="${PUBLIC ? 'public' : 'presenter'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">
<template id="show-licenses">${licences.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</template>
<style>${fonts}html,body{margin:0;height:100%;overflow:hidden;background:#0c0b0a}#stage{position:fixed;inset:0;width:100%;height:100%;display:block}#loader{position:fixed;inset:0;display:grid;place-items:center;background:${background};transition:opacity .6s;z-index:9}#loader.off{opacity:0;pointer-events:none}#loader p{font:600 22px system-ui,sans-serif;margin:0 0 18px;color:#2a241d}#loader div{width:min(320px,60vw);height:4px;border-radius:2px;background:#0002;overflow:hidden}#loader-bar{display:block;height:100%;background:#A8431C;transform:scaleX(0);transform-origin:left}</style></head>
<body><canvas id="stage" role="img" aria-label="${esc(title)}"></canvas><div id="loader"><section><p>${esc(title)}</p><div><i id="loader-bar"></i></div></section></div><script>${r.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1')}</script></body></html>`;
const out = process.env.OUT || at(PUBLIC ? 'dist/public.html' : 'dist/index.html'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html); console.log(`${path.relative(process.cwd(), out)}  ${(html.length / 1048576).toFixed(2)} MB`);
