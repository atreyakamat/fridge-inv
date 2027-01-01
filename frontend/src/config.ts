/**
 * Which Supabase project the app talks to. Both values are public by design:
 * the database only answers signed-in users (see supabase/migrations).
 * Never put a secret key (sb_secret_...) here.
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || "https://mpkqdlhxvlaosmycnqks.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_YEI1r32h_JASIu7lEig4cw_Z8UkEDjc";
