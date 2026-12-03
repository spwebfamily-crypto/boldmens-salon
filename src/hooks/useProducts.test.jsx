import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useProducts } from "./useProducts";
import * as storeApi from "../lib/storeApi";

vi.mock("../lib/storeApi", async (importOriginal) => {
  const actual = await importOriginal();
  return { StoreError: actual.StoreError, getProducts: vi.fn() };
});

const product = (name) => ({ id: name, name });

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useProducts", () => {
  it("is loading first, then returns the products", async () => {
    storeApi.getProducts.mockResolvedValue([product("Boné")]);

    const { result } = renderHook(() => useProducts("PT"));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.products).toEqual([product("Boné")]);
    expect(result.current.error).toBeNull();
    expect(storeApi.getProducts).toHaveBeenCalledWith("PT");
  });

  it("exposes a config error with no products when the store is not configured", async () => {
    storeApi.getProducts.mockRejectedValue(new storeApi.StoreError("config", "missing"));

    const { result } = renderHook(() => useProducts("PT"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error.kind).toBe("config");
    expect(result.current.products).toEqual([]);
  });

  it("fetches again on retry", async () => {
    storeApi.getProducts
      .mockRejectedValueOnce(new storeApi.StoreError("network", "offline"))
      .mockResolvedValueOnce([product("Meias")]);

    const { result } = renderHook(() => useProducts("PT"));
    await waitFor(() => expect(result.current.error?.kind).toBe("network"));

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.products).toEqual([product("Meias")]));
    expect(result.current.error).toBeNull();
  });

  it("does not load anything while disabled", () => {
    const { result } = renderHook(() => useProducts("PT", false));
    expect(storeApi.getProducts).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.products).toEqual([]);
  });

  it("keeps only the latest language when responses arrive out of order", async () => {
    const first = deferred();
    const second = deferred();
    storeApi.getProducts.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const { result, rerender } = renderHook(({ language }) => useProducts(language), {
      initialProps: { language: "PT" },
    });
    rerender({ language: "EN" });

    await act(async () => {
      second.resolve([product("Cap")]);
    });
    await act(async () => {
      first.resolve([product("Boné")]);
    });

    expect(result.current.products).toEqual([product("Cap")]);
  });
});
