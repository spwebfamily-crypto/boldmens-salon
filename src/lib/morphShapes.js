// The shapes the collection band morphs through: the pieces the shop sells, then the brand's "B".
// Each shape is a few outlines (filled) plus optional strokes (open lines: a zip, a seam). Points are
// sampled from them, so nothing here knows about three.js.
import { BOLD_LOGO_POLYGONS } from "./boldLogoPath";

// Absolute path commands only (M L Q C Z), y up. Curves are flattened into `steps` segments. Anything
// else (relative or unknown commands, numbers with no command, missing numbers) throws, so a typo in
// an outline is an error and not a frozen page.
const COMMAND_ARITY = { M: 2, L: 2, Q: 4, C: 6 };
const TOKEN = /[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;

export function pathToPolygon(d, steps = 10) {
  const source = d.replace(/,/g, " ");
  if (source.replace(TOKEN, "").trim() !== "") throw new Error(`Unexpected characters in path "${d}"`);
  const tokens = source.match(TOKEN) ?? [];
  const points = [];
  let command = "";
  let index = 0;

  while (index < tokens.length) {
    const token = tokens[index];
    if (/^[A-Za-z]$/.test(token)) {
      if (token !== "Z" && !COMMAND_ARITY[token]) throw new Error(`Unsupported path command "${token}"`);
      if (points.length === 0 && token !== "M") throw new Error(`The path "${d}" must start with M`);
      command = token === "Z" ? "" : token; // numbers after Z have no command to belong to
      index += 1;
      continue;
    }

    const arity = COMMAND_ARITY[command];
    if (!arity) throw new Error(`A number with no command in path "${d}"`);
    const args = tokens.slice(index, index + arity).map(Number);
    if (args.length < arity || args.some((value) => !Number.isFinite(value))) {
      throw new Error(`The ${command} command needs ${arity} numbers in path "${d}"`);
    }
    index += arity;

    if (command === "M" || command === "L") {
      points.push([args[0], args[1]]);
      continue;
    }
    const [x0, y0] = points[points.length - 1];
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const u = 1 - t;
      if (command === "Q") {
        const [cx, cy, x, y] = args;
        points.push([u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y]);
      } else {
        const [c1x, c1y, c2x, c2y, x, y] = args;
        points.push([
          u ** 3 * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * x,
          u ** 3 * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * y,
        ]);
      }
    }
  }
  return points;
}

const shift = (polygon, dx, dy) => polygon.map(([x, y]) => [x + dx, y + dy]);

// Outlines are drawn on a loose grid; every shape is then scaled so its larger side is 1 and centred.
const SOCK =
  "M -0.5 0.6 L -0.2 0.6 L -0.2 -0.08 Q -0.2 -0.2 -0.08 -0.2 L 0.24 -0.2 Q 0.46 -0.2 0.46 -0.4 " +
  "Q 0.46 -0.6 0.26 -0.6 L -0.26 -0.6 Q -0.5 -0.6 -0.5 -0.36 Z";

const RAW_SHAPES = [
  {
    name: "cap",
    depth: 0.12,
    polygons: [
      pathToPolygon(
        "M -0.5 -0.05 C -0.5 0.42 -0.2 0.6 0.08 0.6 C 0.36 0.6 0.52 0.42 0.54 0.1 L 0.54 0.02 " +
          "C 0.78 0.02 0.98 -0.04 1.08 -0.13 C 0.9 -0.22 0.62 -0.18 0.5 -0.14 L -0.5 -0.14 Z",
      ),
    ],
    strokes: [pathToPolygon("M -0.5 0.1 L 0.54 0.1")],
  },
  {
    name: "tshirt",
    depth: 0.08,
    polygons: [
      pathToPolygon(
        "M -0.18 0.6 Q 0 0.46 0.18 0.6 L 0.5 0.52 L 0.82 0.2 L 0.64 0 L 0.5 0.12 L 0.5 -0.6 L -0.5 -0.6 " +
          "L -0.5 0.12 L -0.64 0 L -0.82 0.2 L -0.5 0.52 Z",
      ),
    ],
    strokes: [],
  },
  {
    name: "jacket",
    depth: 0.1,
    polygons: [
      pathToPolygon(
        "M -0.2 0.66 Q 0 0.52 0.2 0.66 L 0.5 0.58 L 0.66 0.45 L 0.86 -0.55 L 0.68 -0.62 L 0.54 -0.08 " +
          "L 0.5 -0.65 L -0.5 -0.65 L -0.54 -0.08 L -0.68 -0.62 L -0.86 -0.55 L -0.66 0.45 L -0.5 0.58 Z",
      ),
    ],
    strokes: [pathToPolygon("M 0 0.54 L 0 -0.65")],
  },
  {
    name: "socks",
    depth: 0.08,
    polygons: [shift(pathToPolygon(SOCK), -0.4, 0), shift(pathToPolygon(SOCK), 0.4, 0.04)],
    strokes: [pathToPolygon("M -0.9 0.4 L -0.6 0.4"), pathToPolygon("M -0.1 0.44 L 0.2 0.44")],
  },
  { name: "logo", depth: 0.16, polygons: BOLD_LOGO_POLYGONS, strokes: [] },
];

function normalise(shape) {
  const points = shape.polygons.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = 1 / Math.max(maxX - minX, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const map = (polygon) => polygon.map(([x, y]) => [(x - cx) * scale, (y - cy) * scale]);
  return { ...shape, polygons: shape.polygons.map(map), strokes: shape.strokes.map(map) };
}

export const SHAPES = RAW_SHAPES.map(normalise);
export const STAGE_NAMES = SHAPES.map((shape) => shape.name);

// A small seeded random generator, so the cloud looks the same on every visit (and in tests).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Share of the points that trace the outline (and strokes); the rest fill the inside.
const EDGE_SHARE = 0.32;

const insidePolygon = (polygon, x, y) => {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
  }
  return result;
};

// `count` points (x, y, z triples) on and inside the shape, ordered from left to right: when two
// shapes are sampled the same way, point k of one and point k of the other are at the same place along
// x, so a morph sweeps left to right as one wave. (Their heights are independent: a point may travel
// the full height of the shapes.) Throws on an outline that cannot hold points instead of looping.
export function sampleShape(shape, count, random) {
  if (shape.polygons.length === 0 || shape.polygons.some((polygon) => polygon.length < 3)) {
    throw new Error("A shape needs at least one outline, and every outline needs three points");
  }
  const edges = [];
  const addEdges = (points, closed) => {
    const last = closed ? points.length : points.length - 1;
    for (let i = 0; i < last; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      edges.push({ x1, y1, x2, y2, length: Math.hypot(x2 - x1, y2 - y1) });
    }
  };
  shape.polygons.forEach((polygon) => addEdges(polygon, true));
  shape.strokes.forEach((stroke) => addEdges(stroke, false));
  const total = edges.reduce((sum, edge) => sum + edge.length, 0);

  const all = shape.polygons.flat();
  const minX = Math.min(...all.map(([x]) => x));
  const maxX = Math.max(...all.map(([x]) => x));
  const minY = Math.min(...all.map(([, y]) => y));
  const maxY = Math.max(...all.map(([, y]) => y));

  const edgeCount = Math.round(count * EDGE_SHARE);
  const samples = [];

  for (let i = 0; i < edgeCount; i++) {
    let target = random() * total;
    let edge = edges[edges.length - 1];
    for (const candidate of edges) {
      if (target <= candidate.length) {
        edge = candidate;
        break;
      }
      target -= candidate.length;
    }
    const t = random();
    samples.push([edge.x1 + (edge.x2 - edge.x1) * t, edge.y1 + (edge.y2 - edge.y1) * t]);
  }
  // An outline with no area (all points on a line) can never be filled: stop instead of freezing.
  const maxAttempts = count * 200;
  for (let attempts = 0; samples.length < count; attempts++) {
    if (attempts > maxAttempts) throw new Error("The outline is too thin to fill with points");
    const x = minX + random() * (maxX - minX);
    const y = minY + random() * (maxY - minY);
    if (shape.polygons.some((polygon) => insidePolygon(polygon, x, y))) samples.push([x, y]);
  }

  samples.sort((a, b) => a[0] - b[0]);
  const out = new Float32Array(count * 3);
  samples.forEach(([x, y], i) => {
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = (random() - 0.5) * shape.depth;
  });
  return out;
}

// What the scene uploads to the GPU: one position buffer per stage (all the same length) and four
// random numbers per point (three in -1..1 and one in 0..1) that drive its delay, path, colour and size.
// Built once per (count, seed): the same arrays serve every scene and remount (three.js only reads them).
const bufferCache = new Map();

export function buildMorphBuffers(count, seed) {
  const key = `${count}:${seed}`;
  if (bufferCache.has(key)) return bufferCache.get(key);
  const random = mulberry32(seed);
  const positions = SHAPES.map((shape) => sampleShape(shape, count, random));
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = random() * 2 - 1;
    seeds[i * 4 + 1] = random() * 2 - 1;
    seeds[i * 4 + 2] = random() * 2 - 1;
    seeds[i * 4 + 3] = random();
  }
  const buffers = { positions, seeds };
  bufferCache.set(key, buffers);
  return buffers;
}
