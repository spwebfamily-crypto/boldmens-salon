import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LanguageProvider } from "../../contexts/LanguageContext";
import { useCart } from "../../contexts/CartContext";
import ProductModal from "./ProductModal";

vi.mock("../../contexts/CartContext", () => ({ useCart: vi.fn() }));

const eur = (amount) => ({ amount, currencyCode: "EUR" });

const sized = {
  id: "p1",
  handle: "casaco-creme",
  name: "Casaco Creme",
  category: "OUTERWEAR",
  description: "Casaco em algodão.",
  images: [{ url: "/a.jpg", alt: "Casaco Creme" }],
  price: eur(25),
  hasSizes: true,
  soldOut: false,
  variants: [
    { id: "vS", size: "S", price: eur(25), available: true, quantityAvailable: 2 },
    { id: "vM", size: "M", price: eur(25), available: false, quantityAvailable: 0 },
  ],
};

const single = {
  ...sized,
  id: "p2",
  name: "Meias Bold",
  hasSizes: false,
  variants: [{ id: "vOnly", size: null, price: eur(12), available: true, quantityAvailable: 5 }],
  price: eur(12),
};

let addLine;

beforeEach(() => {
  localStorage.clear();
  addLine = vi.fn().mockResolvedValue(true);
  useCart.mockReturnValue({ addLine, busy: false });
});

function renderModal(product, onClose = vi.fn()) {
  render(
    <LanguageProvider>
      <ProductModal product={product} language="PT" onClose={onClose} />
    </LanguageProvider>,
  );
  return onClose;
}

describe("ProductModal", () => {
  it("disables sold-out sizes and adds the chosen size", async () => {
    renderModal(sized);
    const add = screen.getByRole("button", { name: "Adicionar ao carrinho" });

    expect(screen.getByRole("button", { name: "M" })).toBeDisabled();
    expect(add).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "S" }));
    expect(add).toBeEnabled();
    await userEvent.click(add);

    expect(addLine).toHaveBeenCalledWith("vS");
  });

  it("adds a product without sizes directly", async () => {
    renderModal(single);

    expect(screen.queryByRole("button", { name: "S" })).not.toBeInTheDocument();
    const add = screen.getByRole("button", { name: "Adicionar ao carrinho" });
    expect(add).toBeEnabled();
    await userEvent.click(add);

    expect(addLine).toHaveBeenCalledWith("vOnly");
  });

  it("closes itself once the item is in the cart", async () => {
    const onClose = renderModal(single);

    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("stays open and offers WhatsApp when adding fails", async () => {
    addLine.mockResolvedValue(false);
    const onClose = renderModal(single);

    await userEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Não foi possível atualizar o carrinho.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Falar no WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/351912074656"),
    );
  });

  it("is a modal dialog that takes focus and closes on Escape", async () => {
    const onClose = renderModal(sized);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);

    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the price in the page language", () => {
    renderModal(sized);
    expect(screen.getByText((text) => text.replace(/\s/g, " ") === "25,00 €")).toBeInTheDocument();
  });
});
