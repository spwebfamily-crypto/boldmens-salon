// Whether the reel should be playing.
// intent: "auto" follows the scroll position, "play"/"pause" are the viewer's last tap.
export function shouldPlay({ active, reducedMotion, intent }) {
  if (intent === "pause") return false;
  if (intent === "play") return true;
  return active && !reducedMotion;
}
