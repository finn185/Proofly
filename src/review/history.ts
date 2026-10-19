export type ReviewAction = { label: string; undo: () => void | Promise<void>; redo: () => void | Promise<void> };

export function createReviewHistory(limit = 50) {
  const past: ReviewAction[] = [];
  const future: ReviewAction[] = [];
  let busy = false;
  let generation = 0;
  let recordRevision = 0;
  return {
    get canUndo() { return !busy && past.length > 0; },
    get canRedo() { return !busy && future.length > 0; },
    get undoLabel() { return past[past.length - 1]?.label; },
    record(action: ReviewAction) {
      recordRevision++;
      past.push(action);
      if (past.length > limit) past.shift();
      future.length = 0;
    },
    async undo() {
      if (busy) return null;
      const action = past[past.length - 1];
      if (!action) return null;
      busy = true;
      const current = generation;
      const recorded = recordRevision;
      try {
        await action.undo();
        if (current === generation) {
          const index = past.indexOf(action);
          if (index >= 0) past.splice(index, 1);
          if (recorded === recordRevision) future.push(action);
        }
        return action.label;
      } finally { busy = false; }
    },
    async redo() {
      if (busy) return null;
      const action = future[future.length - 1];
      if (!action) return null;
      busy = true;
      const current = generation;
      try {
        await action.redo();
        if (current === generation) {
          const index = future.indexOf(action);
          if (index >= 0) future.splice(index, 1);
          past.push(action);
        }
        return action.label;
      } finally { busy = false; }
    },
    clear() { generation++; past.length = 0; future.length = 0; },
  };
}
