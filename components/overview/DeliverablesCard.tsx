"use client";

import { deliverableStates, DOC_STATUS_STYLE, type DeliverableState, type DocumentRow } from "@/lib/documents";

const STATE: Record<DeliverableState, { label: string; dot: string; pill: string }> = {
  missing: { label: "Missing", dot: "bg-red", pill: "bg-red/10 text-red" },
  draft: { label: "Draft", ...DOC_STATUS_STYLE.draft },
  review: { label: "In review", ...DOC_STATUS_STYLE.review },
  final: { label: "Final", ...DOC_STATUS_STYLE.final },
};

/** Liste des livrables obligatoires avec leur état (Missing / Draft / In review / Final). */
export function DeliverablesCard({
  docs,
  onOpenDoc,
  onOpenDocuments,
}: {
  docs: DocumentRow[];
  onOpenDoc: (id: string) => void;
  onOpenDocuments: () => void;
}) {
  const items = deliverableStates(docs);
  const final = items.filter((i) => i.state === "final").length;
  return (
    <section aria-label="Deliverables" className="card p-4 sm:p-5">
      <header className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-semibold">
          Deliverables <span className="font-normal text-label3">· {final}/{items.length} final</span>
        </h2>
        <button type="button" className="btn-plain h-7 min-h-0 px-1 text-[13px]" onClick={onOpenDocuments}>
          Documents
        </button>
      </header>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-6 md:grid-cols-2">
        {items.map((i) => {
          const s = STATE[i.state];
          const body = (
            <>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${i.state === "final" ? "bg-green text-white" : "border-[1.5px] border-sep"}`} aria-hidden>
                {i.state === "final" && (
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={3.5}>
                    <path d="m5 12 5 5 9-10" />
                  </svg>
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px]" title={i.label}>
                {i.label}
              </span>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ${s.pill}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden />
                {s.label}
                {i.doc && i.doc.version > 1 && <span className="font-normal opacity-80">· v{i.doc.version}</span>}
              </span>
            </>
          );
          return (
            <li key={i.key} className="hairline-b last:shadow-none">
              {i.doc ? (
                <button type="button" onClick={() => onOpenDoc(i.doc!.id)} className="flex w-full items-center gap-3 py-2 text-left hover:opacity-80">
                  {body}
                </button>
              ) : (
                <button type="button" onClick={onOpenDocuments} className="flex w-full items-center gap-3 py-2 text-left hover:opacity-80" aria-label={`${i.label}: missing. Open Documents to upload it.`}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-label3">
        Linked through the “Deliverable” field of each document. Drafts set to “Only me” count only for their owner.
      </p>
    </section>
  );
}
