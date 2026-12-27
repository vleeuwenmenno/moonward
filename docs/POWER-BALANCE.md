# Power balance | Measurements and recommendations

Measured on 27 December 2026 with game version 259. Nothing in the game was changed. The recommendations at the end are advice, not decisions. Back to the [index](README.md).

## The short version

1. The oxygen generator that never stops costs small farms far more than any battery loss under discussion. Look at it first.
2. Battery losses hit solar farms without spare power and hardly touch farms with a surplus or an RTG.
3. Less battery capacity is no substitute for losses. It rarely changes anything where energy itself is short.
4. Do not add battery losses before the generator has been settled. Then try 95% first.

## How power works today

One real minute counts as one hour of energy, so kWh = kW × minutes. A cycle of day and night is 12 minutes, half of it daylight.

| Source or store | Today |
|---|---|
| Solar panel, small / large | 6 / 15 kW at full sun; 34 / 85 kWh per cycle when clean. Dust costs up to 55% |
| RTG, small / large | 12 / 30 kW day and night; 144 / 360 kWh per cycle |
| Shelter reactor, exercise bike | 3 kW, 12 kW |
| Built-in store | 20 kWh for the shelter and 20 kWh for the rooms |
| Battery, small / large | 60 / 200 kWh |

- Batteries have no losses and no limit on how fast they charge. Power that does not fit is lost.
- **Solar and RTG figures are net:** what a panel shows is what arrives. Any future loss belongs to storage, not to the panel or RTG.
- Below 6 kWh everything powered slows down. The last 3 kWh are kept for air and the airlock.
- `forecast()` in `sim.js` predicts one cycle for the warning about an empty battery.

## The oxygen generator

Known and described in [HANDOFF.md](../HANDOFF.md#air-pressure-and-the-last-refill-27-december-2026): the generator stops only when the pressure is at the setting at the start of a step, and the leak always leaves it just below. So it keeps using its full 8 kW and 1 water per 20 s.

| | Today, running all cycle | Holding 1 bar without waste |
|---|---|---|
| Power per cycle | 96 kWh | 1.6 kWh for each room |
| Water per cycle | 36 | 0.6 for each room |

96 kWh is more than two small panels make in a cycle (68 kWh).

**The forecast is wrong because of it.** It counts with the small average that the generator should use. For Mid A it said 320 s until the power runs short; in the simulation machines slowed down after 246 s. Early A got no warning at all and slowed down after 353 s. With the throttled generator below, forecast and simulation agreed within 2 s.

## How it was measured

The real `sim.js` and `data.js` ran in muted headless Chromium. Changes for an experiment were made in memory only.

- **Live rows:** 12 cycles to settle, then the average of 6 cycles in steps of 0.1 s.
- **Away rows:** 40 cycles (8 hours) in steps of 1 s, after 4 cycles to settle.
- **Loss** is taken once, when power goes into storage, on the whole shared store including the built-in 20 kWh.
- **Capacity −10%** applies to batteries only.
- **Throttled generator** is an experiment: it runs only as hard as needed to hold the setting. It is not in the game.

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

### Today, generator always on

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

### The proposed slower electric furnace

[G4](GAS-PLAN.md#g4-electric-and-gas-furnaces) proposes 16 s at half the power. Each plate then costs the same energy and one furnace makes half as many. In the live simulation:

| Farm | Generator | Stopped, 8 s / 16 s | Plates, 8 s / 16 s |
|---|---|---|---|
| Early B | today | 392 / 352 s | 40 / 22.3 |
| Early B | throttled | 126 / 38 s | 69.7 / 40.2 |
| Mid A | today | 0 / 0 s | 89 / 45 |
| Mid B | throttled | 33 / 0 s | 82.7 / 44.7 |

The half draw helps a weak grid, but does not make up for the lost speed: a player needs a second furnace for the same output.

## What the numbers say

**The generator matters most.** Repairing it took Early A from 358 s stopped to none and doubled its lettuce. No battery setting came close.

**Losses cost whoever has nothing to spare.** With the generator throttled, going from 100 to 90% cost Early B and Mid B about 4 to 6% of their output. Farms with a surplus paid the loss from power they would have thrown away: Early C lost 11.2 kWh and Mid A 29.6 kWh per cycle without making anything less. An RTG that covers the load by itself hardly needs its battery.

**Losses are blunted today.** Where the generator empties the battery anyway, little gets stored and so little is lost. Early B stored under 3 kWh per cycle. Numbers tuned before the repair would be too harsh after it.

**Capacity is a different choice.** Ten percent less changed the lowest charge of Mid A from 31.8 to 11.8 kWh and nothing in its output. Capacity helps through a long night; efficiency decides what it costs to keep power.

**An RTG gets better by comparison.** Steady power avoids storage. Losses would raise its value without changing its number.

## Recommendations

None of these is approved. Do them in this order.

1. **Settle the generator first.** Prefer a generator that throttles to what is needed over one that switches on and off. Switching brings back swings between 0.96 and 1 bar; growth then misses up to 0.004, more than the 0.002 that `DRYRIPE` forgives, and some crops need an extra refill. A throttle holds the pressure steady. Filling a new room must stay as fast as today. Check it together with `dryRipe()`, `forecast()`, the water chips and `tests/pressure.mjs`. It makes the game easier for small farms, so the owner decides.
2. **Measure again** with the repaired game, and play the first hours.
3. **Then try 95% round trip for the standard battery.** Early B stopped 12 s longer per cycle and Mid B 17 s. Going to 90% roughly doubles that.
4. **Keep the proposal of 90% standard and 95% advanced** as an illustration. A better battery needs a reason to exist, and efficiency gives one. Another way to the same goal is 95% standard and 98 to 100% advanced, which is kinder to early solar farms.
5. **Do not cut capacity** as a hidden loss.

If losses are added:

- Take the loss once, on charging. Then stored power is always usable power and the number on the battery is honest.
- Leave the built-in 20 kWh without losses, so nobody starts the game with a penalty.
- Cover every way power is stored: the shared pool `gm.S.power`, separate grids, the shelter's own network, the bike, the buggy, `forecast()` and `traceFlow`.
- Decide how a network with standard and advanced batteries divides its charge. All batteries share one pool today, so this needs a rule, such as the average weighted by capacity.
- Show it: made, used, stored and lost in the power window. Players should not have to guess where power went.
- Existing farms need no conversion, but a farm on the edge would notice. Say so in the changelog.

### Fuel cells next to batteries

A fuel cell that returns 60 to 70% loses more than any battery considered here. It pays off for what batteries do badly: saving a large surplus for a long time, and emergency power. The measured surplus shows where that power is: 153.6 kWh per cycle for Mid A with a throttled generator, but none for Early B. That supports placing fuel cells after the electrolyser in Tier 3, and filling them from [surplus only](GAS-PLAN.md#g2-electrolyser). An RTG-powered farm can use them too, but gains the least.

## Open decisions

- Repair the oxygen generator, and with a throttle?
- Battery losses at all, and which numbers?
- Is the built-in store free of losses?
- Does an advanced battery appear, in which tier and at what price?

## Acceptance checks for a change

- The six farms above, before and after, live and 8 hours away. Early farms do not lose output compared with version 259.
- Energy adds up: made = used + stored + lost in storage + lost because full, within rounding, at 60 and 144 frames a second and with uneven frames.
- The forecast is within a few seconds of the simulation.
- A version 7 save from before the change loads, plays and saves again.
- The power window is readable with a mouse and on a phone.
