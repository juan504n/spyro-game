# Playing the game

Every control, camera mode and option, the debug readout, the travel menu, and the page that plays the original game. [Back to the README](../README.md).

* [Controls](#controls)
* [Debug mode](#debug-mode)
* [Travel menu (to look at any part of the game)](#travel-menu-to-look-at-any-part-of-the-game)
* [The original, too: open-spyro in the browser](#the-original-too-open-spyro-in-the-browser)

Needs WebGL2. Click the game once to capture the mouse and start the audio. On phones and tablets touch controls appear automatically (the display defaults to
widescreen there; **Options → Graphics → Display** switches back to the 4:3 frame). Held sideways the picture fills the screen; held upright it sits at the top of
the screen (below the platform's top inset, if it reports one: a notch, or an app's header drawn over the page), with the **MENU** button just under it and the black
below it left for your thumbs.

## Controls

| Action | Keyboard / mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | `WASD` / arrows | left stick / d-pad | left thumb (virtual stick) |
| Jump · glide (hold in the air) | `Space` | `A` / cross | JUMP |
| Breathe fire | `J` / `F` / left click | `X` / square | FIRE |
| Charge (ram) — hold | `K` / `Shift` / right click | `B` / circle | RAM |
| Ram jump — hold the ram, tap jump | `K` + `Space` | `B` + `A` | RAM + JUMP (two fingers) |
| Camera | mouse (after clicking) · `Q`/`E` | right stick · bumpers | right thumb drag |
| Re-centre camera behind Spyro | `R` | `Y` / triangle | CAM button (tap) |
| Camera mode: active → smart → passive | `C` | Pause → Camera | CAM button (hold) |
| Menu (pause, options, controls) | `Esc` / `P` | Start | **MENU** button (top centre) |
| Debug mode: off → compact → full | `F3` / `` ` `` | Pause → Debug mode | Menu → Debug mode |

**Ram jump.** As in the original you can jump while ramming: hold the ram button and tap jump, and he leaps with the charge kept, so he carries his full ram speed through the air
(a ram jump clears about 18 m, a plain running jump 8.7 m) and lands still ramming for as long as the ram button stays down; letting go of it ends the charge at once, in the air too.
(He can't glide while ramming.)

**On a phone** the game has a labelled **MENU** button, on the title screen and in play: centred under the picture when the phone is held upright (it covers none of the view), on the picture's top edge
when held sideways (below whatever the platform covers there: a notch, or an app that shows the page under its own header, `env(safe-area-inset-top)`). It opens the pause menu (resume, camera, debug mode,
options, travel, restart, quit: on a phone the controls page is a row of Options, so that the menu's six rows stay finger-sized); while a menu is open the button reads **RESUME** / **BACK**, and tapping outside the panel goes back too. The menu rows are finger-sized
(about 40 px each): Options is a short list of sub-pages (Camera & aim, Graphics → More graphics, Debug), and the thumb controls (move circle, JUMP, FIRE, RAM, CAM)
hide while a menu or a cutscene is showing.

**Camera modes** (also under **Options → Camera & aim**, saved with the other options), after the original games' *Active* / *Passive* setting:

* **Active** (default): the original's Active camera: it swings after Spyro quickly, on even a small lean of the stick, so he always runs into the view.
* **Smart**: a calmer Active. It ignores a thumb that wanders a little off straight, a strafe and a step back, and swings after him only when you push clearly
  forward-and-to-the-side, the harder the faster.
* **Passive**: the original's Passive camera: it follows Spyro's position but never turns by itself; you turn it (mouse, right stick, Q/E, right-thumb drag)
  or press `R` / tap CAM to swing it back behind him.

In every mode the camera stays put next to trees, lamp posts, fences and small rocks (it slides through them), climbs instead of zooming in when the ground rises behind
Spyro, and is only held back a little (never closer than about 60 % of its distance) by big things: houses, towers, gate pillars, boulders, or a cliff too steep to climb.

**Options → Camera & aim → Camera speed** scales every way of turning the camera by hand (x0.4 to x1.6). **Fire aim assist** (on by default) turns Spyro towards a
brazier, beacon, Snuffer, vase or chest that is up to about 65° off his nose while he breathes fire; the stick always has the last word. On a touch screen
the move stick's circle appears where the left thumb lands, has a small dead zone, and follows the thumb when it slides past the rim.

## Debug mode

Something looks wrong (a floating chest, a torn texture, an invisible wall)? Turn debug mode on and send a screenshot: the readout says where it is and what it is.
**`F3`** (or the backquote key) cycles off → compact → full; on a phone use **Menu → Debug mode** (also **Options → Debug**, which has *Show colliders* and *Text size*).
The setting is remembered. A crosshair marks the middle of the screen, and **on a touch screen you can tap the screen to pin the aim to that spot** (a ring marks it; tap the ring
again to let go): tap the thing that looks wrong and the `PIN` line gives its coordinates and what it is.

Coordinates are the level's own, in metres: **X = east, Z = south, Y = up** (Spyro faces south when his yaw is 0), the same numbers `src/game/level.js` and the layout scripts use.

| Line | What it says |
| --- | --- |
| `POS` | Spyro's X / Y / Z |
| `FACE`, `AREA` | compass heading, speed, what he is doing; the named place (Hearth Village, Windmill Hill, Sky Isle 2 ...) and the nearest road ribbon (`road east`, or how far from it in metres: a road ends in a flat edge, so past its end the distance is to that edge) or stream |
| `FLOOR` | the ground texture and the rule that chose it (`cliff (steep, slope > 0.74)`), the slope and the ground height — the rules are the ones the terrain mesh is built with; on a road it says so first (`cobble road main, over cobble (under a road)`), since a road is a ribbon drawn over the ground |
| `AIM` / `PIN` | where the crosshair (or the tapped spot) points: X / Y / Z and distance, and what is there (ground texture with its rule and grid cell, water, or a collider and the prop it belongs to; over flat ground, the nearest prop). Aim at the glitch itself, not only at Spyro: this is the point to fix |
| `PROP`, `OBJ`, `COLL` | the nearest props, gameplay things (chest, vase, Snuffer, beacon ...) and collision shape, each with its distance, clock direction (12h is straight ahead) and X / Z, and **`[layoutVillage]`**: the function in `src/game/levelgen` that placed it |
| full mode | game state (beacons, gems, checkpoint), camera, input, performance, view size and touch support, and the last errors |

The top line is the **build id** (a hash of `src/` and the build date; `node tools/build-id.mjs` prints the id of the source as it is now), so a screenshot also says which
version was running. *Show colliders* draws the collision shapes near Spyro as wireframes: green = solid, cyan = can be stood on, magenta = big enough to hold the camera
back, yellow = the nearest or the one the crosshair is on. The last errors and warnings the page logged are listed in full mode.

## Travel menu (to look at any part of the game)

**Travel** is a row of the title menu (`Esc`, or the **MENU** button on a phone) and of the pause menu. It lists the levels, one row each (Gloaming Vale, Dawnhaven, Frostbloom Hollow, Emberfall Crags, Skyweaver Spires, Tideglass Reach, the Guardian's Court; **THE FIGHT AGAIN** is a row of its own once the Guardian is free), and **one choice takes the hero to the start of that level**: no groups of places. From a game in play, another level than the one he is in asks **ARE YOU SURE? YES / NO** first (the cursor starts on NO; `Esc`, the BACK button or a tap outside the panel is NO too), because that level is built fresh and what was done in this one is not kept; the level he is in, and any level chosen from the title menu, goes at once. (The 100-odd places inside the levels, a spot in front of every goal and so on, are still in `src/game/travel.js` for the tools; the menu no longer lists them.)

* **in the world he is in** the screen blinks white and nothing is rebuilt: what he did there stays (gems, broken vases, lit lanterns);
* **in the other world** it is a trip like a portal's: this world is let go of (what was done in it is not kept) and the other is built as the game generates it, fresh;
* **from the title menu** the vale starts play at once (no intro, with the line of controls PLAY would show); another level is built.

He arrives on the floor the place names, facing the way it says, the camera behind him, the place's name on the banner, and the place is his checkpoint (a fall or a death brings him back there). He blinks untouchable
for 3 seconds, as after a respawn, so a Snuffer that notices him on arrival gets no free blow (nor one while the old place fades out). The vale's summit is sealed by a ward until the Dawn Gate opens, and the ward would
throw him out of the observatory and the Great Beacon's room again: a place inside it opens the Dawn Gate for him, and a hint says so (a place beyond Frostbloom Hollow's ice gate, the Hollow, or beyond Emberfall's ward of fire, the Furnace and the caldera, opens that gate the same way). `tools/travel-check.mjs` holds every place to a standard (headless: a floor under it, clear of
props, rock and colliders, out of the water and off a slope he would slide down, 6 m from the Snuffers and from a door that is awake, in no pocket, and in the walkable country with the realm's gate open); `tools/travel-test.mjs`
goes to the start of every level through the real menu, then does it with the mouse and with taps on a phone held either way.

## The original, too: open-spyro in the browser

[`docs/open-spyro/`](open-spyro/) is a separate page that plays *Spyro the Dragon* itself, as rebuilt by
[open-spyro](https://github.com/theMagicalKarp/open-spyro), the byte-for-byte decompilation of the PS1 game. That build
produces a PlayStation disc, so the page runs it in a PlayStation emulator compiled to WebAssembly
([EmulatorJS](https://emulatorjs.org) with the PCSX-ReARMed core, vendored in `docs/open-spyro/emulatorjs/` so nothing comes
from a CDN). You drop the disc image on it: open-spyro's `build/SpyrotheDragon.bin` from `make iso`, or a rip of your own
NTSC-U disc. The file stays in the browser. Before booting, the page reads the disc's file system and checks whether its
`SCUS_942.28` is byte-identical to retail, which is open-spyro's core invariant. No game data ships with the page.

Two looks: *Standard* (PCSX-ReARMed, the native 320×240 picture, no BIOS needed) and *HD* (Beetle PSX's software renderer
at 2×, 4× or 8× internal resolution, optional 16:9 widescreen hack; it needs a dump of the console's BIOS, which the page
keeps in the browser). Both can add a smoothing or CRT filter and overclock the emulated CPU against slowdown. Beetle's
OpenGL renderer does not start in this EmulatorJS build, so HD renders on the CPU.

**60 fps (experimental).** Spyro's gameplay already advances in 1/60 s ticks: the main loop sets `g_nFrameStep` to the vblanks
since the last frame (clamped to 2..4) and Spyro, the camera, actors and the level overlays step by it; only the drawing waits for
every second vblank. [`docs/open-spyro/patches.js`](open-spyro/patches.js) lowers that clamp to 1 (`main`, 0x80012224) and
makes `GamestateDraw` pace to one vblank (0x8001F0C4, 0x8001F0F8), applied as cheat codes, and only after checking that the
disc's executable holds the original instructions there. Addresses and reasoning come from open-spyro's disassembly.

```bash
npm run vendor:emulatorjs   # re-vendor EmulatorJS + the PCSX-ReARMed and Beetle PSX cores from npm (pinned 4.2.3)
npm run test:open-spyro     # builds a tiny PS1 test disc (and stand-in BIOS) and boots them through the page in Chromium
```
