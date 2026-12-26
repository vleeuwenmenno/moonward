// js/changelog.js - Little Moon Farm: the version of the game and what changed in each one.
// This is the only place that holds the version. It has nothing to do with VERSION in save.js, which is the format of a save.
// Every change adds a release on top, numbered one higher, also one to documents, tests or tools; see AGENTS.md. Check with: node version.mjs
// No imports and no page code here: version.mjs also reads this file from older commits.
// A note is [kind, one short sentence for players]. Kinds: new, better, fix.
export const RELEASES = [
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
