import { TAU, hslToRgb } from '../core/math.js';

// Particle kinds
export const KIND_SPARK = 0; // normal glowing spark
export const KIND_TWINKLE = 1; // spark that flickers (crackle)
export const KIND_FLASH = 2; // one-shot radial flash at explosion point
export const KIND_EMBER = 3; // small rocket-trail ember

export function createParticle() {
  return {
    x: 0, y: 0, vx: 0, vy: 0,
    gravity: 0, drag: 0.96,
    life: 1, maxLife: 1,
    size: 2, r: 255, g: 255, b: 255,
    kind: KIND_SPARK, flicker: 0, seed: 0, alpha: 1,
  };
}

// Spawns a particle from pooled storage, honouring the global particle budget.
// Returns null when the budget is exhausted.
export function spawnParticle(pool, limit, o) {
  if (pool.active.length >= limit) return null;
  const p = pool.acquire();
  p.x = o.x;
  p.y = o.y;
  p.vx = o.vx || 0;
  p.vy = o.vy || 0;
  p.gravity = o.gravity || 0;
  p.drag = o.drag === undefined ? 0.96 : o.drag;
  p.life = o.life || 1;
  p.maxLife = p.life;
  p.size = o.size || 2;
  p.alpha = o.alpha === undefined ? 1 : o.alpha;
  p.kind = o.kind || 0;
  p.flicker = o.flicker || 0;
  p.seed = o.seed === undefined ? Math.random() * TAU : o.seed;
  const c = o.color || { hue: 45, sat: 90, light: 65 };
  const rgb = hslToRgb(c.hue, c.sat, c.light);
  p.r = rgb.r;
  p.g = rgb.g;
  p.b = rgb.b;
  return p;
}

export function updateParticles(pool, dt) {
  const a = pool.active;
  for (let i = a.length - 1; i >= 0; i--) {
    const p = a[i];
    p.life -= dt;
    if (p.life <= 0) {
      pool.releaseAt(i);
      continue;
    }
    // Per-frame drag expressed per-second so behaviour is frame-rate independent.
    if (p.drag !== 1) p.vx *= Math.pow(p.drag, dt * 60);
    if (p.drag !== 1) p.vy *= Math.pow(p.drag, dt * 60);
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

// Additive rendering. `glow` adds a cheap halo disc instead of shadowBlur.
export function drawParticles(ctx, active, time, glow) {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < active.length; i++) {
    const p = active[i];
    const k = p.life / p.maxLife; // 1 -> 0

    if (p.kind === KIND_FLASH) {
      const r = p.size * (1.35 - 0.35 * k);
      const a = p.alpha * k;
      if (a <= 0.01 || r <= 0.5) continue;
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grad.addColorStop(0, `rgba(${p.r},${p.g},${p.b},${a})`);
      grad.addColorStop(0.35, `rgba(${p.r},${p.g},${p.b},${a * 0.35})`);
      grad.addColorStop(1, `rgba(${p.r},${p.g},${p.b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
      continue;
    }

    let a = p.alpha * Math.pow(k, 0.8);
    if (p.kind === KIND_TWINKLE) {
      a *= 0.55 + 0.45 * Math.sin(time * p.flicker + p.seed);
    }
    if (a <= 0.012) continue;

    const r = p.kind === KIND_EMBER ? p.size * (0.3 + 0.7 * k) : p.size * (0.45 + 0.55 * k);
    if (r <= 0.1) continue;

    if (glow && r > 0.8) {
      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${a * 0.16})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 3, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${a})`;
    if (r < 1.15) {
      // Tiny sparks: square blits are much cheaper than arcs.
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
    }
  }
}
