import {
  ACESFilmicToneMapping,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  PMREMGenerator,
  PointLight,
  Shape,
  Vector2,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { BOLD_LOGO_POLYGONS } from "../../lib/boldLogoPath";

// The chrome Bold "B", shared by the hero and the collection band so the brand looks the same in both.

// The logo is 1 unit tall. Depth and bevel are fractions of that height.
const DEPTH = 0.12;
const BEVEL = 0.02;
export const ORANGE = 0xf97316;

// The metal follows the page theme: bright polished chrome on dark pages, black chrome on light
// ones. Both keep the same reflections, so every sway and tilt slides light across the faces.
export const LOOKS = {
  dark: { color: 0xe6e9ee, roughness: 0.2, clearcoat: 0.4, envMapIntensity: 1.25 },
  light: { color: 0x4a4e56, roughness: 0.16, clearcoat: 0.55, envMapIntensity: 1.5 },
};

// The extruded "B" in the given theme's metal. `material` is returned so a scene can fade it.
export function createLogoMesh(theme = "dark") {
  const material = new MeshPhysicalMaterial({ metalness: 1, clearcoatRoughness: 0.12 });
  const setLook = (name) => {
    const look = LOOKS[name] ?? LOOKS.dark;
    material.color.set(look.color);
    material.roughness = look.roughness;
    material.clearcoat = look.clearcoat;
    material.envMapIntensity = look.envMapIntensity;
  };
  setLook(theme);

  const geometries = BOLD_LOGO_POLYGONS.map((points) => {
    const geometry = new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), {
      depth: DEPTH,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL * 0.75,
      bevelSegments: 3,
    });
    geometry.translate(0, 0, -DEPTH / 2);
    return geometry;
  });
  const group = new Group();
  geometries.forEach((geometry) => group.add(new Mesh(geometry, material)));

  return {
    group,
    material,
    setLook,
    dispose() {
      geometries.forEach((geometry) => geometry.dispose());
      material.dispose();
    },
  };
}

// A white key light from the front-right and the orange rim light behind-left.
export function createLogoLights() {
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 3, 4);
  const rim = new PointLight(ORANGE, 22);
  rim.position.set(-1.5, 0.4, -0.3);
  return [key, rim];
}

// The studio reflections the chrome shows. `texture` is assigned to `scene.environment`.
export function createEnvironment(renderer) {
  const pmrem = new PMREMGenerator(renderer);
  const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  return {
    texture,
    dispose() {
      texture.dispose();
      pmrem.dispose();
    },
  };
}

// A transparent renderer on the canvas. Throws if the browser cannot create a WebGL context.
export function createRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  return renderer;
}

// For a renderer whose scene could not be built: drop its GPU resources and its WebGL context now,
// since nothing else will. (A finished scene's own dispose() keeps the context, so React StrictMode's
// second mount can reuse the same canvas.)
export function releaseRenderer(renderer) {
  renderer.dispose();
  renderer.forceContextLoss();
}
