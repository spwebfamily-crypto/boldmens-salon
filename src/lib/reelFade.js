// How the reel on /secret fades out while the page scrolls.

// The fade starts once the reel's top is this many px below the viewport top (under the nav).
export const FADE_LEAD = 160;
// The fade lasts this share of the reel's height, in scrolled px.
export const FADE_DISTANCE_RATIO = 0.6;
// Playback pauses once the fade has progressed this far; the scroll cue hides a little later.
export const PAUSE_BELOW = 0.05;
export const CUE_BELOW = 0.15;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

// top: the reel's offset from the top of the document; height: the reel's own height.
export function fadeProgress(scrollY, { top, height }) {
  const start = Math.max(0, top - FADE_LEAD);
  const distance = height * FADE_DISTANCE_RATIO;
  if (distance <= 0) return scrollY > start ? 1 : 0;
  return clamp01((scrollY - start) / distance);
}

export function fadeStyle(progress) {
  return {
    opacity: 1 - progress,
    scale: 1 - 0.06 * progress,
    y: 48 * progress,
  };
}
