import { useEffect, useLayoutEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { useTranslation } from "../../contexts/LanguageContext";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import ReelPlayer from "./ReelPlayer";

// Frame size in the side column: 9:16, never taller than 70% of the screen.
const FRAME_WIDTH = "w-[min(100%,calc(70vh*9/16))]";
// Height of the reel at the top of the page, as a share of the screen.
const START_HEIGHT = 0.8;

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

// Desktop: the reel starts large and centred over an empty first screen; scrolling that screen
// pauses it and settles it into a sticky left column while the store rises on the right.
function DesktopReveal({ children }) {
  const spacerRef = useRef(null);
  const columnRef = useRef(null);
  const frameRef = useRef(null);
  const [geometry, setGeometry] = useState({ x: 0, scale: 1 });
  const [active, setActive] = useState(true);
  const [showCue, setShowCue] = useState(true);

  const { scrollYProgress } = useScroll({ target: spacerRef, offset: ["start start", "end start"] });
  const x = useTransform(scrollYProgress, [0, 1], [geometry.x, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [geometry.scale, 1]);
  // The cue is driven by state, not a scroll-linked opacity: framer-motion hands opacity to a native
  // scroll timeline, which stops applying (and snaps back to visible) once the spacer is scrolled past.
  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setActive(value < 0.05);
    setShowCue(value < 0.15);
  });

  useLayoutEffect(() => {
    const measure = () => {
      const column = columnRef.current;
      const frame = frameRef.current;
      if (!column || !frame || !frame.offsetHeight) return;
      const rect = column.getBoundingClientRect();
      setGeometry({
        x: window.innerWidth / 2 - (rect.left + rect.width / 2),
        scale: (window.innerHeight * START_HEIGHT) / frame.offsetHeight,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(columnRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div className="container mx-auto max-w-7xl px-4 pb-24 lg:grid lg:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)] lg:gap-12">
      <div ref={columnRef} className="relative">
        <div className="sticky top-24 z-10">
          <motion.div ref={frameRef} style={{ x, scale, transformOrigin: "top center" }} className={`mx-auto ${FRAME_WIDTH}`}>
            <ReelPlayer active={active} reducedMotion={false} />
          </motion.div>
        </div>
      </div>
      <div>
        <div ref={spacerRef} className="h-screen" aria-hidden="true" />
        {children}
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-8 z-10">
        <ScrollCue visible={showCue} />
      </div>
    </div>
  );
}

DesktopReveal.propTypes = { children: PropTypes.node };

// Mobile and reduced motion: reel full width on top, store below. On mobile, once the reel has
// scrolled away it waits as a thumbnail in the bottom-left corner.
function StackedReveal({ children, reducedMotion }) {
  const reelRef = useRef(null);
  const [active, setActive] = useState(true);
  const [scrolledPast, setScrolledPast] = useState(false);

  useEffect(() => {
    const node = reelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setActive(entry.intersectionRatio >= 0.5);
        setScrolledPast(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="container mx-auto max-w-7xl px-4 pb-24">
      <div ref={reelRef} className="mx-auto w-[min(100%,calc((100svh-7rem)*9/16))]">
        <ReelPlayer active={active} reducedMotion={reducedMotion} />
      </div>
      {!reducedMotion && (
        <div className="mt-6">
          <ScrollCue />
        </div>
      )}
      <div className="mt-12">{children}</div>
      {!reducedMotion && scrolledPast && (
        <div className="fixed bottom-4 left-4 z-40">
          <ReelPlayer
            compact
            active={false}
            reducedMotion={false}
            onExpand={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          />
        </div>
      )}
    </div>
  );
}

StackedReveal.propTypes = { children: PropTypes.node, reducedMotion: PropTypes.bool.isRequired };

function ReelReveal({ children }) {
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const desktop = useMediaQuery("(min-width: 1024px)");

  if (desktop && !reducedMotion) return <DesktopReveal>{children}</DesktopReveal>;
  return <StackedReveal reducedMotion={reducedMotion}>{children}</StackedReveal>;
}

ReelReveal.propTypes = { children: PropTypes.node };

export default ReelReveal;
