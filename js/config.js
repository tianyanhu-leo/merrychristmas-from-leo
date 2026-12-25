// Global configuration: storage keys, quality tiers, palette, firework types.
export const CONFIG = {
  storageKey: 'xmas-fireworks:v1',
  bpm: 138,

  // Quality tiers. The app starts at "high" or "medium" and auto-degrades on low FPS.
  quality: {
    high: { maxParticles: 4200, trailFade: 0.17, glow: true, snow: 150, rocketTrail: 2, autoDelay: [0.7, 1.6] },
    medium: { maxParticles: 2400, trailFade: 0.21, glow: false, snow: 80, rocketTrail: 1, autoDelay: [0.9, 1.9] },
    low: { maxParticles: 1100, trailFade: 0.27, glow: false, snow: 36, rocketTrail: 1, autoDelay: [1.2, 2.4] },
  },

  // Christmas palette: [hue, saturation %, lightness %]
  palette: [
    { hue: 352, sat: 92, light: 62 }, // santa red
    { hue: 42, sat: 96, light: 62 }, // gold
    { hue: 142, sat: 72, light: 56 }, // pine green
    { hue: 205, sat: 60, light: 90 }, // snow white
    { hue: 322, sat: 85, light: 68 }, // candy pink
    { hue: 190, sat: 90, light: 68 }, // ice blue
  ],

  fireworkTypes: ['peony', 'peony', 'ring', 'willow', 'heart', 'crackle'],

  // Happy New Year mode (HUD photo button):
  // - firework explosions play this clip instead of the synthesised boom / whoosh
  // - every firework (player or ambient) is rate-limited to one per `cooldown` seconds
  happy: {
    audio: 'assets/happy-new-year.m4a',
    cooldown: 0.5,
    volume: 0.95,
  },

  // Particle budget multiplier when the user prefers reduced motion.
  reducedMotionFactor: 0.5,
};
