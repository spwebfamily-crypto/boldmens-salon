import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTheme } from "../../contexts/ThemeContext";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { pinnedProgress } from "../../lib/morphTimeline";
import { webglSupported } from "../../lib/webgl";

// If the chunk cannot be fetched (flaky network, stale tab after a deploy) the band is removed so the
// store simply follows the reel; an unhandled rejection inside Suspense would unmount the whole page.
function ChunkFailed({ onFail }) {
  useEffect(() => {
    onFail?.();
  }, [onFail]);
  return null;
}

ChunkFailed.propTypes = { onFail: PropTypes.func };

// three.js stays in its own chunk, requested only when the band is near the viewport.
const MorphCanvas = lazy(() => import("../logo3d/MorphCanvas").catch(() => ({ default: ChunkFailed })));

const STICKY_TOP_FALLBACK = 80; // px: Tailwind's top-20 at the default root font size

// Where the stage pins, as the browser resolved its `top-20` (5rem): it moves with the root font size.
function stickyTopOf(stage) {
  const top = parseFloat(window.getComputedStyle(stage).top);
  return Number.isFinite(top) ? top : STICKY_TOP_FALLBACK;
}

function MorphBand() {
  // Without a ThemeProvider (a bare test, say) the page is dark, the site's default look.
  const theme = useTheme()?.theme ?? "dark";
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const bandRef = useRef(null);
  const stageRef = useRef(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  useEffect(() => {
    const band = bandRef.current;
    if (!band) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(band);
    return () => observer.disconnect();
  }, []);

  // Where the band is in its story, read from where it sits on screen at the moment of each frame.
  const getProgress = useCallback(() => {
    const band = bandRef.current;
    const stage = stageRef.current;
    if (!band || !stage) return 0;
    const { top, height } = band.getBoundingClientRect();
    return pinnedProgress({ top, height }, { stickyTop: stickyTopOf(stage), stickyHeight: stage.offsetHeight });
  }, []);

  if (failed) return null;
  return (
    <section
      ref={bandRef}
      data-testid="collection-morph"
      aria-hidden="true"
      className={`pointer-events-none relative ${reducedMotion ? "mb-8 h-[60svh] md:mb-12" : "-mb-[25svh] h-[250svh]"}`}
    >
      <div ref={stageRef} className={reducedMotion ? "h-full" : "sticky top-20 h-[calc(100svh-6rem)]"}>
        {near && (
          <Suspense fallback={null}>
            <MorphCanvas reducedMotion={reducedMotion} theme={theme} getProgress={getProgress} onFail={fail} />
          </Suspense>
        )}
      </div>
    </section>
  );
}

// Between the reel and the store: points flow through the shop's pieces, become the Bold "B", and
// drain down into the collection as the visitor scrolls. The store's title rises a little way into the
// end of the band (negative margin), so the falling points land on it instead of an empty screen.
// Renders nothing without WebGL.
function CollectionMorph() {
  const [supported] = useState(webglSupported);
  return supported ? <MorphBand /> : null;
}

export default CollectionMorph;
