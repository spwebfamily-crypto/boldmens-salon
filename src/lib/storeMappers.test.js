import { describe, it, expect } from "vitest";
import { mapProduct, mapCart, formatPrice } from "./storeMappers";

const money = (amount) => ({ amount, currencyCode: "EUR" });

function variant(overrides = {}) {
  return {
    id: "gid://shopify/ProductVariant/1",
    title: "M",
    availableForSale: true,
    quantityAvailable: 3,
    selectedOptions: [{ name: "Tamanho", value: "M" }],
    price: money("25.0"),
    ...overrides,
  };
}

function productNode(variants, overrides = {}) {
  return {
    id: "gid://shopify/Product/1",
    handle: "casaco-creme",
    title: "Casaco Creme",
    description: "Casaco em algodão.",
    productType: "OUTERWEAR",
    images: { nodes: [{ url: "https://cdn/a.jpg", altText: null }] },
    variants: { nodes: variants },
    ...overrides,
  };
}

describe("mapProduct", () => {
  it("reads the size from a size-like option", () => {
    const product = mapProduct(
      productNode([variant(), variant({ id: "v2", title: "L", selectedOptions: [{ name: "Tamanho", value: "L" }] })]),
    );
    expect(product.variants[0].size).toBe("M");
    expect(product.variants[1].size).toBe("L");
    expect(product.hasSizes).toBe(true);
  });

  it.each(["Size", "size", "Talla", "Размер"])("recognises the %s option name", (name) => {
    const product = mapProduct(productNode([variant({ selectedOptions: [{ name, value: "S" }] })]));
    expect(product.variants[0].size).toBe("S");
  });

  it("treats a single Default Title variant as having no sizes", () => {
    const product = mapProduct(
      productNode([variant({ title: "Default Title", selectedOptions: [{ name: "Title", value: "Default Title" }] })]),
    );
    expect(product.variants[0].size).toBeNull();
    expect(product.hasSizes).toBe(false);
  });

  it("is sold out only when every variant is unavailable", () => {
    const allOut = mapProduct(
      productNode([variant({ availableForSale: false }), variant({ id: "v2", availableForSale: false })]),
    );
    const oneLeft = mapProduct(productNode([variant({ availableForSale: false }), variant({ id: "v2" })]));
    expect(allOut.soldOut).toBe(true);
    expect(oneLeft.soldOut).toBe(false);
  });

  it("uses the cheapest variant price as a number", () => {
    const product = mapProduct(
      productNode([variant({ price: money("30.0") }), variant({ id: "v2", price: money("25.0") })]),
    );
    expect(product.price).toEqual({ amount: 25, currencyCode: "EUR" });
    expect(product.variants[0].price).toEqual({ amount: 30, currencyCode: "EUR" });
  });

  it("maps name, category, description and images with alt fallback", () => {
    const product = mapProduct(productNode([variant()]));
    expect(product).toMatchObject({
      id: "gid://shopify/Product/1",
      handle: "casaco-creme",
      name: "Casaco Creme",
      category: "OUTERWEAR",
      description: "Casaco em algodão.",
      images: [{ url: "https://cdn/a.jpg", alt: "Casaco Creme" }],
    });
    expect(product.variants[0]).toMatchObject({ available: true, quantityAvailable: 3 });
  });
});

describe("mapCart", () => {
  it("returns null for a missing cart", () => {
    expect(mapCart(null)).toBeNull();
  });

  it("maps lines, subtotal and warnings", () => {
    const cart = mapCart({
      id: "gid://shopify/Cart/1",
      checkoutUrl: "https://shop/checkout",
      totalQuantity: 2,
      cost: { subtotalAmount: money("50.0") },
      warnings: [{ code: "MERCHANDISE_NOT_ENOUGH_STOCK", message: "low" }],
      lines: {
        nodes: [
          {
            id: "line1",
            quantity: 2,
            cost: { totalAmount: money("50.0") },
            merchandise: {
              id: "v1",
              title: "M",
              quantityAvailable: 2,
              selectedOptions: [{ name: "Tamanho", value: "M" }],
              image: { url: "https://cdn/a.jpg", altText: "front" },
              product: { title: "Casaco Creme" },
            },
          },
        ],
      },
    });
    expect(cart).toEqual({
      id: "gid://shopify/Cart/1",
      checkoutUrl: "https://shop/checkout",
      totalQuantity: 2,
      subtotal: { amount: 50, currencyCode: "EUR" },
      warnings: [{ code: "MERCHANDISE_NOT_ENOUGH_STOCK", message: "low" }],
      lines: [
        {
          id: "line1",
          quantity: 2,
          variantId: "v1",
          productName: "Casaco Creme",
          size: "M",
          image: { url: "https://cdn/a.jpg", alt: "front" },
          linePrice: { amount: 50, currencyCode: "EUR" },
          quantityAvailable: 2,
        },
      ],
    });
  });

  it("defaults warnings to an empty list", () => {
    const cart = mapCart({
      id: "c",
      checkoutUrl: "u",
      totalQuantity: 0,
      cost: { subtotalAmount: money("0.0") },
      lines: { nodes: [] },
    });
    expect(cart.warnings).toEqual([]);
  });
});

describe("formatPrice", () => {
  it("formats euros for Portuguese", () => {
    expect(formatPrice(money(25), "PT").replace(/\s/g, " ")).toBe("25,00 €");
  });

  it("formats euros for English", () => {
    expect(formatPrice(money(25), "EN")).toBe("€25.00");
  });
});
