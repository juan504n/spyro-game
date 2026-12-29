---
name: new-realm
description: Design and build a new realm (a level, "world") for this Spyro-style game - lay its foundation with the realm foundry, write its design brief from the principles of the PS1 games' hubs and levels, build its places, and hold it to the checks. Use when asked to add, design, start or extend a realm / level / world (Frostbloom Hollow, Emberfall Crags, Skyweaver Spires and Tideglass Reach, the four made so far, are the worked examples; every door of Dawnhaven is awake now, so a new realm means cutting a new door), or to wake a sleeping door of Dawnhaven.
---

# New realm: the foundry workflow

A realm is a standalone level the hero enters through a door of Dawnhaven and leaves through a ring of light over its last goal. The **foundry** makes the foundation of one in minutes and then holds
the design to what made the original games' worlds good, as code. You supply the design and the places; the tools supply the boilerplate and the verdict.

| Piece | Where |
| --- | --- |
| the kit a realm is built on (ground from ribbons, level descriptor, level-script stages, goal situations) | `src/game/realm/` |
| the golden example the generator copies (a small complete realm that passes every rule) | `src/game/realm/starter/` |
| a finished realm made with the foundry: a frozen country with a glacier cave, its own textures, skin and props | `src/game/frostbloom/` (and `tools/frostbloom-check.mjs`, its own checks) |
| a second: a country of ash with a river of lava (a liquid that is not water), a glide goal with no way on foot, a mountain with a ward of fire in its mouth, its own sky | `src/game/emberfall/` (and `tools/emberfall-check.mjs`) |
| a third: islands of marble in a sea of cloud (a sea, not a lake), rows of slabs to hop, whirlwinds that lift the hero, glides between islands declared as data (`brief.air`), a goal that is a lift | `src/game/skyweaver/` (and `tools/skyweaver-check.mjs`) |
| a fourth: ridges and stacks in a sea with a TIDE (a live water level, opt-in: `brief.tide`, `realm/tide.js`), a causeway the sea covers, refuges, a goal that is a bridge of glass, a sea cave behind a waterfall, a gate across a ridge, its own sea and glass | `src/game/tideglass/` (and `tools/tideglass-check.mjs`, its own checks; `tools/tide-test.mjs`, the tide with no browser) |
| a place that is not a realm: the last boss's court, a world of kind `arena` (no goals, journey or secrets: the foundry's rules do not apply and its own checks hold it) | `src/game/guardian/` (and `src/game/systems/boss.js`, `tools/guardian-check.mjs`, `tools/boss-test.mjs`, `tools/boss-bot.mjs`, `tools/guardian-test.mjs`) |
| generator: foundation of a new realm, registered | `node tools/new-realm.mjs <id> --name "NAME" --tagline "..." [--door <door id> --wake-door]` |
| the rules: hard (it works) + design (the principles) | `node tools/realm-check.mjs <id>` (rules in `tools/lib/realm-rules.mjs`) |
| a map of the built world (terrain, roads, goals, Snuffers, chests, hints, props) | `node tools/realm-map.mjs <id> out.png` |
| the TRAVEL menu's places for the realm, found and validated | `node tools/realm-travel.mjs <id>` |
| the realm played end to end in the real game | `node tools/realm-test.mjs <id>` (dev server on :5173) |
| the realm walked by the real controller, goal to goal (gliding where a goal wants it; in a country of islands: hopping slabs, gliding, riding whirlwinds; in a realm with a tide: waiting for the ebb, off the rims; a gate tried with jumps and glides) | `node tools/realm-bot.mjs <id> [--plan]` (dev server on :5173; `--plan` prints the routes and walks nothing) |
| the air journey of a country of islands (links as data, held to the numbers, the legs a walker plays) | `tools/lib/air.mjs` (used by the checker, the TRAVEL tools and the walker) |
| the asks in front of the lanterns: nine kinds of trial (bells, plates, circuit, wisps, puck, mirrors, thief, siege, rings) a goal may carry (`trial: { kind, at, ... }` in the brief), each a pure state machine; the first goal of a realm stays plain, no kind stands twice running | `src/game/trials/` (`place.js` is how a brief asks for one), `src/game/systems/trials.js`, rules `trials.mix` and `trials.fair`, tools `node tools/trial-test.mjs`, `node tools/trial-bot.mjs` |
| the foundry tested as a whole (generates a scratch realm, checks, plays it, refuses what it should) | `node tools/foundry-test.mjs` |
| Gloaming Vale and Dawnhaven must not change by accident | `node tools/world-hash.mjs` |

Read `reference/principles.md` first (what a good realm is, and which rule enforces each principle), `reference/recipe.md` when building, `reference/contract.md` for the engine's data, `reference/verification.md`
for the gates, `reference/pitfalls.md` before debugging anything strange.

## The workflow

**1. Brief the realm (design before code).** Settle, in the user's words if they gave any, then in your own: the id (`frostbloom`), NAME and TAGLINE in capitals, the Dawnhaven door that leads to it
(`src/game/home/level.js` DOOR_DEFS: `target: null` is a sleeping door; none sleeps now, so a new realm needs a door of its own, cut in a place of its own: see below), the **theme** (two or three base colours, a sky for each of its two moods: night before its goals are lit, dawn after), the
**journey** (the parts of the country in order, each with a character; at least five; heights that span 25 m or more), the **goals** (3-9; each in a different *situation*: `landing`, `clearing`, `island`,
`summit`, `cave`, `glide`, `puzzle`, `crater` - at least four different kinds among five), the **trials** (the first goal is plain, it teaches the lantern; each of the others stands behind an ask of a different kind: at least three kinds, none twice running: `reference/recipe.md` says how each is placed), the **secrets** (three or more, off the road, one behind a cracked wall), the **danger curve** (quiet start, harder
Snuffers as the way climbs). Do not ask the user about things the principles already decide; ask only when the theme itself is open.

**2. Lay the foundation.**
```
node tools/new-realm.mjs <id> --name "FROSTBLOOM HOLLOW" --tagline "A REALM OF ICE AND BLOSSOM" --door <door id> --wake-door
```
This copies the starter into `src/game/<id>/` (brief.js, level.js, layout.js, index.js), writes `tools/<id>-check.mjs`, registers the realm in `realms.js`, finds and registers its TRAVEL places, and runs
the checker. You now have a realm that builds, boots at `?world=<id>` and passes every rule, with the starter's design and one waiver (`design.loops`) as a to-do.

**3. Write the design into `brief.js`.** Replace the starter's regions, lake, roads, goals (and the `trial: { kind, at, ... }` of each goal but the first: `reference/recipe.md`, *Trials*), exit, secrets, words, sky (and `theme.trials`, the stone, crystal and glow of its trials). Everything the other files need to know about positions is read from the brief, so the
design lives in one place. `defineBrief` refuses a brief that is not a design yet (too few parts, goals alike, no secrets...). Draw it as you go: `node tools/realm-map.mjs <id> map.png` and look at it.

**4. Build the places.** `layout.js` is a list of stages (`makePopulate(BRIEF, [goalsStage, layoutX, ..., exitStage, gemsStage])`): the kit provides the goals, the ring of light and the treasure; each part of the
country is a function of your own that dresses it (props, enemies, vases, chests, walls, hints). `level.js` takes landforms the ribbons cannot make (`glade`, `ravine`, `flatten`, `mound`, rock masses
for caves via `massifs` - `rockMass` in `src/game/realm/rockmass.js` makes one from data, see `frostbloom/glacier.js` - and a `groundRule` for the realm's own ground). New art goes where it belongs (`reference/recipe.md`: textures, props, goal model, environment).

**5. Run the checker until it is quiet, then delete the waivers.** `node tools/realm-check.mjs <id>` prints FAIL (fix it), WAIVE (a to-do you wrote or the starter left) and PASS. A rule may be waived only
with a reason in `brief.waive`; a finished realm waives nothing. Add the realm's own checks to `tools/<id>-check.mjs`.

**6. Refresh the TRAVEL places** after the layout settles: `node tools/realm-travel.mjs <id>`; then `node tools/travel-check.mjs`.

**7. Play it.** `node tools/realm-test.mjs <id>` (boot, light every goal with fire, finale, ring, Dawnhaven, back restored) and `node tools/realm-bot.mjs <id>` (the real controller walks to every goal along the walk map's routes, and glides to the goals that want it, and in a country of islands hops the slabs and rides the whirlwinds: it finds what a flood fill over cells cannot; where a lantern is sealed by a trial, both play the trial with the real controller first), then look at it for real: screenshots from the dev server (`?world=<id>`,
`tools/shot.mjs`, `tools/play.mjs`), from the start and from each goal; the software-rendered headless browser is not a phone's GPU - say so when reporting.

**7b. Give it a song.** Every world has a song of its own (`src/engine/audio/songs.js`, by the id of the world; a realm names another with `music`). Until it has one the realm plays Vale's tune and `node tools/music-check.mjs`
fails (*world songs*). A song is a score (notation and the format in `src/engine/audio/score.js` and `song.js`; the six in `src/engine/audio/scores/` are the examples): a tune written once, and for **dusk** (its lanterns unlit) and **dawn**
(burning) a chord for every bar and a list of parts. Make it unlike the others (a tempo and a meter no other song has, a lead and an orchestra of its own, a tune that shares at most 30% of its interval patterns with theirs), keep the two lights on
the same chord roots so that the crossfade between them is never a clash, give the pedal or the bass a note a phone's speaker can play (nothing under 80 Hz carries the harmony), then `node tools/music-sheet.mjs <id>` reads it back (the key and the
tempo the audio has, the level of every part, the pulse of the bar) and `node tools/music-check.mjs --write` pins it. Register it in `songs.js`; `node tools/music-test.mjs` plays it in the game.

**8. Ship** (see `reference/verification.md`): the other worlds unchanged (`world-hash`) or the change pinned on purpose, the regression suite, mutation-check what you added, the docs: a section in `docs/worlds.md`,
`docs/DESIGN.md` (a "Round N" entry before the previous round's), and in the README **only a row of its Worlds table** (it is a front page: under 900 words, no design notes, no numbers, no history), `npm run build:single`, smoke-test the built file, commit with the repo's trailers, push, republish the Artifact.

## The realms still to make

None is waiting: every door of Dawnhaven is awake (`DOOR_DEFS` in `src/game/home/level.js`: `emberfall` woke with Emberfall Crags, `skyweaver` with Skyweaver Spires, `tideglass` with Tideglass Reach), and `--wake-door` has nothing left to wake. A sixth realm needs a sixth door: a `DOOR_DEFS` entry in a place of its own (the five stand in a cove, inside the mountain, out on a lake, in a canyon's head and on a summit: a sixth wants a different kind of place, 25 m or more from every other door - `home-check` holds the numbers), a `floor` in the entry if the door stands on a deck or a pad and not on the ground (the hero comes home to the floor 11 m in front of it, at that height: without it he is put on the terrain under it - the lake's bed, the mountain's floor - and `home-check` and `portal-test` fail), a dais and a hint or two in `home/layout.js` (words that say the door sleeps must go when it wakes: `home-check` reads them), a word in the Elder's lines if the count says "ONE STILL SLEEPS" again (`home/dialogue.js` has the grammar for none, one and two), `home-check.mjs`, `home-bot.mjs` and `portal-test.mjs` counting six doors, a TRAVEL place for the pier or the cove it stands in (no place within 6 m of an awake door), and Dawnhaven's `world-hash` re-pinned with the reason. The Guardian's Gate (`gp.barrier` of Dawnhaven's Ascent, sealed until every realm's lanterns burn) is the other thing still waiting: it was always the teaser for what comes after the realms. The principles' ideas the game does not use yet are in `reference/principles.md`.

Frostbloom Hollow (`src/game/frostbloom/`) is the worked example of everything above: read its `brief.js` first, then `level.js`, `glacier.js` and `layout.js`. Emberfall Crags (`src/game/emberfall/`) is the one to read for what a realm can change about the engine's own habits: a lake of lava (`level.liquid`), a glide goal on a stack that has no way on foot and a way off, high ribbons walled by `mountain.margin`, a sky with its own clouds, a gate that is a ward of fire in a dragon's mouth, and its own checks (`tools/emberfall-check.mjs`). Skyweaver Spires (`src/game/skyweaver/`) is the one to read for a country that is not ground at all: a sea of cloud (`brief.sea`, `rockLine`), islands as ribbons with a steep `fall`, rows of slabs hung in the air (`ROWS` in its `brief.js`, `sky_slab`), whirlwinds (`WHIRLS`, `realm/whirl.js`, `gp.whirlwinds`), a lift goal, the air links (`brief.air`: `tools/lib/air.mjs` holds each to the numbers), a goal that rings (`sfx`), and its own checks (`tools/skyweaver-check.mjs`). Tideglass Reach (`src/game/tideglass/`) is the one to read for **water that moves**: a tide (`brief.tide`, `src/game/realm/tide.js`, the seven `tide.*` rules, `tools/tide-test.mjs`), a shoal the sea covers (`shoal()` in its `level.js`) with banks to stand on (`bank()`, `cairnSpots()`), a rock mass cave whose mouth floods (`weeping.js`), glass bridges (the `bridge` situation, `glass_bridge`, `BRIDGES` and `span()` in its `brief.js`), a gate across a ridge that really shuts it (`neckRoad()`: the road pinned level through the neck), its own sea (`water_tide`, `tint`) and its own checks (`tools/tideglass-check.mjs`); and for what the realm walker is for - `reference/pitfalls.md` lists what playing it found that no check had.

## Rules of the house

* Everything a level script does must be deterministic: it runs twice (dry, wet) - use `ctx.rng`, never `Math.random`, and never read the other pass's state.
* No ripped assets: every texture, model and sound is generated in code (the README's promise). Name no model identifier in commits, comments or pushed files.
* A new world must not disturb the old ones: `node tools/world-hash.mjs` before and after; an intended change is pinned with `--write` in the same commit.
* Keep the generator honest: if you learn something every realm needs, put it in the kit (`src/game/realm/`) or the starter, not in one realm, and run `node tools/foundry-test.mjs`.
* The `Workflow` tool (multi-agent orchestration) is for when the user asks for it; this skill works with ordinary tools.
