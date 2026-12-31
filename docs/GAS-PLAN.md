# Industrial expansion | Gases, G1 to G12

Back to the [index](README.md). Power measurements are in [POWER-BALANCE.md](POWER-BALANCE.md), travel beyond the Moon is in [SPACE-PLAN.md](SPACE-PLAN.md).

**Status:** direction approved by the owner. G1 is in the game since version 268, G2 since version 271, G3 since version 273, G4 since version 277, G5 since version 292 (its materials since 290 and 291), G6 since version 294, G7 since version 295, G8 since version 301 (saved flights since 300), G9 since version 303 (the Atmosphere Monitor since 302), G10 since version 304, and G11 since version 307 (its gas buggy since 306). The rest has not started. Each phase says what is **Approved**, what is only **Tuning** and what is still **Open**. All numbers are tentative.

## What it adds

Water and power become gases, gases become faster furnaces, new materials, stored energy and rocket fuel, and those lead to other worlds. The player gets:

- a use for surplus solar power
- a second kind of network beside power, water, belts and data
- faster and more efficient industry for those who want it
- a reason to plan the next rocket while the last one is still away

## Principles

**Approved**

1. **Real materials, simple rules.** Hydrogen, oxygen and CO₂ behave recognisably. No chemistry lessons, no simulated turbulence.
2. **Every mistake can be put right.** No explosions, no permanent damage, no pipes that are spoiled for good. A mixed-up network waits, explains itself and can be cleaned.
3. **Life support comes first.** Industry never takes the last air, water or power that people need.
4. **The early and middle game do not get worse** because someone has not researched gas. The furnace change in G4 is the one deliberate exception, and has its own checks.
5. **Existing farms keep working** without any change by the player. The save format stays at version 7.
6. **Optional depth.** Fuel, greenhouse gas and the gas computer reward the player; none is needed to survive or to trade.

## Phases and dependencies

| Phase | What | Tier | Needs |
|---|---|---|---|
| [G1](#g1-gas-pipes-and-storage) | Gas pipes, tanks, valve, pump, gauge | 2 | – |
| [G2](#g2-electrolyser) | Electrolyser | 2 | G1 |
| [G3](#g3-mixing-and-filtering) | Mixers and filters | 3 | G2 |
| [G4](#g4-electric-and-gas-furnaces) | Slower electric furnace, fast gas furnace | 3 | G3 |
| [G5](#g5-advanced-materials) | Advanced materials | 3 | G4 |
| [G6](#g6-fuel-cells) | Fuel cells | 3 | G2 |
| [G7](#g7-liquid-fuel-and-the-pad-reserve) | Liquefier, cryogenic tanks, pad reserve | 3 | G2, G5 |
| [G8](#g8-rocket-services) | Rocket services | 3 to 4 | G7 |
| [G9](#g9-atmosphere-and-greenhouse-gas) | Atmosphere Monitor, CO₂, greenhouse gas | 2, 3 and 4 | G3 for CO₂ |
| [G10](#g10-gas-automation) | Gas computer | 4 | G2, best after G6 and G8 |
| [G11](#g11-gas-vehicles) | Gas buggy and scout | 4 | G2, G5 |
| [G12](#g12-helium-3) | Helium-3 harvester | 4 and up | G5, G11 |

Tiers 1 and 2 use the basic bench, Tiers 3 and 4 need the AI computer. The tiers are Tuning. An earlier sketch put cryogenic storage and all of G9 in Tier 4; the Atmosphere Monitor became a cheap project in Tier 2 and the first CO₂ project Tier 3.

**Releases, first proposal:**

1. **Gas foundations:** G1 to G3
2. **Industrial revolution:** G4 to G6
3. **Orbital economy:** G7 and later, in several releases

Every phase is a playable whole of its own. G1 alone gives a player little to do, so it is best announced together with G2.

## Rules shared by all phases

### Gases

| Gas | Colour (Tuning) | From | For |
|---|---|---|---|
| Hydrogen | light blue | G2 | fuel mixture, fuel cells, rocket fuel, vehicles |
| Oxygen | white | G2 | life support, fuel mixture, fuel cells, oxidizer |
| Fuel mixture | amber | G3 | gas furnaces |
| CO₂ | grey | G9 | greenhouses |
| Nitrogen | purple | later | open |

Colour is never the only sign: pipes, tanks and menus also show a name or symbol.

### Waiting is explained

A machine that cannot work says what it needs, what it has now and what to do about it. For example:

> Gas furnace — Waiting. Fuel mixture required. This pipe contains hydrogen. Connect a gas mixer.

### Building it to last

**Approved**

- **One list of resources** that a new gas or liquid can be added to. No separate code for each gas.
- **Gas and liquid storage are separate.** Hydrogen in a gas tank and liquid hydrogen are different goods.
- **Named connections.** A machine has an input or output for a purpose, such as "hydrogen out". Do not guess from which side a pipe touches.
- **A network belongs to a place.** Never assume that there is one base; [other worlds](SPACE-PLAN.md) will have their own.
- **Vehicles are descriptions** (speed, energy, cargo, artwork) that share code.
- **Rocket destinations are general:** place, time, service, cargo and arrival, not only "Earth".
- **Each location describes its surroundings:** sun, air, gravity, temperature.

### Where it meets today's game

- **Not on water pipes.** Everything on a water pipe conducts, also the machines between two pipes. An electrolyser would join hydrogen and oxygen at once. Gas needs its own network with separate connections.
- **Saves.** New fields get a default when an older version 7 save is loaded. New objects in `gm.S.objs` must be known to `evidence()` in `dome-repair.js`, or a damaged save counts them as standing outdoors.
- **Being away.** Today oxygen, life support and lights stand still while the game is closed; crops, machines and belts go on. Every phase says which side it is on.
- **New machine checklist:** artwork, size, name, recipe, research, info text, Field Guide page, sounds in [SOUND-INVENTORY.md](../SOUND-INVENTORY.md), and lessons for both mouse and touch.
- **Research tree.** A "Gas engineering" branch is proposed. The tree is already tall, so measure it at all the screen sizes in `tests/tree.mjs` first.

### Acceptance checks for every phase

A phase is done when all of these are true, together with its own list:

1. **Nothing gets lost.** What was made equals what was used, stored, released on purpose or lost in a way the player is told about. Checked over a long run.
2. **Eight hours away** gives the same result as eight hours of play with steps of a second, within rounding and the rules above. The catch-up stays about as fast as before the phase.
3. **Saves v7.** A save from before the phase loads with nothing changed. Saving, closing and loading in the middle of any job keeps that job.
4. **A farm that ignores the phase** plays as before, with the same power, water, crops and prices.
5. **Desktop and phone.** Every action works with a mouse and by touch, targets are at least 44 pixels, nothing overlaps at the sizes in `tests/field-guide.mjs`. An emulated phone is not a real phone: say which was used.
6. **Low power, no power, full, empty, removed and moved** all leave the machine in a state it can come back from.
7. **Even and uneven frames,** at 60 and 144 frames a second, give the same totals.
8. **Texts:** Field Guide, a lesson for mouse and one for touch, waiting texts, research and recipe.
9. **The full tests** pass, one at a time and muted, and HANDOFF.md says what was not verified.

### Art and sound

**Approved.** Heavier and more industrial than the starter equipment: gauges, insulated tanks, moving pipes, glowing furnaces, quiet compressors and a soft release of pressure. Sounds stay calm; a machine that runs all day must not get tiring. Keep floors and pipes readable: the owner found a busy belt texture distracting.

---

## G1 Gas pipes and storage

*Tier 2. Shipped in version 268, see [HANDOFF.md](../HANDOFF.md#gas-engineering-first-part-28-december-2026).*

**Approved**

- Gas pipes, separate from water pipes.
- A small gas tank and a large outdoor gas tank. Neither uses power.
- Valve, pump and gauge.
- Tanks visibly fill. A gauge shows the gas, the amount and the direction of flow.
- A network may hold a mixture. That is a state to solve, never a disaster.

**Tuning:** small tank 100 units, large tank 500 units, both 0 kW.

**How it works.** Pipes join connections into a network. Tanks in one network level out, as water tanks do. A valve splits a network when it is closed. A pump moves gas one way, so a reserve can be kept behind it. Removing a tank or pipe never deletes gas silently: it moves to the rest of the network, or the game asks before releasing it.

**Open**

- Does a pump use power, and how much?
- Does "pressure" matter, or only the amount? Recommendation: only the amount, shown as a fill level.
- Do pipes hold gas themselves? Recommendation: no, only tanks do.
- What happens to gas in a tank that is picked up?

**What was built, and turned out differently.** The game had to do something on the four open points. The owner approved these choices on 29 December 2026:

- A pump uses 1.5 kW, only while it moves gas, and moves 2 units a second.
- Only the amount counts, shown as units and a fill level, as recommended.
- Pipes, valves and pumps hold no gas, as recommended.
- A tank that is picked up keeps its own share for the next tank of that size, instead of pushing it into the network or asking. Nothing is ever released, also when there is no room elsewhere.

There is no separate gauge to build: every tank, valve and pump has one in its window. A pipe, valve or pump that would mix gases, there or behind running pumps, warns first, because taking them apart again takes the filter of G3. The electrolyser of G2 is the first machine that makes gas.

**Checks:** joining, splitting and joining again keeps the exact total. A closed valve holds for 8 hours. Two gases meeting give a mixture with the right shares. Gas and water pipes never join. Moving a tank too far away leaves a loose pipe, as cables do. A large network does not slow down drawing on a phone.

## G2 Electrolyser

*Tier 2. Needs G1.*

**Approved**

- Water and power become hydrogen and oxygen, with **two separate outputs**.
- It stops when an output is full, and says which one.
- An optional mode that works only by daylight or on surplus power.
- **A water reserve:** it leaves a chosen amount for plants and people.
- **An oxygen reserve with priority:** life support is filled before industry gets any.
- The existing oxygen generator keeps working exactly as an independent backup. Stored oxygen is used first.

**Tuning:** twice as much hydrogen as oxygen, as in real water. The numbers below have not been tried in a full playthrough yet.

**How it works.** Surplus means that the batteries are above a chosen level and more power comes in than goes out. Use two levels, such as on above 80% and off below 70%, so it does not flicker.

**The generator no longer wastes power.** Since version 261 it holds 1 bar for 1.6 kWh and 0.6 water per room and 720 s of play (a cycle until version 284), see [the measurements](POWER-BALANCE.md#version-261-measured-again). Balance G2 against those numbers: stored oxygen saves little on a base that is already full.

**What was built, and turned out differently.** See [how it works](../HANDOFF.md#electrolysis-and-stored-oxygen-28-december-2026). The owner approved these choices:

- Hydrogen may be released with a switch that is off at first, as recommended. What is let out is counted and shown.
- The electrolyser works while away. Stored oxygen stands still then, like the air.
- One unit of oxygen is one bar in one room.
- 8 kW, and 1 water in 30 seconds becomes 8 hydrogen and 4 oxygen. The generator makes more air from the same water for less power, so there is nothing to gain by going round.
- Spare power is not an on and off level. The batteries fill first, to 60, 80 or 100%, and then the machine takes exactly what is left over. That cannot flicker and never drains a battery.
- It leaves 25, 50 or 75% of its water tanks, at first 50%.
- A separate small machine, the Oxygen vent, brings stored oxygen into the base. It needs no power and keeps 25, 50 or 75% of its tanks away from pumps and other machines.
- The oxygen generator was not changed here. It was repaired in version 261 and now makes only what leaks away, so stored oxygen saves little power. Its worth is a reserve for a blackout or an empty water tank.

**Checks:** hydrogen, oxygen and water add up. The water reserve holds with plants, melter and generator all drinking. Life support still works with an empty tank, no electrolyser, a closed valve and a mixed network. Surplus mode does not flicker at dusk, and never empties a battery that lasted the night before.

## G3 Mixing and filtering

*Tier 3. Needs G2. Shipped in version 273, see [HANDOFF.md](../HANDOFF.md#mixing-and-filtering-gases-29-december-2026).*

**Approved**

- **Real mixed networks.** What is in the pipe is what arrives.
- A mixer makes fuel mixture from hydrogen and oxygen.
- A filter takes one gas out of a mixture.
- **Any mixture can be recovered.** With filters, or by emptying a network on purpose.
- Tanks can be reserved for one gas.
- **A generous range for fuel mixture** (29 December 2026), so rounding never stops a machine. Building and tuning a mixer should still mean something: a visible target, a gauge that shows whether the blend is in range, and a clear reason when it waits.
- **Fuel mixture is a gas of its own** (29 December 2026), so a filter and a mixer do not fight.
- **Releasing gas costs nothing but the gas** (29 December 2026).

**Tuning:** none of these numbers have been tried in a full playthrough yet.

| What | Number |
|---|---|
| Blend | 2 to 1 by default, 55 to 80% hydrogen is good enough |
| Dial | 12 parts over the two inlets, so with clean gases 7, 8 and 9 are in range |
| Gas mixer | 2 units a second, 2 kW while it mixes; 1 unit of gas becomes 1 unit of fuel mixture |
| Gas filter | 1 unit a second, 3 kW while it filters |
| Leftovers that stop nothing | 5% of the gas at an inlet, or 1 unit when that is more (an electrolyser: 1%, or 1 unit) |
| Research | Tier 3, 5 tech and 5 advanced packs, after Electrolysis |
| Gas filter costs | 4 iron plates, 2 copper ingots, 2 glass, 2 wafers |
| Gas mixer costs | 5 iron plates, 4 copper ingots, 3 wafers |

**How it works.** A network has shares, for example 70% hydrogen and 30% oxygen. A machine checks whether those shares suit it. A reserved tank refuses anything else and says so. Life support accepts oxygen only.

**What was built, and turned out differently.**

- An inlet of the mixer may hold a mixture. The blend is counted from what really arrives, and the dial puts it right. So swapped pipes need another setting, not another farm.
- Every blend in the range makes the same fuel. Leaning to one side saves the gas that is short.
- A reserved tank is refused where a pipe or valve would join it to another gas. When a pump brings another gas, the tank closes its port, keeps its own gas and opens again when the pipe is clean.
- Reserving and emptying need no research, because they help most before there is a filter.
- The question before mixing from G1 stays: taking gases apart takes a machine, time and power. It never forbids anything, and now names the filter as the way back.
- Nothing burned fuel mixture before [G4](#g4-electric-and-gas-furnaces).

**Checks:** a network of any two or three gases can be cleaned to separate tanks with nothing missing. Connecting the wrong pipe by accident and undoing it takes no rebuilding. Tiny leftovers do not block a machine forever. No mixture can hurt the player or damage a building.

## G4 Electric and gas furnaces

*Tier 3. Needs G3.* **In the game since version 277.** How it works: [HANDOFF.md](../HANDOFF.md#electric-and-gas-furnaces-29-december-2026).

**Approved**

- The electric furnace takes **twice as long at half the power**. Each plate costs the same energy.
- The gas furnace is **four times as fast as the new electric furnace**, twice as fast as the old one.
- The gas furnace burns fuel mixture and uses no electricity directly. Its fuel does cost power, in the electrolyser.
- Same recipes, belts and data links as the electric furnace.

**Approved by the owner on 29 December 2026**, the points that were open:

- The slower electric furnace arrives in the same release as the gas furnace.
- It applies to every electric furnace, also the one in the shelter, so they stay the same. Since version 308 the shelter takes 4 s until the base has a furnace of its own, for 300 items at most.
- It applies to existing farms at once. There is no free furnace, cheaper recipe or other compensation; the changelog says it plainly.
- An item in the gas furnace costs about 10% more energy than one in an electric furnace, counted back to the electrolyser and the mixer. Setting up gas already takes effort. With a bigger penalty, placing more cheap electric furnaces would be the better choice.

**Tuning**

| Furnace | Time for one item | Energy |
|---|---|---|
| Electric, until version 276 | 8 s | 3 kW, 0.4 kWh per item |
| Electric | 16 s | 1.5 kW, 0.4 kWh per item |
| Gas | 4 s | 1.25 units of fuel mixture, 0.4375 kWh per item |
| Industrial, idea only | 2 s | open |

The project costs 6 tech and 6 advanced packs, the gas furnace 10 iron plates, 4 copper ingots, 2 glass and 2 wafers.

**The fuel for one item, from the numbers in the code** (kWh = kW × minutes):

1. Electrolyser (`SPLIT`): 8 kW for the 30 s of 1 water is 4 kWh for 8 + 4 = 12 units of gas, so 0.3333 kWh for each unit.
2. Mixer (`MIXER`): 2 kW for 2 units a second is 0.0167 kWh for each unit. It makes 1 unit of fuel from 1 unit of gas.
3. Together 0.35 kWh for 1 unit of fuel. The aim of 0.44 kWh is 1.257 units, rounded to **1.25**. That is 0.4375 kWh, 9.4% above 0.4 kWh.

`tests/gas-furnace.mjs` does this sum again with the numbers of the game, so it fails when somebody changes the electrolyser or mixer without looking at the furnace. Pumps are not counted: a furnace, mixer and electrolyser need none between them.

A working furnace burns 0.3125 units a second. One mixer feeds six. One electrolyser at full speed makes 0.4 units a second, enough for one and a quarter. A small tank holds enough for 80 items.

**What it does to a new farm.** A rough count of the recipes from the lander to a first working room gives about 38 smelted items: 5 minutes on one furnace before, 10 minutes now. The furnace goes on while the player is outside, so not all of that is waiting. [Measured](POWER-BALANCE.md#the-slower-electric-furnace-version-277), a weak solar farm stands still less often, but one furnace makes fewer plates. This is the only step in the plan that makes the start slower.

**Checks:** all three kinds of furnace keep their job through a save from the version before; an item that was half done stays half done. Belts keep up with a gas furnace. When the fuel runs out the item waits and is not lost. All of these are in `tests/gas-furnace.mjs`. **Not done yet:** a new game, played by hand from the lander to the first harvest, timed before and after. The 5 and 10 minutes above are an estimate.

## G5 Advanced materials

*Tier 3. Needs G4.* **In the game: hardened steel since version 290, ceramics and reinforced glass since 291, and one thing to make from each since 292.** The three materials below that nothing needs yet wait for later phases. How it works: [HANDOFF.md](../HANDOFF.md#advanced-materials-30-december-2026).

**Approved**

- New materials that only a gas furnace makes.
- They are for **new, advanced equipment only.** Every recipe of today stays possible with an electric furnace.

| Material | Meant for |
|---|---|
| Hardened steel | heavy machines, vehicle chassis |
| Industrial ceramics | furnace linings, insulation |
| Heat-resistant alloy | engines, hot machines |
| Reinforced glass | advanced domes and windows |
| Heat shield | entering an atmosphere |
| Superalloy | craft that fly between planets |

**Approved by the owner on 30 December 2026**, the points that were open:

1. **Recipes with more than one ingredient come first, with hardened steel only**, in a release of their own. They work through the whole chain: input box, hatches, belts, data links, Keep making and Keep in stock.
2. **Then industrial ceramics and reinforced glass**, also in a release of their own.
3. **Then one new thing for each of the three materials.** Hardened steel: a stronger gas pump or a larger gas tank. Ceramics: a lining that makes a gas furnace use 10% less fuel. Reinforced glass: something for a large glass dome.
4. The heat-resistant alloy, the heat shield and the superalloy stay in this plan for later, when something needs them.

**Tuning**

| Material | Ingredients for one | Time | Fuel mixture |
|---|---|---|---|
| Hardened steel | 2 iron plates and 1 titanium | 8 s | 2.5 units |
| Industrial ceramics | 3 quartz and 1 ice | 6 s | 1.875 units |
| Reinforced glass | 2 glass and 1 titanium | 8 s | 2.5 units |

- Only in a gas furnace. It burns by the second, 0.3125 units, so a material that takes twice as long takes twice the fuel. That follows from G4 and was not chosen separately.
- The titanium is the raw one from the rocks. It can be mined long before the gas furnace.
- The project **Advanced materials** costs 8 tech and 8 advanced packs and comes after the gas furnace. It also opens the three things below. The panes need the project Large glass dome as well.

| Made from the materials | Recipe | What it does |
|---|---|---|
| Steel gas tank | 8 hardened steel and 4 copper ingots | Holds 2,000 units, four times a large tank. Outdoors, 34 by 20 steps, one port |
| Furnace lining | 6 industrial ceramics | That gas furnace burns 10% less: 1.125 units instead of 1.25 for an ordinary item, 2.25 for steel |
| Reinforced panes | 8 reinforced glass and 4 iron plates | Plants in that large glass dome grow 75% faster by day instead of 50% |

**Choices made while building:**

- **A larger tank, not a stronger pump.** One pump moves 2 units a second, and that is six gas furnaces at once. What runs short is room: hydrogen for the night, for fuel cells (G6) and for the pad reserve (G7).
- **The lining goes into a gas furnace that stands**, from its window, like a data link, and comes out again.
- **The panes go on a dome that stands**, from the menu of its floor, like a plant support. A second kind of dome would have made players take down a farm to improve it. Air, light and power of the dome stay the same.
- Picking up the furnace or the dome gives the lining or the panes back too.

**How it turned out:** the player sets a gas furnace to one material, and then it does nothing else. A furnace that would guess from what is inside could start on ordinary plates that were meant for steel. Each ingredient has a slot of its own. When a belt brings too much of one while the other is still behind it, the furnace passes the extra items to its output, because nothing else can free the belt.

**Checks:** two ingredients arriving unevenly on one belt never block the machine for good. Keep in stock does not make too much with several furnaces. Cancelling gives back every ingredient. A test goes through all older recipes and proves that none needs a new material. A lining saves 10% for every kind of work and never changes the time. Lining and panes survive saving, another floor and picking up. All of these are in `tests/alloys.mjs`.

## G6 Fuel cells

*Tier 3. Needs G2.* **In the game since version 294.** How it works: [HANDOFF.md](../HANDOFF.md#fuel-cells-30-december-2026).

**Approved**

- Hydrogen and oxygen become power and water.
- Modes: **always on, only at night, only in an emergency, keep the battery above a chosen level.**
- An idle fuel cell uses nothing.
- **The full cycle always loses energy.** Water to gas and back must never give power for free.
- It respects the oxygen reserve for life support.
- **It only covers the load** and does not charge batteries, except in the mode that keeps a chosen level (30 December 2026).
- **An emergency is just above the point where machines start to slow down**, worked out from `RESERVE` in `js/units.js`: 1 kWh above it, so 10 kWh now (30 December 2026).
- **The water comes back as water, into a water pipe.** Without room for it the fuel cell waits and says why. It is not plant water, so a Water recycler gives nothing back for it (30 December 2026).

**Tuning**

| | Value |
|---|---|
| From 8 hydrogen and 4 oxygen (the gas of 1 water, made with 4 kWh) | 2.6 kWh (65%) and 0.9 water (90%) |
| At full speed | 12 kW, from about 37 hydrogen and 18.5 oxygen a minute of play |
| A full large tank of hydrogen, with half as much oxygen | 162 kWh, about 13.5 minutes of play at full speed |
| Levels to keep | 25, 50 or 75% of the batteries, and never less than an emergency |
| Project | Tier 3, after Electrolysis, 5 tech and 5 advanced packs |
| Recipe | 6 iron plates, 4 copper ingots, 2 titanium alloy, 3 wafers |

**Smaller choices made while building**, for the owner to look at:

- **It always fills the last 6 kWh**, in every mode, while it runs. That part is for the air and the airlock. Without it a base that went dark would stay dark, because life support uses what comes in first.
- It makes nothing for an electrolyser, and electrolysers on spare power wait until the batteries reach the level that a fuel cell keeps. So the two never work against each other.
- Pure hydrogen and oxygen through two inlets, not fuel mixture. It needs no power and no cable, and stands inside.
- A new one is off and set to Emergency.
- It is in the Power group of the Build window, because it makes power.
- It goes on while the game is closed.
- No sound, like the other gas machines.
- No advanced materials in the recipe, because this phase only needs G2.

**Why build one.** A battery is more efficient, also with the [proposed losses](POWER-BALANCE.md#fuel-cells-next-to-batteries). A fuel cell with a large tank stores far more, for as long as you like, from power that would be thrown away.

**Later idea:** waste heat for a heat network.

**Checks:** a closed loop of electrolyser and fuel cell with no other source always runs down, for every setting and frame rate. All four modes over a whole day and night, live and away. A blackout starts it without power from outside. No flicker around the chosen level. The forecast and the power window count it. All of these are in `tests/fuel-cell.mjs`.

## G7 Liquid fuel and the pad reserve

*Tier 3. Needs G2 and G5.*

**Approved**

- A liquefier turns gas into liquid at a high cost in power.
- **Fuel and oxidizer are separate:** liquid hydrogen and liquid oxygen, each with its own tank.
- Cryogenic tanks need cooling. They show how full they are, their temperature and whether cooling works.
- **Losing power is forgiving:** first a grace period without loss, then slow boil-off. Better insulation is a research project.
- **The landing pad has its own reserve for the next flight.** The rocket can be fuelled for its next trip while it is still away, and the pad shows when the reserve will be ready.

**Decided on 30 December 2026**

- **Grace and boil-off.** Without cooling a tank loses nothing for 6 hours on the Moon, which is 6 minutes of play. After that 1% of what is left boils off every hour. A whole night without any power costs 6% of what is in the tank.
- **Away:** the same rules as live, but one absence costs a tank at most what one night without power costs (6%, nothing with Better insulation). The owner approved this on 31 December 2026, version 310; before, 8 hours away without cooling took 99%. The forecast warns in the farm, in the Power window and in the main menu when a tank will start to boil off. A tank never becomes empty this way.
- **Cooling counts as a machine.** It slows down and stops together with the others when 6 kWh is left. The air goes first, and the grace period protects the tank.
- **The propellant processor and the refuelling station are deferred.** Today they would only be more buildings, because fuel has one use and one destination. Look at them again with G8 or G11.
- **Boiled-off gas that returns to a gas tank** is a research project for later.

**Tuning** (each a single constant in `js/cryo.js`, `js/pad-reserve.js` or `GASDEV`)

| Tank | Holds | Cooling | Kept cold for a day |
|---|---|---|---|
| Cryogenic tank | 1,000 | 2 kW | 48 kWh |
| Large cryogenic tank | 5,000 | 6 kW | 144 kWh |

| | Value |
|---|---|
| Liquefier | 1 gas becomes 1 liquid, 0.5 a second, 8 kW: 26.7 kWh for 100 |
| Grace period | 6 hours, 12 with Better insulation |
| Boil-off after that | 1% an hour of what is left, 0.5% with Better insulation |
| Cold again after cooling returns | three times as fast as it warmed up |
| Reserve for one flight | 100 liquid hydrogen and 50 liquid oxygen, pumped in within 100 s of play |
| Liquid fuel (project) | Industry, Tier 3, 10 tech and 10 advanced packs, after Advanced materials |
| Better insulation (project) | Industry, Tier 3, 8 tech and 8 advanced packs, after Liquid fuel |

The small tank takes 70% of what a small solar panel makes, so it is not a tank to own by accident. The measurements are in [POWER-BALANCE.md](POWER-BALANCE.md#liquid-fuel-version-295).

**How it works.** The estimate on the pad uses the real speed of the last 2 minutes of play and says "waiting for power" or "waiting for oxygen" instead of an endless time. Fuel in the reserve belongs to the next flight; the player can take it back.

**Smaller choices made while building** (the recommended option each time, under the owner's policy)

- Flights did not use the reserve yet in this version. Since [G8](#g8-rocket-services) a flight on your own fuel burns it.
- After taking fuel back the pad waits until the player chooses "Fill it again", so it does not pump the same fuel in at once.
- Pumping into the pad needs no power, and the reserve itself does not boil off.
- The reserve is kept when the pad is picked up, and goes along to the new place.
- The tank on the cold outlet decides which liquid a liquefier makes. A new tank starts with the liquid that has the fewest tanks, and an empty one can be changed.
- Cold and warm pipes never join. Valves and pumps work on both.
- A liquefier stands inside without a cable. Cryogenic tanks stand outside and need a power cable.
- An empty tank uses no power.
- Cooling that runs at a quarter of its speed or more still keeps a tank cold.
- The machines are made with hardened steel and ceramics from G5, some also with copper bars or wafers.
- No new sounds.

**Later:** liquid back to gas, a liquefier that only runs on spare power, boiled-off gas back to a tank, the propellant processor and the refuelling station.

**Checks** (in `tests/cryo.mjs` and `tests/pad-reserve.mjs`): grace and boil-off are equal live and away, up to the most that one absence can cost. A blackout shorter than the grace period costs nothing. The estimate is within 10% in steady conditions. A reserve survives saving, moving the pad and cancelling an order. No fuel appears or disappears, apart from what boils off.

## G8 Rocket services

*Tiers 3 to 4. Needs G7. In the game since version 301, see [HANDOFF.md](../HANDOFF.md#rocket-services-30-december-2026).*

**Approved**

- The first **three deliveries are sponsored:** today's speed, no fuel.
- After that the **standard service takes three times as long** and needs no fuel. *Changed in version 312, see below.*
- With your own fuel a flight takes **as long as today**.
- Flights that are already on their way when the update arrives **keep their time**.
- **Fuel is never required to trade.**

**Approved on 31 December 2026** (version 312)

- **Every flight burns fuel.** Without fuel of your own Earth sells it for **20% of what the goods bring in**, and the flight takes three times as long. This replaces the standard service that needed no fuel.
- **It comes out of the sale,** never out of the coins you have, so nobody can get stuck. An order alone costs nothing extra.
- With your own fuel you keep the full price: 25% more for the same load than with bought fuel.
- A flight that is already on its way when the update arrives keeps its pay.
- **No cargo limit.** The hold has none and stacks are 64, so a limit would almost never matter or only annoy.

**Approved on 30 December 2026** (the recommended option each time, under the owner's policy)

- **Farms from before the update get the three sponsored flights too.** Every farm starts with three. A flight that was already in the air is not one of them.
- **The first rocket after building a pad does not count.**
- **Sales and orders both count as deliveries.** Goods and an order in the same rocket are one flight.
- **The end of the sponsorship is told on the pad and in the launch console,** with the second and the third delivery, never in a window that opens by itself.
- **3× stays, about 52 s.** Express and Heavy cargo are not added yet. Play the standard service for a few hours before adding any service.
- **Own fuel goes by itself** when the reserve of the pad is full at launch. A button in the launch console saves the fuel; it is off at first.
- Sponsored flights go first and leave the reserve alone. A reserve that is only partly full is never used.

**Tuning**

| Service | Time | Fuel |
|---|---|---|
| Sponsored, first three | 1×, about 17 s | none |
| Fuel from Earth (`standard`) | 3×, about 52 s | bought: 20% of what the goods bring in |
| Fuelled | 1×, about 17 s | the reserve of G7: 100 liquid hydrogen and 50 liquid oxygen |
| Express, possible | 0.6×, about 10 s | more |
| Heavy cargo, possible | 1.5×, about 26 s, more cargo | more |

Dedicated export flights and long-range flights are possible later. Times count the flight itself; loading adds a second or two.

**What was built first** (version 300). Before that `gm.RK`, the rocket in flight, was never saved. When a game was loaded, or when the tab was hidden for more than 2 seconds, `catchUp()` completed every flight and paid at once. A standard flight of 52 s could then be skipped by switching tabs. Now a flight has a saved arrival time and service, and catch-up respects it. The number of sponsored flights is saved too. `S.ship` counts shipments of lettuce, not flights.

**Open**

- How 3× feels in a real game. It was not played for hours yet.

**Checks** (in `tests/flights.mjs` and `tests/rocket-services.mjs`): a flight pays exactly once through saving, loading, hiding the tab, closing for 8 hours and moving the pad. Hiding the tab does not shorten it. A flight from a version 7 save made before the update arrives on time. Several flights in a row while away use the right amount of fuel, and continue as standard when it runs out. An order placed without fuel always arrives.

## G9 Atmosphere and greenhouse gas

*Tiers 2 to 4. Shipped: the Atmosphere Monitor in version 302 and greenhouse gas in version 303, see [HANDOFF.md](../HANDOFF.md#greenhouse-gas-30-december-2026).*

**Approved**

- **Safety is always visible for everyone,** without research: low pressure, low air and what to do about it.
- A **cheap research project, the Atmosphere Monitor,** adds the details: pressure, oxygen, CO₂, other gases and how they change.
- CO₂ is captured from people and industry.
- A greenhouse injector makes plants grow faster, and stops by itself at the right level.
- CO₂ is never needed to survive or to grow crops.
- At first CO₂ is kept **apart from the air people breathe.** Nobody can be poisoned by a greenhouse.

**Tuning:** plants grow 10% faster with an injector, 15% with an advanced one and 20% at the best setting.

**Stacking.** Growth already improves with greenhouse glass, soil, plant food and breeding. CO₂ is one more step, and the total has a cap, so a plant never outruns its refills, the picker or the sower.

How many times as fast as a garden bed by lamplight, by day under reinforced panes, with plant food and three levels of breeding, at 1 bar. The time is seconds of play for one harvest, measured by `tests/co2.mjs`:

| Crop and place | Today | With 20% more | With the cap of 4 | Time today | Time now |
|---|---|---|---|---|---|
| Potato, deep bed | 3.43 | 4.12 | **4.00** | 35.0 s | 30.0 s |
| Carrot, deep bed | 3.43 | 4.12 | **4.00** | 26.2 s | 22.5 s |
| Lettuce, water tray | 3.22 | 3.86 | 3.86 | 14.0 s | 11.7 s |
| Herbs, water tray | 3.22 | 3.86 | 3.86 | 37.3 s | 31.1 s |
| Tomato with a support, bed | 3.22 | 3.86 | 3.86 | 74.6 s | 62.2 s |
| Strawberry, water tray | 3.22 | 3.86 | 3.86 | 87.0 s | 72.5 s |
| Lettuce, garden bed | 2.57 | 3.09 | 3.09 | 17.5 s | 14.6 s |

Only potatoes and carrots in a deep bed with every other bonus reach the cap: they get 16.6% instead of 20%. Everything else gets the full 20%. The shortest harvest is 11.7 s; a picker and a sower each take 4 s for one place.

**Approved on 30 December 2026** (the recommended choice, taken for the owner; each is one number or one row in `js/co2.js`)

- **First sources of CO₂:** people breathing in the base and compost bins at work, captured by a CO₂ scrubber. What it does not take leaves with the ventilation. The people count as long as the base has air to breathe, live and away.
- **Scope:** every Greenhouse room and every large glass dome has a level of its own. Glass corridors, other rooms and beds outside a greenhouse have none and get no bonus.
- **Without research** everyone keeps the safety readings of before: the pressure in the top bar indoors or below 0.5 bar, warnings about low air and what to do. The Atmosphere Monitor adds details, trends and history.
- **Stacking:** CO₂ is one step in `slowOf()`, and all bonuses by day together stop at 4 times. The cap never makes a plant slower than it was without CO₂.
- **The bonus is a straight line:** 100% CO₂ is 20%. The Greenhouse injector holds 50% (10%), the Advanced injector 50, 75 or 100% as the player chooses, 75% (15%) at first.
- **Water and light for one harvest stay the same,** because plants with CO₂ use both faster in the same measure.
- **An injector needs no power, the scrubber does,** by the gas it takes. A new machine is switched off, like the other gas machines.
- **A greenhouse that is picked up** leaves its CO₂ for the next injector, so none is lost.
- **Research:** the Atmosphere Monitor is Tier 2 and needs nothing, Greenhouse gas is Tier 3 after Compost, Greenhouse and Gas mixing, and Advanced greenhouse gas is Tier 4 after Advanced materials.

**Later**

- Controls for each dome.
- CO₂ from industry, such as furnaces: a row in `SOURCES`.

**Checks:** a farm without the monitor gets every safety warning it gets today. An injector stops and starts without wasting gas. The fastest crop with every bonus still follows the refill rules in [HANDOFF.md](../HANDOFF.md#air-pressure-and-the-last-refill-27-december-2026), live and away. The top bar fits on the narrowest phone.

## G10 Gas automation

*Tier 4. Shipped in version 304, see [HANDOFF.md](../HANDOFF.md#gas-computer-30-december-2026).*

**Approved.** An optional gas computer with simple rules, such as:

- keep hydrogen at 200
- keep a minimum of oxygen
- make fuel only when the batteries are above 80%
- stop electrolysis when water is below 25%
- **life support first**
- backup power at night

**How it works.** A short list of rules in plain sentences, chosen from menus. The order of the list is the order of importance, with life support always on top and not removable. Each rule shows whether it is active and why. The Farm computer is the example for the controls.

**Approved on 30 December 2026** (the first three were decided for the open points, the rest is the recommended choice, taken for the owner; the numbers are in `GPC` and `LIFE` in `js/gas-pc.js`)

- **At most 8 rules,** with life support as one of them, readable on a phone 320 points wide.
- **One computer for the whole base,** like the Farm computer. Each rule names its tank or its kind of machine from a menu. A second computer is refused with a message.
- **Without power** the computer stops and every machine follows its own settings. It goes on by itself when the power is back. Pausing it or picking it up does the same.
- **Its orders lie on top of a machine's own switch** and never change it, so there is nothing to put back.
- **It switches** electrolysers, gas mixers, liquefiers, CO₂ scrubbers and fuel cells. Pumps, filters and valves are left out because they can mix gases, and the player is asked about that first. Vents, injectors and gas furnaces already stop by themselves.
- **Five rules to add:** keep a gas at a level, keep a minimum of a gas, one kind of machine only with enough power, electrolysis only with enough water, and backup power at night. The last two are for the whole base, so once is enough.
- **When a rule has nothing to say** about a machine, the next one decides, and in the end the machine's own switch.
- **No flicker:** a machine starts again 5% above the amount (at least 2 units), or 5 points for batteries and water, and at the earliest 10 seconds after it was stopped.
- **Life support:** below 9 kWh all these machines except fuel cells wait, until there is 13 kWh, and no rule may stop a fuel cell. While the pressure is 0.1 bar below the setting, mixers and liquefiers take no oxygen. The part about pressure rests while the player is away, because the air stands still then.
- **Backup power at night** sets fuel cells to At night while it is dark. By day their own switch and choice count.
- **Amounts** count everything in the tanks, also the oxygen that is kept for the air. The machines still leave that part alone.
- **It uses 0.5 kW,** only while there is a machine to switch, and needs no cable or pipes.
- **Its rules move along** when it is picked up.
- **Research:** Tier 4 in Industry after Gas mixing, 6 advanced and 6 deep space packs. It costs 4 iron bars, 4 copper bars, 8 wafers, 2 glass and 2 titanium alloy.

**Checks:** rules that contradict each other do not flicker and the screen says which one wins. No rule can use the oxygen or water reserve. Everything the computer does can also be done by hand. Eight hours away follows the rules.

## G11 Gas vehicles

*Tier 4. Needs G2 and G5. The gas buggy is in the game since version 306, the scout with its scanner and beacons since version 307, see [HANDOFF.md](../HANDOFF.md#gas-vehicles-30-december-2026).*

**Approved**

- A gas-powered buggy.
- A scout for long distances: large range, small cargo space, scanning, map reveal and beacons.

**Approved on 30 December 2026** (decided for the three open points)

- **Refuelling: both ways.** A vehicle fills up by itself at its own hangar, which is joined to a gas tank. Anywhere else the player pours in a canister from the backpack or the trunk.
- **Running dry costs the same rescue as for the ordinary buggy,** 30 coins, plus a small part for the distance: 60 coins at most. Cargo is never lost. Bringing fuel by hand is the other way out.
- **Scanning shows what driving past does not:** ores and how much is in them, in a wide circle beyond the view, on the map and remembered. **Beacons** are markers with a name and an icon that the player puts on the map. They survive a save, and can be chosen as the place to go to.

**Tuning** (one row for each kind in `VEHICLES` in `js/vehicles.js`)

| | Buggy | Gas buggy | Scout |
|---|---|---|---|
| Speed | 165 units a second | 180 | 190 |
| Holds | 10 kWh | 40 hydrogen (making it takes 20 kWh) | 60 hydrogen |
| Driving takes | 4.2 kW | 0.16 hydrogen a second | 0.1 hydrogen a second |
| Lasts | 2 min 23 s | 4 min 10 s | 10 min |
| Range | 23,600 units | 45,000 units | 114,000 units |
| Trunk | 12 slots | 24 slots (16 until version 311) | 8 slots |
| Bringing it back | 30 coins | 30 coins, 1 more for every 2,000 units, 60 at most | the same as the gas buggy |

The times are seconds of play. A canister holds 20 hydrogen. A Gas hangar gives 1 hydrogen a second to each vehicle.

| Scanner (`SCAN` in `js/scout.js`) and beacons (`js/marks.js`) | |
|---|---|
| Reach | 1,600 units around the scout, about 50 regions; the eye reaches about 215 |
| Hydrogen | 2 for a scan |
| Time | 2.5 s, then 10 s of rest |
| Beacons | at most 30, names of 20 characters, 11 pictures |

**Smaller choices made while building** (the recommended or cozy option each time, under the owner's policy)

- **Hydrogen, not fuel mixture:** the table of gases above keeps hydrogen for vehicles, and G11 does not need G3.
- **A hangar of its own,** the Gas hangar: outside, with one gas pipe and no cable. It works without power and while the player is away. The ordinary Hangar did not change.
- **The gas buggy is the hauler** (approved by the owner on 31 December 2026, version 311): twice the trunk of the ordinary buggy. With 16 slots it was only 9% faster, and the scout beat it on speed and range.
- **One vehicle of each kind,** side by side. They are never solid, so they cannot block each other, a hangar or a person.
- **A canister goes in whole or not at all,** so nothing is spilled, and the empty one is kept. It also works in a vehicle that is not empty.
- **A tow from the seat.** In an empty vehicle a button calls for help, also in the ordinary buggy. It brings the vehicle, the driver, the backpack and the trunk home. It never costs more coins than there are.
- **Without any hangar** a tow ends at the landing pad.
- **A new vehicle comes with half a tank,** like the ordinary buggy.
- **Research:** Gas buggy is Tier 4 in Base after Hangar and Advanced materials, 6 advanced and 6 deep space packs. The vehicle, its hangar and the canisters are made with steel; the first two also with ceramics.
- **The scout** is Tier 4 in Base after the Gas buggy, for 8 advanced and 8 deep space packs, and is built in the same Gas hangar. It uses less hydrogen a second than the gas buggy, so that it is the best at distance and the worst at cargo.
- **A scan makes the land itself known too,** not only its ore, so there is one kind of explored land on the map.
- **The amount in a field is always what is left now,** also after mining there without a new scan. Land that was only driven past shows its ore without numbers, as before.
- **A scan goes on when the driver steps out,** and is refused, without taking gas, when everything in reach was scanned.
- **Beacons come with the Scout project,** can be put anywhere on the map, and are free. They are marks on the map only; the lamp that is called Beacon did not change.
- **No new sounds.**

**What was built first.** Version 305 replaced the one buggy (`gm.S.buggy`) by a list, a description for each kind and parking for each. The old names `rover`, `seeder`, `hangar`, `auto` and `rv` cannot be reused, because `noRover()` removes them from saves.

**Later ideas:** heavy hauler, autonomous mining rover.

**Checks** (in `tests/buggy.mjs`, `tests/vehicles.mjs` and `tests/scout.mjs`): the buggy of an older farm keeps its place, charge and cargo. Running dry anywhere can be solved without losing cargo. Two vehicles do not block each other, a hangar or the player. Map and beacons survive a save. Driving works by touch.

## G12 Helium-3

*Tier 4 and up. Needs G5 and G11.*

**Approved**

- A **helium-3 harvester:** a large tractor that slowly works the ground, with a wide head, a large store, its own fuel use, dust trails and an unloading station.
- Helium-3 is for exports, research, contracts, and later for fusion and spacecraft.

**Open**

- Driven by the player, automatic, or both? Recommendation: by hand first, with fields to work automatically as a later step.
- Does worked ground recover, and does the map remember it? The world has no edges, so remembering every tile could make saves very large.
- Price. It must not make farming pointless.
- What uses it before fusion exists? Exports and contracts need to be worth it alone.
- Is helium-3 stored as a gas from G1 or as an item?

**Checks:** 8 hours of harvesting adds a small, bounded amount to a save. Coins per hour are compared with the best farm. A full or empty harvester waits and explains itself. Dust does not slow down a phone. The harvester cannot drive over buildings, ores or people.

---

## Rollout

1. One phase at a time, in its own branch and with its own release, following [AGENTS.md](../AGENTS.md).
2. Settle the open decisions that block a phase before writing code. Take the others along as they come up.
3. Pay for groundwork just before it is needed: several ingredients (G5), saved flights (G8), several vehicles (G11). Each is a step of its own that changes nothing for players.
4. After each release from the list above, play for a few hours before tuning the next one.
5. An older copy of the game does not know new machines and goods, so a farm that has them cannot safely go back. Note that in HANDOFF.md with each phase.
6. Tell the player before a change that hurts, such as G4 and G8.

## Decisions needed first

| Decision | Blocks |
|---|---|
| Pressure or only amount; may gas be released | G1, G2 |
| When and where the slower furnace applies: decided on 29 December 2026 | G4 |
| Recipes with several ingredients: decided on 30 December 2026 | G5 |
| Boil-off while away: decided on 30 December 2026 | G7 |
| Sponsored flights for existing farms: decided on 30 December 2026 | G8 |
| Refuelling and running dry: decided on 30 December 2026 | G11 |
| Cap on growth bonuses: decided on 30 December 2026 | G9 |

Battery losses are a separate choice and block nothing here, see [POWER-BALANCE.md](POWER-BALANCE.md#open-decisions).

## Parked ideas

Not approved and not planned: a heat network, refrigeration, mining gas from an atmosphere, rare gases, and an extra kind of science pack (held back on purpose). Orbital stations, more moons and terraforming are in [SPACE-PLAN.md](SPACE-PLAN.md#parked-ideas).
