import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { createMorphScene } from "./createMorphScene";

// The collection band's 3D scene, filling its parent. `getProgress()` returns how far through the
// story the band is (0..1); the scene reads it on every frame. The loop runs only while the canvas is
// on screen and the tab is visible; with reduced motion it draws one still frame. If the scene cannot
// be created it renders nothing and calls onFail. onReady fires once the first frame is on the canvas.
function MorphCanvas({ reducedMotion, theme = "dark", getProgress, onReady, onFail }) {
  const canvasRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const callbacks = useRef({ onReady, onFail, getProgress });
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
    callbacks.current = { onReady, onFail, getProgress };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;

    let scene;
    try {
      scene = createMorphScene(canvas, {
        reducedMotion,
        theme: themeRef.current,
        getProgress: () => callbacks.current.getProgress(),
      });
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

    const onPointer = (event) =>
      scene.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      syncRunning();
    });
    visibility.observe(host);

    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", syncRunning);

    return () => {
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

MorphCanvas.propTypes = {
  reducedMotion: PropTypes.bool.isRequired,
  theme: PropTypes.oneOf(["dark", "light"]),
  getProgress: PropTypes.func.isRequired,
  onReady: PropTypes.func,
  onFail: PropTypes.func,
};

export default MorphCanvas;
