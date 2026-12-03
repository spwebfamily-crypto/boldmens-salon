import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, waitFor } from "@testing-library/react";
import { LanguageProvider } from "./LanguageContext";
import { CartProvider, useCart } from "./CartContext";
import * as storeApi from "../lib/storeApi";
import { redirectTo } from "../lib/redirect";

vi.mock("../lib/storeApi", async (importOriginal) => {
  const actual = await importOriginal();
  return { StoreError: actual.StoreError, getProducts: vi.fn(), createCheckout: vi.fn() };
});
vi.mock("../lib/redirect", () => ({ redirectTo: vi.fn() }));

const eur = (amount) => ({ amount, currencyCode: "EUR" });
const products = [
  {
    id: "bone-creme",
    handle: "bone-creme",
    name: "Boné Creme",
    images: [{ url: "/loja/bone-creme/1.jpg", alt: "Boné Creme" }],
    variants: [{ id: "bone-creme", size: null, price: eur(25), available: true, quantityAvailable: 2 }],
  },
  {
    id: "casaco-preto",
    handle: "casaco-preto",
    name: "Casaco Preto",
    images: [{ url: "/loja/casaco-preto/1.jpg", alt: "Casaco Preto" }],
    variants: [{ id: "casaco-preto-m", size: "M", price: eur(65), available: true, quantityAvailable: 3 }],
  },
];
const customer = { name: "Rui", email: "rui@example.test", phone: "+351 912 000 000" };

let api;
function Probe() {
  api = useCart();
  return null;
}

function renderCart() {
  return render(
    <LanguageProvider>
      <CartProvider>
        <Probe />
      </CartProvider>
    </LanguageProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  storeApi.getProducts.mockResolvedValue(products);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CartContext", () => {
  it("does not load the catalog while the cart is empty and closed", () => {
    renderCart();
    expect(storeApi.getProducts).not.toHaveBeenCalled();
    expect(api.cart).toBeNull();
  });

  it("adds an item, remembers it and opens the drawer with prices from the catalog", async () => {
    renderCart();

    act(() => {
      api.addLine("bone-creme");
    });

    expect(api.isOpen).toBe(true);
    expect(JSON.parse(localStorage.getItem("boldCart"))).toEqual([{ variantId: "bone-creme", quantity: 1 }]);
    await waitFor(() => expect(api.cart?.lines[0]?.productName).toBe("Boné Creme"));
    expect(api.cart.lines[0]).toMatchObject({ id: "bone-creme", quantity: 1, linePrice: eur(25), quantityAvailable: 2 });
    expect(api.cart.subtotal).toEqual(eur(25));
    expect(api.cart.totalQuantity).toBe(1);
  });

  it("never lets a line go above the stock", async () => {
    renderCart();
    act(() => {
      api.addLine("bone-creme", 1);
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));

    act(() => {
      api.addLine("bone-creme", 5);
    });

    expect(api.cart.lines[0].quantity).toBe(2);
    expect(api.error?.kind).toBe("stock");
  });

  it("removes a line when its quantity is set to zero", async () => {
    renderCart();
    act(() => {
      api.addLine("casaco-preto-m");
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));

    act(() => {
      api.updateLine("casaco-preto-m", 0);
    });

    expect(api.cart).toBeNull();
    expect(JSON.parse(localStorage.getItem("boldCart"))).toEqual([]);
  });

  it("restores the saved cart and drops products that are no longer sold", async () => {
    localStorage.setItem(
      "boldCart",
      JSON.stringify([
        { variantId: "casaco-preto-m", quantity: 2 },
        { variantId: "gone", quantity: 1 },
      ]),
    );
    renderCart();

    await waitFor(() => expect(api.cart?.lines.map((l) => l.id)).toEqual(["casaco-preto-m"]));
    expect(api.cart.subtotal).toEqual(eur(130));
  });

  it("flags a saved line that is now above the stock", async () => {
    localStorage.setItem("boldCart", JSON.stringify([{ variantId: "bone-creme", quantity: 5 }]));
    renderCart();
    await waitFor(() => expect(api.cart).not.toBeNull());
    expect(api.cart.warnings.map((w) => w.code)).toContain("MERCHANDISE_NOT_ENOUGH_STOCK");
  });

  it("sends the cart to SumUp checkout and redirects to the payment page", async () => {
    storeApi.createCheckout.mockResolvedValue({ reference: "BM-ABC123", url: "https://checkout.sumup.com/pay/x" });
    renderCart();
    act(() => {
      api.addLine("bone-creme", 2);
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));

    await act(async () => {
      await api.checkout(customer);
    });

    expect(storeApi.createCheckout).toHaveBeenCalledWith({
      lines: [{ variantId: "bone-creme", quantity: 2 }],
      customer,
      language: "PT",
    });
    expect(redirectTo).toHaveBeenCalledWith("https://checkout.sumup.com/pay/x");
  });

  it("stays on the site and reloads stock when the server says it ran out", async () => {
    storeApi.createCheckout.mockRejectedValue(new storeApi.StoreError("stock", "Not enough stock", { variantId: "bone-creme" }));
    renderCart();
    act(() => {
      api.addLine("bone-creme");
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));
    const loadsBefore = storeApi.getProducts.mock.calls.length;

    let ok;
    await act(async () => {
      ok = await api.checkout(customer);
    });

    expect(ok).toBe(false);
    expect(redirectTo).not.toHaveBeenCalled();
    expect(api.error.kind).toBe("stock");
    await waitFor(() => expect(storeApi.getProducts.mock.calls.length).toBeGreaterThan(loadsBefore));
  });

  it("remembers the unpaid order and offers it for replacement on the next checkout", async () => {
    storeApi.createCheckout
      .mockResolvedValueOnce({ reference: "BM-ABC123", url: "https://checkout.sumup.com/pay/x" })
      .mockResolvedValueOnce({ reference: "BM-DEF456", url: "https://checkout.sumup.com/pay/y" });
    renderCart();
    act(() => {
      api.addLine("bone-creme");
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));

    await act(async () => {
      await api.checkout(customer);
    });
    expect(localStorage.getItem("boldPendingOrder")).toBe("BM-ABC123");
    expect(storeApi.createCheckout.mock.calls[0][0].replaceReference).toBeUndefined();

    await act(async () => {
      await api.checkout(customer);
    });
    expect(storeApi.createCheckout.mock.calls[1][0].replaceReference).toBe("BM-ABC123");
    expect(localStorage.getItem("boldPendingOrder")).toBe("BM-DEF456");
  });

  it("allows at most 5 of one item even when more are in stock", async () => {
    storeApi.getProducts.mockResolvedValue([
      { ...products[0], variants: [{ ...products[0].variants[0], quantityAvailable: 50 }] },
    ]);
    renderCart();
    act(() => {
      api.addLine("bone-creme", 1);
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));
    act(() => {
      api.updateLine("bone-creme", 9);
    });
    expect(api.cart.lines[0].quantity).toBe(5);
  });

  it("empties the cart after a paid order", async () => {
    renderCart();
    act(() => {
      api.addLine("bone-creme");
    });
    act(() => {
      api.clear();
    });
    expect(api.cart).toBeNull();
    expect(JSON.parse(localStorage.getItem("boldCart"))).toEqual([]);
  });

  it("still works when localStorage throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderCart();
    act(() => {
      api.addLine("bone-creme");
    });
    await waitFor(() => expect(api.cart?.lines.length).toBe(1));
  });
});
