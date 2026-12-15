import { storageBackend } from "@/lib/rmi/storage-config";

/**
 * Which system signs people in to the dashboard. It follows the data store: on
 * Neon the application does it itself (lib/auth/neon.ts), on Supabase or the
 * local file it is Supabase Auth, as it has always been.
 */
export type AuthMode = "neon" | "supabase";

export function authMode(): AuthMode {
  try {
    return storageBackend() === "neon" ? "neon" : "supabase";
  } catch {
    return "supabase";
  }
}
