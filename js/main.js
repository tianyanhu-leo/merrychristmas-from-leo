import { CONFIG } from './config.js';
import { Stage } from './core/canvas.js';
import { Loop } from './core/loop.js';
import { Snow } from './fx/snow.js';
import { Fireworks } from './fx/firework.js';
import { Show } from './fx/show.js';
import { AudioEngine } from './audio/audioEngine.js';
import { Music } from './audio/music.js';
import { playLaunch, playExplosion, playCombo, playGreeting } from './audio/sfx.js';
import { bindInput } from './input/pointer.js';
import { Hud } from './ui/hud.js';
import { pick, rand } from './core/math.js';

const QUALITY_ORDER = ['high', 'medium', 'low'];
const COMBO_WINDOW = 1.5; // seconds between launches to keep a combo alive
// Combo is intentionally uncapped; the HUD switches to scientific notation from 100 up
// (see js/ui/format.js).
const GREETING_SCORE = 10000; // first time the score reaches this in a run -> "Merry Christmas" banner

class App {
  constructor() {
    this.stage = new Stage(document.getElementById('fx-canvas'), 2);
    this.snow = new Snow(document.getElementById('snow-canvas'), 1.5);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.started = false;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.greetingShown = false;
    this.happyMode = false; // Happy New Year mode: clip SFX + 0.5s firework cooldown
    this._lastLaunchAt = -Infinity; // performance.now() of the last firework, in ms

    this.initialQuality = this._initialQuality();
    this.qualityName = this.initialQuality;
    this.quality = CONFIG.quality[this.qualityName];

    this.fw = new Fireworks(this.quality, window.innerWidth, window.innerHeight);
    this.show = new Show(this);
    this.audio = new AudioEngine();
    this.music = new Music(this.audio);
    this.hud = new Hud();

    const settings = this._loadSettings();
    this.audio.musicOn = settings.music;
    this.audio.sfxOn = settings.sfx;
    this.happyMode = settings.happy;
    this.hud.setToggle(this.hud.btnMusic, settings.music);
    this.hud.setToggle(this.hud.btnSfx, settings.sfx);
    this.hud.setToggle(this.hud.btnHappy, settings.happy);

    this._perf = { frames: 0, t0: 0, low: 0, good: 0 };
    this.loop = new Loop((dt, t) => this._frame(dt, t));

    this._bind();
    this._resize();
    document.body.dataset.quality = this.qualityName;
    this.loop.start();
  }

  // ---------- setup ----------

  _initialQuality() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    if (coarse && (small || cores <= 4)) return 'medium';
    if (coarse || cores <= 2) return 'medium';
    return 'high';
  }

  _loadSettings() {
    const fallback = { music: true, sfx: true, happy: false };
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (!raw) return fallback;
      const data = JSON.parse(raw);
      return {
        music: data.music !== false,
        sfx: data.sfx !== false,
        happy: data.happy === true,
      };
    } catch (err) {
      return fallback;
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(
        CONFIG.storageKey,
        JSON.stringify({ music: this.audio.musicOn, sfx: this.audio.sfxOn, happy: this.happyMode })
      );
    } catch (err) {
      // Private mode / storage disabled: preferences simply won't persist.
    }
  }

  _bind() {
    let resizeRaf = 0;
    const onResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        this._resize();
      });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));

    this.hud.onStart(() => this.start());
    this.hud.onReplay(() => this.replay());
    this.hud.onToggleMusic(() => this.toggleMusic());
    this.hud.onToggleSfx(() => this.toggleSfx());
    this.hud.onToggleHappy(() => this.toggleHappy());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.loop.stop();
        this.audio.suspend();
      } else {
        this.loop.start();
        this.audio.resume();
      }
    });

    bindInput(this);
  }

  _resize() {
    this.stage.resize();
    this.snow.resize();
    this.snow.setCount(this.quality.snow);
    this.fw.resize(window.innerWidth, window.innerHeight);
  }

  // ---------- lifecycle ----------

  async start() {
    if (this.started) return;
    this.started = true;
    document.body.classList.add('is-started');
    this.hud.hideStart();

    try {
      await this.audio.unlock();
    } catch (err) {
      // Audio is optional; visuals still run.
    }
    this.audio.setMusic(this.audio.musicOn);
    this.audio.setSfx(this.audio.sfxOn);
    if (this.audio.musicOn) this.music.start();
    // Decode the Happy New Year clip in the background; failures fall back gracefully.
    this.audio.loadClip('happy', CONFIG.happy.audio);

    this.show.idle = 1.1;

    // Opening salvo so the first second is never empty.
    const w = this.stage.w;
    const h = this.stage.h;
    const opening = [
      { x: w * 0.28, y: h * 0.26, type: 'peony', color: CONFIG.palette[0], size: 1.15, delay: 80 },
      { x: w * 0.5, y: h * 0.2, type: 'crackle', color: CONFIG.palette[1], size: 1.25, delay: 360 },
      { x: w * 0.72, y: h * 0.27, type: 'ring', color: CONFIG.palette[2], size: 1.1, delay: 640 },
    ];
    for (const o of opening) {
      setTimeout(() => {
        if (this.started) this.launch(o);
      }, o.delay);
    }
  }

  replay() {
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.greetingShown = false;
    this.fw.clear();
    this.show.idle = 0;
    this.show.volley = 0;
    this.hud.setScore(0, 1);
    this.hud.hideGreeting();
    this.hud.showHint();
  }

  toggleMusic() {
    const on = !this.audio.musicOn;
    this.audio.musicOn = on;
    this.audio.setMusic(on);
    if (on) this.music.start();
    else this.music.stop();
    this.hud.setToggle(this.hud.btnMusic, on);
    this._saveSettings();
  }

  toggleSfx() {
    const on = !this.audio.sfxOn;
    this.audio.sfxOn = on;
    this.audio.setSfx(on);
    this.hud.setToggle(this.hud.btnSfx, on);
    this._saveSettings();
  }

  // Happy New Year mode: explosions play assets/happy-new-year.m4a instead of the synth
  // boom, the rocket whoosh is muted, and every firework shares a 0.5s cooldown.
  toggleHappy() {
    this.happyMode = !this.happyMode;
    this.hud.setToggle(this.hud.btnHappy, this.happyMode);
    if (this.happyMode) {
      this.audio.loadClip('happy', CONFIG.happy.audio);
      // A queued volley would just be spread out by the cooldown; drop it.
      this.show.volley = 0;
    }
    this._saveSettings();
  }

  // Gate for every firework (player clicks, keyboard, ambient show, volleys).
  canLaunch() {
    if (!this.happyMode) return true;
    return (performance.now() - this._lastLaunchAt) / 1000 >= CONFIG.happy.cooldown;
  }

  // ---------- launching ----------

  // Player-initiated launch: drives combo + score.
  userLaunch(x, y) {
    if (!this.started) return;
    // Inside the Happy New Year cooldown: ignore completely (no score, no combo change).
    if (!this.canLaunch()) return;
    this._ensureAudio();
    if (this.comboTimer > 0) this.combo += 1;
    else this.combo = 1;
    this.comboTimer = COMBO_WINDOW;
    this.score += 10 * this.combo;

    this.hud.setScore(this.score, this.combo);
    this.hud.hideHint();
    this.show.notifyUserLaunch();

    this.launch({ x, y, user: true });
    if (this.combo >= 3) playCombo(this.audio, this.combo);

    // 10,000 points: one-time "Merry Christmas" banner + arpeggio + celebratory volley.
    if (!this.greetingShown && this.score >= GREETING_SCORE) {
      this.greetingShown = true;
      this.hud.showGreeting();
      playGreeting(this.audio);
      this.show.volley = Math.max(this.show.volley, 5);
      this.show.volleyTimer = 0;
    }
  }

  // Recovers audio if the browser refused to unlock on the first gesture (or the music
  // button was pressed while the context was still suspended).
  _ensureAudio() {
    const a = this.audio;
    if (!a.ctx) return;
    const maybeStart = () => {
      if (a.musicOn && !this.music.playing && a.ctx.state === 'running') this.music.start();
    };
    if (a.ctx.state === 'suspended') {
      a.ctx
        .resume()
        .then(maybeStart)
        .catch(() => {});
    } else {
      maybeStart();
    }
  }

  // Low-level launch used by both player input and the ambient show.
  launch({ x, y, type, color, size = 1 } = {}) {
    if (!this.canLaunch()) return false;
    this._lastLaunchAt = performance.now();
    const col = color || pick(CONFIG.palette);
    const kind = type || pick(CONFIG.fireworkTypes);
    const big = size * (this.reducedMotion ? 0.85 : 1);
    this.fw.launch({
      x,
      y,
      type: kind,
      color: col,
      size: big,
      onExplode: (rocket) => {
        if (this.happyMode) this.audio.playClip('happy', CONFIG.happy.volume);
        else playExplosion(this.audio, { size: big, type: rocket.type });
      },
    });
    // In Happy New Year mode the clip is the only firework sound: no rocket whoosh.
    if (!this.happyMode) playLaunch(this.audio, rand(0.85, 1.2));
    return true;
  }

  // ---------- frame ----------

  _frame(dt, time) {
    const perf = this._perf;
    if (!perf.t0) perf.t0 = time;
    perf.frames++;
    const span = time - perf.t0;
    if (span >= 1) {
      const fps = perf.frames / span;
      perf.frames = 0;
      perf.t0 = time;
      this._adapt(fps);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.hud.setScore(this.score, 1);
      }
    }

    if (this.started) this.show.update(dt);
    this.snow.update(dt);
    this.fw.update(dt);

    // --- render ---
    this.snow.draw();

    const ctx = this.stage.ctx;
    const q = this.quality;
    // Fade previous frame by erasing alpha -> additive particles leave soft trails.
    const fade = 1 - Math.pow(1 - q.trailFade, dt * 60);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${fade})`;
    ctx.fillRect(0, 0, this.stage.w, this.stage.h);

    ctx.globalCompositeOperation = 'source-over';
    this.fw.draw(ctx, time);
    ctx.globalCompositeOperation = 'source-over';
  }

  // FPS watchdog: two consecutive slow seconds drop one tier; eight good seconds recover one.
  _adapt(fps) {
    const perf = this._perf;
    if (!this.started) return;
    if (fps < 38) {
      perf.low++;
      perf.good = 0;
    } else if (fps > 52) {
      perf.good++;
      perf.low = 0;
    } else {
      perf.low = 0;
      perf.good = 0;
    }
    const idx = QUALITY_ORDER.indexOf(this.qualityName);
    const initialIdx = QUALITY_ORDER.indexOf(this.initialQuality);
    if (perf.low >= 2 && idx < QUALITY_ORDER.length - 1) {
      this._setQuality(QUALITY_ORDER[idx + 1]);
      perf.low = 0;
    } else if (perf.good >= 8 && idx > initialIdx) {
      this._setQuality(QUALITY_ORDER[idx - 1]);
      perf.good = 0;
    }
  }

  _setQuality(name) {
    this.qualityName = name;
    this.quality = CONFIG.quality[name];
    this.fw.setQuality(this.quality);
    this.snow.setCount(this.quality.snow);
    this.stage.maxDpr = name === 'low' ? 1.25 : 2;
    this.stage.resize();
    document.body.dataset.quality = name;
  }
}

window.__xmasApp = new App();
