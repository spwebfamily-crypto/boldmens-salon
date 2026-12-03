# Reel Fade and 3D Bold Logo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On `/secret`, the reel fades away on scroll instead of parking in a corner, and one large 3D Bold "B" floats over the featured clothes.

**Architecture:** The desktop left column and mobile corner thumbnail are replaced by one layout: reel on top, store below at full width; a scroll handler writes opacity/scale/offset straight onto the reel frame (no React state per scroll event). The logo is a three.js extrusion of a polygon traced once from `public/favicon.png`, in a lazy-loaded chunk that mounts only when the featured grid is near the viewport.

**Tech Stack:** React 18, Tailwind 3, Vitest 5 + Testing Library (jsdom), `three` (new runtime dependency, lazy chunk), Pillow for the one-off trace script.

**Spec:** `docs/superpowers/specs/2026-12-03-reel-fade-and-bold-logo-3d-design.md` (replaces the left-column parts of `2026-12-03-store-reel-reveal-design.md`)

## Global Constraints

- Work on `main` in the working tree; **do not commit or push** unless the owner asks (each task ends with a checkpoint instead).
- Art direction unchanged: black/white, `orange-500` (`#f97316`) accent, Poppins, `rounded-[32px]` frames, no glows or gradients.
- `three` is the only new dependency; it must live in a separate lazy chunk (not in the entry or `SecretPage` chunk).
- Logo: transparent canvas, `pointer-events-none`, `aria-hidden="true"`, pixel ratio ≤ 2, render loop only while on screen **and** tab visible, everything disposed on unmount. Desktop slot 224×280 px (`md:`), mobile 112×140 px. Mounted only when the featured grid is within one viewport height.
- `prefers-reduced-motion: reduce` → reel: no autoplay, no scroll transforms, no cue; logo: one still frame, no loop, no pointer tilt. No WebGL → logo renders nothing.
- Reel fade values: starts when the reel's top is `FADE_LEAD = 160` px below the viewport top (immediately if it is already above that), ends after `0.6 × reel height` of scrolling; opacity `1 − p`, scale `1 − 0.06p`, offset `48p` px; playback pauses once `p ≥ 0.05`; cue hidden once `p ≥ 0.15`.
- Logo motion: yaw `sin(t·0.6)·0.8 + (scroll − 0.5)·0.8` rad, plus pointer tilt `{x: −ny·0.25, y: nx·0.3}` rad (inputs clamped to [−1, 1]); worst case stays under π/2 so the mirrored back never shows.
- Tests: `npm test` (Vitest), `npm run lint`. Dev server: `preview_start` with `{name: "dev"}` (port 5173).

## Review Focus

1. Reel pushed down by the payment banner (`OrderStatus` above it) must not fade before it nears the top → Task 2 test.
2. Reel must stay gone after scrolling far past it and come back fully when returning to the top (framer-motion's scroll-timeline snap-back bug) → Task 2 test + browser check.
3. Logo must never swallow clicks, hover or swipes on the product cards → Task 6 test + browser check.
4. WebGL missing or scene creation throwing must leave the store intact and blank where the logo would be → Tasks 5 and 6 tests.
5. Loop must stop when the logo is off screen or the tab is hidden, and everything is released on unmount (language switch, route change) → Task 5 tests.

---

### Task 1: Reel fade maths

**Files:**
- Create: `src/lib/reelFade.js`
- Test: `src/lib/reelFade.test.js`

**Interfaces:**
- Produces:
  - `FADE_LEAD = 160`, `FADE_DISTANCE_RATIO = 0.6`, `PAUSE_BELOW = 0.05`, `CUE_BELOW = 0.15`
  - `fadeProgress(scrollY: number, { top: number, height: number }): number` — `top` is the reel's document offset; result clamped to 0..1; `height <= 0` must not produce `NaN` (returns 1 once `scrollY` passes the start, else 0).
  - `fadeStyle(progress: number): { opacity: number, scale: number, y: number }`

- [ ] **Step 1: Write the failing tests** (`reelFade.test.js`), covering: `fadeProgress(0, {top: 100, height: 600}) === 0`; `fadeProgress(360, {top: 100, height: 600}) === 1` and `fadeProgress(180, …) === 0.5`; with `top: 1200` it is `0` at `scrollY` 900 and `1` at 1400 (start = 1040, distance 360); negative `scrollY` gives `0`; `{top: 100, height: 0}` gives `0` at 0 and `1` at 50 (never `NaN`); `fadeStyle(0)` equals `{opacity: 1, scale: 1, y: 0}`; `fadeStyle(1)` equals `{opacity: 0, scale: 0.94, y: 48}`; `fadeStyle(0.5).opacity` is `0.5`.
- [ ] **Step 2: Run** `npx vitest run src/lib/reelFade.test.js` — expect FAIL (module missing).
- [ ] **Step 3: Implement** both functions with the constants above (`start = Math.max(0, top − FADE_LEAD)`, `distance = height × FADE_DISTANCE_RATIO`).
- [ ] **Step 4: Run** the same command — expect PASS.
- [ ] **Step 5: Checkpoint:** `npm run lint`.

### Task 2: Reel fades away; corner and left column removed

**Files:**
- Modify: `src/components/store/ReelReveal.jsx` (rewrite), `src/components/store/ReelPlayer.jsx` (drop `compact` and `onExpand`), `src/data/translations.js` (delete the four `expand:` lines under `store.reel`, PT/EN/ES/RU)
- Test: `src/components/store/ReelReveal.test.jsx` (replace), `src/components/store/ReelPlayer.test.jsx` (delete the "compact" test)

**Interfaces:**
- Consumes: `fadeProgress`, `fadeStyle`, `PAUSE_BELOW`, `CUE_BELOW` from Task 1; `useMediaQuery("(prefers-reduced-motion: reduce)")`.
- Produces: `ReelReveal({ children })` default export — one layout for every width. Test ids: `reel-frame` (the inner element that receives the transform and opacity), and the cue is found by its text "Explorar coleção".

- [ ] **Step 1: Write the failing tests** in `ReelReveal.test.jsx`. Helpers: `stubLayout({ top, height })` defines `HTMLElement.prototype.offsetHeight` and mocks `getBoundingClientRect` to return `{ top, height }`; `scrollTo(y)` defines `window.scrollY` and fires `scroll` inside `act`. Keep the existing `matchMedia`/`IntersectionObserver`/`ResizeObserver` stubs. Tests (layout `top: 100, height: 600` unless noted):
  - "renders the reel and the store content with only the player's two controls" → `video` present, `store content` present, `getAllByRole("button")` has length 2.
  - "fades the reel out while scrolling and back in at the top" → `reel-frame` style opacity is `"1"` at 0, `"0.5"` at 180, `"0"` at 360, `"0"` at 5000, and `"1"` again after `scrollTo(0)`; at 360 `transform` contains `scale(0.94)`.
  - "does not fade before the reel nears the top (payment banner above it)" with `top: 1200` → opacity `"1"` at 0 and at 900, `"0"` at 1400.
  - "pauses the video once scrolling starts and resumes at the top" → after `scrollTo(100)` `pause` was called; after `scrollTo(0)` `play` is called again (`waitFor`).
  - "hides the scroll cue once scrolled" → cue text has class `opacity-100` at 0 and `opacity-0` after `scrollTo(100)`.
  - "with reduced motion: no fade, no cue" → after `scrollTo(400)` `reel-frame` opacity style is `""` and the cue text is absent.
- [ ] **Step 2: Run** `npx vitest run src/components/store` — expect the new `ReelReveal` tests to FAIL.
- [ ] **Step 3: Rewrite `ReelReveal.jsx`.** Structure: `container mx-auto max-w-7xl px-4 pb-24` › untransformed slot `ref={slotRef}` with width `w-[min(100%,calc((100svh-9rem)*9/16))] mx-auto` › inner `reel-frame` with `ref={frameRef}` and `will-change-[opacity,transform]` › `ReelPlayer`; then the cue (unless reduced motion), then `<div className="mx-auto mt-12 max-w-6xl">{children}</div>`. Measure `{ top: rect.top + window.scrollY, height: slot.offsetHeight }` from the **slot** (never the transformed frame) in `useLayoutEffect`, on `ResizeObserver` and on `resize`. A passive `scroll` listener (skipped for reduced motion) computes `fadeProgress`, writes `opacity`, `transform: translateY(…px) scale(…)` straight to `frameRef.current.style`, and calls `setActive(p < PAUSE_BELOW)` / `setShowCue(p < CUE_BELOW)` (state only changes at the thresholds). Run it once on mount so a reload mid-page is correct. Keep `ScrollCue` as is, in flow under the reel. No framer-motion in this file.
- [ ] **Step 4: Edit `ReelPlayer.jsx`:** remove the `compact` branch, `compact`/`onExpand` props and prop-types; keep `aria-hidden` handling out. Remove the four `expand` translation lines (first confirm with `grep -rn "reel.expand\|expand:" src` that nothing else uses them). Delete the compact test.
- [ ] **Step 5: Run** `npx vitest run` — expect all PASS; then `npm run lint`.
- [ ] **Step 6: Browser check** (dev server, `/secret`): at 1024 px and at the mobile preset, scrolling fades the reel and nothing of it remains at the left or in a corner; scrolling back to the top restores it and the video resumes; the store grid reads well at full width at 1024 / 1280 / 1440 px (tune `max-w-6xl` if the featured cards look oversized, keeping the art direction).
- [ ] **Step 7: Checkpoint:** leave changes uncommitted.

### Task 3: Trace the logo into a polygon

**Files:**
- Create: `scripts/trace-logo.py`, `src/lib/boldLogoPath.js` (generated, committed as source)

**Interfaces:**
- Produces: `export const BOLD_LOGO_POLYGONS: ReadonlyArray<ReadonlyArray<readonly [number, number]>>` — one outer contour per connected piece of the "B", y up, bounding box centred on the origin and **height exactly 1** (width ≈ 0.798); `export const BOLD_LOGO_ASPECT = 1619 / 2028`.

- [ ] **Step 1: Write `scripts/trace-logo.py`** (pure Python + Pillow, no numpy): threshold `public/favicon.png` alpha at 127, downscale 4×, find connected pieces, trace each outer boundary, simplify (Douglas–Peucker, about 1.2 px tolerance at that scale), normalise as above, and write `src/lib/boldLogoPath.js`.
- [ ] **Step 2: Run** `python3 scripts/trace-logo.py`. It must also rasterise the polygons back and print the overlap with the source mask. Expect: intersection-over-union ≥ 0.985, every polygon ≤ 40 vertices, piece count printed (the owner's logo has 2–3 pieces).
- [ ] **Step 3: Spot-check** by saving the rasterised polygons next to the source in the scratchpad and viewing both images.
- [ ] **Step 4: Checkpoint:** `npm run lint` (the generated file must pass).

### Task 4: Logo motion helpers and WebGL detection

**Files:**
- Create: `src/lib/logoMotion.js`, `src/lib/webgl.js`
- Test: `src/lib/logoMotion.test.js`

**Interfaces:**
- Produces:
  - `tiltFromPointer(nx: number, ny: number): { x: number, y: number }` — clamps inputs to [−1, 1]; `{ x: −ny·0.25, y: nx·0.3 }`
  - `spinAngle(seconds: number, scrollProgress: number): number` — `sin(seconds·0.6)·0.8 + (scrollProgress − 0.5)·0.8`
  - `scrollProgressFor(rect: { top: number, height: number }, viewportHeight: number): number` — `(viewportHeight − top) / (viewportHeight + height)` clamped to 0..1
  - `webglSupported(): boolean` — tries `webgl2` then `webgl` on a throwaway canvas; `false` on any error

- [ ] **Step 1: Write the failing tests:** `tiltFromPointer(0, 0)` is `{x: 0, y: 0}` (use `toBeCloseTo`, `-0` safe); `tiltFromPointer(5, −5)` equals `tiltFromPointer(1, −1)`; `|spinAngle(t, s)| + 0.3 < π/2` for `t` in 0..100 step 0.1 and `s` in {0, 0.5, 1}; `spinAngle(0, 0.5) === 0`; `scrollProgressFor({top: 800, height: 300}, 800) === 0`, `{top: −300, height: 300}` gives `1`, and a rect centred in the viewport gives about `0.5`.
- [ ] **Step 2: Run** `npx vitest run src/lib/logoMotion.test.js` — expect FAIL.
- [ ] **Step 3: Implement** the three pure functions and `webglSupported` (not unit-tested: jsdom has no WebGL; Task 6 mocks it).
- [ ] **Step 4: Run** the same command — expect PASS. `npm run lint`.

### Task 5: three.js scene and `BoldLogo3D`

**Files:**
- Create: `src/components/store/logo3d/createLogoScene.js`, `src/components/store/BoldLogo3D.jsx`
- Test: `src/components/store/BoldLogo3D.test.jsx`
- Modify: `package.json`, `package-lock.json` (`npm install three`)

**Interfaces:**
- Consumes: `BOLD_LOGO_POLYGONS` (Task 3), `tiltFromPointer`, `spinAngle`, `scrollProgressFor` (Task 4).
- Produces:
  - `createLogoScene(canvas: HTMLCanvasElement, options: { reducedMotion: boolean }): { resize(width: number, height: number): void, setPointer(nx: number, ny: number): void, setScrollProgress(progress: number): void, setRunning(running: boolean): void, renderFrame(): void, dispose(): void }` — throws if the WebGL context cannot be created.
  - `BoldLogo3D({ reducedMotion }: { reducedMotion: boolean })` default export — fills its parent, renders a `<canvas>`; renders `null` if the scene throws.

- [ ] **Step 1: Write the failing tests** in `BoldLogo3D.test.jsx` with `vi.mock("./logo3d/createLogoScene")` returning a fake scene (`vi.fn()` methods) and stubs for `IntersectionObserver` (capture callback) and `ResizeObserver`:
  - "creates the scene on its canvas and disposes it once on unmount".
  - "renders no canvas and does not throw when the scene cannot be created" (`createLogoScene` throws).
  - "runs the loop only while on screen and the tab is visible": intersecting → `setRunning(true)`; not intersecting → `setRunning(false)`; `document.visibilityState = "hidden"` plus a `visibilitychange` event → `setRunning(false)`.
  - "forwards pointer position as −1..1 values": `pointermove` on `window` at the viewport corner → `setPointer(1, 1)`-style normalised call.
  - "with reduced motion draws one frame, never runs and ignores the pointer": `renderFrame` called, `setRunning` never called with `true`, `setPointer` not called after a `pointermove`.
- [ ] **Step 2: Run** `npx vitest run src/components/store/BoldLogo3D.test.jsx` — expect FAIL.
- [ ] **Step 3: `npm install three`** (record the installed version in your report).
- [ ] **Step 4: Implement `createLogoScene.js`.** Build each polygon as a `THREE.Shape`, `ExtrudeGeometry` with a small bevel (depth about 0.12 of the logo height, bevel about 0.02), pieces in one `Group` centred at the origin; `MeshPhysicalMaterial` satin white (roughness about 0.35, light clearcoat) lit by `RoomEnvironment` (`three/addons/environments/RoomEnvironment.js`, via `PMREMGenerator`) plus one directional light and an orange `0xf97316` rim light behind. Transparent `WebGLRenderer` (`alpha: true`, `antialias: true`, pixel ratio `min(devicePixelRatio, 2)`), perspective camera sized so the logo fits the canvas with room to tilt. Per frame: rotation y = `spinAngle(elapsed, scroll)` + `tiltFromPointer(...).y`, rotation x = `tiltFromPointer(...).x`, plus a small idle float on y position; ease the pointer value so tilt is smooth. `setRunning` starts/stops a `requestAnimationFrame` loop; `renderFrame` draws once; `dispose` stops the loop and disposes geometries, materials, the environment texture and the renderer.
- [ ] **Step 5: Implement `BoldLogo3D.jsx`:** canvas fills the parent; in an effect create the scene (catch → `setFailed(true)` → render `null`), `ResizeObserver` on the parent calls `resize`, `IntersectionObserver` + `visibilitychange` combine into `setRunning(onScreen && !document.hidden && !reducedMotion)`, `window` `pointermove` (skipped for reduced motion) and `scroll` (progress via `scrollProgressFor` on the parent's rect) feed the scene; reduced motion calls `renderFrame()` after each resize instead of running. Cleanup removes every listener and calls `dispose()` once.
- [ ] **Step 6: Run** `npx vitest run` — expect all PASS; `npm run lint`.
- [ ] **Step 7: Checkpoint:** leave changes uncommitted.

### Task 6: `FeaturedLogo` on the featured grid, then full verification

**Files:**
- Create: `src/components/store/FeaturedLogo.jsx`
- Test: `src/components/store/FeaturedLogo.test.jsx`
- Modify: `src/pages/SecretPage.jsx` (featured grid gets `relative` and renders `<FeaturedLogo />` as its last child)

**Interfaces:**
- Consumes: `webglSupported` (Task 4), default export of `BoldLogo3D` (Task 5, loaded with `React.lazy`), `useMediaQuery`.
- Produces: `FeaturedLogo()` default export — absolutely positioned at the centre of its positioned parent: `pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 h-[140px] w-[112px] md:h-[280px] md:w-[224px]`, `aria-hidden="true"`; mounts `BoldLogo3D` (inside `Suspense fallback={null}`) only after an `IntersectionObserver` with `rootMargin: "100% 0px"` reports it near the viewport.

- [ ] **Step 1: Write the failing tests** (mock `../../lib/webgl` and `./BoldLogo3D` with a stub rendering `<canvas data-testid="logo-canvas" />` and exposing its `reducedMotion` prop as `data-reduced`; capture the observer callback):
  - "renders nothing at all when WebGL is not supported" → `container` is empty.
  - "does not mount the 3D logo until the slot is near the viewport" → no canvas first; after `isIntersecting: true` the canvas appears (`findByTestId`).
  - "is decorative and click-through" → the slot has `aria-hidden="true"` and the class `pointer-events-none`.
  - "passes reduced motion to the logo" → `data-reduced="true"` when `prefers-reduced-motion` matches.
- [ ] **Step 2: Run** `npx vitest run src/components/store/FeaturedLogo.test.jsx` — expect FAIL; implement; run again — expect PASS.
- [ ] **Step 3: Wire into `SecretPage.jsx`** and run `npx vitest run` and `npm run lint` — expect all PASS.
- [ ] **Step 4: Bundle check:** `npm run build`; confirm `three` is in its own chunk and not in the entry or `SecretPage` chunk (list `dist/assets` by size; report the chunk size). Do not keep `dist/` if it is untracked.
- [ ] **Step 5: Browser check** on `/secret`, saving screenshots and viewing them: logo sits on the cross of the four cards at 1024 and 1440 px, on the seam between cards 2 and 3 at the mobile preset; looks right in dark **and** light theme (toggle the theme button); sways, follows the mouse and shifts with scroll; **clicking and hovering a card under the logo still works**; scrolling it off screen stops the loop (check with a `requestAnimationFrame` counter in `javascript_tool` or a console probe); reduced motion (emulate via `matchMedia` override or devtools setting) shows one still frame; no console errors; the reel still fades first and the video is not slowed by the logo chunk loading (check `read_network_requests`: the three chunk is requested only after scrolling near the grid).
- [ ] **Step 6: Final checkpoint:** `npm test`, `npm run lint`, `git status`. Report what changed and what was not verified; leave everything uncommitted for the owner.
