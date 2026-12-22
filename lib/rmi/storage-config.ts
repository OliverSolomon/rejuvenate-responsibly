export type StorageBackend = "neon" | "file";

let warned = false;

/**
 * Which backend holds the data.
 *
 * Neon when a connection string is present (NEON_DATABASE_URL), otherwise the
 * JSON file, so local development works with nothing configured.
 * RMI_STORAGE=file forces the file (for example to keep a laptop off the live
 * database); RMI_STORAGE=neon insists on Neon and fails loudly if its settings
 * are missing rather than quietly writing to a file nobody is watching.
 *
 * Supabase is no longer a data store. The data moved to Neon, and nothing here
 * will write to the old Supabase database even if its keys are still set.
 * RMI_STORAGE=supabase is refused with a message rather than ignored.
 */
export function storageBackend(): StorageBackend {
  const forced = process.env.RMI_STORAGE?.trim().toLowerCase();
  const hasNeon = Boolean(process.env.NEON_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim());

  if (forced === "supabase") {
    throw new Error(
      "RMI_STORAGE=supabase is no longer supported: the data lives in Neon. Set NEON_DATABASE_URL, or use RMI_STORAGE=file for local work.",
    );
  }
  if (forced === "file") return "file";
  if (forced === "neon") {
    if (!hasNeon) throw new Error("RMI_STORAGE=neon but NEON_DATABASE_URL is not set.");
    return "neon";
  }
  if (hasNeon) return "neon";

  if (!warned && process.env.NODE_ENV === "production") {
    warned = true;
    console.warn(
      "[rmi:store] NEON_DATABASE_URL is not set, so submissions are being written to a local file. Set it to store data in Neon.",
    );
  }
  return "file";
}
