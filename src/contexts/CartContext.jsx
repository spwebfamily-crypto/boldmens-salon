import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { useLanguage } from "./LanguageContext";
import { useProducts } from "../hooks/useProducts";
import { createCheckout, StoreError } from "../lib/storeApi";
import { redirectTo } from "../lib/redirect";
import { readPendingOrder, savePendingOrder } from "../lib/pendingOrder";

const CART_KEY = "boldCart";
const MAX_PER_LINE = 5; // same limit as the server

const CartContext = createContext(null);

export const useCart = () => useContext(CartContext);

function readLines() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((l) => typeof l?.variantId === "string" && Number.isInteger(l.quantity) && l.quantity > 0)
      : [];
  } catch {
    return [];
  }
}

function writeLines(lines) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(lines));
  } catch {
    // storage unavailable (private mode); the cart still works for this visit
  }
}

// The cart lives in the browser as { variantId, quantity } lines. Names, prices, photos and stock
// always come from the server catalog; the server re-prices everything again at checkout.
export function CartProvider({ children }) {
  const { language } = useLanguage();
  const [lines, setLines] = useState(readLines);
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { products, retry } = useProducts(language, lines.length > 0 || isOpen);

  useEffect(() => writeLines(lines), [lines]);

  const variants = useMemo(() => {
    const map = new Map();
    for (const product of products) {
      for (const variant of product.variants) map.set(variant.id, { product, variant });
    }
    return map;
  }, [products]);

  const cart = useMemo(() => {
    const view = lines
      .filter((line) => variants.has(line.variantId))
      .map((line) => {
        const { product, variant } = variants.get(line.variantId);
        return {
          id: line.variantId,
          variantId: line.variantId,
          quantity: line.quantity,
          productName: product.name,
          size: variant.size,
          image: product.images[0] ?? null,
          linePrice: { amount: variant.price.amount * line.quantity, currencyCode: variant.price.currencyCode },
          quantityAvailable: variant.quantityAvailable,
        };
      });
    if (view.length === 0) return null;
    const warnings = [];
    if (view.some((l) => l.quantityAvailable === 0)) warnings.push({ code: "MERCHANDISE_OUT_OF_STOCK" });
    if (view.some((l) => l.quantityAvailable > 0 && l.quantity > l.quantityAvailable)) {
      warnings.push({ code: "MERCHANDISE_NOT_ENOUGH_STOCK" });
    }
    return {
      lines: view,
      warnings,
      totalQuantity: view.reduce((n, l) => n + l.quantity, 0),
      subtotal: { amount: view.reduce((sum, l) => sum + l.linePrice.amount, 0), currencyCode: "EUR" },
    };
  }, [lines, variants]);

  const setQuantity = useCallback(
    (variantId, quantity) => {
      const known = variants.get(variantId);
      const max = Math.min(MAX_PER_LINE, known ? known.variant.quantityAvailable : MAX_PER_LINE);
      const capped = Math.min(quantity, max);
      setError(capped < quantity ? new StoreError("stock", "Not enough stock", { variantId, quantityAvailable: max }) : null);
      setLines((prev) => {
        const rest = prev.filter((l) => l.variantId !== variantId);
        if (capped <= 0) return rest;
        const index = prev.findIndex((l) => l.variantId === variantId);
        const next = [...rest];
        next.splice(index === -1 ? next.length : index, 0, { variantId, quantity: capped });
        return next;
      });
      return capped === quantity;
    },
    [variants],
  );

  const addLine = useCallback(
    (variantId, quantity = 1) => {
      const current = lines.find((l) => l.variantId === variantId)?.quantity ?? 0;
      const ok = setQuantity(variantId, current + quantity);
      setIsOpen(true);
      return ok;
    },
    [lines, setQuantity],
  );

  const updateLine = useCallback((variantId, quantity) => setQuantity(variantId, quantity), [setQuantity]);
  const removeLine = useCallback((variantId) => setQuantity(variantId, 0), [setQuantity]);
  const clear = useCallback(() => setLines([]), []);

  const checkout = useCallback(
    async (customer) => {
      if (!cart) return false;
      setBusy(true);
      setError(null);
      try {
        const { url, reference } = await createCheckout({
          lines: cart.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
          customer,
          language,
          replaceReference: readPendingOrder(),
        });
        savePendingOrder(reference);
        redirectTo(url);
        return true;
      } catch (err) {
        if (err.kind === "already_paid" && err.details?.reference) {
          redirectTo(`/secret?order=${encodeURIComponent(err.details.reference)}`); // show the paid order
          return false;
        }
        setError(err);
        if (err.kind === "stock") retry(); // show the real stock again
        return false;
      } finally {
        setBusy(false);
      }
    },
    [cart, language, retry],
  );

  const value = useMemo(
    () => ({
      cart,
      isOpen,
      open: () => setIsOpen(true),
      close: () => {
        setIsOpen(false);
        setError(null);
      },
      addLine,
      updateLine,
      removeLine,
      checkout,
      clear,
      busy,
      error,
      clearError: () => setError(null),
    }),
    [cart, isOpen, addLine, updateLine, removeLine, checkout, clear, busy, error],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

CartProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
