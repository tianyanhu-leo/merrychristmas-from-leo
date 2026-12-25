// Owns the AudioContext and three gain stages: master -> compressor -> destination,
// with sfxBus and musicBus as independently mutable children of master.
// All audio is synthesised at runtime; no audio files are loaded.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noise = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.musicLevel = 0.42;
    this.sfxLevel = 1;
    this.clips = {}; // key -> decoded AudioBuffer
    this.clipUrls = {}; // key -> url (for the <audio> fallback)
    this.clipErrors = {}; // key -> error message, if decoding failed
    this.clipPlays = 0; // diagnostics / tests
  }

  // Fetches and decodes an audio clip once. Never rejects: on failure it records the error
  // and playClip() falls back to a plain <audio> element.
  async loadClip(key, url) {
    this.clipUrls[key] = url;
    if (this.clips[key] || !this.ctx) return this.clips[key] || null;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      const buffer = await new Promise((resolve, reject) => {
        this.ctx.decodeAudioData(data, resolve, reject);
      });
      this.clips[key] = buffer;
      return buffer;
    } catch (err) {
      this.clipErrors[key] = String((err && err.message) || err);
      return null;
    }
  }

  // Plays a decoded clip through the SFX bus (so the ✦ toggle and visibility pause apply).
  // Overlapping calls are allowed: each call starts its own voice from the beginning.
  playClip(key, volume = 1) {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return false;
    const buffer = this.clips[key];
    if (buffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.sfxBus);
      src.start();
      this.clipPlays++;
      return true;
    }
    // Fallback for browsers that cannot decode this container/codec via Web Audio.
    const url = this.clipUrls[key];
    if (!url || typeof Audio === 'undefined') return false;
    try {
      const el = new Audio(url);
      el.volume = Math.min(1, volume);
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
      this.clipPlays++;
      return true;
    } catch (err) {
      return false;
    }
  }

  get supported() {
    return !!(window.AudioContext || window.webkitAudioContext);
  }

  // Must be called from inside a user gesture (click / tap / keydown).
  async unlock() {
    if (!this.ctx) this._init();
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (err) {
        // Autoplay policy may still refuse; the app keeps working silently.
      }
    }
    return this.ctx;
  }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.master = master;

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxOn ? this.sfxLevel : 0;
    this.sfxBus.connect(master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? this.musicLevel : 0;
    this.musicBus.connect(master);

    // Shared 2s white-noise buffer for explosions, whooshes and sleigh bells.
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(on ? this.musicLevel : 0, this.ctx.currentTime, 0.05);
    }
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(on ? this.sfxLevel : 0, this.ctx.currentTime, 0.03);
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
}
