export const CANVAS_OBJECT_SELECTOR = '[data-annotation], .figma-linked-area, .figma-linked-vector, .figma-pin-wrapper';
const REVIEW_UI_SELECTOR = '.review-dock, .editing-footer, .comment-hint, .figma-composer-floating, .review-notice-stack, [data-canvas-controls], [role="dialog"], [role="menu"], [data-radix-popper-content-wrapper]';

export function isCanvasBackground(target: { closest: (selector: string) => unknown } | null) {
  return !!target?.closest('#canvas-area') && !target.closest(`${CANVAS_OBJECT_SELECTOR}, ${REVIEW_UI_SELECTOR}`);
}
