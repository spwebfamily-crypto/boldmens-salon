import { describe, it, expect } from "vitest";
import { ASSEMBLE, STILL_PROGRESS, morphState, pinnedProgress } from "./morphTimeline";

describe("morphState", () => {
  it("starts with the points scattered, about to gather into the cap", () => {
    expect(morphState(0)).toMatchObject({ from: 0, to: 1, mix: 0, scatter: 1, fall: 0, solid: 0 });
  });

  it("has gathered into the cap by the end of the assemble phase", () => {
    expect(morphState(ASSEMBLE)).toMatchObject({ from: 0, to: 1, mix: 0, scatter: 0, solid: 0 });
    const halfway = morphState(ASSEMBLE / 2);
    expect(halfway.scatter).toBeGreaterThan(0);
    expect(halfway.scatter).toBeLessThan(1);
  });

  it("holds each piece before turning it into the next one", () => {
    // The first unit runs from ASSEMBLE for 0.16: a third of it is a hold.
    expect(morphState(ASSEMBLE + 0.16 * 0.2)).toMatchObject({ from: 0, to: 1, mix: 0 });
    const mid = morphState(ASSEMBLE + 0.16 * 0.7);
    expect(mid.from).toBe(0);
    expect(mid.to).toBe(1);
    expect(mid.mix).toBeGreaterThan(0);
    expect(mid.mix).toBeLessThan(1);
  });

  it("walks cap, t-shirt, jacket, socks and the B, in that order", () => {
    const stages = [0.1, 0.38, 0.54, 0.7].map((p) => {
      const { from, to } = morphState(p);
      return [from, to];
    });
    expect(stages).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
  });

  it("only ever increases the mix within a unit", () => {
    let previous = 0;
    for (let p = ASSEMBLE; p < ASSEMBLE + 0.16; p += 0.002) {
      const { mix } = morphState(p);
      expect(mix).toBeGreaterThanOrEqual(previous);
      previous = mix;
    }
  });

  it("has become the B once the last morph ends, then the solid chrome B fades in over it", () => {
    const start = morphState(0.78);
    expect(start).toMatchObject({ from: 3, to: 4, mix: 1, solid: 0, fall: 0 });
    expect(morphState(0.8).solid).toBeGreaterThan(0);
    expect(morphState(0.86).solid).toBe(1);
    expect(morphState(0.86).glow).toBeLessThan(morphState(0.78).glow);
  });

  it("breaks the B apart at the end: the solid fades out and the points fall away", () => {
    expect(morphState(0.88)).toMatchObject({ solid: 1, fall: 0 });
    expect(morphState(0.95).solid).toBe(0);
    expect(morphState(0.95).fall).toBeGreaterThan(0);
    expect(morphState(1)).toMatchObject({ solid: 0, fall: 1, scatter: 0 });
  });

  it("clamps progress outside 0..1", () => {
    expect(morphState(-3)).toEqual(morphState(0));
    expect(morphState(9)).toEqual(morphState(1));
  });

  it("shows the solid B, with nothing falling, in the still pose used for reduced motion", () => {
    expect(morphState(STILL_PROGRESS)).toMatchObject({ solid: 1, fall: 0, scatter: 0 });
  });
});

describe("pinnedProgress", () => {
  const sticky = { stickyTop: 80, stickyHeight: 700 };

  it("is 0 while the band is still far below the screen", () => {
    expect(pinnedProgress({ top: 5000, height: 1800 }, sticky)).toBe(0);
  });

  it("has already finished assembling when the stage gets pinned", () => {
    expect(pinnedProgress({ top: 80, height: 1800 }, sticky)).toBeCloseTo(ASSEMBLE, 6);
  });

  it("reaches 1 exactly when the stage is released", () => {
    expect(pinnedProgress({ top: 80 - (1800 - 700), height: 1800 }, sticky)).toBeCloseTo(1, 6);
    expect(pinnedProgress({ top: -9000, height: 1800 }, sticky)).toBe(1);
  });

  it("grows steadily as the page scrolls down", () => {
    let previous = -1;
    for (let top = 1200; top >= -1200; top -= 40) {
      const value = pinnedProgress({ top, height: 1800 }, sticky);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it("never returns NaN when the band is not taller than its stage", () => {
    const value = pinnedProgress({ top: 80, height: 600 }, sticky);
    expect(Number.isFinite(value)).toBe(true);
  });
});
