// js/changelog.js - Little Moon Farm: the version of the game and what changed in each one.
// This is the only place that holds the version. It has nothing to do with VERSION in save.js, which is the format of a save.
// Every change adds a release on top, numbered one higher, also one to documents, tests or tools; see AGENTS.md. Check with: node version.mjs
// No imports and no page code here: version.mjs also reads this file from older commits.
// A note is [kind, one short sentence for players]. Kinds: new, better, fix.
export const RELEASES = [
  { v: 226, notes: [
    ['fix', 'The landing rocket sounds again when you start a new farm from the main menu.'],
  ] },
  { v: 225, notes: [
    ['fix', 'The walking sound test now uses clear ground so it cannot accidentally select ore.'],
  ] },
  { v: 224, notes: [
    ['better', 'Hear suit seals click, tyres crunch and machines work, with a softer cat call and rumbling rockets and meteors.'],
  ] },
  { v: 223, notes: [
    ['better', 'Hear soil crumble, stems snap and water splash, with softer sounds for cables, pedalling and cleaning.'],
  ] },
  { v: 222, notes: [
    ['better', 'Buttons click softly, switches snap and warnings give a double knock.'],
  ] },
  { v: 221, notes: [
    ['better', 'Added a list of game sounds to the project notes without changing how they play.'],
  ] },
  { v: 220, notes: [
    ['better', 'Choosing where to walk now makes a soft tap in the dust.'],
  ] },
  { v: 219, notes: [
    ['better', 'Added checks of plant food together with the grow light, the Water saver and the Water recycler; the game is the same.'],
  ] },
  { v: 218, notes: [
    ['better', 'Added checks of all farm machines in one round, a target that changes halfway and older farms; the game is the same.'],
  ] },
  { v: 217, notes: [
    ['fix', 'Made the checks of the automatic picker and sower steadier by letting the game wait while they measure; the game is the same.'],
  ] },
  { v: 216, notes: [
    ['fix', 'What you put in a machine yourself is used before what came from the storage, so nothing odd blocks the next recipe.'],
    ['fix', 'With Auto-store off, Keep in stock leaves everything made only from your own crops or powder in the machine.'],
  ] },
  { v: 215, notes: [
    ['new', 'A Kitchen turns 2 strawberries, grapes, tomatoes or wheat into jam, juice, sauce or flour. Research it after Strawberries.'],
    ['new', 'Your rocket also takes food from the kitchen, which sells for more than the crops in it.'],
    ['better', 'A machine with half a batch in it tells you what it still needs.'],
  ] },
  { v: 214, notes: [
    ['new', 'Wheat, a cheap crop for every bed, planter and pot. The project Wheat is in the Farming research, after Potatoes.'],
  ] },
  { v: 213, notes: [
    ['better', 'Prepared wheat and kitchen artwork without changing how the game plays.'],
  ] },
  { v: 212, notes: [
    ['fix', 'With the whole research tree in view, every tier keeps its name on small phones and on phones on their side.'],
    ['fix', 'The names of the two benches above the research tree are never cut off.'],
  ] },
  { v: 211, notes: [
    ['better', 'The automatic sower shows its reach as you place it and sends seeds to each planting spot.'],
  ] },
  { v: 210, notes: [
    ['new', 'Study Automatic sower after Automatic picker and print a machine that plants the crop you choose in empty places around it.'],
    ['new', 'A sower spends no credits: one harvested crop, put in by hand or by an input hatch, is enough for 3 plants.'],
    ['better', 'The switch in the menu of a bed or planter is now called Automatic work and counts for pickers and sowers alike.'],
  ] },
  { v: 209, notes: [
    ['better', 'The automatic picker shows its reach while you place it and moves its claw as it harvests.'],
  ] },
  { v: 208, notes: [
    ['better', 'Prepared pictures for the automatic picker and planter, with no change to play yet.'],
  ] },
  { v: 207, notes: [
    ['new', 'Study Automatic picker after Potatoes and Hatches and print a machine that harvests the ripe plants around it.'],
    ['new', 'Take the picked crops out by hand, or put an output hatch against the picker and let a belt carry them away.'],
    ['new', 'Switch automatic picking off in the menu of a bed or planter, and it stays off after a harvest, clearing or planting.'],
  ] },
  { v: 206, notes: [
    ['better', 'The button Plant food for a growing shelf shows that it takes 2, also on a phone.'],
  ] },
  { v: 205, notes: [
    ['fix', 'The Field Guide says that the pump and the grow lamp of a water tray use 25% more power while plant food works.'],
  ] },
  { v: 204, notes: [
    ['fix', 'Made the checks of the research window wait for the letters of the game, so they no longer fail now and then; the game is the same.'],
  ] },
  { v: 203, notes: [
    ['fix', 'An empty compost bin takes another crop, also when your backpack is too full.'],
  ] },
  { v: 202, notes: [
    ['fix', 'Plant food is no longer in the Keep list of a storage terminal before you have studied Composting.'],
  ] },
  { v: 201, notes: [
    ['fix', 'Keep in stock goes on with another crop when two compost bins each hold only half a batch.'],
    ['fix', 'Keep in stock sets every crop apart that a long first target needs, also from bins with different crops.'],
  ] },
  { v: 200, notes: [
    ['fix', 'Keep in stock no longer makes a crop or powder out of nothing when you put part of the batch in the machine yourself.'],
    ['fix', 'With Auto-store off, half a batch that you put in a machine is now used for Keep in stock, and the result goes to the storage.'],
  ] },
  { v: 199, notes: [
    ['better', 'Made the checks of the grow light and the water recycler steadier; the game is the same.'],
  ] },
  { v: 198, notes: [
    ['fix', 'Water recyclers now advise one for about 10 plants, because plant food, glass rooms and quick harvests take water sooner.'],
    ['new', 'The menu of a water recycler warns when it was full and water was lost.'],
  ] },
  { v: 197, notes: [
    ['new', 'Water from a water recycler that you picked up is now shown in the menu of the others, the Field Guide and while you place one.'],
  ] },
  { v: 196, notes: [
    ['fix', 'Extra water recyclers on the same tanks now share the work, so a big farm gets back the full 40% instead of far less.'],
    ['better', 'The menu of a water recycler says how many plants it serves and when to add another one.'],
  ] },
  { v: 195, notes: [
    ['new', 'Water recycler: an optional Tier 3 project for a machine that gives back 40% of the water your plants take from a tank.'],
    ['new', 'The recycler only uses power while it works, and the power forecast counts it.'],
  ] },
  { v: 194, notes: [
    ['better', 'Added checks of water trays and plant food at the pressure of a real base; the game is the same.'],
  ] },
  { v: 193, notes: [
    ['fix', 'Potatoes and carrots name the water tray too when it does not suit them, beside pots and growing shelves.'],
  ] },
  { v: 192, notes: [
    ['new', 'Plant food works on a growing shelf and a water tray too; a shelf takes 2, one for each plant.'],
  ] },
  { v: 191, notes: [
    ['new', 'Study Composting after Potatoes and print a compost bin: it turns 2 of the crop you choose into 1 plant food.'],
    ['new', 'Give plant food to a growing plant from its menu and it takes a fifth less time until the harvest, for the same water and power.'],
  ] },
  { v: 190, notes: [
    ['better', 'Prepared the machines for new kinds that come later; nothing plays differently.'],
  ] },
  { v: 189, notes: [
    ['new', 'Water tray: an optional Tier 2 project for a planter that waters itself and grows crops a fifth faster.'],
  ] },
  { v: 188, notes: [
    ['better', 'Prepared new farming artwork without changing how the game plays.'],
  ] },
  { v: 187, notes: [
    ['better', 'The water display and Field Guide explain that one refill cannot add up water from tanks that are not joined.'],
  ] },
  { v: 186, notes: [
    ['fix', 'The printer window opens again when a changed save is printing a part that does not fit yet.'],
  ] },
  { v: 185, notes: [
    ['fix', 'Water tanks show parts of a unit, so you can see whether 0.75 is left for the Water saver.'],
  ] },
  { v: 184, notes: [
    ['fix', 'Searching the Field Guide for save power shows Batteries first again.'],
  ] },
  { v: 183, notes: [
    ['fix', 'Extra printers only offer and print a Water saver or Bigger hopper once the part it needs is installed.'],
  ] },
  { v: 182, notes: [
    ['better', 'Added checks that the menu of an empty growing shelf shows the seed price beside the Water saver; the game is the same.'],
  ] },
  { v: 181, notes: [
    ['fix', 'Corrected the project notes about how a growing shelf counts in the statistics; the game is the same.'],
  ] },
  { v: 180, notes: [
    ['fix', 'Potatoes and carrots now say "No pot or shelf", because ordinary beds and slim planters suit them too.'],
  ] },
  { v: 179, notes: [
    ['better', 'With a growing shelf in your base, the seeds also show what two of them cost, before you plant.'],
    ['better', 'The menu of an empty growing shelf names the chosen seed and the total price, also when lettuce is free.'],
  ] },
  { v: 178, notes: [
    ['fix', 'With the base set to 1 bar, a plant that is as good as ripe when its soil dries out no longer needs one more refill.'],
  ] },
  { v: 177, notes: [
    ['fix', 'Drip irrigation no longer gives a full refill to a plant that ripens just as its water runs out.'],
  ] },
  { v: 176, notes: [
    ['new', 'With a Water saver, drip irrigation gives both plants on a growing shelf 1.5 water together instead of 2.'],
    ['new', 'The Water saver has its own picture.'],
  ] },
  { v: 175, notes: [
    ['better', 'Added checks that the Shared grow light and the Water saver work well together; the game is the same.'],
  ] },
  { v: 174, notes: [
    ['new', 'Water saver: an optional Tier 2 project and part that lets drip irrigation use a quarter less water.'],
  ] },
  { v: 173, notes: [
    ['better', 'The project Growing shelf now comes after the Shared grow light.'],
    ['new', 'A shared grow light works on both plants of a growing shelf, and its menu counts them both.'],
  ] },
  { v: 172, notes: [
    ['new', 'The project Growing shelf adds a planter that holds two plants of the same crop on the floor of one slim planter.'],
    ['new', 'One press plants, waters or harvests both plants on a growing shelf.'],
  ] },
  { v: 171, notes: [
    ['better', 'The artwork for a growing shelf with two matching plants is ready for a future update.'],
  ] },
  { v: 170, notes: [
    ['better', 'The water saver icon is ready for a future update.'],
  ] },
  { v: 169, notes: [
    ['new', 'Shared grow light: an optional Tier 2 project. Grow lamps close to one use 40% less power at night.'],
    ['new', 'The menu of a grow light shows how many plants it reaches and what it saves right now.'],
  ] },
  { v: 168, notes: [
    ['better', 'Added artwork for a shared grow light that is not yet available to build.'],
  ] },
  { v: 167, notes: [
    ['fix', 'An extra press on Add support, Take support or Pick up no longer plants the bed behind the button.'],
  ] },
  { v: 166, notes: [
    ['fix', 'Tapping on after Clear no longer answers the question about clearing a plant.'],
  ] },
  { v: 165, notes: [
    ['fix', 'Tapping on after answering the question about clearing a plant no longer plants or changes your seed.'],
  ] },
  { v: 164, notes: [
    ['fix', 'The checks of herbs and of the research tree are stricter; the game is the same.'],
  ] },
  { v: 163, notes: [
    ['better', 'The Field Guide page about how crops grow links to grapes and the plant support.'],
  ] },
  { v: 162, notes: [
    ['fix', 'The popup of a research project stays open when the game stands still for a moment.'],
  ] },
  { v: 161, notes: [
    ['better', 'The Field Guide counts the extra lamp and drip power of a tomato with a plant support.'],
  ] },
  { v: 160, notes: [
    ['fix', 'The Field Guide page about how crops grow links to the garden bed again.'],
  ] },
  { v: 159, notes: [
    ['better', 'Added tomatoes, grapes and plant supports to the project notes; the game is the same.'],
  ] },
  { v: 158, notes: [
    ['new', 'Tomatoes: an optional Tier 2 project with a crop that keeps bearing fruit, also in pots.'],
    ['new', 'Grapes: an optional Tier 3 project with a valuable crop that only grows on a plant support.'],
    ['new', 'Print a plant support for a bed or slim planter. Tomatoes grow faster on it, and it stays when you clear the plant.'],
  ] },
  { v: 157, notes: [
    ['new', 'Press the name of a tier in the research tree to read which packs it needs.'],
    ['fix', 'A press on the names above the research tree no longer opens a project behind them.'],
  ] },
  { v: 156, notes: [
    ['fix', 'A compact research bench you picked up can go back where it stood, also in a full base.'],
  ] },
  { v: 155, notes: [
    ['fix', 'The Field Guide gives the power of a study in each tier, and of drip irrigation in every kind of soil.'],
  ] },
  { v: 154, notes: [
    ['fix', 'In a damaged farm, a crop you plant no longer disappears after saving.'],
  ] },
  { v: 153, notes: [
    ['new', 'Root vegetables: an optional Tier 2 project with carrots, a crop for beds and slim planters.'],
    ['new', 'Print a deep bed, where carrots and potatoes take a quarter less time.'],
  ] },
  { v: 152, notes: [
    ['better', 'New art for the wide and the compact research bench, with the AI computer in a cabinet at the side.'],
    ['better', 'You hear and see the fan of the AI computer when it speeds up a study in Tier 1 or 2.'],
  ] },
  { v: 151, notes: [
    ['better', 'The research bench is wider. One in an older farm grows where it fits, and works the same where it does not.'],
    ['better', 'The basic bench now studies Tiers 1 and 2. Only Tiers 3 and 4 need the AI computer.'],
    ['new', 'With an AI computer, studies in Tiers 1 and 2 go 25% faster.'],
    ['better', 'A study uses 3, 9, 30 or 45 kW, depending on its tier, and each tier has its own columns in the tree.'],
  ] },
  { v: 150, notes: [
    ['fix', 'The Field Guide gives the right power for drip irrigation on herbs, in every kind of soil.'],
  ] },
  { v: 149, notes: [
    ['fix', 'An extra press right after answering the question about clearing a plant no longer changes your seed.'],
  ] },
  { v: 148, notes: [
    ['fix', 'After you answer the question about clearing a plant, an extra press no longer plants or makes you walk.'],
  ] },
  { v: 147, notes: [
    ['fix', 'On a phone, the popup of a research project no longer covers the project itself.'],
    ['fix', 'The power table in the Field Guide shows what each research bench really uses.'],
  ] },
  { v: 146, notes: [
    ['new', 'Herbs: a Tier 1 crop that you cut again and again, and that grows at full speed in slim planters and pots too.'],
  ] },
  { v: 145, notes: [
    ['fix', 'Buttons stay in place when a press closes the seed tray, so your first tap counts.'],
    ['fix', 'The seed tray fits on low screens, and Enter on a button presses only that button.'],
    ['fix', 'Dragging over beds no longer skips one for good when your list of tasks is full.'],
  ] },
  { v: 144, notes: [
    ['better', 'The seed bar shows how long a plant that stays takes to bear its next fruit.'],
  ] },
  { v: 143, notes: [
    ['better', 'The seed bar fits every screen: when there is no room, one button opens a tray with all your seeds.'],
    ['better', 'Each bed waiting to be planted keeps the seed you chose for it.'],
  ] },
  { v: 142, notes: [
    ['fix', 'Two quick presses on Clear no longer take out a plant before you can read the question.'],
  ] },
  { v: 141, notes: [
    ['better', 'Strawberry plants stay after the harvest and bear fruit again, without a new seed.'],
  ] },
  { v: 140, notes: [
    ['new', 'Take out a plant you no longer want with Clear in its menu. The game asks first.'],
  ] },
  { v: 139, notes: [
    ['better', 'Every change now gets its own version and note, also when the game itself stays the same.'],
  ] },
  { v: 138, notes: [
    ['new', 'The main menu and the settings menu show which version you are playing.'],
    ['new', 'This changelog, opened from the main menu, lists what changed in each version.'],
  ] },
];

export const GAME_VERSION = RELEASES[0].v;

// What came after version 137, the last one with a number, until numbers started again with 138. Closed: new notes go in RELEASES.
export const EARLIER = [
  { date: '27 December 2026', notes: [
    ['new', 'An AI computer turns the research station into an advanced bench. Tiers 2 to 4 need it, and 45 kW while a project runs.'],
    ['better', 'Tier 1 research uses only 3 kW, and an idle bench uses nothing.'],
    ['better', 'The research bench is redrawn, and you can see and hear when it works.'],
    ['fix', 'The research window shows the real power use of a running project.'],
  ] },
  { date: '26 December 2026', notes: [
    ['new', 'The Handbook is now the Field Guide, with search, filters and links between pages.'],
    ['new', 'Missions have a window of their own, behind the flag button or J.'],
    ['new', 'Slim planters and plant pots grow crops in corridors and small corners.'],
    ['new', 'Glass corridors and round greenhouses, where crops grow faster by day.'],
    ['new', 'Rounded rooms, tubes and a choice of floors for your base.'],
    ['new', 'A hangar and a buggy for long trips.'],
    ['new', 'Printers and machines can work straight from digital storage with a data link.'],
    ['new', 'Ask a storage terminal to print an item, or to keep an amount of it in stock.'],
    ['new', 'The belt overview (L) shows how busy each belt is and why a line stands still.'],
    ['better', 'Garden beds can be turned, so they fit in more places.'],
    ['better', 'The first garden bed needs no research.'],
    ['better', 'The map is a zoomed out view of the Moon, with static over land you have not visited.'],
    ['better', 'New art for the ground, ores, boulders, belts, chests and the astronaut.'],
    ['better', 'Mining by hand sounds different for rock, metal and ice.'],
    ['better', 'A loading screen shows progress and says when something does not arrive.'],
    ['better', 'The rover, its seed arm and its bay are gone until farming is reworked.'],
    ['fix', 'You can no longer build something that locks you in your own base.'],
  ] },
  { date: '25 December 2026', notes: [
    ['new', 'The Moon has no edges any more, and a map keeps track of where you have been.'],
    ['new', 'Belts carry any item, with hatches at machines and passes through walls.'],
    ['new', 'Splitters, mergers, sorters, filter hatches and underground belts.'],
    ['new', 'Three faster belts, which you can lay over older ones.'],
    ['new', 'Ore rigs mine a whole patch, and meteors bring new ore.'],
    ['new', 'Printers can keep printing the same item.'],
    ['new', 'Digital storage: drives, racks, terminals, and ports to and from belts.'],
    ['better', 'The shelter, printer and chests each hold their own items.'],
    ['better', 'Machines slow down when power runs short, and the last of it goes to air.'],
    ['better', 'The landing pad can stand on any free spot outside.'],
    ['better', 'Research is a tree that you can drag and zoom.'],
    ['better', 'Farms from before this change cannot be continued.'],
  ] },
];
