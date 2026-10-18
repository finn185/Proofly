import type { ViewportPresetId } from "./types";

export function viewportWidth(preset: ViewportPresetId, customWidth: number, desktopWidth: number) {
  return preset === "desktop" ? desktopWidth : preset === "tablet" ? 820 : preset === "mobile" ? 390 : customWidth;
}

export function fitViewport(logicalWidth: number, availableWidth: number) {
  const width = Math.max(1, logicalWidth);
  const scale = Math.min(1, Math.max(1, availableWidth) / width);
  return { width, scale, displayWidth: width * scale };
}
