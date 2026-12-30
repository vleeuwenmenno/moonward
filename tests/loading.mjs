// The loading screen: progress, a slow connection and files that do not arrive.
// node tests/loading.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

// the server can hold files back, leave them out or change them, like a slow or broken connection
let hold = () => false, gone = () => false, change = (p, b) => b; const held = [], asked = {};
const release = (count = Infinity) => { for (const go of held.splice(0, count)) go(); };
const serve = async (path, body) => {
  asked[path] = (asked[path] || 0) + 1; if (hold(path)) await new Promise(r => held.push(r));
  return gone(path) ? null : change(path, body);
};
// ev is the plain one here: most of this file looks at a page without a game
const { cdp, crash, errors, finish, ok, raw: ev, shot, sleep, url } = await start({ serve });
const until = async (what, code) => { for (let i = 0; i < 600; i++) { if (await ev(code).catch(() => 0)) return ok(what, true); await sleep(50); } ok(what, false); };
const text = `document.getElementById('bootmsg')?.textContent`, again = `!document.getElementById('bootagain').hidden`, percent = `+document.getElementById('bootbar').getAttribute('aria-valuenow')`;
const open = async () => { release(); for (const k in asked) delete asked[k]; await cdp('Page.navigate', { url }); };
const isGame = p => /\.(js|css)$/.test(p), up = `!document.getElementById('boot')&&document.getElementById('menu').classList.contains('on')`;

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  // nothing but the page has arrived
  hold = isGame; await open(); await until('the loading screen shows before any script or style has arrived', `!!document.getElementById('boot')`);
  await sleep(500); await shot('0-empty');
  ok('it is really painted', await ev(`performance.getEntriesByType('paint').length>0`)); ok('no try again button yet', await ev(again), false);

  // files arrive one by one
  const seen = []; for (let i = 0; i < 200 && !await ev(up); i++) { release(1); await sleep(40); const p = await ev(`document.getElementById('boot')?${percent}:null`); if (p !== null) seen.push(p); if (i === 25) await shot('1-half'); }
  await until('the menu opens and the loading screen is gone', up); await shot('2-menu');
  ok('the bar only goes up', seen.every((p, i) => !i || p >= seen[i - 1])); ok('in many small steps', new Set(seen).size > 15); ok('nearly to the end; the last file starts the game at once', Math.max(...seen) >= 85);
  ok('every file was fetched once', Object.entries(asked).filter(([p, n]) => isGame(p) && n !== 1), []);

  // nothing arrives for a while
  await open(); await until('a new load starts', `!!document.getElementById('boot')`); await sleep(300); release(3); await sleep(16500);
  ok('a stalled load says so and offers to try again', [await ev(text), await ev(again)], ['Still waiting. Your connection seems slow.', true]); await shot('3-slow');
  release(1); await sleep(400); ok('the message goes when a file arrives', [await ev(`/^\\d+% · /.test(${text})`), await ev(again)], [true, false]);
  hold = () => false; release(); await until('the game still starts', up); ok('no errors so far', errors, []);

  // broken loads
  gone = p => p === '/js/belts.js'; await open(); await until('a missing script gives a message', `${again}&&${text}.startsWith('Part of the game did not arrive')`); await sleep(500); await shot('4-missing');
  gone = p => p === '/css/style.css'; await open(); await until('a missing style sheet too', `${again}&&${text}.startsWith('Part of the game did not arrive')`); await sleep(500); ok('and the message stays', await ev(again));
  gone = () => false; change = (p, b) => p === '/js/water.js' ? 'export const nothing=1;' : b; await open();
  await until('a script that does not fit the others gives the reason', `${again}&&${text}.startsWith('The game could not start: ')`); console.log('    ', await ev(text)); await sleep(500); await shot('5-mixed');
  change = (p, b) => b; await ev(`document.getElementById('bootagain').click()`); await sleep(300); await until('Try again loads the game', up);

} catch (e) { await crash(e); }
await finish();
