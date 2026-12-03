# Bold Collection — reel reveal and featured pieces (short design)

Date: 2026-12-03 · Status: awaiting approval · Branch: `feature/bold-collection-store`
Builds on: `docs/superpowers/specs/2026-11-09-bold-collection-store-design.md` (Shopify store, unchanged).

## Intent

Make the purchase experience on `/secret` feel alive: the customer lands on the brand reel (VideoPub1, 25 s, vertical), and when they start scrolling the video stops and the store is revealed. The pieces the owner wants to sell most lead the store: **boné creme, boné preto, meias, casaco preto**.

- **Goals:** reel-first landing; smooth reveal on scroll; the 4 featured pieces impossible to miss; same art direction (black/white, orange accent, Poppins, rounded cards).
- **Non-goals:** changing Shopify checkout (only branding in Shopify's editor), shipping, new product types, a video per product.
- **Anti-goals (failure even if it "works"):** a stuttering or blank video on iPhone; a page that takes seconds to show anything on 4G; the store hidden behind the video for someone who just wants to buy; motion forced on people who set "reduce motion".

## Approaches (owner picked B)

- **A. Scroll scrubs the video** — scroll position drives the video frame by frame, then it shrinks into the store. Most cinematic, but needs an all-keyframe encode this Mac can't produce and tends to stutter in Safari. Rejected.
- **B. Video pauses and the store rises (chosen)** — the reel autoplays muted; the first scroll pauses it, it shrinks and moves aside while the store slides up. Smooth on every browser and matches "o vídeo para e revela a loja".
- **C. Video plays to the end, then auto-scrolls** — no user control; blocks impatient buyers. Rejected.

## Design

### Reel section (top of `/secret`)
- **Desktop:** a pinned section about two screens tall. The reel sits centred in a 9:16 frame (`rounded-[32px]`, max 80 vh tall) over the dark page, with the "BOLD COLLECTION" title and a "Explorar coleção ↓" cue beneath it.
  - As the customer scrolls through the first part of the section, the video pauses, scales down to about a third and slides to the left.
  - The store header and the featured cards rise and fade in on the right.
  - Scrolling back to the top resumes playback.
  - Motion uses framer-motion `useScroll` / `useTransform` (already a dependency); no new libraries.
- **Mobile:** the reel fills the screen width (9:16, up to the visible height). On scroll it pauses and becomes a small floating thumbnail in the bottom-left corner while the store continues below; tapping the thumbnail scrolls back up and resumes it. The WhatsApp button stays hidden on `/secret`, so the corner is free.
- **Controls:** a round sound on/off button (starts muted, the only way autoplay is allowed) and the frame itself acts as play/pause. Keyboard-reachable, with labels in PT/EN/ES/RU.
- **Reduced motion** (`prefers-reduced-motion`): no autoplay and no scroll transforms. The poster image shows with a play button, and the store sits directly below.
- **Loading:** the poster image shows instantly; the video loads with `preload="metadata"` and only on `/secret`.

### Featured pieces
- The store shows the 4 featured pieces first, as **large cards** (2 columns on desktop, 1 on mobile, photo ratio 4:5), then the rest in the current 3-column grid.
- Featured order is a list of Shopify handles in code: `bone-creme`, `bone-preto`, `meias-bold`, `casaco-preto`. Products not in the list keep Shopify's collection order.
- On hover (desktop), or by swiping (mobile), a featured card shows the product's second photo: a back or detail shot.
- Everything else (product window, sizes, cart, checkout) stays as built.

### Assets
- **Video:**
  - Re-encode `VideoPub1.mp4` (64 MB) with macOS `avconvert` to about 720×1280 H.264, target under 10 MB, into `public/video/bold-collection.mp4`.
  - Create a poster frame (the logo-over-bridge shot at about 2 s) as `public/video/bold-collection-poster.jpg`.
  - The originals stay outside the repo.
- **Product photos:** export the chosen shots at 1600 px (JPEG q80) into `docs/shopify/photos/<handle>/`, ready to upload in the Shopify admin. They are not served from `public/`, because Shopify hosts product images.
  - `bone-creme`: DMZL4240, 4237, 4231, 4342, 4354
  - `bone-preto`: DMZL4212, 4218, 4227, 4296
  - `meias-bold`: DMZL4178, 4175, 4186, 4211
  - `casaco-preto`: DMZL4045, 4063, 4088, 4285
  - `casaco-creme`: DMZL4110, 4127, 4116
  - `t-shirt-preta` / `t-shirt-creme`: DMZL4372, 4366, 4361
- **CSV:** `docs/shopify/bold-collection-products.csv` updated to these handles. `bone-preto-bordado` is renamed to `bone-preto`, and the two t-shirts are added, with sizes S–XL as a draft for the owner to confirm.

### When Shopify is not configured yet
The reel and reveal still work; the store area shows the existing "coming soon / WhatsApp" state.

## Decisions I made (please check)
1. Featured order is boné creme → boné preto → meias → casaco preto.
2. Photo picks per product, as listed above.
3. The t-shirts become two products with sizes S–XL. You confirm whether they're for sale, and their sizes.
4. The poster is the bridge plus logo frame at about 2 s.
5. The reel loops while it's at the top. It doesn't stop by itself at 25 s.

## Left to the builder
Exact scroll distances and easing, thumbnail size, and the copy of "Explorar coleção" in the 4 languages.
