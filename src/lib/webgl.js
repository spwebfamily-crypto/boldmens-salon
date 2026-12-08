// Whether this browser can create a WebGL 2 context (false in old browsers and in jsdom). WebGL 1 is
// not enough: three.js needs 2, so a WebGL 1 browser should get the fallback without downloading the
// 3D code. The probe's own context is given back at once, so probing does not use up one of the
// browser's few live contexts.
export function webglSupported() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension?.("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
