import type { Annotation, IssueArea } from "./types";
export type Corner = "nw" | "ne" | "sw" | "se";
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function isDrawableAnnotation(item: Annotation, width: number, height: number) {
  if (item.kind === "pen") return item.points.length >= 2 && Math.max(item.w / 100 * width, item.h / 100 * height) >= 4;
  if (item.kind === "arrow") {
    const start = item.points[0]; const end = item.points[item.points.length - 1];
    return !!start && !!end && Math.hypot((end.x - start.x) / 100 * width, (end.y - start.y) / 100 * height) >= 4;
  }
  return item.w / 100 * width >= 6 && item.h / 100 * height >= 6;
}

export function resizeIssueArea(area: IssueArea, anchor: { x: number; y: number }, corner: Corner, dx: number, dy: number, width: number, height: number, square = false) {
  const minW = Math.min(area.w, 12 / width * 100);
  const minH = Math.min(area.h, 12 / height * 100);
  let left = corner.includes("w") ? clamp(area.x + dx, 0, area.x + area.w - minW) : area.x;
  let top = corner.includes("n") ? clamp(area.y + dy, 0, area.y + area.h - minH) : area.y;
  let right = corner.includes("e") ? clamp(area.x + area.w + dx, area.x + minW, 100) : area.x + area.w;
  let bottom = corner.includes("s") ? clamp(area.y + area.h + dy, area.y + minH, 100) : area.y + area.h;
  if (square) {
    const maxW = (corner.includes("w") ? right : 100 - left) / 100 * width;
    const maxH = (corner.includes("n") ? bottom : 100 - top) / 100 * height;
    const size = Math.min(Math.max((right - left) / 100 * width, (bottom - top) / 100 * height), maxW, maxH);
    if (corner.includes("w")) left = right - size / width * 100; else right = left + size / width * 100;
    if (corner.includes("n")) top = bottom - size / height * 100; else bottom = top + size / height * 100;
  }
  const w = right - left; const h = bottom - top;
  const transform = (point: { x: number; y: number }) => ({ x: left + (point.x - area.x) / Math.max(.0001, area.w) * w, y: top + (point.y - area.y) / Math.max(.0001, area.h) * h });
  const movedAnchor = transform(anchor);
  return { area: { ...area, x: left, y: top, w, h, ...(area.points ? { points: area.points.map(transform) } : {}) }, anchor: { x: clamp(movedAnchor.x, 1, 99), y: clamp(movedAnchor.y, 0, 100) } };
}
