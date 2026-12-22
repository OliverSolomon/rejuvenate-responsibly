import { Badge } from "@/components/ui/badge";

export function StoragePanel({
  backend,
  schemaReady,
  problem,
  counts,
}: {
  backend: "neon" | "file";
  schemaReady: boolean;
  problem: string | null;
  counts: { assessments: number; responses: number } | null;
}) {
  return (
    <section className="rounded-card border border-forest-900/10 bg-bone-50 p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-[1.375rem]">Storage</h2>
        <Badge tone={backend === "neon" && schemaReady ? "good" : "pending"}>
          {backend === "neon" ? "Neon" : "Local file"}
        </Badge>
      </div>

      {backend === "file" ? (
        <p className="mt-3 max-w-[64ch] text-[0.875rem] leading-relaxed text-forest-900/65">
          Submissions are being written to a file on this machine. Set{" "}
          <code>NEON_DATABASE_URL</code> on the server (Neon console, Connect) and restart to store
          them in Neon instead. It is a secret and belongs in the server environment only.
        </p>
      ) : !schemaReady ? (
        <p className="mt-3 max-w-[64ch] rounded-2xl border border-clay-400/30 bg-clay-400/8 p-4 text-[0.875rem] leading-relaxed text-clay-500">
          {problem}
        </p>
      ) : (
        <p className="mt-3 text-[0.875rem] text-forest-900/65">
          Connected. {counts?.assessments ?? 0} assessments and {counts?.responses ?? 0} stakeholder
          responses in the database.
        </p>
      )}
    </section>
  );
}
