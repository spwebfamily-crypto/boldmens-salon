# Store switch — only the 3D is live until the store is configured (short design)

Date: 2026-12-03 · Status: approved by the owner in chat (picked "Só o 3D, loja desligada") · Branch: `main`

## Intent

The owner will publish the site now, with the 3D experience, and **later** load the stock and start selling in production. Until then visitors must not see a store that is not configured (empty catalog, a cart, a payment that cannot work). An environment variable turns the store on when the owner is ready.

- **Goals:** production shows the reel, the 3D band and "coming soon"; one variable opens the store; development and tests keep the store on.
- **Non-goals:** hiding the `/secret` route or its nav link; a runtime (no-rebuild) switch; changing the 3D features, the hero, or the store's own behaviour once on.
- **Anti-goals:** a production build that sells by accident (the default must be off); a "coming soon" page that still calls the catalog API or traps focus with an invisible cart.

## Approaches

- **A. Build-time env flag `VITE_STORE_ENABLED` (chosen).** Vite inlines it; simplest, no server change; flipping needs a rebuild and upload, which matches how the owner already deploys (`dist/` to Hostinger).
- **B. Runtime flag from the PHP API.** No rebuild, but one more request on every visit and a failure mode when the API is down. Rejected for now.
- **C. Remove the store code until launch.** Loses tested work and makes go-live a code change. Rejected.

## Design

- `src/lib/features.js`: `isStoreEnabled(env = import.meta.env)` is true only for `"true"` (trimmed, any case); missing or anything else is off.
- `SecretPage`: with the store off it does not request the catalog (`useProducts(language, false)`), does not render `OrderStatus`, and shows `StoreStatus` in its "empty" state: the existing "A coleção estará disponível em breve." copy (4 languages) with the WhatsApp button. The reel, the 3D band and the "BOLD COLLECTION" title stay.
- `CartButton` renders nothing; `CartDrawer` renders nothing and does not trap focus or lock scroll (`useDialog(isOpen && storeOn)`), so a leftover cart in `localStorage` cannot surface.
- Env files: `.env.production` = `false` (used by `npm run build`), `.env.development` = `true`, `.env.test` = `true`, `.env.example` documents the variable. README has "Going live: the store switch".

## Decisions I made (please check)

1. Off by default whenever the variable is missing, so a build made on another machine without the file stays safe.
2. The `/secret` link in the navigation stays: the page is the 3D showcase for now.
3. "Coming soon" reuses the existing empty-collection copy instead of new text.
