# Beyond the Moon | Travel and settlements

Back to the [index](README.md). This follows the [industrial expansion](GAS-PLAN.md).

**Status:** direction approved, nothing designed in detail or built. This page keeps the ideas together and shows what earlier phases must leave room for. There are no numbers yet; any that appear later start as Tuning.

## The idea

**Approved**

- Other worlds are places you **really travel to and play on,** not a menu that pays out coins.
- **A journey is prepared and takes time.** You need fuel, oxygen, provisions, room for cargo and fuel for the way back.
- Each world is **played separately,** with its own look, problems and reason to go.
- **Settlements stay.** Each has its own supplies, power network and automation, and keeps going when you are elsewhere.
- **Trade routes** connect them.
- **Research is shared** between all places, at least at first.
- **The Moon stays important** as the home and hub: shipyard, fuel and research.

## The order

Moon → Phobos and Deimos → Mars → Venus → Europa

| World | Character | What it brings |
|---|---|---|
| **Phobos** | small, dark, close to Mars | mining and logistics in orbit; first place away from home |
| **Deimos** | quiet and far away | a remote research outpost |
| **Mars** | a second farm, with a thin atmosphere | a full colony that grows its own food |
| **Venus** | platforms floating in the clouds | harvesting the atmosphere |
| **Europa** | ice, water and warmth from below | research under the ice |

**Phobos and Deimos** come first because they are small. They test travel, a second place and trade without a second full game.

**Mars** is the large step. An expedition brings a habitat, power, life support, the start of a farm, materials, a vehicle, food and water, and fuel for the return. Mars has air, though too thin to breathe, so a heat shield from [G5](GAS-PLAN.md#g5-advanced-materials) is needed.

**Venus** has no ground to build on. Platforms float where the pressure is bearable, and space is the scarce thing.

**Europa** is about ice, water, heat and discovery rather than production.

## A journey

1. **Choose** a destination and see what it asks for.
2. **Prepare:** load fuel, oxygen, provisions and cargo. The list shows what is missing, and whether you can come back.
3. **Travel.** It takes time in the game.
4. **Arrive** and unload. The first small shelter must work with what was on board.
5. **Return or stay.** The craft needs fuel for the way back, brought along or made there.

As everywhere in this game, a mistake may cost time and goods but never the farm. There has to be a rescue, as there is on the Moon.

## Provisions

Food from the kitchen gets a second use: provisions for a journey. Today's kitchen makes jam, juice, sauce and flour, only to sell. Whether every food counts the same is open.

## What must be ready first

| Needed | Comes from |
|---|---|
| Fuel, oxidizer and reserves | [G7](GAS-PLAN.md#g7-liquid-fuel-and-the-pad-reserve) |
| Flights with a saved arrival time, service and destination | [G8](GAS-PLAN.md#g8-rocket-services) |
| Heat shield and superalloy | [G5](GAS-PLAN.md#g5-advanced-materials) |
| Several vehicles | [G11](GAS-PLAN.md#g11-gas-vehicles) |
| Helium-3, perhaps for spacecraft | [G12](GAS-PLAN.md#g12-helium-3) |
| Networks that belong to a place | [rules shared by all phases](GAS-PLAN.md#building-it-to-last) |

**The hard part is the code, not the art.** `gm.S` is one farm in one world: one base, one power store, one terrain. A second place needs its own copy of what belongs to a place (land, buildings, power, water, gas, air, vehicles) beside what is shared (coins, research, lessons, settings). Do that as a step of its own, with the Moon as the only place, and prove that nothing changes.

## Suggested phases

This order is a proposal, not approved.

1. **S1, places in the code.** The Moon becomes the first of several places. Nothing changes for players.
2. **S2, a journey.** To Phobos and back with a small shelter.
3. **S3, a settlement that stays.** Phobos keeps working while you are away; a first trade route.
4. **S4, Deimos.** The research outpost.
5. **S5, Mars.** Expedition, atmosphere, second farm.
6. **S6, Venus,** and **S7, Europa.**

Plan each in detail only when the one before it has been played.

## Open decisions

- **How long is a journey,** and what do you do meanwhile? Fly along, or play on at the Moon? Does it go on while the game is closed? Recommendation: yes, like the farm.
- **Can you be in one place only?** Can you give orders at a distance?
- **How much of the other settlements is simulated** while you are away from them? Eight hours for five places must still catch up quickly.
- **Do settlements use supplies** when nobody is there? Today life support stands still while the game is closed. Recommendation: the same for places without the player.
- **Save format.** Several places may not fit in version 7. Changing it is a decision for the owner, and so is what happens to existing farms.
- **Size of saves** with several endless worlds, in browser storage and inside MvL OS.
- **Trade routes:** fixed times, or filled when needed as with Keep in stock? Do they use fuel?
- **Rescue** from another world, and what it costs.
- **Is research shared for good,** or do some worlds get their own?

## Acceptance checks

For every phase, beside the [checks for all phases](GAS-PLAN.md#acceptance-checks-for-every-phase):

- A farm on the Moon that never travels plays and saves as before.
- Existing saves load. If the format has to change, a copy is kept and the player is told first.
- Goods, coins, fuel and people exist in one place at a time through saving in every step of a journey, and nothing arrives twice.
- A player without fuel, air or provisions can always get home or be rescued.
- Eight hours away with every settlement running gives the same result as playing on, and loads within a few seconds on a phone.
- Networks and stock of one place never reach another without a trade route.
- Preparing a journey works by touch, and shows on one screen what is missing.
- It is always clear where you are, and how the other places are doing.

## Parked ideas

Not approved and not planned: orbital stations, more moons, terraforming, and fusion as a power source. Fusion is the likely later use of [helium-3](GAS-PLAN.md#g12-helium-3).
