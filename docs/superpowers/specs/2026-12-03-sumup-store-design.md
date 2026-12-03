# Bold Collection store on SumUp — design

Date: 2026-12-03 · Branch: `feature/sumup-store` · Replaces the Shopify engine from
`2026-11-09-bold-collection-store-design.md`. The look (`2026-12-03-store-reel-reveal-design.md`) is unchanged.

## Why

The owner chose SumUp over Shopify: no monthly fee (pay-as-you-go online fee per sale) and the same SumUp account the salon can use at the counter. The `/secret` experience (reel, featured pieces, product overlay with sizes, cart) stays as built; only the engine behind "Finalizar compra" changes.

- **Goals:** pay online on SumUp's hosted page, pickup at the salon, stock that never oversells, the salon told about every paid order, no monthly platform fee.
- **Non-goals:** shipping, discount codes, customer accounts, an admin panel (stock is edited in phpMyAdmin), MB WAY.
- **Anti-goals:** the SumUp secret key reaching the browser or the git repo; a paid order the salon never hears about; selling a unit that is already reserved or sold.

## Facts that shape it (SumUp docs, checked 2026-12-03)

- Create: `POST https://api.sumup.com/v0.1/checkouts`, `Authorization: Bearer <secret API key>`, JSON body `checkout_reference` (≤64, unique), `amount` (major units, e.g. `25.00`), `currency` `EUR`, `merchant_code`, optional `description`, `return_url` (webhook), `redirect_url`, `hosted_checkout: {"enabled": true}`. Response: `id`, `status`, `hosted_checkout_url`. `409 DUPLICATED_CHECKOUT` on a reused reference. Hosted session lives 30 min.
- Retrieve: `GET https://api.sumup.com/v0.1/checkouts/{id}` → `status` `PENDING | PAID | FAILED | EXPIRED`, `transaction_code`.
- Webhook: SumUp POSTs `{"event_type":"CHECKOUT_STATUS_CHANGED","id":"…"}` to `return_url`; unsigned, so the server must re-fetch the checkout; reply 2xx quickly; retries after 1 min, 5 min, 20 min, 2 h.
- Payment methods online: cards, Apple Pay, Google Pay, PayPal (varies by merchant). **MB WAY is not offered** by SumUp online.
- Sandbox merchant and test cards exist (e.g. VISA `4200 0000 0000 0091`); amount `11.00` always fails.

## Approaches considered

1. **PHP API on the existing Hostinger hosting (chosen).** `public/.htaccess` shows Apache hosting, which runs PHP + MySQL on every Hostinger plan; the API ships inside the site build at `/api/*.php`. No new host, no plan upgrade.
2. Node/Express server — needs a Hostinger Node plan (Business/Cloud); the plan is unknown and the site is deployed as static files today.
3. Serverless functions elsewhere (Vercel/Netlify) — a second host and a separate database to run.

## Design

### Server (`public/api/`, copied into the build by Vite)
- `bootstrap.php` — loads the private config, opens PDO (MySQL, utf8mb4, exceptions), JSON helpers, releases expired reservations on every request (no cron).
- **Config outside the web root:** `/home/<user>/boldmens-config.php` (two levels above `public_html/api`), returning `sumup_api_key`, `sumup_merchant_code`, `sumup_base_url` (default `https://api.sumup.com`), DB credentials, `site_url`, `order_email_to`, `order_email_from`. A `config.example.php` lives in the repo; the real file is never committed. Local Docker mounts its own copy.
- `catalog.php` (GET `?lang=PT|EN|ES|RU`) — products from `catalog-data.php` (handle, names/descriptions per language, category, sizes, images) joined with `variants` (price and stock); products with no priced variant are left out → JSON in the shape the front-end already uses (`Product` from `storeMappers`).
- `checkout.php` (POST) — body `{ lines:[{variantId, quantity}], customer:{name, email, phone}, language }`. Validates input (≤ 20 lines, quantity 1–10, known variants, non-empty name, valid email, phone), and computes the total **server-side from the catalog** (the browser never sets prices). In one DB transaction with `SELECT … FOR UPDATE`: checks stock, decrements it, and inserts the order (`pending`, `expires_at = now + 30 min`) and its lines. Then creates the SumUp checkout (`checkout_reference` = order reference, `valid_until` = the reservation's expiry so a late payment is impossible, `return_url` = `{site_url}/api/webhook.php`, `redirect_url` = `{site_url}/secret?order={reference}`, hosted). It saves the checkout id and returns `{ url: hosted_checkout_url, reference }`. If the SumUp call fails, the reservation is released and the API answers 502.
- `webhook.php` (POST) — reads `id`, re-fetches the checkout from SumUp, and finds the order by checkout id. Then:
  - `PAID` → marks the order `paid` (idempotent) and sends the emails.
  - `FAILED` / `EXPIRED` → marks it `cancelled` and restores the stock (idempotent).
  - It always answers 204.
- `order.php` (GET `?ref=`) — order status for the return page. While the order is `pending`, it re-checks SumUp itself (covers a missed or late webhook).
- **Emails** (PHP `mail`, UTF-8):
  - to the salon (`order_email_to`): reference, items with size and quantity, total, customer name, email and phone;
  - to the customer: confirmation, salon address, hours and the reference.
- `schema.sql` — tables `variants(variant_id PK, price_cents, quantity)` (price **and** stock live here so the owner edits both in phpMyAdmin; a variant with `price_cents = 0` is hidden and cannot be bought), `orders(id, reference UNIQUE, status, amount_cents, customer_name, customer_email, customer_phone, language, sumup_checkout_id, transaction_code, created_at, expires_at, paid_at)`, `order_lines(order_id, variant_id, quantity, unit_price_cents)`, plus seed rows for every variant with price 0 and quantity 0 (owner sets real prices and stock in phpMyAdmin).
- `.htaccess` in `api/` — denies direct access to `bootstrap.php`, `catalog-data.php`, `schema.sql`, `config.example.php`.

### Front-end
- `src/lib/storeApi.js` replaces `src/lib/shopify.js`: `getProducts(language)`, `createCheckout({lines, customer, language})`, `getOrder(reference)`. A typed `StoreError` with the same `kind` values the UI already handles (`network`, `user`, `config`…).
- `CartContext` keeps the cart **in the browser** (`localStorage`, lines `{variantId, quantity}`), and builds the drawer lines from the loaded products. `quantityAvailable` caps `+` as today. Checkout calls `createCheckout` and redirects.
- The cart drawer gets a short **contact form** (name, email, phone, required) above "Finalizar compra", because SumUp's page does not collect them and the salon needs them for pickup.
- **Return page:** `/secret?order=REF` shows a banner using the existing card style, with one of these states:
  - "Pagamento confirmado — levante no salão" (with the reference);
  - "A confirmar pagamento…" (polls `order.php` a few times);
  - "Pagamento não concluído".

  It clears the cart once the order is paid.
- Product photos move from `docs/shopify/photos/` to `public/loja/<handle>/`, served by the site.
- All Shopify code, its tests, the Shopify CSV and the Shopify README section are removed.
- New copy goes in `translations.js` for PT/EN/ES/RU.

### Testing
- **Vitest:** `storeApi` (mocked fetch), cart persistence and redirect, drawer form validation, the return-page states.
- **Docker (local only):** `php:8.3-apache` + `mariadb:11`, with the site's `public/api` mounted and a **SumUp stub** (a small PHP script that answers create/retrieve) selected by `sumup_base_url`. A shell test script covers:
  - catalog → checkout reserves stock;
  - webhook `PAID` → order paid, stock stays down, emails attempted;
  - webhook `FAILED` → stock restored;
  - an expired reservation is released;
  - overselling is refused (409);
  - a tampered price is ignored.
- **End-to-end** against the SumUp **sandbox** once the owner has a sandbox API key and merchant code. Test card `4200 0000 0000 0091`, failure amount `11.00`.

### Owner setup (Hostinger + SumUp)
1. SumUp: create an API key (me.sumup.com → Settings → For Developers → API Keys) and note the merchant code. For testing, create a sandbox under the Sandboxes tab.
2. Hostinger: create a MySQL database and user; import `api/schema.sql` in phpMyAdmin and set quantities in `stock`.
3. Upload `boldmens-config.php` to the home folder (outside `public_html`) with the key, merchant code, DB details and emails.
4. Deploy the site build; the `api/` folder goes with it.

## Left to the builder
Exact error copy, polling interval on the return page, email wording, order reference format (short, readable, unique).

## Changes after the independent review (2026-12-03)

- **Payment window vs reservation:** SumUp's `valid_until` is 20 min; the stock is held 25 min.
- **Expiry asks SumUp first:** a pending order is only released after SumUp says it is not paid; if SumUp cannot be reached, the reservation is kept for up to 2 h more.
- **Late payment after resale:** recorded as paid with stock allowed to go negative (`order_lines.quantity` is signed), `stock_warning` set and an "ATENÇÃO" line in the salon email.
- **Emails until sent:** `notified_at` is set only when the salon email is accepted; `order.php` and the webhook retry otherwise. Envelope sender `-f` = `order_email_from`; the salon email's Reply-To is the customer.
- **PAID is checked:** the checkout's reference, currency and amount must match the order before it is marked paid.
- **Abandoned payment:** the browser keeps the last unpaid reference and sends it as `replaceReference`; the server frees it only if the email matches and SumUp says it is not paid (if it is paid, the buyer is sent to that order's page).
- **Abuse limits:** JSON-only requests (415 otherwise), at most 5 units per item, at most 2 open orders per customer (email or phone) and 5 per IP (429).
- **Return page:** an unknown reference shows "not completed"; after ~30 s still pending it says the email will confirm.
