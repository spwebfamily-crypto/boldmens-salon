// The buyer's last unpaid order reference, kept in the browser so that coming back from
// SumUp's page (or retrying) can free that reservation instead of blocking the stock.
const KEY = "boldPendingOrder";

export function readPendingOrder() {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function savePendingOrder(reference) {
  try {
    localStorage.setItem(KEY, reference);
  } catch {
    // storage unavailable; the server's per-customer limit still applies
  }
}

export function forgetPendingOrder(reference) {
  try {
    if (localStorage.getItem(KEY) === reference) localStorage.removeItem(KEY);
  } catch {
    // storage unavailable
  }
}
