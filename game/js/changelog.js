// js/changelog.js - Moonward: the version of the game and what changed in each one.
// This is the only place that holds the version. It has nothing to do with VERSION in save.js, which is the format of a save.
// Every change adds a release on top, numbered one higher, also one to documents, tests or tools; see AGENTS.md. Check with: node version.mjs
// No imports and no page code here: version.mjs also reads this file from older commits.
// A note is [kind, one short sentence for players]. Kinds: new, better, fix.
export const RELEASES = [
  { v: 318, notes: [
    ['fix', 'No more red light blinking above the ground at night where there is no landing pad.'],
    ['better', 'Removed the old wooden arrow sign, which pointed at nothing.'],
  ] },
  { v: 317, notes: [
    ['fix', 'Made one test of the research station reliable; the game is the same.'],
  ] },
  { v: 316, notes: [
    ['new', 'Press Pin on a recipe at a 3D printer to see what you still need to mine or grow for it while you walk around.'],
    ['new', 'Pin up to 8 recipes and choose how many of each; the list adds them up and counts what you already have.'],
    ['new', 'On a phone the list is one small line that opens when you tap it, and a finished print goes off the list by itself.'],
  ] },
  { v: 315, notes: [
    ['new', 'Four new cozy things in the shop: a jukebox, an aquarium, a telescope and a golden statue of an astronaut.'],
    ['new', 'Press the jukebox for the next song, feed the fish, or see what is in the sky with the telescope.'],
  ] },
  { v: 314, notes: [
    ['new', 'The shop sells supply crates as often as you like: metals for 150 coins, titanium alloy for 400 and fuel pellets for 600.'],
    ['new', 'A supply crate lands on the ground at your landing pad, and you take out what you need.'],
  ] },
  { v: 313, notes: [
    ['new', 'Research of Tier 3 now also costs 250 coins for each project, and Tier 4 costs 1000.'],
    ['better', 'What you already know, or are studying now, stays yours for free.'],
  ] },
  { v: 312, notes: [
    ['better', 'After your three sponsored flights, Earth sells you the fuel for a flight for 20% of what your goods bring in.'],
    ['better', 'A flight that only brings an order still costs nothing extra.'],
    ['better', 'With your own liquid fuel you keep the full price, and the rocket is still back three times faster.'],
  ] },
  { v: 311, notes: [
    ['better', 'The gas buggy is now the one for hauling: its trunk has 24 slots, twice as many as the ordinary buggy.'],
  ] },
  { v: 310, notes: [
    ['better', 'However long you are away, a cold tank without cooling now loses at most 6% of its liquid fuel, and nothing with Better insulation.'],
  ] },
  { v: 309, notes: [
    ['fix', 'The fast start of the shelter furnace no longer comes back when you pick up the furnace of your base.'],
  ] },
  { v: 308, notes: [
    ['better', 'At the start of the game the shelter furnace smelts four times faster, until your base has its own furnace.'],
    ['better', 'The shelter furnace holds one stack of 8 at a time.'],
  ] },
  { v: 307, notes: [
    ['new', 'The scout, a gas vehicle for very long trips: the fastest and by far the longest range, with a small trunk.'],
    ['new', 'Its scanner makes the land far around you known on the map and shows how much ore every field still holds.'],
    ['new', 'Put your own beacons on the map, with a name and a picture, and travel to them with one press.'],
  ] },
  { v: 306, notes: [
    ['new', 'A gas buggy that drives on hydrogen: a little faster, almost twice as far, and with a larger trunk.'],
    ['new', 'It fills up by itself at its own Gas hangar, which takes a gas pipe and no cable.'],
    ['new', 'Take a full canister along and you can fill the tank anywhere.'],
    ['better', 'With an empty battery or tank you can be towed home from the seat, with your backpack and everything in the trunk.'],
  ] },
  { v: 305, notes: [
    ['better', 'Got the code ready for more than one vehicle; your buggy keeps its place, charge and cargo, and nothing plays differently.'],
  ] },
  { v: 304, notes: [
    ['new', 'A Gas computer switches your gas machines by up to 8 rules in plain sentences, such as: keep hydrogen at 200.'],
    ['new', 'The highest rule wins, life support always comes first, and each rule says what it does and why.'],
    ['new', 'Rules go on while you are away. Without power every machine follows its own switch again.'],
  ] },
  { v: 303, notes: [
    ['new', 'Greenhouse gas: a CO2 scrubber and an injector make the plants in a greenhouse or large glass dome grow 10% faster.'],
    ['new', 'The scrubber takes the CO2 that people and compost bins give off, and the injector stops by itself.'],
    ['new', 'An Advanced injector holds a level you choose, for plants that grow 15% or 20% faster.'],
    ['new', 'The Atmosphere Monitor also shows the CO2 in each greenhouse and how it changes.'],
    ['better', 'All bonuses together make a plant grow at most 4 times as fast. Nothing you can grow today gets slower.'],
  ] },
  { v: 302, notes: [
    ['new', 'Research the Atmosphere Monitor, a cheap Tier 2 project, to see how your pressure, oxygen and stored gases change.'],
    ['new', 'Its readings are in the Atmosphere window. Press one to see its history.'],
    ['better', 'Warnings about your air stay the same for everyone and never need research.'],
  ] },
  { v: 301, notes: [
    ['new', 'Earth pays for your first three rocket flights from now on, on every farm. They take 17 min, as before.'],
    ['new', 'After that a flight without fuel takes 52 min. It always arrives, so you never need fuel to trade.'],
    ['new', 'With a full fuel reserve at the landing pad a flight takes 17 min again, and burns that fuel. You can also save the fuel.'],
    ['new', 'The launch console and the shop tell how long the next flight takes and why, and how many sponsored flights are left.'],
  ] },
  { v: 300, notes: [
    ['fix', 'A rocket on its way keeps its arrival time when you hide the tab or close the game, and no longer lands early.'],
  ] },
  { v: 299, notes: [
    ['better', 'Made the check on how fast a farm catches up more reliable; nothing plays differently.'],
  ] },
  { v: 298, notes: [
    ['better', 'The Field Guide reacts faster while you read and search.'],
  ] },
  { v: 297, notes: [
    ['better', 'Made the automatic checks behind the game more reliable; nothing plays differently.'],
  ] },
  { v: 296, notes: [
    ['fix', 'A double click on the title puts a window back in its place, also when the game is running slowly.'],
  ] },
  { v: 295, notes: [
    ['new', 'Research Liquid fuel: a Liquefier turns hydrogen or oxygen into a cold liquid, and Cryogenic tanks keep 1,000 or 5,000 units of it.'],
    ['new', 'Cold tanks need power for cooling. Without it nothing is lost for 6 hours, and then a little boils off, also while you are away.'],
    ['new', 'The power window, the tanks and the main menu warn you when the coming day would cost liquid fuel.'],
    ['new', 'Your landing pad fills its own reserve for the next flight and tells when it is ready or what it waits for. You can take the fuel back.'],
    ['new', 'Research Better insulation and cold tanks last twice as long without power.'],
  ] },
  { v: 294, notes: [
    ['new', 'Research Fuel cells and turn stored hydrogen and oxygen back into power, up to 12 kW, and most of the water.'],
    ['new', 'A fuel cell runs always, at night, in an emergency, or to keep your batteries at 25, 50 or 75%.'],
    ['new', 'It needs no power itself, so it also brings a dark base back to life.'],
  ] },
  { v: 293, notes: [
    ['better', 'Batteries now lose a little power while charging: a battery keeps 95% of what goes in, and all that is stored can be used.'],
    ['new', 'The menu of a battery, the Field Guide and the power window show this, and a power history tells how much was lost.'],
  ] },
  { v: 292, notes: [
    ['new', 'Print a Steel gas tank from hardened steel: it stands outside and holds 2,000 units, as much as four large tanks.'],
    ['new', 'Print a Furnace lining from industrial ceramics and install it in a gas furnace, which then uses 10% less fuel.'],
    ['new', 'Print Reinforced panes from reinforced glass for a large glass dome: plants in it then grow 75% faster by day.'],
  ] },
  { v: 291, notes: [
    ['new', 'A gas furnace also makes Industrial ceramics from 3 quartz and 1 ice, and Reinforced glass from 2 glass and 1 titanium.'],
  ] },
  { v: 290, notes: [
    ['new', 'Research Advanced materials and set a gas furnace to Hardened steel: 2 iron plates and 1 titanium become 1 in 8 seconds.'],
    ['new', 'Belts, data links, Keep making and Keep in stock bring both ingredients, and a belt that brings too much of one never gets stuck.'],
  ] },
  { v: 289, notes: [
    ['better', 'The new icon shows a sprout reaching for a star from a crescent moon.'],
  ] },
  { v: 288, notes: [
    ['better', 'Machines now stop sooner when batteries run low, so your air lasts through the night.'],
    ['better', 'They slow down below 9 kWh and leave the last 6 kWh for air, instead of 6 and 3.'],
    ['better', 'An electrolyser that runs by day or always waits below 9 kWh too, and goes on from 13.'],
  ] },
  { v: 287, notes: [
    ['fix', 'On a slow phone the map now shows the ores of all the land you explored, also when you zoom far out.'],
  ] },
  { v: 286, notes: [
    ['new', 'Time is now shown as game time: one real minute is one hour on the Moon, so a day lasts 24 hours.'],
    ['new', 'The top of the screen shows the time of day. The sun rises at 06:00 and sets at 18:00.'],
    ['better', 'Only the clock changed: machines, crops and suit air last as long as before.'],
  ] },
  { v: 285, notes: [
    ['better', 'Days and nights are twice as long.'],
    ['better', 'Farms you already have keep their day number and time of day.'],
    ['better', 'A night takes twice as much from your batteries, so a small farm can use one more battery or panel.'],
  ] },
  { v: 284, notes: [
    ['better', 'The map opens with its land already painted: the game does that quietly after your farm loads.'],
    ['better', 'Zooming and moving the map no longer paints the same land again, so it stays smooth.'],
    ['fix', 'Zooming far out over a lot of explored land no longer makes the map stutter.'],
  ] },
  { v: 283, notes: [
    ['better', 'The map has no title bar any more, so you see more of the land; ✕ is now a button in the top right corner.'],
  ] },
  { v: 282, notes: [
    ['better', 'The bar at the bottom shows what you carry and can place, instead of a row of buttons that say 0.'],
    ['new', 'Build opens a window with everything you can make, by category, with what it costs.'],
    ['new', 'With Print requests, ask a 3D printer for one or five straight from the Build window, or see what is missing.'],
    ['new', 'Press Q for Build, and Shift with 1 to 9 for the things in the bar.'],
  ] },
  { v: 281, notes: [
    ['better', 'The game is now called Moonward. Your farms and settings stay as they are.'],
  ] },
  { v: 280, notes: [
    ['better', 'Choose how far back a power or gas graph goes from one small list, and every farm on this device remembers it.'],
    ['better', 'The networks of a machine are a tidy list that shows what goes in and out of each one right now.'],
    ['better', 'The Power tab of a history has its bolt, like the gases have their sign.'],
    ['fix', 'A history always opens at the top, so its tabs are no longer hidden behind the title.'],
  ] },
  { v: 279, notes: [
    ['new', 'Click or tap any sign for power or gas to see the history of that machine, and go on to the networks it is on.'],
    ['new', 'Every power network and every gas network has a history of its own, with what goes in and out and how full it is.'],
    ['new', 'All these histories are saved with your farm, and also go on while you are away.'],
    ['better', 'Every history has the same ranges, from 1 minute to 5 hours, with 10 minutes instead of 15.'],
  ] },
  { v: 278, notes: [
    ['new', 'One sign for power and one for gas, in every window and menu: an arrow into it is used, an arrow out of it is made.'],
    ['better', 'Power and energy use the unit that fits, such as 50 W instead of 0.05 kW, and slow gas flows are given by the minute.'],
    ['better', 'More machines tell what they use right now, such as mining rigs, the printer, the melter, the hangar and the shelter.'],
  ] },
  { v: 277, notes: [
    ['new', 'Research the Gas furnace: it smelts an item in 4 seconds, burns fuel mixture and needs no electricity itself.'],
    ['better', 'Every electric furnace, also on farms you already have and in the shelter, now takes 16 seconds for an item instead of 8.'],
    ['better', 'Electric furnaces run at half the power, so an item still costs the same electricity.'],
  ] },
  { v: 276, notes: [
    ['fix', 'The storage terminal fits on a narrow phone: its tabs go on two lines and nothing scrolls sideways.'],
  ] },
  { v: 275, notes: [
    ['fix', 'The mission in the corner no longer covers the title of the map; it comes back when you close the map.'],
  ] },
  { v: 274, notes: [
    ['better', 'The Oxygen vent has its own picture and icon, and shows whether it works, rests or has no oxygen to give.'],
  ] },
  { v: 273, notes: [
    ['new', 'Research Gas mixing to build a Gas filter, which takes one gas out of a mixture, down to the last bit.'],
    ['new', 'A Gas mixer makes fuel mixture from hydrogen and oxygen. A dial and a gauge show whether the blend is in range.'],
    ['new', 'Reserve a gas tank for one gas in its window: it gets a label and refuses everything else.'],
    ['new', 'Empty a gas tank and all tanks joined to it from its window. It asks first and costs only the gas.'],
    ['better', 'The question before gases mix now says that a filter can take them apart again.'],
    ['better', 'A leftover of up to 1 unit of another gas no longer stops an electrolyser or an oxygen vent.'],
  ] },
  { v: 272, notes: [
    ['better', 'Noted that the gas pump, tank and pipe rules are approved; the game is the same.'],
  ] },
  { v: 271, notes: [
    ['new', 'Research Electrolysis to build an Electrolyser, which splits water into hydrogen and oxygen for your gas tanks.'],
    ['new', 'It can run on spare power alone, by day or always, and it leaves water for your plants and air.'],
    ['new', 'An Oxygen vent fills your base from an oxygen tank before the oxygen generator does, also in a blackout.'],
    ['fix', 'The recipes of the gas tanks show how much they really hold and where they stand.'],
  ] },
  { v: 270, notes: [
    ['better', 'Gas equipment now has matching build icons and previews, with tank levels and moving arrows on working pipes.'],
  ] },
  { v: 269, notes: [
    ['fix', 'A gas pipe, valve or pump now also warns when gases would mix further on, behind pumps that are running.'],
    ['fix', 'If the gas changed while you walked over, the pipe stays in your backpack and you are asked again.'],
  ] },
  { v: 268, notes: [
    ['new', 'Research Gas engineering to build gas tanks, pipes, valves and pumps with gauges. No machine makes gas yet, so you can leave it for later.'],
  ] },
  { v: 267, notes: [
    ['better', 'With Reduce shake on in Settings, the map now opens and closes at once instead of gliding.'],
  ] },
  { v: 266, notes: [
    ['fix', 'On a phone the Research window shows all your packs and the bench button without swiping.'],
    ['fix', 'On a very narrow phone the gauges no longer cover the title of the map.'],
  ] },
  { v: 265, notes: [
    ['better', 'Closing the map now glides back to you and your own zoom, just as smoothly as it opens.'],
  ] },
  { v: 264, notes: [
    ['better', 'Settings keeps sound and view controls together and save transfers on their own page.'],
    ['new', 'Choose zoom speed, reduce camera shake or show fewer particles on this device.'],
  ] },
  { v: 263, notes: [
    ['better', 'The farm has seven new arrangements with soft keys indoors and drifting harmonies under the stars.'],
  ] },
  { v: 262, notes: [
    ['better', 'Windows share a clear title bar and inventory buttons stay with their slots.'],
  ] },
  { v: 261, notes: [
    ['fix', 'The oxygen generator slows down once the pressure is right, so it uses far less power and water.'],
    ['fix', 'The warning about an empty battery now counts the oxygen generator the way it really runs.'],
    ['fix', 'A base set to 0.5 bar now really stays at 0.5, so you can breathe there.'],
    ['fix', 'With hardly any water or power left, the generator only makes the oxygen it can pay for.'],
  ] },
  { v: 260, notes: [
    ['better', 'Wrote down the plans for gas, rockets and other worlds; the game itself plays the same.'],
  ] },
  { v: 259, notes: [
    ['fix', 'The carrot and deep bed tests now wait for the game font before pressing buttons.'],
  ] },
  { v: 258, notes: [
    ['better', 'Updated the sound notes for seeds, orchards and farm machines without changing how they play.'],
  ] },
  { v: 257, notes: [
    ['fix', 'The landing rocket sounds again when you start a new farm from the main menu.'],
  ] },
  { v: 256, notes: [
    ['fix', 'The walking sound test now uses clear ground so it cannot accidentally select ore.'],
  ] },
  { v: 255, notes: [
    ['better', 'Hear suit seals click, tyres crunch and machines work, with a softer cat call and rumbling rockets and meteors.'],
  ] },
  { v: 254, notes: [
    ['better', 'Hear soil crumble, stems snap and water splash, with softer sounds for cables, pedalling and cleaning.'],
  ] },
  { v: 253, notes: [
    ['better', 'Buttons click softly, switches snap and warnings give a double knock.'],
  ] },
  { v: 252, notes: [
    ['better', 'Added a list of game sounds to the project notes without changing how they play.'],
  ] },
  { v: 251, notes: [
    ['better', 'Choosing where to walk now makes a soft tap in the dust.'],
  ] },
  { v: 250, notes: [
    ['fix', 'The advice of a water recycler counts crops that grow faster thanks to a Breeding table, so it asks for a second one in time.'],
  ] },
  { v: 249, notes: [
    ['better', 'Wheat has its own seeds and works with the Seed table, the Breeding table, the Farm rover and the Farm computer.'],
    ['fix', 'A Farm computer and a Water recycler no longer count an apple tree that stands outside a large glass dome.'],
    ['fix', 'With more projects in the research tree, every tier keeps its name on a small phone on its side.'],
    ['fix', 'A Water recycler inside a damaged large glass dome no longer stops the repair of that dome.'],
  ] },
  { v: 248, notes: [
    ['fix', 'On a small phone the name Advanced bench above the research tree is no longer cut off while you move the tree.'],
  ] },
  { v: 247, notes: [
    ['better', 'Made a check of the automatic picker exact again; nothing plays differently.'],
  ] },
  { v: 246, notes: [
    ['fix', 'The Farm rover no longer drives through something you just put in its way when you move the next thing at once.'],
  ] },
  { v: 245, notes: [
    ['fix', 'The Farm rover gets off its dock and back on it wherever you put the dock, also to the north and west.'],
  ] },
  { v: 244, notes: [
    ['better', 'The project Farm rover now comes after both the Automatic sower and the Large glass dome.'],
    ['fix', 'The Farm rover steps aside instead of jumping to its dock when a window or room beside a round wall is taken away.'],
    ['fix', 'On a phone the names of tiers and benches above the research tree stay in view and are not cut off.'],
  ] },
  { v: 243, notes: [
    ['fix', 'The Farm rover fits between beds on narrow paths.'],
  ] },
  { v: 242, notes: [
    ['fix', 'The price for a growing shelf in the seed bar counts the seeds you carry and what is already waiting to be planted.'],
    ['better', 'A water recycler gives back 40% of what improved crops really take, and its advice and the power forecast count that too.'],
  ] },
  { v: 241, notes: [
    ['new', 'Take seeds from a ripe apple tree: 9 seeds instead of 3 apples, and one seed or one plant food is enough for a tree.'],
    ['better', 'With seeds in your backpack, the price for a growing shelf only counts what coins still have to pay.'],
  ] },
  { v: 240, notes: [
    ['better', 'A Farm computer counts all three apples of a tree, so to keep 12 apples its sowers plant four trees.'],
  ] },
  { v: 239, notes: [
    ['better', 'The Farm rover, and so the Farm computer after it, now also needs the project Large glass dome.'],
  ] },
  { v: 238, notes: [
    ['better', 'The window of a sower on a Farm computer says that what a hatch brings is opened at once and cannot be taken back.'],
  ] },
  { v: 237, notes: [
    ['better', 'Take all, Add all and the crops to choose from in the window of an Automatic sower are bigger, so a finger finds them easily.'],
  ] },
  { v: 236, notes: [
    ['better', 'Sowers of a Farm computer plant from seeds too, put in by hand or brought by a belt: a seed is enough for 1 plant.'],
    ['better', 'A sower that you disconnect keeps what is in both its slots, and names what has to come out before it can go on.'],
    ['better', 'The Field Guide tells that plants that bear again can fill all places of a Farm computer until you clear one.'],
  ] },
  { v: 235, notes: [
    ['new', 'Study Farm computer after Farm rover, a Tier 4 project, and set how many of up to 6 crops you always want to keep.'],
    ['new', 'Connect the Automatic sowers that may listen to it: they plant what you are short of, the top crop first, and stop when there is enough.'],
  ] },
  { v: 234, notes: [
    ['new', 'Study Farm rover after Automatic sower, a Tier 4 project, and print a rover that brings crops from your pickers to a chest.'],
    ['new', 'The rover carries up to 8 crops a trip over the floor of your base, without belts, and waits when its way or chest is blocked.'],
  ] },
  { v: 233, notes: [
    ['better', 'Prepared pictures for a farm cart and computer for later use.'],
  ] },
  { v: 232, notes: [
    ['new', 'Study Breeding (Tier 3, after Collect seeds and Composting) and print a Breeding table to improve a crop for good.'],
    ['new', 'One step takes 8 of that crop and 2 plant food, only after you say yes: 5% less growing time or 8% less water, 3 steps of each.'],
  ] },
  { v: 231, notes: [
    ['new', 'Print a Seed table with the project Collect seeds: it turns 1 crop into 3 seeds in 8 seconds for 1 kW.'],
    ['new', 'A Seed table works with hatches and data links, and Keep in stock can keep seeds ready for you.'],
  ] },
  { v: 230, notes: [
    ['new', 'Study Collect seeds after Potatoes and take 3 seeds from a ripe plant instead of its crop, or 6 from a growing shelf.'],
    ['new', 'Planting by hand uses matching seeds from your backpack first, and the seed bar shows how many you have left.'],
    ['new', 'An Automatic sower also takes seeds, one for each plant, next to the crop itself.'],
  ] },
  { v: 229, notes: [
    ['fix', 'When a picker empties a bed you were on your way to harvest, pressing that bed again plants your chosen crop.'],
  ] },
  { v: 228, notes: [
    ['better', 'Prepared seed packet and table artwork without changing how the game plays.'],
  ] },
  { v: 227, notes: [
    ['fix', 'With more farm projects in the research tree, a small phone still shows the name of every tier when you zoom out.'],
  ] },
  { v: 226, notes: [
    ['fix', 'The automatic sower keeps its crops when a tree bed stands outside a large glass dome, and tells you to move the bed.'],
  ] },
  { v: 225, notes: [
    ['fix', 'The automatic picker puts all three apples of a tree in its output, and leaves them on the tree until there is room for all.'],
  ] },
  { v: 224, notes: [
    ['fix', 'When a damaged large glass dome is lost, you no longer start in a room without a way back to the airlock.'],
    ['fix', 'Rooms that are cut off no longer stop you from building, moving things out of them or picking those rooms up.'],
    ['fix', 'A long message after a repair now scrolls on a small screen, so its button can always be reached.'],
  ] },
  { v: 223, notes: [
    ['new', 'Research the Orchard and print a tree bed for your large glass dome. One apple tree gives three apples at every harvest.'],
  ] },
  { v: 222, notes: [
    ['fix', 'Repairing a large glass dome in a damaged save no longer guesses missing parts or builds over things that stand outside.'],
  ] },
  { v: 221, notes: [
    ['new', 'Research and print a large glass dome: one round space, two rooms wide and two rooms deep, where beds and planters grow 50% faster by day.'],
  ] },
  { v: 220, notes: [
    ['better', 'Prepared artwork for a large glass dome, apple trees and seed packets without changing how the game plays.'],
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
