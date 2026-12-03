import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import { createLogoScene } from "./createLogoScene";
import BoldLogo3D from "./BoldLogo3D";

vi.mock("./createLogoScene", () => ({ createLogoScene: vi.fn() }));

let scene;
let onScreen;

function setTabHidden(hidden) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  scene = {
    resize: vi.fn(),
    setPointer: vi.fn(),
    setScrollProgress: vi.fn(),
    setRunning: vi.fn(),
    renderFrame: vi.fn(),
    setTheme: vi.fn(),
    dispose: vi.fn(),
  };
  createLogoScene.mockReset();
  createLogoScene.mockReturnValue(scene);
  onScreen = undefined;
  window.IntersectionObserver = class {
    constructor(callback) {
      onScreen = (isIntersecting) => act(() => callback([{ isIntersecting }]));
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
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});

const movePointer = (clientX, clientY) =>
  act(() => {
    window.dispatchEvent(new MouseEvent("pointermove", { clientX, clientY }));
  });

describe("BoldLogo3D", () => {
  it("creates the scene on its canvas and disposes it once on unmount", () => {
    const { container, unmount } = render(<BoldLogo3D reducedMotion={false} />);
    expect(createLogoScene).toHaveBeenCalledWith(container.querySelector("canvas"), {
      reducedMotion: false,
      theme: "dark",
    });

    unmount();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });

  it("builds the scene with the page theme and switches its look when the theme changes", () => {
    const { rerender, container } = render(<BoldLogo3D reducedMotion={false} theme="light" />);
    expect(createLogoScene).toHaveBeenCalledWith(container.querySelector("canvas"), {
      reducedMotion: false,
      theme: "light",
    });
    expect(scene.setTheme).not.toHaveBeenCalled();

    rerender(<BoldLogo3D reducedMotion={false} theme="dark" />);

    expect(scene.setTheme).toHaveBeenLastCalledWith("dark");
    expect(createLogoScene).toHaveBeenCalledTimes(1);
  });

  it("renders no canvas and does not throw when the scene cannot be created", () => {
    createLogoScene.mockImplementation(() => {
      throw new Error("WebGL context could not be created");
    });
    const { container } = render(<BoldLogo3D reducedMotion={false} />);
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("tells its parent once the first frame has been drawn", () => {
    const onReady = vi.fn();
    render(<BoldLogo3D reducedMotion={false} onReady={onReady} />);

    expect(onReady).toHaveBeenCalledTimes(1);
    expect(scene.renderFrame.mock.invocationCallOrder[0]).toBeLessThan(onReady.mock.invocationCallOrder[0]);
  });

  it("tells its parent when the scene cannot be created", () => {
    createLogoScene.mockImplementation(() => {
      throw new Error("WebGL context could not be created");
    });
    const onReady = vi.fn();
    const onFail = vi.fn();
    render(<BoldLogo3D reducedMotion={false} onReady={onReady} onFail={onFail} />);

    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onReady).not.toHaveBeenCalled();
  });

  it("runs the loop only while on screen and the tab is visible", () => {
    render(<BoldLogo3D reducedMotion={false} />);

    onScreen(true);
    expect(scene.setRunning).toHaveBeenLastCalledWith(true);

    onScreen(false);
    expect(scene.setRunning).toHaveBeenLastCalledWith(false);

    onScreen(true);
    setTabHidden(true);
    expect(scene.setRunning).toHaveBeenLastCalledWith(false);

    setTabHidden(false);
    expect(scene.setRunning).toHaveBeenLastCalledWith(true);
  });

  it("forwards the pointer position as values from -1 to 1", () => {
    render(<BoldLogo3D reducedMotion={false} />);

    movePointer(window.innerWidth, window.innerHeight);
    expect(scene.setPointer).toHaveBeenLastCalledWith(1, 1);

    movePointer(0, 0);
    expect(scene.setPointer).toHaveBeenLastCalledWith(-1, -1);
  });

  it("with reduced motion draws one frame, never runs and ignores the pointer", () => {
    render(<BoldLogo3D reducedMotion />);

    expect(scene.renderFrame).toHaveBeenCalled();
    onScreen?.(true);
    movePointer(100, 100);

    expect(scene.setRunning).not.toHaveBeenCalledWith(true);
    expect(scene.setPointer).not.toHaveBeenCalled();
  });
});
