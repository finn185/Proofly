export type ReviewAction = { label: string; undo: () => void; redo: () => void };

export function createReviewHistory(limit = 50) {
  const past: ReviewAction[] = [];
  const future: ReviewAction[] = [];
  return {
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get undoLabel() { return past[past.length - 1]?.label; },
    record(action: ReviewAction) {
      past.push(action);
      if (past.length > limit) past.shift();
      future.length = 0;
    },
    undo() {
      const action = past.pop();
      if (!action) return null;
      action.undo();
      future.push(action);
      return action.label;
    },
    redo() {
      const action = future.pop();
      if (!action) return null;
      action.redo();
      past.push(action);
      return action.label;
    },
    clear() { past.length = 0; future.length = 0; },
  };
}
