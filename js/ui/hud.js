// DOM layer: score/combo readout, hint, start overlay and the three HUD buttons.
import { formatCombo, formatScore } from './format.js';

export class Hud {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.scoreEl = $('score');
    this.comboEl = $('combo');
    this.hint = $('hint');
    this.greeting = $('greeting');
    this.startScreen = $('start-screen');
    this.btnStart = $('btn-start');
    this.btnHappy = $('btn-happy');
    this.btnMusic = $('btn-music');
    this.btnSfx = $('btn-sfx');
    this.btnReplay = $('btn-replay');
    this._lastScore = -1;
  }

  setScore(score, combo = 1) {
    if (score !== this._lastScore) {
      this._lastScore = score;
      this.scoreEl.textContent = formatScore(score);
    }
    if (combo >= 2) {
      this.comboEl.hidden = false;
      this.comboEl.textContent = `×${formatCombo(combo)}`;
    } else {
      this.comboEl.hidden = true;
    }
  }

  setToggle(btn, on) {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  hideStart() {
    this.startScreen.classList.add('is-hidden');
    this.startScreen.setAttribute('aria-hidden', 'true');
    this.btnStart.blur();
  }

  hideHint() {
    this.hint.classList.add('is-hidden');
  }

  showHint() {
    this.hint.classList.remove('is-hidden');
  }

  // Festive banner shown once per run when the score first reaches 10,000.
  showGreeting(holdMs = 4200) {
    const el = this.greeting;
    clearTimeout(this._greetTimer);
    clearTimeout(this._greetHideTimer);
    el.hidden = false;
    el.classList.remove('is-show');
    void el.offsetWidth; // restart the entrance animation
    el.classList.add('is-show');
    this._greetTimer = setTimeout(() => {
      el.classList.remove('is-show');
      this._greetHideTimer = setTimeout(() => {
        el.hidden = true;
      }, 600);
    }, holdMs);
  }

  hideGreeting() {
    clearTimeout(this._greetTimer);
    clearTimeout(this._greetHideTimer);
    this.greeting.classList.remove('is-show');
    this.greeting.hidden = true;
  }

  // Clicking anywhere on the overlay (button included) starts the show.
  onStart(cb) {
    this.startScreen.addEventListener('click', cb);
  }

  // Pointer clicks must not leave focus on a HUD button, otherwise pressing Space to fire a
  // firework would re-activate that button. Keyboard activation (detail === 0) keeps focus.
  _bindClick(btn, cb) {
    btn.addEventListener('click', (e) => {
      if (e.detail > 0) btn.blur();
      cb(e);
    });
  }

  onReplay(cb) {
    this._bindClick(this.btnReplay, cb);
  }

  onToggleMusic(cb) {
    this._bindClick(this.btnMusic, cb);
  }

  onToggleHappy(cb) {
    this._bindClick(this.btnHappy, cb);
  }

  onToggleSfx(cb) {
    this._bindClick(this.btnSfx, cb);
  }
}
