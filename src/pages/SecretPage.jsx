import { useState, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "../contexts/LanguageContext";
import { useProducts } from "../hooks/useProducts";
import ProductCard from "../components/store/ProductCard";
import ProductModal from "../components/store/ProductModal";
import StoreStatus from "../components/store/StoreStatus";

function SecretPage() {
  const { language } = useLanguage();
  const { products, loading, error, retry } = useProducts(language);
  const [selectedId, setSelectedId] = useState(null);

  // Keep the open product in sync with re-fetched data (e.g. after a language switch).
  const selectedProduct = products.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="min-h-screen bg-neutral-50 pt-20 dark:bg-black">
      <div className="container mx-auto max-w-7xl px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-12 text-center md:mb-16"
        >
          <h1 className="text-5xl font-bold tracking-tighter text-neutral-900 dark:text-white md:text-8xl">BOLD COLLECTION</h1>
        </motion.div>

        {loading || error || products.length === 0 ? (
          <StoreStatus loading={loading} error={error} empty={products.length === 0} onRetry={retry} />
        ) : (
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {products.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                language={language}
                index={index}
                onClick={() => setSelectedId(product.id)}
              />
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedProduct && (
          <ProductModal
            key={selectedProduct.id}
            product={selectedProduct}
            language={language}
            onClose={() => setSelectedId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default memo(SecretPage);
