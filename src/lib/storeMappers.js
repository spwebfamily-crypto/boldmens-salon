// Pure converters from Shopify Storefront API shapes to the store's own objects.

const SIZE_OPTION = /^(size|tamanho|talla|размер)$/i;
const LOCALES = { PT: "pt-PT", EN: "en-IE", ES: "es-ES", RU: "ru-RU" };

function toMoney(price) {
  return { amount: Number(price.amount), currencyCode: price.currencyCode };
}

function sizeOf(selectedOptions = []) {
  const option = selectedOptions.find((o) => SIZE_OPTION.test(o.name));
  return option ? option.value : null;
}

function toImage(image, fallbackAlt) {
  return image ? { url: image.url, alt: image.altText ?? fallbackAlt } : null;
}

export function mapProduct(node) {
  const variants = node.variants.nodes.map((v) => ({
    id: v.id,
    size: sizeOf(v.selectedOptions),
    price: toMoney(v.price),
    available: v.availableForSale,
    quantityAvailable: v.quantityAvailable ?? null,
  }));

  const cheapest = variants.reduce((min, v) => (v.price.amount < min.price.amount ? v : min), variants[0]);

  return {
    id: node.id,
    handle: node.handle,
    name: node.title,
    category: node.productType,
    description: node.description,
    images: node.images.nodes.map((img) => toImage(img, node.title)),
    price: cheapest.price,
    variants,
    hasSizes: variants.some((v) => v.size !== null),
    soldOut: variants.every((v) => !v.available),
  };
}

export function mapCart(cart) {
  if (!cart) return null;

  return {
    id: cart.id,
    checkoutUrl: cart.checkoutUrl,
    totalQuantity: cart.totalQuantity,
    subtotal: toMoney(cart.cost.subtotalAmount),
    warnings: cart.warnings ?? [],
    lines: cart.lines.nodes.map((line) => ({
      id: line.id,
      quantity: line.quantity,
      variantId: line.merchandise.id,
      productName: line.merchandise.product.title,
      size: sizeOf(line.merchandise.selectedOptions),
      image: toImage(line.merchandise.image, line.merchandise.product.title),
      linePrice: toMoney(line.cost.totalAmount),
      quantityAvailable: line.merchandise.quantityAvailable ?? null,
    })),
  };
}

export function formatPrice(money, language) {
  return new Intl.NumberFormat(LOCALES[language] ?? LOCALES.PT, {
    style: "currency",
    currency: money.currencyCode,
  }).format(money.amount);
}
