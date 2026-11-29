"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  DELIVERABLES,
  DOC_ACCEPT,
  DOC_CATEGORIES,
  DOC_PHASES,
  DOC_STATUSES,
  DOC_STATUS_LABEL,
  formatSize,
  guessDeliverable,
  titleFromFile,
  validateDocFile,
  type DeliverableKey,
  type DocCategory,
  type DocPhase,
  type DocStatus,
  type DocVisibility,
  type DocumentMeta,
  type DocumentRow,
} from "@/lib/documents";
import { MEMBERS, type MemberName } from "@/lib/types";
import { BottomSheet } from "../ui/BottomSheet";
import { Icon } from "../ui/Badges";
import { SegmentedControl } from "../ui/SegmentedControl";
import { FileBadge } from "./DocBadges";

export type DocFormMode =
  | { kind: "new"; file?: File }
  | { kind: "version"; doc: DocumentRow; file?: File }
  | { kind: "edit"; doc: DocumentRow };

/** Envoyer un document, une nouvelle version, ou modifier les informations. */
export function DocFormSheet({
  mode,
  me,
  onClose,
  onUpload,
  onUploadVersion,
  onSave,
}: {
  mode: DocFormMode | null;
  me: MemberName;
  onClose: () => void;
  onUpload: (file: File, meta: DocumentMeta) => Promise<void>;
  onUploadVersion: (doc: DocumentRow, file: File) => Promise<void>;
  onSave: (doc: DocumentRow, patch: Partial<DocumentMeta>) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [category, setCategory] = useState<DocCategory>("Other");
  const [status, setStatus] = useState<DocStatus>("draft");
  const [visibility, setVisibility] = useState<DocVisibility>("private");
  const [notes, setNotes] = useState("");
  const [phase, setPhase] = useState<DocPhase | "">("");
  const [deliverable, setDeliverable] = useState<DeliverableKey | "">("");
  const [deliverableTouched, setDeliverableTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const doc = mode && mode.kind !== "new" ? mode.doc : null;
  const isOwner = !doc || doc.owner === me;

  useEffect(() => {
    if (!mode) return;
    setError(null);
    setBusy(false);
    setFileError(null);
    setFile(null);
    setTitleTouched(false);
    setDeliverableTouched(false);
    if (mode.kind === "new") {
      setTitle("");
      setCategory("Other");
      setStatus("draft");
      setVisibility("private");
      setNotes("");
      setPhase("");
      setDeliverable("");
    } else {
      const d = mode.doc;
      setTitle(d.title);
      setCategory(d.category);
      setStatus(d.status);
      setVisibility(d.visibility);
      setNotes(d.notes);
      setPhase(d.linked_phase ?? "");
      setDeliverable(d.deliverable ?? "");
      setTitleTouched(true);
      setDeliverableTouched(true);
    }
    if (mode.kind !== "edit" && mode.file) pick(mode.file, mode.kind === "new");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Livrable suggéré tant que l'utilisateur ne l'a pas choisi lui-même
  useEffect(() => {
    if (mode?.kind !== "new" || deliverableTouched) return;
    setDeliverable(guessDeliverable(category, title) ?? "");
  }, [mode, category, title, deliverableTouched]);

  function pick(f: File | undefined | null, autoTitle = mode?.kind === "new" && !titleTouched) {
    if (!f) return;
    const err = validateDocFile(f);
    setFileError(err);
    setFile(err ? null : f);
    if (!err && autoTitle) setTitle(titleFromFile(f.name));
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files?.[0]);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!mode) return;
    setError(null);
    const meta: DocumentMeta = {
      title: title.trim(),
      category,
      owner: doc?.owner ?? me,
      status,
      visibility,
      notes: notes.trim(),
      linked_phase: phase || null,
      deliverable: deliverable || null,
    };
    if (mode.kind !== "version" && !meta.title) return setError("Give the document a title.");
    if (mode.kind !== "edit" && !file) return setError("Choose a file.");
    setBusy(true);
    try {
      if (mode.kind === "new") await onUpload(file!, meta);
      else if (mode.kind === "version") await onUploadVersion(mode.doc, file!);
      else {
        const patch: Partial<DocumentMeta> = { ...meta };
        if (!isOwner) delete patch.visibility;
        delete patch.owner;
        await onSave(mode.doc, patch);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  const heading = mode?.kind === "version" ? "Upload new version" : mode?.kind === "edit" ? "Edit document" : "Upload document";
  const input = "ios-input mt-1";
  const label = "block text-[13px] font-medium text-label3";

  return (
    <BottomSheet open={!!mode} title={heading} onClose={busy ? undefined : onClose} dismissible={!busy} wide>
      <form onSubmit={submit} className="px-5 pt-3" noValidate>
        <h2 className="text-center text-[20px] font-bold">{heading}</h2>
        {mode?.kind === "version" && (
          <p className="mt-1 text-center text-[13.5px] text-label3">
            {mode.doc.title} · version {mode.doc.version + 1}. Older versions stay in the history.
          </p>
        )}

        <div className="mt-4 space-y-3">
          {mode?.kind !== "edit" && (
            <div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), inputRef.current?.click())}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={onDrop}
                className={`flex min-h-[96px] cursor-pointer items-center gap-3 rounded-[12px] border-2 border-dashed px-4 py-3 transition ${
                  over ? "border-blue bg-blue/10" : "border-sep bg-card2/60 hover:bg-card2"
                }`}
                aria-label="Choose a file or drop it here"
              >
                {file ? (
                  <>
                    <FileBadge type={file.type} name={file.name} size="lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{file.name}</span>
                      <span className="text-[13px] text-label3">{formatSize(file.size)} · click to change</span>
                    </span>
                  </>
                ) : (
                  <>
                    <Icon name="upload" className="h-7 w-7 shrink-0 text-blue" />
                    <span className="text-[14px] text-label2">
                      <span className="font-semibold text-blue">Choose a file</span> or drop it here
                      <span className="block text-[12.5px] text-label3">PDF, DOCX, XLSX, PPTX, PNG, JPG · max 50 MB</span>
                    </span>
                  </>
                )}
              </div>
              <input
                ref={inputRef}
                type="file"
                accept={DOC_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {fileError && <p role="alert" className="mt-1.5 text-[13px] text-red">{fileError}</p>}
            </div>
          )}

          {mode?.kind !== "version" && (
            <>
              <label className={label}>
                Title
                <input
                  className={input}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleTouched(true);
                  }}
                  placeholder="e.g. Blueprint Philo Televisions"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={label}>
                  Category
                  <select className={input} value={category} onChange={(e) => setCategory(e.target.value as DocCategory)}>
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className={label}>
                  Deliverable (Overview checklist)
                  <select
                    className={input}
                    value={deliverable}
                    onChange={(e) => {
                      setDeliverable(e.target.value as DeliverableKey | "");
                      setDeliverableTouched(true);
                    }}
                  >
                    <option value="">None</option>
                    {DELIVERABLES.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <p className={label}>Status</p>
                <div className="mt-1">
                  <SegmentedControl
                    label="Status"
                    value={status}
                    onChange={setStatus}
                    segments={DOC_STATUSES.map((s) => ({ value: s, label: DOC_STATUS_LABEL[s] }))}
                  />
                </div>
              </div>
              <div>
                <p className={label}>Visibility</p>
                <div className="mt-1">
                  <SegmentedControl
                    label="Visibility"
                    value={visibility}
                    onChange={(v) => isOwner && setVisibility(v)}
                    segments={[
                      { value: "private", label: "Only me" },
                      { value: "team", label: "Team" },
                    ]}
                  />
                </div>
                <p className="mt-1 text-[12.5px] text-label3">
                  {!isOwner
                    ? `Only ${doc?.owner} can change the visibility.`
                    : visibility === "private"
                      ? `Draft space: only you (${me}) can see it. Switch to Team when it is ready.`
                      : "Everyone in the team can see it and upload new versions."}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr]">
                <label className={label}>
                  Planning phase
                  <select className={input} value={phase} onChange={(e) => setPhase(e.target.value as DocPhase | "")}>
                    <option value="">None</option>
                    {DOC_PHASES.map((p) => (
                      <option key={p} value={p}>
                        {p === "Tests" ? "Tests" : `Phase ${p}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={label}>
                  Notes
                  <textarea className={`${input} resize-y`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
                </label>
              </div>
            </>
          )}
        </div>

        {error && <p role="alert" className="mt-3 text-[13.5px] text-red">{error}</p>}

        <div className="mt-5 flex gap-2">
          <span className="flex-1" />
          <button type="button" className="btn-plain" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-blue" disabled={busy || (mode?.kind !== "edit" && !file)}>
            {busy ? "Saving…" : mode?.kind === "edit" ? "Save" : "Upload"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
