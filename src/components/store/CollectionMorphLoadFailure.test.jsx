import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { ThemeProvider } from "../../contexts/ThemeContext";
import CollectionMorph from "./CollectionMorph";

vi.mock("../../lib/webgl", () => ({ webglSupported: () => true }));
// A chunk that cannot be fetched (flaky network, or a stale tab after a deploy) makes the dynamic
// import reject; the store must carry on without the band.
vi.mock("../logo3d/MorphCanvas", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

beforeEach(() => {
  window.matchMedia = vi.fn((query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  window.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    // Like a browser, report asynchronously: the band is already near the viewport.
    observe() {
      setTimeout(() => this.callback([{ isIntersecting: true }]), 0);
    }
    disconnect() {}
    unobserve() {}
  };
});

describe("CollectionMorph when the 3D chunk fails to load", () => {
  it("removes the band instead of leaving an empty stretch of scroll", async () => {
    const { container } = render(
      <ThemeProvider>
        <CollectionMorph />
      </ThemeProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(screen.queryByTestId("collection-morph")).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });
});
