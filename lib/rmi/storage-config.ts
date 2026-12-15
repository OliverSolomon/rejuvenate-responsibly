export type StorageBackend = "neon" | "supabase" | "file";

let warned = false;

/**
 * Which backend holds the data.
 *
 * Neon when a connection string is present (NEON_DATABASE_URL); otherwise
 * Supabase when the project URL and the service role key are both present;
 * otherwise the JSON file, so local development works with nothing configured.
 * RMI_STORAGE=file forces the file (for example to keep a laptop off the live
 * database); RMI_STORAGE=neon or RMI_STORAGE=supabase insists on that backend
 * and fails loudly if its settings are missing rather than quietly writing to a
 * file nobody is watching.
 */
export function storageBackend(): StorageBackend {
  const forced = process.env.RMI_STORAGE?.trim().toLowerCase();
  const hasNeon = Boolean(process.env.NEON_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim());
  const hasKey = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (forced === "file") return "file";
  if (forced === "neon") {
    if (!hasNeon) throw new Error("RMI_STORAGE=neon but NEON_DATABASE_URL is not set.");
    return "neon";
  }
  if (forced === "supabase") {
    if (!hasKey) {
      throw new Error(
        "RMI_STORAGE=supabase but NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set.",
      );
    }
    return "supabase";
  }

  // Unless Supabase is asked for by name, a Neon connection string wins.
  if (hasNeon && forced !== "supabase") return "neon";
  if (hasKey) return "supabase";

  if (!warned && process.env.NODE_ENV === "production") {
    warned = true;
    console.warn(
      "[rmi:store] neither NEON_DATABASE_URL nor SUPABASE_SERVICE_ROLE_KEY is set, so submissions are being written to a local file. Set one to store data in a database.",
    );
  }
  return "file";
}
