import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "../contexts/LanguageContext";
import { useProducts } from "../hooks/useProducts";
import SecretPage from "./SecretPage";

vi.mock("../hooks/useProducts", () => ({ useProducts: vi.fn() }));
vi.mock("../lib/storeApi", () => ({ getOrder: vi.fn().mockResolvedValue({ reference: "BM-ABC123", status: "paid" }) }));
vi.mock("../contexts/CartContext", () => ({ useCart: () => ({ addLine: vi.fn(), busy: false, clear: vi.fn() }) }));

const eur = (amount) => ({ amount, currencyCode: "EUR" });
const product = (handle, name) => ({
  id: handle,
  handle,
  name,
  category: "HEADWEAR",
  description: "",
  images: [{ url: `/${handle}.jpg`, alt: name }],
  price: eur(20),
  hasSizes: false,
  soldOut: false,
  variants: [{ id: `v-${handle}`, size: null, price: eur(20), available: true, quantityAvailable: 2 }],
});

function stubMatchMedia({ reducedMotion = false, desktop = false } = {}) {
  window.matchMedia = vi.fn((query) => ({
    matches: (query.includes("reduce") && reducedMotion) || (query.includes("min-width") && desktop),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function renderPage(products, path = "/secret") {
  useProducts.mockReturnValue({ products, loading: false, error: null, retry: vi.fn() });
  return render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <SecretPage />
      </MemoryRouter>
    </LanguageProvider>,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  localStorage.clear();
  stubMatchMedia();
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
  window.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

describe("SecretPage", () => {
  it("leads with the featured pieces in the owner's order", () => {
    renderPage([product("casaco-creme", "Casaco Creme"), product("bone-preto", "Boné Preto"), product("bone-creme", "Boné Creme")]);

    const featured = screen.getByTestId("featured-grid");
    const names = within(featured)
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(names).toEqual(["Boné Creme", "Boné Preto"]);
    expect(within(screen.getByTestId("product-grid")).getByText("Casaco Creme")).toBeInTheDocument();
  });

  it("shows no featured block when none of the featured pieces exist", () => {
    renderPage([product("t-shirt-preta", "T-shirt Preta")]);
    expect(screen.queryByTestId("featured-grid")).not.toBeInTheDocument();
    expect(screen.getByText("T-shirt Preta")).toBeInTheDocument();
  });

  it("keeps the store usable when the video fails to load", () => {
    renderPage([product("bone-creme", "Boné Creme")]);

    fireEvent.error(document.querySelector("video"));
    fireEvent.click(screen.getByText("Boné Creme"));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows the payment result above the reel when coming back from SumUp", async () => {
    renderPage([product("bone-creme", "Boné Creme")], "/secret?order=BM-ABC123");

    const banner = await screen.findByRole("status");
    const video = document.querySelector("video");
    expect(banner.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("does not autoplay the reel with reduced motion", () => {
    stubMatchMedia({ reducedMotion: true });
    renderPage([product("bone-creme", "Boné Creme")]);

    expect(document.querySelector("video").autoplay).toBe(false);
    expect(screen.getByRole("button", { name: "Reproduzir" })).toBeInTheDocument();
  });

  describe("with the store switched off (VITE_STORE_ENABLED is not true)", () => {
    beforeEach(() => {
      vi.stubEnv("VITE_STORE_ENABLED", "false");
    });

    it("shows the coming-soon message and the WhatsApp link instead of any product", () => {
      renderPage([product("bone-creme", "Boné Creme")]);

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("BOLD COLLECTION");
      expect(screen.getByText("A coleção estará disponível em breve.")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /whatsapp/i })).toBeInTheDocument();
      expect(screen.queryByText("Boné Creme")).not.toBeInTheDocument();
      expect(screen.queryByTestId("featured-grid")).not.toBeInTheDocument();
      expect(screen.queryByTestId("product-grid")).not.toBeInTheDocument();
    });

    it("never asks the server for the catalog", () => {
      renderPage([]);
      expect(useProducts).toHaveBeenCalledWith(expect.anything(), false);
    });

    it("ignores a payment return in the address: there is no store to confirm an order for", () => {
      renderPage([], "/secret?order=BM-ABC123");
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("still opens with the reel", () => {
      renderPage([]);
      expect(screen.getByTestId("reel-frame")).toBeInTheDocument();
    });
  });
});
