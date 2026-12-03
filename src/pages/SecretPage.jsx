import { useState, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLanguage } from "../contexts/LanguageContext";
import { useProducts } from "../hooks/useProducts";
import ProductCard from "../components/store/ProductCard";
import ProductModal from "../components/store/ProductModal";
import StoreStatus from "../components/store/StoreStatus";
import FeaturedCard from "../components/store/FeaturedCard";
import ReelReveal from "../components/store/ReelReveal";
import OrderStatus from "../components/store/OrderStatus";
import { splitFeatured } from "../lib/featured";

function SecretPage() {
  const { language } = useLanguage();
  const { products, loading, error, retry } = useProducts(language);
  const [selectedId, setSelectedId] = useState(null);

  // Keep the open product in sync with re-fetched data (e.g. after a language switch).
  const selectedProduct = products.find((p) => p.id === selectedId) ?? null;
  const { featured, rest } = splitFeatured(products);

  return (
    <div className="min-h-screen bg-neutral-50 pt-20 dark:bg-black">
      {/* Coming back from SumUp: the payment result comes first, above the reel. */}
      <div className="container mx-auto max-w-7xl px-4">
        <OrderStatus />
      </div>
      <ReelReveal>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-12 text-center md:mb-16 lg:text-left"
        >
          <h1 className="text-5xl font-bold tracking-tighter text-neutral-900 dark:text-white md:text-7xl">BOLD COLLECTION</h1>
        </motion.div>

        {loading || error || products.length === 0 ? (
          <StoreStatus loading={loading} error={error} empty={products.length === 0} onRetry={retry} />
        ) : (
          <div className="space-y-16">
            {featured.length > 0 && (
              <div data-testid="featured-grid" className="grid grid-cols-1 gap-8 md:grid-cols-2">
                {featured.map((product) => (
                  <FeaturedCard
                    key={product.id}
                    product={product}
                    language={language}
                    onClick={() => setSelectedId(product.id)}
                  />
                ))}
              </div>
            )}
            {rest.length > 0 && (
              <div data-testid="product-grid" className="grid grid-cols-1 gap-8 md:grid-cols-2 xl:grid-cols-3">
                {rest.map((product, index) => (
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
        )}
      </ReelReveal>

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
