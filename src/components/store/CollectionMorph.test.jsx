import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { useEffect } from "react";
import { ThemeProvider } from "../../contexts/ThemeContext";
import { webglSupported } from "../../lib/webgl";
import CollectionMorph from "./CollectionMorph";

vi.mock("../../lib/webgl", () => ({ webglSupported: vi.fn() }));

let behaviour; // what the stubbed 3D scene does when it mounts
let lastProgress; // the progress source the band handed to the scene
vi.mock("../logo3d/MorphCanvas", () => ({
  default: function StubCanvas({ reducedMotion, theme, getProgress, onFail }) {
    lastProgress = getProgress;
    useEffect(() => {
      if (behaviour === "fail") onFail?.();
    }, [onFail]);
    return <canvas data-testid="morph-canvas" data-reduced={String(reducedMotion)} data-theme={theme} />;
  },
}));

let reachBand; // tells the band it is within a screen of the viewport

function stubMatchMedia({ reducedMotion = false } = {}) {
  window.matchMedia = vi.fn((query) => ({
    matches: query.includes("reduce") && reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const renderBand = () =>
  render(
    <ThemeProvider>
      <CollectionMorph />
    </ThemeProvider>,
  );

beforeEach(() => {
  behaviour = "ok";
  lastProgress = undefined;
  localStorage.clear();
  webglSupported.mockReturnValue(true);
  stubMatchMedia();
  reachBand = undefined;
  window.IntersectionObserver = class {
    constructor(callback) {
      reachBand = (isIntersecting) => act(() => callback([{ isIntersecting }]));
    }
    observe() {}
    disconnect() {}
    unobserve() {}
  };
});

describe("CollectionMorph", () => {
  it("renders nothing at all when WebGL is not supported, so the store follows the reel", () => {
    webglSupported.mockReturnValue(false);
    const { container } = renderBand();
    expect(container).toBeEmptyDOMElement();
  });

  it("holds a tall, hidden-from-assistive-tech band with a pinned stage, but loads nothing until it is near", () => {
    renderBand();
    const band = screen.getByTestId("collection-morph");

    expect(band).toHaveAttribute("aria-hidden", "true");
    expect(band).toHaveClass("h-[250svh]");
    expect(band.firstElementChild).toHaveClass("sticky");
    expect(screen.queryByTestId("morph-canvas")).not.toBeInTheDocument();
  });

  it("loads the 3D scene once the band is within a screen of the viewport", async () => {
    renderBand();
    reachBand(true);
    expect(await screen.findByTestId("morph-canvas")).toBeInTheDocument();
  });

  it("gives the scene the page theme", async () => {
    localStorage.setItem("theme", "light");
    renderBand();
    reachBand(true);
    expect(await screen.findByTestId("morph-canvas")).toHaveAttribute("data-theme", "light");
  });

  it("gives the scene a progress source that reads 0 far above the band and 1 once it is scrolled past", async () => {
    renderBand();
    reachBand(true);
    await screen.findByTestId("morph-canvas");
    const band = screen.getByTestId("collection-morph");
    const rect = vi.spyOn(band, "getBoundingClientRect");

    rect.mockReturnValue({ top: 9000, height: 1800 });
    expect(lastProgress()).toBe(0);

    rect.mockReturnValue({ top: -9000, height: 1800 });
    expect(lastProgress()).toBe(1);
  });

  it("with reduced motion shows a short, un-pinned band and a still scene", async () => {
    stubMatchMedia({ reducedMotion: true });
    renderBand();
    const band = screen.getByTestId("collection-morph");

    expect(band).toHaveClass("h-[60svh]");
    expect(band.firstElementChild).not.toHaveClass("sticky");

    reachBand(true);
    expect(await screen.findByTestId("morph-canvas")).toHaveAttribute("data-reduced", "true");
  });

  it("disappears completely, leaving no empty scroll behind, when the scene cannot start", async () => {
    behaviour = "fail";
    const { container } = renderBand();
    reachBand(true);

    await act(async () => {});
    expect(screen.queryByTestId("collection-morph")).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });
});
