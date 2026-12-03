import { memo, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "../../contexts/LanguageContext";
import { formatPrice } from "../../lib/storeMappers";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { productShape } from "./productShape";

// Large card for the featured pieces: second photo on hover (desktop), swipe strip on touch screens.
function FeaturedCard({ product, language, onClick }) {
  const t = useTranslation();
  const touch = useMediaQuery("(hover: none)");
  const [showSecond, setShowSecond] = useState(false);
  const [first, second] = product.images;
  const dim = product.soldOut ? "opacity-50" : "";

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setShowSecond(true)}
      onMouseLeave={() => setShowSecond(false)}
      className="group block w-full text-left focus-visible:outline-none"
    >
      <div className="relative mb-5 aspect-[4/5] overflow-hidden rounded-[32px] bg-neutral-200 ring-orange-500 group-focus-visible:ring-2 dark:bg-neutral-900">
        {touch && product.images.length > 1 ? (
          <div className="flex h-full snap-x snap-mandatory overflow-x-auto">
            {product.images.map((img) => (
              <img
                key={img.url}
                src={img.url}
                alt={img.alt}
                className={`h-full w-full flex-none snap-center object-cover ${dim}`}
                loading="lazy"
              />
            ))}
          </div>
        ) : (
          first && (
            <>
              <img
                data-testid={showSecond && second ? undefined : "featured-image"}
                src={first.url}
                alt={first.alt}
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${dim}`}
                loading="lazy"
              />
              {second && (
                <img
                  data-testid={showSecond ? "featured-image" : undefined}
                  src={second.url}
                  alt={second.alt}
                  aria-hidden={!showSecond}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${dim} ${
                    showSecond ? "opacity-100" : "opacity-0"
                  }`}
                  loading="lazy"
                />
              )}
            </>
          )
        )}
      </div>
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-[0.3em] text-neutral-500 dark:text-neutral-400">
          {product.soldOut ? t.store.soldOut : product.category}
        </p>
        <h3 className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">{product.name}</h3>
        <p className="text-lg text-neutral-600 dark:text-neutral-400">{formatPrice(product.price, language)}</p>
      </div>
    </button>
  );
}

FeaturedCard.propTypes = {
  product: productShape.isRequired,
  language: PropTypes.oneOf(["PT", "EN", "ES", "RU"]).isRequired,
  onClick: PropTypes.func.isRequired,
};

export default memo(FeaturedCard);
