# Bold Collection online store — design

Date: 2026-11-09 · Status: awaiting review · Branch: `feature/bold-collection-store`

## Goal

Turn the `/secret` "Bold Collection" page from a WhatsApp showcase into a real online store:
customers pick products and sizes, pay online by card or MB WAY, and collect the order at the salon.

### Requirements (agreed)

| # | Requirement |
|---|-------------|
| R1 | Online payment by **card** (incl. Apple Pay / Google Pay) and **MB WAY**. |
| R2 | **Pickup at the salon only** (Rua 9 de Abril, 99, Estoril). No shipping. |
| R3 | Small stock per size; the store **must never oversell**. |
| R4 | Engine: **Shopify Basic** plan, with an MB WAY payment app (e.g. Mollie MB Way). |
| R5 | Catalog, prices and stock are managed by the developer in the **Shopify admin**. |
| R6 | Keep the site's existing **art direction** (black/white, orange accent, Poppins, rounded cards, small uppercase tracked labels). |
| R7 | Keep the site's **4 languages** (PT, EN, ES, RU). |
| R8 | Cart with multiple items per order. |

### Assumptions

- Clothing has sizes; stock is tracked per size (Shopify variant). Items without sizes (e.g. socks) have a single variant.
- Prices are in EUR, market Portugal only.
- The salon sees orders in the Shopify admin / Shopify mobile app and by email.

### Out of scope

Shipping, discount codes, customer accounts, per-product URLs/pages, an own backend or database.

## Architecture

No server of our own. The React site (static build on Hostinger) talks to Shopify directly from the
browser using the **Storefront API** with a **public Storefront access token** (read products + cart only).
Payment happens on **Shopify-hosted checkout**.

```
Site (React, Hostinger)                     Shopify (Basic)
/secret  ── products query ─────────►  Storefront API
Cart     ── cart mutations ─────────►  Cart API (cart stored by Shopify)
"Finalizar compra" ── redirect ─────►  Shopify Checkout (card, Apple/Google Pay,
                                        MB WAY via app; delivery = local pickup)
                                       ◄── order, stock deducted, emails
```

- **Product source:** a Shopify collection with handle `bold-collection`. Only products in it appear on the site.
- **Language/market:** every query and cart mutation uses `@inContext(country: PT, language: <PT|EN|ES|RU>)`.
  Product text is translated in Shopify (Translate & Adapt app). If a translation is missing, Shopify returns the default (PT).
- **Overselling protection (R3):** each variant has "Track quantity" on and "Continue selling when out of stock" off.
  Shopify enforces stock at checkout, which is the final guard against two buyers taking the last unit.
  The site additionally (a) disables sold-out sizes, (b) caps a line's quantity at `quantityAvailable`, and (c) shows cart warnings Shopify returns (e.g. not enough stock).
- **Pickup (R2):** Shopify "Local pickup" enabled for the salon location; shipping disabled. The checkout therefore only offers pickup.
- **Secrets:** only the public Storefront token is in the site build, via `VITE_SHOPIFY_STORE_DOMAIN` and `VITE_SHOPIFY_STOREFRONT_TOKEN`. No Admin API or payment keys in the repo.
- **API version:** pinned in one constant (current stable Storefront API version at implementation time).

## Data flow

1. `/secret` mounts → `useProducts(language)` fetches the `bold-collection` products: title, description, product type (shown as category), images, and variants with `id`, `title`, `selectedOptions`, `price`, `availableForSale`, `quantityAvailable`.
2. Customer opens a product → selects a size → **Adicionar ao carrinho**.
3. `CartContext.addLine(variantId)`:
   - no cart id in `localStorage` → `cartCreate` with the line and `buyerIdentity.countryCode = PT`; store the returned cart id;
   - cart id exists → `cartLinesAdd`.
   The returned cart (lines, quantities, cost, `checkoutUrl`, `warnings`) replaces local state.
4. Cart panel: `cartLinesUpdate` for − / +, `cartLinesRemove` for remove.
5. **Finalizar compra** → `window.location.assign(cart.checkoutUrl)`.
6. On load with a saved cart id → `cart(id)`; if Shopify returns `null` (expired or completed cart), clear the id and start empty.
7. Language change → products re-fetched in the new language; the cart is re-fetched with the new `@inContext` so line titles follow the language.

## UI (same art direction, route stays `/secret`)

- **Product grid:** existing cards (3:4 photo, category label, name) plus **price** under the name.
  Fully sold-out product: photo dimmed + small "Esgotado" label in the category-label style. Loading: grey placeholder cards in the same shape.
- **Product overlay:** existing black full-screen overlay and image gallery. Right column: category, name, price, short description,
  **size pills** (same style as the language pills; selected = orange; sold-out = disabled + struck through; hidden when the product has one variant),
  orange **Adicionar ao carrinho** button (replaces "Adquirir o seu"). After adding, the cart panel opens.
- **Cart button:** bag icon in the nav, same round bordered style as the theme toggle, orange count badge.
  Shown on `/secret` always; on other routes only when the cart has items. Present in both desktop and mobile nav.
- **Cart panel:** slides in from the right (full width on mobile), white / neutral-950 like the site.
  Lines: thumbnail, name, size, − / + quantity (+ disabled at `quantityAvailable`), line price, remove.
  Footer: subtotal, fixed note "Levantamento no salão — Rua 9 de Abril, 99, Estoril", orange **Finalizar compra** button.
  Closes on Escape, backdrop click and close button; focus is trapped while open (reuse the pattern in `src/components/Modal.jsx`).
- **Errors:** if products or cart calls fail, show a short message and a **Falar no WhatsApp** button (`https://wa.me/351912074656` with the translated collection message), so a sale is never blocked.
- **Missing configuration:** if the env vars are absent (e.g. local dev without a store), the page shows the error state instead of crashing.

## Code units

| Unit | Responsibility | Depends on |
|------|----------------|------------|
| `src/lib/shopify.js` | `storefrontFetch(query, variables)`; `getCollectionProducts(language)`; `createCart`, `getCart`, `addCartLines`, `updateCartLines`, `removeCartLines`. Throws a typed error on network/GraphQL/userErrors. | env vars, `fetch` |
| `src/lib/storeMappers.js` | Pure functions: Shopify product → `{ id, name, category, description, images, price, variants[{ id, size, price, available, quantityAvailable }], soldOut }`; cart → `{ id, lines, subtotal, checkoutUrl, warnings, totalQuantity }`; `formatPrice(amount, language)` (EUR). | — |
| `src/hooks/useProducts.js` | Load products for the current language; `{ products, loading, error, retry }`. | `shopify.js`, `storeMappers.js` |
| `src/contexts/CartContext.jsx` | Cart state, saved cart id (`localStorage`, try/catch), `addLine`, `updateLine`, `removeLine`, `isOpen`, `open`, `close`, `busy`, `error`. Provider wraps the app inside `LanguageProvider`. | `shopify.js`, `storeMappers.js`, `LanguageContext` |
| `src/components/store/ProductCard.jsx` | One grid card. | — |
| `src/components/store/ProductModal.jsx` | Overlay, gallery, size pills, add-to-cart. | `CartContext` |
| `src/components/store/CartButton.jsx` | Nav bag icon + count. | `CartContext`, router location |
| `src/components/store/CartDrawer.jsx` | Side panel, lines, subtotal, checkout redirect. | `CartContext` |
| `src/pages/SecretPage.jsx` | Composes title, grid, overlay; loading/error states. Hard-coded `products` array removed. | the above |
| `src/data/translations.js` | New `store` strings ×4 languages: add to cart, size, sold out, cart, empty cart, subtotal, checkout, pickup note, remove, error message, retry. | — |

`ProductCard` and `ProductModal` replace the inline `ProductCard` and overlay currently inside `SecretPage.jsx`.

## Shopify setup (done by the owner — Claude cannot create accounts or enter payment details)

1. Create the store (a free Shopify Partners development store is fine for building; switch to **Basic** before launch).
2. Create collection `bold-collection`; add products with size variants, price, photos, quantity per variant; Track quantity on, Continue selling when out of stock off.
   Claude can prepare a Shopify product CSV from the photos in `public/roupas/` with prices and stock left blank for the owner to fill.
   The CSV's image column must point at public URLs (the deployed site, e.g. `https://<domain>/roupas/...`); otherwise the owner uploads the photos in the Shopify admin.
3. Settings → Shipping and delivery: enable **Local pickup** at the salon; no shipping zones.
4. Install **Headless** channel → create a storefront → copy the public Storefront access token; enable the `unauthenticated_read_product_inventory` scope (needed for `quantityAvailable`).
5. Install **Mollie MB Way** (or equivalent MB WAY app) and connect a Mollie account; enable card payments (Shopify Payments).
6. Install **Translate & Adapt**; publish EN, ES, RU; translate product titles/descriptions.
7. Hostinger build env: `VITE_SHOPIFY_STORE_DOMAIN`, `VITE_SHOPIFY_STOREFRONT_TOKEN`. Local dev uses `.env.local` (git-ignored via `*.local`).

## Testing

- **Unit (Vitest, new dev dependency):** `storeMappers` (variants → sizes/sold-out, price formatting per language, cart mapping, warnings), `shopify.js` with mocked `fetch` (success, GraphQL errors, `userErrors`, network failure, missing env), `CartContext` behaviour (create vs add, expired cart id → reset).
- **Browser (against the development store):** product listing, sizes, sold-out size and product, add/update/remove, quantity cap, cart persists across reload, language switch (products + cart), error state with env vars removed, mobile 375px and desktop, light and dark.
- **Checkout payment tests (owner):** card and MB WAY in test mode, pickup-only delivery, stock decrement after a paid order. These run on Shopify's checkout domain and are performed by the owner.
- `npm run build`, `npm run lint`, `npm audit` clean.

## Risks

- **MB WAY app fees/approval:** Mollie account approval and per-transaction fees are separate from Shopify; must be live before launch.
- **Starter vs Basic:** headless access is only assumed on Basic or above; do not build on Starter.
- **Checkout language:** checkout text follows Shopify's published languages; if a language is not published, checkout falls back to PT.
- **Bundle size:** no Shopify SDK; plain `fetch` + GraphQL strings to avoid adding weight.
