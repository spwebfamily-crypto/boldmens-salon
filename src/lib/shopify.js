// The only module that talks to Shopify. Uses the public Storefront API token,
// never an Admin key. Returns objects already mapped by storeMappers.
import { mapProduct, mapCart } from "./storeMappers";

export const SHOPIFY_API_VERSION = "2026-10";
const COLLECTION_HANDLE = "bold-collection";

export class ShopifyError extends Error {
  constructor(kind, message, details) {
    super(message);
    this.name = "ShopifyError";
    this.kind = kind; // "config" | "network" | "graphql" | "user"
    this.details = details;
  }
}

const PRODUCT_FIELDS = `
  id handle title description productType
  images(first: 6) { nodes { url altText } }
  variants(first: 20) {
    nodes {
      id title availableForSale quantityAvailable
      selectedOptions { name value }
      price { amount currencyCode }
    }
  }
`;

const CART_FIELDS = `
  id checkoutUrl totalQuantity
  cost { subtotalAmount { amount currencyCode } }
  warnings { code message }
  lines(first: 50) {
    nodes {
      id quantity
      cost { totalAmount { amount currencyCode } }
      merchandise {
        ... on ProductVariant {
          id title quantityAvailable
          selectedOptions { name value }
          image { url altText }
          product { title }
        }
      }
    }
  }
`;

const CONTEXT = "@inContext(country: PT, language: $language)";

function getConfig() {
  const domain = import.meta.env.VITE_SHOPIFY_STORE_DOMAIN;
  const token = import.meta.env.VITE_SHOPIFY_STOREFRONT_TOKEN;
  if (!domain || !token) {
    throw new ShopifyError("config", "Shopify store is not configured");
  }
  return { domain, token };
}

async function storefrontFetch(query, variables) {
  const { domain, token } = getConfig();

  let response;
  try {
    response = await fetch(`https://${domain}/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": token,
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch (error) {
    throw new ShopifyError("network", "Could not reach Shopify", error);
  }

  if (!response.ok) {
    throw new ShopifyError("network", `Shopify responded ${response.status}`);
  }

  const body = await response.json();
  if (body.errors?.length) {
    throw new ShopifyError("graphql", body.errors[0].message, body.errors);
  }
  return body.data;
}

async function cartMutation(field, signature, args, variables) {
  const query = `mutation ${field}(${signature}, $language: LanguageCode) ${CONTEXT} {
    ${field}(${args}) { cart { ${CART_FIELDS} } userErrors { field message } }
  }`;
  const data = await storefrontFetch(query, variables);
  const { cart, userErrors } = data[field];
  if (userErrors?.length) {
    throw new ShopifyError("user", userErrors[0].message, userErrors);
  }
  return mapCart(cart);
}

export async function getCollectionProducts(language) {
  const query = `query Collection($handle: String!, $language: LanguageCode) ${CONTEXT} {
    collection(handle: $handle) { products(first: 50) { nodes { ${PRODUCT_FIELDS} } } }
  }`;
  const data = await storefrontFetch(query, { handle: COLLECTION_HANDLE, language });
  return (data.collection?.products.nodes ?? []).map(mapProduct);
}

export async function getCart(cartId, language) {
  const query = `query Cart($cartId: ID!, $language: LanguageCode) ${CONTEXT} {
    cart(id: $cartId) { ${CART_FIELDS} }
  }`;
  const data = await storefrontFetch(query, { cartId, language });
  return mapCart(data.cart);
}

export function createCart(lines, language) {
  return cartMutation("cartCreate", "$input: CartInput!", "input: $input", {
    input: { lines, buyerIdentity: { countryCode: "PT" } },
    language,
  });
}

export function addCartLines(cartId, lines, language) {
  return cartMutation("cartLinesAdd", "$cartId: ID!, $lines: [CartLineInput!]!", "cartId: $cartId, lines: $lines", {
    cartId,
    lines,
    language,
  });
}

export function updateCartLines(cartId, lines, language) {
  return cartMutation(
    "cartLinesUpdate",
    "$cartId: ID!, $lines: [CartLineUpdateInput!]!",
    "cartId: $cartId, lines: $lines",
    { cartId, lines, language },
  );
}

export function removeCartLines(cartId, lineIds, language) {
  return cartMutation("cartLinesRemove", "$cartId: ID!, $lineIds: [ID!]!", "cartId: $cartId, lineIds: $lineIds", {
    cartId,
    lineIds,
    language,
  });
}
