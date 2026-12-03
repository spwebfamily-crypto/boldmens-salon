import { describe, it, expect } from "vitest";
import { INTRO_SECONDS, introPose, scrollProgressFor, spinAngle, tiltFromPointer } from "./logoMotion";

describe("tiltFromPointer", () => {
  it("does not tilt when the pointer is at the centre", () => {
    const tilt = tiltFromPointer(0, 0);
    expect(tilt.x).toBeCloseTo(0);
    expect(tilt.y).toBeCloseTo(0);
  });

  it("clamps pointers beyond the viewport edge", () => {
    expect(tiltFromPointer(5, -5)).toEqual(tiltFromPointer(1, -1));
  });

  it("turns toward the pointer: right turns the logo right, up tips it up", () => {
    expect(tiltFromPointer(1, 0).y).toBeGreaterThan(0);
    expect(tiltFromPointer(0, -1).x).toBeGreaterThan(0);
  });
});

describe("spinAngle", () => {
  it("faces front at rest, halfway through the page", () => {
    expect(spinAngle(0, 0.5)).toBe(0);
  });

  it("never turns far enough to show the mirrored back, even with the pointer tilt added", () => {
    const worstPointerTilt = 0.3;
    for (const progress of [0, 0.5, 1]) {
      for (let seconds = 0; seconds <= 100; seconds += 0.1) {
        expect(Math.abs(spinAngle(seconds, progress)) + worstPointerTilt).toBeLessThan(Math.PI / 2);
      }
    }
  });
});

describe("scrollProgressFor", () => {
  it("is 0 when the element is just below the viewport and 1 once it has left at the top", () => {
    expect(scrollProgressFor({ top: 800, height: 300 }, 800)).toBe(0);
    expect(scrollProgressFor({ top: -300, height: 300 }, 800)).toBe(1);
  });

  it("is about half when the element is centred in the viewport", () => {
    expect(scrollProgressFor({ top: 250, height: 300 }, 800)).toBeCloseTo(0.5);
  });

  it("stays within 0..1 far outside the viewport", () => {
    expect(scrollProgressFor({ top: 5000, height: 300 }, 800)).toBe(0);
    expect(scrollProgressFor({ top: -5000, height: 300 }, 800)).toBe(1);
  });
});

describe("introPose", () => {
  it("starts small, turned away and tipped forward", () => {
    expect(introPose(0)).toEqual({ scale: 0.7, yaw: -1.1, pitch: 0.35 });
  });

  it("settles at rest once the intro is over and stays there", () => {
    expect(introPose(INTRO_SECONDS)).toEqual({ scale: 1, yaw: 0, pitch: 0 });
    expect(introPose(INTRO_SECONDS * 50)).toEqual({ scale: 1, yaw: 0, pitch: 0 });
  });

  it("eases out: most of the movement is done by half time", () => {
    expect(introPose(INTRO_SECONDS / 2).scale).toBeGreaterThan(0.95);
  });

  it("treats negative time as the start", () => {
    expect(introPose(-3)).toEqual(introPose(0));
  });
});
