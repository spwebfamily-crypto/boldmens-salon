// Full-page navigation to another site (Shopify checkout). Kept separate so tests can replace it.
export function redirectTo(url) {
  window.location.assign(url);
}
