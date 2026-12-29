# Little Moon Farm sound inventory

All paths below are under game/js. Search for the quoted key in ui-audio.js (batch 1), work-audio.js (batch 2), world-audio.js (batch 3) or audio.js (sfx) and then across that directory for callers. All sounds are procedural. The priorities are a source review of exposed pitches, repetition and layering, not listening results. “Arcade” means an exposed synthetic note or pattern, not literal 8-bit PCM. All three batches await listening. Checked dispatch, indirect calls and synthesis against the released farm at 66c6443 and the three integrated batches. Keep the owner's dull mining reference and the spatial bench mix.

## Movement and input

main.js canvas pointerdown unlocks audio. A mouse hit on a target can act immediately. Empty ground and ordinary touch taps reach input.js act on pointerup. Sky, pan, pinch, cancelled presses and long presses that opened a menu don't dispatch that tap. Before stepping out, act opens the door. Belt plans and moving furniture have separate controls.

act clears the old task and queue for empty ground. connect with a wire in hand and no endpoint clears only movement. Both call sim.js addTask with go. A repeat at the same coordinates is still accepted. A full queue can refuse a task. A duplicate non-go action normally stays silent unless changing its seed. An object that requires a walk still gets its action tap. Completing a mission can independently play tink.

| Key | Trigger and caller | Design and status |
|---|---|---|
| move | accepted go in sim.js addTask, including buggy destinations | **Replaced** the shared 520 Hz triangle here only. audio.js destination mixes a padded noise transient and delayed dust, four cached takes, 82 ms each. One per 95 ms of audio time. Rejected sounds never cancel commands. |
| step | sim.js walking every ~270 ms and lander ramp every ~320 ms | Keep short filtered footfalls (700 Hz inside, 320 outside), already unpitched |
| motor | buggy.js rolling every ~110 ms | Tyre pressure and grit, playback speeds up with travel, one voice |

## Batch 1 • frequent controls and feedback

ui-audio.js caches up to three mono takes per key and context. Each key can play once per buffer duration, even in a burst. Warnings have their own voice. Paused menus still give feedback.

| Key | Trigger and caller | Design |
|---|---|---|
| tap | sim.js other queued actions and seed changes, input.js move start/cancel, belt and wire planning, ui.js inventory, selection, gauges and context menus, main.js buttons, windows and research tree, pause.js, dev.js, seed-bar.js, tree.js, rooms-ui.js, field-guide.js, flow.js, sorter.js, terminal.js and ask/keep/link/port/digital UI | **Replaced** Padded button, 55 ms |
| switch | sim.js devices, cables, pipe, print, reversing in lock, input.js rotations, ui.js toggles, rooms-ui.js, buggy.js trunk, digital-ui.js, ask/keep/link UI and bench swap | **Replaced** Two-part toggle, 95 ms |
| no | sim.js refusals, air and power warnings, input.js invalid layout or link, ui.js transfers, rooms-ui.js rotation, buggy.js empty battery or failure, dev.js | **Replaced** Double latch knock, 204 ms |
| drop | sim.js load, recovery and ramp finish, input.js placement and removal, ui.js transfers, rooms-ui.js floors, buggy.js, dev.js, digital-ui.js, terminal.js and ask/keep/link UI | **Replaced** Weighted landing and bounce, 136 ms |
| buy | sim.js manual print completion, deliveries, opening crate and construction, input.js installations and belts, rooms-ui.js floors, buggy.js assembly, ui.js, requests.js, link-ui.js and bench install | **Replaced** Clasp and loose metal settling, 228 ms |
| spend | sim.js spend on payment | **Replaced** Sliding token and catch, 128 ms |
| tink | sim.js incoming credit animation and guide.js mission progress | **Replaced** Small metal tick, 90 ms |
| coin | no active caller found | Removed unused arpeggio. Coin icons and animation remain, spend and tink handle money |

## Batch 2 • repeated work and connections

work-audio.js renders 24 kHz mono gestures through the same three-take cache and one voice per key as batch 1. Hidden, away, suspended and muted playback is skipped. Triggers stay on player actions, outside shared growing, picking and water simulation.

| Key | Trigger and caller | Design |
|---|---|---|
| plant | sim.js planting and clearing, ui.js clearing and giving plant food | Soil press and scattering grains, may layer with spend |
| pick | sim.js harvesting | Leaf pull, stem snap and rustle |
| water | sim.js watering, tank and recycler inspection and pipe hookup | Rushing splash and short bubbling transients, pipe also plays switch |
| ice | sim.js power and data cable connection after switch | Cable slides and seats with a metal catch, separate from mining ice |
| pedal | sim.js bike every 300 ms | Crank pressure and chain ticks |
| brush | sim.js solar cleaning every 300 ms | Bristle strokes with scattered dust |
| mine, breakOre | sim.js hand strike and fracture → mining-audio.js miningSound | **Keep** single rendered buffer per event, quartz/silicon rock, ice separate, other ores metal. Rigs silent |

## Batch 3 • suit, world and character

| Key | Trigger and caller | Design |
|---|---|---|
| door | input.js lander exit, sim.js airlock doors and entering/leaving shelter or ship, ui.js exit, buggy.js boarding and leaving | Piston, sliding seal and closing stop |
| helmet | sim.js suit changes involving level 4 and ui.js dispatch | Pressure seal and paired catches |
| zip | sim.js other suit changes and ui.js gear handling | Fabric and accelerating teeth with a small stop |
| air | sim.js lock vent and loss of base air, gas-ui.js emptying a gas tank | Keep both noise bands for a distinct pressure warning |
| heart | sim.js empty oxygen fade every 800 ms | Keep the recognizable paired low heartbeat, independent of other voices |
| rocket | sim.js intro, launch and return | Overlapping turbulent exhaust bursts. Only the opening second of the current visible, audible intro waits for audio to resume. |
| thud | sim.js first touchdown | Keep the one-time heavy landing. Its brief triangle is buried in the impact, separate from repeated flight |
| fall, impact | world.js meteor approach and landing within 420 units | Descending filtered wind, then a heavy strike and scattering debris |
| meow | sim.js petting cat | Continuous voiced glide with shifting harmonics and an irregular purr |

## Indirect and continuous sounds

- bench.js SOUND maps benchEvent install → buy and swap → switch. Those shared effects are separate from lab-audio.js labFrame. Preserve that distinction in batch 1. digital-ui.js done maps drive insert, remove and move to drop and blanking to switch. dev.js uses drop/no. Belt plans choose buy/drop/no, rotation and sorting can choose switch/no. ui.js also selects buy/drop. sim.js chooses helmet/zip by suit.
- **Keep** lab-audio.js run and labFrame. Live progress runs a 128 Hz basic or assisted motor or 154 Hz advanced motor, with filtered fan for assisted and advanced. Start and discovery have separate sine sweeps. Power transitions use a throttled noise and triangle relay. Indoor air, proximity (110), visibility, pause, mute and live updates gate this mix.
- audio.js printerSound drives printer carriage friction and a return stop for a powered base job. melterSound drives turbulent water and bubbles with a drain on progress wrap. Requires connected water storage with room, ice and power. Both retain indoor pressure and distance gain. main.js checks them each frame, even on pause to stop playback. No persistent loops or automatic print rewards.
- Batch 3 uses the work renderer at 24 kHz with three cached takes and one voice per key on the effects bus. Pause and hiding stop active batch 3 buffers. Hidden, away, muted and suspended states skip new playback. Retained short effects have independent audio-clock limits and can finish their tails. Pause menu controls remain audible.
- **Music** audio.js audio starts a five-second crackle loop and builds a noise reverb impulse. schedule crossfades deck outputs across the airlock. playStep, phrase and voice use cached harmonic waves, written calls and answers, stereo felt keys, bass, soft kicks and brushes (Warm Lamps, Seedlings, Night Shift Tea, Greenhouse Waltz), outdoor pads, drone, pulse and echo (Regolith, Earthrise, Far Side). Night changes tempo and density. tone and hiss also serve effects. vol controls separate music and effects gains before filtering and compression.

## Farm triggers and verification

- F5. Giving plant food in ui.js plays plant once per plot, including shelves and trays. Inspecting a recycler runs the tank action in sim.js. Automatic refills, recycling and compost production have no completion cue.
- F6. Opening a loose machine queues xmach (tap). In ui.js, flip toggles automatic work and setPick changes the sower crop (switch). xfeed and xoutbag use drop for manual transfers. Picker and sower ticks have no pick, plant or payment sounds. A queued harvest remembers ripeness if the picker gets there first.
- F7. Wheat uses the plot actions above. The kitchen and compost bin share the loose machine transfers (drop). Only the compost bin offers a crop filter here (setPick plays switch, or no when returning inputs fails). Cooking and belt transfers are silent. A finished manual storage request can play buy, but requests.js excludes keep orders and away progress. runPrint skips automatic and away rewards. A pending delivery can still give its single arrival sound after catchUp clears the away flag.
- F8 verified in the merged source. In ui.js collecting seeds plays pick. Choosing a crop or improvement and cancelling breeding play tap. Successful breeding plays buy. In sim.js orchard trees use plant for planting and clearing, water for watering and pick for harvesting. Clearing a tree through ui.js also plays plant.
- F9 verified in the merged source. In farmpc-ui.js row selection, addition, quantity and priority use tap, links and power use switch, and removal uses drop. In ui.js unloading a docked farm rover uses drop. Farm computer scheduling and rover travel, harvest and return have no separate sound. The picker, sower and rover do not play the manual harvest or planting cues during catch-up.
- In sim.js addTask a fresh planting order can replace a queued harvest after a picker has emptied the bed. Changing the seed plays tap. Accepted go commands use move, other new tasks use tap. Hand strikes and fractures still pass the material through mine and breakOre. Bench installation and swaps retain their shared UI sounds and labFrame skips away progress.
- G4. The gas furnace has no sound of its own, just like the electric furnace: it smelts and burns silently. Its window uses the sounds of the other loose machines and of gas pipes.

Run node tests/mining-audio.mjs for muted live menu and intro checks plus offline mining, cable, destination and batches 1–3 checks, and node tests/lab-art.mjs for the bench. Search for sfx, benchEvent, tone, hiss, createOscillator, createBufferSource and AudioContext when adding a sound. Update both dispatch and indirect callers here.
