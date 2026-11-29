import { DOC_STATUS_LABEL, DOC_STATUS_STYLE, FILE_KIND_STYLE, fileKind, type DocStatus, type DocVisibility } from "@/lib/documents";
import { Icon } from "../ui/Badges";

export function DocStatusBadge({ status }: { status: DocStatus }) {
  const s = DOC_STATUS_STYLE[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ${s.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden />
      {DOC_STATUS_LABEL[status]}
    </span>
  );
}

export function FileBadge({ type, name, size = "md" }: { type: string; name?: string; size?: "md" | "lg" }) {
  const k = FILE_KIND_STYLE[fileKind(type, name)];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[8px] font-bold tracking-wide ${k.cls} ${
        size === "lg" ? "h-12 w-12 text-[12px]" : "h-9 w-9 text-[10px]"
      }`}
      aria-label={`${k.label} file`}
    >
      {k.label}
    </span>
  );
}

export function VisibilityBadge({ visibility }: { visibility: DocVisibility }) {
  return visibility === "private" ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-fill/15 px-2 py-0.5 text-[12px] font-medium text-label2" title="Visible only to the owner">
      <Icon name="lock" className="h-3 w-3" />
      Only me
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue/10 px-2 py-0.5 text-[12px] font-medium text-blue" title="Visible to the whole team">
      <Icon name="users" className="h-3 w-3" />
      Team
    </span>
  );
}
