// Unified pointer + keyboard input. Pointer events cover mouse, touch and pen, and each
// finger gets its own pointerId so multi-touch launches work independently.
export function bindInput(app) {
  const active = new Map(); // pointerId -> last launch position/time

  const isUi = (target) => !!(target && target.closest && target.closest('button, a, input'));

  window.addEventListener('pointerdown', (e) => {
    if (isUi(e.target) || !app.started) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    active.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    app.userLaunch(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    const s = active.get(e.pointerId);
    if (!s) return;
    const now = performance.now();
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    // Drag-launch: requires both enough distance and a small time gap so a swipe paints a trail.
    if (dx * dx + dy * dy > 48 * 48 && now - s.t > 110) {
      s.x = e.clientX;
      s.y = e.clientY;
      s.t = now;
      app.userLaunch(e.clientX, e.clientY);
    }
  });

  const end = (e) => active.delete(e.pointerId);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  window.addEventListener('blur', () => active.clear());

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space') return;
    const focused = document.activeElement;
    // Let native Space activation work on focused controls (♪ / ✦ / photo / ↻ buttons, links).
    if (focused && focused.closest && focused.closest('button, a, input, select, textarea')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!app.started) {
      app.start();
      return;
    }
    const w = app.stage.w;
    const h = app.stage.h;
    app.userLaunch(w * (0.25 + Math.random() * 0.5), h * (0.18 + Math.random() * 0.32));
  });
}
