import { TAU, rand } from '../core/math.js';

// Background layer: twinkling stars + drifting snow, drawn on its own canvas below the
// fireworks so the additive trail fade on the fx canvas never touches it.
export class Snow {
  constructor(canvas, maxDpr = 1.5) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.maxDpr = maxDpr;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.flakes = [];
    this.stars = [];
    this.target = 100;
    this.time = 0;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._initStars();
    this._syncFlakes();
  }

  setCount(n) {
    this.target = n;
    this._syncFlakes();
  }

  _syncFlakes() {
    while (this.flakes.length < this.target) this.flakes.push(this._flake());
    if (this.flakes.length > this.target) this.flakes.length = this.target;
  }

  _flake() {
    const z = rand(0.35, 1);
    return {
      x: rand(0, this.w),
      y: rand(0, this.h),
      r: 0.7 + z * 2.1,
      speed: 14 + z * 46,
      drift: rand(8, 26) * z,
      phase: rand(0, TAU),
      sway: rand(0.4, 1.1),
      alpha: 0.32 + z * 0.5,
    };
  }

  _initStars() {
    const count = Math.min(90, Math.round((this.w * this.h) / 16000));
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: rand(0, this.w),
        y: rand(0, this.h * 0.72),
        r: rand(0.4, 1.3),
        phase: rand(0, TAU),
        speed: rand(0.4, 1.4),
        alpha: rand(0.25, 0.8),
      });
    }
  }

  update(dt) {
    this.time += dt;
    const w = this.w;
    const h = this.h;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      f.y += f.speed * dt;
      f.x += (Math.sin(this.time * f.sway + f.phase) * f.drift + f.drift * 0.35) * dt;
      if (f.y > h + 6) {
        f.y = -6;
        f.x = rand(0, w);
      }
      if (f.x > w + 6) f.x = -6;
      else if (f.x < -6) f.x = w + 6;
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const a = s.alpha * (0.55 + 0.45 * Math.sin(this.time * s.speed + s.phase));
      ctx.fillStyle = `rgba(255,244,220,${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }

    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      ctx.fillStyle = `rgba(255,255,255,${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.fill();
    }
  }
}
