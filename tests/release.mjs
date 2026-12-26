// The rules for versions and notes (version.mjs), tried out in a temporary repository, and the build that stamp.mjs writes. No browser needed.
// node tests/release.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const top = join(import.meta.dirname, '..'), dir = mkdtempSync(join(tmpdir(), 'moonfarm-release-')); let failed = 0;
const ok = (name, good, got = '') => { if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : got); };
const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const put = (f, text) => writeFileSync(join(dir, f), text);
const log = (...list) => put('game/js/changelog.js', `export const RELEASES = ${JSON.stringify(list)};\nexport const GAME_VERSION = RELEASES[0].v;\n`);
const r = (v, ...texts) => ({ v, notes: texts.map(t => ['fix', t]) });
const run = (...a) => { const p = spawnSync('node', ['version.mjs', ...a], { cwd: dir, encoding: 'utf8' }); return { good: p.status === 0, text: p.stdout + p.stderr }; };
const passes = (name, ...a) => { const p = run(...a); ok(name, p.good, p.text); };
const fails = (name, say, ...a) => { const p = run(...a); ok(name, !p.good && p.text.includes(say) && p.text.includes('AGENTS.md'), p.text); };
const commit = m => { git('add', '-A'); git('commit', '-qm', m); };
const merge = b => { try { git('merge', '--no-commit', '--no-ff', b); } catch { /* conflicts are part of it */ } };

try {
  mkdirSync(join(dir, 'game/js'), { recursive: true }); cpSync(join(top, 'version.mjs'), join(dir, 'version.mjs')); git('init', '-qb', 'main');
  const A = 'The first change is here.', B = 'The second change is here.', C = 'The third change is here.', D = 'The fourth change is here.';
  put('game/a.js', '1'); commit('before versions');
  log(r(137, A)); fails('137 is taken', 'whole number above 137');
  log(r(138, A)); passes('the first release'); commit('138'); passes('and once it is committed');

  put('game/a.js', '2'); fails('a change without a version', 'Add { v: 139, notes: [...] }');
  log(r(138, A, B)); fails('a line added to an old version', 'already in the last commit with other notes');
  log(r(138, A)); put('game/new.js', '1'); put('game/a.js', '1'); fails('a new file is a change too', 'still 138'); rmSync(join(dir, 'game/new.js'));
  put('game/a.js', '1');
  for (const [name, f] of [['a document', 'README.md'], ['a test', 'tests/a.mjs'], ['a tool', 'tool.mjs']]) {
    mkdirSync(join(dir, 'tests'), { recursive: true }); put(f, 'x'); fails(`${name} alone needs a version`, `${f} changed since the last commit, but the version is still 138`);
    commit('forgot'); fails(`${name}: also when committed`, 'still 138'); git('reset', '-q', '--hard', 'HEAD^');
    mkdirSync(join(dir, 'tests'), { recursive: true }); put(f, 'x'); log(r(139, B), r(138, A)); passes(`${name} with a version`); commit('good'); passes(`${name}: and once it is committed`);
    git('rm', '-q', f); fails(`${name}: throwing it away is a change too`, 'still 139'); git('reset', '-q', '--hard', 'HEAD^');
  }
  // what stamp.mjs writes belongs to the change it was made for
  const html = (hand, made) => put('game/index.html', `${hand}/*sizes*/${made}/*/sizes*/${hand}<!--files-->${made}<!--/files-->${hand}`);
  html('a', '1'); log(r(139, B), r(138, A)); commit('139'); html('a', '2'); put('game/SHA256SUMS', '2'); passes('a stamp alone needs no version'); commit('stamp'); passes('also when committed');
  html('b', '2'); fails('the page around it does', 'game/index.html changed'); git('reset', '-q', '--hard', 'HEAD^^');

  // a branch against main counts every commit, also when the last one has a number
  git('switch', '-qc', 'gap'); put('doc.md', '1'); commit('forgot'); put('doc.md', '2'); log(r(139, B), r(138, A)); commit('139'); passes('the last commit is fine by itself');
  fails('a forgotten version earlier in the branch', 'There are 2 changes since main, but only 1 new release', 'main');
  put('doc.md', '3'); log(r(140, C), r(139, B), r(138, A)); fails('the change that is not committed counts too', 'There are 3 changes since main, but only 2', 'main');
  log(r(141, D), r(140, C), r(139, B), r(138, A)); passes('until every change has one', 'main'); commit('141'); passes('also when committed', 'main');
  git('switch', '-q', 'main'); git('branch', '-qD', 'gap');

  // two sides that only changed documents
  git('switch', '-qc', 'left'); put('l.md', '1'); log(r(139, B), r(138, A)); commit('left'); git('switch', '-q', 'main'); git('switch', '-qc', 'right'); put('r.md', '1'); log(r(139, C), r(138, A)); commit('right');
  merge('left'); log(r(139, B, C), r(138, A)); fails('a merge of two documents that keeps the number', 'already in');
  log(r(140, C), r(139, B), r(138, A)); passes('a merge of two documents, renumbered'); passes('and against the other branch', 'left'); commit('merge'); passes('and once it is committed'); passes('and then against the other branch', 'left');
  git('switch', '-q', 'main'); git('branch', '-qD', 'left', 'right');
  put('game/a.js', '2'); commit('forgot'); fails('a forgotten version in a commit', 'still 138'); git('reset', '-q', '--hard', 'HEAD^');

  put('game/a.js', '2');
  log(r(139), r(138, A)); fails('no notes', 'Version 139 has no notes');
  log(r(139, 'short'), r(138, A)); fails('a note that is no sentence', 'must be one sentence');
  log(r(139, A), r(138, A)); fails('the same note twice', 'twice');
  log(r(138, B), r(138, A)); fails('a number used twice', 'its own number');
  log(r(138, A), r(139, B)); fails('oldest on top', 'newest on top');
  log(r(139, B)); fails('an old release thrown away', 'Version 138 of the last commit is missing here');
  log({ v: 139, notes: [['oops', B]] }, r(138, A)); fails('an unknown kind', 'not a kind of note');
  put('game/js/changelog.js', '<<<<<<< HEAD\n'); fails('conflict markers', 'cannot be read');
  log(r(139, B), r(138, A)); passes('a good change'); git('switch', '-qc', 'one'); commit('one');

  // two branches that both took 139
  git('switch', '-q', 'main'); git('switch', '-qc', 'two'); put('game/b.js', '1'); log(r(139, C), r(138, A)); commit('two 139'); put('game/b.js', '2'); log(r(140, D), r(139, C), r(138, A)); commit('two 140');
  passes('a branch against main', 'main'); git('switch', '-q', 'main'); git('merge', '-q', '--no-ff', '--no-edit', 'one'); passes('a merge that changes nothing keeps the number');
  git('switch', '-q', 'two'); fails('the other branch sees that 139 is taken', 'already in main with other notes', 'main');
  merge('main'); log(r(140, D), r(139, C), r(138, A)); fails('a merge that drops a note', 'got lost in the merge');
  log(r(140, C, D, B), r(139, B), r(138, A)); fails('a merge that keeps a note twice', 'twice');
  log(r(140, C, D), r(139, B), r(138, A)); fails('a merge that keeps the number of one side', 'the version is still 140');
  log(r(141, D), r(140, C), r(139, B), r(138, A)); passes('renumbered on top of main'); passes('and against main', 'main');
  commit('merge'); passes('the finished merge'); git('switch', '-q', 'main'); git('merge', '-q', '--ff-only', 'two'); passes('main moved up to it');
  put('game/a.js', '9'); fails('the next change needs the next number', 'v: 142'); fails('an unknown branch', 'not a commit or branch', 'nowhere');

  // the build changes with anything in the game, and only then
  const copy = join(dir, 'copy'); mkdirSync(copy); cpSync(join(top, 'game'), join(copy, 'game'), { recursive: true }); cpSync(join(top, 'stamp.mjs'), join(copy, 'stamp.mjs'));
  const stamp = (...a) => spawnSync('node', ['stamp.mjs', ...a], { cwd: copy }).status, page = join(copy, 'game/index.html'), build = () => { stamp(); return readFileSync(page, 'utf8').match(/<meta name="build" content="([0-9a-f]{7})">/)[1]; };
  const first = build(); ok('stamping twice changes nothing', build() === first && stamp('--check') === 0);
  const edit = (f, a, b) => { const p = join(copy, 'game', f), old = readFileSync(p, 'utf8'); writeFileSync(p, a ? old.replace(a, b) : old + b); return () => writeFileSync(p, old); };
  for (const [name, ...e] of [['a script', 'js/water.js', '', '\n//'], ['the style sheet', 'css/style.css', '', '\n'], ['the page', 'index.html', 'Quick menu', 'Fast menu'], ['the icon', 'icon.svg', '', '\n']]) {
    const undo = edit(...e); ok(`${name}: the check asks for a stamp`, stamp('--check') === 1); ok(`${name}: another build`, build() !== first); undo(); ok(`${name}: the same build after undoing it`, build() === first);
  }
} catch (e) { failed++; console.log('FAIL', e.message, e.stderr || ''); }
finally { rmSync(dir, { recursive: true, force: true }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
