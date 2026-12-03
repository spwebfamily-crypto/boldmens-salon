#!/usr/bin/env python3
"""Trace public/favicon.png (white "B" on transparent) into simplified polygons for the 3D logo.

Run from the repo root:  python3 scripts/trace-logo.py [preview.png]
Writes src/lib/boldLogoPath.js and prints how closely the polygons match the source.
Pure Python + Pillow. Nothing here runs in the browser.
"""
import sys
from collections import deque

from PIL import Image, ImageChops, ImageDraw

SOURCE = "public/favicon.png"
OUTPUT = "src/lib/boldLogoPath.js"
SCALE = 4  # trace on a 4x smaller mask; far more than enough for straight edges
TOLERANCE = 1.5  # Douglas-Peucker tolerance in mask pixels
MIN_PIECE_AREA = 50  # mask pixels; ignore specks


def load_mask():
    image = Image.open(SOURCE).convert("RGBA")
    width, height = image.size
    alpha = image.getchannel("A").resize((width // SCALE, height // SCALE), Image.LANCZOS)
    mask = alpha.point(lambda v: 255 if v > 127 else 0)
    full = image.getchannel("A").point(lambda v: 255 if v > 127 else 0)
    return width, height, mask, full


def components(mask):
    """4-connected pieces of the mask, each a set of (x, y) pixels."""
    w, h = mask.size
    px = mask.load()
    seen = set()
    pieces = []
    for y in range(h):
        for x in range(w):
            if px[x, y] and (x, y) not in seen:
                piece = set()
                queue = deque([(x, y)])
                seen.add((x, y))
                while queue:
                    cx, cy = queue.popleft()
                    piece.add((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny] and (nx, ny) not in seen:
                            seen.add((nx, ny))
                            queue.append((nx, ny))
                if len(piece) >= MIN_PIECE_AREA:
                    pieces.append(piece)
    return pieces


def boundary_loops(piece):
    """Closed loops of pixel-corner points around a piece (outer loop and any holes)."""
    # Directed edges with the piece on the right-hand side (image coordinates, y down).
    edges = {}
    for x, y in piece:
        if (x, y - 1) not in piece:
            edges.setdefault((x, y), []).append((x + 1, y))
        if (x + 1, y) not in piece:
            edges.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if (x, y + 1) not in piece:
            edges.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if (x - 1, y) not in piece:
            edges.setdefault((x, y + 1), []).append((x, y))
    loops = []
    while edges:
        start = next(iter(edges))
        loop = [start]
        current = start
        previous_dir = None
        while True:
            options = edges[current]
            if len(options) > 1 and previous_dir is not None:
                # Pinch point: keep turning the same way so loops stay separate.
                def turn(target):
                    d = (target[0] - current[0], target[1] - current[1])
                    return previous_dir[0] * d[1] - previous_dir[1] * d[0]

                nxt = min(options, key=turn)
            else:
                nxt = options[0]
            options.remove(nxt)
            if not options:
                del edges[current]
            previous_dir = (nxt[0] - current[0], nxt[1] - current[1])
            current = nxt
            if current == start:
                break
            loop.append(current)
        loops.append(loop)
    return loops


def signed_area(points):
    return 0.5 * sum(
        points[i][0] * points[(i + 1) % len(points)][1] - points[(i + 1) % len(points)][0] * points[i][1]
        for i in range(len(points))
    )


def distance_to_segment(p, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    length_sq = dx * dx + dy * dy
    if length_sq == 0:
        return ((p[0] - ax) ** 2 + (p[1] - ay) ** 2) ** 0.5
    t = max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / length_sq))
    return ((p[0] - (ax + t * dx)) ** 2 + (p[1] - (ay + t * dy)) ** 2) ** 0.5


def douglas_peucker(points, tolerance):
    if len(points) < 3:
        return points
    index, farthest = 0, 0.0
    for i in range(1, len(points) - 1):
        d = distance_to_segment(points[i], points[0], points[-1])
        if d > farthest:
            index, farthest = i, d
    if farthest <= tolerance:
        return [points[0], points[-1]]
    left = douglas_peucker(points[: index + 1], tolerance)
    right = douglas_peucker(points[index:], tolerance)
    return left[:-1] + right


def simplify_ring(ring, tolerance):
    """Douglas-Peucker for a closed ring: split at the two points farthest apart."""
    a = max(range(len(ring)), key=lambda i: (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2)
    b = max(range(len(ring)), key=lambda i: (ring[i][0] - ring[a][0]) ** 2 + (ring[i][1] - ring[a][1]) ** 2)
    a, b = sorted((a, b))
    first = douglas_peucker(ring[a : b + 1], tolerance)
    second = douglas_peucker(ring[b:] + ring[: a + 1], tolerance)
    return first[:-1] + second[:-1]


def main():
    preview_path = sys.argv[1] if len(sys.argv) > 1 else None
    width, height, mask, full = load_mask()

    polygons = []
    holes = 0
    for piece in components(mask):
        loops = boundary_loops(piece)
        outer = max(loops, key=lambda loop: abs(signed_area(loop)))
        holes += len(loops) - 1
        ring = simplify_ring(outer, TOLERANCE)
        polygons.append(ring)

    xs = [p[0] for ring in polygons for p in ring]
    ys = [p[1] for ring in polygons for p in ring]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    scale = max(ys) - min(ys)  # bounding-box height -> exactly 1

    normalised = []
    for ring in polygons:
        pts = [((x - cx) / scale, -(y - cy) / scale) for x, y in ring]  # y up
        if signed_area(pts) < 0:  # counter-clockwise, y up
            pts.reverse()
        normalised.append([(round(x, 4), round(y, 4)) for x, y in pts])

    # Check: rasterise the normalised polygons at full resolution and compare with the source alpha.
    # (Checking on the 4x smaller grid is dominated by one-pixel edge noise.) Polygon points sit on
    # mask-pixel corners and Pillow draws on pixel centres, hence the half-pixel shift.
    check = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(check)
    for pts in normalised:
        draw.polygon([((x * scale + cx) * SCALE - 0.5, (-y * scale + cy) * SCALE - 0.5) for x, y in pts], fill=255)
    inter = ImageChops.multiply(full, check).point(lambda v: 1 if v else 0)
    union = ImageChops.lighter(full, check).point(lambda v: 1 if v else 0)
    iou = sum(inter.getdata()) / max(1, sum(union.getdata()))

    if preview_path:  # red = only in the source, green = only in the polygon, yellow = both
        preview = Image.merge("RGB", (full, check, Image.new("L", (width, height), 0)))
        preview.resize((width // 2, height // 2)).save(preview_path)

    lines = [
        "// Generated by scripts/trace-logo.py from public/favicon.png. Do not edit by hand.",
        "// One outer contour per connected piece of the Bold Men's \"B\". Coordinates are centred on",
        "// the origin with y up; the bounding box is exactly 1 tall.",
        f"export const BOLD_LOGO_ASPECT = {width} / {height};",
        "",
        "export const BOLD_LOGO_POLYGONS = [",
    ]
    for pts in normalised:
        lines.append("  [")
        for x, y in pts:
            lines.append(f"    [{x}, {y}],")
        lines.append("  ],")
    lines.append("];")
    with open(OUTPUT, "w") as handle:
        handle.write("\n".join(lines) + "\n")

    print(f"pieces: {len(normalised)}  holes ignored: {holes}")
    print("vertices per piece:", [len(p) for p in normalised])
    print(f"width/height of bbox: {(max(xs) - min(xs)) / scale:.4f} (source aspect {width / height:.4f})")
    print(f"intersection over union vs source mask: {iou:.4f}")
    print(f"wrote {OUTPUT}")


if __name__ == "__main__":
    main()
