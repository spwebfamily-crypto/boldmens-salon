import { describe, it, expect } from "vitest";
import { BOLD_LOGO_POLYGONS } from "./boldLogoPath";
import { SHAPES, STAGE_NAMES, buildMorphBuffers, mulberry32, pathToPolygon, sampleShape } from "./morphShapes";

const bounds = (polygons) => {
  const points = polygons.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

describe("pathToPolygon", () => {
  it("keeps straight segments as they are and closes the outline without repeating the first point", () => {
    expect(pathToPolygon("M0 0 L2 0 L2 1 Z")).toEqual([
      [0, 0],
      [2, 0],
      [2, 1],
    ]);
  });

  it("flattens a quadratic curve into steps and ends on its target", () => {
    const polygon = pathToPolygon("M0 0 Q1 1 2 0 Z", 4);
    expect(polygon).toHaveLength(5); // start + 4 curve points
    expect(polygon[2][0]).toBeCloseTo(1); // the middle of the curve
    expect(polygon[2][1]).toBeCloseTo(0.5);
    expect(polygon[4]).toEqual([2, 0]);
  });

  it("reads decimals, negatives and exponents as the numbers they are", () => {
    expect(pathToPolygon("M -.5 1.5e-1 L 2 -3 L 1,1 Z")).toEqual([
      [-0.5, 0.15],
      [2, -3],
      [1, 1],
    ]);
  });

  it.each([
    ["a number with no command", "1 2"],
    ["a number after Z", "M 0 0 L 1 1 Z 5 6"],
    ["a command that is missing numbers", "M 0 0 L 1"],
    ["a path that does not start with M", "L 0 0 L 1 1"],
    ["a command it does not support", "M 0 0 H 4"],
    ["a relative command", "M 0 0 l 1 1"],
    ["stray characters", "M 0 0 L 1 # 1"],
  ])("refuses %s instead of looping forever or guessing", (_, d) => {
    expect(() => pathToPolygon(d)).toThrow();
  });

  it("flattens a cubic curve and ends on its target", () => {
    const polygon = pathToPolygon("M0 0 C0 1 1 1 1 0 Z", 4);
    expect(polygon).toHaveLength(5);
    expect(polygon[4]).toEqual([1, 0]);
  });
});

describe("SHAPES", () => {
  it("lists the pieces of the shop in order and ends on the brand's B", () => {
    expect(STAGE_NAMES).toEqual(["cap", "tshirt", "jacket", "socks", "logo"]);
    expect(SHAPES.map((shape) => shape.name)).toEqual(STAGE_NAMES);
  });

  it.each(STAGE_NAMES)("%s fits a unit box and is centred on the origin", (name) => {
    const shape = SHAPES.find((s) => s.name === name);
    const { minX, maxX, minY, maxY } = bounds(shape.polygons);
    expect(Math.max(maxX - minX, maxY - minY)).toBeCloseTo(1, 6);
    expect((minX + maxX) / 2).toBeCloseTo(0, 6);
    expect((minY + maxY) / 2).toBeCloseTo(0, 6);
  });

  it("uses exactly the traced polygon for the B, so the points sit on the chrome B", () => {
    const logo = SHAPES.find((shape) => shape.name === "logo");
    logo.polygons[0].forEach(([x, y], index) => {
      expect(x).toBeCloseTo(BOLD_LOGO_POLYGONS[0][index][0], 6);
      expect(y).toBeCloseTo(BOLD_LOGO_POLYGONS[0][index][1], 6);
    });
  });
});

describe("sampleShape", () => {
  const shape = SHAPES.find((s) => s.name === "tshirt");

  it.each(STAGE_NAMES)("keeps every %s point inside that shape's bounds and depth", (name) => {
    const piece = SHAPES.find((s) => s.name === name);
    const { minX, maxX, minY, maxY } = bounds(piece.polygons);
    const points = sampleShape(piece, 400, mulberry32(2));
    for (let i = 0; i < 400; i++) {
      expect(points[i * 3]).toBeGreaterThanOrEqual(minX - 1e-6);
      expect(points[i * 3]).toBeLessThanOrEqual(maxX + 1e-6);
      expect(points[i * 3 + 1]).toBeGreaterThanOrEqual(minY - 1e-6);
      expect(points[i * 3 + 1]).toBeLessThanOrEqual(maxY + 1e-6);
      expect(Math.abs(points[i * 3 + 2])).toBeLessThanOrEqual(piece.depth / 2 + 1e-6);
    }
  });

  it("gives up with an error, instead of freezing the page, on an outline with no area", () => {
    const flat = { polygons: [[[0, 0], [1, 0], [2, 0]]], strokes: [], depth: 0 };
    expect(() => sampleShape(flat, 50, mulberry32(1))).toThrow();
  });

  it("refuses an outline with fewer than three points", () => {
    const line = { polygons: [[[0, 0], [1, 1]]], strokes: [], depth: 0 };
    expect(() => sampleShape(line, 50, mulberry32(1))).toThrow();
  });

  it("returns x, y, z for every requested point, inside the shape's bounds and depth", () => {
    const points = sampleShape(shape, 600, mulberry32(1));
    expect(points).toBeInstanceOf(Float32Array);
    expect(points).toHaveLength(600 * 3);

    const { minX, maxX, minY, maxY } = bounds(shape.polygons);
    for (let i = 0; i < 600; i++) {
      expect(points[i * 3]).toBeGreaterThanOrEqual(minX - 1e-6);
      expect(points[i * 3]).toBeLessThanOrEqual(maxX + 1e-6);
      expect(points[i * 3 + 1]).toBeGreaterThanOrEqual(minY - 1e-6);
      expect(points[i * 3 + 1]).toBeLessThanOrEqual(maxY + 1e-6);
      expect(Math.abs(points[i * 3 + 2])).toBeLessThanOrEqual(shape.depth / 2 + 1e-6);
    }
  });

  it("is repeatable for the same seed and different for another", () => {
    const a = sampleShape(shape, 200, mulberry32(7));
    const b = sampleShape(shape, 200, mulberry32(7));
    const c = sampleShape(shape, 200, mulberry32(8));
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });

  it("orders the points from left to right so a morph moves each one to a neighbour", () => {
    const points = sampleShape(shape, 300, mulberry32(3));
    for (let i = 1; i < 300; i++) {
      expect(points[i * 3]).toBeGreaterThanOrEqual(points[(i - 1) * 3]);
    }
  });

  it("fills only the inside of an L-shaped outline, not the empty corner of its bounding box", () => {
    const lShape = {
      polygons: [
        [
          [0, 0],
          [1, 0],
          [1, 0.2],
          [0.2, 0.2],
          [0.2, 1],
          [0, 1],
        ],
      ],
      strokes: [],
      depth: 0,
    };
    const points = sampleShape(lShape, 1000, mulberry32(5));
    let inEmptyCorner = 0;
    for (let i = 0; i < 1000; i++) {
      if (points[i * 3] > 0.25 && points[i * 3 + 1] > 0.25) inEmptyCorner++;
    }
    expect(inEmptyCorner).toBe(0);
  });
});

describe("buildMorphBuffers", () => {
  it("builds the same buffers only once, so a second scene (or a remount) costs nothing", () => {
    const first = buildMorphBuffers(300, 99);
    const second = buildMorphBuffers(300, 99);
    expect(second.positions[0]).toBe(first.positions[0]);
    expect(second.seeds).toBe(first.seeds);
    expect(buildMorphBuffers(300, 100).positions[0]).not.toBe(first.positions[0]);
  });

  it("gives one equally long buffer per stage and random seeds in range", () => {
    const { positions, seeds } = buildMorphBuffers(500, 11);
    expect(positions).toHaveLength(STAGE_NAMES.length);
    positions.forEach((buffer) => expect(buffer).toHaveLength(500 * 3));
    expect(seeds).toHaveLength(500 * 4);
    for (let i = 0; i < 500; i++) {
      for (let k = 0; k < 3; k++) {
        expect(seeds[i * 4 + k]).toBeGreaterThanOrEqual(-1);
        expect(seeds[i * 4 + k]).toBeLessThanOrEqual(1);
      }
      expect(seeds[i * 4 + 3]).toBeGreaterThanOrEqual(0);
      expect(seeds[i * 4 + 3]).toBeLessThanOrEqual(1);
    }
  });
});
