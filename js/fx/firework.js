import { TAU, rand, pick, clamp, easeOutCubic, hslToRgb } from '../core/math.js';
import { Pool } from '../core/pool.js';
import { CONFIG } from '../config.js';
import {
  createParticle,
  spawnParticle,
  updateParticles,
  drawParticles,
  KIND_SPARK,
  KIND_TWINKLE,
  KIND_FLASH,
  KIND_EMBER,
} from './particle.js';

const GOLD = { hue: 45, sat: 95, light: 80 };

export class Fireworks {
  constructor(quality, w, h) {
    this.pool = new Pool(createParticle);
    this.rockets = [];
    this.quality = quality;
    this.w = w;
    this.h = h;
    this._rocketRgb = hslToRgb(48, 95, 82);
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
  }

  setQuality(q) {
    this.quality = q;
  }

  get activeCount() {
    return this.pool.active.length;
  }

  clear() {
    this.pool.clear();
    this.rockets.length = 0;
  }

  // Launches a rocket from behind the treeline toward (x, y), then explodes.
  launch({ x, y, type, color, size = 1, onExplode } = {}) {
    const w = this.w;
    const h = this.h;
    type = type || pick(CONFIG.fireworkTypes);
    color = color || pick(CONFIG.palette);
    const sx = clamp(x + rand(-0.5, 0.5) * w * 0.18, w * 0.04, w * 0.96);
    const sy = h + 8;
    const ty = clamp(y, h * 0.08, h * 0.78);
    const dist = Math.hypot(x - sx, ty - sy);
    const dur = clamp(0.55 + dist / (h * 1.5), 0.5, 1.25);
    this.rockets.push({
      sx, sy, tx: x, ty,
      px: sx, py: sy,
      t: 0, dur,
      sway: rand(-44, 44),
      type, color, size,
      onExplode,
      emitAcc: 0,
    });
  }

  update(dt) {
    const q = this.quality;
    const limit = q.maxParticles;

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt / r.dur;
      if (r.t >= 1) {
        this.rockets.splice(i, 1);
        this._explode(r.tx, r.ty, r.type, r.color, r.size);
        if (r.onExplode) r.onExplode(r);
        continue;
      }
      const e = easeOutCubic(r.t);
      const px = r.sx + (r.tx - r.sx) * r.t + Math.sin(r.t * Math.PI) * r.sway;
      const py = r.sy + (r.ty - r.sy) * e;
      r.px = px;
      r.py = py;

      r.emitAcc += dt * 60 * q.rocketTrail;
      while (r.emitAcc >= 1) {
        r.emitAcc -= 1;
        spawnParticle(this.pool, limit, {
          x: px + rand(-1.5, 1.5),
          y: py + rand(-2, 5),
          vx: rand(-14, 14),
          vy: rand(20, 75),
          gravity: 130,
          drag: 0.94,
          life: rand(0.25, 0.55),
          size: rand(1, 2.2),
          alpha: 0.9,
          kind: KIND_EMBER,
          color: { hue: rand(35, 50), sat: 95, light: rand(62, 80) },
        });
      }
    }

    updateParticles(this.pool, dt);
  }

  _explode(x, y, type, color, size) {
    const q = this.quality;
    const limit = q.maxParticles;
    const R = Math.min(this.w, this.h) * 0.17 * size;

    const spread = () => ({
      hue: color.hue + rand(-14, 14),
      sat: clamp(color.sat + rand(-8, 4), 40, 100),
      light: clamp(color.light + rand(-10, 12), 48, 92),
    });

    // Flash first, so it is drawn under the sparks.
    spawnParticle(this.pool, limit, {
      x, y,
      life: 0.22,
      size: R * 1.4,
      alpha: 0.38,
      kind: KIND_FLASH,
      drag: 1,
      color,
    });

    if (type === 'ring') {
      const n = Math.round(64 * size);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.025, 0.025);
        const sp = R * 1.95 * rand(0.94, 1.04);
        spawnParticle(this.pool, limit, {
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp * 0.82,
          gravity: 55,
          drag: 0.962,
          life: rand(1.0, 1.5),
          size: rand(1.5, 2.6),
          color: i % 6 === 0 ? GOLD : spread(),
        });
      }
      const m = Math.round(26 * size);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * TAU;
        const sp = R * 0.95 * rand(0.92, 1.05);
        spawnParticle(this.pool, limit, {
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp * 0.82,
          gravity: 55,
          drag: 0.962,
          life: rand(0.8, 1.2),
          size: rand(1.3, 2.2),
          color: { hue: 205, sat: 55, light: 90 },
        });
      }
    } else if (type === 'heart') {
      const n = Math.round(72 * size);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        const k = (R * 1.95 * rand(0.92, 1.04)) / 16;
        spawnParticle(this.pool, limit, {
          x, y,
          vx: hx * k,
          vy: hy * k,
          gravity: 48,
          drag: 0.962,
          life: rand(1.1, 1.6),
          size: rand(1.6, 2.6),
          color: spread(),
        });
      }
    } else if (type === 'willow') {
      const n = Math.round(80 * size);
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        const sp = R * rand(0.9, 1.6);
        spawnParticle(this.pool, limit, {
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp * 0.8 - R * 0.25,
          gravity: 215,
          drag: 0.976,
          life: rand(1.6, 2.6),
          size: rand(1.4, 2.4),
          color: { hue: rand(38, 50), sat: 94, light: rand(62, 80) },
        });
      }
      const m = Math.round(22 * size);
      for (let i = 0; i < m; i++) {
        const a = rand(0, TAU);
        const sp = R * rand(0.3, 0.9);
        spawnParticle(this.pool, limit, {
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          gravity: 90,
          drag: 0.955,
          life: rand(0.8, 1.3),
          size: rand(1.4, 2.2),
          color: spread(),
        });
      }
    } else {
      // peony / crackle
      const crackle = type === 'crackle';
      const n = Math.round(84 * size);
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        const z = rand(-1, 1);
        const ring = Math.sqrt(1 - z * z);
        const sp = R * rand(0.55, 2.1);
        spawnParticle(this.pool, limit, {
          x, y,
          vx: Math.cos(a) * ring * sp,
          vy: Math.sin(a) * ring * sp,
          gravity: 72,
          drag: 0.958,
          life: rand(0.9, 1.6),
          size: rand(1.4, 2.6),
          color: Math.random() < 0.12 ? GOLD : spread(),
          kind: crackle && Math.random() < 0.55 ? KIND_TWINKLE : KIND_SPARK,
          flicker: rand(16, 30),
        });
      }
      if (crackle) {
        const m = Math.round(26 * size);
        for (let i = 0; i < m; i++) {
          const a = rand(0, TAU);
          const sp = R * rand(0.2, 1.4);
          spawnParticle(this.pool, limit, {
            x, y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            gravity: 40,
            drag: 0.965,
            life: rand(1.2, 2.1),
            size: rand(1.2, 2.0),
            color: { hue: rand(40, 55), sat: 95, light: rand(70, 88) },
            kind: KIND_TWINKLE,
            flicker: rand(22, 40),
          });
        }
      }
    }
  }

  draw(ctx, time) {
    drawParticles(ctx, this.pool.active, time, this.quality.glow);

    // Rocket heads.
    const c = this._rocketRgb;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},0.22)`;
      ctx.beginPath();
      ctx.arc(r.px, r.py, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},0.95)`;
      ctx.beginPath();
      ctx.arc(r.px, r.py, 2.6, 0, TAU);
      ctx.fill();
    }
  }
}
