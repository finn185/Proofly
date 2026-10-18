import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { fitViewport } from "./viewport";

const SurfaceScale = createContext(1);
export const useReviewSurfaceScale = () => useContext(SurfaceScale);

/** Website, pins and vectors share one logical document and one display transform. */
export default function ReviewSurface({ width, availableWidth, children }: { width: number; availableWidth: number; children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(1);
  const viewport = fitViewport(width, availableWidth);
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const measure = () => setHeight((previous) => previous === element.offsetHeight ? previous : element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div className="review-surface-frame" data-review-scale={viewport.scale} data-review-width={viewport.width} style={{ width: viewport.displayWidth, height: height * viewport.scale }}>
    <SurfaceScale.Provider value={viewport.scale}>
      <div ref={content} className="demo-preview review-surface-document" style={{ width: viewport.width, transform: `scale(${viewport.scale})`, "--review-scale": viewport.scale } as CSSProperties}>{children}</div>
    </SurfaceScale.Provider>
  </div>;
}
