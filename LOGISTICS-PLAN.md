# Moonward | Detailed design and implementation plan
25 Dec 2026 · v137 snapshot · read HANDOFF.md first

## 1. Intent and scope
A cozy lunar farm that becomes a little industrial base. Manual play first (roughly the first hour or two was the aspiration, not a mandatory timer), then player-built automation. The satisfying part is seeing real materials move. No combat, punishing disasters, prestige grind or additional currencies for their own sake. Keep physical routes useful even with digital storage. Inspirations: Factorio and Satisfactory for flow; Applied Energistics 2 and Refined Storage for organization. Original lunar art and interaction, not a clone.

**Agreed direction:** physical inventories, real movement, obstruction backs up the line, no silent item deletion or duplication, preserve saves, six stages below. **Proposals:** exact new power values, tier costs, timing, colors and unfinished UI examples are tuning starting points, not already implemented or individually signed off. **Open:** details of 1C below. Do not treat all stages as one ticket.

## 2. Phase 1A and 1B — built foundation
| Storage | Slots | Printed cost | Gate |
|---|---:|---|---|
| Shelter | 8 | starter kit | planned 1C, not yet bounded |
| chest | 8 | 2 iron plates | immediate |
| locker | 16 | 4 plates + 2 copper ingots | Logistics tier 1, 2 field packs |
| vault | 32 | 6 plates + 3 copper ingots + 2 wafers | tier 2, 3 each field/tech, locker |
| silo | 64 | 4 alloy + 2 glass + 4 wafers | tier 3, 4 each tech/advanced, vault |

Stackable materials 64 per storage slot; unique items and multi-cell footprints still apply. Backpack starts 4 slots, upgrades 8/16, stack 8, gear slots. Chests are independent, renameable, indoor, unpowered; move with contents, empty before pickup. Build via printer → output → backpack → Build. Never assume a printed item is installed.

Production lines (`factory`) is Industry tier 2 after Grinder, 8 field + 8 tech packs. Inspect GATE before adding any further prerequisites. Extra machines are repeatable, use indoor grid, own inventories and output; current processing input 1 slot, printer 8. Output currently grows: finite output/backpressure must precede unattended lines.

| Key | Cost | Active power / time | Inputs → outputs |
|---|---|---|---|
| xfurnace | 6 plates + 2 wafers | 1.5 kW / 16 s | iron → plate; copper → ingot; silicon → wafer; quartz sand → glass |
| xgasfurnace | 10 plates + 4 ingots + 2 glass + 2 wafers | 1.25 units of fuel mixture an item, no power / 4 s | the same as xfurnace, see docs/GAS-PLAN.md G4 |
| xgrinder | 4 plates + 1 ingot + 2 wafers | 1.5 kW / 5 s | quartz → sand; titanium or uranium → corresponding powder |
| xpress | 5 plates + 3 ingots + 2 wafers | 4 kW / 10 s | titanium powder → alloy; enriched uranium → fuel pellet |
| xcentrifuge | 6 plates + 3 wafers + 2 alloy | 6 kW / 15 s | 2 uranium powder → enriched uranium |
| xprinter | 6 plates + 2 ingots + 4 wafers | 72 kW / 8 s | choose recipe, supply local ingredients, collect output |

Future: independent queues and attachments. Check singleton recipes across chests, extra outputs and running jobs before allowing parallel printing of limited upgrades. Never grant gear twice. Make blocked/unpowered states visible.

## 3. Phase 1C — NEXT, audit only, nothing edited
### Required outcome
Eight-slot shelter store, integrated printer reads only that store. End free universal stock. Carry items between distinct locations and use chests. Preserve every old farm with a special legacy container; do not make a new unlimited source. Standalone production needs a practical manual input path before removing global access. Keep the early shelter loop solvable with no research or extra freebies.

### Open design decisions — recommended defaults, not commitments
1. Separate lander kit from shelter. New lander starts with exactly shelter + original printer. Recommend withdrawal-only cargo; prevent recycling while items remain, point player back to cargo. Original design requires an empty hold. Avoid depending on the trading rocket to recover starter items.
2. Legacy: proposed withdrawal-only tab at an accessible physical host, never automatically consumed or accepting deposits. Decide host/fallback for saves with no lander, no shelter, no terminal or a demolished room. A dedicated recoverable crate is another option; no arbitrary placement on occupied tiles. Legacy should be visible until empty, with search, counts and partial withdrawals. Distinguish it from ordinary refunds. Do not delete the terminal until replacement progression works.
3. Original base printer: recommend its own finite input and persistent output, manually loadable like xprinter. Do not let the shelter and deployed printer share jobs, furnace bins or finished goods across distance. Determine where an old in-flight job belongs, including already-paid batches. Preserve remaining time and uncollected outputs exactly once. Decide whether existing floor/wall terminals become local lockers or legacy readers until digital research. Do not grant early digital access. Revise podWhy and missions together if terminal requirements change.
4. Lab: recommend backpack plus local pack slots, or backpack alone if all current and future costs fit. No remote consumption. Make insufficient materials and source explicit. Decide what to do with existing partial research; do not charge again.
5. Refunds: preflight capacity, block action with reason or leave recoverable local salvage, never teleport to legacy. Empty shelter before recycling or offer an explicit safe transfer. Consider full bags, cable refunds and forced detachment. Preserve old outputs larger than new caps as withdrawable overfill; refuse new input until compliant.

### Audit map — concrete v137 traps
- `save.js fresh()` currently puts `{shelter:1,printer:1}` in `mat`. `merge(d)` overlays fresh defaults, then folds old stock and iron into mat, performs historic conversions (including older free cables when inv missing). Preserve historical transformations once, not on every import. Avoid giving an old farm a duplicate starter kit from defaults. Keep v:5 readable and add an explicit idempotent storage revision, not detection by empty inventory. Check old `drill` conversion, trimBag and slot 1 fallback. Handle wrong/unknown keys without dropping counts. Rebind dynamic boxes on save switch; reset pending hand, selection and cached IDs.
- `data.js BOX.stock` is virtual v:1, always gm.S.mat, `fitN` returns 1e6 for virtual. `inStore`, leftIn, cellOf and storeGrid use item keys rather than x/y. Do not just change v:1 to false. Prefer a distinct bounded box with actual layout plus separate withdrawal view. Keep gear virtual. Reuse maxN, dim, cellsOf, usedCells and tidy. A count of eight different item names is NOT an eight-slot test. Validate real fit for multi-cell items and partially filled stacks.
- `ui.js` inspect clickStore, clickCell, canSwap, sendCell, xfer, give, trimBag, storeGrid/Panel, doX grab/stow/stowall/stash/stashall/mstore, slotAt/showDrop, data-tostore sinks, handBar, shift/half-stack, tooltips and stats. `main.js` maps craft/store Shift-click and sink clicks directly to stock. Ensure ALL paths use the same local authorization and capacity logic, including swap, drag, tap, right-click, bulk, hotkeys. Clear held state on window/context changes. Disable inaccessible actions rather than silently redirect. Current machine windows, including extras, have a remote Base storage sink. Keep a sink only where a real local destination exists.
- `sim.js finish` opens the same store for entering ship and terminals; pod menu opens it via ui.doX. Current distance guard accepts ANY terminal, rocket or pod. Bind the exact source id and recheck range, ownership, location and existence. `finish(print)` auto-dumps selected MATS from bag into mat; replace this before switching craft source. Audit `craft`, `canPay`, `pay`, `recState`, `rawOf`, craftPanel ready/quantity/ingredient UI and guide recipe availability together. Resolve one source, validate full batch, debit exactly once. Keep Print enabled with exactly enough for one. `have`, `made`, `hasPrinter`, `lvl`, `buy` and build hints distinguish ownership from reachable inputs. Recheck old singletons in chests and legacy.
- `ui.techPanel` and doX res spend bag then mat. `ui.recycleLander`, `recycle`, `give`, `trimBag`, deconstruction, `input.js` belt pickup and wire movement, `world.js` dislodged wall parts currently rely on mat as overflow. Check P.in transitions and `landerWhy` (hold is not the starter mat). Refund lander 6 plates, 2 wafers, 2 copper ingots, 2 alloy; shelter 8 plates, 4 ingots, 4 wafers; recover applicable cables.
- `guide.js`: MI targets `uiFor`, `whereFor`, `hub`, `maker`, stock selectors, first solar/room instructions, moving out, research and pad walkthrough. Replace “Storage has no limit”, “All storage is shared”, and claims about remote materials. Keep stable mission progression and existing LES completion IDs. Add a new lesson ID for migrated players. Update `index.html` heading, terminal recipe descriptions and container counts. Search all JS for `.mat`, `stock`, `storage`, `give(` and `data-tostore` again after changes.

### Small implementation checkpoints
A. Freeze current behavior with disposable fixtures and totals by item/location. Prototype migration on copies, serialize → merge twice. No live writes. Stop for review of host choice and recovery.
B. Land a coherent starter loop: separate cargo, 8-slot shelter, local furnace/printer controls, reachable legacy, capacity-aware transfers. Do not ship a half-migrated build where craft and HUD disagree.
C. Finish base printer/lab/terminal separation, remove remaining remote sinks, handle all refunds, update tutorials. If B and C cannot be separated safely keep intermediate versions off the live game. Test and stop before phase 2.

### Acceptance matrix
- Fresh: step out, collect shelter then printer separately, place shelter, mine, smelt, deposit, print one room with 5 plates + 2 wafers; test 7 plates + 3 wafers yields enabled single print, no batch arrows. Test enough for two and insufficient. Build powered air/water/airlock base, place original stations, recycle without loss or softlock. Verify research and post-lander trade.
- Capacity: last slot, 63→64→65, unique gear, 2×2 printer, mixed footprints, full bag, filtered view, half stack, swap, Shift-click, touch drag, bulk and cancelled drag. Rejected moves leave both sides unchanged. Opening machine B must not show A. No remote chest, lander, terminal or legacy pull.
- Old v5: empty, huge mat, duplicate stacks, no lander, no terminal, occupied shelter, unfinished paid job, detached wires, full backpack, chests and multiple machines. Compare per-key totals before and after except documented historical conversions. No duplicate kits after two imports. Save/quit/continue, exported code, actual browser restart, slot 1 fallback and slots 2/3 with overlapping object ids. Preserve player position, clock, research, terrain, guides and history. Validate offline catch-up. Host storage historically 256 KB per key: measure serialized bytes before large migrations.
- Desktop 1440×900 and phone 390×844: use actual clicks and taps, inspect console/exceptions, clipped controls, tutorial overlap, search while HUD updates. Verify physical pickup, power loss, progress after reload and recovery. No claims beyond tested paths.

## 4. Phase 2 — general item belts, hatches and walls
Use existing ice mining as the compatibility path. Ice rig 3 kW on a node, poles and cables for power, ice regenerates about every 40 s. Drag tiles to melter with 64 ice input and backpressure. Inspect sim.js rigsDigging/beltStep, S.belts and S.bits, input layDown/layMove/layCmd/liftBelt and render before changing representation. Interpret existing in-flight ice correctly. Preserve old belt directions, ice hatches and working lines. Test cutting a belt under a moving item.

- Extend transport to every physical item, not fluids or abstract power. Show actual sprites and direction. Keep drag construction, rotate R/touch turn, remove mode. Yellow power and blue water remain two-endpoint connections; grey conveyor is a physical tiled path. Crossing a wall requires a printable wall pass-through.
- Research and print input/output hatches separately. Snap to machine/container edge, show small direction arrow and placement preview. Output extracts finished goods (or container stock), input respects capacity and recipe/type constraints. Include original and repeatable stations and containers; no free belt connectivity. Check rotation, moves, orphan prevention and refunds. Filtered hatch later. First milestone: ore chest → output hatch → belt → input hatch → furnace → output hatch → belt → input hatch → plate chest. Next: quartz → grinder → sand buffer → furnace → glass storage → printer with separately supplied plates and copper.
- Suggested engineering: stable source/edge IDs, deterministic intent/reserve/commit transfers. Never remove source until destination or an actual belt cell accepts it. Never advance an item multiple tiles merely due to iteration order. Preserve identity, direction, progress and blocked state across reload. Finite output: stop before over-consuming; if already paid, hold one completed result until space returns. Do not retry-charge. Handle full, disabled, disconnected, wrong type, no power, loops, split routes, removal and offline time. Test conservation under varying dt and reload. Bound simulation work on phones.
- Research proposal: basic storage → conveyors → hatches + wall pass-throughs → filtered hatches, junctions, underground and continuous production. Larger storage progresses separately. Reuse Logistics and ice unlocks. Exact pack prices, recipe quantities, buffer limits and wall behavior are open.

## 5. Phase 3 — routing, filtering, priorities, speed
Mechanical transport passive. Proposed power: input/output hatch 0.1 kW each, filtered hatch 0.2, smart splitter/merger 0.2 each, overflow gate and counter 0.1 each. No free bypass on smart-device blackout. Clarify hatch power availability outdoors before release.

- Splitter 1→2 alternates successful outputs. 20 items into two free lanes yields 10/10. One blocked: use other. Both blocked: back up. Merger 2→1 round-robin among ready inputs without starvation; limited by receiving belt rate. Save fairness cursor; do not flip on failed transfers. Smart merger adds preferred input. Underground belt pairs bridge crossings; distance and pairing rules open.
- Smart splitter example: left iron, straight copper, right any unmatched. Click/tap to configure left / straight / right using searchable sprite picker, independent of items owned. Show online/power and Apply. Rules: specific item, multiple, category, whitelist, blacklist, any, any unmatched, overflow, disabled. Unmatched = no matching rule, not a blocked match. Overflow = eligible only when matching outputs full. Define deterministic tie-breaks. Allow filtered extraction at hatch. Show why a route is waiting.
- Player-configurable ice priority: life-support melter first, ice buffer second, industry overflow only. No invisible auto-routing. Test full buffer, blocked preferred route, unmatched vs overflow, alternating sources and outages.

| Proposed belt | Items/min | Materials | Gate |
|---|---:|---|---|
| Mk I | 30 | iron plates | basic logistics |
| Mk II | 60 | iron + copper | improved |
| Mk III | 120 | titanium alloy | advanced |
| Mk IV | 240 | titanium + electronics | precision |

Drag higher tier over existing tiles to upgrade; consume replacement, return old belt to backpack, keep direction and payload. Preflight refund space. Continuous printer unlock: selected recipe repeats when local materials, power and output space permit. Stop/pause controls, no double spending. Not the same as network stock requests.

## 6. Phase 4 — automated ore supply
Research and print rigs for iron, copper, silicon, quartz and titanium, modeled after ice extraction. Uranium automation was not decided. Place on valid node, require grid power, expose remaining resource, extraction time and output blockage, send physical items via belts. Test mixed stream → mergers → smart sorter → furnaces/grinder → separate buffers. Existing depleted ore areas regenerate via harmless meteor after roughly 1.5–7 minutes in the area, not necessarily same point. Permanently cleared nodes must stay cleared. Decide how a fixed rig responds to relocation (idle/reposition or bounded field), price, throughput and power before implementing; no automatic remote mining by accident.

## 7. Phase 5 — Data Storage Network (working name)
Late Digital systems branch, no early global storage. Controller needs continuous power and reports capacity, connected devices and usage. Purple data cables connect endpoint to endpoint separately from power and water; optional pulses on actual transfers. Controller ↔ rack(s), terminal(s), import/export interfaces. No implicit links from proximity. Show offline, disconnected, unavailable capacity and missing power distinctly. Power loss locks access, never deletes items. Define loops, split/merge topology, controller conflicts and reconnection behavior before enabling writes.

Rack: four physical bays initially, add more racks to expand. Show drive sprite, used/max, fill bar, Insert on empty, total and Online. Example 872/1,024 + 1,024/4,096 = 1,896/5,120. Drives are removable WITH contents: carry in backpack and install elsewhere. Capacity counts individual items, not distinct types.

| Drive | Item capacity | Proposed recipe |
|---|---:|---|
| 1K | 1,024 | 4 wafers + 2 copper ingots |
| 4K | 4,096 | 3 × 1K + 2 alloy |
| 16K | 16,384 | 3 × 4K + 4 alloy |
| 64K | 65,536 | 3 × 16K + 8 alloy |

Critical engineering concern: v137 plain item counts cannot distinguish two populated drives of the same size. Introduce stable instance IDs and single-owner rules before movable drives. Aggregate view is derived, never a second inventory. Validate removals, transfers and full backpack atomically. Do not consume populated drives as generic recipe ingredients: empty-only or explicit content-preserving upgrade. Decide nesting and death/drop recovery. Test hot removal during import, blackout, reload, two terminals acting together and moving populated drives between isolated networks.

Terminal reuses searchable category UI, deposit/withdraw, capacity and combined contents of connected drives only. Multiple terminals may see same network. Research order proposal: controller → cables, rack + 1K → 4K → 16K → 64K; controller → terminal → import/export, crafting terminal and automatic crafting. Import requires actual incoming belt/interface; export feeds physical machine/belt. Do not bypass logistics when storage unlocks. Test full rack backs up incoming belt and disconnected interfaces stop without loss.

## 8. Phase 6 — crafting requests and monitoring
Crafting terminal upgrade, one-off requests and ongoing targets, e.g. maintain 20 iron plates, 10 copper ingots and 5 solar panels. Plan intermediates, reserve stock and queued/in-flight outputs, feed actual machines via physical routes and return goods via imports. Expose waiting reason, missing inputs, priority, cancellation and recovery. Guard dependency loops, duplicate requests, overproduction, unpowered or blocked facilities. Keep operations deterministic across saves.

Right-click/long-press belt: actual / rated throughput (e.g. 18/30 per minute), utilization (60%), direction, items on segment, blocked status, priority, destination where determinable. Optional early counter; full logistics overlay L plus mobile button: green flowing, yellow idle, red blocked, purple missing power, blue filtered. Include text/icons so color is not the only signal. Avoid per-frame full-network scans.

## 9. Standing gameplay and UX decisions to preserve
- Pixel-art lunar base, Tiny5, always-visible sky/Earth, soft fading horizon, smooth camera and bounded wheel/pinch zoom. Floating compact toolbar, mobile gauges expand on tap, one-line expandable missions, centered draggable windows, double-click/tap heading to reset. Context right-click/long-press shows stats, toggle, move and pickup. Walk into range before changing machines. Keep drag/drop, Shift-click stack, right-click split, touch tap then slot. Confirm/cancel placement on PC and phone. Field Guide with search and filters. E backpack, N map, P power, H Field Guide, J missions, Esc backs out then pauses, sound settings and save/quit. Desktop dev key and mobile route in HANDOFF.
- Soft procedural music with indoor/outdoor crossfade, restrained high notes, quiet active melter/printer cues. Avoid simultaneous sound overload from repeated machines. Starship-like original lander descends with increasing vibration, dust, sparks, impact and persistent textured mark. Player steps out manually. Small nonexpandable shelter, built-in air, 3 kW reactor, furnace and printer; build real base from scratch. No free beds, cables, panels or pipes. First room on open ground, adjacent rooms expand; rounded corners, windows and darkness. Empty rooms refundable. Preserve negative-coordinate shadow fix.
- Day 720 s + night 720 s (360 s each until version 283). Solar 6/15 kW, ramps at day edges, zero at night. RTG 12/30, bike 12, core 20 kWh, batteries 60/200. One real minute equals one energy hour: kW × dt/60 = kWh. Active loads and generators, net forecast, per-grid proximity and history through 5 h. Lights 0.1 kW/room, ventilation 0.2/room. Melter 6 kW → water tank → O2 generator 8 kW on refill; pipes placed by selecting endpoints. Pressure target 0.5–1.2 bar affects cycling. Unpowered airlock means no breathable base. Cycle costs 1 energy, cancellable, suit changes at lock. Suit 90/180 s, refill inside safe air. Low-air warning, no forced walk. Running out costs backpack and 10% coins capped at 50; respawn at bed or fallback. Crops wither without air, light or water during play, not while closed.
- Research uses four printed science pack tiers. Starter pad guide: lab 4 plates + 2 wafers. Logistics → Landing pad, no prerequisite, 8 field packs (each 1 plate + 1 lettuce), 32 s. Print pad 6 plates + 2 ingots, collect to backpack, Build installs at fixed east site. With lander gone expect rocket ~12 s later, or ~10 s if pad installed first. Recycle lander only when stepped out, cargo empty, base has airlock and breathable air. Trading requires rocket present; dispatch cargo manually, coins awarded on return landing, orders also use a trip. Preserve countdown and balance animations. Recheck these older paths before changing storage.
- Every stage: update unlocks, recipes, names, icons, stats, placement, cancellation, refunds, persistence, offline behavior, PC/touch lesson and Field Guide. Test fresh and old saves, then let Menno play before advancing. Current source is authoritative for implementation, not future proposals.
