import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { LanguageProvider } from "../../contexts/LanguageContext";
import ReelReveal from "./ReelReveal";

let observerCallback;

function stubMatchMedia({ desktop = false, reducedMotion = false } = {}) {
  window.matchMedia = vi.fn((query) => ({
    matches: (query.includes("min-width") && desktop) || (query.includes("reduce") && reducedMotion),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(() => {
  localStorage.clear();
  stubMatchMedia();
  window.IntersectionObserver = class {
    constructor(callback) {
      observerCallback = callback;
    }
    observe() {}
    disconnect() {}
    unobserve() {}
  };
  window.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
  window.scrollTo = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

function renderReveal() {
  return render(
    <LanguageProvider>
      <ReelReveal>
        <p>store content</p>
      </ReelReveal>
    </LanguageProvider>,
  );
}

describe("ReelReveal", () => {
  it("on mobile, shows a thumbnail once the reel has scrolled away and brings it back on tap", () => {
    renderReveal();
    expect(screen.queryByRole("button", { name: "Abrir vídeo" })).not.toBeInTheDocument();

    act(() => {
      observerCallback([{ isIntersecting: false, intersectionRatio: 0, boundingClientRect: { top: -10 } }]);
    });

    fireEvent.click(screen.getByRole("button", { name: "Abrir vídeo" }));
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("on mobile, hides the thumbnail again when the reel is back on screen", () => {
    renderReveal();
    act(() => {
      observerCallback([{ isIntersecting: false, intersectionRatio: 0, boundingClientRect: { top: -10 } }]);
    });
    act(() => {
      observerCallback([{ isIntersecting: true, intersectionRatio: 0.8, boundingClientRect: { top: 0 } }]);
    });
    expect(screen.queryByRole("button", { name: "Abrir vídeo" })).not.toBeInTheDocument();
  });

  it("on desktop, renders the reel beside the store content", () => {
    stubMatchMedia({ desktop: true });
    renderReveal();
    expect(document.querySelector("video")).toBeInTheDocument();
    expect(screen.getByText("store content")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir vídeo" })).not.toBeInTheDocument();
  });

  it("with reduced motion, never shows the thumbnail", () => {
    stubMatchMedia({ reducedMotion: true });
    renderReveal();
    act(() => {
      observerCallback([{ isIntersecting: false, intersectionRatio: 0, boundingClientRect: { top: -10 } }]);
    });
    expect(screen.queryByRole("button", { name: "Abrir vídeo" })).not.toBeInTheDocument();
  });
});
