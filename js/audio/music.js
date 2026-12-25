import { CONFIG } from '../config.js';

const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

function freq(name) {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  const midi = SEMI[m[1]] + (Number(m[2]) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Jingle Bells — traditional English melody, public domain. [note, beats]
// 8 bars x 4 beats = 32 beats per loop.
const MELODY = [
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['G4', 1], ['C4', 1.5], ['D4', 0.5], ['E4', 4],
  ['F4', 1], ['F4', 1], ['F4', 1.5], ['F4', 0.5], ['F4', 1], ['E4', 1], ['E4', 1], ['E4', 0.5], ['E4', 0.5],
  ['E4', 1], ['D4', 1], ['D4', 1], ['E4', 1], ['D4', 2], ['G4', 2],
];

// One chord per bar: bass root + pad triad.
const CHORDS = [
  { root: 'C3', tones: ['C4', 'E4', 'G4'] },
  { root: 'C3', tones: ['C4', 'E4', 'G4'] },
  { root: 'C3', tones: ['C4', 'E4', 'G4'] },
  { root: 'C3', tones: ['C4', 'E4', 'G4'] },
  { root: 'F2', tones: ['F3', 'A3', 'C4'] },
  { root: 'C3', tones: ['C4', 'E4', 'G4'] },
  { root: 'G2', tones: ['G3', 'B3', 'D4'] },
  { root: 'C3', tones: ['C4', 'E4', 'G4'] },
];

// Lookahead step sequencer: a 60ms interval schedules everything falling inside the next
// 250ms, which keeps timing sample-accurate even when timers are throttled.
export class Music {
  constructor(audio) {
    this.audio = audio;
    this.playing = false;
    this.timer = null;
    this.spb = 60 / CONFIG.bpm;
    this.nextTime = 0;
    this.idx = 0;
    this.halfBeats = 0; // global position on the half-beat grid
  }

  start() {
    const a = this.audio;
    if (this.playing || !a.ctx || a.ctx.state !== 'running') return;
    this.playing = true;
    this.idx = 0;
    this.halfBeats = 0;
    this.nextTime = a.ctx.currentTime + 0.12;
    this.timer = setInterval(() => this._tick(), 60);
  }

  stop() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  _tick() {
    const a = this.audio;
    const ctx = a.ctx;
    if (!ctx || !this.playing || ctx.state !== 'running') return;

    // If the timer was throttled (background tab), skip ahead instead of bursting notes.
    if (this.nextTime < ctx.currentTime - 0.3) this.nextTime = ctx.currentTime + 0.05;

    while (this.nextTime < ctx.currentTime + 0.25) {
      const [note, beats] = MELODY[this.idx];
      const t0 = this.nextTime;
      const dur = beats * this.spb;
      if (note) this._melody(freq(note), t0, dur);

      const hb = Math.round(beats * 2);
      for (let k = 0; k < hb; k++) {
        const t = t0 + k * 0.5 * this.spb;
        const pos = (this.halfBeats + k) % 64; // 8 bars * 8 half-beats
        const chord = CHORDS[Math.floor(pos / 8)];
        if (pos % 8 === 0) this._pad(chord, t, 4 * this.spb);
        if (pos % 2 === 0) this._bass(freq(chord.root), t, this.spb);
        this._bell(t, pos % 2 === 0 ? 0.05 : 0.028);
      }
      this.halfBeats = (this.halfBeats + hb) % 64;
      this.nextTime += dur;
      this.idx = (this.idx + 1) % MELODY.length;
    }
  }

  _melody(f, t, dur) {
    const ctx = this.audio.ctx;
    const out = this.audio.musicBus;
    const g = ctx.createGain();
    const peak = 0.15;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.018);
    g.gain.setValueAtTime(peak, t + Math.max(0.03, dur * 0.6));
    g.gain.linearRampToValueAtTime(0.0001, t + dur * 0.98);
    g.connect(out);

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.3;
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  _bass(f, t, dur) {
    const ctx = this.audio.ctx;
    const end = Math.min(dur * 0.9, 0.4);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + end);
    o.connect(g);
    g.connect(this.audio.musicBus);
    o.start(t);
    o.stop(t + end + 0.02);
  }

  _pad(chord, t, dur) {
    const ctx = this.audio.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.35);
    g.gain.setValueAtTime(0.04, t + dur - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur - 0.05);
    g.connect(this.audio.musicBus);
    for (const n of chord.tones) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq(n);
      o.connect(g);
      o.start(t);
      o.stop(t + dur);
    }
  }

  _bell(t, peak) {
    const a = this.audio;
    const ctx = a.ctx;
    const src = ctx.createBufferSource();
    src.buffer = a.noise;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    src.connect(hp);
    hp.connect(g);
    g.connect(a.musicBus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + 0.08);
  }
}
