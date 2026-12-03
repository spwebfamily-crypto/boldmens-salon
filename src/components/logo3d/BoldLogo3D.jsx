import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { scrollProgressFor } from "../../lib/logoMotion";
import { createLogoScene } from "./createLogoScene";

// The 3D logo, filling its parent. It only runs while it is on screen and the tab is visible.
// With reduced motion it draws one still frame. If the scene cannot be created it renders nothing.
// onReady fires once the first frame is on the canvas; onFail if the scene cannot be created.
// `theme` ("dark" or "light", the page theme) picks the metal: bright chrome on dark pages, black
// chrome on light ones. Changing it re-skins the same scene.
function BoldLogo3D({ reducedMotion, theme = "dark", onReady, onFail }) {
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const callbacks = useRef({ onReady, onFail });
  const sceneRef = useRef(null);
  const themeRef = useRef(theme);
  const appliedTheme = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
    if (sceneRef.current && appliedTheme.current !== theme) {
      sceneRef.current.setTheme(theme);
      appliedTheme.current = theme;
    }
  }, [theme]);

  useEffect(() => {
    callbacks.current = { onReady, onFail };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;

    let scene;
    try {
      scene = createLogoScene(canvas, { reducedMotion, theme: themeRef.current });
      sceneRef.current = scene;
      appliedTheme.current = themeRef.current;
    } catch {
      setFailed(true);
      callbacks.current.onFail?.();
      return undefined;
    }

    let onScreen = false;
    const syncRunning = () => scene.setRunning(onScreen && !document.hidden && !reducedMotion);
    const resize = () => {
      scene.resize(host.clientWidth, host.clientHeight);
      if (reducedMotion) scene.renderFrame();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();
    if (!reducedMotion) scene.renderFrame(); // reduced motion was already drawn by resize()
    callbacks.current.onReady?.();

    if (reducedMotion) {
      return () => {
        resizeObserver.disconnect();
        sceneRef.current = null;
        scene.dispose();
      };
    }

    const onScroll = () => scene.setScrollProgress(scrollProgressFor(host.getBoundingClientRect(), window.innerHeight));
    const onPointer = (event) =>
      scene.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      syncRunning();
    });
    visibility.observe(host);

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", syncRunning);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", syncRunning);
      visibility.disconnect();
      resizeObserver.disconnect();
      sceneRef.current = null;
      scene.dispose();
    };
  }, [reducedMotion]);

  if (failed) return null;
  return <canvas ref={canvasRef} className="block h-full w-full" />;
}

BoldLogo3D.propTypes = {
  reducedMotion: PropTypes.bool.isRequired,
  theme: PropTypes.oneOf(["dark", "light"]),
  onReady: PropTypes.func,
  onFail: PropTypes.func,
};

export default BoldLogo3D;
