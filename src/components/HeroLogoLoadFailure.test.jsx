import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import HeroLogo from "./HeroLogo";

vi.mock("../lib/webgl", () => ({ webglSupported: () => true }));
// A chunk that cannot be fetched (flaky network, or a stale tab after a deploy) makes the dynamic
// import reject; the hero must carry on with its video.
vi.mock("./logo3d/BoldLogo3D", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

beforeEach(() => {
  window.matchMedia = vi.fn((query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  window.requestIdleCallback = vi.fn((callback) => {
    callback();
    return 1;
  });
  window.cancelIdleCallback = vi.fn();
});

describe("HeroLogo when the 3D chunk fails to load", () => {
  it("keeps the page and shows the video instead", async () => {
    render(<HeroLogo fallback={<video data-testid="fallback-video" />} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(await screen.findByTestId("fallback-video")).toBeInTheDocument();
  });
});
