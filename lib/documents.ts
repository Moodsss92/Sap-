import { MEMBERS, type MemberName } from "./types";

export const DOC_CATEGORIES = [
  "Blueprint",
  "Configuration document",
  "User manual",
  "Test scripts / test log",
  "Presentation",
  "Master data",
  "Meeting notes",
  "Other",
] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];

export const DOC_STATUSES = ["draft", "review", "final"] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];
export const DOC_STATUS_LABEL: Record<DocStatus, string> = { draft: "Draft", review: "In review", final: "Final" };
export const DOC_STATUS_STYLE: Record<DocStatus, { dot: string; pill: string }> = {
  draft: { dot: "bg-gray", pill: "bg-gray/20 text-label3" },
  review: { dot: "bg-orange", pill: "bg-orange/15 text-orange" },
  final: { dot: "bg-green", pill: "bg-green/15 text-green" },
};

export type DocVisibility = "private" | "team";
export const DOC_VISIBILITY_LABEL: Record<DocVisibility, string> = { private: "Only me", team: "Team" };

export const DOC_PHASES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "Tests"] as const;
export type DocPhase = (typeof DOC_PHASES)[number];

export const DELIVERABLES = [
  { key: "blueprint", label: "Blueprint", category: "Blueprint" },
  { key: "config-doc", label: "Configuration document", category: "Configuration document" },
  { key: "manual-intercompany", label: "User manual · Intercompany Antwerp → Breda", category: "User manual" },
  { key: "manual-q2c", label: "User manual · Quote to Cash Breda", category: "User manual" },
  { key: "manual-e2e", label: "User manual · End-to-end flow", category: "User manual" },
  { key: "test-log", label: "Test log", category: "Test scripts / test log" },
  { key: "final-presentation", label: "Final presentation", category: "Presentation" },
] as const satisfies readonly { key: string; label: string; category: DocCategory }[];
export type DeliverableKey = (typeof DELIVERABLES)[number]["key"];

export interface DocumentRow {
  id: string;
  title: string;
  category: DocCategory;
  owner: MemberName;
  status: DocStatus;
  visibility: DocVisibility;
  version: number;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  notes: string;
  linked_phase: DocPhase | null;
  deliverable: DeliverableKey | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version: number;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string | null;
  uploaded_by_name: string;
  created_at: string;
}

export type DocumentMeta = Pick<
  DocumentRow,
  "title" | "category" | "owner" | "status" | "visibility" | "notes" | "linked_phase" | "deliverable"
>;

// ---------- Fichiers acceptés ----------
export const MAX_DOC_SIZE = 50 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};
export const DOC_ACCEPT = ".pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg";

export function extOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

/** Type MIME fiable (d'après l'extension : certains navigateurs n'en donnent pas pour les .docx). */
export function docMime(file: File): string | null {
  return MIME_BY_EXT[extOf(file.name)] ?? null;
}

/** Message d'erreur si le fichier n'est pas accepté, sinon null. */
export function validateDocFile(file: File): string | null {
  if (!docMime(file)) return `"${file.name}": only PDF, DOCX, XLSX, PPTX, PNG and JPG files are accepted.`;
  if (file.size > MAX_DOC_SIZE) return `"${file.name}" is ${formatSize(file.size)}; the limit is 50 MB.`;
  if (file.size === 0) return `"${file.name}" is empty.`;
  return null;
}

export type FileKind = "pdf" | "docx" | "xlsx" | "pptx" | "image" | "other";
export function fileKind(type: string, name = ""): FileKind {
  const e = extOf(name);
  if (type === "application/pdf" || e === "pdf") return "pdf";
  if (type.startsWith("image/")) return "image";
  if (type.includes("wordprocessingml") || e === "docx") return "docx";
  if (type.includes("spreadsheetml") || e === "xlsx") return "xlsx";
  if (type.includes("presentationml") || e === "pptx") return "pptx";
  return "other";
}
export const FILE_KIND_STYLE: Record<FileKind, { label: string; cls: string }> = {
  pdf: { label: "PDF", cls: "bg-red/15 text-red" },
  docx: { label: "DOCX", cls: "bg-blue/15 text-blue" },
  xlsx: { label: "XLSX", cls: "bg-green/15 text-green" },
  pptx: { label: "PPTX", cls: "bg-orange/15 text-orange" },
  image: { label: "IMG", cls: "bg-fill/20 text-label2" },
  other: { label: "FILE", cls: "bg-gray/20 text-label3" },
};
export function canPreview(type: string, name = ""): boolean {
  const k = fileKind(type, name);
  return k === "pdf" || k === "image";
}

export function formatSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Titre proposé à partir du nom de fichier. */
export function titleFromFile(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Livrable suggéré à partir de la catégorie et du titre. */
export function guessDeliverable(category: DocCategory, title: string): DeliverableKey | null {
  const t = title.toLowerCase();
  switch (category) {
    case "Blueprint":
      return "blueprint";
    case "Configuration document":
      return "config-doc";
    case "Test scripts / test log":
      return /log/.test(t) ? "test-log" : null;
    case "Presentation":
      return /final/.test(t) ? "final-presentation" : null;
    case "User manual":
      if (/intercompany|antwerp/.test(t)) return "manual-intercompany";
      if (/quote|q2c|cash/.test(t)) return "manual-q2c";
      if (/end.?to.?end|e2e/.test(t)) return "manual-e2e";
      return null;
    default:
      return null;
  }
}

export type DeliverableState = "missing" | DocStatus;
const RANK: Record<DeliverableState, number> = { missing: 0, draft: 1, review: 2, final: 3 };

/** État de chaque livrable : le meilleur statut parmi les documents rattachés (visibles). */
export function deliverableStates(docs: DocumentRow[]) {
  return DELIVERABLES.map((d) => {
    const list = docs.filter((x) => x.deliverable === d.key);
    const best = list.reduce<DocumentRow | null>((a, b) => (!a || RANK[b.status] > RANK[a.status] ? b : a), null);
    return { ...d, state: (best?.status ?? "missing") as DeliverableState, doc: best, count: list.length };
  });
}

export function isMember(name: string | undefined): name is MemberName {
  return !!name && (MEMBERS as readonly string[]).includes(name);
}
