# Power balance | Measurements and recommendations

First measured on 27 December 2026 with game version 259, and again on 28 December 2026 after the repair of the oxygen generator in version 261. The slower electric furnace of version 277 was measured on 29 December 2026; the tables of versions 259 to 261 are from before it. The battery loss of version 293 and the liquid fuel of version 295 were measured on 30 December 2026. Version 285 made days and nights twice as long; everything below the section about it is still for a cycle of 720 s. The recommendations at the end are advice, except where they say decided. Back to the [index](README.md).

## The short version

1. **Done in version 261:** the oxygen generator that never stopped cost small farms far more than any battery loss under discussion. It now throttles, see [the new measurements](#version-261-measured-again).
2. Battery losses hit solar farms without spare power and hardly touch farms with a surplus or an RTG.
3. Less battery capacity is no substitute for losses. It rarely changes anything where energy itself is short.
4. **Done in version 293:** a battery keeps 95% of what goes in. With the days of version 285 none of the six farms makes less, only the smallest farms without any surplus do, see [the measurements](#batteries-keep-95-version-293).

## Liquid fuel, version 295

**Farms that do not use it are the same.** The six farms and the small farms at night give the same numbers as in version 293, in every column (live, steps of 0.1 s).

What it costs:

| | Power |
|---|---|
| Making 100 hydrogen and 50 oxygen from water | 50 kWh and 12.5 water |
| Making them liquid | 40 kWh |
| One reserve for a flight, together | 90 kWh |
| Keeping one small tank cold, a day | 48 kWh |
| Keeping one large tank cold, a day | 144 kWh |

A base of three rooms with 900 liquid hydrogen and 900 liquid oxygen in two small tanks, and one more small battery. The liquefier runs without a pause from a gas tank that is kept full. Six cycles of 1440 s to settle, then the average of six, in steps of 0.1 s:

| Power | Liquefier | Made liquid a day | Liquefier, kWh | Cooling, kWh | Stopped, s | Boiled off a day |
|---|---|---|---|---|---|---|
| 1 large panel, 1 large battery | off | 0 | 0 | 96 | 0 | 0 |
| 1 large panel, 1 large battery | on | 330 | 101 | 50 | 659 | 78 of 1,800 |
| 2 large panels, 1 large battery | on | 720 | 192 | 96 | 0 | 0 |
| 1 large RTG | on | 720 | 192 | 96 | 0 | 0 |
| 1 small panel | off | 0 | 0 | 49 | 645 | 62 of 1,800 |

- **One large panel keeps two tanks cold, but does not also carry a liquefier.** That farm runs out every night and loses about 4% of its fuel a day. It still gains more than it loses.
- **Two large panels carry everything**, with 61 kWh left at the lowest point.
- **Even the smallest farm keeps most of its fuel:** 3 to 4% a day is lost on one small panel.

## Batteries keep 95%, version 293

**Decided by the owner on 30 December 2026:** the standard battery, small and large, has a round trip of 95%.

- The loss is taken once, on charging. All that is stored can be used, and capacity did not change.
- The 20 kWh built into the shelter and the 20 kWh built into the rooms lose nothing, as recommended below. Power that is used right away loses nothing either.
- Stores on one network fill evenly, and each pays its own loss. So a base with one small battery keeps 80 / (20 + 60 / 0.95) = 96.2% of its surplus, and one with a large battery 95.4%.
- **An advanced battery gets 98%** when it comes. It is not in the game yet: its tier, price and capacity are still open.
- The battery inside the buggy is no standard battery and loses nothing itself. Power that reaches it by way of a battery has already paid once.

Measured in steps of 0.1 s after 60 cycles to settle, one cycle of 1440 s, version 292 → version 293. Machines leave 6 kWh for the air in both.

| Farm | Lost while charging, kWh | Stopped, s | Lowest charge, kWh | Crops | Plates |
|---|---|---|---|---|---|
| Early A | 0.6 | 0 → 0 | 81.7 → 81.7 | 32 → 32 | none |
| Early B | 3 | 293 → 293 | 3 → 3 | 50.3 → 50.3 | 69.3 → 69.3 |
| Early C | 5.7 | 0 → 0 | 12.6 → 12.6 | 64 → 64 | 89.5 → 89.5 |
| Mid A | 10.4 | 137 → 137 | 3.2 → 3.2 | 42.7 → 42.7 | 80.2 → 80.2 |
| Mid B | 10.4 | 146 → 146 | 3.1 → 3.1 | 42.7 → 42.7 | 79.5 → 79.5 |
| Mid C | 0 | 0 → 0 | 80 → 80 | 48 → 48 | 89.5 → 89.5 |

| Small farm without the shelter, after 12 cycles | Lost while charging, kWh | Stopped, s | Lowest pressure, bar | Crops | Plates |
|---|---|---|---|---|---|
| 1 room, 1 small panel, 1 small battery, 1 bed | 1.7 | 252 → 271 | 1.00 → 1.00 | 25.3 → 25.2 | 70 → 68.8 |
| 2 rooms, 1 small panel, 1 small battery, 2 beds | 1.5 | 524 → 534 | 1.00 → 1.00 | 40 → 40 | 55 → 54.5 |
| 4 rooms, 2 small panels, 1 small battery, 2 beds | 3.2 | 335 → 335 | 0.83 → 0.83 | 48.7 → 48.7 | 67.2 → 67.2 |

- **The six farms make as much as before.** In a long day their batteries are full before sunset, so the loss comes out of power that was thrown away. What stops them at night is how much a battery holds, not what it loses.
- **A farm without any surplus pays for it, and its air is safe.** The two smallest stop 10 to 19 s longer per cycle and make 1 to 2% fewer plates. With 6 kWh kept for the air they stay at 1 bar. A farm without a battery notices nothing.
- **With the short days of before** (one cycle of 720 s, measured just before version 285) it did cost Early B something: 38 → 50 s stopped, the 12 s that the experiment with version 259 said, 29.3 → 28.3 crops and 40.2 → 39.5 plates. Mid B did not stop, against 17 s in the experiment, because the electric furnace is slower since version 277; after some 60 cycles it was slowed for 29 s.
- **Eight hours away:** the six farms stop as long and make as much as before.
- **Energy adds up:** made + unpaid = used + lost while charging + lost because full + change in charge, within a millionth of a kWh, in steps of 0.1 s, at 60 and 144 frames a second, with uneven frames and away.
- **The forecast is right.** From sunset with 60% charge it says 226 s for Early B, 428 s for Early C and 338 s for Mid A and Mid B; machines slow down after 225.3, 426 and 336.6 s. After a day of charging it is within 4 s too, which `tests/power.mjs` checks.

All results are in [version 293](measurements/power-balance-v293.md).

## Version 288, more kept for the air

**Decided on 30 December 2026:** machines slow down below 9 kWh and stop at 6, was 6 and 3. The air and the airlock use the rest. While less than 6 kWh is stored, what comes in fills that up before machines get it. Measured in steps of 0.1 s, version 287 → version 288, one cycle of 1440 s.

| After the shelter is gone, with a furnace | Lowest pressure, bar | Under 0.5 bar, s | Stopped, s | Crops | Plates |
|---|---|---|---|---|---|
| 1 room, 1 small panel, 1 small battery, 1 bed | 1.00 → 1.00 | 0 → 0 | 252 → 252 | 25.5 → 25.3 | 70 → 70 |
| 2 rooms, 1 small panel, 1 small battery, 2 beds | 0.42 → 1.00 | 51 → 0 | 514 → 524 | 40 → 40 | 55.5 → 55 |
| 2 rooms, 1 small panel, no battery, 2 beds | 0.27 → 0.75 | 166 → 0 | 626 → 640 | 34 → 34 | 48.7 → 47.8 |
| 4 rooms, 2 small panels, no battery, 2 beds | 0.15 → 0.24 | 321 → 199 | 642 → 656 | 34 → 34 | 48.2 → 47.2 |
| 4 rooms, 2 small panels, 1 small battery, 2 beds | 0.51 → 0.83 | 0 → 0 | 326 → 335 | 49.3 → 48.7 | 67.8 → 67.2 |

| Farm | Lowest charge, kWh | Stopped, s | Crops | Plates | Stopped, 8 hours away, s |
|---|---|---|---|---|---|
| Early A | 81.7 → 81.7 | 0 → 0 | 32 → 32 | none | 0 → 0 |
| Early B | 0.2 → 3 | 276 → 293 | 51 → 50.3 | 70.5 → 69.3 | 201 → 219 |
| Early C | 12.6 → 12.6 | 0 → 0 | 64 → 64 | 89.5 → 89.5 | 0 → 0 |
| Mid A | 0.4 → 3.2 | 129 → 137 | 43.3 → 43.3 | 80.5 → 80 | 63 → 71 |
| Mid B | 0.3 → 3.1 | 138 → 146 | 43.3 → 43.3 | 80 → 79.5 | 65 → 74 |
| Mid C | 80 → 80 | 0 → 0 | 48 → 48 | 89.3 → 89.5 | 0 → 0 |

- **Two rooms keep their air** through a night on one small panel, with and without a battery.
- **It costs about 1 to 2% of the output** of a farm that runs out at night, and nothing for the others.
- **Four rooms without a battery still lose their air.** Their own 20 kWh are not enough for a night, whatever the machines leave. One small battery solves it.
- **The first shelter still prints at night.** On its own reactor and 20 kWh, one cable print takes 8 s as before. When a run of prints empties the store it takes 60 s longer, once: two take 104 s instead of 44, five 680 instead of 620.
- **The forecast** stays within 2 s of the simulation, and energy adds up.

All results are in [version 288](measurements/power-balance-v288.md).

## Version 285, nights twice as long

**Decided by the owner on 30 December 2026:** 720 s of day and 720 s of night, was 360 and 360. A night takes twice the energy, a day makes twice as much, and no battery changed. Measured in the real game in steps of 0.1 s, version 284 → version 285. "Stopped" is the part of the night in which powered machines stood still.

| Farm | Lowest charge, kWh | Stopped, s a cycle | Stopped, part of the night | Lowest pressure, bar | Crops in 1440 s | Plates in 1440 s |
|---|---|---|---|---|---|---|
| Early A | 90.9 → 81.7 | 0 → 0 | 0 → 0% | 1.00 → 1.00 | 32 → 32 | none |
| Early B | 2.7 → 0.2 | 38 → 276 | 11 → 38% | 1.00 → 1.00 | 58.7 → 51 | 80.6 → 70.5 |
| Early C | 76.3 → 12.6 | 0 → 0 | 0 → 0% | 1.00 → 1.00 | 64 → 64 | 89.4 → 89.5 |
| Mid A | 87.2 → 0.4 | 0 → 129 | 0 → 18% | 1.00 → 1.00 | 48 → 43.3 | 89.6 → 80.5 |
| Mid B | 86.5 → 0.3 | 0 → 138 | 0 → 19% | 1.00 → 1.00 | 48 → 43.3 | 89.4 → 80 |
| Mid C | 80 → 80 | 0 → 0 | 0 → 0% | 1.00 → 1.00 | 48 → 48 | 89.4 → 89.3 |

The forecast stays within 2 s of the simulation, and energy adds up. All results are in [version 285](measurements/power-balance-v285.md).

**The start of the game holds.** With the shelter, one panel and one battery (Early A) nothing stops. A farm that did only what the missions ask and then recycled the shelter (one small panel, one battery, one room, one bed, a furnace) stands still for 252 s of the night, was 97 s, and keeps 1 bar.

**A second room on too little power loses its air now.** This is new: before, all of these kept enough to breathe.

| After the shelter is gone, 2 beds and a furnace | Lowest pressure, bar | Under 0.5 bar, s a cycle |
|---|---|---|
| 2 rooms, 1 small panel, 1 small battery | 1.00 → 0.42 | 0 → 51 |
| 2 rooms, 1 small panel, no battery | 1.00 → 0.27 | 0 → 166 |
| 4 rooms, 2 small panels, no battery | 0.63 → 0.15 | 0 → 321 |
| 4 rooms, 2 small panels, 1 small battery | 1.00 → 0.51 | 0 → 0 |

The machines stop at 3 kWh and the rest is for the air. That lasted a short night and not a long one.

**What would help, tried in a copy and not in the game:**

| Change | 2 rooms, 1 panel, 1 battery | 2 rooms, 1 panel, no battery | Early B |
|---|---|---|---|
| As it is | 0.42 bar, 51 s under 0.5 | 0.27 bar, 166 s | 276 s stopped |
| Machines stop at 6 kWh instead of 3 | 1.00 bar, 0 s | 0.75 bar, 0 s | 293 s stopped |
| Small battery 120 kWh instead of 60 | 0.42 bar, 51 s | 0.27 bar, 166 s | 108 s stopped |

- **For the air, keep 6 kWh instead of 3.** It is the smallest change that works, and costs almost no output. A larger battery does nothing there: these farms never fill the one they have.
- **For the machines, players can build it:** a second small battery brings Early B from 276 to 108 s, and with a third panel as well nothing stops. One small battery more is enough for Mid A and Mid B.

The first is done in [version 288](#version-288-more-kept-for-the-air).

## Version 261, measured again

**Decided by the owner on 28 December 2026:** the generator throttles to what is needed. It fills a base as fast as before.

One cycle of 720 s in steps of 0.1 s, version 260 → version 261. "Unpaid" is energy that was used from an empty battery, so for free.

| Farm | Generator, kWh | Generator, water | Stopped, s | Under 0.5 bar, s | Unpaid, kWh | Crops | Plates |
|---|---|---|---|---|---|---|---|
| Early A | 66.5 → 1.6 | 24.9 → 0.6 | 358 → 0 | 0 → 0 | 0 → 0 | 8 → 16 | none |
| Early B | 48.5 → 3.2 | 18.2 → 1.2 | 392 → 126 | 181 → 0 | 1.5 → 0 | 14 → 25.3 | 40 → 69.7 |
| Early C | 76.5 → 3.2 | 28.7 → 1.2 | 171 → 0 | 0 → 0 | 1.1 → 0 | 24.3 → 32 | 67 → 88.8 |
| Mid A | 96 → 6.4 | 36 → 2.4 | 0 → 0 | 0 → 0 | 0 → 0 | 24 → 24 | 88.8 → 88.8 |
| Mid B | 71.6 → 6.4 | 26.9 → 2.4 | 214 → 33 | 8 → 0 | 2.5 → 0 | 16.7 → 22.7 | 61.7 → 82.8 |
| Mid C | 96 → 6.4 | 36 → 2.4 | 0 → 0 | 0 → 0 | 0 → 0 | 24 → 24 | 88.8 → 88.8 |

- **No farm makes less** than before, live or away. This matches the experiment below.
- **Eight hours away is the same** as in version 260 for every farm.
- **Energy adds up:** made + unpaid = used + lost because full + change in charge, within a millionth of a kWh, in steps of 0.1 s, at 60 and 144 frames a second, with uneven frames and away. Batteries had no losses then.
- **The forecast is right.** From sunset with 60% charge it says 210, 320 and 320 s for Early B, Mid A and Mid B; machines slow down after 209, 319.5 and 319.5 s. In version 260 that was 132, 246 and 246 s. For the other three it gives no warning and nothing slows down.
- **Still possible:** ventilation of a base with an empty battery and nothing coming in is not paid for. It did not happen in these farms, and the repair leaves it as it was.

**Do it again.** `node docs/measurements/power-balance.mjs > new.md` measures this checkout in muted headless Chromium in about ten minutes. Part of the name of a table behind the folder, such as `away` or `nights`, measures only that one, so they can run side by side. It changes nothing in the game. For another version, run `git worktree add --detach ../old <commit>` and give `../old` as the folder. All results are in [version 293](measurements/power-balance-v293.md), [version 260](measurements/power-balance-v260.md) and [version 261](measurements/power-balance-v261.md).

The rest of this page was written for version 259, except where it names version 261.

## How power works today

One real minute counts as one hour of energy, so kWh = kW × minutes. A cycle of day and night is 24 minutes, half of it daylight (12 minutes until version 284).

| Source or store | Today |
|---|---|
| Solar panel, small / large | 6 / 15 kW at full sun; 68 / 170 kWh per cycle when clean. Dust costs up to 55% |
| RTG, small / large | 12 / 30 kW day and night; 288 / 720 kWh per cycle |
| Shelter reactor, exercise bike | 3 kW, 12 kW |
| Built-in store | 20 kWh for the shelter and 20 kWh for the rooms |
| Battery, small / large | 60 / 200 kWh |

- A battery keeps 95% of what goes in, since version 293. There is no limit on how fast it charges. Power that does not fit is lost.
- **Solar and RTG figures are net:** what a panel shows is what arrives. The loss belongs to storage, not to the panel or RTG.
- Below 9 kWh everything powered slows down. The last 6 kWh are kept for air and the airlock (6 and 3 until version 287).
- `forecast()` in `sim.js` predicts one cycle for the warning about an empty battery.

## The oxygen generator, until version 260

The generator stopped only when the pressure was at the setting at the start of a step, and the leak always left it just below. So it kept using its full 8 kW and 1 water per 20 s. How it works now is in [HANDOFF.md](../HANDOFF.md#air-pressure-and-the-last-refill-27-december-2026).

| | Until 260, running all cycle | Holding 1 bar without waste |
|---|---|---|
| Power per cycle | 96 kWh | 1.6 kWh for each room |
| Water per cycle | 36 | 0.6 for each room |

96 kWh is more than two small panels make in a cycle (68 kWh).

**The forecast was wrong because of it.** It counted with the small average that the generator should use. For Mid A it said 320 s until the power runs short; in the simulation machines slowed down after 246 s. Early A got no warning at all and slowed down after 353 s. With the throttled generator below, forecast and simulation agreed within 2 s.

## How version 259 was measured

The real `sim.js` and `data.js` ran in muted headless Chromium. Changes for an experiment were made in memory only.

- **Live rows:** 12 cycles to settle, then the average of 6 cycles in steps of 0.1 s.
- **Away rows:** 40 cycles (8 hours) in steps of 1 s, after 4 cycles to settle.
- **Loss** is taken once, when power goes into storage, on the whole shared store including the built-in 20 kWh.
- **Capacity −10%** applies to batteries only.
- **Throttled generator** is an experiment: it runs only as hard as needed to hold the setting. The game does so since version 261.

**Limits.** These are made-up farms, not saves of players. Panels are clean, water never runs out, beds are replanted at once and the furnace always has iron. Real farms use less at some moments and collect dust. Crops come in whole harvests, so a difference of one crop per cycle says little. Compare rows with each other rather than reading them as a forecast for a real farm.

| Farm | Power | Uses it |
|---|---|---|
| Early A | Shelter reactor, 1 small panel, 1 small battery | 1 room, 1 bed of lettuce |
| Early B | 2 small panels, 1 small battery, after moving out | 2 rooms, 2 beds of lettuce, furnace |
| Early C | 4 small panels, 2 small batteries | as Early B |
| Mid A | 4 large panels, 1 large battery | 4 rooms, 4 beds of potatoes, furnace, drip irrigation |
| Mid B | 2 large panels, 1 large battery | as Mid A |
| Mid C | 1 large RTG, 1 large panel, 1 small battery | as Mid A |

## Results

All values are for one cycle of 720 s. "Stopped" is the time that powered machines stood still.

### Version 259, generator always on

| Farm | Made, kWh | Generator, kWh | Stopped, s, at 100 / 95 / 90 / 80% | Stopped, capacity −10% | Crops, 100 / 90% | Plates, 100 / 90% |
|---|---|---|---|---|---|---|
| Early A | 70 | 66.5 | 358 / 366 / 361 / 361 | 356 | 8 / 8 | none |
| Early B | 68 | 48.5 | 392 / 389 / 388 / 390 | 392 | 14 / 14 | 40 / 40.5 |
| Early C | 136 | 76.5 | 171 / 184 / 194 / 214 | 171 | 24.3 / 23.3 | 66.8 / 64.2 |
| Mid A | 340 | 96 | 0 at every setting | 0 | 24 / 24 | 89 / 89 |
| Mid B | 170 | 71.6 | 214 / 222 / 230 / 246 | 214 | 16.7 / 16.7 | 61.8 / 59.8 |
| Mid C | 445 | 96 | 0 at every setting | 0 | 24 / 24 | 89 / 89 |

In Early B the pressure fell to 0.25 bar and stayed under the safe 0.5 bar for 181 s of every cycle: the generator empties the battery and then has no power left to make air.

### Experiment, generator throttled

| Farm | Generator, kWh | Stopped, s, at 100 / 95 / 90 / 80% | Stopped, capacity −10% | Crops, 100 / 90% | Plates, 100 / 90% |
|---|---|---|---|---|---|
| Early A | 1.6 | 0 at every setting | 0 | 16 / 16 | none |
| Early B | 3.2 | 126 / 138 / 151 / 175 | 126 | 25.3 / 24.3 | 69.7 / 66.7 |
| Early C | 3.2 | 0 at every setting | 0 | 32 / 32 | 89 / 89 |
| Mid A | 6.4 | 0 at every setting | 0 | 24 / 24 | 89 / 89 |
| Mid B | 6.4 | 33 / 50 / 68 / 104 | 33 | 22.7 / 21.3 | 82.7 / 78.5 |
| Mid C | 6.4 | 0 at every setting | 0 | 24 / 24 | 89 / 89 |

Pressure stayed at 1.00 bar in every row.

### Eight hours away

Oxygen, life support and lights are not simulated while the game is closed, so the generator does not count here.

| Farm | Stopped per cycle, 100 / 90% | Crops per cycle | Plates per cycle |
|---|---|---|---|
| Early A, Early C, Mid A, Mid C | 0 / 0 s | no change | no change |
| Early B | 55 / 81 s | 27.1 / 25.9 | 77 / 73.8 |
| Mid B | 0 / 2 s | 23.8 / 23.1 | 90 / 86.7 |

### The slower electric furnace, version 277

[G4](GAS-PLAN.md#g4-electric-and-gas-furnaces) made the electric furnace take 16 s at 1.5 kW, was 8 s at 3 kW. Each plate costs the same energy and one furnace makes half as many. Measured in the real game with one furnace that never runs out of iron, version 276 → version 277, one cycle of 720 s in steps of 0.1 s:

| Farm | Used, kWh | Stopped, s | Crops | Plates | Plates, 8 hours away |
|---|---|---|---|---|---|
| Early B | 68 → 68 | 126 → 38 | 25.3 → 29.3 | 69.7 → 40.3 | 77 → 45 |
| Early C | 96.8 → 78.8 | 0 → 0 | 32 → 32 | 88.8 → 44.7 | 90 → 45 |
| Mid A | 186.4 → 168.4 | 0 → 0 | 24 → 24 | 88.8 → 44.8 | 90 → 45 |
| Mid B | 170 → 168.4 | 33 → 0 | 22.7 → 24 | 82.8 → 44.7 | 90 → 45 |
| Mid C | 186.4 → 168.4 | 0 → 0 | 24 → 24 | 88.8 → 44.7 | 90 → 45 |

Early A has no furnace and did not change. The half draw helps a weak grid, but does not make up for the lost speed: a player needs a second furnace for the same output. Version 276 gave the same plates and stops as version 261. All results are in [version 277](measurements/power-balance-v277.md). The gas furnace is not in these farms.

## What the numbers say

**The generator matters most.** Repairing it took Early A from 358 s stopped to none and doubled its lettuce. No battery setting came close.

**Losses cost whoever has nothing to spare.** With the generator throttled, going from 100 to 90% cost Early B and Mid B about 4 to 6% of their output. Farms with a surplus paid the loss from power they would have thrown away: Early C lost 11.2 kWh and Mid A 29.6 kWh per cycle without making anything less. An RTG that covers the load by itself hardly needs its battery.

**Losses were blunted in version 259.** Where the generator emptied the battery anyway, little got stored and so little was lost. Early B stored under 3 kWh per cycle. Numbers tuned before the repair would be too harsh after it.

**Capacity is a different choice.** Ten percent less changed the lowest charge of Mid A from 31.8 to 11.8 kWh and nothing in its output. Capacity helps through a long night; efficiency decides what it costs to keep power.

**An RTG gets better by comparison.** Steady power avoids storage. Losses would raise its value without changing its number.

## Recommendations

The first and the third are decided and shipped.

1. **Settle the generator first. Decided and shipped in version 261,** with a throttle. Switching on and off would have brought swings between 0.96 and 1 bar; growth then misses up to 0.004, more than the 0.002 that `DRYRIPE` forgives, and some crops need an extra refill.
2. **Measure again** with the repaired game: [done](#version-261-measured-again). **Playing the first hours by hand has not been done yet.** The game is easier for small farms now.
3. **95% round trip for the standard battery. Decided on 30 December 2026 and shipped in version 293.** In the experiment Early B stopped 12 s longer per cycle and Mid B 17 s; [measured again](#batteries-keep-95-version-293) it was 12 s and none, and with the longer days none for both. Going to 90% roughly doubles that.
4. **98% for an advanced battery,** when there is one. A better battery needs a reason to exist, and efficiency gives one. The older proposal of 90% standard and 95% advanced is dropped, because it is harder on early solar farms.
5. **Do not cut capacity** as a hidden loss.

How losses were added, following these rules:

- Take the loss once, on charging. Then stored power is always usable power and the number on the battery is honest.
- Leave the built-in 20 kWh without losses, so nobody starts the game with a penalty.
- Cover every way power is stored: the shared pool `gm.S.power`, separate grids, the shelter's own network, the bike, the buggy, `forecast()` and `traceFlow`.
- All stores of a network share one pool and fill evenly. Each takes in its part of the capacity divided by its own efficiency, so standard and advanced batteries can stand on one network.
- Show it: made, used, stored and lost in the power window. Players should not have to guess where power went.
- Existing farms need no conversion, but a farm on the edge would notice. Say so in the changelog.

### Fuel cells next to batteries

The fuel cell of version 294 returns 65%, so it loses more than any battery considered here. It pays off for what batteries do badly: saving a large surplus for a long time, and emergency power. The measured surplus shows where that power is: 153.6 kWh per cycle for Mid A with a throttled generator, but none for Early B. That supports placing fuel cells after the electrolyser in Tier 3, and filling them from [surplus only](GAS-PLAN.md#g2-electrolyser). An RTG-powered farm can use them too, but gains the least.

## Open decisions

- In which tier does an advanced battery appear, at what price and with what capacity? It keeps 98%.

**Decided:** battery losses of 5% while charging, and none for the built-in stores (30 December 2026).

## Acceptance checks for a change

- The six farms above, before and after, live and 8 hours away. Early farms do not lose output compared with version 259.
- Energy adds up: made = used + stored + lost in storage + lost because full, within rounding, at 60 and 144 frames a second and with uneven frames.
- The forecast is within a few seconds of the simulation.
- A version 7 save from before the change loads, plays and saves again.
- The power window is readable with a mouse and on a phone.
