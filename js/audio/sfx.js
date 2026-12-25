// Procedural sound effects: rocket whoosh, explosion (noise body + sub thump + crackle
// pops) and a rising combo chime. Every call is a no-op until audio is unlocked.
function ready(audio) {
  return !!(audio.ctx && audio.ctx.state === 'running' && audio.sfxOn && audio.sfxBus);
}

function burst(audio, t, { gain, freq, q = 2.5, decay = 0.045, type = 'bandpass' }) {
  const { ctx, noise, sfxBus } = audio;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(Math.max(0.0002, gain), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfxBus);
  src.start(t, Math.random() * 1.6);
  src.stop(t + decay + 0.02);
}

export function playLaunch(audio, pitch = 1) {
  if (!ready(audio)) return;
  const { ctx, noise, sfxBus } = audio;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(360 * pitch, t);
  bp.frequency.exponentialRampToValueAtTime(2000 * pitch, t + 0.55);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.13, t + 0.09);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
  src.connect(bp);
  bp.connect(g);
  g.connect(sfxBus);
  src.start(t, Math.random() * 1.4);
  src.stop(t + 0.7);
}

export function playExplosion(audio, { size = 1, type = 'peony' } = {}) {
  if (!ready(audio)) return;
  const { ctx, noise, sfxBus } = audio;
  const t = ctx.currentTime + 0.01;
  const s = Math.min(1.25, Math.max(0.5, size));

  // Noise body: bright crack sweeping down to a low rumble.
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(2400 * (0.8 + Math.random() * 0.5), t);
  lp.frequency.exponentialRampToValueAtTime(160, t + 0.55);
  const g = ctx.createGain();
  const peak = Math.min(0.9, 0.42 + 0.3 * s);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
  src.connect(lp);
  lp.connect(g);
  g.connect(sfxBus);
  src.start(t, Math.random() * 1.2);
  src.stop(t + 0.9);

  // Sub thump.
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(130, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.3);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.42 * s, t + 0.012);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  osc.connect(og);
  og.connect(sfxBus);
  osc.start(t);
  osc.stop(t + 0.45);

  // Sparkle / crackle tail.
  if (type === 'crackle' || type === 'willow' || Math.random() < 0.35) {
    const n = type === 'crackle' ? 14 : 8;
    for (let i = 0; i < n; i++) {
      burst(audio, t + 0.12 + Math.random() * 0.65, {
        gain: 0.05 + Math.random() * 0.06,
        freq: 2200 + Math.random() * 3500,
        q: 2.5,
        decay: 0.045,
      });
    }
  }
}

// Short rising arpeggio (C major) for the 10,000-point greeting banner.
export function playGreeting(audio) {
  if (!ready(audio)) return;
  const { ctx, sfxBus } = audio;
  const t0 = ctx.currentTime + 0.02;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  for (let i = 0; i < notes.length; i++) {
    const last = i === notes.length - 1;
    const at = t0 + i * 0.11;
    const f = notes[i];
    const hold = last ? 1.1 : 0.5;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.13, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + hold);
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(sfxBus);
    o.start(at);
    o2.start(at);
    o.stop(at + hold + 0.05);
    o2.stop(at + hold + 0.05);
  }
}

export function playCombo(audio, combo) {
  if (!ready(audio)) return;
  const { ctx, sfxBus } = audio;
  const t = ctx.currentTime;
  // Pitch climbs a semitone per combo step. Combo itself is uncapped, but pitch stops
  // rising after combo 15 (12 semitones = 2 octaves) to stay in a comfortable range.
  const base = 660 * Math.pow(2, Math.min(combo - 3, 12) / 12);
  const notes = [base, base * 1.5];
  for (let i = 0; i < notes.length; i++) {
    const at = t + i * 0.07;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(notes[i], at);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.11, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    o.connect(g);
    g.connect(sfxBus);
    o.start(at);
    o.stop(at + 0.25);
  }
}
