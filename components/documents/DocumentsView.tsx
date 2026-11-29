"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import type { useDocuments } from "@/hooks/useDocuments";
import {
  DOC_CATEGORIES,
  DOC_STATUSES,
  DOC_STATUS_LABEL,
  formatSize,
  type DocCategory,
  type DocStatus,
  type DocumentRow,
} from "@/lib/documents";
import { MEMBERS, type MemberName } from "@/lib/types";
import type { AlertOptions } from "../ui/Alert";
import { Icon } from "../ui/Badges";
import { SegmentedControl } from "../ui/SegmentedControl";
import { useToast } from "../ui/Toast";
import { DocStatusBadge, FileBadge, VisibilityBadge } from "./DocBadges";
import { DocFormSheet, type DocFormMode } from "./DocFormSheet";
import { DocPanel } from "./DocPanel";

type Layout = "grid" | "list";
const LAYOUT_KEY = "sap-log.documents.layout";

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Tous les livrables du business case : envoi, versions, statut de revue, visibilité. */
export function DocumentsView({
  documents,
  me,
  nameOf,
  confirm,
  openDocId,
  onOpenDoc,
}: {
  documents: ReturnType<typeof useDocuments>;
  me: MemberName;
  nameOf: (id: string | null | undefined) => string | undefined;
  confirm: (o: AlertOptions) => Promise<boolean>;
  openDocId: string | null;
  onOpenDoc: (id: string | null) => void;
}) {
  const toast = useToast();
  const { docs, versionsOf, loading, error } = documents;
  const [layout, setLayout] = useState<Layout>("grid");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<DocCategory | "">("");
  const [owner, setOwner] = useState<MemberName | "">("");
  const [status, setStatus] = useState<DocStatus | "">("");
  const [form, setForm] = useState<DocFormMode | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const depth = useRef(0);

  useEffect(() => {
    try {
      const v = localStorage.getItem(LAYOUT_KEY);
      if (v === "grid" || v === "list") setLayout(v);
    } catch {}
  }, []);
  const changeLayout = (v: Layout) => {
    setLayout(v);
    try {
      localStorage.setItem(LAYOUT_KEY, v);
    } catch {}
  };

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return docs.filter((d) => {
      if (category && d.category !== category) return false;
      if (owner && d.owner !== owner) return false;
      if (status && d.status !== status) return false;
      if (!words.length) return true;
      const hay = [d.title, d.category, d.owner, d.file_name, d.notes, DOC_STATUS_LABEL[d.status], d.linked_phase ?? ""]
        .join("\n")
        .toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [docs, q, category, owner, status]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    docs.forEach((d) => m.set(d.category, (m.get(d.category) ?? 0) + 1));
    return m;
  }, [docs]);

  const open = openDocId ? docs.find((d) => d.id === openDocId) ?? null : null;
  const anyFilter = !!(q || category || owner || status);

  // ---------- Glisser-déposer un fichier n'importe où sur la vue ----------
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const onDragEnter = (e: DragEvent) => {
    if (!hasFiles(e) || form) return;
    e.preventDefault();
    depth.current++;
    setDragOver(true);
  };
  const onDragOver = (e: DragEvent) => {
    if (!hasFiles(e) || form) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = () => {
    depth.current = Math.max(0, depth.current - 1);
    if (!depth.current) setDragOver(false);
  };
  const onDrop = (e: DragEvent) => {
    if (!hasFiles(e) || form) return;
    e.preventDefault();
    depth.current = 0;
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setForm({ kind: "new", file });
  };

  async function remove(doc: DocumentRow) {
    const ok = await confirm({
      title: `Delete "${doc.title}"?`,
      message: `All ${doc.version} version${doc.version > 1 ? "s" : ""} and their files are deleted for the whole team. This cannot be undone.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await documents.remove(doc);
      onOpenDoc(null);
      toast("Document deleted");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error", 5000);
    }
  }

  const chip = (active: boolean) =>
    `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium transition ${
      active ? "bg-blue text-white" : "bg-card text-label2 hover:bg-card2"
    }`;

  return (
    <div
      className="relative mx-auto max-w-[1400px] pb-16"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {dragOver && (
        <div className="pointer-events-none fixed inset-3 z-30 flex items-center justify-center rounded-[20px] border-2 border-dashed border-blue bg-blue/10 backdrop-blur-[2px]">
          <p className="rounded-full bg-blue px-5 py-2.5 text-[15px] font-semibold text-white shadow-pop">Drop to upload a document</p>
        </div>
      )}

      {/* En-tête */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[22px] font-bold tracking-tight">Documents</h2>
          <p className="text-[13.5px] text-label3">
            {docs.length} document{docs.length === 1 ? "" : "s"} · drop a file anywhere to upload. Drafts in “Only me” are visible to you alone.
          </p>
        </div>
        <button type="button" className="btn-blue" onClick={() => setForm({ kind: "new" })}>
          <Icon name="upload" className="h-4 w-4" />
          Upload
        </button>
      </div>

      {/* Recherche, filtres, affichage */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">Search documents</span>
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-label3" />
          <input className="ios-input pl-8" type="search" placeholder="Search title, file, notes…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="ios-input w-auto" aria-label="Owner" value={owner} onChange={(e) => setOwner(e.target.value as MemberName | "")}>
          <option value="">All owners</option>
          {MEMBERS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select className="ios-input w-auto" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as DocStatus | "")}>
          <option value="">All statuses</option>
          {DOC_STATUSES.map((s) => (
            <option key={s} value={s}>
              {DOC_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <div className="w-[96px]">
          <SegmentedControl
            label="Layout"
            value={layout}
            onChange={changeLayout}
            segments={[
              { value: "grid", label: <Icon name="grid" className="mx-auto h-4 w-4" />, ariaLabel: "Grid" },
              { value: "list", label: <Icon name="list" className="mx-auto h-4 w-4" />, ariaLabel: "List" },
            ]}
          />
        </div>
      </div>

      <div className="scroll-thin -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by category">
        <button type="button" className={chip(!category)} aria-pressed={!category} onClick={() => setCategory("")}>
          All <span className="tabular-nums opacity-70">{docs.length}</span>
        </button>
        {DOC_CATEGORIES.map((c) => (
          <button key={c} type="button" className={chip(category === c)} aria-pressed={category === c} onClick={() => setCategory(category === c ? "" : c)}>
            {c}
            {counts.get(c) ? <span className="tabular-nums opacity-70">{counts.get(c)}</span> : null}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="card mb-3 p-3 text-[14px] text-red">
          Could not load the documents: {error}
          <button type="button" className="btn-plain ml-1 min-h-0 p-0 text-[14px]" onClick={documents.reload}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card h-[150px] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <Icon name="doc" className="h-10 w-10 text-label3" />
          <p className="text-[15px] text-label2">
            {anyFilter ? "No document matches these filters." : "No documents yet. Upload the first deliverable."}
          </p>
          {anyFilter ? (
            <button
              type="button"
              className="btn-tinted"
              onClick={() => {
                setQ("");
                setCategory("");
                setOwner("");
                setStatus("");
              }}
            >
              Clear filters
            </button>
          ) : (
            <button type="button" className="btn-blue" onClick={() => setForm({ kind: "new" })}>
              <Icon name="upload" className="h-4 w-4" />
              Upload
            </button>
          )}
        </div>
      ) : layout === "grid" ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
          {filtered.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => onOpenDoc(d.id)}
                className="card flex h-full w-full flex-col gap-3 p-4 text-left transition hover:shadow-pop focus-visible:shadow-pop"
              >
                <span className="flex items-start gap-3">
                  <FileBadge type={d.file_type} name={d.file_name} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{d.title}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-label3">{d.category}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-fill/15 px-1.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-label2">
                    v{d.version}
                  </span>
                </span>
                <span className="mt-auto flex flex-wrap items-center gap-1.5">
                  <DocStatusBadge status={d.status} />
                  <VisibilityBadge visibility={d.visibility} />
                </span>
                <span className="flex items-center gap-2 text-[12.5px] text-label3">
                  <span className="font-medium text-label2">{d.owner}</span>
                  <span>·</span>
                  <span>{shortDate(d.updated_at)}</span>
                  <span>·</span>
                  <span>{formatSize(d.file_size)}</span>
                  {d.linked_phase && <span className="ml-auto rounded-[6px] bg-blue/10 px-1.5 font-semibold text-blue">{d.linked_phase}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-[14px]">
            <thead className="hidden text-left text-[12.5px] text-label3 md:table-header-group">
              <tr className="hairline-b">
                <th className="px-4 py-2 font-medium">Document</th>
                <th className="px-2 py-2 font-medium">Category</th>
                <th className="px-2 py-2 font-medium">Owner</th>
                <th className="px-2 py-2 font-medium">Status</th>
                <th className="px-2 py-2 font-medium">Visibility</th>
                <th className="px-2 py-2 text-right font-medium">Version</th>
                <th className="px-4 py-2 text-right font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => (
                <tr
                  key={d.id}
                  tabIndex={0}
                  onClick={() => onOpenDoc(d.id)}
                  onKeyDown={(e) => e.key === "Enter" && onOpenDoc(d.id)}
                  className="hairline-b flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5 hover:bg-card2 md:table-row md:px-0 md:py-0"
                  aria-label={`${d.title}, ${d.category}, ${DOC_STATUS_LABEL[d.status]}`}
                >
                  <td className="w-full md:w-auto md:px-4 md:py-2.5">
                    <span className="flex items-center gap-3">
                      <FileBadge type={d.file_type} name={d.file_name} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{d.title}</span>
                        <span className="block truncate text-[12.5px] text-label3">{d.file_name}</span>
                      </span>
                    </span>
                  </td>
                  <td className="text-[13px] text-label2 md:px-2">{d.category}</td>
                  <td className="text-[13px] md:px-2">{d.owner}</td>
                  <td className="md:px-2">
                    <DocStatusBadge status={d.status} />
                  </td>
                  <td className="md:px-2">
                    <VisibilityBadge visibility={d.visibility} />
                  </td>
                  <td className="text-[13px] tabular-nums text-label2 md:px-2 md:text-right">v{d.version}</td>
                  <td className="text-[13px] text-label3 md:px-4 md:text-right">{shortDate(d.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <DocPanel
          doc={open}
          versions={versionsOf(open.id)}
          me={me}
          nameOf={nameOf}
          onClose={() => onOpenDoc(null)}
          onEdit={() => setForm({ kind: "edit", doc: open })}
          onNewVersion={() => setForm({ kind: "version", doc: open })}
          onDelete={() => remove(open)}
          onError={(m) => toast(m, "error", 5000)}
        />
      )}

      <DocFormSheet
        mode={form}
        me={me}
        onClose={() => setForm(null)}
        onUpload={async (file, meta) => {
          const d = await documents.upload(file, meta);
          setForm(null);
          toast(meta.visibility === "private" ? "Uploaded to your drafts (Only me)" : "Uploaded and shared with the team");
          onOpenDoc(d.id);
        }}
        onUploadVersion={async (doc, file) => {
          const d = await documents.uploadVersion(doc, file);
          setForm(null);
          toast(`Version ${d.version} uploaded`);
        }}
        onSave={async (doc, patch) => {
          await documents.updateMeta(doc.id, patch);
          setForm(null);
          toast("Saved");
        }}
      />
    </div>
  );
}

