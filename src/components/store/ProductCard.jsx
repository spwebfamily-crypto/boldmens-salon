import { memo } from "react";
import PropTypes from "prop-types";
import { motion } from "framer-motion";
import { useTranslation } from "../../contexts/LanguageContext";
import { formatPrice } from "../../lib/storeMappers";
import { productShape } from "./productShape";

function ProductCard({ product, language, onClick, index = 0 }) {
  const t = useTranslation();
  const image = product.images[0];

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.4 }}
      onClick={onClick}
      className="group block w-full cursor-pointer text-left focus-visible:outline-none"
    >
      <div className="relative mb-4 aspect-[3/4] overflow-hidden rounded-2xl bg-neutral-200 ring-orange-500 group-focus-visible:ring-2 dark:bg-neutral-900">
        {image && (
          <img
            src={image.url}
            alt={image.alt}
            className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              product.soldOut ? "opacity-50" : ""
            }`}
            loading="lazy"
            width="400"
            height="533"
          />
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors duration-300 group-hover:bg-black/10" />
      </div>
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400">
          {product.soldOut ? t.store.soldOut : product.category}
        </p>
        <h3 className="text-lg font-semibold tracking-tight text-neutral-900 dark:text-white">{product.name}</h3>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{formatPrice(product.price, language)}</p>
      </div>
    </motion.button>
  );
}

ProductCard.propTypes = {
  product: productShape.isRequired,
  language: PropTypes.oneOf(["PT", "EN", "ES", "RU"]).isRequired,
  onClick: PropTypes.func.isRequired,
  index: PropTypes.number,
};

export default memo(ProductCard);
