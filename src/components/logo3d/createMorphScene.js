import { BufferAttribute, BufferGeometry, Color, Group, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2 } from "three";
import { tiltFromPointer } from "../../lib/logoMotion";
import { buildMorphBuffers } from "../../lib/morphShapes";
import { STILL_PROGRESS, morphState } from "../../lib/morphTimeline";
import { ORANGE, createEnvironment, createLogoLights, createLogoMesh, createRenderer, releaseRenderer } from "./logoMesh";

// Every shape fits a unit box; the camera frames a box this much bigger so the cloud has air around it.
const FRAME = 1.25;
const FOV = 30;
const TAN_HALF_FOV = Math.tan((FOV * Math.PI) / 360);
const COUNT = 9000;
const COUNT_NARROW = 5000; // phones: fewer, slightly larger points
const NARROW_BELOW = 600; // px of stage width
const POINT_SIZE = 0.0055; // world units
const POINT_SIZE_NARROW = 0.0075;
const SEED = 20261203;

// Silver dots on dark pages, graphite on light ones; a few orange sparks in both.
const DOT_COLORS = { dark: 0xdfe3ea, light: 0x2a2d33 };

const VERTEX = /* glsl */ `
  attribute vec3 aP1;
  attribute vec3 aP2;
  attribute vec3 aP3;
  attribute vec3 aP4;
  attribute vec4 aSeed;
  uniform float uFrom;
  uniform float uTo;
  uniform float uMix;
  uniform float uScatter;
  uniform float uFall;
  uniform float uGlow;
  uniform float uTime;
  uniform float uSize;
  uniform float uScale;
  varying float vAlpha;
  varying float vTint;

  // 'position' is the first stage (the cap).
  vec3 pick(float i) {
    if (i < 0.5) return position;
    if (i < 1.5) return aP1;
    if (i < 2.5) return aP2;
    if (i < 3.5) return aP3;
    return aP4;
  }

  void main() {
    vec3 from = pick(uFrom);
    vec3 to = pick(uTo);
    // Each point leaves a little later than the one before it, so the change flows instead of snapping.
    float delay = (aSeed.x * 0.5 + 0.5) * 0.4;
    float m = smoothstep(delay, delay + 0.6, uMix);
    vec3 p = mix(from, to, m);
    // Mid-journey the points bulge outward along their own random direction.
    p += aSeed.yzx * 0.28 * sin(m * 3.14159265);
    // A tiny drift keeps a held shape alive.
    p += vec3(
      sin(uTime * 0.7 + aSeed.x * 6.283),
      cos(uTime * 0.6 + aSeed.y * 6.283),
      sin(uTime * 0.5 + aSeed.z * 6.283)
    ) * 0.004;
    // Before the shapes form, the points are spread out in every direction.
    p += normalize(aSeed.xyz + vec3(0.0001)) * (0.7 + aSeed.w) * uScatter;
    // At the end they drain downward, toward the store.
    p.y -= uFall * (0.5 + aSeed.w * 1.2);
    p.x += aSeed.z * uFall * 0.4;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uScale / -mv.z * (0.75 + 0.5 * aSeed.w);
    vAlpha = uGlow * (1.0 - uFall) * (1.0 - uScatter * 0.8);
    vTint = aSeed.w;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uOrange;
  varying float vAlpha;
  varying float vTint;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = 1.0 - smoothstep(0.18, 0.5, d);
    vec3 color = vTint > 0.93 ? uOrange : uColor;
    gl_FragColor = vec4(color, soft * vAlpha);
    #include <colorspace_fragment>
  }
`;

// The collection band: a cloud of points that flows through the shop's pieces, becomes the Bold "B",
// and is joined by the solid chrome B before it breaks apart. `getProgress()` (0..1) says where the
// story is; the scene only draws it. Throws if the browser cannot create a WebGL context.
export function createMorphScene(canvas, options) {
  const renderer = createRenderer(canvas);
  try {
    return buildMorphScene(renderer, options);
  } catch (error) {
    releaseRenderer(renderer); // nothing else will free the context of a scene that never came to be
    throw error;
  }
}

function buildMorphScene(renderer, { reducedMotion, theme = "dark", getProgress }) {
  const scene = new Scene();
  const environment = createEnvironment(renderer);
  scene.environment = environment.texture;
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 20);

  const count = window.innerWidth < NARROW_BELOW ? COUNT_NARROW : COUNT;
  const { positions, seeds } = buildMorphBuffers(count, SEED);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions[0], 3));
  for (let i = 1; i < positions.length; i++) geometry.setAttribute(`aP${i}`, new BufferAttribute(positions[i], 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 4));

  const uniforms = {
    uFrom: { value: 0 },
    uTo: { value: 1 },
    uMix: { value: 0 },
    uScatter: { value: 1 },
    uFall: { value: 0 },
    uGlow: { value: 1 },
    uTime: { value: 0 },
    uSize: { value: POINT_SIZE },
    uScale: { value: 1 },
    uColor: { value: new Color(DOT_COLORS[theme] ?? DOT_COLORS.dark) },
    uOrange: { value: new Color(ORANGE) },
  };
  const dots = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
  const points = new Points(geometry, dots);
  points.frustumCulled = false; // the shader moves the points far from where the buffer says they are

  const mesh = createLogoMesh(theme);
  mesh.material.transparent = true;
  mesh.group.visible = false;
  // Both are transparent, and three.js sorts those by distance: the points must always be drawn first,
  // under the chrome B, not whenever the sort happens to put them.
  points.renderOrder = 0;
  mesh.group.traverse((object) => {
    object.renderOrder = 1;
  });

  const rig = new Group();
  rig.add(points, mesh.group);
  scene.add(rig, ...createLogoLights());

  const pointer = { x: 0, y: 0 }; // target, -1..1
  const eased = { x: 0, y: 0 };
  let startedAt = performance.now();
  let elapsed = 0;
  let frameId = 0;

  const draw = () => {
    const progress = reducedMotion ? STILL_PROGRESS : getProgress();
    const state = morphState(progress);
    uniforms.uFrom.value = state.from;
    uniforms.uTo.value = state.to;
    uniforms.uMix.value = state.mix;
    uniforms.uScatter.value = state.scatter;
    uniforms.uFall.value = state.fall;
    uniforms.uGlow.value = state.glow;
    uniforms.uTime.value = elapsed;

    mesh.group.visible = state.solid > 0.002;
    mesh.material.opacity = state.solid;
    mesh.group.scale.setScalar(0.94 + 0.06 * state.solid);

    if (reducedMotion) {
      rig.rotation.set(-0.08, 0.45, 0);
    } else {
      eased.x += (pointer.x - eased.x) * 0.08;
      eased.y += (pointer.y - eased.y) * 0.08;
      const tilt = tiltFromPointer(eased.x, eased.y);
      // Never far from front-on: the back of the chrome B is a mirrored B.
      rig.rotation.set(tilt.x, Math.sin(elapsed * 0.5) * 0.3 + (progress - 0.5) * 0.5 + tilt.y, 0);
    }
    renderer.render(scene, camera);
  };

  const loop = (now) => {
    elapsed = (now - startedAt) / 1000;
    draw();
    frameId = requestAnimationFrame(loop);
  };

  const drawingBuffer = new Vector2();

  return {
    resize(width, height) {
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // The widest shape is a unit wide: a stage narrower than the frame needs the camera further back.
      const fitHeight = FRAME / 2 / TAN_HALF_FOV;
      camera.position.set(0, 0, Math.max(fitHeight, fitHeight / camera.aspect));
      camera.updateProjectionMatrix();
      renderer.getDrawingBufferSize(drawingBuffer);
      uniforms.uScale.value = drawingBuffer.y / (2 * TAN_HALF_FOV);
      uniforms.uSize.value = width < NARROW_BELOW ? POINT_SIZE_NARROW : POINT_SIZE;
    },
    setPointer(nx, ny) {
      pointer.x = nx;
      pointer.y = ny;
    },
    setRunning(running) {
      if (running && !frameId) {
        startedAt = performance.now() - elapsed * 1000; // continue where it stopped
        frameId = requestAnimationFrame(loop);
      } else if (!running && frameId) {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    },
    renderFrame: draw,
    setTheme(name) {
      uniforms.uColor.value.set(DOT_COLORS[name] ?? DOT_COLORS.dark);
      mesh.setLook(name);
      if (!frameId) draw(); // a still scene (off screen, or reduced motion) must show the new look too
    },
    dispose() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      geometry.dispose();
      dots.dispose();
      mesh.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
