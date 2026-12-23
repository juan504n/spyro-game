// A visible message instead of a silent black page (no WebGL2, a crash while a world is built, the graphics device lost): white on black over everything, with a button that loads the page again.
// (What the hero has done is kept: progress.js saves as he goes.)

export const explain = (e) => String((e && (e.message || e)) || e).slice(0, 300);

/** Returns a function that takes the message away again. */
export function fatal(headline, detail, { reload = true } = {}) {
  try {
    let d = document.getElementById('fatal');
    if (!d) {
      d = document.createElement('div');
      d.id = 'fatal';
      d.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:24px;padding:24px;box-sizing:border-box;text-align:center;background:#000;color:#c8bce8;font:16px/1.6 monospace;z-index:20;white-space:pre-wrap;overflow:auto;touch-action:auto';
      document.body.appendChild(d);
    }
    d.textContent = `${headline}\n\n${detail}`;
    if (reload) {
      const b = document.createElement('button');
      b.textContent = 'RELOAD';
      b.style.cssText = 'font:700 16px/1 monospace;letter-spacing:2px;color:#1a1030;background:#ffc03c;border:0;border-radius:22px;min-height:44px;padding:0 28px;cursor:pointer';
      b.onclick = () => location.reload();
      d.appendChild(b);
    }
    // (the game's own listeners on the window must not take the press)
    for (const t of ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown']) d.addEventListener(t, (ev) => ev.stopPropagation());
    return () => d.remove();
  } catch (e) { /* nothing more we can do */ }
  return () => {};
}
