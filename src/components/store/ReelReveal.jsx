import { useLayoutEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "../../contexts/LanguageContext";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { CUE_BELOW, PAUSE_BELOW, fadeProgress, fadeStyle } from "../../lib/reelFade";
import ReelPlayer from "./ReelPlayer";

function ScrollCue({ visible = true }) {
  const t = useTranslation();
  return (
    <p
      className={`pointer-events-none flex items-center justify-center gap-3 text-xs uppercase tracking-[0.35em] text-neutral-500 transition-opacity duration-300 dark:text-neutral-400 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      aria-hidden="true"
    >
      {t.store.reel.explore}
      <span className="text-orange-500">↓</span>
    </p>
  );
}

ScrollCue.propTypes = { visible: PropTypes.bool };

// The reel opens the page; as the visitor scrolls it pauses and fades away (it never parks in a
// corner), and the store follows below. Reduced motion: a plain poster with a play button.
function ReelReveal({ children }) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const slotRef = useRef(null);
  const frameRef = useRef(null);
  const [active, setActive] = useState(true);
  const [showCue, setShowCue] = useState(true);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    const frame = frameRef.current;
    if (reducedMotion || !slot || !frame) return undefined;

    // The slot never moves with the fade, so measuring it is safe. Reading it on every scroll keeps
    // the fade right when something above the reel (the payment banner) appears late; only opacity
    // and transform are written, so these reads do not force a new layout.
    const update = () => {
      const top = slot.getBoundingClientRect().top + window.scrollY;
      const progress = fadeProgress(window.scrollY, { top, height: slot.offsetHeight });
      const { opacity, scale, y } = fadeStyle(progress);
      frame.style.opacity = String(opacity);
      frame.style.transform = `translateY(${y}px) scale(${scale})`;
      // Once fully faded the reel must stop taking taps and keyboard focus, or a tap on the empty
      // space could start the video unseen.
      frame.style.visibility = progress >= 1 ? "hidden" : "";
      // State only changes when a threshold is crossed, so scrolling does not re-render the store.
      setActive(progress < PAUSE_BELOW);
      setShowCue(progress < CUE_BELOW);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      frame.style.opacity = "";
      frame.style.transform = "";
      frame.style.visibility = "";
    };
  }, [reducedMotion]);

  return (
    <div className="container mx-auto max-w-7xl px-4 pb-24">
      <div ref={slotRef} className="mx-auto w-[min(100%,calc((100svh-9rem)*9/16))]">
        <div ref={frameRef} data-testid="reel-frame" className={reducedMotion ? undefined : "will-change-[opacity,transform]"}>
          <ReelPlayer active={active} reducedMotion={reducedMotion} />
        </div>
      </div>
      {!reducedMotion && (
        <div className="mt-6">
          <ScrollCue visible={showCue} />
        </div>
      )}
      <div className="mx-auto mt-12 max-w-5xl">{children}</div>
    </div>
  );
}

ReelReveal.propTypes = { children: PropTypes.node };

export default ReelReveal;
