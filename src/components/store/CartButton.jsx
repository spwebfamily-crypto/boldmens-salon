import PropTypes from "prop-types";
import { useLocation } from "react-router-dom";
import { useCart } from "../../contexts/CartContext";
import { useTranslation } from "../../contexts/LanguageContext";
import { isStoreEnabled } from "../../lib/features";

const SIZES = { sm: "h-9 w-9", lg: "h-11 w-11" };

function CartButton({ size = "sm" }) {
  const t = useTranslation();
  const { pathname } = useLocation();
  const { cart, open } = useCart();
  const count = cart?.totalQuantity ?? 0;

  if (!isStoreEnabled() || (pathname !== "/secret" && count === 0)) return null;

  return (
    <button
      type="button"
      onClick={open}
      aria-label={t.store.openCart}
      className={`relative flex ${SIZES[size]} items-center justify-center rounded-full border border-neutral-200 text-neutral-600 transition hover:text-orange-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-orange-400`}
    >
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M6 7h12l-1 13H7L6 7zm3 0V6a3 3 0 016 0v1"
        />
      </svg>
      {count > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-semibold text-white">
          {count}
        </span>
      )}
    </button>
  );
}

CartButton.propTypes = {
  size: PropTypes.oneOf(["sm", "lg"]),
};

export default CartButton;
