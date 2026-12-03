import { describe, it, expect, vi, beforeEach } from "vitest";
import { StoreError, getProducts, createCheckout, getOrder } from "./storeApi";

function respond(body, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

const lastCall = () => {
  const [url, options = {}] = fetch.mock.calls.at(-1);
  return { url, options, body: options.body ? JSON.parse(options.body) : null };
};

beforeEach(() => {
  globalThis.fetch = vi.fn();
});

describe("getProducts", () => {
  it("loads the catalog in the requested language", async () => {
    fetch.mockReturnValue(respond({ products: [{ id: "bone-creme", name: "Cream Cap" }] }));

    const products = await getProducts("EN");

    expect(lastCall().url).toBe("/api/catalog.php?lang=EN");
    expect(products).toEqual([{ id: "bone-creme", name: "Cream Cap" }]);
  });

  it("reports a store that is not configured as a config error", async () => {
    fetch.mockReturnValue(respond({ error: { kind: "config", message: "Store is not configured" } }, 503));
    const error = await getProducts("PT").catch((e) => e);
    expect(error).toBeInstanceOf(StoreError);
    expect(error.kind).toBe("config");
  });

  it("reports a network error when the request fails", async () => {
    fetch.mockRejectedValue(new TypeError("offline"));
    const error = await getProducts("PT").catch((e) => e);
    expect(error.kind).toBe("network");
  });

  it("reports a network error when the server answers with something that is not JSON", async () => {
    fetch.mockReturnValue(Promise.resolve(new Response("<html>", { status: 500 })));
    const error = await getProducts("PT").catch((e) => e);
    expect(error.kind).toBe("network");
  });
});

describe("createCheckout", () => {
  const customer = { name: "Rui", email: "rui@example.test", phone: "+351 912 000 000" };

  it("posts the cart, customer and language and returns the SumUp page", async () => {
    fetch.mockReturnValue(respond({ reference: "BM-ABC123", url: "https://checkout.sumup.com/pay/x" }));

    const result = await createCheckout({ lines: [{ variantId: "bone-creme", quantity: 2 }], customer, language: "PT" });

    const { url, options, body } = lastCall();
    expect(url).toBe("/api/checkout.php");
    expect(options.method).toBe("POST");
    expect(body).toEqual({ lines: [{ variantId: "bone-creme", quantity: 2 }], customer, language: "PT" });
    expect(result).toEqual({ reference: "BM-ABC123", url: "https://checkout.sumup.com/pay/x" });
  });

  it("explains a stock conflict with what is left", async () => {
    fetch.mockReturnValue(
      respond({ error: { kind: "stock", message: "Not enough stock", variantId: "bone-creme", quantityAvailable: 1 } }, 409),
    );
    const error = await createCheckout({ lines: [], customer, language: "PT" }).catch((e) => e);
    expect(error.kind).toBe("stock");
    expect(error.details).toMatchObject({ variantId: "bone-creme", quantityAvailable: 1 });
  });

  it("reports invalid input as a user error", async () => {
    fetch.mockReturnValue(respond({ error: { kind: "user", message: "A valid email is required" } }, 400));
    const error = await createCheckout({ lines: [], customer, language: "PT" }).catch((e) => e);
    expect(error.kind).toBe("user");
  });

  it("reports the payment provider being down as a network error", async () => {
    fetch.mockReturnValue(respond({ error: { kind: "network", message: "Payment provider unavailable" } }, 502));
    const error = await createCheckout({ lines: [], customer, language: "PT" }).catch((e) => e);
    expect(error.kind).toBe("network");
  });
});

describe("createCheckout with a previous unpaid order", () => {
  it("sends the reference so the server can free that reservation", async () => {
    fetch.mockReturnValue(respond({ reference: "BM-NEW001", url: "https://checkout.sumup.com/pay/y" }));
    await createCheckout({
      lines: [{ variantId: "bone-creme", quantity: 1 }],
      customer: { name: "Rui", email: "rui@example.test", phone: "+351 912 000 000" },
      language: "PT",
      replaceReference: "BM-ABC123",
    });
    expect(lastCall().body.replaceReference).toBe("BM-ABC123");
  });
});

describe("getOrder", () => {
  it("reads an order's status by reference", async () => {
    fetch.mockReturnValue(respond({ reference: "BM-ABC123", status: "paid" }));
    const order = await getOrder("BM-ABC123");
    expect(lastCall().url).toBe("/api/order.php?ref=BM-ABC123");
    expect(order.status).toBe("paid");
  });
});
