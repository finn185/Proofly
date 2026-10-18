import type { Annotation } from "./types";

type Point = { x: number; y: number };

function segmentDistance(point: Point, start: Point, end: Point) {
  const dx = end.x - start.x; const dy = end.y - start.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / length)) : 0;
  return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
}

/** Screen-space hits stay stable when a selected outer shape changes the DOM paint order. */
export function annotationHits(items: Annotation[], point: Point, width: number, height: number, tolerance = 10) {
  const pixel = (p: Point) => ({ x: p.x / 100 * width, y: p.y / 100 * height });
  const pointer = pixel(point);
  return items.map((item, index) => {
    const x = item.x / 100 * width; const y = item.y / 100 * height;
    const w = item.w / 100 * width; const h = item.h / 100 * height;
    let distance = Infinity;
    if (item.kind === "highlight") {
      if (pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h) distance = 0;
    } else {
      let points: Point[];
      if (item.kind === "rectangle") points = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }];
      else if (item.kind === "circle") points = Array.from({ length: 65 }, (_, step) => ({ x: x + w / 2 + w / 2 * Math.cos(step * Math.PI / 32), y: y + h / 2 + h / 2 * Math.sin(step * Math.PI / 32) }));
      else points = item.points.map(pixel);
      for (let i = 1; i < points.length; i++) distance = Math.min(distance, segmentDistance(pointer, points[i - 1], points[i]));
    }
    return { item, index, distance, area: w * h, fill: item.kind === "highlight" ? 1 : 0 };
  }).filter((hit) => hit.distance <= tolerance)
    // Visible strokes win over a filled highlighter; nested fills favor the inner object.
    .sort((a, b) => a.fill - b.fill || a.area - b.area || a.distance - b.distance || b.index - a.index)
    .map((hit) => hit.item);
}

export function chooseAnnotationHit(hits: Annotation[], selected: string | null, cycle = false) {
  if (!hits.length) return undefined;
  const current = cycle ? hits.findIndex((item) => item.id === selected) : -1;
  return hits[(current + 1) % hits.length];
}
