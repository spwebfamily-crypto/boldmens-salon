import PropTypes from "prop-types";

const money = PropTypes.shape({ amount: PropTypes.number.isRequired, currencyCode: PropTypes.string.isRequired });

// Shape produced by mapProduct in src/lib/storeMappers.js.
export const productShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  category: PropTypes.string,
  description: PropTypes.string,
  images: PropTypes.arrayOf(PropTypes.shape({ url: PropTypes.string.isRequired, alt: PropTypes.string })).isRequired,
  price: money.isRequired,
  hasSizes: PropTypes.bool.isRequired,
  soldOut: PropTypes.bool.isRequired,
  variants: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      size: PropTypes.string,
      price: money.isRequired,
      available: PropTypes.bool.isRequired,
      quantityAvailable: PropTypes.number,
    }),
  ).isRequired,
});
