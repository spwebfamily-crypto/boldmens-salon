import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "../../contexts/LanguageContext";
import { useCart } from "../../contexts/CartContext";
import CartDrawer from "./CartDrawer";
import CartButton from "./CartButton";

vi.mock("../../contexts/CartContext", () => ({ useCart: vi.fn() }));

const eur = (amount) => ({ amount, currencyCode: "EUR" });

const line = (overrides) => ({
  id: "l1",
  quantity: 1,
  variantId: "v1",
  productName: "Casaco Creme",
  size: "M",
  image: { url: "/a.jpg", alt: "Casaco Creme" },
  linePrice: eur(25),
  quantityAvailable: 5,
  ...overrides,
});

const cart = (overrides = {}) => ({
  id: "cart1",
  checkoutUrl: "https://shop.example.com/checkout/c1",
  totalQuantity: 3,
  subtotal: eur(45),
  warnings: [],
  lines: [line(), line({ id: "l2", productName: "Boné Creme", size: null, quantity: 2, quantityAvailable: 2, linePrice: eur(20) })],
  ...overrides,
});

const euros = (value) => (text) => text.replace(/\s/g, " ") === value;

function mockCart(overrides = {}) {
  const value = {
    cart: cart(),
    isOpen: true,
    open: vi.fn(),
    close: vi.fn(),
    updateLine: vi.fn().mockResolvedValue(true),
    removeLine: vi.fn().mockResolvedValue(true),
    checkout: vi.fn().mockResolvedValue(true),
    busy: false,
    error: null,
    ...overrides,
  };
  useCart.mockReturnValue(value);
  return value;
}

function renderWith(ui, path = "/secret") {
  return render(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </LanguageProvider>,
  );
}

const row = (name) => screen.getByText(name).closest("li");

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CartDrawer", () => {
  it("lists every line with size, price and the subtotal", () => {
    mockCart();
    renderWith(<CartDrawer />);

    expect(within(row("Casaco Creme")).getByText("M")).toBeInTheDocument();
    expect(within(row("Casaco Creme")).getByText(euros("25,00 €"))).toBeInTheDocument();
    expect(within(row("Boné Creme")).getByText(euros("20,00 €"))).toBeInTheDocument();
    expect(screen.getByText(euros("45,00 €"))).toBeInTheDocument();
    expect(screen.getByText("Levantamento no salão — Rua 9 de Abril, 99, Estoril")).toBeInTheDocument();
  });

  it("does not let quantity go above the stock left", () => {
    mockCart();
    renderWith(<CartDrawer />);

    expect(within(row("Boné Creme")).getByRole("button", { name: "Aumentar quantidade" })).toBeDisabled();
    expect(within(row("Casaco Creme")).getByRole("button", { name: "Aumentar quantidade" })).toBeEnabled();
  });

  it("changes and removes lines", async () => {
    const api = mockCart();
    renderWith(<CartDrawer />);

    await userEvent.click(within(row("Casaco Creme")).getByRole("button", { name: "Aumentar quantidade" }));
    expect(api.updateLine).toHaveBeenCalledWith("l1", 2);

    await userEvent.click(within(row("Boné Creme")).getByRole("button", { name: "Diminuir quantidade" }));
    expect(api.updateLine).toHaveBeenCalledWith("l2", 1);

    await userEvent.click(within(row("Casaco Creme")).getByRole("button", { name: "Remover" }));
    expect(api.removeLine).toHaveBeenCalledWith("l1");
  });

  it("explains a stock warning", () => {
    mockCart({ cart: cart({ warnings: [{ code: "MERCHANDISE_NOT_ENOUGH_STOCK", message: "low" }] }) });
    renderWith(<CartDrawer />);
    expect(screen.getByText("Só restam as unidades indicadas deste artigo.")).toBeInTheDocument();
  });

  it("shows a cart error with a WhatsApp fallback", () => {
    mockCart({ error: { kind: "network" } });
    renderWith(<CartDrawer />);
    expect(screen.getByText("Não foi possível atualizar o carrinho.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Falar no WhatsApp" })).toBeInTheDocument();
  });

  it("explains when an item sold out while adding it", () => {
    mockCart({ cart: cart({ warnings: [{ code: "MERCHANDISE_OUT_OF_STOCK", message: "out", target: "l9" }] }) });
    renderWith(<CartDrawer />);
    expect(screen.getByText("Este artigo esgotou entretanto e não foi adicionado.")).toBeInTheDocument();
  });

  it("gives focus back to what was focused before it opened", () => {
    const api = mockCart({ isOpen: false });
    const { rerender } = render(
      <LanguageProvider>
        <MemoryRouter initialEntries={["/secret"]}>
          <button type="button">trigger</button>
          <CartDrawer />
        </MemoryRouter>
      </LanguageProvider>,
    );
    const trigger = screen.getByRole("button", { name: "trigger" });
    trigger.focus();

    useCart.mockReturnValue({ ...api, isOpen: true });
    rerender(
      <LanguageProvider>
        <MemoryRouter initialEntries={["/secret"]}>
          <button type="button">trigger</button>
          <CartDrawer />
        </MemoryRouter>
      </LanguageProvider>,
    );
    expect(trigger).not.toHaveFocus();

    useCart.mockReturnValue({ ...api, isOpen: false });
    rerender(
      <LanguageProvider>
        <MemoryRouter initialEntries={["/secret"]}>
          <button type="button">trigger</button>
          <CartDrawer />
        </MemoryRouter>
      </LanguageProvider>,
    );
    expect(trigger).toHaveFocus();
  });

  it("collects the contact details and starts the SumUp payment", async () => {
    const api = mockCart();
    renderWith(<CartDrawer />);

    await userEvent.type(screen.getByLabelText("Nome"), "Rui Costa");
    await userEvent.type(screen.getByLabelText("Email"), "rui@example.test");
    await userEvent.type(screen.getByLabelText("Telefone"), "+351 912 000 000");
    await userEvent.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(api.checkout).toHaveBeenCalledWith({ name: "Rui Costa", email: "rui@example.test", phone: "+351 912 000 000" });
  });

  it("asks for valid contact details before paying", async () => {
    const api = mockCart();
    renderWith(<CartDrawer />);

    await userEvent.type(screen.getByLabelText("Email"), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: "Finalizar compra" }));

    expect(api.checkout).not.toHaveBeenCalled();
    expect(screen.getByText("Preencha o nome, um email válido e o telefone.")).toBeInTheDocument();
  });

  it("tells the customer they pay securely on SumUp", () => {
    mockCart();
    renderWith(<CartDrawer />);
    expect(screen.getByText("Pagamento seguro na SumUp: cartão, Apple Pay ou Google Pay.")).toBeInTheDocument();
  });

  it("shows the empty state and blocks checkout without a cart", () => {
    mockCart({ cart: null });
    renderWith(<CartDrawer />);

    expect(screen.getByText("O seu carrinho está vazio.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finalizar compra" })).toBeDisabled();
  });

  it("closes on Escape", async () => {
    const api = mockCart();
    renderWith(<CartDrawer />);

    await userEvent.keyboard("{Escape}");

    expect(api.close).toHaveBeenCalled();
  });

  it("renders nothing while closed", () => {
    mockCart({ isOpen: false });
    renderWith(<CartDrawer />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("CartButton", () => {
  it("is hidden outside the store when the cart is empty", () => {
    mockCart({ cart: null, isOpen: false });
    renderWith(<CartButton />, "/");
    expect(screen.queryByRole("button", { name: "Abrir carrinho" })).not.toBeInTheDocument();
  });

  it("is always shown in the store", () => {
    mockCart({ cart: null, isOpen: false });
    renderWith(<CartButton />, "/secret");
    expect(screen.getByRole("button", { name: "Abrir carrinho" })).toBeInTheDocument();
  });

  it("shows the item count anywhere once the cart has items, and opens the drawer", async () => {
    const api = mockCart({ cart: cart({ totalQuantity: 2 }), isOpen: false });
    renderWith(<CartButton />, "/");

    const button = screen.getByRole("button", { name: "Abrir carrinho" });
    expect(within(button).getByText("2")).toBeInTheDocument();
    await userEvent.click(button);
    expect(api.open).toHaveBeenCalled();
  });
});

describe("with the store switched off (VITE_STORE_ENABLED is not true)", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_STORE_ENABLED", "false");
  });

  it("the drawer stays closed and empty even if something asks to open it", () => {
    mockCart({ isOpen: true });
    const { container } = renderWith(<CartDrawer />);
    expect(container).toBeEmptyDOMElement();
  });

  it("the cart button is gone in the collection, even with items left over from an earlier visit", () => {
    mockCart({ isOpen: false });
    const { container } = renderWith(<CartButton />, "/secret");
    expect(container).toBeEmptyDOMElement();
  });
});
