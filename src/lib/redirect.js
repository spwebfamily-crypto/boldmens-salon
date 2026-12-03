// Full-page navigation to another site (SumUp payment page). Kept separate so tests can replace it.
export function redirectTo(url) {
  window.location.assign(url);
}
