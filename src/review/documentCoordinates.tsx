import { createContext, useContext } from "react";
import type { IssueArea } from "./types";

export const DocumentCoordinates = createContext<number | undefined>(undefined);
export const LegacyDocumentHeight = createContext<number | undefined>(undefined);
export const useLegacyDocumentHeight = () => useContext(LegacyDocumentHeight);
export const DOCUMENT_VIEW_CHANGED = "proofly:document-view-changed";
export const useDocumentHeight = () => useContext(DocumentCoordinates);
export type DocumentPoint = { x: number; y: number; documentHeight?: number };

// Percentages remain compatible with the demo. A saved document height prevents
// lazy-loaded content below an object from stretching its vertical coordinates.
export function projectPoint<T extends DocumentPoint>(point: T, height?: number): T {
  if (!height || !point.documentHeight) return point;
  return { ...point, y: point.y * point.documentHeight / height, documentHeight: height };
}
export function projectArea<T extends IssueArea>(area: T, from?: number, to?: number): T {
  if (!from || !to || from === to) return area;
  const ratio = from / to;
  return { ...area, y: area.y * ratio, h: area.h * ratio,
    ...(area.points ? { points: area.points.map(p => ({ ...p, y: p.y * ratio })) } : {}) };
}
