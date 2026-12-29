# Phase 5 · Digital storage

**Build a searchable stockroom inside the base.** A terminal sees only drives reachable over purple cables through one powered controller. Nothing reads nearby chests. The player carries supplies to the lab and printers as before. Automation still needs a physical route at each end.

Design for the logistics branch, save v7. Names below are proposed game keys unless identified as existing. Paths are relative to game/js except where noted. Deliver one checkpoint at a time, test and commit it separately, then pause for play feedback. No Phase 6 work in these commits.

## First ten minutes

Assume the player has finished Sorting, Industrial chest and Press, has prepared materials and can power a printer. Times are play targets, not a timer.

1. **0–2 min.** Bring six Tech and six Advanced packs to the lab. Study Digital storage. The unlock card lists the entire working kit. No second research cliff before the first deposit.
2. **2–4 min.** Print controller, rack, 1K drive, terminal and one batch of purple cables. Collect them. Place the controller near the existing power line, rack by the factory and terminal beside the printer. Use Build or drag, move the ghost, confirm ✓ or cancel ✕.
3. **4–6 min.** Wire controller to room power with a normal yellow cable. Join controller to rack and rack to terminal with purple cables. Insert the drive. Four empty bay outlines become one lit bar and three Insert buttons. The terminal reports 0 / 1,024.
4. **6–8 min.** Bring mixed stacks from a chest. Store plates and wafers, search “plate”, take five and load the local printer. A second terminal by the lab sees the changed total. A chest remains cheaper and works through a blackout.
5. **8–10 min.** With supplies ready, study Data ports. Feed finished plates through a belt and input hatch. Watch the same count rise. Export plates via an output hatch to a buffer chest. Pull the drive and see the incoming item wait. Reinsert to resume.

The first drive holds less bulk than a silo. It earns its cost by pooling many small stacks, allowing search at several workstations and moving a collection intact. Keep ice reserves and emergency parts in passive chests. No wireless backpack, outdoor data endpoints, starter freebies, global craft payment, remote Build or auto-dump.

## Unlock and prices

Add Digital to tree.js BRANCH in violet. TECH tuples use branch, tier, count, prerequisites, description and title. costOf in data.js charges the count **per** adjacent tier. ui.js doX('res') spends from the bag, four seconds per pack. Append projects, preserve existing IDs and lesson order. Map each project to its first unlocked item in both tree.js techIcon and guide.js TIC.

| TECH key and title | Needs | Tier × count | Actual cost and full-speed time | GATE targets |
|---|---|---|---|---|
| digital · Digital storage | silo, sorting, press | 3 × 6 | 6 Tech + 6 Advanced, 48 s | dctrl, drack, dterm, dcable, disk1 |
| dataio · Data ports | digital | 3 × 4 | 4 Tech + 4 Advanced, 32 s | din, dout |
| density4 · 4K drives | digital | 3 × 5 | 5 Tech + 5 Advanced, 40 s | disk4 |
| density16 · 16K drives | density4, centrifuge | 4 × 4 | 4 Advanced + 4 Deep space, 32 s | disk16 |
| density64 · 64K drives | density16 | 4 × 6 | 6 Advanced + 6 Deep space, 48 s | disk64 |

Sorting already requires Routes and Hatches. Silo requires Vault and Locker. Press ensures the alloy path. Deep space packs need Centrifuge, so defer uranium until 16K. No requirement to build a rig or run a continuous printer. The costs bracket existing sorting and silo (4 each), rtg (6 each) and belt4 (5 each at tier 4). Even two stacks of six fit the starter bag.

Use ordinary RECIPES with one cost level. P = ironbar, C = copperbar, W = wafer, A = talloy, G = glass. Size in world units. Each device and blank occupies one inventory cell, ONE and STK=1 (repeatable, unstackable). No new DIM. Only dcable stacks, 8 in bag and 64 elsewhere, STK=4 printed together. Power is continuous nominal demand, charged at controller.

| Key and name | Size | Cost per print | kW | Limit / use |
|---|---|---|---|---|
| dctrl · Data controller | 16×16 | 4 P + 2 C + 4 W + 2 A | 1 | Exactly one per live component |
| drack · Drive rack | 16×16 | 4 P + 2 C + 2 W | 0.25 | Four physical bays |
| dterm · Storage terminal | 16×12 | 2 P + 2 W + 1 G | 0.25 | One nearby operator |
| dcable · Data cable | endpoint pair | 1 C + 1 W for four | 0 | 90 units per piece |
| din · Import port | 16×16 | 2 P + 1 C + 2 W | 0.25 | One shared intake clock |
| dout · Export port | 16×16 | 2 P + 1 C + 2 W | 0.25 | One shared output clock |
| disk1 · Blank 1K drive | bay | 4 W + 2 C | 0 | 1,024 items |
| disk4 · Blank 4K drive | bay | 3 blank disk1 + 2 A | 0 | 4,096 items |
| disk16 · Blank 16K drive | bay | 3 blank disk4 + 4 A | 0 | 16,384 items |
| disk64 · Blank 64K drive | bay | 3 blank disk16 + 8 A | 0 | 65,536 items |

All five devices are repeatable floor objects, indoors only on reachable room floor like extra printers. Use fitsOut delegating to fitsIn, including belt, door, wall, object and path checks. Snap ports to 8 units so each edge lines up with two hatch tiles, others to 4. No standalone drive placement. No device or fan-out cap beyond space and power. No special pole, wall terminal, data relay, network name or new currency.

### Balance checks against source

- The kit costs **10 P, 7 C, 13 W, 2 A, 1 G** and leaves two purple cables. Add 1 P if printing four yellow cables. data.js RECIPES prices a silo at 4 A + 2 G + 4 W. chests.js capacities and data.js maxN give it up to 4,096 stackable units. Four 1K drives match that. One 64K costs 108 W, 54 C and 38 A including its smaller blanks. No giant intermediate stack required.
- data.js RIG and MACH give ideal continuous output of 10 ore/min per ore rig and 3.75 plates, ingots, wafers or glass/min per electric furnace (7.5 before version 277). One grinder does 12/min, one press 6/min. Kit needs 31 furnace cycles (496 s), three grinder cycles (15 s), two press cycles (20 s). These are separate workloads, before travel, depleted patches and power limits.
- Research adds 6 potatoes, 6 wafers, 6 copper ingots, 6 strawberries, 6 glass and 6 alloy per data.js sci2/sci3 recipes. Five kit prints take 40 s and 48 kWh. Twelve pack prints add 96 s and 115.2 kWh. Lab adds 12 kWh. sim.js sim, runPrint and machines.js XDEF use 72 kW per active printer for 8 s and 15 kW for research. Stocking up matters.
- data.js genOf, CORE, capOf and DAY give 6/15 kW clean peak solar, 12/30 kW steady RTG, 20 kWh core, 60/200 kWh batteries and 360 s of night (720 s since version 282, so the energy a night needs is twice what this paragraph says). Kit alone uses 1.5 kW or 9 kWh/night, 12 kWh with both ports. One 12 kW RTG can cover ports plus kit, a 4 kW rig, 1.5 kW furnace, 0.2 kW sorter and three aired rooms at 0.3 kW each (8.6 kW). An 8 kW oxygen refill or 72 kW print needs margin or batteries. Only connected supply counts.

## Connections, power and moving parts

**Two different graphs.** Keep world.js regrid, relink, flood, count, sync and sim.js links responsible for electricity. Purple edges never enter S.wires, S.pipes, gm.LINK or gm.NETS. Water and battery membership stay unchanged.

- Only dctrl is a normal yellow plug among these devices. Require an actual yellow path to 'base' (gm.LINK), including via poles. It may plug straight into its own room using existing cableLen to base. Draw a visible yellow socket on the controller when this short link overlaps its sprite. Do not auto-add any data object through indoorB. A separate shelter or isolated generator grid cannot run room machinery. Point players to the room connection.
- Filter world.js plugs, nodeAt, reach and relink's separate-grid loop, render.js arrange and ui.js powerPanel loose count. Exclude passive data devices like chests from electrical grids and targets. Clicking one with yellow must not silently select base. Keep real yellow cables subject to tooLong, stretch and existing pole range. Show both ranges with distinct labels when placing a controller.
- Purple connects any two distinct data devices, undirected, one edge per pair. Any device forwards data. No base, pole, battery, tank, hatch, chest, wire crossing or adjacent tile conducts it. Use mid and cableLen for exact centre distance ≤ CABLE (90), no wall shortcut. A farther room needs another useful endpoint in between.
- Add gm.wire.data and task 'dwire'. Match input.js connect, linkAt, linkJobs, linksLeft, putAway and sim.js rectOf/begin/finish. Highlight only valid ends. Draw purple drawRange circle on hover, after first tap and during placement/move. Open ground walks without clearing start. Same start deselects. Reject duplicates including reversed queued links. Second valid tap queues a 0.6 s walk-up job at second end. Recheck both objects, distance, bag and duplicates at finish, then debit one and append pair together. Stay in hand until unqueued stock reaches zero, Done or Escape. No debit for a dropped job.
- New data graph helper in digital.js builds an ID map, adjacency and components using one visited set. Include isolated devices. Sort by numeric object ID, bays 1–4. Cycles and redundant paths count once. Rebuild on load, add/remove, confirmed move, cable change or bay edit. Invalidate power authorization on electrical relink. Never scan all edges for each item.
- Zero controllers means disconnected. Two or more means **all digital access in that component locks**, even if only one has power. Allow joining with warning “Joining these networks will lock both controllers”. No election or copying. Unplug the bridge to recover. Each split recomputes membership from physical bays. No controller retains a former rack's counts.
- Device screen lists each purple neighbour by name and ID with **Disconnect** for that edge. Context menu adds **Unplug data** for all incident purple edges, separate from yellow Unplug. Use ui.js near/use. Recheck reach and bag space for entire refund. Picking up via use('take') requires empty rack, returns device and every attached yellow and purple cable together. Keep hatch tiles and their bits in place. Picked ports forget settings. No recycling devices for materials.
- input.js dragItem mutates real positions. At startMove suspend that device, all incident data edges and its port binding until finishMove. Use the same rule on invalid ghosts. Draw stretched links red using current positions. Never let an unconfirmed port interact at either location. Recompute remaining components as a real split, so an alternate path can keep running. Keep pickup and inventory commands disabled on the moving object. Confirm preflights all broken yellow and purple refunds **before** clearing gm.arr. On failure keep ghost cancellable. Retain in-range edges, refund others once, then relayout. Cancel restores original geometry and links. No rewind of elapsed simulation. save.js settled serializes original position and original attached edges during drag.
- Charge each base-linked controller 1 kW even alone or in conflict. Add other device loads only for a unique linked controller in that component, even when full or idle. A suspended controller has no service load. Sum once into d.data in kWh/s (kW / 60) before sim.js sim computes use. Include in forecast fixed load and powerPanel uses. gm.wants and gm.draws already scale demand. Show actual / nominal kW. In sim.js traceFlow attribute each controller’s actual draw to its yellow node for wire animation without charging gm.useNow again. No separate battery withdrawals.
- Enable reads and writes only after sim has evaluated current demand, with valid membership, gm.S.power > 0, !gm.lampsOff and gm.pace > 0. Clear stale authorization on topology or slot change until next power evaluation. Use paceFor unchanged (3 kWh reserve, 2% stop, 20% restart). Port clocks use working seconds. Manual clicks are immediate while online. Offline, hide contents, show installed capacity as unavailable and allow mechanical drive removal/insertion and filter editing. No item decay.

## Saves and ownership

Keep save.js VERSION=7. fresh supplies additive fields. merge accepts current v7 farms without them and keeps rejecting older versions. Do not revive store/wstore, which merge strips on some inputs. Existing term and wterm are shops. Leave slot keys, host protocol, export, position and clock intact.

| Saved location | Exact representation and defaults |
|---|---|
| S.dataLinks | [] of pairs like ["g3","g12"], lower numeric ID first |
| S.nextDrive | 1 initially, next unused positive safe integer, only increases |
| S.drives | {} keyed by decimal ID, e.g. "17" maps to {tier:"disk1",items:{ironbar:21,ice:2}} |
| S.objs | Existing {id,k,x,y,w,h,e:0,dust:0} via S.nid++ for each device. Controller and terminal need no extra fields |
| Rack object | bays:[null,null,null,null], each occupied entry a numeric drive ID |
| Port object | r:[{m:"any",l:[]}] for din, r:[{m:"items",l:[]}] for dout. Both have credit:0 in [0,1]. No other stock or job |
| S.bag, chest.items, salvage.items | A formatted drive is a single key such as "disk@17" with value 1. Corresponding layout entry uses that same key and n:1 |

**Blank versus formatted.** A printer makes interchangeable blank items. Printing, cancelling, hatching or carrying blanks works normally. First insertion formats exactly one blank and allocates its ID. Formatted drives retain ID even when empty. No mutable per-instance keys in ALL, ITEMN, recipes, dev spawner or sorter search. Use a strict disk@ followed by canonical positive decimal digits for tokens. Only resolve via the current farm's registry.

1. Each record has exactly one owner, either one bay or one token in bag, chest or salvage. No other positive references. Registry owns the contents, never a second copy of the shell. Layouts, highlights, gm.hand, totals and animations own nothing.
2. Drives accept only **MATS, ice, KEYS, PACKS, BELTS, cable, pipe, dcable, hin, hout, fout, wpass, split, merge, pmerge, sort, under and pole**. Use a single allowlist from data.js and existing piece names. These are bulk goods. Exclude blanks, formatted media, all gear, buildings, upgrades and one-offs. No nesting or hidden singleton affecting made/lvl/elsewhere. Physical solar panels can still be tracked in a chest by Phase 6.
3. Counts are positive safe integers, zeros deleted, sum ≤ tier capacity. One item uses one unit. Store only sparse counts. Never serialize used, total, free, owner index, graph, selections or reservations. Aggregate by summing installed records in that component. A dirty cache may accelerate display, but all commits consult real drives.
4. Validate candidate save before replacing gm.S. Accept missing new fields together on old v7. If present, check shapes, IDs, monotonic counter, ownership, allowed locations including no tokens in bits or printer boxes, counts, tiers, bays, port rules/credit and distinct legal edges with real in-range endpoints. **A damaged network never locks the player out of the farm** (changed in review; the first draft refused the whole save). Before repairing, keep the untouched raw save as a backup under its own key and tell the player. Then repair without inventing anything: a drive record without an owner goes into a salvage crate, a drive with two owners keeps the first in a fixed order (bay, bag, chest, salvage) and loses the other references, a token without a record is removed, an illegal link is dropped and refunded as cable, and a counter that is too low is raised. Contents are never changed; a drive over capacity keeps its goods and only accepts withdrawals. Report each repair in one message. Refuse only a save that is not a readable v7 farm, as today. Ignore stale layout references, rebuild from owners. Keep raw slot untouched on failure in menu.js startLoad and main.js imp.
5. resetActors clears IDs, drag, hand, open panel, graph, port index, power validity and pending commands even if two farms use ID 17. Rebuild before catchUp. Test merge twice, copySave/import, host and browser slots. Measure UTF-8 save size in fixtures against the historical 256 KiB host budget. Do not assume an acknowledged host write or truncate a farm.

### Make identity work in existing grids

- data.js maxN gives tokens 1, dim defaults to 1×1. Resolve icon by record tier before spr/ic caching. In ui.js boxGrid, handBar, showHand and itemTip show e.g. “1K #17 · 23 / 1,024”. Badge the filled shell. Keep raw tokens out of labels. Exclude blanks and dcable from canPlace and buildPanel's generic STK loop. Add explicit cable tool. No ground ghost for media.
- tidy currently iterates ALL twice. Include local token keys from both counts and old layout in both passes, removing stale entries. Chest ownership uses chests.js bindChest/currentChest and chestGrid<ID>. A token still in hand counts against source capacity. Pin hand to actual owner ID and farm, cancel on rebind/close. Never derive ownership from x,y.
- Allow bag ↔ chest, salvage to bag and within-box reposition. Recheck source identity, count, destination and capacity before changing layouts in clickCell/sendCell. No swaps involving tokens, no split, sink, trash, generic feed, dev source, printer, shelter, hopper, gear or hold. Guard canSwap, xfer, toSink, doX bulk shortcuts and BOX.ok including machines.js xprinter's anyItem. Keep ordinary items working. Add tokens to salvall explicitly. Drop to invalid zone returns hand without transfer.
- belts.js output selection must skip tokens **before** taking even from plain chests or an Anything filter. Continue looking for eligible stock. A chest with a token is nonempty for pickup. Blank drives can travel physically, never digitally. Prevent a full chest gaining a new stack behind a held item by checking usedCells on the prospective counts, including the held source, before a cross-box click. Revalidate in sendCell too.
- At faint, before sim.js rebuilds bag from ALL, move every formatted bag token once to salvage.js dropCrate near the collapse position, including any held token. Ordinary loss and credit penalty stay unchanged. Use the returned crate location in rescue text. If placement would fall back to an obstructed location, retain those tokens through bag rebuild instead and say so. Extract the candidate search from dropCrate into a dry run using free. Require a walkable interaction spot within 20 units on the same side, including for a nearby existing crate. Commit only once. In ui.js settle trim ordinary goods first so a token stays in the bag if there is no safe site. Never orphan a token. clearCrates removes only empty crates. Never use give overflow for voluntary transfers.
- **Return to blank** on an empty formatted bag drive replaces the token with one blank of its tier and deletes only that record. Confirm with its ID. Never reuse ID. Refuse if any contents remain. Only blanks can be upgraded via existing printer recipes and machines.js startPrint. No loaded drive refund, trash, disassembly or automatic merging. To upgrade, move goods through terminal and bag, eject empty, return to blank, print. No powered operation consumes a token.

### Integration boundaries

Keep dependency direction simple. digital.js accepts farm and IDs, has no DOM or save side effects and exports the following responsibilities. digital-ui.js handles controls and calls save/hud only after a result. Pass power status from sim and geometry from world, avoiding a second copy of either calculation.

| Proposed entry point | Returns or changes |
|---|---|
| validateDigital(farm) | Checks the candidate without touching active farm or caches |
| rebuildDigital(farm, movingId) | Replaces transient membership, ordered bays, counts and port tile lookup |
| dataDemand(linkedIds) | Returns base kW and per-controller breakdown before pace |
| dataStatus(deviceId) | Returns reason, controller ID, device counts, installed capacity, accessible totals and power |
| moveDrive(source, destination, expectedKey) | Checks exact owners and performs format, move, eject or return to blank |
| transfer(deviceId, direction, key, limit, endpoint) | Returns actual quantity and reason. Endpoint identifies bag session and optional cell, or hatch tile. No generic inventory argument |

## Transfer contract

Use one synchronous service in digital.js. Never register combined stock as BOX, a virtual slot, a chest or a mutable port.from. A preview returns counts and a reason. It grants no right to spend. Every command uses current farm, exact object ID and item key, never a filtered row number or captured count map.

1. Resolve the live source and destination again. For a person, require same open panel/session, same object, no move, and rectDist ≤ 22. Open at ≤ 18 after walking as in sim.js finish('chest'). For a hatch, verify tile, type, orientation and adjacent port. Check power, component, rules and clock where applicable.
2. Check requested positive integer, source availability and destination fit. Plan all per-drive deltas before debiting. Fill in rack ID then bay order, withdraw in reverse so the newest high-numbered bays empty first. For a specific drive upgrade, disconnect other racks and remove other drives from this rack first. No automatic redistribution.
3. Apply source debit and destination credit as one plain synchronous mutation with no yield, save, redraw, callback or further fallible check between them. Stage affected values first. Failure changes neither counts nor owner nor clock expenditure. Remove zero entries. Invalidate derived counts, clear successful selection, reconcile affected layouts. Save once after a manual commit. Simulation uses existing autosaves, never one save per bit.
4. Commands execute in event order on the game thread. Each sees previous commits. One panel visible per player. Opening B invalidates A's pending gestures. Two valid requests against the last item can yield only one success. No persistent locks. Independent browser tabs writing the same save remain unsupported.

| Action | Required checks and exact mutation |
|---|---|
| Insert | Choose empty bay and exact bag token or blank tier. Verify ownership. Remove one from bag, allocate record and advance counter only for a blank, set bay. No implicit exchange. |
| Eject | Verify expected bay ID and fitN(token,'bag') ≥ 1. Clear bay and add matching token to bag. Contents unchanged. Full bag leaves it mounted. |
| Chest or crate | Check bound owner and empty fitting destination. Delete source token and add same key once. No record edits. Clear empty salvage via clearCrates. |
| Store | Source is selected bag stack, including its held portion exactly once. Cap by current bag count, selected quantity and free units. Debit bag and add planned counts. For a partially accepted held stack, put remainder back in bag by clearing hand and tidying. |
| Take | Cap by live stock and fitN(k,'bag'). For a targeted drop also cap by room in that matching stack or empty cell. Debit drives and credit bag. Never spill to salvage or replace another item. |
| Import | Require exact waiting bit at p=1 and free unit. Remove that bit and add one unit to a mounted drive. |
| Export | Require empty output hatch tile. Debit one selected unit and create exactly one S.bits[tile]={k,p:0}. Now it belongs to the belt even if power fails. |

For buttons 1 and 8 use “up to” and show actual quantity. All means the selected kind that fits, across bag stacks or drives. Shift or drag moves at most one visible stack (8 on a digital row). Zero transfer shows reason. A source that vanished cancels. Never debit another key if results reordered. A hand is a view of counts, never escrow. Do not allow an unrelated Take or Eject to fill a slot hidden by a held item. Finish or cancel hand first.

**Conservation oracle.** In closed transfer tests sum per key in actual physical count maps, bits, buffered rigs and every drive record once, including detached ones. Exclude layouts, hand, cached totals and references. Check formatted ID set and one owner after each action. Count blanks plus formatted shells by tier for format/unformat. Account separately for production, consumption, intentional faint losses and recipe conversion. A pull before import leaves the bit waiting if no other drive fits. A pull after import carries that unit. There is no intermediate tick.

## Physical interfaces

Use existing 8-unit hatch tiles. A port has **zero buffer**. No transfer to an adjacent belt, machine, terminal or chest without the right hatch. Example routes:

- Furnace output hatch → belt → hin facing din. Sort off unwanted ore upstream.
- dout behind hout → belt → hin facing chest or printer. A filter hatch can replace hout. Existing printer input rules still decide what enters. A full printer eventually fills the line back to the port.

**Geometry.** Index four occupied tiles per port at placement. belts.js portAt checks the index before existing chest/machine logic. Expose a tagged input or output capability even offline. pieceDirs accepts hin only for inputs and hout/fout only for outputs, keeping machine and chest behavior. Recheck on rotation, move and pickup. Unbound hatches wait. A later valid neighbour can use that tile. Never persist a pointer to a device.

**Rate.** Each port earns one transfer per working second (60/min), shared by all its hatches. Before go in each moveItems substep add substep seconds × gm.pace to online credit, cap at 1. Use 1e-9 tolerance. Retain overflow beyond 1 from this substep only if the clock started below 1 and immediately succeeds. Otherwise discard overflow. Subtract one only on success, clamped to zero. This prevents fractional frame times from slowing a saturated line. Frozen during outage or disconnect. Blocked ports bank at most one. Use S.hat[tile].c and EVERY[feeds(tile)] unchanged for export hatch spacing. Normal outgoing line therefore allows 30/min, Mk II–IV up to 60/min per port. hin has no extraction timer. Rate into din depends on the actual upstream line. Add ports for parallel lines.

**Rules.** Reuse belts.js MODESF and extract letsOut as a predicate shared with sorter.js. Chosen is a whitelist, All but chosen excludes, Anything accepts all eligible goods. Empty Chosen stops. Empty exclusion accepts all. Import starts Anything. Export starts Chosen with no selection to prevent draining stock. Apply each edit immediately via sorterPanel-style chips using found, no separate Apply. Allow editing offline. Show only eligible keys. Filter hatch rule intersects port rule, never overrides it.

**Order in moveItems.** Advance existing bits normally. When go reaches a ready hin facing din, leave it on its tile for a dedicated import pass after keys.forEach(go). Then run digital export before the ordinary extraction loop, excluding those tagged outputs from ordinary extraction. Process each digital output hatch timer exactly once, even for hatches skipped after another wins. Tick h.c in real seconds as today, independently of credit. For a tagged output, use the same cooldown and busy updates as the existing extraction loop without touching .from. Reuse go's normal handling for bits already on output tiles. No newly exported bit moves twice.

- Imports before exports. Within each direction visit ports by ascending object ID and their attached hatch tiles by increasing numeric y then x. Skip blocked candidates, stop after first success per port. Earlier ports win scarce space or stock and may starve later ports. State this in help. Prefer a single port plus existing splitters, mergers or priority mergers for sharing. No new priority editor.
- Export first available allowed key in Chosen selection order, otherwise fixed data.js ALL order. Skip stock rejected by fout. Existing smart hatch blackout still applies. If hatch is occupied, never draw more. An empty hatch can stage one visible item even without a belt ahead. Changing rules never recalls a dispatched bit.
- Wrong item, full storage, no drive, absent controller, conflict or blackout leaves incoming bit unchanged at the end of hin. No rerouting or automatic disposal. liftBelt already returns the piece and gives the bit with ordinary refund rules. A physical recirculation loop may run forever at rated pace and conserves items.
- Keep beltStep's early exit correct. Credit advancing toward 1 must count as busy if another substep could enable a transfer. Mark a successful transfer busy too. Preserve rig work, smart routing and normal cooldowns. Use the same path online and away.

### Eight hours away and performance gates

sim.js catchUp caps at 28,800 sim(1) calls. Let existing away rules decide power, growth, production and travel. No second offline calculation. At Mk IV expect up to 172,800 belt substeps. Persist credits, hatch cooldowns, bits and drive counts. No offline UI, sounds, pulses, per-unit arrays or history. At steady power with ample belts, one saturated port from zero credit can move at most 28,800 units. One initially empty 1K drive stops at 1,024 without an export.

- Build component membership in O(devices + edges) plus sorting. Cache ordered bays, total used/free and sparse counts per component, update via committed deltas, rebuild on membership changes. Keep port adjacency lists dirty on setPiece, turn, liftBelt, layRun, device edits and load. No full graph or inventory scan per frame or blocked bit. No cost proportional to 65,536. Use live record checks on chosen deltas.
- Benchmark same Chromium/profile settings, three runs, median wall time on same machine. Compare identical 800 moving bits, Mk IV, with and without 8 racks × 4 drives, 2 terminals, 4 import and 4 export ports recirculating, each drive holding mixed goods. Budget ≤ 10% added catch-up time and ≤ 1 ms added p95 sim work per live frame over 60 s. Measure timing outside the ordinary test timeout in separate runs if needed. HANDOFF's ~32 s is historical, not a measured baseline here.
- Also time idle full and disconnected networks for 8 h. Assert zero graph rebuilds during steady simulation. Refresh open counts on change at most 5 Hz, immediately after manual input, retaining focus and scroll. Render one row per positive key. Avoid import-cycle startup reads of data.js from new modules.

## Screens and controls

One reusable #digital panel in game/index.html. Reuse ui.js panel, goBack, fitWin, winHome, hud and context stats. Register in input.js startMove's close list too. Preserve pinned Dev. Give devices original 8×8 icons and world sprites with purple sockets, four bay lamps, inward/outward arrows and separate yellow controller plug. Add name and status text beyond color.

Desktop rack (about 640 px):

    Drive rack #8                   Online   1,896 / 5,120    ✕
    1  [1K] #17   [########--]   872 / 1,024   [Eject]   Backpack
    2  [4K] #21   [###-------] 1,024 / 4,096   [Eject]   [1K][  ][  ][  ]
    3  Empty                                   [Insert]  [  ][  ][  ][  ]
    4  Empty                                   [Insert]
    [Connections 2]   Controller #3 · Terminal #9

Phone rack (390 × 844):

    Rack #8       Online                 ✕
    1,896 / 5,120 items · 2/4 bays
    1  1K #17  872 / 1,024         [Eject]
       [#################---]
    2  4K #21  1,024 / 4,096       [Eject]
       [#####---------------]
    3  Empty                      [Insert]
    4  Empty                      [Insert]
    Backpack       [1K][  ][  ][  ]
    [Connections 2]

Insert opens an inline list of bag drives with tier, ID or Blank, usage and Cancel. Select one to commit. Eject goes straight to bag. Drag a bag drive to a bay or tap drive then empty bay. Drag occupied bay to free bag slot as an alternative. Shift-click a drive to insert into first empty bay or eject. No automatic deposit on insertion. Keep drive detail and Eject usable offline. Rack total is local.

Desktop terminal (about 760 px):

    Storage terminal #9    Online · 1,896 / 5,120 items     ✕
    [Search stock…             ×]   [All][Materials][Build][Other]
    Network stock                         Backpack 3/8
    [plate] Iron plate      1,800          [Fe8][Si4][Cu2][   ]
    [wafer] Silicon wafer      96          [   ][   ][   ][   ]
    Iron plate · 1,800 available           [Store here]
    [Take 1] [Take 8] [Take all]           [Connections 1]

Phone terminal:

    Terminal #9   Online                 ✕
    1,896 / 5,120     [Connections 1]
    [Search stock…                     ×]
    [All] [Materials] [Build] [Other]
    Iron plate                     1,800
    Silicon wafer                     96
    Backpack 3/8       [Store here]
    [Fe8] [Si4] [Cu2] [   ]
    [   ] [   ] [   ] [   ]
    Iron plate · 1,800 available
    [Take 1]     [Take 8]     [Take all]

- Show network totals across current component only. Reuse dev.js found and export sortOf for groups. Empty query sorts by displayed name. Match by name/key with existing typo fallback, intersect with group and positive stock. Search never hides backpack. Selecting stock arms Take. Selecting bag arms Store with corresponding 1, 8, All buttons. All affects only selected kind. No selection shows “Choose stock to take or a backpack item to store”.
- Reuse boxGrid('bag'), clickCell, handBar and putBack. Handle special drop targets before main.js pointerup falls through to slotAt. A bag hand tapped or dragged onto Store here deposits held amount. Right-click half and touch Put half back use existing hand. Shift-click sends one stack. Drag or tap a stock row then a bag slot for up to eight. Digital selection is a transient key, never gm.hand with a fake BOX. Cancelled drag, Escape, panel change, range loss or power loss clears selection and returns any hand. No follow-up synthetic click after drag.
- At ≤ 600 px use a single column within viewport safe areas, 8 px side margins, 44 px minimum controls, 16 px search input, normal title close and sticky action strip. Stock scrolls vertically. Use dev.js sideways drag or 350 ms hold on touch so scrolling does not take goods. With keyboard or very short viewport, let body scroll, hide no controls, use visual viewport height and keep search visible. Escape clears search first, then selection, then closes. Enter selects first match without spending. Never replace focused input on hud refresh.
- Controller shows “Controller #3 · Online”, “1 rack · 2 drives · 1 terminal · 1 in · 1 out”, “1,896 / 5,120 items”, “2.0 / 2.0 kW”, direct neighbours and Disconnect buttons. No stock actions. Connections expands inline on every device. Port shows direction, rule summary, nominal and power-adjusted items/min ceiling, limiting hatch and current reason. Reuse sorter.js sorterCmd interaction, with object ID instead of gm.sortK. No free access via context stats.

### State copy

Use first applicable service state, then operation-specific hint. Keep capacity visible apart from status. Counts below are placeholders. Buttons for blocked actions show their reason.

| Condition | Text |
|---|---|
| Removed, rebound or too far | “Cannot reach that device” and close |
| Moving | “Moving · data links paused” |
| Isolated non-controller / cabled without controller | “Disconnected · add a data cable” / “No controller on this line” |
| Conflict | “Two or more controllers · disconnect one” |
| Missing yellow path / waiting for power evaluation | “Connect controller to base power” / “Checking power…” |
| Blackout | “No power · items safe” |
| Locked capacity | “5,120 capacity unavailable” for known installed capacity, “Capacity unavailable” if no rack visible |
| No rack / no drive | “Connect a drive rack” / “Insert a drive” |
| Live / brownout | “Online” / “Low power · ports at 42%” |
| Empty / full | “No items stored” / “Storage full · take items or add a drive” |
| Search miss / stale selection | “Nothing found” / “Item no longer available” |
| Invalid goods / blocked hand | “Only bulk items go into storage” / “Put down the held item first” |
| No fit / incompatible slot | “Backpack full” / “Choose an empty or matching slot” |
| Manual result | “Stored 5 iron plates” / “Took 5 iron plates”, append “ · storage full” or “ · backpack full” when clipped by fit |
| No media / no bay / stale bay | “Bring a drive in your backpack” / “All four bays occupied” / “Bay changed · choose again” |
| Token restriction / blank action | “Carry drives by hand to a rack or chest” / “Empty the drive first” / “Return drive #17 to blank?” |
| Rack removal / refund | “Eject all drives first” / “Make room for the device and cables” |
| Placement / cable tool | “Place on clear base floor” / “Choose a data device” / “Choose the other end” |
| Invalid link | “Already connected” / “Too far · add a data device” / “Device gone” / “No data cable in backpack” |
| Missing or orphan hatch | “Add an input hatch” / “Add an output hatch” / “No compatible port here” |
| Filter / stock | “Nothing chosen yet” / “Filtered · iron ore waiting” / “No matching stock” |
| Flow | “Waiting for input” / “Charging transfer” / “Output blocked” / “Importing” / “Exporting” |
| Rescue | “Drives left in a salvage crate at (x, y)” / “No safe crate site · drives kept” |

Use existing pieceState messages for downstream belt and wall problems. On import failure prefer actual port reason over generic “no room”. Display local bay usage offline without exposing item lists.

## Checkpoints and proof

Use the repository's headless pattern in tests/storage.mjs (disposable profile, local HTTP, CDP, fail on exceptions). No project task runner. Run each with `timeout 118 node tests/<name>.mjs`. Use separate files for long timing cases. At each checkpoint play the new interaction by mouse at 1440×900 and touch at 390×844. Record changed files, tests, timings and gaps. Chromium touch emulation cannot establish Safari behavior. Keep early prototypes playable in Dev without asking normal players to buy incomplete hardware.

**5A · Rack and portable media, Dev playground.** Place a rack, insert two blank 1K drives, move the rack, eject, put one in a chest and recover it. No stock access yet. Expose only these two new items through Dev until 5C, with GATE set to the still unavailable digital project. No inaccessible recipes in the printer. Include the device and drive lesson in the playground when obtained, with both control variants. Do likewise for links in 5B. Reuse these lessons in 5C.

- Add digital.js identity, validation and bay helpers, digital-ui.js rack and device panel, save.js fresh/merge, state.js and sim.js resetActors/faint. Implement the grid safeguards above in data.js, ui.js, main.js, machines.js, belts.js and salvage.js. Add drack to data.js SIZE/PART, world.js fitsOut/plugs/relink, input.js startPlace/pick/startMove, sim.js rectOf/begin/finish/update, render.js drawObj, ui.js panel/hud/menuHTML/use/statsOf, game/index.html and game/css/style.css. Use that same device path for later endpoints.
- New tests/drives.mjs seeds two same-tier records with distinct contents. Assert exact IDs and totals across every gesture, hot pickup refusal, full/held bag, invalid swap, dev drop, plain and filtered chest extraction, settle, faint with held drive, inaccessible crate fallback, salvage Take all and empty-only return. Old v7, missing/duplicate owners, token in bit, overcapacity, unknown key (each repaired as described, with the raw backup kept), stale layout, slot switch with same IDs and export/reload. Regress storage, air, dev, belts.

**5B · Controller and purple links, Dev playground.** Place two controllers and two racks, watch capacity and kW change on wiring, conflict and recovery. No player-facing unlock until stock is usable.

- Extend digital.js graph, world.js reach/nodeAt/stretch/relink, input.js connect/dragItem/finishMove, main.js Build drag selector and click/hand drop, dev.js LINKS/toGround, render.js drawWires/drawRange/arrange, sim.js wire tasks/sim/forecast, ui.js buildPanel/handBar/powerPanel/use and digital-ui.js connections.
- New tests/data-links.mjs covers 90 and just over, reversed queued duplicate, stretched pole and device, cancel, save mid-move, confirm with insufficient/sufficient refund space, deleted endpoint, empty bag, persistent tool and Done, split ring, joining two powered controllers and unplugging one. Test isolated shelter, grid, no free power from purple, no shared water, base draw at full/half/zero pace. Regress tanks, power, world.

**5C · First working network and unlock.** Ship Digital storage with all five kit recipes, 1K, multiple racks and searchable terminals. No ports or higher tiers required for a useful base.

- Add terminal transfer service and UI above. Wire data.js SPR/ITEMN/INFO/TAG/RECIPES/STK/ONE/RGRP/TECH/GATE, tree.js BRANCH/techIcon, guide.js TIC/LES/uiFor/held and handbook.js topics/fact. Reuse dev.js found/sortOf, main.js pointer and keyboard handlers. Add PC/touch lessons for kit, cable and media with distinct new LES IDs. Update Storage, Power, running out of air and belt help. Repeat recipes, icons, lessons and Field Guide changes with every later unlock.
- New tests/terminal.mjs pays exact packs, prints kit, places it, stores across 1,023/1,024/1,025, takes across drives, checks 7/8 bag stack and full bag, disallowed singleton and no lab/printer access. Exercise search caret, scrolling, tap, half, drag cancellation, Shift, range close, pinned Dev, two clients requesting last item, stale terminal after switch, blackout/restart and copy/import. Regress tree, Field Guide, storage, printing, dev. Preserve storage.mjs exclusion of obsolete store/wstore keys.

**5D · Import.** Unlock dataio with din first. A plate line can now build stock while away.

- Add digital.js port index, credit, filter and import, belts.js portAt/pieceDirs/setPiece/moveItems/pieceState, input.js liftBelt and ui.js use rotation invalidation. Share sorter.js filter controls in digital-ui.js. Show one input route in help.
- New tests/data-ports.mjs checks plain hin, wrong direction, filtered jam, two hatches sharing one clock, last free unit, exact before/after hot eject, pull and replace across two isolated networks, blackout, occupied hatch pickup, port moved over a running line, reload at fractional credit and full 8 h input. Regress belts, routes, rigs, lines.

**5E · Export.** Add dout to the same research. Existing owners of dataio know it immediately.

- Extend digital.js withdrawal and belts.js tagged output block, feeds, letsOut predicate and status integration. Keep ordinary hatches unchanged. Add filter intersection and loop example to Field Guide and lesson.
- Extend data-ports for 30/60/60/60 ceilings, half pace, no filter selection, competing outputs, staged bit through blackout and disconnect, blocked printer, loop conservation and reload. Compare small steps and sim(1) on steady lines allowing one boundary item, and exact counts after draining. New tests/data-away.mjs measures the budgets above. Regress lines, routes, printing, power.

**5F · Density upgrades.** Add three density projects and blank recipes via data.js, guide.js, handbook.js and shared tier table. No new inventory mechanics.

- Extend drives and terminal for nested blank costs, full printer output, cancel refunds, formatted drives refused as ingredients even if empty, 65,535/65,536/65,537, mixed tiers and four 64K bays (262,144 units). Run all new suites and existing air, belts, dev, Field Guide, lines, pad, power, printing, rigs, routes, storage, tanks, tree and world. Verify host messaging in a disposable parent and report real host and iPhone checks separately.

### Later milestones, outside Phase 5

**6A · Crafting terminal.** Require digital, dataio and factory. Upgrade a terminal in place retaining ID and edges. Start with one explicit request. Read the same live component view. Add saved request IDs, per-drive reserved quantities and designated physical source/output routes before promising anything. Subtract reservations from every Take/export. Refuse ejection while reserved with a cancellation route. Split or power loss pauses work, never substitutes another controller. Dispatch ingredients through exports, observe physical arrivals, let machines.js startPrint pay local stock once. Complete only on verified return. Test duplicate clicks, cancellation before/after dispatch, split and reload.

**6B · Automatic crafting and monitoring.** Require 6A and autop. Add target counts, dependencies, cycle rejection, priorities and in-flight accounting including paid jobs and returning bits. Count non-bulk output such as solar panels at designated physical chests. Never expose them as spendable drive stock. Cancel only unused reservations. Keep completed goods physical. Feed throughput and blocked reasons from successful hatch events and pieceState into bounded counters for the later overlay. Test concurrent targets, starvation, no overproduction and recovery after 8 h offline.

## Player choices worth confirming

These defaults are sufficient to implement. Only change them for a different play experience.

1. **What fits digitally?** Recommend bulk goods only. This keeps chests important for equipment and buildings. Allowing everything would require footprint and singleton checks throughout production and recovery.
2. **What happens to carried drives on rescue?** Recommend a recoverable crate at collapse, with safe fallback above. Keeping drives automatically would let players rescue a full load by running out of air.
3. **Should a single port scale to Mk IV?** Recommend 60/min per port. Four parallel ports can feed 240/min. Faster single ports would save floor space and reduce the value of routing.
