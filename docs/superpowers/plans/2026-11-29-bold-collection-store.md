# Bold Collection Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `/secret` into a Shopify-backed store: products with sizes and live stock, a cart, and redirect to Shopify checkout (card + MB WAY, pickup at the salon).

**Architecture:** No own server. The React site calls the Shopify **Storefront API** from the browser with a public token. `src/lib/shopify.js` is the only module that talks to Shopify and returns already-mapped objects; `CartContext` owns cart state; small presentational components render the store in the site's existing style.

**Tech Stack:** React 18, Vite 7, Tailwind 3, framer-motion 12, Shopify Storefront API (GraphQL over `fetch`, no SDK), Vitest 5 + jsdom + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-09-bold-collection-store-design.md`

## Global Constraints

- Branch: `feature/bold-collection-store`. Commit after every task; never push.
- No Shopify SDK and no new runtime dependencies. Test-only devDependencies: `vitest@^5.1.0`, `jsdom@^31.0.0`, `@testing-library/react@^16.3.3`, `@testing-library/jest-dom@^7.0.1`, `@testing-library/user-event@^14.6.8`.
- Env vars (exact names): `VITE_SHOPIFY_STORE_DOMAIN`, `VITE_SHOPIFY_STOREFRONT_TOKEN`. Only the public Storefront token is ever used.
- Storefront API version: one constant `SHOPIFY_API_VERSION = "2026-10"` in `src/lib/shopify.js` (confirm it is listed as stable on shopify.dev/docs/api/usage/versioning before Task 2; use the newest stable if not).
- Collection handle: `bold-collection`. Context on every query/mutation: `@inContext(country: PT, language: $language)`; site language codes `PT | EN | ES | RU` map 1:1 to Shopify `LanguageCode`.
- Currency EUR; delivery is Shopify Local pickup only (configured in Shopify, nothing in code).
- Cart id key in `localStorage`: `boldCartId`. Every `localStorage` access wrapped in try/catch.
- Art direction is fixed (see memory/spec): black/white + orange (`orange-500/600`), Poppins, `rounded-full` pills, `rounded-2xl`/`rounded-[32px]` cards, `text-xs uppercase tracking-[0.3em]` labels, no glows, no gradients, no pulsing.
- Route stays `/secret`; WhatsApp number `351912074656`; fallback message `t.secret.whatsappMessage`.
- All new user-facing copy lives in `src/data/translations.js` under `store` for PT, EN, ES, RU (Task 5 table).

## Review Focus

1. **Stale cart id** (cart completed after checkout, or expired): `getCart` returns `null` → id removed, cart empty, no error shown. Test in Task 3.
2. **Missing env vars** (local dev, or Hostinger build without them): products load fails with `ShopifyError` kind `"config"` → page shows the error state with WhatsApp button, never a crash. Tests in Tasks 2 and 4.
3. **Quantity beyond stock** (`+` on the last unit, or Shopify returns a `NOT_ENOUGH_STOCK` / `MERCHANDISE_NOT_ENOUGH_STOCK` warning): `+` disabled at `quantityAvailable`, warning text shown in the drawer. Test in Task 6.
4. **Product with one "Default Title" variant** (meias, bonés): no size pills; add-to-cart enabled immediately and adds that variant. Tests in Tasks 1 and 5.
5. **Language switch with items in the cart:** cart re-fetched with the new language so line names change. Test in Task 3.

---

### Task 1: Test tooling + pure mappers

**Files:**
- Modify: `package.json` (add `"test": "vitest run"`, devDependencies above), `vite.config.js` (add `test` block)
- Create: `src/test/setup.js`, `src/lib/storeMappers.js`, `src/lib/storeMappers.test.js`

**Interfaces:**
- Produces (all pure, exported from `src/lib/storeMappers.js`):
  - `mapProduct(node) -> Product` where `Product = { id, handle, name, category, description, images: [{ url, alt }], price: Money, variants: Variant[], hasSizes: boolean, soldOut: boolean }`, `Variant = { id, size: string|null, price: Money, available: boolean, quantityAvailable: number|null }`, `Money = { amount: number, currencyCode: string }`.
  - `mapCart(cart) -> Cart|null` where `Cart = { id, checkoutUrl, totalQuantity, subtotal: Money, lines: CartLine[], warnings: [{ code, message }] }`, `CartLine = { id, quantity, variantId, productName, size: string|null, image: {url, alt}|null, linePrice: Money, quantityAvailable: number|null }`.
  - `formatPrice(money: Money, language: "PT"|"EN"|"ES"|"RU") -> string` using `Intl.NumberFormat` with locales `pt-PT | en-IE | es-ES | ru-RU`, `style: "currency"`.
- Input shapes are the GraphQL fragments defined in Task 2 (`PRODUCT_FIELDS`, `CART_FIELDS`); amounts arrive as strings and are converted with `Number()`.

- [ ] **Step 1: Install tooling.** `npm install -D vitest@^5.1.0 jsdom@^31.0.0 @testing-library/react@^16.3.3 @testing-library/jest-dom@^7.0.1 @testing-library/user-event@^14.6.8`; add `"test": "vitest run"`; in `vite.config.js` add `test: { environment: "jsdom", setupFiles: "./src/test/setup.js" }`; `setup.js` imports `@testing-library/jest-dom/vitest`.
- [ ] **Step 2: Write failing tests** in `src/lib/storeMappers.test.js`:
  - `mapProduct` with two variants whose `selectedOptions` include `{ name: "Tamanho", value: "M" }` → `variants[0].size === "M"`, `hasSizes === true`.
  - size option detected by name matching `/^(size|tamanho|talla|размер)$/i`; a variant with `title: "Default Title"` and no size option → `size === null`, `hasSizes === false`.
  - `soldOut === true` when every variant has `availableForSale: false`; `false` if any is available.
  - `price` is the minimum variant price; `"25.0"` → `{ amount: 25, currencyCode: "EUR" }`.
  - `category` comes from `productType`; `images` from `images.nodes` keeping `altText ?? title` as `alt`.
  - `mapCart(null) === null`; a cart with one line maps `productName` from `merchandise.product.title`, `size` like above, `linePrice` from `cost.totalAmount`, `subtotal` from `cost.subtotalAmount`, `warnings` from `warnings` (`[]` when absent).
  - `formatPrice({ amount: 25, currencyCode: "EUR" }, "PT").replace(/\s/g, " ") === "25,00 €"` and `formatPrice(..., "EN") === "€25.00"`.
- [ ] **Step 3: Run** `npx vitest run src/lib/storeMappers.test.js` → FAIL (module not found).
- [ ] **Step 4: Implement** `src/lib/storeMappers.js` with the signatures above.
- [ ] **Step 5: Run** `npx vitest run src/lib/storeMappers.test.js` → PASS; `npm run lint` → 0 errors.
- [ ] **Step 6: Commit** `test(store): add vitest and Shopify data mappers`.

### Task 2: Shopify Storefront client

**Files:**
- Create: `src/lib/shopify.js`, `src/lib/shopify.test.js`, `.env.example`

**Interfaces:**
- Consumes: `mapProduct`, `mapCart` (Task 1).
- Produces (exported from `src/lib/shopify.js`):
  - `class ShopifyError extends Error { kind: "config"|"network"|"graphql"|"user"; details?: unknown }`
  - `getCollectionProducts(language) -> Promise<Product[]>` (collection `bold-collection`, `products(first: 50)`; missing collection → `[]`)
  - `getCart(cartId, language) -> Promise<Cart|null>`
  - `createCart(lines: [{ merchandiseId, quantity }], language) -> Promise<Cart>` (sets `buyerIdentity: { countryCode: PT }`)
  - `addCartLines(cartId, lines, language) -> Promise<Cart>`
  - `updateCartLines(cartId, lines: [{ id, quantity }], language) -> Promise<Cart>`
  - `removeCartLines(cartId, lineIds: string[], language) -> Promise<Cart>`
- Request: `POST https://${VITE_SHOPIFY_STORE_DOMAIN}/api/${SHOPIFY_API_VERSION}/graphql.json`, headers `Content-Type: application/json`, `X-Shopify-Storefront-Access-Token: ${VITE_SHOPIFY_STOREFRONT_TOKEN}`, body `{ query, variables }`. Env is read at call time (`import.meta.env`) so tests can use `vi.stubEnv`.
- Fragments (field selection is the contract with Task 1):
  - `PRODUCT_FIELDS`: `id handle title description productType images(first: 6) { nodes { url altText } } variants(first: 20) { nodes { id title availableForSale quantityAvailable selectedOptions { name value } price { amount currencyCode } } }`
  - `CART_FIELDS`: `id checkoutUrl totalQuantity cost { subtotalAmount { amount currencyCode } } warnings { code message } lines(first: 50) { nodes { id quantity cost { totalAmount { amount currencyCode } } merchandise { ... on ProductVariant { id title quantityAvailable selectedOptions { name value } image { url altText } product { title } } } } }`
  - Mutations return `{ cart { ...CART_FIELDS } userErrors { field message } }`.

- [ ] **Step 1: Write failing tests** in `src/lib/shopify.test.js` (mock `globalThis.fetch` with `vi.fn`):
  - no env vars → `getCollectionProducts("PT")` rejects with `ShopifyError` `kind === "config"` and `fetch` not called.
  - with env stubbed (`shop.example.com`, `tok`): request URL ends with `/api/2026-10/graphql.json`, header `X-Shopify-Storefront-Access-Token === "tok"`, `variables.language === "EN"` for `getCollectionProducts("EN")`, returned array is mapped (`[0].name` from `title`).
  - `fetch` rejects → `kind === "network"`; HTTP 500 → `kind === "network"`; body with `errors: [...]` → `kind === "graphql"`.
  - `createCart` with `userErrors: [{ message: "x" }]` → `kind === "user"`; success → returns `Cart` with `checkoutUrl`.
  - `getCart` when `data.cart === null` → resolves `null`.
- [ ] **Step 2: Run** `npx vitest run src/lib/shopify.test.js` → FAIL.
- [ ] **Step 3: Implement** `src/lib/shopify.js`; add `.env.example` with both var names and empty values.
- [ ] **Step 4: Run** `npx vitest run` → all PASS; `npm run lint` → 0 errors.
- [ ] **Step 5: Commit** `feat(store): Shopify Storefront API client`.

### Task 3: Cart state

**Files:**
- Create: `src/contexts/CartContext.jsx`, `src/contexts/CartContext.test.jsx`
- Modify: `src/App.jsx` (wrap with `CartProvider` inside `LanguageProvider`, outside `BrowserRouter` is fine)

**Interfaces:**
- Consumes: Task 2 cart functions, `useLanguage()` from `src/contexts/LanguageContext.jsx`.
- Produces: `CartProvider({ children })`, `useCart() -> { cart: Cart|null, isOpen, open(), close(), addLine(variantId, quantity = 1) -> Promise<void>, updateLine(lineId, quantity) -> Promise<void>, removeLine(lineId) -> Promise<void>, busy: boolean, error: ShopifyError|null, clearError() }`.
- Behaviour: on mount and whenever `language` changes, if `boldCartId` exists → `getCart(id, language)`; `null` → remove key, `cart = null`. `addLine` creates the cart when none exists (saves id) else `addCartLines`; on success `open()`. `updateLine(id, 0)` delegates to `removeLine`. Errors set `error`, never throw to the caller. If `getCart` fails with `kind "config"`, keep `cart = null` silently (store not configured).

- [ ] **Step 1: Write failing tests** (`vi.mock("../lib/shopify")`, render a probe component with `@testing-library/react`):
  - no saved id → `addLine("v1")` calls `createCart([{ merchandiseId: "v1", quantity: 1 }], "PT")`, saves `boldCartId`, `isOpen === true`.
  - saved id → `addLine("v1")` calls `addCartLines`, not `createCart`.
  - saved id + `getCart` resolves `null` → `localStorage.getItem("boldCartId") === null`, `cart === null`, `error === null` (Review Focus 1).
  - changing language to `"EN"` re-calls `getCart(id, "EN")` (Review Focus 5).
  - `updateLine("l1", 0)` calls `removeCartLines(id, ["l1"], ...)`.
  - `addCartLines` rejects with `ShopifyError("user")` → `error.kind === "user"`, `cart` unchanged.
  - `localStorage.getItem` throwing → provider still renders and `addLine` still works.
- [ ] **Step 2: Run** `npx vitest run src/contexts/CartContext.test.jsx` → FAIL.
- [ ] **Step 3: Implement** `CartContext.jsx` (+ `propTypes`) and wrap the app in `App.jsx`.
- [ ] **Step 4: Run** `npx vitest run` → PASS; `npm run build` → OK.
- [ ] **Step 5: Commit** `feat(store): cart context with persisted Shopify cart`.

### Task 4: Products hook

**Files:**
- Create: `src/hooks/useProducts.js`, `src/hooks/useProducts.test.jsx`

**Interfaces:**
- Consumes: `getCollectionProducts` (Task 2).
- Produces: `useProducts(language) -> { products: Product[], loading: boolean, error: ShopifyError|null, retry: () => void }`. Ignores responses from a superseded language (latest request wins).

- [ ] **Step 1: Write failing tests** with `renderHook`: loading then products; rejection with `kind "config"` → `error.kind === "config"`, `products` `[]` (Review Focus 2); `retry()` refetches; switching language while the first call is pending keeps only the second result.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run` → PASS.
- [ ] **Step 5: Commit** `feat(store): products hook`.

### Task 5: Store page — grid, product overlay, copy

**Files:**
- Create: `src/components/store/ProductCard.jsx`, `src/components/store/ProductModal.jsx`, `src/components/store/StoreStatus.jsx`, `src/components/store/ProductModal.test.jsx`
- Modify: `src/pages/SecretPage.jsx` (remove hard-coded `products`, inline `ProductCardBase` and overlay; compose the new parts), `src/data/translations.js`

**Interfaces:**
- Consumes: `useProducts`, `useCart().addLine`, `formatPrice`, `useLanguage`, `useTranslation`.
- Produces: `ProductCard({ product, language, onClick })`, `ProductModal({ product, language, onClose })`, `StoreStatus({ loading, error, onRetry })` (loading = 3 placeholder cards; error = message + retry + WhatsApp link).
- Visuals (keep existing classes from current `SecretPage.jsx`): card = current 3:4 image card + category label + name + price line (`text-sm text-neutral-600 dark:text-neutral-400`); sold-out card = image `opacity-50` + "Esgotado" in the category-label style. Overlay = current black overlay + gallery dots; right column adds price, description (`text-neutral-300`), size pills (copy the language-pill classes from `Navigation.jsx`; selected → `border-orange-500 bg-orange-500 text-white`; unavailable → `disabled` + `line-through opacity-40`), and the orange add button (current "Adquirir o seu" classes). Add button is disabled until a size is chosen when `hasSizes`, and while `useCart().busy`; after `addLine` resolves without `error`, call `onClose()` (the cart drawer opens on its own, so the two overlays never stack).
- `translations.js` — add `store` to each language (also used by Task 6):

| key | PT | EN | ES | RU |
|---|---|---|---|---|
| addToCart | Adicionar ao carrinho | Add to cart | Añadir al carrito | В корзину |
| size | Tamanho | Size | Talla | Размер |
| chooseSize | Escolha o tamanho | Choose a size | Elige la talla | Выберите размер |
| soldOut | Esgotado | Sold out | Agotado | Нет в наличии |
| cart | Carrinho | Cart | Carrito | Корзина |
| openCart | Abrir carrinho | Open cart | Abrir carrito | Открыть корзину |
| emptyCart | O seu carrinho está vazio. | Your cart is empty. | Tu carrito está vacío. | Корзина пуста. |
| subtotal | Subtotal | Subtotal | Subtotal | Итого |
| checkout | Finalizar compra | Checkout | Finalizar compra | Оформить заказ |
| pickupNote | Levantamento no salão — Rua 9 de Abril, 99, Estoril | Pickup at the salon — Rua 9 de Abril, 99, Estoril | Recogida en el salón — Rua 9 de Abril, 99, Estoril | Самовывоз из салона — Rua 9 de Abril, 99, Estoril |
| remove | Remover | Remove | Eliminar | Удалить |
| decrease | Diminuir quantidade | Decrease quantity | Reducir cantidad | Уменьшить количество |
| increase | Aumentar quantidade | Increase quantity | Aumentar cantidad | Увеличить количество |
| notEnoughStock | Só restam as unidades indicadas deste artigo. | Only the shown quantity of this item is left. | Solo quedan las unidades indicadas de este artículo. | Осталось только указанное количество. |
| loadError | Não foi possível carregar a coleção. | We couldn't load the collection. | No se pudo cargar la colección. | Не удалось загрузить коллекцию. |
| cartError | Não foi possível atualizar o carrinho. | We couldn't update your cart. | No se pudo actualizar el carrito. | Не удалось обновить корзину. |
| retry | Tentar novamente | Try again | Reintentar | Повторить |

  Remove the now-unused `secret.buy` key in all four languages; keep `secret.whatsappMessage` and `whatsappLabel` (used by `StoreStatus`).

- [ ] **Step 1: Write failing tests** in `ProductModal.test.jsx` (mock `useCart`):
  - product with sizes S (available) and M (`available: false`) → pill "M" is disabled; add button disabled until "S" clicked; then `addLine` called with S's variant id.
  - single "Default Title" variant → no pill rendered, add button enabled, `addLine` called with that id (Review Focus 4).
  - after `addLine` resolves → `onClose` called once.
  - price rendered with `formatPrice` for the current language.
- [ ] **Step 2: Run** `npx vitest run src/components/store` → FAIL.
- [ ] **Step 3: Implement** the three components, rewire `SecretPage.jsx`, add translations.
- [ ] **Step 4: Run** `npx vitest run` → PASS; `npm run lint` → 0 errors; `npm run build` → OK.
- [ ] **Step 5: Commit** `feat(store): Shopify product grid and product overlay`.

### Task 6: Cart button and drawer

**Files:**
- Create: `src/components/store/CartButton.jsx`, `src/components/store/CartDrawer.jsx`, `src/components/store/CartDrawer.test.jsx`
- Modify: `src/components/Navigation.jsx` (CartButton next to the theme toggle in desktop and mobile bars), `src/App.jsx` (render `<CartDrawer />` inside `BrowserRouter`)

**Interfaces:**
- Consumes: `useCart`, `formatPrice`, `useLanguage`, `useTranslation`, `useLocation`.
- Produces: `CartButton({ size: "sm" | "lg" })` (`sm` = `h-9 w-9` desktop, `lg` = `h-11 w-11` mobile, matching the theme toggle; bag outline SVG; orange count badge when `totalQuantity > 0`; renders `null` unless path is `/secret` or `totalQuantity > 0`; `aria-label={t.store.openCart}`). `CartDrawer()` (no props).
- Drawer: fixed right panel `w-full sm:max-w-md`, `bg-white dark:bg-neutral-950`, border-left like the header; backdrop `bg-black/50`; framer-motion slide (`x: "100%" → 0`, 0.25 s) honouring reduced motion via existing CSS; Escape/backdrop/close button close it; focus trap + body scroll lock as in `Modal.jsx`. Line row: 64px thumb `rounded-2xl`, name, size, `−`/qty/`+` pills, `formatPrice(linePrice)`, remove text button. `+` disabled when `quantityAvailable !== null && quantity >= quantityAvailable`. Warnings: show `t.store.notEnoughStock` when any warning `code` includes `NOT_ENOUGH_STOCK`; show `t.store.cartError` when `error` is set. Footer: subtotal, `pickupNote`, orange full-width checkout pill → `window.location.assign(cart.checkoutUrl)`; disabled while `busy` or cart empty. Empty state: `emptyCart`.

- [ ] **Step 1: Write failing tests** in `CartDrawer.test.jsx` (mock `useCart`):
  - two lines → both names, sizes and formatted prices rendered; subtotal rendered.
  - line with `quantity 2, quantityAvailable 2` → its `+` button disabled (Review Focus 3).
  - `warnings: [{ code: "MERCHANDISE_NOT_ENOUGH_STOCK" }]` → `notEnoughStock` text visible (Review Focus 3).
  - checkout click → `window.location.assign` called with `checkoutUrl` (stub `window.location`).
  - `cart === null` → empty-state text, checkout disabled.
  - `CartButton` on `/` with `totalQuantity 0` renders nothing; on `/secret` renders; on `/` with `totalQuantity 2` renders badge "2".
- [ ] **Step 2: Run** `npx vitest run src/components/store` → FAIL.
- [ ] **Step 3: Implement** both components and wire them into `Navigation.jsx` and `App.jsx`.
- [ ] **Step 4: Run** `npx vitest run` → PASS; `npm run lint` → 0 errors; `npm run build` → OK.
- [ ] **Step 5: Commit** `feat(store): cart button and cart drawer`.

### Task 7: Owner setup docs, product CSV, end-to-end check

**Files:**
- Create: `docs/shopify/bold-collection-products.csv`
- Modify: `README.md` (section "Bold Collection store")

**Interfaces:** none new.

- [ ] **Step 1: Write the CSV** with Shopify product-import headers `Handle,Title,Body (HTML),Vendor,Type,Tags,Published,Option1 Name,Option1 Value,Variant Inventory Tracker,Variant Inventory Qty,Variant Inventory Policy,Variant Price,Variant Requires Shipping,Image Src,Image Position,Status`. Rows: `bone-creme` (one variant, Option1 `Title`/`Default Title`), `bone-preto-bordado` (one variant), `meias-bold` (one variant), `casaco-creme` and `casaco-preto` (Option1 `Tamanho`: S, M, L, XL). Vendor `BoldMen's`, Type `HEADWEAR` / `ACCESSORIES` / `OUTERWEAR`, Tracker `shopify`, Policy `deny`, Requires Shipping `TRUE`, Status `draft`; **Variant Price, Variant Inventory Qty and Image Src left empty** (owner fills them; photos are uploaded in the admin from `roupas/`).
- [ ] **Step 2: Write the README section**: the 7 owner setup steps from the spec's "Shopify setup" (development store → Basic, collection `bold-collection`, inventory settings, Local pickup only, Headless channel + `unauthenticated_read_product_inventory`, Mollie MB Way, Translate & Adapt), the two env vars (local `.env.local`, Hostinger build settings), and `npm test`.
- [ ] **Step 3: End-to-end in the browser** (needs the owner's development store and `.env.local`; if not available yet, run only the no-env checks and report the rest as pending): no env → `/secret` shows error state + WhatsApp, no console errors; with env → products, prices, sizes, sold-out size disabled, add/+/−/remove, `+` capped, cart survives reload, cart button visible on `/` only with items, PT→EN switch updates products and cart, 375px and 1440px, light and dark, checkout button lands on the Shopify checkout URL (do not enter payment details — card and MB WAY test payments are done by the owner).
- [ ] **Step 4: Final checks**: `npm test`, `npm run lint` (0 errors), `npm run build`, `npm audit` (0 vulnerabilities).
- [ ] **Step 5: Commit** `docs(store): owner setup guide and product import template`.
