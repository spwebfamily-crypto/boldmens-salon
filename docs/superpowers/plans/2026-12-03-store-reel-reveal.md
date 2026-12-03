# Store Reel Reveal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open `/secret` with the brand reel; the first scroll pauses it and the store (featured pieces first) is revealed.

**Architecture:** On desktop the page becomes two columns: a sticky left column holding the reel and the store content on the right. At the top, the reel is transformed to sit centred and large over an empty first screen; scrolling that first screen animates it into the left column and pauses it. On mobile the reel is full width and, once scrolled past, shrinks to a fixed thumbnail. Playback decisions are a pure function; the featured order is a pure function over Shopify products.

**Tech Stack:** React 18, framer-motion 12 (`useScroll`, `useTransform`), Tailwind 3, Vitest 5 + Testing Library; macOS `avconvert` and Swift/AVFoundation for the video assets; Pillow (via isolated Python) for photo exports.

**Spec:** `docs/superpowers/specs/2026-12-03-store-reel-reveal-design.md` (builds on `docs/superpowers/specs/2026-11-09-bold-collection-store-design.md`)

## Global Constraints

- Branch `feature/bold-collection-store`; commit per task; never push.
- No new runtime dependencies.
- Art direction fixed: black/white, `orange-500/600` accent, Poppins, `rounded-[32px]` frames, `text-xs uppercase tracking-[0.3em]` labels, no glows or gradients beyond a subtle dark fade.
- Featured handles, in order: `bone-creme`, `bone-preto`, `meias-bold`, `casaco-preto`.
- Video: `public/video/bold-collection.mp4` (H.264, ≤ 10 MB) and poster `public/video/bold-collection-poster.jpg` (frame at 2.0 s). Video element: `muted`, `playsInline`, `loop`, `preload="metadata"`, `poster`.
- Sources live outside the repo (read-only):
  - video `…/swisstransfer_50ed9562-fcc6-499d-8fbe-15fca0676948/Video/VideoPub1.mp4`
  - photos `…/swisstransfer_50ed9562-fcc6-499d-8fbe-15fca0676948/Editadas/`, under `/Users/rodrigolima/Library/Mobile Documents/com~apple~CloudDocs/`
  - They are downloaded files: run Python with `-I` and add Pillow's path explicitly (`/Users/rodrigolima/Library/Python/3.9/lib/python/site-packages`).
- `prefers-reduced-motion: reduce` → no autoplay, no scroll transforms.
- New copy in `src/data/translations.js` under `store.reel` for PT/EN/ES/RU (Task 3 table).

## Review Focus

1. **iPhone autoplay refused** (`video.play()` rejects with NotAllowedError, e.g. Low Power Mode): the reel shows its play button instead of a frozen frame. Test in Task 3.
2. **Reduced motion on:** the reel neither autoplays nor animates; a play button starts it on request; the store sits directly below. Tests in Tasks 3 and 4.
3. **Video fails or is slow to load:** the poster stays visible and the store is fully usable (featured cards, cart). Test in Task 4 (store renders with the reel's video in error).
4. **Featured handles don't exist in Shopify** (owner used other handles): no empty "featured" block; every product shows in the normal grid. Tests in Tasks 2 and 4.
5. **Featured product with one photo:** hover/swipe keeps that photo; no blank card. Test in Task 2.

---

### Task 1: Video and photo assets

**Files:**
- Create: `public/video/bold-collection.mp4`, `public/video/bold-collection-poster.jpg`, `docs/shopify/photos/<handle>/*.jpg`
- Modify: `docs/shopify/bold-collection-products.csv`, `README.md` (Shopify setup step 2 points to `docs/shopify/photos/`)

**Interfaces:**
- Produces: the two `public/video/` files used by Task 3; photo folders named by handle.

- [ ] **Step 1: Encode the video.** `avconvert -s "<VideoPub1.mp4>" -p Preset1280x720 -o public/video/bold-collection.mp4 --replace`. If the result is over 10 MB, redo with `-p Preset960x540`. Verify with `mdls -name kMDItemPixelWidth -name kMDItemPixelHeight -name kMDItemFSSize public/video/bold-collection.mp4` → portrait (width < height), size ≤ 10 000 000 bytes, duration ≈ 25 s.
- [ ] **Step 2: Poster.** Write a throwaway Swift tool in the scratchpad that uses `AVAssetImageGenerator` (`appliesPreferredTrackTransform = true`, zero tolerance, maximum 720×1280) at t = 2.0 s on the **encoded** file and writes `public/video/bold-collection-poster.jpg` at JPEG 0.8. Verify: the file exists, is portrait and is under 250 KB, and opening it shows the bridge with the MB logo.
- [ ] **Step 3: Export product photos** with an isolated Python + Pillow script in the scratchpad: EXIF-transpose, resize so the long edge is 1600 px, JPEG quality 80, into `docs/shopify/photos/<handle>/<n>-DMZLxxxx.jpg`, where `n` is the order below. Picks:
  - `bone-creme`: 4240, 4237, 4231, 4342, 4354
  - `bone-preto`: 4212, 4218, 4227, 4296
  - `meias-bold`: 4178, 4175, 4186, 4211
  - `casaco-preto`: 4045, 4063, 4088, 4285
  - `casaco-creme`: 4110, 4127, 4116
  - `t-shirt-preta`: 4372
  - `t-shirt-creme`: 4366, 4361
  - Verify: 25 files, every long edge 1600, each file ≤ 600 KB.
- [ ] **Step 4: CSV.**
  - Handles in this row order: `bone-creme`, `bone-preto` (renamed from `bone-preto-bordado`, Title "Boné Preto"), `meias-bold`, `casaco-preto`, `casaco-creme`, `t-shirt-preta`, `t-shirt-creme`.
  - The t-shirts get `Tamanho` S, M, L, XL and Type `T-SHIRTS`.
  - The rest stays as today (draft, empty price/qty/images).
  - Verify every row has 17 columns.
  - README step 2: "upload the photos from `docs/shopify/photos/<handle>/` in that order; the first photo is the card image, the second is shown on hover".
- [ ] **Step 5: Commit** `feat(store): reel video, poster and Shopify-ready product photos`.

### Task 2: Featured order + featured card

**Files:**
- Create: `src/lib/featured.js`, `src/lib/featured.test.js`, `src/hooks/useMediaQuery.js`, `src/components/store/FeaturedCard.jsx`, `src/components/store/FeaturedCard.test.jsx`

**Interfaces:**
- Consumes: `Product` from `src/lib/storeMappers.js` (`handle`, `images[]`, `price`, `soldOut`, `category`, `name`), `formatPrice`, `productShape` (`src/components/store/productShape.js`).
- Produces:
  - `FEATURED_HANDLES: string[]`
  - `splitFeatured(products: Product[], handles = FEATURED_HANDLES) -> { featured: Product[], rest: Product[] }`. `featured` follows the order of `handles` and skips any missing; `rest` keeps the input order.
  - `useMediaQuery(query: string) -> boolean`: `matchMedia`, subscribes to changes, returns `false` when `matchMedia` is missing.
  - `FeaturedCard({ product, language, onClick })`: a large `<button>` card. Photo is 4:5 with `rounded-[32px]`. Category label, name and price sit below in the existing card styles.
    - Hovering (mouseenter) shows `images[1]` when it exists; mouseleave shows `images[0]` again.
    - On touch screens (`useMediaQuery("(hover: none)")`) the photos sit in a horizontal `snap-x` strip; any one image renders as a single `<img>` with no strip.
    - A sold-out product keeps the `opacity-50` + "Esgotado" treatment of `ProductCard`.

- [ ] **Step 1: Failing tests.**
  - `featured.test.js`:
    - products `[casaco-creme, meias-bold, bone-creme, t-shirt-preta, bone-preto]` → featured handles `["bone-creme","bone-preto","meias-bold"]`, rest `["casaco-creme","t-shirt-preta"]`;
    - none of the handles present → featured `[]`, rest is the input unchanged (Review Focus 4).
  - `FeaturedCard.test.jsx` (with `LanguageProvider`):
    - shows the name and `formatPrice` price;
    - `fireEvent.mouseEnter` on the card → the visible image `src` equals `images[1].url`, and `mouseLeave` → `images[0].url`;
    - a product with one image → after mouseEnter the src is still `images[0].url` (Review Focus 5);
    - click → `onClick` called once.
- [ ] **Step 2: Run** `npx vitest run src/lib/featured.test.js src/components/store/FeaturedCard.test.jsx` → FAIL (modules missing).
- [ ] **Step 3: Implement** `featured.js`, `useMediaQuery.js` and `FeaturedCard.jsx`.
- [ ] **Step 4: Run** `npx vitest run` → PASS; `npm run lint` → 0 errors.
- [ ] **Step 5: Commit** `feat(store): featured order and featured product card`.

### Task 3: Reel player

**Files:**
- Create: `src/lib/reel.js`, `src/lib/reel.test.js`, `src/components/store/ReelPlayer.jsx`, `src/components/store/ReelPlayer.test.jsx`
- Modify: `src/data/translations.js` (add `store.reel` keys, table below)

**Interfaces:**
- Produces:
  - `shouldPlay({ active: boolean, reducedMotion: boolean, intent: "auto" | "play" | "pause" }) -> boolean` returns:
    - `false` when `intent === "pause"`;
    - `active` when `intent === "play"`;
    - `active && !reducedMotion` when `intent === "auto"`.
  - `ReelPlayer({ active, reducedMotion, compact = false, onExpand })`: renders the `<video>` (Global Constraints attributes) inside a 9:16 `rounded-[32px]` frame. It holds `intent` and `muted` (starts `true`) in state.
    - Whenever `shouldPlay` changes it calls `video.play()` (catching rejection → `intent` set to `"pause"` so the play button shows) or `video.pause()`.
    - Controls are round `h-11 w-11` buttons over the bottom of the frame:
      - sound (`aria-label` `t.store.reel.soundOn` / `soundOff`, `aria-pressed={!muted}`);
      - play/pause (`aria-label` `t.store.reel.play` / `pause`), which sets `intent` to `"play"` / `"pause"`.
    - `compact`: the frame becomes a 96 px-wide thumbnail, the controls are hidden, and the whole frame is a button with `aria-label` `t.store.reel.expand` that calls `onExpand`.
- `store.reel` copy:

| key | PT | EN | ES | RU |
|---|---|---|---|---|
| explore | Explorar coleção | Explore the collection | Explorar la colección | Смотреть коллекцию |
| soundOn | Ativar som | Turn sound on | Activar sonido | Включить звук |
| soundOff | Desativar som | Turn sound off | Desactivar sonido | Выключить звук |
| play | Reproduzir | Play | Reproducir | Воспроизвести |
| pause | Pausar | Pause | Pausar | Пауза |
| expand | Abrir vídeo | Open video | Abrir vídeo | Открыть видео |

- [ ] **Step 1: Failing tests.**
  - `reel.test.js`: the table of `shouldPlay` cases above, including `{active:true, reducedMotion:true, intent:"auto"} → false` and `{active:true, reducedMotion:true, intent:"play"} → true`.
  - `ReelPlayer.test.jsx`: stub `HTMLMediaElement.prototype.play` (resolving) and `pause` with `vi.fn`, then:
    - `active` → play called;
    - rerender `active=false` → pause called;
    - `reducedMotion` → play not called and the "Reproduzir" button is shown (Review Focus 2);
    - play rejects → after it settles, the "Reproduzir" button is shown (Review Focus 1);
    - sound button toggles `video.muted` and `aria-pressed`;
    - `compact` → the "Abrir vídeo" button calls `onExpand`.
- [ ] **Step 2: Run** `npx vitest run src/lib/reel.test.js src/components/store/ReelPlayer.test.jsx` → FAIL.
- [ ] **Step 3: Implement** both files and add the `store.reel` translations.
- [ ] **Step 4: Run** `npx vitest run` → PASS; `npm run lint` → 0 errors.
- [ ] **Step 5: Commit** `feat(store): reel player with autoplay, sound and reduced-motion handling`.

### Task 4: Reveal layout on `/secret`

**Files:**
- Create: `src/components/store/ReelReveal.jsx`, `src/pages/SecretPage.test.jsx`
- Modify: `src/pages/SecretPage.jsx`

**Interfaces:**
- Consumes: `ReelPlayer`, `useMediaQuery`, `splitFeatured`, `FeaturedCard`, `ProductCard`, `ProductModal`, `StoreStatus`, `useProducts`.
- Produces:
  - `ReelReveal({ children })`: owns the reel and lays out the page.
    - **Desktop** (`(min-width: 1024px)`, no reduced motion): a grid `lg:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)]`.
      - Left: a sticky (`top-24`) `ReelPlayer`.
      - Right: a `h-screen` spacer, then `children`.
      - `useScroll({ target: spacerRef, offset: ["start start", "end start"] })`. The left frame moves from scale `startScale` and `x = centerOffset` (measured with a ResizeObserver so the frame is centred in the viewport at 80 vh tall) to scale 1, x 0, over progress 0→1.
      - `active = progress < 0.05`.
      - The "Explorar coleção ↓" cue under the frame fades out over progress 0→0.2.
    - **Mobile** (below 1024 px): the reel is full width at the top, then `children`.
      - `active` is true while the reel is at least half on screen (IntersectionObserver).
      - Once it is fully scrolled past, a fixed `bottom-4 left-4 z-40` compact `ReelPlayer` appears; `onExpand` scrolls to the top.
    - **Reduced motion**: the mobile layout without the compact thumbnail and with `reducedMotion` passed to the player.
  - `SecretPage` renders `<ReelReveal>` with these children:
    1. the "BOLD COLLECTION" heading;
    2. while loading, on error or with no products: `StoreStatus`;
    3. otherwise, when `featured` isn't empty, the featured grid (`grid gap-8 md:grid-cols-2`);
    4. then the rest grid (existing `ProductCard` grid).
    - The `ProductModal` and its selection logic stay as they are.

- [ ] **Step 1: Failing tests** in `SecretPage.test.jsx`. Mock `useProducts` and `useCart`, stub `matchMedia` (desktop false), `IntersectionObserver` and `HTMLMediaElement.play/pause`. Then:
  - with products `[casaco-creme, bone-preto, bone-creme]` → the featured section's card names come in order "Boné Creme", "Boné Preto", and "Casaco Creme" sits in the rest grid;
  - products without any featured handle → no element with `data-testid="featured-grid"` (Review Focus 4);
  - firing `error` on the `<video>` → product cards still render and clicking one opens the product dialog (Review Focus 3);
  - reduced motion (`matchMedia` returns true for `(prefers-reduced-motion: reduce)`) → `video.autoplay` is false and the "Reproduzir" button is shown (Review Focus 2).
- [ ] **Step 2: Run** `npx vitest run src/pages` → FAIL.
- [ ] **Step 3: Implement** `ReelReveal` and the `SecretPage` changes.
- [ ] **Step 4: Run** `npx vitest run` → PASS; `npm run lint` → 0 errors; `npm run build` → OK.
- [ ] **Step 5: Browser check** (dev server; the simulated Shopify from the earlier store work may be reused for products).
  - **1440×900, dark:** the reel is centred and playing at load; scrolling pauses it and moves it to the left column; the featured cards appear on the right; hovering a featured card swaps the photo; scrolling back to the top resumes the reel; no console errors.
  - **375×812, light:** the reel is full width; scrolling past shows the thumbnail bottom-left; tapping it returns to the top and plays; no horizontal scroll.
  - **Reduced motion emulated:** no autoplay and no movement.
  - **Network:** the poster loads first, and the video request is under 10 MB.
- [ ] **Step 6: Commit** `feat(store): reel reveal layout with featured pieces first`.
