import { createClient } from "@supabase/supabase-js";
import { reviewSessionHeaders } from "./reviewSessions";

const DEFAULT_SUPABASE_URL = "https://vfwxapemoyakfmwfvggu.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmd3hhcGVtb3lha2Ztd2Z2Z2d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIzNDY4NjcsImV4cCI6MjEwNzkyMjg2N30.kV5cVJBvqJ0WXcpwtw3Qa1gd12Zbrb2JOE0qCwJRI4M";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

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
