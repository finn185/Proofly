import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";

const closing = new Map<string, Promise<unknown>>();

/** Supabase reuses a channel by topic until its async leave has finished. */
export function openRealtimeChannel(
  topic: string,
  options: Parameters<typeof supabase.channel>[1],
  configure: (channel: RealtimeChannel) => void,
) {
  let disposed = false;
  let channel: RealtimeChannel | undefined;
  void Promise.resolve(closing.get(topic)).then(() => {
    if (disposed) return;
    channel = supabase.channel(topic, options);
    configure(channel);
  });
  return {
    get channel() { return channel; },
    dispose() {
      disposed = true;
      if (!channel) return;
      const pending = supabase.removeChannel(channel);
      closing.set(topic, pending);
      void pending.finally(() => { if (closing.get(topic) === pending) closing.delete(topic); });
    },
  };
}
