import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { useEffect } from "react";
import { webglSupported } from "../lib/webgl";
import HeroLogo from "./HeroLogo";

vi.mock("../lib/webgl", () => ({ webglSupported: vi.fn() }));

let behaviour; // what the stubbed 3D logo does when it mounts
vi.mock("./logo3d/BoldLogo3D", () => ({
  default: function StubLogo({ reducedMotion, theme, onReady, onFail }) {
    useEffect(() => {
      if (behaviour === "ready") onReady?.();
      if (behaviour === "fail") onFail?.();
    }, [onReady, onFail]);
    return <canvas data-testid="logo-canvas" data-reduced={String(reducedMotion)} data-theme={theme} />;
  },
}));

let runWhenIdle;

function stubMatchMedia({ reducedMotion = false } = {}) {
  window.matchMedia = vi.fn((query) => ({
    matches: query.includes("reduce") && reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

const fallback = <video data-testid="fallback-video" />;

beforeEach(() => {
  behaviour = "ready";
  webglSupported.mockReturnValue(true);
  stubMatchMedia();
  window.requestIdleCallback = vi.fn((callback) => {
    runWhenIdle = () => act(() => callback());
    return 1;
  });
  window.cancelIdleCallback = vi.fn();
});

describe("HeroLogo", () => {
  it("shows the fallback and never loads the 3D logo when WebGL is not supported", () => {
    webglSupported.mockReturnValue(false);
    render(<HeroLogo fallback={fallback} />);

    expect(screen.getByTestId("fallback-video")).toBeInTheDocument();
    expect(window.requestIdleCallback).not.toHaveBeenCalled();
    expect(screen.queryByTestId("logo-canvas")).not.toBeInTheDocument();
  });

  it("waits for the browser to be idle, then shows the 3D logo instead of the fallback", async () => {
    render(<HeroLogo fallback={fallback} />);
    expect(screen.queryByTestId("logo-canvas")).not.toBeInTheDocument();
    expect(screen.queryByTestId("fallback-video")).not.toBeInTheDocument();

    runWhenIdle();

    expect(await screen.findByTestId("logo-canvas")).toBeInTheDocument();
    expect(screen.queryByTestId("fallback-video")).not.toBeInTheDocument();
  });

  it("tells its parent when the 3D logo is ready", async () => {
    const onReady = vi.fn();
    render(<HeroLogo fallback={fallback} onReady={onReady} />);
    runWhenIdle();
    await screen.findByTestId("logo-canvas");
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("falls back to the video when the 3D logo cannot start", async () => {
    behaviour = "fail";
    render(<HeroLogo fallback={fallback} />);
    runWhenIdle();

    expect(await screen.findByTestId("fallback-video")).toBeInTheDocument();
    expect(screen.queryByTestId("logo-canvas")).not.toBeInTheDocument();
  });

  it("passes reduced motion to the logo", async () => {
    stubMatchMedia({ reducedMotion: true });
    render(<HeroLogo fallback={fallback} />);
    runWhenIdle();
    expect(await screen.findByTestId("logo-canvas")).toHaveAttribute("data-reduced", "true");
  });

  it("passes the page theme to the logo and follows it when it changes", async () => {
    const { rerender } = render(<HeroLogo fallback={fallback} theme="light" />);
    runWhenIdle();
    expect(await screen.findByTestId("logo-canvas")).toHaveAttribute("data-theme", "light");

    rerender(<HeroLogo fallback={fallback} theme="dark" />);
    expect(screen.getByTestId("logo-canvas")).toHaveAttribute("data-theme", "dark");
  });

  it("uses a timer when the browser has no idle callback", async () => {
    delete window.requestIdleCallback;
    vi.useFakeTimers();
    render(<HeroLogo fallback={fallback} />);
    expect(screen.queryByTestId("logo-canvas")).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    vi.useRealTimers();

    expect(await screen.findByTestId("logo-canvas")).toBeInTheDocument();
  });
});
