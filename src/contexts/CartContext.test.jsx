import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { LanguageProvider, useLanguage } from "./LanguageContext";
import { CartProvider, useCart } from "./CartContext";
import * as shopify from "../lib/shopify";

vi.mock("../lib/shopify", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ShopifyError: actual.ShopifyError,
    getCart: vi.fn(),
    createCart: vi.fn(),
    addCartLines: vi.fn(),
    updateCartLines: vi.fn(),
    removeCartLines: vi.fn(),
  };
});

const cart = (id = "cart1", totalQuantity = 1) => ({
  id,
  checkoutUrl: "https://shop/checkout",
  totalQuantity,
  subtotal: { amount: 20, currencyCode: "EUR" },
  warnings: [],
  lines: [],
});

let api;
function Probe() {
  api = { ...useCart(), setLanguage: useLanguage().setLanguage };
  return <span data-testid="state">{JSON.stringify({ id: api.cart?.id ?? null, isOpen: api.isOpen })}</span>;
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
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CartContext", () => {
  it("creates a cart on the first add, saves its id and opens the drawer", async () => {
    shopify.createCart.mockResolvedValue(cart());
    renderCart();

    let ok;
    await act(async () => {
      ok = await api.addLine("v1");
    });

    expect(ok).toBe(true);
    expect(shopify.createCart).toHaveBeenCalledWith([{ merchandiseId: "v1", quantity: 1 }], "PT");
    expect(localStorage.getItem("boldCartId")).toBe("cart1");
    expect(api.isOpen).toBe(true);
    expect(api.cart.id).toBe("cart1");
  });

  it("adds to the saved cart instead of creating a new one", async () => {
    localStorage.setItem("boldCartId", "cart1");
    shopify.getCart.mockResolvedValue(cart());
    shopify.addCartLines.mockResolvedValue(cart("cart1", 2));
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("cart1"));

    await act(async () => {
      await api.addLine("v2", 1);
    });

    expect(shopify.addCartLines).toHaveBeenCalledWith("cart1", [{ merchandiseId: "v2", quantity: 1 }], "PT");
    expect(shopify.createCart).not.toHaveBeenCalled();
  });

  it("forgets a saved cart that Shopify no longer knows", async () => {
    localStorage.setItem("boldCartId", "old");
    shopify.getCart.mockResolvedValue(null);
    renderCart();

    await waitFor(() => expect(shopify.getCart).toHaveBeenCalledWith("old", "PT"));
    await waitFor(() => expect(localStorage.getItem("boldCartId")).toBeNull());
    expect(api.cart).toBeNull();
    expect(api.error).toBeNull();
  });

  it("re-fetches the cart in the new language", async () => {
    localStorage.setItem("boldCartId", "cart1");
    shopify.getCart.mockResolvedValue(cart());
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("cart1"));

    await act(async () => {
      api.setLanguage("EN");
    });

    await waitFor(() => expect(shopify.getCart).toHaveBeenCalledWith("cart1", "EN"));
  });

  it("removes the line when its quantity is set to zero", async () => {
    localStorage.setItem("boldCartId", "cart1");
    shopify.getCart.mockResolvedValue(cart());
    shopify.removeCartLines.mockResolvedValue(cart("cart1", 0));
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("cart1"));

    await act(async () => {
      await api.updateLine("l1", 0);
    });

    expect(shopify.removeCartLines).toHaveBeenCalledWith("cart1", ["l1"], "PT");
    expect(shopify.updateCartLines).not.toHaveBeenCalled();
  });

  it("keeps the cart and exposes the error when Shopify rejects an add", async () => {
    localStorage.setItem("boldCartId", "cart1");
    shopify.getCart.mockResolvedValue(cart());
    shopify.addCartLines.mockRejectedValue(new shopify.ShopifyError("user", "no stock"));
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("cart1"));

    let ok;
    await act(async () => {
      ok = await api.addLine("v1");
    });

    expect(ok).toBe(false);
    expect(api.error.kind).toBe("user");
    expect(api.cart.id).toBe("cart1");
    expect(api.isOpen).toBe(false);
  });

  it("starts a new cart when the saved one no longer exists on add", async () => {
    localStorage.setItem("boldCartId", "dead");
    shopify.getCart.mockResolvedValue(cart("dead"));
    shopify.addCartLines.mockRejectedValue(new shopify.ShopifyError("missing_cart", "gone"));
    shopify.createCart.mockResolvedValue(cart("fresh"));
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("dead"));

    let ok;
    await act(async () => {
      ok = await api.addLine("v1");
    });

    expect(ok).toBe(true);
    expect(shopify.createCart).toHaveBeenCalledWith([{ merchandiseId: "v1", quantity: 1 }], "PT");
    expect(localStorage.getItem("boldCartId")).toBe("fresh");
    expect(api.error).toBeNull();
  });

  it("empties the cart when changing a line of a cart that no longer exists", async () => {
    localStorage.setItem("boldCartId", "dead");
    shopify.getCart.mockResolvedValue(cart("dead"));
    shopify.updateCartLines.mockRejectedValue(new shopify.ShopifyError("missing_cart", "gone"));
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("dead"));

    await act(async () => {
      await api.updateLine("l1", 2);
    });

    expect(api.cart).toBeNull();
    expect(localStorage.getItem("boldCartId")).toBeNull();
    expect(api.error).toBeNull();
  });

  it("reloads the cart when the page comes back from the browser cache", async () => {
    localStorage.setItem("boldCartId", "cart1");
    shopify.getCart.mockResolvedValueOnce(cart()).mockResolvedValueOnce(null);
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("cart1"));

    await act(async () => {
      const event = new Event("pageshow");
      event.persisted = true;
      window.dispatchEvent(event);
    });

    await waitFor(() => expect(api.cart).toBeNull());
    expect(shopify.getCart).toHaveBeenCalledTimes(2);
  });

  it("clears a shown error when the drawer closes", async () => {
    localStorage.setItem("boldCartId", "cart1");
    shopify.getCart.mockResolvedValue(cart());
    shopify.addCartLines.mockRejectedValue(new shopify.ShopifyError("network", "offline"));
    renderCart();
    await waitFor(() => expect(api.cart?.id).toBe("cart1"));
    await act(async () => {
      await api.addLine("v1");
    });
    expect(api.error).not.toBeNull();

    act(() => api.close());

    expect(api.error).toBeNull();
  });

  it("still works when localStorage throws", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    shopify.createCart.mockResolvedValue(cart());
    renderCart();
    expect(screen.getByTestId("state")).toBeInTheDocument();

    await act(async () => {
      await api.addLine("v1");
    });

    expect(api.cart.id).toBe("cart1");
  });
});
