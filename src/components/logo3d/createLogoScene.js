import { PerspectiveCamera, Scene } from "three";
import { BOLD_LOGO_ASPECT } from "../../lib/boldLogoPath";
import { introPose, spinAngle, tiltFromPointer } from "../../lib/logoMotion";
import { createEnvironment, createLogoLights, createLogoMesh, createRenderer, releaseRenderer } from "./logoMesh";

const CAMERA_DISTANCE = 2.4;
// Breathing room around the logo so it never touches the edge of the canvas while it sways. The logo
// floats on the page with no card around it, so the margin is tight: it should fill its slot.
const FIT_MARGIN = 1.12;
// Pose of the still frame used with reduced motion: a gentle three-quarter view.
const STILL_YAW = 0.45;
const STILL_PITCH = -0.08;

// Draws the Bold Men's "B" as a chrome extrusion on a transparent canvas. Throws if the browser
// cannot create a WebGL context; the caller decides what to show instead.
export function createLogoScene(canvas, options) {
  const renderer = createRenderer(canvas);
  try {
    return buildLogoScene(renderer, options);
  } catch (error) {
    releaseRenderer(renderer); // nothing else will free the context of a scene that never came to be
    throw error;
  }
}

function buildLogoScene(renderer, { reducedMotion, theme = "dark" }) {
  const scene = new Scene();
  const environment = createEnvironment(renderer);
  scene.environment = environment.texture;

  const camera = new PerspectiveCamera(30, BOLD_LOGO_ASPECT, 0.1, 20);

  const mesh = createLogoMesh(theme);
  const logo = mesh.group;
  scene.add(logo, ...createLogoLights());

  const pointer = { x: 0, y: 0 }; // target, -1..1
  const eased = { x: 0, y: 0 };
  let scroll = 0.5;
  let startedAt = performance.now();
  let elapsed = 0;
  let frameId = 0;

  const draw = () => {
    if (reducedMotion) {
      logo.rotation.set(STILL_PITCH, STILL_YAW, 0);
      logo.scale.setScalar(1);
      logo.position.y = 0;
    } else {
      eased.x += (pointer.x - eased.x) * 0.08;
      eased.y += (pointer.y - eased.y) * 0.08;
      const tilt = tiltFromPointer(eased.x, eased.y);
      const intro = introPose(elapsed);
      logo.scale.setScalar(intro.scale);
      logo.rotation.set(tilt.x + intro.pitch, spinAngle(elapsed, scroll) + tilt.y + intro.yaw, 0);
      logo.position.y = Math.sin(elapsed * 1.1) * 0.015;
    }
    renderer.render(scene, camera);
  };

  const loop = (now) => {
    elapsed = (now - startedAt) / 1000;
    draw();
    frameId = requestAnimationFrame(loop);
  };

  return {
    resize(width, height) {
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // A canvas narrower than the logo (plus its margin) needs the camera further back.
      camera.position.set(0, 0, CAMERA_DISTANCE * Math.max(1, (BOLD_LOGO_ASPECT * FIT_MARGIN) / camera.aspect));
      camera.updateProjectionMatrix();
    },
    setPointer(nx, ny) {
      pointer.x = nx;
      pointer.y = ny;
    },
    setScrollProgress(progress) {
      scroll = progress;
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
      mesh.setLook(name);
      if (!frameId) draw(); // a still scene (off screen, or reduced motion) must show the new look too
    },
    dispose() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      mesh.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
