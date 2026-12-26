// Checks that every change, also to documents, tests and tools, has a higher version and a changelog note (game/js/changelog.js). It changes nothing. See AGENTS.md.
// node version.mjs         against the last commit, or against its parents when there are no uncommitted changes. Also works in the middle of a merge
// node version.mjs main    against another commit or branch: run it before a branch goes into that one. It also counts: every commit on the way needs a release of its own
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname, FILE = 'game/js/changelog.js', PAGE = 'game/index.html', SUMS = 'game/SHA256SUMS', KINDS = ['new', 'better', 'fix'], LAST = 137; // the last version from before this check
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const maybe = (...a) => { try { return git(...a); } catch { return null; } };
const read = text => import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'));
const stop = list => { console.log(list.map(l => '- ' + l).join('\n') + '\nHow versions work: AGENTS.md'); process.exit(1); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), wrong = [];

let now;
try { now = await read(readFileSync(join(root, FILE), 'utf8')); } catch (e) { stop([`${FILE} cannot be read: ${e.message}. Look for a missing comma or conflict markers.`]); }
const { RELEASES, EARLIER = [], GAME_VERSION } = now;
if (!Array.isArray(RELEASES) || !RELEASES.length) stop([`${FILE} has no releases.`]);

// the list by itself
const seen = new Set();
const notes = (name, list) => {
  if (!Array.isArray(list) || !list.length) return wrong.push(`${name} has no notes. Add at least one line that says what changed for the player.`);
  for (const [kind, text] of list) {
    if (!KINDS.includes(kind)) wrong.push(`${name}: "${kind}" is not a kind of note. Use ${KINDS.join(', ')}.`);
    if (typeof text !== 'string' || text !== text.trim() || !/^.{10,140}$/.test(text) || !text.endsWith('.')) wrong.push(`${name}: "${text}" must be one sentence of 10 to 140 characters that ends with a full stop.`);
    if (seen.has(text)) wrong.push(`${name}: "${text}" is in the changelog twice.`); seen.add(text);
  }
};
RELEASES.forEach((r, i) => {
  if (!Number.isInteger(r.v) || r.v <= LAST) wrong.push(`"${r.v}" is not a version. Use a whole number above ${LAST}.`);
  if (i && !(r.v < RELEASES[i - 1].v)) wrong.push(`Version ${r.v} comes after ${RELEASES[i - 1].v} in the list. Every version has its own number, with the newest on top.`);
  notes(`Version ${r.v}`, r.notes);
});
for (const e of EARLIER) notes(e.date, e.notes);
if (GAME_VERSION !== RELEASES[0].v) wrong.push('GAME_VERSION must be the version of the first release.');

// against what was there before
const arg = process.argv[2], merging = !arg && maybe('rev-parse', '-q', '--verify', 'MERGE_HEAD');
if (arg && !maybe('rev-parse', '-q', '--verify', arg + '^{commit}')) stop([`${arg} is not a commit or branch.`]);
// the files that differ between two commits, or between a commit and the files on disk. What stamp.mjs writes belongs to the change it was made for and never counts by itself
const byHand = text => text.replace(/(\/\*sizes\*\/)[^]*?(\/\*\/sizes\*\/)/, '$1$2').replace(/(<!--files-->)[^]*?(<!--\/files-->)/, '$1$2');
const pageAt = ref => { try { return byHand(ref ? execFileSync('git', ['show', `${ref}:${PAGE}`], { cwd: root, encoding: 'utf8', stdio: 'pipe' }) : readFileSync(join(root, PAGE), 'utf8')); } catch { return null; } };
const changes = (a, b) => [...new Set([...git('diff', '--name-only', '--no-renames', a, ...b ? [b] : [], '--').split('\n'), ...b ? [] : git('ls-files', '--others', '--exclude-standard').split('\n')])]
  .filter(f => f && f !== SUMS && (f !== PAGE || pageAt(a) !== pageAt(b)));
const refs = arg ? [arg] : merging ? ['HEAD', merging] : changes('HEAD').length ? ['HEAD'] : git('log', '-1', '--format=%P').split(' ').filter(Boolean);
const bases = [];
for (const ref of refs) {
  const text = maybe('show', `${ref}:${FILE}`), list = text ? (await read(text)).RELEASES : [];
  bases.push({ name: arg || (ref === 'HEAD' ? 'the last commit' : ref.slice(0, 7)), list, top: list[0]?.v ?? LAST, files: changes(ref) });
}
const next = Math.max(LAST, ...bases.map(b => b.top)) + 1;
const some = list => list.slice(0, 3).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
const lost = b => b.list.filter(o => !same(RELEASES.find(r => r.v === o.v), o)).map(o => RELEASES.some(r => r.v === o.v)
  ? `Version ${o.v} is already in ${b.name} with other notes. Leave that one as it is, and give your own change the next free number, ${next}.`
  : `Version ${o.v} of ${b.name} is missing here. ${arg ? `Merge ${arg} first` : 'Put it back'}, and number your own changes from ${next}.`);
// in a merge one side keeps its numbers, and the notes of the other side may have moved to higher ones
const numbered = bases.filter(b => b.list.length);
if (numbered.length && !numbered.some(b => !lost(b).length)) wrong.push(...lost(numbered[0]));
for (const b of numbered) for (const [, text] of b.list.flatMap(r => r.notes)) if (numbered.length > 1 && !seen.has(text)) wrong.push(`"${text}" from ${b.name} got lost in the merge. Put it back under a number of its own.`);
if (bases.length && bases.every(b => b.files.length) && RELEASES[0].v < next) wrong.push(`${some(bases[0].files)} changed since ${bases.map(b => b.name).join(' and ')}, but the version is still ${RELEASES[0].v}. Add { v: ${next}, notes: [...] } on top of RELEASES in ${FILE}.`);
// a branch can end on a higher number and still hold a commit without one. Commits from before the changelog cannot be counted, and a merge is not a change of its own
if (arg) {
  const own = git('rev-list', '--no-merges', `${arg}..HEAD`).split('\n').filter(c => c && maybe('cat-file', '-e', `${c}:${FILE}`) !== null && changes(c + '^', c).length).length;
  const count = own + (!maybe('rev-parse', '-q', '--verify', 'MERGE_HEAD') && changes('HEAD').length ? 1 : 0), added = RELEASES.filter(x => x.v > bases[0].top).length;
  if (added && added < count) wrong.push(`There are ${count} changes since ${arg}, but only ${added} new release${added > 1 ? 's' : ''}. Every commit needs a version and a note of its own: add a release for the ones that were forgotten.`);
}

if (wrong.length) stop(wrong);
console.log(`Version ${GAME_VERSION}: ${bases.some(b => !b.files.length) || !bases.length ? 'nothing changed' : `higher than ${bases.map(b => `${b.top} of ${b.name}`).join(' and ')}, with ${RELEASES[0].notes.length} note${RELEASES[0].notes.length > 1 ? 's' : ''}`}.`);
