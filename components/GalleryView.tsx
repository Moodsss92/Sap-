"use client";

import { useMemo, useState } from "react";
import { usePrefetchSigned } from "@/hooks/useSignedUrl";
import { NO_BLOC } from "@/lib/blocs";
import { MEMBERS, type Block, type Capture, type Step } from "@/lib/types";
import { CaptureImage } from "./CaptureImage";
import { Lightbox } from "./Lightbox";
import { TcodeBadge } from "./ui/Badges";

/** Toutes les captures, filtrables par bloc, responsable et étape ; lightbox navigable. */
export function GalleryView({
  steps,
  captures,
  blocks,
  onOpenStep,
}: {
  steps: Step[];
  captures: Capture[];
  blocks: Block[];
  onOpenStep: (id: string) => void;
}) {
  const [block, setBlock] = useState("");
  const [owner, setOwner] = useState("");
  const [stepId, setStepId] = useState("");
  const [index, setIndex] = useState<number | null>(null);

  const stepById = useMemo(() => new Map(steps.map((s) => [s.id, s])), [steps]);
  const order = useMemo(() => new Map(steps.map((s, i) => [s.id, i])), [steps]);

  // Étapes proposées dans le filtre : celles qui ont des captures, dans l'ordre du journal
  const stepOptions = useMemo(
    () =>
      steps.filter(
        (s) =>
          captures.some((c) => c.step_id === s.id) &&
          (!block || (block === "none" ? !s.block_id : s.block_id === block)) &&
          (!owner || s.resp === owner),
      ),
    [steps, captures, block, owner],
  );

  const shown = useMemo(() => {
    return captures
      .filter((c) => {
        const s = stepById.get(c.step_id);
        if (!s) return false;
        if (block && (block === "none" ? !!s.block_id : s.block_id !== block)) return false;
        if (owner && s.resp !== owner) return false;
        if (stepId && s.id !== stepId) return false;
        return true;
      })
      .sort((a, b) => (order.get(a.step_id)! - order.get(b.step_id)!) || a.position - b.position);
  }, [captures, stepById, order, block, owner, stepId]);

  usePrefetchSigned(shown.slice(0, 60).map((c) => c.path));

  const describe = (c: Capture) => {
    const s = stepById.get(c.step_id);
    if (!s) return undefined;
    return [s.num && `${s.num} ·`, s.titre || "Untitled", s.tcode && `· ${s.tcode}`, s.bloc && `· Block ${s.bloc}`].filter(Boolean).join(" ");
  };

  const select = "h-9 min-w-0 rounded-[8px] bg-card2 px-2.5 text-[14px] outline-none focus:ring-2 focus:ring-blue/50";
  const hasLoose = steps.some((s) => !s.block_id);

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 pb-16">
      <section className="card flex flex-wrap items-center gap-2 p-4" aria-label="Gallery filters">
        <h1 className="mr-auto text-[18px] font-bold tracking-tight">
          Screenshots <span className="text-[14px] font-medium text-label3">{shown.length}</span>
        </h1>
        <select aria-label="Filter by block" className={select} value={block} onChange={(e) => { setBlock(e.target.value); setStepId(""); }}>
          <option value="">All blocks</option>
          {blocks.map((b) => (
            <option key={b.id} value={b.id}>
              Block {b.num} · {b.name}
            </option>
          ))}
          {hasLoose && <option value="none">{NO_BLOC}</option>}
        </select>
        <select aria-label="Filter by owner" className={select} value={owner} onChange={(e) => { setOwner(e.target.value); setStepId(""); }}>
          <option value="">All owners</option>
          {MEMBERS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select aria-label="Filter by step" className={`${select} max-w-full sm:max-w-[320px]`} value={stepId} onChange={(e) => setStepId(e.target.value)}>
          <option value="">All steps</option>
          {stepOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.num ? `${s.num} · ` : ""}
              {s.titre || "Untitled"}
            </option>
          ))}
        </select>
      </section>

      {shown.length === 0 ? (
        <div className="card px-6 py-12 text-center text-[14px] text-label3">No screenshot matches these filters.</div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {shown.map((c, i) => {
            const s = stepById.get(c.step_id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  className="card group block w-full overflow-hidden text-left transition hover:ring-2 hover:ring-blue/50"
                >
                  <span className="block aspect-[16/10] overflow-hidden bg-black/5">
                    <CaptureImage path={c.path} alt={c.legende || s?.titre || "Screenshot"} className="h-full w-full object-cover object-top transition group-hover:scale-[1.02]" />
                  </span>
                  <span className="block px-3 py-2">
                    <span className="flex items-center gap-1.5">
                      {s?.num && <span className="text-[12px] font-semibold tabular-nums text-label3">{s.num}</span>}
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{s?.titre || "Untitled"}</span>
                      {s?.tcode && <TcodeBadge tcode={s.tcode} />}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-label3">{c.legende || (s?.resp ? s.resp : "—")}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Lightbox
        captures={shown}
        index={index}
        onIndex={setIndex}
        onClose={() => setIndex(null)}
        describe={describe}
        onOpenStep={(id) => {
          setIndex(null);
          onOpenStep(id);
        }}
      />
    </div>
  );
}
