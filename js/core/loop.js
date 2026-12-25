// requestAnimationFrame loop with a clamped delta time and clean stop/start.
// stop() + start() resets the clock so resuming from a hidden tab never produces a huge dt.
export class Loop {
  constructor(callback) {
    this.cb = callback;
    this.raf = 0;
    this.running = false;
    this.last = 0;
    this._frame = this._frame.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this._frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  _frame(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._frame);
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    this.cb(dt, now / 1000);
  }
}
