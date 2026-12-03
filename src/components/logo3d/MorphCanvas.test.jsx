import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import { createMorphScene } from "./createMorphScene";
import MorphCanvas from "./MorphCanvas";

vi.mock("./createMorphScene", () => ({ createMorphScene: vi.fn() }));

let scene;
let onScreen;
const getProgress = () => 0.5;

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
    setRunning: vi.fn(),
    renderFrame: vi.fn(),
    setTheme: vi.fn(),
    dispose: vi.fn(),
  };
  createMorphScene.mockReset();
  createMorphScene.mockReturnValue(scene);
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

describe("MorphCanvas", () => {
  it("creates the scene on its canvas with the theme and the progress source, and disposes it once", () => {
    const { container, unmount } = render(<MorphCanvas reducedMotion={false} theme="light" getProgress={getProgress} />);
    expect(createMorphScene).toHaveBeenCalledWith(container.querySelector("canvas"), {
      reducedMotion: false,
      theme: "light",
      getProgress: expect.any(Function),
    });

    unmount();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });

  it("hands the scene the caller's progress source, not a copy of the value", () => {
    let progress = 0.2;
    render(<MorphCanvas reducedMotion={false} getProgress={() => progress} />);
    const { getProgress: given } = createMorphScene.mock.calls[0][1];

    expect(given()).toBe(0.2);
    progress = 0.9;
    expect(given()).toBe(0.9);
  });

  it("switches the look when the theme changes without building a new scene", () => {
    const { rerender } = render(<MorphCanvas reducedMotion={false} theme="dark" getProgress={getProgress} />);
    expect(scene.setTheme).not.toHaveBeenCalled();

    rerender(<MorphCanvas reducedMotion={false} theme="light" getProgress={getProgress} />);

    expect(scene.setTheme).toHaveBeenLastCalledWith("light");
    expect(createMorphScene).toHaveBeenCalledTimes(1);
  });

  it("renders no canvas and tells its parent when the scene cannot be created", () => {
    createMorphScene.mockImplementation(() => {
      throw new Error("WebGL context could not be created");
    });
    const onReady = vi.fn();
    const onFail = vi.fn();
    const { container } = render(<MorphCanvas reducedMotion={false} getProgress={getProgress} onReady={onReady} onFail={onFail} />);

    expect(container.querySelector("canvas")).toBeNull();
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onReady).not.toHaveBeenCalled();
  });

  it("tells its parent once the first frame has been drawn", () => {
    const onReady = vi.fn();
    render(<MorphCanvas reducedMotion={false} getProgress={getProgress} onReady={onReady} />);

    expect(onReady).toHaveBeenCalledTimes(1);
    expect(scene.renderFrame.mock.invocationCallOrder[0]).toBeLessThan(onReady.mock.invocationCallOrder[0]);
  });

  it("runs the loop only while on screen and the tab is visible", () => {
    render(<MorphCanvas reducedMotion={false} getProgress={getProgress} />);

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
    render(<MorphCanvas reducedMotion={false} getProgress={getProgress} />);

    movePointer(window.innerWidth, window.innerHeight);
    expect(scene.setPointer).toHaveBeenLastCalledWith(1, 1);

    movePointer(0, 0);
    expect(scene.setPointer).toHaveBeenLastCalledWith(-1, -1);
  });

  it("with reduced motion draws one frame, never runs and ignores the pointer", () => {
    render(<MorphCanvas reducedMotion getProgress={getProgress} />);

    expect(scene.renderFrame).toHaveBeenCalled();
    onScreen?.(true);
    movePointer(100, 100);

    expect(scene.setRunning).not.toHaveBeenCalledWith(true);
    expect(scene.setPointer).not.toHaveBeenCalled();
  });
});
