import { useCallback, useEffect, useState } from "react";
import { getCollectionProducts } from "../lib/shopify";

export function useProducts(language) {
  const [state, setState] = useState({ products: [], loading: true, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    getCollectionProducts(language)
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
  }, [language, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { ...state, retry };
}
