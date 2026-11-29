import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useLanguage } from "./LanguageContext";
import { getCart, createCart, addCartLines, updateCartLines, removeCartLines } from "../lib/shopify";

const CART_ID_KEY = "boldCartId";

const CartContext = createContext(null);

export const useCart = () => useContext(CartContext);

function readCartId() {
  try {
    return localStorage.getItem(CART_ID_KEY);
  } catch {
    return null;
  }
}

function writeCartId(id) {
  try {
    if (id) localStorage.setItem(CART_ID_KEY, id);
    else localStorage.removeItem(CART_ID_KEY);
  } catch {
    // storage unavailable (private mode); the cart still works for this visit
  }
}

export function CartProvider({ children }) {
  const { language } = useLanguage();
  const [cart, setCart] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const cartIdRef = useRef(readCartId());

  const applyCart = useCallback((next) => {
    cartIdRef.current = next?.id ?? null;
    writeCartId(cartIdRef.current);
    setCart(next);
  }, []);

  // Load the saved cart, and reload it whenever the language changes so line names follow it.
  // Also reload when the page is restored from the back/forward cache (e.g. Back after checkout),
  // so a cart that was just paid is dropped instead of shown again.
  useEffect(() => {
    let cancelled = false;

    const load = () => {
      const id = cartIdRef.current;
      if (!id) return;
      getCart(id, language)
        .then((loaded) => {
          if (!cancelled) applyCart(loaded);
        })
        .catch((err) => {
          if (!cancelled && err.kind !== "config") setError(err);
        });
    };

    const onPageShow = (event) => {
      if (event.persisted) load();
    };

    load();
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [language, applyCart]);

  const run = useCallback(
    async (operation) => {
      setBusy(true);
      setError(null);
      try {
        applyCart(await operation());
        return true;
      } catch (err) {
        if (err.kind === "missing_cart") {
          // The saved cart was completed or expired: start over with an empty cart, no error.
          applyCart(null);
        } else {
          setError(err);
        }
        return false;
      } finally {
        setBusy(false);
      }
    },
    [applyCart],
  );

  const addLine = useCallback(
    async (variantId, quantity = 1) => {
      const lines = [{ merchandiseId: variantId, quantity }];
      const ok = await run(async () => {
        const id = cartIdRef.current;
        if (!id) return createCart(lines, language);
        try {
          return await addCartLines(id, lines, language);
        } catch (err) {
          if (err.kind === "missing_cart") return createCart(lines, language);
          throw err;
        }
      });
      if (ok) setIsOpen(true);
      return ok;
    },
    [run, language],
  );

  const removeLine = useCallback(
    (lineId) => run(() => removeCartLines(cartIdRef.current, [lineId], language)),
    [run, language],
  );

  const updateLine = useCallback(
    (lineId, quantity) =>
      quantity <= 0 ? removeLine(lineId) : run(() => updateCartLines(cartIdRef.current, [{ id: lineId, quantity }], language)),
    [run, removeLine, language],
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
      busy,
      error,
      clearError: () => setError(null),
    }),
    [cart, isOpen, addLine, updateLine, removeLine, busy, error],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

CartProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
