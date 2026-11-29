import { useRef, useState } from "react";
import PropTypes from "prop-types";
import { motion } from "framer-motion";
import { useCart } from "../../contexts/CartContext";
import { useTranslation } from "../../contexts/LanguageContext";
import { formatPrice } from "../../lib/storeMappers";
import { productShape } from "./productShape";
import WhatsAppLink from "./WhatsAppLink";
import { useDialog } from "../../hooks/useDialog";

function ProductModal({ product, language, onClose }) {
  const t = useTranslation();
  const { addLine, busy } = useCart();
  const [imageIndex, setImageIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const dialogRef = useRef(null);
  useDialog(true, onClose, dialogRef);
  const [variantId, setVariantId] = useState(product.hasSizes ? null : product.variants[0]?.id ?? null);

  const selected = product.variants.find((v) => v.id === variantId);
  const canAdd = Boolean(selected?.available) && !busy;
  const image = product.images[imageIndex];

  const handleAdd = async () => {
    if (!selected) return;
    setFailed(false);
    const ok = await addLine(selected.id);
    if (ok) onClose();
    else setFailed(true);
  };

  return (
    <motion.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/95 p-4"
    >
      <button
        type="button"
        onClick={onClose}
        className="fixed right-4 top-4 z-10 text-4xl text-white transition hover:text-neutral-400 md:right-8 md:top-8"
        aria-label={t.close}
      >
        ×
      </button>

      <motion.div
        className="mx-auto my-auto grid w-full max-w-5xl items-center gap-8 md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-neutral-900 shadow-2xl">
          {image && (
            <motion.img
              key={imageIndex}
              src={image.url}
              alt={image.alt}
              className="h-full w-full object-cover"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              width="600"
              height="800"
            />
          )}
          {product.images.length > 1 && (
            <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
              {product.images.map((img, idx) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setImageIndex(idx)}
                  className={`h-2 rounded-full transition ${idx === imageIndex ? "w-8 bg-orange-500" : "w-2 bg-white/40"}`}
                  aria-label={`${product.name} ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-center space-y-6 px-4 text-white">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.3em] text-neutral-400">{product.category}</p>
            <h2 className="mb-4 text-4xl font-bold tracking-tighter text-orange-500 dark:text-orange-400 md:text-6xl">
              {product.name}
            </h2>
            <p className="text-xl font-semibold text-white">{formatPrice(selected?.price ?? product.price, language)}</p>
          </div>

          {product.description && <p className="max-w-md text-sm leading-relaxed text-neutral-300">{product.description}</p>}

          {product.hasSizes && (
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">{variantId ? t.store.size : t.store.chooseSize}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t.store.size}>
                {product.variants.map((v) => {
                  const isSelected = v.id === variantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={!v.available}
                      aria-pressed={isSelected}
                      onClick={() => setVariantId(v.id)}
                      className={`min-w-[3rem] rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition ${
                        isSelected
                          ? "border-orange-500 bg-orange-500 text-white"
                          : "border-neutral-700 text-neutral-300 hover:border-orange-500 hover:text-orange-500"
                      } disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 disabled:hover:border-neutral-700 disabled:hover:text-neutral-300`}
                    >
                      {v.size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleAdd}
            disabled={!canAdd}
            className="inline-flex w-fit items-center justify-center rounded-full bg-orange-500 px-8 py-4 text-sm font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-orange-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 dark:bg-orange-600 dark:hover:bg-orange-700"
          >
            {product.soldOut ? t.store.soldOut : t.store.addToCart}
          </button>

          {failed && (
            <div className="space-y-4" role="alert">
              <p className="text-sm text-orange-400">{t.store.cartError}</p>
              <WhatsAppLink />
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

ProductModal.propTypes = {
  product: productShape.isRequired,
  language: PropTypes.oneOf(["PT", "EN", "ES", "RU"]).isRequired,
  onClose: PropTypes.func.isRequired,
};

export default ProductModal;
