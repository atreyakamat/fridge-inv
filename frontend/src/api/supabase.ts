import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "../config";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

/** People sign in with a username; Supabase Auth needs an email, so one is derived from it. */
export const signInEmail = (username: string) =>
  `${username.trim().toLowerCase()}@users.labvault.invalid`; // must match supabase/functions/lab-users
