// Canvas stage: keeps a CSS-pixel coordinate system while backing the canvas at device
// resolution (capped by maxDpr to protect low-end GPUs).
export class Stage {
  constructor(canvas, maxDpr = 2) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.maxDpr = maxDpr;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    if (w === this.w && h === this.h && dpr === this.dpr) return false;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }
}
