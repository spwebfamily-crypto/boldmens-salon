import { describe, it, expect, vi, beforeEach } from "vitest";
import { Group, Mesh, MeshBasicMaterial } from "three";
import { morphState, STILL_PROGRESS } from "../../lib/morphTimeline";
import { releaseRenderer } from "./logoMesh";
import { createMorphScene } from "./createMorphScene";

// jsdom has no WebGL: the renderer and the chrome B (logoMesh.js) are replaced, everything else in the
// scene (geometry, shader material, uniforms) is the real thing.
const mocks = vi.hoisted(() => ({ renderer: null, mesh: null, environment: null, failEnvironment: false }));

vi.mock("./logoMesh", () => ({
  ORANGE: 0xf97316,
  createRenderer: vi.fn(() => mocks.renderer),
  releaseRenderer: vi.fn(),
  createEnvironment: vi.fn(() => {
    if (mocks.failEnvironment) throw new Error("boom");
    return mocks.environment;
  }),
  createLogoLights: vi.fn(() => []),
  createLogoMesh: vi.fn(() => mocks.mesh),
}));

const canvas = document.createElement("canvas");

// What the scene last asked the renderer to draw.
const drawnScene = () => mocks.renderer.render.mock.calls.at(-1)[0];
const drawnPoints = () => {
  let points;
  drawnScene().traverse((object) => {
    if (object.isPoints) points = object;
  });
  return points;
};

beforeEach(() => {
  mocks.failEnvironment = false;
  mocks.renderer = {
    render: vi.fn(),
    setSize: vi.fn(),
    getDrawingBufferSize: vi.fn((target) => target.set(800, 600)),
    dispose: vi.fn(),
  };
  mocks.environment = { texture: null, dispose: vi.fn() };
  const group = new Group();
  group.add(new Mesh());
  mocks.mesh = { group, material: new MeshBasicMaterial(), setLook: vi.fn(), dispose: vi.fn() };
  vi.mocked(releaseRenderer).mockClear();
});

describe("createMorphScene", () => {
  it("gives the shader a buffer for every attribute it reads, one per shape", () => {
    const scene = createMorphScene(canvas, { reducedMotion: false, getProgress: () => 0.5 });
    scene.renderFrame();

    const { geometry, material } = drawnPoints();
    expect(Object.keys(geometry.attributes).sort()).toEqual(["aP1", "aP2", "aP3", "aP4", "aSeed", "position"]);
    for (const name of ["aP1", "aP2", "aP3", "aP4", "aSeed"]) {
      expect(material.vertexShader).toContain(`attribute ${name === "aSeed" ? "vec4" : "vec3"} ${name};`);
    }
    expect(geometry.attributes.position.count).toBe(9000);
    expect(geometry.attributes.aP4.count).toBe(9000);
  });

  it.each([0, 0.25, 0.5, 0.84, 1])("draws the story as it is at progress %s", (progress) => {
    const scene = createMorphScene(canvas, { reducedMotion: false, getProgress: () => progress });
    scene.renderFrame();

    const { uniforms } = drawnPoints().material;
    const state = morphState(progress);
    expect(uniforms.uFrom.value).toBe(state.from);
    expect(uniforms.uTo.value).toBe(state.to);
    expect(uniforms.uMix.value).toBe(state.mix);
    expect(uniforms.uScatter.value).toBe(state.scatter);
    expect(uniforms.uFall.value).toBe(state.fall);
    expect(uniforms.uGlow.value).toBe(state.glow);
  });

  it("shows the solid chrome B only once the points have become the B, and fades it with the story", () => {
    let progress = 0.5;
    const scene = createMorphScene(canvas, { reducedMotion: false, getProgress: () => progress });

    scene.renderFrame();
    expect(mocks.mesh.group.visible).toBe(false);

    progress = 0.84;
    scene.renderFrame();
    expect(mocks.mesh.group.visible).toBe(true);
    expect(mocks.mesh.material.opacity).toBe(1);
    expect(mocks.mesh.material.transparent).toBe(true);
  });

  it("always draws the points before the chrome B, whatever order they were created in", () => {
    createMorphScene(canvas, { reducedMotion: false, getProgress: () => 0 }).renderFrame();

    const pointsOrder = drawnPoints().renderOrder;
    mocks.mesh.group.traverse((object) => {
      if (object.isMesh) expect(object.renderOrder).toBeGreaterThan(pointsOrder);
    });
  });

  it("with reduced motion shows the still pose of the solid B and never asks for progress", () => {
    const getProgress = vi.fn(() => 0);
    const scene = createMorphScene(canvas, { reducedMotion: true, getProgress });
    scene.renderFrame();

    expect(getProgress).not.toHaveBeenCalled();
    expect(drawnPoints().material.uniforms.uMix.value).toBe(morphState(STILL_PROGRESS).mix);
    expect(mocks.mesh.material.opacity).toBe(1);
  });

  it("recolours the dots and the metal when the theme changes", () => {
    const scene = createMorphScene(canvas, { reducedMotion: false, theme: "dark", getProgress: () => 0.5 });
    scene.renderFrame();
    const { uniforms } = drawnPoints().material;
    expect(uniforms.uColor.value.getHex()).toBe(0xdfe3ea);

    scene.setTheme("light");

    expect(uniforms.uColor.value.getHex()).toBe(0x2a2d33);
    expect(mocks.mesh.setLook).toHaveBeenLastCalledWith("light");
  });

  it("writes the dot edge so it is well defined on every GPU (smoothstep needs edge0 < edge1)", () => {
    createMorphScene(canvas, { reducedMotion: false, getProgress: () => 0 }).renderFrame();
    const { fragmentShader } = drawnPoints().material;

    expect(fragmentShader).toContain("1.0 - smoothstep(0.18, 0.5, d)");
    expect(fragmentShader).not.toContain("smoothstep(0.5, 0.18");
  });

  it("frees everything it created when it is disposed", () => {
    const scene = createMorphScene(canvas, { reducedMotion: false, getProgress: () => 0 });
    scene.renderFrame();
    const { geometry, material } = drawnPoints();
    const geometryDispose = vi.spyOn(geometry, "dispose");
    const materialDispose = vi.spyOn(material, "dispose");

    scene.dispose();

    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(mocks.mesh.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.environment.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.renderer.dispose).toHaveBeenCalledTimes(1);
  });

  it("releases the WebGL context and rethrows when the scene cannot be built after the renderer exists", () => {
    mocks.failEnvironment = true;

    expect(() => createMorphScene(canvas, { reducedMotion: false, getProgress: () => 0 })).toThrow("boom");
    expect(releaseRenderer).toHaveBeenCalledWith(mocks.renderer);
  });
});
