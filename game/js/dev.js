// js/dev.js - developer / testing tools (open with the backtick key or from Settings)
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ALL, CYCLE, DAY, ITEMN, TECH, airMax, fitN, powerCap, waterCap } from './data.js';

const ordered = () => ALL.slice().sort((a, b) => (ITEMN[a] || a).localeCompare(ITEMN[b] || b));

export function devRender() {
  const el = $('devinfo');
  if (!el) return;
  const cur = (gm.devItem && ALL.includes(gm.devItem)) ? gm.devItem : (ALL.includes('iron') ? 'iron' : ALL[0]);
  const opts = ordered().map(k => `<option value="${k}"${k === cur ? ' selected' : ''}>${ITEMN[k] || k}</option>`).join('');
  setHTML(el, `<button class="close" data-close aria-label="Close" title="Close">✕</button><h2>Dev tools</h2>
<p class="note">Testing shortcuts. Changes are saved to this farm.</p>
${gm.devMsg ? `<p class="devmsg">${gm.devMsg}</p>` : ''}
<h3>Coins</h3>
<div class="devrow"><input id="devcr" type="number" min="0" step="1" value="${Math.floor(gm.S.cr || 0)}" aria-label="Coins"><button class="go" data-dev="coins">Set coins</button></div>
<h3>Spawn item into backpack</h3>
<div class="devrow"><select id="devitem" aria-label="Item to spawn">${opts}</select></div>
<div class="devrow"><input id="devqty" type="number" min="1" step="1" value="${Math.max(1, +gm.devQty || 1)}" aria-label="Amount to spawn"><button class="go" data-dev="spawn">Spawn</button><button data-dev="spawn:1">+1</button><button data-dev="spawn:8">+8</button><button data-dev="spawn:64">+64</button></div>
<h3>Cheats</h3>
<div class="devgrid">
<button data-dev="power">Fill battery</button>
<button data-dev="water">Fill water</button>
<button data-dev="air">Fill suit air</button>
<button data-dev="unlock">Unlock all research</button>
<button data-dev="day">Skip to daytime</button>
<button data-dev="night">Skip to night</button>
</div>
<p class="note">Battery ${Math.floor(gm.S.power || 0)}/${Math.floor(powerCap())} kWh · Water ${Math.floor(gm.S.water || 0)}/${Math.floor(waterCap())} · Suit ${Math.ceil(gm.oxy || 0)}s</p>`);
  const sel = $('devitem');
  if (sel) sel.onchange = () => { gm.devItem = sel.value; };
  const qty = $('devqty');
  if (qty) qty.onchange = () => { gm.devQty = Math.max(1, Math.floor(Number(qty.value) || 1)); };
}

export function devAct(cmd) {
  const val = id => Math.max(0, Math.floor(Number(($(id) || {}).value) || 0));
  const say = t => { gm.devMsg = t; };
  if (cmd === 'coins') { gm.S.cr = val('devcr'); say(`Coins set to ${gm.S.cr}.`); return true; }
  if (cmd === 'spawn' || cmd.startsWith('spawn:')) {
    const k = $('devitem') ? $('devitem').value : (gm.devItem || 'iron');
    const want = cmd === 'spawn' ? Math.max(1, val('devqty')) : Number(cmd.split(':')[1]);
    if (!ALL.includes(k)) { say('Pick an item first.'); return false; }
    gm.devItem = k;
    const room = Math.max(0, fitN(k, 'bag'));
    const add = Math.min(want, room);
    if (add < 1) { say(`No room in the backpack for ${ITEMN[k] || k}.`); return false; }
    gm.S.bag[k] = (gm.S.bag[k] || 0) + add;
    say(`Spawned ${add} × ${ITEMN[k] || k}.` + (add < want ? ` Only ${add} fit.` : ''));
    return true;
  }
  if (cmd === 'power') { gm.S.power = powerCap(); gm.cut = false; say(`Battery filled (${Math.floor(powerCap())} kWh).`); return true; }
  if (cmd === 'water') { gm.S.water = waterCap(); say(`Water filled (${Math.floor(waterCap())}).`); return true; }
  if (cmd === 'air') { gm.oxy = airMax(); gm.warned = 0; say('Suit air refilled.'); return true; }
  if (cmd === 'unlock') { let n = 0; for (const t in TECH) if (!gm.S.tech[t]) { gm.S.tech[t] = 1; n++; } say(n ? `Unlocked ${n} research projects.` : 'All research is already unlocked.'); return true; }
  if (cmd === 'day' || cmd === 'night') { const c = Math.floor((gm.S.t || 0) / CYCLE); gm.S.t = c * CYCLE + (cmd === 'day' ? 10 : DAY + 10); say(cmd === 'day' ? 'Moved to daytime.' : 'Moved to night.'); return true; }
  return false;
}
