# Moonward | Plans and roadmap

Status of 30 December 2026, game version 307. This page is the index: it says what exists, what is being made, what comes later, and which document holds the details. A plan here is not permission to build, release or deploy it. The owner starts each phase.

## The name

The game was called Little Moon Farm until version 280. **Moonward is a working name.** A mobile role-playing game called "MoonWard" (Slate Games) already exists, so the final public name must be checked before a release in any store.

## How to read the plans

Every plan keeps three things apart:

- **Approved:** the owner agreed to the direction. Change it only after asking.
- **Tuning:** an example number that shows the intended size. All numbers, times, prices and tiers in the plans are tentative until they have been measured and played.
- **Open:** a decision nobody has made yet. Do not settle it silently in code.

What the game does today is described in [HANDOFF.md](../HANDOFF.md), never here. Where a plan and the game differ about today, the game is right.

## Documents

| Document | What it holds |
|---|---|
| [GAS-PLAN.md](GAS-PLAN.md) | The industrial expansion, phases G1 to G12 |
| [POWER-BALANCE.md](POWER-BALANCE.md) | Measurements of power, battery losses and the oxygen generator, with recommendations |
| [SPACE-PLAN.md](SPACE-PLAN.md) | Travel and settlements: Phobos and Deimos, Mars, Venus, Europa |
| [HANDOFF.md](../HANDOFF.md) | How the game works today, what was tested and what was not |
| [LOGISTICS-PLAN.md](../LOGISTICS-PLAN.md) | Belts, storage and machines |
| [PHASE5-DESIGN.md](../PHASE5-DESIGN.md) | Digital storage, print requests and keep in stock |
| [SOUND-INVENTORY.md](../SOUND-INVENTORY.md) | Every sound effect, what triggers it and its status |
| [AGENTS.md](../AGENTS.md) | The steps for every change: version, changelog, stamp, tests |

## Roadmap

| Part | Status | Details |
|---|---|---|
| Logistics phases 1 to 4, digital storage 5A to 6B | Shipped | [LOGISTICS-PLAN.md](../LOGISTICS-PLAN.md), [PHASE5-DESIGN.md](../PHASE5-DESIGN.md) |
| Farming F1 to F9 | Shipped | [below](#farming-f1-to-f9) |
| Sound effects redesign | Shipped, listening on real devices still open | [below](#sound-effects) |
| Original procedural music | Shipped in version 263, long listening and real devices still open | [below](#music) |
| G1 gas pipes and tanks | Shipped in version 268, choices approved | [G1](GAS-PLAN.md#g1-gas-pipes-and-storage), [how it works](../HANDOFF.md#gas-engineering-first-part-28-december-2026) |
| G2 electrolyser and stored oxygen | Shipped in version 271, choices approved by the owner, the vent got its own picture in version 274 | [G2](GAS-PLAN.md#g2-electrolyser), [how it works](../HANDOFF.md#electrolysis-and-stored-oxygen-28-december-2026) |
| G3 mixing and filtering | Shipped in version 273 | [G3](GAS-PLAN.md#g3-mixing-and-filtering), [how it works](../HANDOFF.md#mixing-and-filtering-gases-29-december-2026) |
| G4 electric and gas furnaces | Shipped in version 277, choices approved by the owner, a new game played by hand still has to be timed | [G4](GAS-PLAN.md#g4-electric-and-gas-furnaces), [how it works](../HANDOFF.md#electric-and-gas-furnaces-29-december-2026) |
| G5 advanced materials | Shipped in version 292: a steel gas tank, a furnace lining and reinforced panes, made from hardened steel (290), ceramics and reinforced glass (291). Heat-resistant alloy, heat shield and superalloy are for later | [G5](GAS-PLAN.md#g5-advanced-materials), [how it works](../HANDOFF.md#advanced-materials-30-december-2026) |
| G6 fuel cells | Shipped in version 294, the open points were decided on 30 December 2026 | [G6](GAS-PLAN.md#g6-fuel-cells), [how it works](../HANDOFF.md#fuel-cells-30-december-2026) |
| G7 liquid fuel and the pad reserve | Shipped in version 295, the open points were decided on 30 December 2026 | [G7](GAS-PLAN.md#g7-liquid-fuel-and-the-pad-reserve), [how it works](../HANDOFF.md#liquid-fuel-and-the-pad-reserve-30-december-2026) |
| G8 rocket services | Shipped in version 301, saved flights in 300. The open points were decided on 30 December 2026; how the slow flight feels in a long game is still to be played | [G8](GAS-PLAN.md#g8-rocket-services), [how it works](../HANDOFF.md#rocket-services-30-december-2026) |
| G9 atmosphere and greenhouse gas | Shipped: the Atmosphere Monitor in version 302, CO2 for greenhouses in 303. The open points were decided on 30 December 2026; controls for each dome and industry as a source of CO2 are for later | [G9](GAS-PLAN.md#g9-atmosphere-and-greenhouse-gas), [how it works](../HANDOFF.md#greenhouse-gas-30-december-2026) |
| G10 gas automation | Shipped: the Gas computer in version 304. The open points were decided on 30 December 2026 | [G10](GAS-PLAN.md#g10-gas-automation) |
| G11 gas vehicles | Shipped: the gas buggy in version 306, the scout with its scanner and beacons in version 307. The open points were decided on 30 December 2026 | [G11](GAS-PLAN.md#g11-gas-vehicles), [how it works](../HANDOFF.md#gas-vehicles-30-december-2026) |
| G12 helium-3 | Approved direction, not started | [G12](GAS-PLAN.md#g12-helium-3) |
| Oxygen generator repair | Shipped in version 261 | [HANDOFF.md](../HANDOFF.md#air-pressure-and-the-last-refill-27-december-2026), [measurements](POWER-BALANCE.md#version-261-measured-again) |
| All times as time on the Moon | Shipped in version 286 | [how it works](../HANDOFF.md#the-clock-on-the-moon-30-december-2026) |
| Days and nights twice as long | Shipped in version 285; since version 288 machines leave 6 kWh for the air, so small farms keep it through the night | [how it works](../HANDOFF.md#longer-days-30-december-2026), [measurements](POWER-BALANCE.md#version-288-more-kept-for-the-air) |
| Battery efficiency | Shipped in version 293: 95% round trip, decided by the owner. An advanced battery (98%) is not planned in yet | [POWER-BALANCE.md](POWER-BALANCE.md#batteries-keep-95-version-293), [how it works](../HANDOFF.md#batteries-lose-5-while-charging-30-december-2026) |
| Travel beyond the Moon | Approved direction, after the industrial expansion | [SPACE-PLAN.md](SPACE-PLAN.md) |

### Farming F1 to F9

All nine phases are in the game. The numbers were working names during development. F1 and F4 are reconstructed from the names of the branches and the order of the work, so treat those two rows as likely.

| Phase | What it brought | Today |
|---|---|---|
| F1 (likely) | Garden beds that turn, slim planters and plant pots, round rooms, glass corridors and greenhouses | [beds](../HANDOFF.md#garden-beds-that-turn-26-december-2026), [glass](../HANDOFF.md#glass-corridors-and-round-greenhouses-26-december-2026) |
| F2 | Strawberries that bear again | [crops](../HANDOFF.md#clearing-plants-and-crops-that-bear-again-26-december-2026) |
| F3 | Herbs, carrots with deep beds, tomatoes and grapes with plant supports | [herbs](../HANDOFF.md#herbs-27-december-2026), [roots](../HANDOFF.md#root-vegetables-and-deep-beds-27-december-2026), [vines](../HANDOFF.md#tomatoes-grapes-and-plant-supports-27-december-2026) |
| F4 (likely) | Shared grow light, growing shelf, Water saver | [light](../HANDOFF.md#shared-grow-light-27-december-2026), [shelf](../HANDOFF.md#growing-shelf-27-december-2026) |
| F5 | Water trays, compost and plant food, Water recycler | [tray](../HANDOFF.md#water-tray-27-december-2026), [recycler](../HANDOFF.md#water-recycler-27-december-2026) |
| F6 | Automatic picker and sower | [picker](../HANDOFF.md#automatic-picker-27-december-2026), [sower](../HANDOFF.md#automatic-sower-27-december-2026) |
| F7 | Wheat, kitchen and food | [kitchen](../HANDOFF.md#kitchen-and-food-27-december-2026) |
| F8 | Collecting seeds, Seed table, Breeding table | [seeds](../HANDOFF.md#collecting-seeds-27-december-2026), [breeding](../HANDOFF.md#breeding-table-27-december-2026) |
| F9 | Large glass dome, orchard, Farm rover, Farm computer | [dome](../HANDOFF.md#large-glass-dome-27-december-2026), [rover](../HANDOFF.md#farm-rover-27-december-2026), [computer](../HANDOFF.md#farm-computer-27-december-2026) |

### Sound effects

The three batches of new procedural effects are in the game since version 259. [SOUND-INVENTORY.md](../SOUND-INVENTORY.md) is the only list of them: add every new sound there. Still open: the balance by ear on real speakers, headphones and phones.

### Music

**Approved.** New original music, generated in the browser like everything else you hear. It is warm, spacious and cozy, and varied enough for long sessions.

- Keep the separate settings for music and effects, mute, and the crossfade between indoors and outdoors. Keep the behaviour of day and night, pausing, a hidden tab and the first press that allows audio.
- Effects stay audible over the music. The new music changes no effects.
- No samples or recognisable melodies from other work.

**Shipped in version 263**, on the owner's decision. `node tests/mining-audio.mjs` checks the crossfade at the airlock, the music switch, a suspended tab, the change of track and that every voice is cleaned up. It renders 90 seconds, so the long session and the listening below are still open.

**Acceptance:** comparisons by ear between the old and new music, indoors and outdoors, by day and by night; at least one long session of 30 minutes without obvious repetition; all transitions, also during a fade; no growth in audio nodes or processor use over that session; the muted tests; a phone with its own speaker. The owner chooses after listening.

### Deferred ideas

These come from [HANDOFF.md](../HANDOFF.md), which has the context. None of them is approved work.

**Decisions for the owner**

- Uranium stays manual, or ore rigs may mine it too.
- Nine seeds from one ripe tree pay for nine new trees. That may be too generous.

**Possible later work**

- Larger ridges and ledges with a lit and a shadow side, and better contrast of ores at night on every terrain.
- A Farm rover that serves other places, brings crops to sowers, or is steered by the Farm computer.
- Faster catch-up for farms with very many fast belts.

**Checks nobody has done yet**

- A real phone, browsers other than Chromium, saving inside MvL OS, a screen reader.
- The balance in a full playthrough, from the lander to the last research.

## Keeping this library up to date

1. **One home for each fact.** Plans live here, today's behaviour in HANDOFF.md, sounds in SOUND-INVENTORY.md. Link instead of copying.
2. **Starting a phase:** set its status in the roadmap above to "In development", and read its open decisions first. Ask the owner about those that block it.
3. **Shipping a phase:** in the same release, set the status to "Shipped", write how it works and what was not verified in HANDOFF.md, and link there. Leave the plan with a short note about what turned out differently.
4. **A decision:** move the item from Open to Approved with the date. An idea that is dropped stays in one line with the reason, so nobody proposes it again by accident.
5. **A number:** it stays Tuning until it was measured in the real game. Then write how it was measured.
6. **Every edit here** needs a version, a changelog line and a stamp, see [AGENTS.md](../AGENTS.md). Check that relative links still work.
