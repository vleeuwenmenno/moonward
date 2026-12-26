# Working on Little Moon Farm

Read `HANDOFF.md` before you change code, and `LOGISTICS-PLAN.md` for belts, storage and machines.

## Every change gets a version and a changelog line

This holds for every change without exception: patches, features, fixes, balance, texts, artwork, sounds and cleanups, and also commits that only touch documents, tests or tools. Every commit that changes a file by hand raises the version and adds a short note.

What `stamp.mjs` writes (`game/SHA256SUMS`, and the sizes, build and addresses in `game/index.html`) belongs to the release of the change it was made for. It never needs a version of its own, so raising the number and stamping is done once per change.

- **One place:** `game/js/changelog.js`. The first entry of `RELEASES` is the version of the game. The menus read it from there; never write the number anywhere else.
- **Whole numbers that only go up.** The next version is the highest one plus one. Version 137 was the last one before this list.
- **One release for one change, and at least one line that says what changed.** Two changes are two releases, also when they are made on the same day.
- **Released entries stay as they are.** Never add a line to an older version, and never reuse or lower a number. `EARLIER` is closed.
- **Not the save format:** `VERSION` in `game/js/save.js` (now 7) only changes when old saves can no longer be read, and that is a decision for the owner.

A note is one short sentence in plain words about what the player can do, sees or no longer runs into. No file names, commit text or plans. Use `new`, `better` or `fix`:

```js
export const RELEASES = [
  { v: 139, notes: [
    ['fix', 'Plants in a turned bed show their water sign again.'],
  ] },
  { v: 138, notes: [ /* unchanged */ ] },
```

A change that players cannot notice says so honestly, for example `['better', 'Tidied the code behind the belts; nothing plays differently.']` or `['fix', 'Corrected the project notes about belts; the game is the same.']`.

## Before every commit

1. Add the release on top of `RELEASES` in `game/js/changelog.js`.
2. `node version.mjs` checks the number and the notes against the last commit and says what to do when something is wrong.
3. `node stamp.mjs` writes the script addresses, sizes, build and `game/SHA256SUMS`. Run it last, after every edit in `game/`. The new release is such an edit, so this step is always needed.
4. `node stamp.mjs --check` must say `up to date`.
5. Run the tests: `for t in tests/*.mjs; do node $t || echo "FAILED $t"; done`, one at a time (see `HANDOFF.md`).
6. Commit `game/index.html` and `game/SHA256SUMS` together with the change. A merge that brings nothing new of its own keeps the number, see below.

After the commit both checks still work: `node version.mjs` then compares the commit with its parents.

The build in the menus (`Version 138 · build 1a2b3c4`) is a code of seven characters that `stamp.mjs` makes from the contents of the game. It tells two copies with the same number apart, such as two branches that both took the next one. Never write it by hand.

## Parallel branches

Branches that are made at the same time will take the same number. That is fine until they come together; then every change must have its own.

1. Before a branch goes into `main`, merge `main` into the branch, or merge the branch into `main` in a separate checkout. Do not commit the merge yet.
2. In `game/js/changelog.js` keep every release of `main` with its number and notes. Put the releases of the branch on top, in their own order, and number them on from the highest version of `main`. Example: `main` has 140 and 139, the branch has its own 140 and 139. The branch's 139 becomes 141 and its 140 becomes 142.
3. A branch from before this list has no entries: write a release for each of its changes.
4. The merged game must have a higher number than both sides. When the numbers already fit but both sides changed something, give the top release of the branch the next free number.
5. `game/index.html` and `game/SHA256SUMS` nearly always conflict. Solve conflicts in the hand-written part of `index.html`, take either side of the generated lines (`FILES=…` and between `<!--files-->` and `<!--/files-->`) and either side of `SHA256SUMS`. Then run `node stamp.mjs`, which writes them again.
6. `node version.mjs main` checks against `main` and that every commit of the branch has a release, and `node version.mjs` checks both sides of the merge, also that no note got lost. Then run `node stamp.mjs --check` and the tests, and commit.
7. If `main` moved in the meantime, start again at step 1. A number is only final once it is in `main`.

With a rebase, a squash or a cherry-pick the same numbers apply; `node version.mjs main` is the check to use there, because git no longer knows the other side.
