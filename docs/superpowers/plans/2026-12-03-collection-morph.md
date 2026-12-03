# Collection Morph Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline). Steps use checkbox syntax.

**Goal:** On `/secret`, a scroll-driven band where points flow through the shop's pieces, become the chrome Bold "B", and drain down into the store.

**Architecture:** Pure maths in `src/lib` (outline sampling, timeline, scroll mapping) with unit tests; a three.js scene in the existing lazy 3D chunk (`Points` + shader for the cloud, the hero's chrome "B" mesh for the solid state); a small React wrapper that pins a sticky stage and mounts the chunk when near.

**Tech Stack:** React 18, Tailwind 3, three 0.187 (existing lazy chunk), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-03-collection-morph-design.md`

## Global Constraints

- Work on `main`, **do not commit or push** unless the owner asks. Art direction unchanged (black/white, `#f97316` accent).
- No new dependency. three.js stays in its lazy chunk; nothing in `src/lib` imports three.
- Band: wrapper `250svh`, sticky stage `top-20`; reduced motion → `60svh`, no pin, no loop. `aria-hidden="true"`, `pointer-events-none`. No WebGL / chunk failure / scene failure → render nothing.
- Timeline fractions: assemble 0.14, four units of 0.16 (hold 1/3, morph 2/3), "B" hold 0.10, dissolve 0.12 (sum 1.00).
- Points: 9 000 (5 000 when the stage is narrower than 600 px); pixel ratio ≤ 2; loop only while on screen and tab visible; dispose everything on unmount.
- Tests: `npx vitest run`, `npx eslint .`, `npm run build`. Dev server: `preview_start` `{name: "dev"}`.

## Review Focus

1. Sticky must really pin (no `overflow` ancestor): verify in the browser.
2. The band must not trap scroll or cover cards when the scene never loads (chunk failure → no wrapper height left behind).
3. Theme toggle mid-scroll re-skins both dots and chrome.
4. Narrow screens: shapes fit the stage width.
5. Leaving the page (route change) frees the WebGL context.

### Task 1: Outline sampling (`src/lib/morphShapes.js`)

**Interfaces — Produces:** `pathToPolygon(d: string, steps?: number): [number, number][]` (absolute `M L Q C Z`, y up); `STAGE_NAMES: ["cap","tshirt","jacket","socks","logo"]`; `SHAPES: {name, polygons, strokes, depth}[]` normalised so the larger side is 1 and the box is centred; `mulberry32(seed): () => number`; `sampleShape(shape, count, random): Float32Array` (x,y,z triples, sorted by x); `buildMorphBuffers(count, seed): { positions: Float32Array[]; seeds: Float32Array }` (`seeds` = 4 floats per point: three in [-1,1], one in [0,1]).

- [ ] Test first: `pathToPolygon` flattens lines and curves and ends on the target; `SHAPES` has the five stages in order and each fits the unit box; the logo shape equals the traced polygon; `sampleShape` returns `count*3` floats, every point inside its shape's bounds, deterministic for equal seeds, sorted by x; `buildMorphBuffers` gives five equal-length buffers and `4*count` seeds in range.
- [ ] Run (RED), implement, run (GREEN).

### Task 2: Timeline and scroll mapping (`src/lib/morphTimeline.js`)

**Interfaces — Produces:** `ASSEMBLE`, `STILL_PROGRESS`; `morphState(progress): {from, to, mix, scatter, fall, solid, glow}`; `pinnedProgress({top, height}, {stickyTop, stickyHeight}): number`.

- [ ] Test first: p=0 scattered cap (`scatter 1`); end of assemble formed (`scatter 0`, from 0 to 1, mix 0); holds keep `mix 0`; mid-morph `0<mix<1` with the right indices; after the last morph `from 3 to 4, mix 1`; `solid` 0 until the "B" hold, 1 by its end, back to 0 in the dissolve; `fall` 0 until dissolve, 1 at p=1; input clamped; `glow` 1 with no solid, lower with solid. `pinnedProgress`: 0 well before, reaches `ASSEMBLE` exactly when the pin starts, 1 when it releases, monotonic, no NaN when the wrapper is not taller than the stage.
- [ ] RED, implement, GREEN.

### Task 3: Scene and canvas (`src/components/logo3d/`)

**Interfaces — Produces:** `logoMesh.js`: `LOOKS`, `ORANGE`, `createLogoMesh(theme) → {group, setLook(name), dispose()}`, `createLogoLights() → [key, rim]`, `createEnvironment(renderer) → {texture, dispose()}` (extracted from `createLogoScene.js`, which then uses them; hero unchanged). `createMorphScene(canvas, {reducedMotion, theme, getProgress}) → {resize, setPointer, setRunning, renderFrame, setTheme, dispose}`. `MorphCanvas.jsx` default export `({reducedMotion, theme, getProgress, onReady, onFail})`.

- [ ] Refactor `createLogoScene.js` onto `logoMesh.js`; run the 3D tests and check the hero in the browser (both themes).
- [ ] Test first (`MorphCanvas.test.jsx`, scene mocked like `BoldLogo3D.test.jsx`): creates the scene with the canvas, theme, and `getProgress`; disposes once on unmount; `onReady` after first frame; `onFail` and no canvas if creation throws; loop runs only on screen and tab visible; theme change calls `setTheme` without rebuilding; reduced motion draws one frame and never runs.
- [ ] RED, implement `MorphCanvas.jsx` then `createMorphScene.js`, GREEN; the scene itself is checked in the browser.

### Task 4: Band component and page (`src/components/store/CollectionMorph.jsx`, `src/pages/SecretPage.jsx`)

**Interfaces — Consumes:** `webglSupported`, `useMediaQuery`, `useTheme`, `pinnedProgress`, lazy `MorphCanvas`.

- [ ] Test first (`CollectionMorph.test.jsx`, `MorphCanvas` and `webgl` mocked): renders nothing without WebGL; with WebGL the band is `aria-hidden` and tall, and mounts no canvas until it is near the viewport; mounts it when near; passes the theme; reduced motion → short, un-pinned band; chunk failure or `onFail` → renders nothing.
- [ ] RED, implement, GREEN; add `<CollectionMorph />` as the first child of `ReelReveal` in `SecretPage.jsx` (existing page tests stay green).
