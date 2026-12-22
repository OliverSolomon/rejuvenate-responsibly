import { NextResponse } from "next/server";
import { ownedAssessment } from "@/lib/rmi/dashboard";
import { evidencePrefix } from "@/lib/rmi/evidence";
import { getFile } from "@/lib/rmi/files";
import { normaliseCode } from "@/lib/rmi/store";
import { getDashboardUser } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** An admin opening a file a client attached as proof. ?id=&path= */
export async function GET(request: Request) {
  const user = await getDashboardUser();
  if (!user) return NextResponse.json({ error: "You are not signed in as an admin." }, { status: 403 });

  const url = new URL(request.url);
  const code = normaliseCode(url.searchParams.get("id") ?? "");
  const path = url.searchParams.get("path") ?? "";

  // Scoped to the admin's company by the same check every other dashboard read uses.
  const assessment = await ownedAssessment(code);
  if (!assessment) return NextResponse.json({ error: "No assessment with that reference." }, { status: 404 });

  const listed = Object.values(assessment.answers)
    .flatMap((a) => a.evidence ?? [])
    .find((f) => f.path === path);
  if (!listed || !path.startsWith(evidencePrefix(code))) {
    return NextResponse.json({ error: "That file is not attached." }, { status: 404 });
  }

  const stored = await getFile(path);
  if (!stored) return NextResponse.json({ error: "That file could not be found." }, { status: 410 });

  const safeName = listed.name.replace(/[^\w.\- ]+/g, "_");
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: {
      "Content-Type": stored.contentType,
      "Content-Length": String(stored.bytes.byteLength),
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
