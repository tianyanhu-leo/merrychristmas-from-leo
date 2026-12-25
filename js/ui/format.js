// Number formatting for the HUD.
// - Combo is uncapped; from 100 upward it switches to scientific notation (1.00×10²).
// - Score stays plain (with thousands separators) until 1,000,000, then switches too.

const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

export const COMBO_SCI_FROM = 100;
export const SCORE_SCI_FROM = 1e6;

// 100 -> "1.00×10²", 1234 -> "1.23×10³"
export function toScientific(n) {
  const [mant, expStr] = n.toExponential(2).split('e');
  const exp = Number(expStr);
  const sup = String(Math.abs(exp))
    .split('')
    .map((d) => SUP[Number(d)])
    .join('');
  return `${mant}×10${exp < 0 ? '⁻' : ''}${sup}`;
}

export function formatCombo(combo) {
  return combo >= COMBO_SCI_FROM ? toScientific(combo) : String(combo);
}

export function formatScore(score) {
  return score >= SCORE_SCI_FROM ? toScientific(score) : score.toLocaleString('en-US');
}
