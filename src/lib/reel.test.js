import { describe, it, expect } from "vitest";
import { shouldPlay } from "./reel";

describe("shouldPlay", () => {
  it.each([
    [{ active: true, reducedMotion: false, intent: "auto" }, true],
    [{ active: false, reducedMotion: false, intent: "auto" }, false],
    [{ active: true, reducedMotion: true, intent: "auto" }, false],
    [{ active: true, reducedMotion: true, intent: "play" }, true],
    [{ active: false, reducedMotion: false, intent: "play" }, true],
    [{ active: true, reducedMotion: false, intent: "pause" }, false],
  ])("%o -> %s", (input, expected) => {
    expect(shouldPlay(input)).toBe(expected);
  });
});
