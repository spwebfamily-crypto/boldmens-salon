import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  ShopifyError,
  getCollectionProducts,
  getCart,
  createCart,
  addCartLines,
  updateCartLines,
  removeCartLines,
} from "./shopify";

const productNode = {
  id: "p1",
  handle: "bone-creme",
  title: "Boné Creme",
  description: "",
  productType: "HEADWEAR",
  images: { nodes: [] },
  variants: {
    nodes: [
      {
        id: "v1",
        title: "Default Title",
        availableForSale: true,
        quantityAvailable: 4,
        selectedOptions: [{ name: "Title", value: "Default Title" }],
        price: { amount: "20.0", currencyCode: "EUR" },
      },
    ],
  },
};

const cartNode = {
  id: "cart1",
  checkoutUrl: "https://shop.example.com/checkout/c1",
  totalQuantity: 1,
  cost: { subtotalAmount: { amount: "20.0", currencyCode: "EUR" } },
  lines: { nodes: [] },
};

function respond(body, init = { status: 200 }) {
  return Promise.resolve(new Response(JSON.stringify(body), init));
}

function lastRequest() {
  const [url, options] = fetch.mock.calls.at(-1);
  return { url, headers: options.headers, body: JSON.parse(options.body) };
}

beforeEach(() => {
  globalThis.fetch = vi.fn();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("configuration", () => {
  it("fails with a config error and no request when env vars are missing", async () => {
    vi.stubEnv("VITE_SHOPIFY_STORE_DOMAIN", "");
    vi.stubEnv("VITE_SHOPIFY_STOREFRONT_TOKEN", "");

    const error = await getCollectionProducts("PT").catch((e) => e);

    expect(error).toBeInstanceOf(ShopifyError);
    expect(error.kind).toBe("config");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("with a configured store", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SHOPIFY_STORE_DOMAIN", "shop.example.com");
    vi.stubEnv("VITE_SHOPIFY_STOREFRONT_TOKEN", "tok");
  });

  it("queries the bold-collection in the requested language and maps products", async () => {
    fetch.mockReturnValue(respond({ data: { collection: { products: { nodes: [productNode] } } } }));

    const products = await getCollectionProducts("EN");

    const { url, headers, body } = lastRequest();
    expect(url).toBe("https://shop.example.com/api/2026-10/graphql.json");
    expect(headers["X-Shopify-Storefront-Access-Token"]).toBe("tok");
    expect(body.variables).toMatchObject({ language: "EN", handle: "bold-collection" });
    expect(products[0].name).toBe("Boné Creme");
    expect(products[0].hasSizes).toBe(false);
  });

  it("returns an empty list when the collection does not exist", async () => {
    fetch.mockReturnValue(respond({ data: { collection: null } }));
    expect(await getCollectionProducts("PT")).toEqual([]);
  });

  it("reports a network error when fetch rejects", async () => {
    fetch.mockRejectedValue(new TypeError("offline"));
    const error = await getCollectionProducts("PT").catch((e) => e);
    expect(error.kind).toBe("network");
  });

  it("reports a network error on HTTP 500", async () => {
    fetch.mockReturnValue(respond({}, { status: 500 }));
    const error = await getCollectionProducts("PT").catch((e) => e);
    expect(error.kind).toBe("network");
  });

  it("reports a graphql error when the response has errors", async () => {
    fetch.mockReturnValue(respond({ errors: [{ message: "bad field" }] }));
    const error = await getCollectionProducts("PT").catch((e) => e);
    expect(error.kind).toBe("graphql");
  });

  it("creates a cart for Portugal and returns the mapped cart", async () => {
    fetch.mockReturnValue(
      respond({
        data: {
          cartCreate: {
            cart: cartNode,
            userErrors: [],
            warnings: [{ code: "MERCHANDISE_NOT_ENOUGH_STOCK", message: "low", target: "l1" }],
          },
        },
      }),
    );

    const cart = await createCart([{ merchandiseId: "v1", quantity: 1 }], "PT");

    const { body } = lastRequest();
    expect(body.variables.input).toEqual({
      lines: [{ merchandiseId: "v1", quantity: 1 }],
      buyerIdentity: { countryCode: "PT" },
    });
    expect(cart.checkoutUrl).toBe("https://shop.example.com/checkout/c1");
    expect(cart.warnings).toEqual([{ code: "MERCHANDISE_NOT_ENOUGH_STOCK", message: "low", target: "l1" }]);
  });

  it("never asks the Cart object for warnings (they only exist on mutation payloads)", async () => {
    fetch.mockReturnValue(respond({ data: { cart: cartNode } }));
    await getCart("cart1", "PT");
    const cartSelection = lastRequest().body.query.match(/cart\(id: \$cartId\) \{([\s\S]*)\}\s*\}/)[1];
    expect(cartSelection).not.toMatch(/warnings/);
  });

  it("returns no warnings when loading a cart", async () => {
    fetch.mockReturnValue(respond({ data: { cart: cartNode } }));
    const cart = await getCart("cart1", "PT");
    expect(cart.warnings).toEqual([]);
  });

  it("reports a cart that no longer exists as missing_cart", async () => {
    fetch.mockReturnValue(
      respond({
        data: {
          cartLinesAdd: {
            cart: null,
            userErrors: [{ field: ["cartId"], message: "The specified cart does not exist.", code: "INVALID" }],
            warnings: [],
          },
        },
      }),
    );
    const error = await addCartLines("dead", [{ merchandiseId: "v1", quantity: 1 }], "PT").catch((e) => e);
    expect(error.kind).toBe("missing_cart");
  });

  it("reports a user error when Shopify rejects a cart mutation", async () => {
    fetch.mockReturnValue(respond({ data: { cartCreate: { cart: null, userErrors: [{ field: ["lines"], message: "x" }] } } }));
    const error = await createCart([{ merchandiseId: "v1", quantity: 1 }], "PT").catch((e) => e);
    expect(error.kind).toBe("user");
  });

  it("returns null for a cart Shopify no longer knows", async () => {
    fetch.mockReturnValue(respond({ data: { cart: null } }));
    expect(await getCart("old", "PT")).toBeNull();
  });

  it("sends the cart id and lines for add, update and remove", async () => {
    fetch.mockImplementation((_url, options) => {
      const op = JSON.parse(options.body).query.match(/(cartLines\w+)\(/)[1];
      return respond({ data: { [op]: { cart: cartNode, userErrors: [], warnings: [] } } });
    });

    await addCartLines("cart1", [{ merchandiseId: "v1", quantity: 1 }], "PT");
    expect(lastRequest().body.variables).toMatchObject({ cartId: "cart1", lines: [{ merchandiseId: "v1", quantity: 1 }] });

    await updateCartLines("cart1", [{ id: "l1", quantity: 2 }], "PT");
    expect(lastRequest().body.variables).toMatchObject({ cartId: "cart1", lines: [{ id: "l1", quantity: 2 }] });

    const cart = await removeCartLines("cart1", ["l1"], "PT");
    expect(lastRequest().body.variables).toMatchObject({ cartId: "cart1", lineIds: ["l1"] });
    expect(cart.id).toBe("cart1");
  });
});
