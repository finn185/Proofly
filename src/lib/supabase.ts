import { createClient } from "@supabase/supabase-js";
import { reviewSessionHeaders } from "./reviewSessions";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://vfwxapemoyakfmwfvggu.supabase.co";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn("Supabase credentials missing. Please check your .env file.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("x-proofly-review-sessions", reviewSessionHeaders());
    return fetch(input, { ...init, headers });
  } },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
