// @vitest-environment node
/* global process */
// Contract check against Shopify's public demo Storefront API (mock.shop).
// Opt-in because it needs the internet: `npm run test:contract`.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import {
  ShopifyError,
  getCollectionProducts,
  getCart,
  createCart,
  addCartLines,
  updateCartLines,
  removeCartLines,
} from "./shopify";

const enabled = Boolean(process.env.SHOPIFY_CONTRACT);

async function firstVariantId() {
  const response = await fetch("https://mock.shop/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: "{ products(first: 1) { nodes { variants(first: 1) { nodes { id } } } } }" }),
  });
  const body = await response.json();
  return body.data.products.nodes[0].variants.nodes[0].id;
}

describe.skipIf(!enabled)("Storefront API contract (mock.shop)", () => {
  let variantId;

  beforeAll(async () => {
    vi.stubEnv("VITE_SHOPIFY_STORE_DOMAIN", "mock.shop");
    vi.stubEnv("VITE_SHOPIFY_STOREFRONT_TOKEN", "mock-shop-public");
    variantId = await firstVariantId();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("accepts the collection query", async () => {
    await expect(getCollectionProducts("EN")).resolves.toBeInstanceOf(Array);
  });

  it("accepts every cart operation and returns warnings from the payload", async () => {
    const created = await createCart([{ merchandiseId: variantId, quantity: 1 }], "EN");
    expect(created.checkoutUrl).toMatch(/^https:\/\//);
    expect(created.warnings).toBeInstanceOf(Array);

    const added = await addCartLines(created.id, [{ merchandiseId: variantId, quantity: 1 }], "EN");
    expect(added.totalQuantity).toBe(2);

    const lineId = added.lines[0].id;
    const updated = await updateCartLines(created.id, [{ id: lineId, quantity: 3 }], "EN");
    expect(updated.lines[0].quantity).toBe(3);

    const loaded = await getCart(created.id, "EN");
    expect(loaded.id).toBe(created.id);
    expect(loaded.warnings).toEqual([]);

    const removed = await removeCartLines(created.id, [lineId], "EN");
    expect(removed.totalQuantity).toBe(0);
  });

  it("reports a cart that no longer exists as missing_cart", async () => {
    const error = await addCartLines(
      "gid://shopify/Cart/does-not-exist",
      [{ merchandiseId: variantId, quantity: 1 }],
      "EN",
    ).catch((e) => e);

    expect(error).toBeInstanceOf(ShopifyError);
    expect(error.kind).toBe("missing_cart");
  });
});
