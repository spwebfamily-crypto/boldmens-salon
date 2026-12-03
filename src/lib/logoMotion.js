// Motion of the 3D Bold logo. The yaw stays well under 90 degrees so the mirrored back of the
// extruded "B" is never shown.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// nx, ny: pointer position relative to the viewport centre, -1..1 (right and down are positive).
// Returns radians: x tips the logo up/down, y turns it left/right.
export function tiltFromPointer(nx, ny) {
  return { x: -clamp(ny, -1, 1) * 0.25, y: clamp(nx, -1, 1) * 0.3 };
}

// A slow sway around the front-facing pose, nudged by how far the grid has scrolled (0..1).
export function spinAngle(seconds, scrollProgress) {
  return Math.sin(seconds * 0.6) * 0.8 + (scrollProgress - 0.5) * 0.8;
}

// 0 while the element is just below the viewport, 1 once it has fully left through the top.
export function scrollProgressFor({ top, height }, viewportHeight) {
  return clamp((viewportHeight - top) / (viewportHeight + height), 0, 1);
}

// The entrance: the logo swings in from small, turned away and tipped forward, then settles at
// rest, easing out. After the intro the pose is exactly neutral, so the sway starts clean.
export const INTRO_SECONDS = 1.8;

const mix = (from, to, remaining) => to + (from - to) * remaining;

export function introPose(seconds) {
  const progress = clamp(seconds / INTRO_SECONDS, 0, 1);
  const remaining = (1 - progress) ** 3;
  return { scale: mix(0.7, 1, remaining), yaw: mix(-1.1, 0, remaining), pitch: mix(0.35, 0, remaining) };
}
