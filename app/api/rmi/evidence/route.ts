import { NextResponse } from "next/server";
import { MAX_EVIDENCE_FILES, isAffirmed, type EvidenceFile } from "@/lib/rmi/answers";
import {
  EVIDENCE_LIMIT,
  EVIDENCE_TYPES,
  evidenceName,
  evidencePrefix,
  ownFiles,
} from "@/lib/rmi/evidence";
import { getFile, putFile, removeFile } from "@/lib/rmi/files";
import { CLIENT_QUESTIONS } from "@/lib/rmi/questions";
import { getAssessment, normaliseCode, updateAssessment } from "@/lib/rmi/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLIENT_IDS = new Set(CLIENT_QUESTIONS.map((q) => q.id));

/** Past this many files in one assessment, ask them to use references instead. */
const MAX_FILES_TOTAL = 60;

function bad(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/** Attach a file to an answer. multipart/form-data: id, t, qid, file. */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return bad("That upload could not be read.", 400);
  }

  const id = String(form.get("id") ?? "");
  const token = String(form.get("t") ?? "");
  const qid = String(form.get("qid") ?? "");
  const file = form.get("file");
  if (!id || !token) return bad("Missing assessment reference or link.", 400);
  if (!CLIENT_IDS.has(qid)) return bad("That question is not part of the assessment.", 400);
  if (!(file instanceof File) || file.size === 0) return bad("Choose a file to attach.", 400);

  const ext = EVIDENCE_TYPES[file.type];
  if (!ext) {
    return bad("Attach a PDF, an image, a Word, Excel or PowerPoint file, or a CSV or text file.", 415);
  }
  if (file.size > EVIDENCE_LIMIT) {
    return bad("That file is over 4 MB. Attach a smaller one, or put a reference to it instead.", 413);
  }

  const code = normaliseCode(id);
  const assessment = await getAssessment(code, token);
  if (!assessment) return bad("That assessment link is not valid.", 404);

  const answers = { ...assessment.answers };
  const current = answers[qid];
  if (!isAffirmed(current)) {
    return bad("Answer yes or partial first. Proof is attached to a practice you claim.", 409);
  }
  const mine = ownFiles(current?.evidence, code);
  if (mine.length >= MAX_EVIDENCE_FILES) {
    return bad(`A question can carry ${MAX_EVIDENCE_FILES} files. Remove one first.`, 409);
  }
  const total = Object.values(answers).reduce((n, a) => n + (a.evidence?.length ?? 0), 0);
  if (total >= MAX_FILES_TOTAL) {
    return bad("This assessment holds as many files as it can. Remove some first.", 409);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const stamp = Date.now().toString(36);
  const path = `${evidencePrefix(code)}${qid}-${stamp}-${evidenceName(file.name, ext)}`;
  try {
    await putFile(path, bytes, file.type);
  } catch (error) {
    console.error("[rmi:evidence] store failed", error);
    return bad("The file could not be stored just now. Try again in a moment.", 503);
  }

  const meta: EvidenceFile = {
    path,
    name: file.name.slice(0, 120),
    size: bytes.byteLength,
    type: file.type,
    uploadedAt: new Date().toISOString(),
  };
  answers[qid] = { ...current, evidence: [...mine, meta] };
  await updateAssessment(code, token, { answers });
  return NextResponse.json({ file: meta }, { status: 201 });
}

/** Remove one file from an answer. ?id=&t=&qid=&path= */
export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const token = url.searchParams.get("t");
  const qid = url.searchParams.get("qid") ?? "";
  const path = url.searchParams.get("path") ?? "";
  if (!id || !token) return bad("Missing assessment reference or link.", 400);

  const code = normaliseCode(id);
  const assessment = await getAssessment(code, token);
  if (!assessment) return bad("That assessment link is not valid.", 404);

  const answers = { ...assessment.answers };
  const current = answers[qid];
  if (!current?.evidence?.some((f) => f.path === path)) return bad("That file is not attached.", 404);

  const remaining = current.evidence.filter((f) => f.path !== path);
  const next = { ...current };
  if (remaining.length) next.evidence = remaining;
  else delete next.evidence;
  answers[qid] = next;
  await updateAssessment(code, token, { answers });
  await removeFile(path).catch(() => undefined);
  return NextResponse.json({ removed: true });
}

/** Download one file the answers list. ?id=&t=&path= */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const token = url.searchParams.get("t");
  const path = url.searchParams.get("path") ?? "";
  if (!id || !token) return bad("Missing assessment reference or link.", 400);

  const code = normaliseCode(id);
  const assessment = await getAssessment(code, token);
  if (!assessment) return bad("That assessment link is not valid.", 404);

  const listed = Object.values(assessment.answers)
    .flatMap((a) => a.evidence ?? [])
    .find((f) => f.path === path);
  if (!listed || !path.startsWith(evidencePrefix(code))) return bad("That file is not attached.", 404);

  const stored = await getFile(path);
  if (!stored) return bad("That file could not be found.", 410);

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
