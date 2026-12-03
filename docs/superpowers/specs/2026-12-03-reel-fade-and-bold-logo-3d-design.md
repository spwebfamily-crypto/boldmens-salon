# Bold Collection — reel fades away, and a 3D Bold logo over the clothes (short design)

Date: 2026-12-03 · Status: approved by the owner in chat (picked "one large logo") · Branch: `main`
Changes: `docs/superpowers/specs/2026-12-03-store-reel-reveal-design.md` (the left-column and corner-thumbnail parts are replaced here).

## Intent

On `/secret` the reel currently shrinks into a sticky column on the left (desktop) or a thumbnail in the bottom-left corner (mobile) and stays there for the whole store. The owner does not want the video parked in a corner: when the visitor scrolls down it must **fade out and disappear**, which also feels more dynamic. The owner also wants a **3D object of the Bold Men's icon (`public/favicon.png`) over the clothes** in the collection.

- **Goals:** a soft scroll-linked fade of the reel; nothing of the reel left on screen once the store is reached; a single large 3D "B" that sits over the featured pieces and makes the collection feel premium.
- **Non-goals:** changing the store content, product cards, cart or checkout; changing colours, fonts or layout of the cards; a 3D object anywhere outside `/secret`.
- **Anti-goals (failure even if it "works"):** a stuttering or blank reel; three.js slowing the first paint of `/secret` on 4G; the logo blocking clicks on the cards; a battery-draining render loop while the logo is off screen; motion forced on people who set "reduce motion".

## Approaches

**Reel**
- **A. Pinned reel, store slides over it** — needs dead scroll distance and the store title crosses a half-visible video. Rejected.
- **B. Reel scrolls away while fading (chosen)** — no sticky column, no corner. As the page scrolls, the reel's opacity goes from 1 to 0, it scales down slightly and lags a little behind the scroll (parallax). The store follows directly below at full width. One layout for desktop and mobile.
- **C. Keep the left column, only add a fade** — contradicts "it must disappear". Rejected.

**3D logo**
- **A. Real WebGL with three.js (chosen)** — the logo is angular, so an extrusion with a small bevel and a satin material looks right from every angle and can react to light.
- **B. CSS 3D with stacked copies of the PNG** — no dependency, but looks flat from the side. Rejected.
- **C. Pre-rendered spin (video or sprite sheet)** — heavy, not interactive. Rejected.

**Placement** — one large logo (chosen) vs a small one on each card (rejected by the owner).

## Design

### Reel
- Remove the desktop left column (geometry measuring, sticky column), the mobile corner thumbnail, and `ReelPlayer`'s `compact` / `onExpand` mode with its `t.store.reel.expand` copy.
- One layout for every size: the reel centred, 9:16, about 80% of the visible height, with the "Explorar coleção ↓" cue beneath. The store header and grid follow below at full container width.
- A scroll-linked fade drives opacity (1 → 0), scale (1 → about 0.94) and a small upward lag (parallax). The fade starts as soon as the reel starts leaving (or immediately when it is at the top) and is complete before the reel's lower half has left the screen. Playback pauses at the first scroll and resumes when the visitor returns to the top (existing `active` behaviour).
- The cue fades with the reel.
- **Reduced motion:** no autoplay, no scroll transforms, no fade; the poster with its play button shows and the store sits directly below.
- Known gotcha from the current code: framer-motion hands scroll-linked opacity to a native scroll timeline that snaps back to visible once the target is scrolled past. Do not use scroll-linked motion values for the fade: a plain scroll listener writes the styles directly (no React state per scroll event), and check in a real browser that the reel stays gone after scrolling past it and comes back when scrolling up.

### 3D Bold logo
- **Shape:** trace `public/favicon.png` (white angular "B" on transparent) once, with a script, into a simplified polygon path stored in the repo (e.g. `src/lib/boldLogoPath.js`). Nothing traces at runtime. The result is extruded with a small bevel into a `THREE.ExtrudeGeometry`.
- **Look:** satin white with soft studio lighting and a thin orange (`#f97316`, the site accent) rim so it reads on both the dark and light theme and over the photos. The owner's art direction (black/white, orange accent) is kept.
- **Position:** centred on the featured grid, overlapping the photos where the four cards meet. Two columns on desktop puts it on the cross between the cards; one column on mobile puts it on the seam between card 2 and card 3. About 220–280 px on desktop, about 140 px on mobile. The canvas is transparent, `pointer-events: none` and sits above the cards, so hover, swipe and clicks on the cards still work.
- **Motion:** a slow sway of about ±45° around the front-facing pose (never a full turn, because the back of an extrusion is a mirrored "B"); tilts toward the pointer on desktop; scroll adds a little extra rotation. A tiny float when idle.
- **Loading:** three.js is code-split (`React.lazy`) and only mounted when the featured grid is within about one screen of the viewport, so the reel's own loading is never competing with it. Until then nothing renders.
- **Cost control:** pixel ratio capped at 2; the render loop runs only while the canvas is on screen and the tab is visible; renderer, geometry and materials are disposed on unmount.
- **Reduced motion:** one still frame at a fixed three-quarter angle, no loop, no pointer tilt.
- **No WebGL:** render nothing (the store works without it).
- **Accessibility:** decorative, `aria-hidden="true"`.

### Tests
- jsdom has no WebGL, so tests cover: the reel component no longer renders a corner thumbnail and applies the fade as scroll progress changes; the logo wrapper mounts only near the viewport, renders nothing without WebGL, and is `aria-hidden`; the pure functions (scroll → fade values, pointer → tilt) with unit tests. The three.js scene itself is checked in the browser.

## Decisions I made (please check)
1. Placement at the centre of the featured grid, with the sizes above.
2. Material: satin white with an orange rim (works on both themes); I'll check both in the browser.
3. three.js added as a dependency (about 150 KB gzipped, loaded only on `/secret` and only when near the viewport).
4. Mobile also loses the thumbnail to jump back to the top; the visitor just scrolls up, as with any page.
5. The earlier spec's "store rises on the right" is replaced by a full-width store.
6. The logo sways instead of spinning a full turn, so the mirrored back of the "B" is never shown.

## Left to the builder
Exact fade distances and easing, bevel size, light positions, float amplitude, and the polygon simplification tolerance.

## Addendum (2026-12-03, after the owner saw it): the logo moves to the hero

The owner found the logo "broken, just dropped in the middle of the site" on the collection page and asked for a better effect in the hero, in the layer of the hero's video card (`absolute inset-0` gradient overlay). Changes:

- **Collection:** the 3D logo is removed from the featured grid (`FeaturedLogo` and its tests deleted); `SecretPage.jsx` is back to its original markup. The reel fade stays.
- **Hero:** `HeroLogo` fills the video card with the live 3D logo on a `bg-neutral-950` layer under the existing gradient overlay. The brand video (`/boldmens-logo.mp4`) is now the fallback: it shows when WebGL is unsupported, the 3D chunk fails to load, or the scene cannot be created. The 3D code is requested only when the browser is idle (`requestIdleCallback`, 300 ms timer where it is missing). The card keeps its original shape (`lg:aspect-[400/711]` replaces the video's intrinsic ratio).
- **Better effect:** polished dark chrome (metalness 1, roughness 0.22, clearcoat) with the orange rim light, an entrance (`introPose`, 1.8 s: swings in from small, turned and tipped, easing out), more breathing room around the logo (`FIT_MARGIN`), and a first frame drawn before the card is revealed. Sway, pointer tilt and scroll rotation are unchanged; reduced motion shows one still frame.
- Files: `src/components/logo3d/{BoldLogo3D.jsx, createLogoScene.js}` (moved out of `store/`), `src/components/HeroLogo.jsx`, `src/lib/logoMotion.js` (+ `introPose`).

### Addendum 2 (2026-12-03): no black card, the model follows the theme

The owner then asked to drop the black background and keep only the 3D model, adapting to the dark and light modes.

- **Hero:** the `<article>` is now a transparent slot (no border, background, shadow or `overflow-hidden`); the canvas floats directly on the page. The framed dark card (`bg-neutral-950`, rounded border, gradient overlay) survives only around the video **fallback**, so the no-WebGL path looks as it did before.
- **Theme:** `Hero` reads `useTheme()` and passes `theme` ("dark" | "light") through `HeroLogo` → `BoldLogo3D` → `createLogoScene`. `LOOKS` holds one material recipe per theme: bright polished chrome on the dark page, dark graphite chrome on the white page (the orange rim stays in both). Toggling the theme calls `setTheme`, which re-skins the existing material and redraws one frame: the scene, geometry and canvas are not rebuilt.
- **Size:** with no card to frame it, `FIT_MARGIN` went from 1.3 to 1.12 so the logo fills its slot (checked across the sway, desktop 1024 and mobile 375, both themes: no clipping).
