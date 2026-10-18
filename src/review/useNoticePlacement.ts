import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { placeNoticeStack, type OverlayRect } from "./noticePlacement";

const BLOCKERS = '.figma-composer-floating, .annotation-actions, .figma-pin-tooltip, .review-panel-slot:not([hidden]), .management-rail, .footer-context, .footer-tools, [data-radix-popper-content-wrapper], [role="dialog"]';
const WATCHED = `${BLOCKERS}, #canvas-area, [data-demo-scroll], .figma-pin-wrapper`;
const rect = (box: DOMRect): OverlayRect => ({ left: box.left, top: box.top, width: box.width, height: box.height });

export function useNoticePlacement(stack: RefObject<HTMLElement>, enabled: boolean, desiredHeight: number, minimumHeight: number) {
  const size = useRef({ desiredHeight, minimumHeight });
  size.current = { desiredHeight, minimumHeight };
  const [position, setPosition] = useState({ left: 12, top: 80, width: 380, height: 56, deferred: true });
  const update = useCallback(() => {
    const canvas = document.getElementById('canvas-area');
    if (!canvas) return;
    const obstacles = [...document.querySelectorAll<HTMLElement>(BLOCKERS)].filter((element) => {
      if (stack.current?.contains(element)) return false;
      const style = getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
    }).map((element) => rect(element.getBoundingClientRect()));
    const next = placeNoticeStack(rect(canvas.getBoundingClientRect()), size.current.desiredHeight, size.current.minimumHeight, obstacles, window.matchMedia('(max-width: 600px)').matches);
    setPosition((previous) => Object.keys(next).every((key) => previous[key as keyof typeof previous] === next[key as keyof typeof next]) ? previous : next);
  }, [stack]);
  useLayoutEffect(() => { if (enabled) update(); }, [enabled, desiredHeight, minimumHeight, update]);
  useLayoutEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    const observer = new ResizeObserver(schedule);
    const observe = () => {
      observer.disconnect();
      document.querySelectorAll<HTMLElement>(WATCHED).forEach((element) => observer.observe(element));
    };
    observe();
    const mutations = new MutationObserver((records) => {
      const relevant = records.some((record) => {
        if (record.target instanceof Node && stack.current?.contains(record.target)) return false;
        if (record.type === 'attributes') return record.target instanceof Element && !!record.target.closest(WATCHED);
        return [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches(WATCHED) || node.querySelector(WATCHED)));
      });
      if (relevant) { observe(); schedule(); }
    });
    mutations.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'data-preview-open'] });
    window.addEventListener('scroll', schedule, true); window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    return () => { observer.disconnect(); mutations.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule); window.visualViewport?.removeEventListener('resize', schedule); };
  }, [enabled, stack, update]);
  return position;
}
