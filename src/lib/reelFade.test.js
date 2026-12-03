import { describe, it, expect } from "vitest";
import { fadeProgress, fadeStyle } from "./reelFade";

describe("fadeProgress", () => {
  const reel = { top: 100, height: 600 };

  it("is 0 at the top of the page, 0.5 halfway and 1 after 60% of the reel's height", () => {
    expect(fadeProgress(0, reel)).toBe(0);
    expect(fadeProgress(180, reel)).toBe(0.5);
    expect(fadeProgress(360, reel)).toBe(1);
    expect(fadeProgress(5000, reel)).toBe(1);
  });

  it("never goes below 0 (rubber-band scrolling past the top)", () => {
    expect(fadeProgress(-80, reel)).toBe(0);
  });

  it("waits until the reel nears the top when something sits above it", () => {
    const pushedDown = { top: 1200, height: 600 };
    expect(fadeProgress(0, pushedDown)).toBe(0);
    expect(fadeProgress(900, pushedDown)).toBe(0);
    expect(fadeProgress(1400, pushedDown)).toBe(1);
  });

  it("does not produce NaN when the reel has no height yet", () => {
    const unmeasured = { top: 100, height: 0 };
    expect(fadeProgress(0, unmeasured)).toBe(0);
    expect(fadeProgress(50, unmeasured)).toBe(1);
  });
});

describe("fadeStyle", () => {
  it("is fully visible and in place at 0", () => {
    expect(fadeStyle(0)).toEqual({ opacity: 1, scale: 1, y: 0 });
  });

  it("is invisible, slightly smaller and lagging 48px at 1", () => {
    expect(fadeStyle(1)).toEqual({ opacity: 0, scale: 0.94, y: 48 });
  });

  it("is half transparent halfway", () => {
    expect(fadeStyle(0.5).opacity).toBe(0.5);
  });
});
