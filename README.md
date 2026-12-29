# Spyro: Gloaming Vale

A fan-made 3D platformer in the style of the PlayStation Spyro games. It runs in the browser and is built with [three.js](https://threejs.org/).

**[Play it now](https://juan504n.github.io/spyro-game/)** on a computer, phone or tablet.

<p align="center">
  <img src="docs/shots/00-title.jpg" width="80%" alt="The title screen: the hero on the village plaza under the logo">
</p>

The Snuffers have stolen the sunrise. Glide, charge and breathe fire through five realms to bring it back, then face the Guardian who has walked in the dark ever since.

Every model, texture, song and sound is made by code when the game starts. It loads no image, model or audio files.

## Worlds

| World | What you do there |
| --- | --- |
| **Gloaming Vale** | Relight five beacons and bring back the dawn |
| **Dawnhaven** | Explore the homeworld and find the door to each realm |
| **Frostbloom Hollow** | Chase a runaway sprite across a frozen valley |
| **Emberfall Crags** | Cross the lava and fight the Slag Colossus |
| **Skyweaver Spires** | Outrun a storm across islands in the clouds |
| **Tideglass Reach** | Herd lantern crabs to the lighthouse while the tide comes and goes |
| **The Guardian's Court** | Win the last fight, once every realm is restored |

<p align="center">
  <img src="docs/shots/02-lake.jpg" width="49%" alt="Gloaming Vale: Mirrormere from the pier, lily pads leading to the island shrine">
  <img src="docs/shots/15-frostbloom-spring.jpg" width="49%" alt="Frostbloom Hollow: the Heartbloom open under its ring of light, among ice crystals">
  <img src="docs/shots/19-emberfall-maw.jpg" width="49%" alt="Emberfall Crags: a stone dragon's mouth shut by a ward of fire">
  <img src="docs/shots/26-skyweaver-spires.jpg" width="49%" alt="Skyweaver Spires: needles of marble joined by floating slabs over a sea of cloud">
  <img src="docs/shots/31-tideglass-bridges.jpg" width="49%" alt="Tideglass Reach: a bridge of sea-glass between stacks of rock">
  <img src="docs/shots/38-guardian-slam.jpg" width="49%" alt="The Guardian's Court: a stone fist about to come down on the hero">
</p>

## Controls

| Action | Keyboard and mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | `WASD` or arrows | Left stick | Left thumb |
| Jump, then hold to glide | `Space` | A / cross | JUMP |
| Breathe fire | `F`, `J` or left click | X / square | FIRE |
| Charge (hold) | `Shift`, `K` or right click | B / circle | RAM |
| Turn the camera | Mouse, or `Q` and `E` | Right stick | Right thumb |
| Menu | `Esc` | Start | MENU |

Click the game once to turn on the sound and capture the mouse. For a blockier 1998 look, choose **Options → Graphics → LOOK → PS1 AUTHENTIC**.

## Run it yourself

To play offline, download [`docs/index.html`](docs/index.html) and open it in a browser that supports WebGL2. The whole game is in that one file.

To work on the code:

```bash
npm install
npm run dev            # starts the game at http://127.0.0.1:5173
npm test               # runs the checks that need no browser
npm run build:single   # rebuilds docs/index.html
```

## Read more

* [Playing the game](docs/playing.md): every control and option, camera modes, the travel menu, debug mode, and a page that runs the original game from your own disc
* [The worlds](docs/worlds.md): each world in detail, with spoilers
* [Foes and trials](docs/foes-and-trials.md): what each one does and how to beat it
* [How it is made](docs/how-it-is-made.md): the PS1 look, textures, songs, and the kit for building new realms
* [Working on the code](docs/development.md): where everything is, and every tool and test
* [Design notes](docs/DESIGN.md): why the game is the way it is, round by round

## Credits

Design, code, art and audio were written for this project as a fan tribute. three.js is © its authors (MIT).

This project is not affiliated with or endorsed by Activision or Insomniac Games. "Spyro" and related names are their trademarks, and the character's design is theirs. The hero here is a fan's own version, built in code. The project contains none of their code, models, textures, audio or level files.
