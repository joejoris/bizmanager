import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://xmwgmilltgrmajaqjtmm.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_tp1sh0wvfZdQ2p5Zx6coug_YHZIW1Qv";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
