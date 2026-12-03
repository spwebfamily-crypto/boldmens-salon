import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { webglSupported } from "../lib/webgl";

// If the chunk cannot be fetched (flaky network, stale tab after a deploy) the hero falls back to
// its video; an unhandled rejection inside Suspense would unmount the whole page.
function ChunkFailed({ onFail }) {
  useEffect(() => {
    onFail?.();
  }, [onFail]);
  return null;
}

ChunkFailed.propTypes = { onFail: PropTypes.func };

// three.js stays out of the page's own code: it is fetched only once the browser is idle.
const BoldLogo3D = lazy(() => import("./logo3d/BoldLogo3D").catch(() => ({ default: ChunkFailed })));

// The live 3D Bold logo for the hero. It fills the positioned parent and floats straight on the page
// (transparent canvas, no card); `theme` is the page theme and the metal follows it. Without WebGL, or
// if anything about the 3D logo fails, `fallback` (the hero video) is shown instead. The 3D code is
// requested only once the browser is idle, so the hero's text and buttons paint first.
function HeroLogo({ fallback, theme = "dark", onReady }) {
  const [supported] = useState(webglSupported);
  const [idle, setIdle] = useState(false);
  const [failed, setFailed] = useState(false);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const fail = useCallback(() => setFailed(true), []);

  useEffect(() => {
    if (!supported) return undefined;
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setIdle(true), { timeout: 1500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = setTimeout(() => setIdle(true), 300);
    return () => clearTimeout(id);
  }, [supported]);

  if (!supported || failed) return fallback;
  if (!idle) return null;
  return (
    <Suspense fallback={null}>
      <BoldLogo3D reducedMotion={reducedMotion} theme={theme} onReady={onReady} onFail={fail} />
    </Suspense>
  );
}

HeroLogo.propTypes = {
  fallback: PropTypes.node,
  theme: PropTypes.oneOf(["dark", "light"]),
  onReady: PropTypes.func,
};

export default HeroLogo;
