import { describe, it, expect, vi, afterEach } from "vitest";
import { webglSupported } from "./webgl";

afterEach(() => {
  vi.restoreAllMocks();
});

const stubContext = (contexts) =>
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((type) => contexts[type] ?? null);

describe("webglSupported", () => {
  it("asks for WebGL 2 only, the one kind three.js can use, and gives the probe's context back", () => {
    const loseContext = vi.fn();
    const getContext = stubContext({
      webgl2: { getExtension: (name) => (name === "WEBGL_lose_context" ? { loseContext } : null) },
    });

    expect(webglSupported()).toBe(true);
    expect(getContext).toHaveBeenCalledWith("webgl2");
    expect(getContext).not.toHaveBeenCalledWith("webgl");
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it("is false on a browser that only has WebGL 1, so the 3D code is never downloaded for nothing", () => {
    stubContext({ webgl: { getExtension: () => null } });
    expect(webglSupported()).toBe(false);
  });

  it("is still true when the probe's context has no way to be released", () => {
    stubContext({ webgl2: { getExtension: () => null } });
    expect(webglSupported()).toBe(true);
  });

  it("is false when the browser throws while creating the context", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(webglSupported()).toBe(false);
  });
});
