"use client";

import { useEffect, useState } from "react";
import {
  DELIVERABLES,
  formatDate,
  formatSize,
  type DocumentRow,
  type DocumentVersion,
} from "@/lib/documents";
import { docSignedUrl } from "@/lib/docStorage";
import { Icon } from "../ui/Badges";
import { DocStatusBadge, FileBadge, VisibilityBadge } from "./DocBadges";
import { DocPreview } from "./DocPreview";

/** Panneau latéral : aperçu de la version choisie, informations, actions, historique des versions. */
export function DocPanel({
  doc,
  versions,
  me,
  nameOf,
  onClose,
  onEdit,
  onNewVersion,
  onDelete,
  onError,
}: {
  doc: DocumentRow;
  versions: DocumentVersion[];
  me: string;
  nameOf: (id: string | null | undefined) => string | undefined;
  onClose: () => void;
  onEdit: () => void;
  onNewVersion: () => void;
  onDelete: () => void;
  onError: (msg: string) => void;
}) {
  // Version affichée : la dernière par défaut
  const [shown, setShown] = useState<number>(doc.version);
  useEffect(() => setShown(doc.version), [doc.id, doc.version]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog][aria-modal=true]") && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const latest = { version: doc.version, file_path: doc.file_path, file_name: doc.file_name, file_type: doc.file_type, file_size: doc.file_size };
  const current = shown === doc.version ? latest : versions.find((v) => v.version === shown) ?? latest;
  const isOwner = doc.owner === me;
  const deliverable = DELIVERABLES.find((d) => d.key === doc.deliverable);

  async function download(path: string, name: string) {
    try {
      const url = await docSignedUrl(path, name);
      window.location.assign(url);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  }
  async function openTab(path: string) {
    const w = window.open("", "_blank");
    try {
      const url = await docSignedUrl(path);
      if (w) w.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      w?.close();
      onError(e instanceof Error ? e.message : String(e));
    }
  }

  const row = "grid grid-cols-[110px_minmax(0,1fr)] gap-2 py-1.5 text-[14px]";
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
      <div className="anim-fade absolute inset-0 bg-black/30" onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-label={doc.title}
        className="anim-fade relative flex h-full w-full max-w-[720px] flex-col bg-bg shadow-pop"
      >
        <header className="glass hairline-b flex items-center gap-3 px-4 py-3 sm:px-5">
          <FileBadge type={doc.file_type} name={doc.file_name} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-bold">{doc.title}</h2>
            <p className="truncate text-[12.5px] text-label3">
              {doc.category} · v{doc.version} · {doc.owner}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-plain px-2" aria-label="Close">
            <Icon name="close" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 scroll-thin sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <DocStatusBadge status={doc.status} />
            <VisibilityBadge visibility={doc.visibility} />
            {shown !== doc.version && (
              <span className="rounded-full bg-orange/15 px-2 py-0.5 text-[12px] font-semibold text-orange">
                Viewing version {shown} (latest is {doc.version})
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-blue" onClick={() => download(current.file_path, current.file_name)}>
              <Icon name="download" className="h-4 w-4" />
              Download
            </button>
            <button type="button" className="btn-tinted" onClick={() => openTab(current.file_path)}>
              <Icon name="external" className="h-4 w-4" />
              Open
            </button>
            <button type="button" className="btn-tinted" onClick={onNewVersion}>
              <Icon name="upload" className="h-4 w-4" />
              Upload new version
            </button>
            <button type="button" className="btn-tinted" onClick={onEdit}>
              <Icon name="edit" className="h-4 w-4" />
              Edit
            </button>
            {isOwner && (
              <button type="button" className="btn-danger" onClick={onDelete}>
                <Icon name="trash" className="h-4 w-4" />
                Delete
              </button>
            )}
          </div>

          <DocPreview key={current.file_path} path={current.file_path} type={current.file_type} name={current.file_name} />

          <section aria-label="Details" className="card px-4 py-2">
            <div className={row}>
              <span className="text-label3">File</span>
              <span className="truncate">{current.file_name} · {formatSize(current.file_size)}</span>
            </div>
            <div className={row}>
              <span className="text-label3">Owner</span>
              <span>{doc.owner}</span>
            </div>
            {deliverable && (
              <div className={row}>
                <span className="text-label3">Deliverable</span>
                <span>{deliverable.label}</span>
              </div>
            )}
            {doc.linked_phase && (
              <div className={row}>
                <span className="text-label3">Phase</span>
                <span>{doc.linked_phase === "Tests" ? "Tests" : `Phase ${doc.linked_phase}`}</span>
              </div>
            )}
            <div className={row}>
              <span className="text-label3">Updated</span>
              <span>
                {formatDate(doc.updated_at)}
                {nameOf(doc.updated_by) ? ` by ${nameOf(doc.updated_by)}` : ""}
              </span>
            </div>
            <div className={row}>
              <span className="text-label3">Created</span>
              <span>{formatDate(doc.created_at)}</span>
            </div>
            {doc.notes && (
              <div className={row}>
                <span className="text-label3">Notes</span>
                <span className="whitespace-pre-wrap">{doc.notes}</span>
              </div>
            )}
          </section>

          <section aria-label="Version history">
            <h3 className="section-title flex items-center gap-1.5 px-1">
              <Icon name="history" className="h-3.5 w-3.5" />
              Version history ({Math.max(versions.length, 1)})
            </h3>
            <ul className="card inset-list overflow-hidden">
              {(versions.length ? versions : [{ ...latest, id: "latest", uploaded_by_name: doc.owner, created_at: doc.created_at } as DocumentVersion]).map((v) => {
                const active = v.version === shown;
                return (
                  <li key={v.id} className={`relative flex items-center gap-3 px-4 py-2.5 ${active ? "bg-blue/5" : ""}`}>
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold ${
                        v.version === doc.version ? "bg-blue text-white" : "bg-fill/20 text-label2"
                      }`}
                    >
                      v{v.version}
                    </span>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setShown(v.version)} aria-pressed={active}>
                      <span className="block truncate text-[14px] font-medium">
                        {v.file_name}
                        {v.version === doc.version && <span className="ml-1.5 text-[12px] font-semibold text-blue">Latest</span>}
                      </span>
                      <span className="block text-[12.5px] text-label3">
                        {formatDate(v.created_at)} · {v.uploaded_by_name || nameOf(v.uploaded_by) || "Unknown"} · {formatSize(v.file_size)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn-plain min-h-0 px-2 py-1"
                      onClick={() => download(v.file_path, v.file_name)}
                      aria-label={`Download version ${v.version}`}
                    >
                      <Icon name="download" className="h-[18px] w-[18px]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </aside>
    </div>
  );
}
