"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseConfig } from "@/lib/supabase/config";

let browserClient: SupabaseClient | null = null;

/**
 * Return a shared Supabase browser client, or null when Supabase is not
 * configured. The client stores its session in cookies so server code and the
 * Next.js proxy can read it.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config) {
    return null;
  }
  if (!browserClient) {
    browserClient = createBrowserClient(config.url, config.anonKey, {
      cookieOptions: { secure: location.protocol === "https:" },
    });
  }
  return browserClient;
}
