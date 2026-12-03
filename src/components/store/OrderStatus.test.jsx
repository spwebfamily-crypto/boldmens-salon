import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "../../contexts/LanguageContext";
import { useCart } from "../../contexts/CartContext";
import { getOrder } from "../../lib/storeApi";
import OrderStatus from "./OrderStatus";

vi.mock("../../contexts/CartContext", () => ({ useCart: vi.fn() }));
vi.mock("../../lib/storeApi", async (importOriginal) => {
  const actual = await importOriginal();
  return { StoreError: actual.StoreError, getOrder: vi.fn() };
});
import { StoreError } from "../../lib/storeApi";

let clear;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  clear = vi.fn();
  useCart.mockReturnValue({ clear });
});

function renderAt(path) {
  return render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <OrderStatus pollMs={10} />
      </MemoryRouter>
    </LanguageProvider>,
  );
}

describe("OrderStatus", () => {
  it("shows nothing without an order in the address", () => {
    const { container } = renderAt("/secret");
    expect(container).toBeEmptyDOMElement();
    expect(getOrder).not.toHaveBeenCalled();
  });

  it("confirms a paid order, shows its reference and empties the cart", async () => {
    getOrder.mockResolvedValue({ reference: "BM-ABC123", status: "paid" });
    renderAt("/secret?order=BM-ABC123");

    expect(await screen.findByText(/Pagamento confirmado/)).toBeInTheDocument();
    expect(screen.getByText("BM-ABC123")).toBeInTheDocument();
    expect(clear).toHaveBeenCalled();
  });

  it("keeps checking while the payment is being confirmed", async () => {
    getOrder
      .mockResolvedValueOnce({ reference: "BM-ABC123", status: "pending" })
      .mockResolvedValue({ reference: "BM-ABC123", status: "paid" });
    renderAt("/secret?order=BM-ABC123");

    expect(await screen.findByText("A confirmar o pagamento…")).toBeInTheDocument();
    expect(await screen.findByText(/Pagamento confirmado/)).toBeInTheDocument();
    expect(getOrder.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("explains a payment that did not go through and keeps the cart", async () => {
    getOrder.mockResolvedValue({ reference: "BM-ABC123", status: "cancelled" });
    renderAt("/secret?order=BM-ABC123");

    expect(await screen.findByText(/O pagamento não foi concluído/)).toBeInTheDocument();
    expect(clear).not.toHaveBeenCalled();
  });

  it("stops checking after a while and says the email will confirm it", async () => {
    getOrder.mockResolvedValue({ reference: "BM-ABC123", status: "pending" });
    renderAt("/secret?order=BM-ABC123");

    await waitFor(() => expect(getOrder).toHaveBeenCalledTimes(15));
    await new Promise((r) => setTimeout(r, 60));
    expect(getOrder).toHaveBeenCalledTimes(15);
    expect(screen.getByText(/Ainda não recebemos a confirmação/)).toBeInTheDocument();
  });

  it("treats an unknown order as not completed", async () => {
    getOrder.mockRejectedValue(new StoreError("user", "Order not found", {}));
    renderAt("/secret?order=BM-000000");
    expect(await screen.findByText(/O pagamento não foi concluído/)).toBeInTheDocument();
  });

  it("forgets the saved unpaid order once it is paid", async () => {
    localStorage.setItem("boldPendingOrder", "BM-ABC123");
    getOrder.mockResolvedValue({ reference: "BM-ABC123", status: "paid" });
    renderAt("/secret?order=BM-ABC123");
    await screen.findByText(/Pagamento confirmado/);
    expect(localStorage.getItem("boldPendingOrder")).toBeNull();
  });
});
