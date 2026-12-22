import { MAX_EVIDENCE_FILES, type EvidenceFile } from "./answers";

/**
 * What may be attached to an answer as proof, and where it is kept.
 *
 * Files go in the same storage as logos and reports (see files.ts), under
 * evidence/<assessment id>/. Nothing here is public: the respondent downloads
 * through their own link and an admin through the dashboard, and in both cases
 * the path has to be one the answers actually list.
 */

export const EVIDENCE_LIMIT = 4 * 1024 * 1024;

export const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

export const EVIDENCE_ACCEPT = Object.values(EVIDENCE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

export const evidencePrefix = (assessmentId: string) => `evidence/${assessmentId}/`;

/** A name that is safe in a path and in a download header, keeping the extension. */
export function evidenceName(original: string, ext: string): string {
  const stem = original
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${stem || "evidence"}.${ext}`;
}

/** Keeps only the files that belong to this assessment. */
export function ownFiles(files: EvidenceFile[] | undefined, assessmentId: string): EvidenceFile[] {
  return (files ?? []).filter((f) => f.path.startsWith(evidencePrefix(assessmentId))).slice(0, MAX_EVIDENCE_FILES);
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
