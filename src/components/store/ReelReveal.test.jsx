import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { LanguageProvider } from "../../contexts/LanguageContext";
import ReelReveal from "./ReelReveal";

let play;
let pause;

function stubMatchMedia({ reducedMotion = false } = {}) {
  window.matchMedia = vi.fn((query) => ({
    matches: query.includes("reduce") && reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

// jsdom has no layout: give the reel a place in the document (`top`) and a height, and report
// its viewport position the way a browser does, shifted up by however far the page has scrolled.
function stubLayout({ top = 100, height = 600 } = {}) {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(height);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
    top: top - window.scrollY,
    height,
    bottom: top - window.scrollY + height,
    left: 0,
    right: 0,
    width: 0,
  }));
}

function scrollTo(y) {
  Object.defineProperty(window, "scrollY", { configurable: true, value: y });
  act(() => {
    fireEvent.scroll(window);
  });
}

beforeEach(() => {
  localStorage.clear();
  stubMatchMedia();
  stubLayout();
  window.ResizeObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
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

const frame = () => screen.getByTestId("reel-frame");
const cue = () => screen.getByText("Explorar coleção");

describe("ReelReveal", () => {
  it("renders the reel and the store content with only the player's two controls", () => {
    renderReveal();
    expect(document.querySelector("video")).toBeInTheDocument();
    expect(screen.getByText("store content")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("fades the reel out while scrolling and back in at the top", () => {
    renderReveal();
    expect(frame().style.opacity).toBe("1");

    scrollTo(180);
    expect(frame().style.opacity).toBe("0.5");

    scrollTo(360);
    expect(frame().style.opacity).toBe("0");
    expect(frame().style.transform).toContain("scale(0.94)");

    scrollTo(5000);
    expect(frame().style.opacity).toBe("0");

    scrollTo(0);
    expect(frame().style.opacity).toBe("1");
  });

  it("takes the fully faded reel out of hit-testing and the tab order, and puts it back", () => {
    renderReveal();
    expect(frame().style.visibility).toBe("");

    scrollTo(180);
    expect(frame().style.visibility).toBe("");

    scrollTo(360);
    expect(frame().style.visibility).toBe("hidden");

    scrollTo(0);
    expect(frame().style.visibility).toBe("");
  });

  it("does not fade before the reel nears the top (payment banner above it)", () => {
    stubLayout({ top: 1200, height: 600 });
    renderReveal();

    scrollTo(900);
    expect(frame().style.opacity).toBe("1");

    scrollTo(1400);
    expect(frame().style.opacity).toBe("0");
  });

  it("pauses the video once scrolling starts and resumes it at the top", async () => {
    renderReveal();
    await waitFor(() => expect(play).toHaveBeenCalled());

    scrollTo(100);
    expect(pause).toHaveBeenCalled();

    play.mockClear();
    scrollTo(0);
    await waitFor(() => expect(play).toHaveBeenCalled());
  });

  it("hides the scroll cue once scrolled", () => {
    renderReveal();
    expect(cue()).toHaveClass("opacity-100");

    scrollTo(100);
    expect(cue()).toHaveClass("opacity-0");
  });

  it("with reduced motion: no fade and no cue", () => {
    stubMatchMedia({ reducedMotion: true });
    renderReveal();

    scrollTo(400);

    expect(frame().style.opacity).toBe("");
    expect(screen.queryByText("Explorar coleção")).not.toBeInTheDocument();
  });
});
