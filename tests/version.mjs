// The version in the menus and the changelog of the main menu, on a desktop and three phone sizes, with mouse, keyboard and touch.
// node tests/version.mjs [screenshot folder]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, ok, shot, sleep, tap } = await start();

const size = async (width, height, phone) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: !!phone }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: !!phone }); await sleep(250); await ev(`gm.touchy=${!!phone};U.hud()`); };
const key = async (k, code = k) => { const o = { key: k, code, windowsVirtualKeyCode: { Escape: 27, Enter: 13, ArrowDown: 40, ArrowUp: 38 }[k] || k.toUpperCase().charCodeAt(0), ...(k === 'Enter' ? { text: '\r' } : k.length === 1 ? { text: k } : {}) }; await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...o }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); await sleep(60); };

try {
   const { EARLIER, GAME_VERSION, RELEASES } = await import('../game/js/changelog.js');
  const want = `Version ${GAME_VERSION} · build ${readFileSync(join(import.meta.dirname, '..', 'game', 'index.html'), 'utf8').match(/name="build" content="(\w+)"/)[1]}`, back = '[data-m="view:main"]', log = '[data-m="view:log"]';
  const store = () => ev(`return JSON.stringify(Object.entries(localStorage).sort())`), farm = () => ev(`return JSON.stringify({...gm.S,last:0})`), text = sel => ev(`return document.querySelector(${JSON.stringify(sel)})?.textContent??null`);
  // everything has to be on the screen, not cut off sideways, and large enough to touch
  const fits = (sel, all) => ev(`const bad=[];for(const e of document.querySelectorAll(${JSON.stringify(sel)})){const r=e.getBoundingClientRect();if(!r.width)bad.push('hidden '+e.textContent);if(r.left<0||r.right>innerWidth+.5||${!!all}&&(r.top<0||r.bottom>innerHeight+.5))bad.push(e.textContent.slice(0,30)+' '+[r.left,r.top,r.right,r.bottom].map(Math.round));if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)bad.push('cut off: '+e.textContent.slice(0,30));if(e.tagName==='BUTTON'&&r.height<44&&!e.closest('#quick,#settings'))bad.push('small '+e.textContent);}return bad`);
  const top = () => ev(`return document.querySelector('#loglist').scrollTop`), focus = () => ev(`return document.activeElement.id||document.activeElement.dataset?.m||''`);
  const swipe = async (x, a, b) => { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: a }] }); for (let i = 1; i <= 10; i++) { await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: a + (b - a) * i / 10 }] }); await sleep(16); } await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400); };

  ok('the version is not the save format', [GAME_VERSION >= 138, await load().then(() => ev(`return V.VERSION`))], [true, 7]);
  for (const [name, w, h, phone] of [['desktop', 1440, 900], ['phone', 390, 844, 1], ['small', 320, 568, 1], ['landscape', 844, 390, 1]]) {
    const hit = phone ? tap : click;
    await size(w, h, phone); await load(); await ev(`localStorage.clear();gm.touchy=${!!phone}`); await load(); const empty = await store(), fresh = await farm();
    ok(`${name}: starts on the main menu, no changelog`, [await ev(`return document.title`), await text('#menu h1'), await ev(`return !document.querySelector('#loglist')`)], ['Moonward', 'Moonward', true]);
    ok(`${name}: the main menu shows the version`, await text('#menu .ver'), want); ok(`${name}: it is on the first screen`, await fits(`#menu .ver,${log}`, true), []); ok(`${name}: the menu fits`, await fits('#menu :is(.mbox,button)'), []); await shot(`${name}-menu`);

    await hit(log); ok(`${name}: the changelog opens with the same version`, [await text('#menu h1'), await text('#menu .ver')], ['Changelog', want]);
    ok(`${name}: newest first, nothing left out`, await ev(`return [...document.querySelectorAll('#loglist h2')].map(e=>e.textContent)`), [...RELEASES.map((r, i) => `Version ${r.v}${i ? '' : ' this version'}`), ...EARLIER.map(e => e.date)]);
    ok(`${name}: every note is there`, await ev(`return [...document.querySelectorAll('#loglist li span')].map(e=>e.textContent)`), [...RELEASES, ...EARLIER].flatMap(r => r.notes.map(x => x[1])));
    ok(`${name}: Back, the title and the list are on the screen`, await fits('#menu :is(.loghead button,h1,.ver,#loglist)', true), []); ok(`${name}: no line is cut off`, await fits('#loglist :is(h2,li,b,span,p)'), []); await shot(`${name}-changelog`);
    ok(`${name}: only the list scrolls`, await ev(`const m=document.querySelector('#menu'),l=document.querySelector('#loglist');return [m.scrollHeight<=m.clientHeight+1,l.scrollHeight>l.clientHeight,l.clientHeight>150]`), [true, true, true]);
    if (phone) await swipe(w / 2, h * .8, h * .4); else { await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: w / 2, y: h / 2, deltaX: 0, deltaY: 300 }); await sleep(400); }
    const a = await top(); ok(`${name}: ${phone ? 'a swipe' : 'the wheel'} scrolls`, a > 50, true); await shot(`${name}-changelog-scrolled`);
    if (!phone) { ok('the list has the keyboard focus', await focus(), 'loglist'); await key('ArrowDown'); await sleep(400); ok('and the arrow keys scroll it', await top() > a); }
    await ev(`const l=document.querySelector('#loglist');l.scrollTop=1e6`); ok(`${name}: the last note can be read`, await ev(`const l=document.querySelector('#loglist').getBoundingClientRect(),e=[...document.querySelectorAll('#loglist li')].at(-1).getBoundingClientRect();return e.bottom<=l.bottom`));
    await hit(back); ok(`${name}: Back returns to the menu, with the focus on Changelog`, [await text('#menu h1'), await focus()], ['Moonward', 'view:log']);
    if (!phone) { await key('Enter'); ok('Enter opens it', await text('#menu h1'), 'Changelog'); await key('Escape'); ok('Escape goes back', [await text('#menu h1'), await focus()], ['Moonward', 'view:log']); await key('Escape'); ok('Escape on the menu does nothing', await text('#menu h1'), 'Moonward'); }
    await hit('[data-m="view:settings"]'); ok(`${name}: Settings of the main menu`, await text('#menu .ver'), want); await shot(`${name}-menu-settings`); await hit(back);
    ok(`${name}: looking around saved nothing and left the farm alone`, [await store(), await farm()], [empty, fresh]);

    // the game does not run while its page is looked at, so a change in the save would come from the menus
    await hit('[data-m="view:new"]'); await hit('[data-m="new:1"]'); await ev(`S.landed=S.stepped=S.blasted=1;U.hud()`); await sleep(100);
    await hit('#bset'); ok(`${name}: the quick menu shows the version`, await text('#quick .ver'), want); ok(`${name}: it fits`, await fits('#quick,#quick .ver', true), []); await shot(`${name}-quick`);
    await hit('[data-q="more"]'); ok(`${name}: the Settings window too`, [await text('#gamever'), await ev(`return U.isOn('settings')`)], [want, true]);
    const header = id => ev(`const p=document.getElementById('${id}'),bar=p.querySelector('.winhead'),b=bar.querySelector('.close'),r=b.getBoundingClientRect(),h=bar.getBoundingClientRect(),a=p.getBoundingClientRect();
      return [Math.abs(h.left-a.left-p.clientLeft)<1,Math.abs(h.width-p.clientWidth)<1,Math.abs(h.top-a.top-p.clientTop)<1,
        Math.abs(r.top+r.bottom-h.top-h.bottom)<3,r.width>=44&&r.height>=44,b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),p.scrollWidth<=p.clientWidth+1]`);
    const good = Array(7).fill(true);
    ok(`${name}: every window has one named close control and an icon, and the map only the control`, await ev(`return [...document.querySelectorAll('.panel')].filter(p=>p.id==='map'?p.querySelector('.winhead')||p.querySelectorAll('button[data-close][aria-label]').length!==1:p.querySelectorAll('.winhead button.close[aria-label]').length!==1||!p.querySelector('.winhead img.i')).map(p=>p.id)`), []);
    ok(`${name}: settings header`, await header('settings'), good); await shot(`${name}-settings-top`);
    await hit('#mall');
    ok(`${name}: mute reaches both switches`, await ev(`return [...document.querySelectorAll('#mixer button')].map(b=>b.ariaPressed)`), ['false','false']);
    await hit('#mixer [data-pref="mm"]');
    await hit('[data-pref="steady"]');
    ok(`${name}: levels and preferences persist`, await ev(`const m=document.querySelector('#mv');m.value=.25;m.dispatchEvent(new Event('input'));return [S.ma,S.mm,S.steady,m.nextElementSibling.textContent,JSON.parse(localStorage.moonfarm_preferences).mv]`), [0,0,1,'25%',.25]);
    await hit('#defaults');
    ok(`${name}: defaults leave this farm intact`, await ev(`return [S.mv,S.sv,S.steady,S.landed,gm.slot]`), [.6,.7,0,1,1]);
    await ev(`document.getElementById('settings').scrollTop=1e5`);
    ok(`${name}: header after scrolling`, await header('settings'), good);
    await ev(`const title=document.querySelector('#settings h2');title.textContent='Automatic atmospheric gas separator #1234567890'`);
    ok(`${name}: a long title leaves Close reachable`, await header('settings'), good);
    await ev(`document.querySelector('#settings h2').textContent='Settings'`);
    if (phone) await hit('#settings .close');
    else {
      await key('ArrowDown');
      ok('keyboard focus is visible on Close', await ev(`const b=document.querySelector('#settings .close');b.focus();return b.matches(':focus-visible')&&getComputedStyle(b).outlineStyle!=='none'`));
      await key('Enter');
    }
    ok(`${name}: Close dismisses Settings`, await ev(`return !U.isOn('settings')`));
    await ev(`gm.st='base';M.P.in=null;const W=await import('/js/world.js');M.P.x=W.ITEMS.print.x;M.P.y=W.ITEMS.print.y+24;S.up.printer=1;S.bag={ironbar:3};U.panel('craft');U.hud()`);
    await shot(`${name}-printer`);
    ok(`${name}: printer header`, await header('craft'), good);
    ok(`${name}: Add all aligned with backpack`, await ev(`const b=document.querySelector('#ctop [data-x="shall"]').getBoundingClientRect(),g=document.querySelector('#ctop [data-box="bag"]').getBoundingClientRect();return b.height>=44&&Math.abs(b.left-g.left)<1&&Math.abs(b.right-g.right)<1&&b.top>=g.bottom`));
    if (phone) {
      await at('#ctop [data-x="shall"]');
      await shot(`${name}-printer-action`);
    }
    await hit('#ctop [data-x="shall"]');
    ok(`${name}: Add all transfers the stack and updates the action`, await ev(`return [S.mat.ironbar,!!S.bag.ironbar,!!document.querySelector('#ctop [data-x="shall"]')]`), [3,false,false]);
    await key('Escape'); ok(`${name}: Escape closes printer`, await ev(`return !U.isOn('craft')`));
    await ev(`U.panel('settings')`);
    await ev(`document.querySelector('#gamever').scrollIntoView({block:'end'})`); await sleep(60); ok(`${name}: it fits there`, await fits('#gamever', true), []); await shot(`${name}-settings`);
    await hit('#showFarm');
    ok(`${name}: active slot and autosave`, [await text('#slotinfo'),await text('#saveState')], ['Slot 1 of 3','Autosave on · this browser']);
    await shot(`${name}-settings-save`);
    await ev(`gm.canSave=false;V.saveInfo()`);
    ok(`${name}: no false autosave promise`, (await text('#saveState')).includes('unavailable'));
    await ev(`gm.canSave=true;V.saveInfo()`);
    await hit('#tomenu'); ok(`${name}: also with a farm to continue`, await fits(`#menu .ver,${log}`, true), []); await shot(`${name}-menu-farm`); const saved = await store(); ok(`${name}: the farm is saved in format 7, without a game version`, await ev(`const d=JSON.parse(localStorage.moonfarm_1);return [d.v,/GAME_VERSION|changelog/.test(localStorage.moonfarm_1)]`), [7, false]);
    await hit(log); await hit(back); ok(`${name}: the changelog leaves a saved farm alone`, await store() === saved); await hit('[data-m="play:1"]'); ok(`${name}: and the farm goes on`, await ev(`return gm.started&&S.landed`), 1);
  }
  // a late answer from the host draws the menu again: that must not close the page
  await ev(`await (await import('/js/menu.js')).showMenu('main')`); await tap(log); await ev(`const m=await import('/js/menu.js');m.showMenu(gm.menuView)`); ok('drawing the menu again keeps the changelog open', await text('#menu h1'), 'Changelog');
  ok('no errors', errors, []);
} catch (e) { await crash(e); }
await finish();
