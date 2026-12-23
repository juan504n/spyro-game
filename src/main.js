import { Gfx } from './engine/gfx.js';
import { U } from './engine/materials.js';
import { installErrorLog } from './engine/errlog.js';
import { fatal, explain } from './engine/fatal.js';
import { HD, HD_STATS, configureHD } from './engine/textures/hd/index.js';

installErrorLog();      // (debug mode shows the last errors: catch them from the very start, including the ones while the world builds)

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('screen');

let gfx = null;
try {
  gfx = new Gfx(canvas, { preserve: params.has('preserve') });
} catch (e) {
  console.error(e);
  window.__error = String((e && e.stack) || e);
  fatal('GLOAMING VALE COULD NOT START', `It needs a browser with WebGL2 enabled.\n\n${explain(e)}`, { reload: false });
}

if (gfx) configureHD(params, navigator, gfx.settings.hd);        // (the HD textures: ?hd=0 is off, ?hd=128 the smaller size; with no answer the player's choice, and a slow device is given 128: see engine/textures/hd/index.js)

let scene = null; // { scene, camera, update(dt, t), frameStart?() }
const clock = { t: 0 };

async function boot() {
  const test = params.get('test');
  if (test) {
    const mod = await import(`./dev/${test}.js`);
    scene = await mod.create(gfx, params);
  } else {
    const mod = await import('./game/app.js');
    scene = await mod.create(gfx, params);
  }
  gfx.onInternalResize = (W, H) => {
    if (scene?.camera) { scene.camera.aspect = W / H; scene.camera.updateProjectionMatrix(); }
    scene?.onResize?.(W, H);
  };
  gfx.onInternalResize(gfx.W, gfx.H);

  let last = performance.now();
  let acc30 = 0;
  // window.resize does not fire when only the pixel ratio changes (a window dragged between displays), nor when the platform's safe area changes (an app showing or hiding its header): watch for both
  let seenDpr = window.devicePixelRatio, seenW = window.innerWidth, seenH = window.innerHeight;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (window.devicePixelRatio !== seenDpr || window.innerWidth !== seenW || window.innerHeight !== seenH || gfx.insetChanged()) {
      seenDpr = window.devicePixelRatio; seenW = window.innerWidth; seenH = window.innerHeight;
      gfx.resize();
    }
    let dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    clock.t += dt;
    U.uTime.value = clock.t;
    if (!scene || lost) return;
    // 30 fps lock: simulate every frame, render every other one (the original ran at 30)
    let doRender = true;
    if (gfx.settings.fps30) {
      acc30 += dt;
      if (acc30 < 1 / 30 - 0.002) doRender = false; else acc30 = Math.max(0, acc30 - 1 / 30);
    }
    gfx.ui.throttle = true;
    gfx.ui.hold = !doRender;             // (a frame the 30 fps lock does not render uploads no UI either: the layer must not spend its one redraw there, or the menus and the HUD freeze)
    gfx.clearHud();
    scene.update?.(dt, clock.t);
    if (doRender) gfx.render(scene.scene, scene.camera, scene.overlay);
  };
  requestAnimationFrame(frame);

  window.__gv = {
    gfx, scene,
    hd: { settings: HD, stats: HD_STATS },              // (the HD textures: their settings, how many have been painted and how long it took: see engine/textures/hd/index.js)
    snapshot() {
      const f = gfx.readInternal();
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < f.data.length; i += chunk) bin += String.fromCharCode.apply(null, f.data.subarray(i, i + chunk));
      return { w: f.w, h: f.h, b64: btoa(bin) };
    },
  };
  if (!scene.deferReady) window.__ready = true;
}

// The graphics device can be taken away while the game runs (a phone that puts the tab to sleep, a driver that restarts). three asks for it back and uploads everything anew; until then the game waits, and if
// it does not come back the player is told, instead of a frozen picture over a game that goes on without him.
let lost = false;
function watchContext() {
  let timer = 0, close = null;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    try { scene?.onContextLost?.(); } catch (err) { console.error(err); }
    clearTimeout(timer);
    timer = setTimeout(() => { close = fatal('THE PICTURE WAS LOST', 'The graphics device stopped answering. The game is paused and waits for it.\n\nIf it does not come back, reload the page: the realms you restored are saved.'); }, 1500);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer);
    close?.(); close = null;
    lost = false;
  });
}

if (gfx) {
  watchContext();
  window.addEventListener('resize', () => gfx.resize());
  boot().catch((e) => {
    console.error(e);
    window.__error = String((e && e.stack) || e);
    fatal('GLOAMING VALE HIT A SNAG WHILE LOADING', `${explain(e)}\n\nReloading the page usually fixes it.`);
  });
}
