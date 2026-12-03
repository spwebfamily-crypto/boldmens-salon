import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "../../contexts/LanguageContext";
import { shouldPlay } from "../../lib/reel";

export const REEL_SRC = "/video/bold-collection.mp4";
export const REEL_POSTER = "/video/bold-collection-poster.jpg";

const control =
  "flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur transition hover:border-orange-500 hover:bg-orange-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

function ReelPlayer({ active, reducedMotion, compact = false, onExpand }) {
  const t = useTranslation();
  const videoRef = useRef(null);
  const [intent, setIntent] = useState("auto");
  const [muted, setMuted] = useState(true);
  const playing = shouldPlay({ active, reducedMotion, intent });

  // Scrolling (a change in `active`) hands control back to the scroll position.
  useEffect(() => {
    setIntent("auto");
  }, [active]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      const attempt = video.play();
      // Autoplay can be refused (e.g. iOS Low Power Mode): fall back to the play button.
      attempt?.catch?.(() => setIntent("pause"));
    } else {
      video.pause();
    }
  }, [playing]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  const video = (
    <video
      ref={videoRef}
      src={REEL_SRC}
      poster={REEL_POSTER}
      className="h-full w-full object-cover"
      autoPlay={active && !reducedMotion}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden={compact || undefined}
    />
  );

  if (compact) {
    return (
      <button
        type="button"
        onClick={onExpand}
        aria-label={t.store.reel.expand}
        className="block aspect-[9/16] w-24 overflow-hidden rounded-2xl border border-white/20 bg-neutral-900 shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
      >
        {video}
      </button>
    );
  }

  const togglePlay = () => setIntent(playing ? "pause" : "play");

  return (
    // Tapping the frame toggles playback (the natural gesture on phones); the round button
    // below does the same for keyboard and screen-reader users.
    <div
      onClick={togglePlay}
      className="relative aspect-[9/16] w-full cursor-pointer overflow-hidden rounded-[32px] bg-neutral-900 shadow-2xl"
    >
      {video}
      <div className="absolute inset-x-4 bottom-4 flex items-center justify-between">
        <button
          type="button"
          className={control}
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label={playing ? t.store.reel.pause : t.store.reel.play}
        >
          {playing ? (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
            </svg>
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className={control}
          onClick={(e) => {
            e.stopPropagation();
            setMuted((m) => !m);
          }}
          aria-pressed={!muted}
          aria-label={muted ? t.store.reel.soundOn : t.store.reel.soundOff}
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H3v6h3l5 4V5z" />
            {muted ? (
              <path strokeLinecap="round" d="M16 9l5 6M21 9l-5 6" />
            ) : (
              <path strokeLinecap="round" d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" />
            )}
          </svg>
        </button>
      </div>
    </div>
  );
}

ReelPlayer.propTypes = {
  active: PropTypes.bool.isRequired,
  reducedMotion: PropTypes.bool.isRequired,
  compact: PropTypes.bool,
  onExpand: PropTypes.func,
};

export default ReelPlayer;
