import { rand } from '../core/math.js';

// Ambient show director: keeps the sky alive when the player is idle and fires a short
// finale volley every ~30s. Auto bursts never award score.
export class Show {
  constructor(app) {
    this.app = app;
    this.timer = 1.2;
    this.idle = 0;
    this.finaleTimer = 26;
    this.volley = 0;
    this.volleyTimer = 0;
  }

  notifyUserLaunch() {
    this.idle = 0;
  }

  update(dt) {
    const app = this.app;
    if (!app.started) return;
    this.idle += dt;
    this.finaleTimer -= dt;
    this.volleyTimer -= dt;

    const slow = app.reducedMotion ? 1.7 : 1;
    const [lo, hi] = app.quality.autoDelay;

    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.idle > 1.8) {
        // When the cooldown blocks the launch (Happy New Year mode), retry shortly instead
        // of dropping the burst.
        if (this._launchAuto(false)) this.timer = rand(lo, hi) * slow * 1.15;
        else this.timer = 0.08;
      } else {
        // Player is active: poll quickly, stay quiet.
        this.timer = rand(0.25, 0.6);
      }
    }

    if (this.finaleTimer <= 0) {
      this.finaleTimer = rand(24, 38) * slow;
      this.volley = app.reducedMotion ? 3 : 6;
      this.volleyTimer = 0;
    }
    if (this.volley > 0 && this.volleyTimer <= 0) {
      if (this._launchAuto(true)) {
        this.volley--;
        this.volleyTimer = rand(0.14, 0.26);
      } else {
        this.volleyTimer = 0.06;
      }
    }
  }

  _launchAuto(finale) {
    const app = this.app;
    const w = app.stage.w;
    const h = app.stage.h;
    return app.launch({
      x: rand(w * 0.12, w * 0.88),
      y: rand(h * 0.14, h * 0.5),
      user: false,
      size: finale ? rand(1.0, 1.25) : rand(0.8, 1.15),
    });
  }
}
