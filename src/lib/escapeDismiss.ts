export const ESCAPE_PRIORITY = {
  tool: 10,
  selection: 20,
  compare: 30,
  panel: 40,
  panelSelection: 45,
  composer: 50,
  editor: 60,
  gesture: 70,
  modal: 80,
} as const;

type EscapeEvent = Pick<KeyboardEvent, "key" | "type" | "defaultPrevented" | "isComposing" | "repeat" | "preventDefault" | "stopPropagation">;
type Dismiss = () => boolean | void;

/** One Escape dismisses one layer. Local editors and Radix may consume it first. */
export function createEscapeDispatcher() {
  const layers = new Map<symbol, { dismiss: Dismiss; priority: number; order: number }>();
  let order = 0;

  return {
    get size() { return layers.size; },
    register(dismiss: Dismiss, priority: number) {
      const id = Symbol("escape-layer");
      layers.set(id, { dismiss, priority, order: order++ });
      return () => { layers.delete(id); };
    },
    handleKeyDown(event: EscapeEvent) {
      if (event.type !== "keydown" || event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.repeat) return;
      const ordered = [...layers.values()].sort((a, b) => b.priority - a.priority || b.order - a.order);
      for (const layer of ordered) {
        if (layer.dismiss() === false) continue;
        event.preventDefault();
        event.stopPropagation();
        break;
      }
    },
  };
}
