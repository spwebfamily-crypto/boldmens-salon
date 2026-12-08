# Collection morph — pieces that turn into the Bold "B" (short design)

Date: 2026-12-03 · Status: approved by the owner in chat ("Sim, pode fazer") · Branch: `main`
Builds on: `2026-12-03-reel-fade-and-bold-logo-3d-design.md` (the 3D logo lives in the hero; the collection page lost its logo).

## Intent

The owner saw that the collection (`/secret`) has no 3D object any more and asked for "something that transforms into the brand symbol, an object that transforms into the collection / clothing store". The first logo on this page failed because it was dropped on top of the product cards with no role. This one has its own space and a story: the pieces the shop sells become the brand's symbol, and the symbol opens into the store.

- **Goals:** a scroll-driven transformation that makes the visitor feel the collection becomes the brand; premium, readable on both themes; reuses the hero's chrome "B" so the brand looks the same everywhere.
- **Non-goals:** changing store content, cards, cart, checkout, or the hero logo; landing particles exactly on the product cards.
- **Anti-goals (failure even if it "works"):** it covers or blocks the cards; it costs first-paint speed or battery; it traps the visitor in dead scroll; it hides the store when WebGL is missing; motion forced on people who set "reduce motion".

## Approaches

- **A. Particle morph driven by scroll (chosen).** One cloud of points flows through silhouettes of the real pieces (cap → t-shirt → jacket → socks), gathers into the "B", then the solid chrome "B" fades in and, at the end, breaks apart and drains down toward the store. Points morph between shapes with different outlines without any mesh surgery, and look good on both themes.
- **B. Mesh morph of one extruded object.** Needs every shape to share a vertex layout; looks stretched in the middle of the change. Rejected.
- **C. A single rigid garment (hanger) that spins and changes colour.** Tells nothing about the collection. Rejected.

## Design

- **Placement:** a band between the reel and the "BOLD COLLECTION" title. Its wrapper is `250svh` tall and a sticky inner stage (`top-20`, about one screen) stays pinned while the visitor scrolls through the wrapper; then the title and grid follow. The title is pulled up `25svh` into the end of the band (negative bottom margin), so the points fall onto it instead of onto an empty screen. Reduced motion: no pin, a `60svh` static band showing the solid "B".
- **Progress:** `pinnedProgress` maps the wrapper's position to 0..1; it starts a little before the pin (the lead is sized so the first shape has just finished forming when the pin starts) and reaches 1 when the pin releases.
- **Timeline (`morphState`):** assemble (scattered points gather into the cap, 14%), four holds-then-morphs (cap → t-shirt → jacket → socks → B, 16% each, a third of each as a hold), a hold on the "B" while the solid chrome "B" fades in over the points (10%), then dissolve (12%): the solid fades out and the points fall away downward and fade.
- **Shapes:** hand-authored outlines (SVG-style path strings flattened to polygons) for cap, t-shirt, jacket (with a zip line) and a pair of socks; the "B" is the traced polygon the hero uses. Each shape is normalised to fit a unit box. Points: about a third on the outline, the rest filling it, sorted left to right so each point moves to a nearby one instead of crossing the whole shape.
- **Look:** soft round dots; silver on dark, graphite on light, about 8% orange sparks; chrome "B" with the hero's materials (`LOOKS`). The cloud sways slightly and tilts toward the pointer; never more than the hero's angle limits.
- **Cost control:** the 3D chunk (the same three.js chunk the hero loads) is requested only when the band is within one screen of the viewport; 9 000 points (5 000 on narrow screens); pixel ratio ≤ 2; render loop only while on screen and the tab is visible; everything disposed on unmount.
- **Fallbacks:** no WebGL 2 (three.js 0.187 cannot use WebGL 1, so the probe asks for 2 only and gives its context back), chunk fails to load, or scene creation throws → the band renders nothing and the store follows the reel directly. A scene that fails half-built releases its renderer and context (`releaseRenderer`). `aria-hidden`, `pointer-events-none`.
- **Robustness (from the independent review):** the outline parser throws on malformed paths and `sampleShape` throws on outlines it cannot fill, instead of looping; the point buffers are built once per page and reused; the dot edge uses `1.0 - smoothstep(0.18, 0.5, d)` (well defined on every GPU); the points always draw before the chrome B (`renderOrder`); the pin offset is read from the stage's computed CSS so it follows the root font size.

## Decisions I made (please check)

1. Final state drains downward toward the store instead of landing on each card (the cards are outside the canvas).
2. About 1.5 screens of extra scroll for the band (pinned).
3. Silhouettes are drawn by me as simple outlines (no photo-based tracing).
4. The solid chrome "B" shares its code with the hero (`logoMesh.js`), so both stay identical.
5. The store title overlaps the last quarter screen of the band (see Placement); without it the last half screen of scroll was empty.

## Left to the builder

Easing, point size and counts, per-point delay spread, outline vertex positions, sway amplitude.
