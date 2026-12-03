// Talks to the store's own PHP API (public/api), which holds prices, stock and the
// SumUp secret key. The browser never sees prices it could change or any SumUp key.

const API_BASE = "/api";

export class StoreError extends Error {
  constructor(kind, message, details) {
    super(message);
    this.name = "StoreError";
    this.kind = kind; // "config" | "network" | "user" | "stock"
    this.details = details;
  }
}

async function request(path, options) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch (error) {
    throw new StoreError("network", "Could not reach the store", error);
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new StoreError("network", `Unexpected response (${response.status})`);
  }

  if (!response.ok) {
    const { kind = "network", message = `Request failed (${response.status})`, ...details } = body?.error ?? {};
    throw new StoreError(kind, message, details);
  }
  return body;
}

export async function getProducts(language) {
  const body = await request(`/catalog.php?lang=${encodeURIComponent(language)}`);
  return body.products;
}

// replaceReference: the buyer's own unpaid order (e.g. they left SumUp's page); the server frees it.
export function createCheckout({ lines, customer, language, replaceReference }) {
  return request("/checkout.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lines, customer, language, replaceReference }),
  });
}

export function getOrder(reference) {
  return request(`/order.php?ref=${encodeURIComponent(reference)}`);
}
