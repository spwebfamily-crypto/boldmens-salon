import { useCallback, useEffect, useState } from "react";
import { getProducts } from "../lib/storeApi";

// Loads the store catalog (prices and stock come from the server). Pass enabled=false to skip
// loading, e.g. while the cart is empty on pages that do not show products.
export function useProducts(language, enabled = true) {
  const [state, setState] = useState({ products: [], loading: enabled, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState((prev) => ({ ...prev, loading: false }));
      return undefined;
    }
    let current = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    getProducts(language)
      .then((products) => {
        if (current) setState({ products, loading: false, error: null });
      })
      .catch((error) => {
        if (current) setState({ products: [], loading: false, error });
      });

    // A newer language or retry supersedes this request.
    return () => {
      current = false;
    };
  }, [language, attempt, enabled]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { ...state, retry };
}
