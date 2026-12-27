# Little Moon Farm sound inventory

All paths below are under game/js. Search for the quoted key in ui-audio.js (batch 1), work-audio.js (batch 2) or audio.js (sfx) and then across that directory for callers. All sounds are procedural. The priorities are a source review of exposed pitches, repetition and layering, not listening results. “Arcade” means an exposed synthetic note or pattern, not literal 8-bit PCM. Batches 1 and 2 await listening. Batch 3 is pending. “Review” means audition in context before changing. Keep the owner's dull mining reference and the spatial bench mix.

## Movement and input

main.js canvas pointerdown unlocks audio. A mouse hit on a target can act immediately. Empty ground and ordinary touch taps reach input.js act on pointerup. Sky, pan, pinch, cancelled presses and long presses that opened a menu don't dispatch that tap. Before stepping out, act opens the door. Belt plans and moving furniture have separate controls.

act clears the old task and queue for empty ground. connect with a wire in hand and no endpoint clears only movement. Both call sim.js addTask with go. A repeat at the same coordinates is still accepted. A full queue can refuse a task. A duplicate non-go action normally stays silent unless changing its seed. An object that requires a walk still gets its action tap. Completing a mission can independently play tink.

| Key | Trigger and caller | Design and status |
|---|---|---|
| move | accepted go in sim.js addTask, including buggy destinations | **Replaced** the shared 520 Hz triangle here only. audio.js destination mixes a padded noise transient and delayed dust, four cached takes, 82 ms each. One per 95 ms of audio time. Rejected sounds never cancel commands. |
| step | sim.js walking every ~270 ms and lander ramp every ~320 ms | Keep short low-pass noise, 700 Hz indoors or 320 outside |
| motor | buggy.js rolling every ~110 ms | 3 review speed-dependent triangle and noise, overlapping pulses |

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
| coin | no active caller found | Dormant triangle arpeggio, leave unused |

## Batch 2 • repeated work and connections

work-audio.js renders 24 kHz mono gestures through the same three-take cache and one voice per key as batch 1. Hidden, away, suspended and muted playback is skipped. Triggers stay on player actions, outside shared growing, picking and water simulation.

| Key | Trigger and caller | Design |
|---|---|---|
| plant | sim.js planting and clearing, ui.js clearing | Soil press and scattering grains, may layer with spend |
| pick | sim.js harvesting | Leaf pull, stem snap and rustle |
| water | sim.js watering, tank inspection and pipe hookup | Rushing splash and short bubbling transients, pipe also plays switch |
| ice | sim.js power and data cable connection after switch | Cable slides and seats with a metal catch, separate from mining ice |
| pedal | sim.js bike every 300 ms | Crank pressure and chain ticks |
| brush | sim.js solar cleaning every 300 ms | Bristle strokes with scattered dust |
| mine, breakOre | sim.js hand strike and fracture → mining-audio.js miningSound | **Keep** single rendered buffer per event, quartz/silicon rock, ice separate, other ores metal. Rigs silent |

## Batch 3 • suit, world and character

| Key | Trigger and caller | Design |
|---|---|---|
| door | input.js lander exit, sim.js airlock doors and entering/leaving shelter or ship, ui.js exit, buggy.js boarding and leaving | Review pneumatic noise and upward sine |
| helmet | sim.js suit changes involving level 4 and ui.js dispatch | Arcade low seal and triangle tick |
| zip | sim.js other suit changes and ui.js gear handling | Arcade hiss and triangle chirp |
| air | sim.js lock vent and loss of base air | Keep two noise bands |
| heart | sim.js empty oxygen fade every 800 ms | Keep paired low sine warning |
| rocket | sim.js intro, launch and return | Review low noise and triangle sweep |
| thud | sim.js first touchdown | Keep layered impact, noise and low sweeps |
| fall, impact | world.js meteor approach and landing within 420 units | Review descending whistle and noise, then low thump and grit |
| meow | sim.js petting cat | Arcade triangle call then 16 noise purr pulses |

## Indirect and continuous sounds

- bench.js SOUND maps benchEvent install → buy and swap → switch. Those shared effects are separate from lab-audio.js labFrame. Preserve that distinction in batch 1. digital-ui.js done maps drive insert, remove and move to drop and blanking to switch. dev.js uses drop/no. Belt plans choose buy/drop/no, rotation and sorting can choose switch/no. ui.js also selects buy/drop. sim.js chooses helmet/zip by suit.
- **Keep** lab-audio.js run and labFrame. Live progress runs a 128 Hz basic or assisted motor or 154 Hz advanced motor, with filtered fan for assisted and advanced. Start and discovery have separate sine sweeps. Power transitions use a throttled noise and triangle relay. Indoor air, proximity (110), visibility, pause, mute and live updates gate this mix.
- **Batch 3 review** audio.js printerSound. Powered base job drives a filtered triangle/sine motor and looping noise with alternating pitch and carriage hiss. melterSound uses a lower motor and noise, random rising bubble and two completion tones on progress wrap. Requires connected water storage with room, ice and power. Both use indoor air and distance gain. main.js drives these loops. Automatic print rewards stay silent.
- **Keep music** audio.js audio starts a five-second crackle loop and builds a noise reverb impulse. schedule crossfades deck outputs across the airlock. playStep, newMotif and note generate indoor chords, bass, leads, kick, snap, hats and brushes (Warm Lamps, Seedlings, Night Shift Tea, Greenhouse Waltz), outdoor pads, drone, pulse and echo (Regolith, Earthrise, Far Side). Night changes tempo and density. tone and hiss also serve effects. vol controls separate music and effects gains before filtering and compression.

## Pending branches and verification

Read-only comparison against main at 9bc3401, including F5–F9 work and snapshots fdc67e6 and 0e9aceb. F5 plant food reuses plant and recycler inspection uses water. F6 picker and sower controls and transfers reuse existing controls. F7 kitchen follows existing machine actions. F8 seed harvest uses pick and breeding choices use tap. F9 orchard actions reuse plot sounds, farm computer rows use tap/switch/drop and rover inventory uses existing transfers. No new synthesis or distinct rover motor found. Recheck after integration.

Run node tests/mining-audio.mjs for muted offline mining, cable, destination and batches 1–2 checks, and node tests/lab-art.mjs for the bench. Search for sfx, benchEvent, tone, hiss, createOscillator, createBufferSource and AudioContext when adding a sound. Update both dispatch and indirect callers here.
