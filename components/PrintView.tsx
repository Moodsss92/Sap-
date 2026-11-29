"use client";

import { useMemo, useState } from "react";
import { usePrefetchSigned } from "@/hooks/useSignedUrl";
import { NO_BLOC } from "@/lib/blocs";
import { MEMBERS, STATUT_LABEL, type Block, type Capture, type Step } from "@/lib/types";
import { CaptureImage } from "./CaptureImage";
import { Icon } from "./ui/Badges";
import { SegmentedControl } from "./ui/SegmentedControl";

type Scope = "block" | "person";

/** Documentation prête à imprimer (PDF) : par bloc ou par personne, étapes et captures dans l'ordre. */
export function PrintView({
  steps,
  capturesByStep,
  blocks,
  me,
  onBack,
}: {
  steps: Step[];
  capturesByStep: Map<string, Capture[]>;
  blocks: Block[];
  me: string;
  onBack: () => void;
}) {
  const [scope, setScope] = useState<Scope>("block");
  const [block, setBlock] = useState("");
  const [person, setPerson] = useState(me);
  const [withShots, setWithShots] = useState(true);

  const list = useMemo(
    () =>
      steps.filter((s) =>
        scope === "person" ? s.resp === person : !block || (block === "none" ? !s.block_id : s.block_id === block),
      ),
    [steps, scope, block, person],
  );

  // Regroupement par bloc, dans l'ordre du journal
  const groups = useMemo(() => {
    const out: { label: string; steps: Step[] }[] = [];
    for (const s of list) {
      const label = s.bloc ? `Block ${s.bloc}` : NO_BLOC;
      const last = out[out.length - 1];
      if (last && last.label === label) last.steps.push(s);
      else out.push({ label, steps: [s] });
    }
    return out;
  }, [list]);

  const paths = withShots ? list.flatMap((s) => (capturesByStep.get(s.id) ?? []).map((c) => c.path)) : [];
  usePrefetchSigned(paths);
  const nShots = paths.length;

  const selectedBlock = blocks.find((b) => b.id === block);
  const title =
    scope === "person"
      ? `My space · ${person}`
      : selectedBlock
        ? `Block ${selectedBlock.num} · ${selectedBlock.name}`
        : block === "none"
          ? NO_BLOC
          : "All blocks";
  const select = "h-9 rounded-[8px] bg-card2 px-2.5 text-[14px] outline-none focus:ring-2 focus:ring-blue/50";

  return (
    <div className="mx-auto max-w-[900px] pb-16">
      {/* Barre d'outils (masquée à l'impression) */}
      <section className="no-print card mb-5 flex flex-wrap items-center gap-2 p-4" aria-label="Print options">
        <button type="button" onClick={onBack} className="btn-plain -ml-2 px-2">
          <Icon name="chevron-left" className="h-4 w-4" /> Back
        </button>
        <div className="w-[220px]">
          <SegmentedControl
            label="Print scope"
            size="sm"
            value={scope}
            onChange={setScope}
            segments={[
              { value: "block", label: "By block" },
              { value: "person", label: "By person" },
            ]}
          />
        </div>
        {scope === "block" ? (
          <select aria-label="Block" className={select} value={block} onChange={(e) => setBlock(e.target.value)}>
            <option value="">All blocks</option>
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                Block {b.num} · {b.name}
              </option>
            ))}
            {steps.some((s) => !s.block_id) && <option value="none">{NO_BLOC}</option>}
          </select>
        ) : (
          <select aria-label="Person" className={select} value={person} onChange={(e) => setPerson(e.target.value)}>
            {MEMBERS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1.5 text-[14px]">
          <input type="checkbox" checked={withShots} onChange={(e) => setWithShots(e.target.checked)} />
          Screenshots
        </label>
        <span className="flex-1" />
        <button type="button" onClick={() => window.print()} disabled={!list.length} className="btn-blue">
          <Icon name="doc" className="h-4 w-4" /> Print / Save as PDF
        </button>
        <p className="w-full text-[12.5px] text-label3">
          {list.length} step{list.length === 1 ? "" : "s"}
          {withShots ? ` · ${nShots} screenshot${nShots === 1 ? "" : "s"}` : ""} · In the print dialog choose “Save as PDF”. Let the
          screenshots finish loading first.
        </p>
      </section>

      {/* Document */}
      <article className="card p-6 sm:p-10 print:p-0">
        <header className="mb-8 border-b border-sep pb-4">
          <p className="text-[13px] font-medium text-label3">SAP S/4HANA · Philo Televisions · Team 2</p>
          <h1 className="mt-1 text-[28px] font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-[13px] text-label3">
            {list.length} step{list.length === 1 ? "" : "s"} · printed {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        </header>

        {list.length === 0 && <p className="text-[14px] text-label3">No steps for this selection.</p>}

        {groups.map((g, gi) => (
          <section key={g.label} className={gi > 0 ? "mt-10 print-break print:mt-0" : ""}>
            <h2 className="mb-4 text-[20px] font-bold text-blue">{g.label}</h2>
            {g.steps.map((s) => {
              const caps = withShots ? capturesByStep.get(s.id) ?? [] : [];
              return (
                <div key={s.id} className="mb-8">
                  <div className="print-step">
                    <h3 className="text-[17px] font-semibold">
                      {s.num ? `${s.num} · ` : ""}
                      {s.titre || "Untitled"}
                    </h3>
                    <p className="mt-0.5 text-[12.5px] text-label3">
                      {STATUT_LABEL[s.statut]}
                      {s.resp ? ` · ${s.resp}` : ""}
                    </p>
                    <dl className="mt-2 grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13.5px]">
                      {s.tcode && (
                        <>
                          <dt className="font-semibold">T-code</dt>
                          <dd className="font-mono">{s.tcode}</dd>
                        </>
                      )}
                      {s.chemin && (
                        <>
                          <dt className="font-semibold">Path</dt>
                          <dd className="font-mono text-[12.5px] text-blue">{s.chemin}</dd>
                        </>
                      )}
                      {s.action && (
                        <>
                          <dt className="font-semibold">What I did</dt>
                          <dd className="whitespace-pre-wrap">{s.action}</dd>
                        </>
                      )}
                      {s.valeurs && (
                        <>
                          <dt className="font-semibold">Values</dt>
                          <dd className="whitespace-pre-wrap font-mono text-[12.5px]">{s.valeurs}</dd>
                        </>
                      )}
                      {s.controle && (
                        <>
                          <dt className="font-semibold">Check</dt>
                          <dd className="whitespace-pre-wrap">{s.controle}</dd>
                        </>
                      )}
                      {s.remarque && (
                        <>
                          <dt className="font-semibold text-red">Issue</dt>
                          <dd className="whitespace-pre-wrap text-red">{s.remarque}</dd>
                        </>
                      )}
                    </dl>
                  </div>
                  {caps.map((c, i) => (
                    <figure key={c.id} className="print-shot mt-4">
                      <CaptureImage eager path={c.path} alt={c.legende || `Screenshot ${i + 1}`} className="mx-auto max-h-[900px] w-full rounded-[6px] border border-sep object-contain print:max-h-[22cm]" />
                      <figcaption className="mt-1 text-center text-[12px] italic text-label3">
                        Screenshot {i + 1}/{caps.length}
                        {c.legende ? ` · ${c.legende}` : ""}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              );
            })}
          </section>
        ))}
      </article>
    </div>
  );
}
