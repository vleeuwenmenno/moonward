// Gives every script and the style sheet an address that changes with its contents, tells the loading screen how big they are, and writes game/SHA256SUMS.
// Without this a browser can keep a few old scripts next to new ones after an update, and then the game does not start.
// It also writes the build, a short code that differs between any two copies of the game, also with the same version number (js/changelog.js).
// node stamp.mjs          update game/index.html and game/SHA256SUMS; run it before every commit that touches game/
// node stamp.mjs --check  only say whether they are up to date
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, 'game'), check = process.argv.includes('--check');
const sum = data => createHash('sha256').update(data).digest('hex'), of = f => sum(readFileSync(join(root, f)));
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'SHA256SUMS').map(f => join(f.parentPath, f.name).slice(root.length + 1)).sort();
const version = f => `./${f}?v=${of(f).slice(0, 10)}`;

const page = readFileSync(join(root, 'index.html'), 'utf8');
const map = JSON.stringify({ imports: Object.fromEntries(files.filter(f => /^js\/.*\.js$/.test(f)).map(f => ['./' + f, version(f)])) });
// The loading screen in index.html counts these sizes, and the preload links fetch every script at once instead of one import level at a time.
// The import map has to come before the first preload: older Safari ignores a map that arrives later.
const scripts = files.filter(f => /^js\/.*\.js$/.test(f)), style = 'css/style.css';
const sizes = JSON.stringify(Object.fromEntries([style, ...scripts].map(f => [f, statSync(join(root, f)).size])));
const tags = [`<script type="importmap">${map}</script>`, `<link href="${version(style)}" rel="stylesheet">`, ...scripts.map(f => `<link rel="modulepreload" href="${version(f)}">`), `<script type="module" src="${version('js/main.js')}"></script>`].join('\n');
const put = (text, from, to, body) => { const a = text.indexOf(from), b = text.indexOf(to); if (a < 0 || b < a) throw Error(`${from} was not found in index.html`); return text.slice(0, a + from.length) + body + text.slice(b); };
const filled = (sizes, tags) => put(put(page, '/*sizes*/', '/*/sizes*/', sizes), '<!--files-->', '<!--/files-->', tags);
// made from every other file and from the page without what is written here, so it never depends on itself
const build = sum(filled('', '') + files.filter(f => f !== 'index.html').map(f => of(f) + f).join('\n')).slice(0, 7);
const next = filled(`FILES=${sizes};`, `\n<meta name="build" content="${build}">\n${tags}\n`);

const sums = files.map(f => `${f === 'index.html' ? sum(next) : of(f)}  ${f}`).join('\n') + '\n';
if (check) { const good = next === page && sums === readFileSync(join(root, 'SHA256SUMS'), 'utf8'); console.log(good ? 'up to date' : 'run node stamp.mjs'); process.exit(good ? 0 : 1); }
writeFileSync(join(root, 'index.html'), next); writeFileSync(join(root, 'SHA256SUMS'), sums);
