// Gives every script and the style sheet an address that changes with its contents, and writes game/SHA256SUMS.
// Without this a browser can keep a few old scripts next to new ones after an update, and then the game does not start.
// node stamp.mjs          update game/index.html and game/SHA256SUMS; run it before every commit that touches game/
// node stamp.mjs --check  only say whether they are up to date
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, 'game'), check = process.argv.includes('--check');
const sum = data => createHash('sha256').update(data).digest('hex'), of = f => sum(readFileSync(join(root, f)));
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'SHA256SUMS').map(f => join(f.parentPath, f.name).slice(root.length + 1)).sort();
const version = f => `./${f}?v=${of(f).slice(0, 10)}`;

const page = readFileSync(join(root, 'index.html'), 'utf8');
const map = JSON.stringify({ imports: Object.fromEntries(files.filter(f => /^js\/.*\.js$/.test(f)).map(f => ['./' + f, version(f)])) });
let next = page.replace(/<script type="importmap">.*?<\/script>\n?/s, '').replace(/href="[^"]*css\/style\.css[^"]*"/, `href="${version('css/style.css')}"`);
next = next.replace(/<script type="module"[^>]*><\/script>/, `<script type="importmap">${map}</script>\n<script type="module" src="${version('js/main.js')}"></script>`);
if (!next.includes('importmap')) throw Error('the script tag of the game was not found in index.html');

const sums = files.map(f => `${f === 'index.html' ? sum(next) : of(f)}  ${f}`).join('\n') + '\n';
if (check) { const good = next === page && sums === readFileSync(join(root, 'SHA256SUMS'), 'utf8'); console.log(good ? 'up to date' : 'run node stamp.mjs'); process.exit(good ? 0 : 1); }
writeFileSync(join(root, 'index.html'), next); writeFileSync(join(root, 'SHA256SUMS'), sums);
