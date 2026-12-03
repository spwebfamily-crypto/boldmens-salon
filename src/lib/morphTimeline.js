// The story of the collection band, as numbers: which two shapes the points are between, how far
// along they are, and what the solid chrome B is doing. Progress runs 0..1 over the whole band.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = (t) => t * t * (3 - 2 * t);

// Fractions of the band; they add up to 1.
export const ASSEMBLE = 0.14; // scattered points gather into the first piece
const UNIT = 0.16; // one piece held, then turned into the next (four units: cap → … → B)
const UNITS = 4;
const UNIT_HOLD = 1 / 3; // share of a unit spent holding the piece before the morph starts
const LOGO_HOLD = 0.1; // the B holds while the solid chrome B fades in over the points
const DISSOLVE = 0.12; // the B breaks apart and falls toward the store

const LOGO_START = ASSEMBLE + UNIT * UNITS;
const DISSOLVE_START = LOGO_START + LOGO_HOLD;
const SOLID_IN = LOGO_HOLD * 0.6; // how long the chrome B takes to appear

// Reduced motion: no scrolling story, one still frame of the solid B.
export const STILL_PROGRESS = LOGO_START + LOGO_HOLD * 0.7;

// from / to: indexes of the stages the points are between (0 cap, 1 t-shirt, 2 jacket, 3 socks, 4 B).
// mix: 0..1 between them. scatter: 1 when the points are spread out (before they gather), 0 when formed.
// fall: 0..1 how far the points have drifted down and faded at the end. solid: opacity of the chrome B.
// glow: how visible the points are (they dim behind the chrome B).
export function morphState(progress) {
  const p = clamp(progress, 0, 1);
  const state = { from: 3, to: 4, mix: 1, scatter: 0, fall: 0, solid: 0 };

  if (p < ASSEMBLE) {
    Object.assign(state, { from: 0, to: 1, mix: 0, scatter: 1 - smooth(p / ASSEMBLE) });
  } else if (p < LOGO_START) {
    const unit = Math.min(UNITS - 1, Math.floor((p - ASSEMBLE) / UNIT));
    const local = (p - ASSEMBLE - unit * UNIT) / UNIT;
    Object.assign(state, {
      from: unit,
      to: unit + 1,
      mix: smooth(clamp((local - UNIT_HOLD) / (1 - UNIT_HOLD), 0, 1)),
    });
  } else if (p < DISSOLVE_START) {
    state.solid = smooth(clamp((p - LOGO_START) / SOLID_IN, 0, 1));
  } else {
    const q = (p - DISSOLVE_START) / DISSOLVE;
    state.solid = 1 - smooth(clamp(q / 0.35, 0, 1));
    state.fall = smooth(clamp((q - 0.2) / 0.8, 0, 1));
  }

  return { ...state, glow: 1 - 0.65 * state.solid };
}

// Where the band is in its story, from where its wrapper sits on screen. The wrapper is taller than
// the sticky stage inside it; the stage stays pinned while the wrapper scrolls past. The story
// starts a little before the pin, sized so the first piece has just finished forming when it begins.
export function pinnedProgress({ top, height }, { stickyTop, stickyHeight }) {
  const travel = Math.max(1, height - stickyHeight);
  const lead = (travel * ASSEMBLE) / (1 - ASSEMBLE);
  return clamp((stickyTop - top + lead) / (travel + lead), 0, 1);
}
