# How it is made

The two looks, the textures, the songs, and the kit that new realms are made with. [Back to the README](../README.md).

* [The two looks](#the-two-looks)
* [How the PS1 look is made](#how-the-ps1-look-is-made)
* [HD textures](#hd-textures)
* [The songs](#the-songs)
* [The realm foundry: how the next realms get made](#the-realm-foundry-how-the-next-realms-get-made)

## The two looks

**Two looks.** The default is *smooth*, like an emulator's enhanced mode: 480 lines, smoothly filtered textures **painted again at high resolution** (see
[HD textures](#hd-textures)), 4× MSAA, no dither and no vertex wobble. **Options → Graphics → LOOK → PS1 AUTHENTIC** switches to the strict 240p artefacts described below
(point-sampled textures, 15-bit dither, wobbling vertices, affine texture warp); every ingredient can also be toggled on its own.
**Options → Graphics → COLORS** is a separate grade: *classic* is the moody dusk palette, *vivid* (default) lifts the mid-tones and enriches
the colours, *extra vivid* goes further towards the bright, saturated look of console footage. It is applied to the 3D scene only (the HUD keeps its colours: it is drawn on its own layer at the window's resolution, `src/engine/uilayer.js`).

## How the PS1 look is made

| Hardware trait | How it is reproduced here |
| --- | --- |
| 320×240 frame buffer | Scene renders into a 320×240 target (optional wide / 480-line modes), integer-scaled or "sharp bilinear" to the window. The HUD is drawn at that same internal resolution. |
| Integer vertex coordinates ("jitter") | Clip-space vertices are snapped to whole pixels in the vertex shader (`ps1Snap`). |
| No perspective correction | UVs are interpolated affinely (`uv * w` trick), so big near polygons swim exactly like the original. Toggle in options. |
| Gouraud shading only | All lighting is baked into vertex colours. Static geometry stores irradiance for **both** moonlit-gloaming and daybreak (heightfield shadow ray-march + prop shadow stamps) and the shader blends them by the current time of day. Dynamic models use one directional + ambient term evaluated per vertex. |
| `texture × colour × 2` blending | 0.5 vertex colour is neutral, values above brighten — the GPU's modulate mode. |
| Per-vertex fog | Fog is computed in the vertex shader and interpolated, so it bands across large triangles. |
| 15-bit colour + ordered dither | Final pass quantises to 5 bits per channel after adding the PS1 4×4 dither matrix (offsets −4…+3). |
| Nearest filtering, no mipmaps | Textures are tiny (16–64 px), palette-limited, point sampled. (Only in this look: the smooth look takes the HD paintings of the same textures, filtered and mipmapped: [HD textures](#hd-textures).) |
| 1-bit / 50 % / additive transparency | Cut-outs are alpha-tested; water and glass use the 50 % blend; glows are additive. |
| 30 fps | Optional lock: simulation keeps running while every second frame is presented. |

Honest caveat: the *rendering artefacts* are faithful, the *budgets* are not — the terrain is a ~52 k-triangle heightfield,
far more than a PS1 could push. A frame submits roughly 200 k triangles and 250–300 draw calls (the static world meshes are
not frustum-culled), which integrated graphics and recent phones handle at 320×240; **Options → Graphics → 30 FPS lock** helps older devices.

## HD textures

The 106 world textures are drawn on a 16–64 px grid from at most 16 colours (a 4-bit CLUT), which is how the PS1 look wants them and is why they look **pixelated** when the *smooth* look
filters them up: the ground repeats every 6 m, so one texel of the grass is a hand's breadth of the hill. So the smooth look does not enlarge them any more. Every texture is **painted again** in
code, at 256 px (a sprite at 128–256 px, at its own size), in floating point, with no palette and no dither: blades of grass in tufts, stones with a lit side and a shadow in their gaps, bricks with a bevel,
strata with fissures and a lip, planks with grain and nails, leaves and fir needles one by one, water with a web of caustics, lava as plates of crust over glowing cracks, a moon with craters, glass with a glint.
Each is the **same material in the same colours**: a painter is written from the ramps of its pixel twin (or, for a realm's own ground, from the colours the twin uses) and each tile is held to its twin's mean colour,
so Emberfall is still ash and basalt and Tideglass still teal. Every painting wraps, so a tile is seamless by construction; a sprite is cut out of its card by a plane of coverage.

<p align="center">
  <img src="shots/48-hd-textures.jpg" width="80%" alt="Four places of the game, each twice: before (the pixel textures enlarged by a filter: blocky cobbles and grass) and after (the HD textures: rounded stones with moss in the joints, blades of grass, brick, glowing basalt cobbles, sea-stone flags)">
</p>
<p align="center"><sub>Before and after, the same places (software-rendered, <code>?hd=0</code> against <code>?hd=256</code>): Gloaming Vale's start and Windmill Hill, the Cinder Flats of Emberfall Crags and the Strand of Tideglass Reach. The pictures are taken a moment after a warp, so the first and the last are still fading in.</sub></p>

* **The shore.** The beach round Mirrormere used to have a fifth of its cells laid with `shore_pebbles` by the hash of the cell, which the HD textures made into hard-edged squares of cobbles on the sand. The shore is now one ground (sand), the moss of the lake margin lies in patches, a second ground named for a lake's edge (snow on Frostbloom's ice) lies in banks, and the sand has small stones of its own: round thirty-two in `docs/DESIGN.md`.

<p align="center">
  <img src="shots/49-lake-shore.jpg" width="80%" alt="The beach on the east side of Mirrormere, twice: before (squares of blue cobbles lying on the sand, with straight edges) and after (one beach of sand with small pebbles, teal grass behind it)">
</p>
<p align="center"><sub>Top: before; bottom: after (software-rendered, the smooth look with HD textures). Left: the place a player's screenshot showed; right: the same shore a little further north. The pictures are taken a few seconds after a warp.</sub></p>

* **Flowers stand on the ground.** A patch of flowers, tufts, ferns or reeds is 3 to 5.6 m across, and every card of it used to be drawn at the height of the patch's middle, so on a slope or at the edge of a ledge half of it hung in the air (a quarter of the Vale's tufts, some by metres). Each card is now drawn on the terrain under it (`groundAt` in `src/game/props/nature/util.js`), and skipped on a cliff face or in deep water: round thirty-three in `docs/DESIGN.md`, `node tools/cover-test.mjs`.

<p align="center">
  <img src="shots/50-flowers.jpg" width="80%" alt="Two ledges of the Vale, before and after: flowers and tufts hanging in the air over the rim of a cliff, and the same rims with flowers standing on the grass">
</p>
<p align="center"><sub>Top: Heron Point, from the camera of a player's screenshot; bottom: the ledge above the Dawn Gate's forecourt. Left: before; right: after (software-rendered; the pictures are taken a few seconds after a warp).</sub></p>

* **The rock is rock, and the grass is one grass.** The cliffs and mountains were rows of bricks, each row topped by a strip of moss: ten bands of bricks up a 60 m wall. They are now a face of natural rock (`crag`, `src/engine/textures/hd/terrain.js`): ridges and gullies running down the face, broad planes in light and in shade, no joints, no lip, a smooth shaded mass from far away and rock up close, in every realm's own colours. The ground had three greens (a sunlit one, a teal one in patches and a painted flower meadow, plus moss), and each border between two of them was a staircase of squares; all gentle ground is now **one grass, whose average colour is #3d8732**, and the variety is a smooth swell of light and shade and a drift from yellow green to blue green in the vertex colours. The PS1 look has the same rock, painted in 32 px. See `docs/DESIGN.md` (Round thirty-five).

* **The opening.** The first start used to be a bar on black. It is now a **dusk over jagged mountains with five lanterns that light as the world is built**, which clears away to the Vale at dusk, where **Spyro glides in from the far end of the sky, flares and lands on the village plaza** in front of the camera, while a purple logo with a gold edge drops in (drawn as brush strokes, `src/game/logo.js`; the O is a lantern, and its flame lights as he lands), GLOAMING VALE comes up under it in gold, he cheers, and the prompts appear at the foot: **PLAY** and **MENU**, pills of the same glass as the HUD and the menus, with the key, the pad's button or TAP on them, and beside them the realms and gems saved so far. The logo makes way when the menu is open. Inspired by how the old PS1 games open (a title that is a place with something happening in it), and drawn entirely in code. A press during the flight skips to the end of it; the next one starts the game; `?skip` goes straight into play as before. `node tools/opening-test.mjs` holds the flight, the camera and the pictures to numbers (the camera is never inside a tree, the hero never faster than a glider, the lanterns light in order). One honest limit: the world is built in 3 s in blocks that stall the browser for up to 2 s, so the dusk picture moves in steps, not smoothly, while it is built; the animation starts when the build is done.

<p align="center">
  <img src="shots/51-title.jpg" width="100%" alt="The opening, in four frames: the dusk with five lanterns lighting as the world is built; Spyro a dot in the sky over the Vale; the logo dropping in as he lands on the plaza; and the settled title with its prompts">
</p>
<p align="center"><sub>Left to right: the first start (lanterns light as the world is built); Spyro gliding in; the landing, with the logo dropping; the settled title (software-rendered, the smooth look).</sub></p>

* **Snuffers are bodies.** The hooded Smokecaller and every other Snuffer used to be walked through like air unless they hurt on touch. A living one now keeps the hero out of its circle (his position is pushed, nothing bounces), while a ram and a breath still reach it from where he stops; he can still jump over it. Elder Wick, the scarecrows and the props were always solid. `tools/foe-body-test.mjs` holds it, kind by kind.

| | PS1 look | smooth look, HD on (default) | smooth look, HD off |
| --- | --- | --- | --- |
| a world texture | the pixels, point sampled | the 256 px painting, mipmapped, anisotropic ×4 | the pixels, enlarged 8× by a smoothing filter |
| a sprite (tuft, flower, reeds, fern, lily pad, vine, cloud, moon, sun) | the pixels | the painting, cut out, mipmapped | the pixels, enlarged |
| a texture a realm adds without a painter | the pixels | enlarged as in the last column | enlarged |

* **What it costs.** Painting is lazy (a texture is painted when first used, once) and runs behind the loading bar: about **1.9 s** for Gloaming Vale's 63 textures on the four-core test machine at 256 px, 0.8 s at 128 px
  (`window.__gv.hd` says how many have been painted and how long it took). A device with four cores or fewer, or 2 GB of memory or less, is given **128 px** paintings without being asked (a quarter of the work, one design at two sizes:
  `tools/hd-test.mjs` holds the two to the same colours); `?hd=256` or `?hd=128` chooses, `?hd=0` turns it off. **Options → Graphics → More graphics → HD TEXTURES** turns it on and off while you play
  (the first time on paints what the world uses at once: a second or two).
* **What is not HD.** The HUD and the font, every model's shape (vertex colours and low-poly silhouettes are the style), the sky's gradient, and the textures of a realm that adds its own and gives them no painter: they are enlarged by
  the old filter, and look as they always did. To add a painter, write one in `src/engine/textures/hd/` and name it in `PAINT` (`index.js`): the foundry's skill says how.
* **The tools.** `node tools/hd-sheet.mjs [dir]` writes a labelled contact sheet of every HD texture (`--tile` shows each tile 2 × 2, so the seams are where you can see them; `--size=128` paints as a slow device does).
  `node tools/hd-test.mjs` holds the kit, every painter at both sizes (shape, opacity, holes in a cut-out, not blank, deterministic, seamless, the twin's colour, fast enough), the settings and the engine's side
  (the smooth look takes the HD image, mipmapped; the PS1 look the pixels; going back and forth paints nothing twice).

## The songs

Every world has its own song, written as data (`src/engine/audio/scores/`) and played by the same synthesiser: a tune, a tempo and a meter, and for each of the two lights of a world
(**dusk**, its lanterns unlit, and **dawn**, burning) a harmony and an orchestra. The two loops are time-aligned and the game crossfades them with the world's day, so the music wakes with the
lanterns. A song is made when its world is built (behind the loading bar: *TUNING THE BAND*), the dawn after the hero has come in, the song of the world he left is kept for his return and the one before it is freed.
The jingles (a lantern lit, the finale) were written in D; in a world whose song is far from D they are played in its key (`stingerShift` in its score).

| World | Song | Meter, tempo | Key, dusk to dawn | What plays |
| --- | --- | --- | --- | --- |
| Gloaming Vale | *Vale Lullaby / Vale Reveille* | 4/4 swung, 92 | D dorian to D major | celesta and music box, a tumbao bass, shaker, wood block, toms; marimba and flute, pizzicato, bongos and congas |
| Dawnhaven | *Lantern Keepers' Waltz* | 3/4, 104 | G major (it is always daybreak) | a whistle over an oom-pah-pah of plucked bass and strummed chords; harps and strings in the second strain |
| Frostbloom Hollow | *Aurora Thaw* | 4/4, 66 | E minor to G major: the same notes, the bass pedal moves from E to G | glass bells, cold strings, a wind that rises and falls; a flute, a flowing harp, a shaker and a triangle |
| Emberfall Crags | *The Cold Forge* | 7/8 counted 2+2+3, 144 | C phrygian dominant to C major | a shawm, a saw-bass ostinato, timpani, taiko and an anvil; a horn in the light, hats and a snare |
| Skyweaver Spires | *Windbell Loom* | 4/4, 112 | A major: windless, then the winds return | a music box and a glass harmonica, chimes; a flute, piano arpeggios in sixteenths, wind swells and a harp |
| Tideglass Reach | *The Lens and the Tide* | 6/8 barcarolle, 92 | F# minor to F# major: the third moves | a glass harmonica and a rolling harp, a wave every four bars; the same with kalimba drops and hand drums |
| The Guardian's Court | *The Last Lantern* | 4/4 march, 100 | G minor to G major, and the tune turns upside down: it falls in the storm and rises at dawn | horns, a saw-bass that never stops, timpani, taiko and a snare, a choir; hats, bells and a harp sweep |

`node tools/music-check.mjs` holds them (see below); `node tools/music-sheet.mjs <id>` draws one as a piano roll and a spectrogram and reads back the key and the tempo the *audio* has, so that a song can
be checked without being heard. (Honest note: this project's songs were written and checked by numbers, pictures and the structure of the score; nobody has auditioned them by ear yet.)

## The realm foundry: how the next realms get made

After Dawnhaven the question was how to make more worlds like it without starting from nothing each time, so what had been learnt was written down as a **kit**, a **generator**, a **checker** and a **skill** (`.claude/skills/new-realm/`, where a person or an AI assistant is
told how to work: the workflow, the principles, the engine's contract, the recipe, the gates and the pitfalls). The principles come from looking at what made the PlayStation games' homeworlds and levels good: a place is **a country of parts** with a character each, joined by roads long enough to be a journey; it has **levels**
(a way down under a mountain, a way up its flank) and height as the reward; its goals stand in **different kinds of place** (a landing, a clearing, an island, a summit, a cave, a glide, a puzzle, a crater) and at very different walks; its secrets are **off the path** and ask something of the hero; the danger **grows** with the
journey; a trail of gems **leads the way**; and a place has **a theme of two or three colours**, not a handful.

* **The kit** (`src/game/realm/`): the ground made of ribbons of open ground between mountains (`country.js`, with the landforms a realm wants: a lake's bowl, a mound, a shelf, a glade walled in by rock, a ravine), the level descriptor made from a **brief** (`level.js`), the brief itself, which is a design written down as data and **refused** by `defineBrief` when it is not one (too few parts, goals alike, no secrets, a goal's colours in the wrong shape...) (`brief.js`), the stages of a level script and the three every realm has (its goals, the ring of light, the treasure) (`populate.js`), the situations a goal can stand in and how each is checked (`situations.js`), the placement helpers (`helpers.js`), and caves from data (`rockmass.js`).
* **The generator** (`node tools/new-realm.mjs <id> --name ... --tagline ... [--door <id> --wake-door]`): copies the starter, a small complete realm that passes every rule, renames it all through, gives it a noise seed of its own, registers it (and its TRAVEL places, found and validated, and, with `--wake-door`, the door of Dawnhaven that leads to it) and runs the checker.
* **The checker** (`node tools/realm-check.mjs <id>`): 43 rules, none of them a vague one. **Hard:** the build is deterministic (a level script runs twice, dry and wet), the hero starts on firm level ground in the open, every goal can be reached (on foot, by a jump, through a broken wall, through an open gate; a glide goal by gliding), the ring of light has a level floor, the treasure adds up to a round number and is placed where it can be collected, no prop stands in a road, no road is steeper than the game draws one, every banner it puts up fits the screen, its HUD icons and every texture it uses exist. **Design:** the situations of the goals are what the brief says (an island has water all round it, a cave a roof over it, a crater a rim), they differ, the walks to them differ, the country has levels and height worth the climb, every part can be walked along, the roads make a loop and none runs out into nothing, the secrets are off the road and one is behind a wall, danger grows by thirds of the way, the gem trail leads along the roads, and the ground is made of few textures. A rule that a realm cannot yet meet is a **waiver** written in its brief with a reason: a to-do the checker prints on every run until it is deleted. The two worlds that came before the rules are held to them with their departures written down (`tools/lib/realm-rules.mjs`).
* **The rest:** a map of any world (`realm-map.mjs`), the TRAVEL places (`realm-travel.mjs`), the realm played end to end in the real game (`realm-test.mjs`), the whole foundry tested (`foundry-test.mjs`: it generates a scratch realm, checks it, finds its places, plays it in a scratch dev server, and checks that the generator refuses what it should), and the pins that keep the old worlds from changing by accident (`world-hash.mjs`).

Frostbloom Hollow took the foundry from a design to a playable realm; what it needed that the foundry did not have became part of it (own textures for roads, lake and far mountains, the props' skin, caves from data, a cave goal under a skylight, places beyond a gate, a recoloured gate, a validated goal look).

Emberfall Crags was the second made with it, in one pass, and what it needed that the foundry did not have became part of the kit in turn: a **liquid** that is not water (`level.liquid`: the lake is drawn lit from within with a texture of its own, splashes sparks, and burns from a depth the realm says), **mountains that stay walls** (`mountain.margin`: a mountain stays well above the ribbon floor beside it, or a hero walks up its slope), a glide goal that must also have **a way off** again (the situation check looks for a ledge in reach on the other side, so a hero is never stranded on the stack), the sky's **clouds and distant ridges** in a realm's own colours, the dusk's **embers**,
a gate that is a ward of fire, and a realm walker that can **glide** (`tools/realm-bot.mjs` plans the legs with `tools/lib/glide.mjs`).

Skyweaver Spires was the third, and it asked for a country that is not ground: a **sea** (`brief.sea`, `rockLine`), **whirlwinds** (`realm/whirl.js`), a goal that is a **lift**, the **air journey** (`brief.air`, `tools/lib/air.mjs`: links as data, held to the numbers, a walker that rides them, TRAVEL places on islands that cannot be walked to), the walk map's hops for **slabs** that hang in the air, and a goal's own ignition sound.

Tideglass Reach was the fourth, and it asked for the one constant the engine had: **the tide** (`brief.tide`, `realm/tide.js`: a live water level, opt-in, proved against the other worlds first; seven rules in the checker; the walk map at any water level and from many places at once), **a bridge** as a situation (a goal out over the water that only a span of the realm's own making reaches), and, from playing it, a walker that **waits for the ebb**, **keeps off cliff rims** and **tries the gate with the real controller**, and one rule of the controller itself (a hero walking on a deck that rises over the crest of a steep rim is not stopped by the terrain under it: the first bridges stood him still). The skill's table of realms still to make now lists none: every door of Dawnhaven is awake.
