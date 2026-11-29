"use client";

import { useMemo, useState, type ReactNode } from "react";
import { MD_ETAT_LABEL, mdTypeLabel, type MasterData } from "@/lib/masterData";
import { PLAN_STATUT_LABEL, comparePhases, type PlanStatut, type PlanTask } from "@/lib/planning";
import { MEMBERS, STATUT_LABEL, type Capture, type Step } from "@/lib/types";
import { ProcessChain } from "./ProcessChain";
import { DeliverablesCard } from "./DeliverablesCard";
import type { DocumentRow } from "@/lib/documents";

const STATUS_DOT: Record<PlanStatut, string> = { fait: "bg-green", encours: "bg-orange", afaire: "bg-gray" };
const STATUS_PILL: Record<PlanStatut, string> = {
  fait: "bg-green/15 text-green",
  encours: "bg-orange/15 text-orange",
  afaire: "bg-gray/20 text-label3",
};

/** « 01 · A · Company codes… » → « A » ; « 11 · J · Tests… » → « Tests » ; « 00 · Step 0 · … » → « 0 ». */
export function phaseShort(phase: string): string {
  const parts = phase.split(" · ");
  const p = (parts[1] ?? parts[0]).trim();
  if (p === "J" || /tests?/i.test(p)) return "Tests";
  if (/^step 0/i.test(p)) return "0";
  return p.length <= 4 ? p : p.slice(0, 4);
}

function pct(done: number, total: number) {
  return total ? Math.round((done / total) * 100) : 0;
}

function relTime(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function Card({ title, action, children, className = "" }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`card p-4 sm:p-5 ${className}`}>
      <header className="mb-3 flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function Bar({ value, className = "bg-green" }: { value: number; className?: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-fill/20" aria-hidden>
      <span className={`block h-full rounded-full transition-all ${className}`} style={{ width: `${value}%` }} />
    </span>
  );
}

function Kpi({ label, value, sub, bar }: { label: string; value: ReactNode; sub?: ReactNode; bar?: number }) {
  return (
    <div className="card flex flex-col gap-1 p-4">
      <p className="text-[12.5px] font-medium text-label3">{label}</p>
      <p className="text-[28px] font-bold leading-none tracking-tight tabular-nums">{value}</p>
      {bar !== undefined && (
        <div className="mt-1">
          <Bar value={bar} />
        </div>
      )}
      {sub && <p className="mt-0.5 text-[12.5px] text-label3">{sub}</p>}
    </div>
  );
}

interface Activity {
  key: string;
  at: string;
  who?: string;
  area: "Journal" | "Planning" | "Master data" | "Screenshot";
  text: string;
  detail?: string;
  onClick?: () => void;
}

/** Tableau de bord du projet : KPI, avancement, éléments ouverts, tests, chaîne, activité. */
export function OverviewView({
  steps,
  captures,
  tasks,
  md,
  nameOf,
  onOpenStep,
  onOpenView,
  docs,
  onOpenDoc,
}: {
  steps: Step[];
  captures: Capture[];
  tasks: PlanTask[];
  md: MasterData[];
  nameOf: (id: string | null | undefined) => string | undefined;
  onOpenStep: (id: string) => void;
  onOpenView: (v: "planning" | "master-data" | "gallery" | "journal" | "documents") => void;
  docs: DocumentRow[];
  onOpenDoc: (id: string) => void;
}) {
  const [openOwner, setOpenOwner] = useState<string>("");

  // ---------- KPI ----------
  const tDone = tasks.filter((t) => t.statut === "fait").length;
  const tProg = tasks.filter((t) => t.statut === "encours").length;
  const tTodo = tasks.length - tDone - tProg;
  const sDone = steps.filter((s) => s.statut === "fait").length;
  const mdCreated = md.filter((r) => r.etat === "cree").length;

  // ---------- Avancement par phase et par responsable ----------
  const phases = useMemo(() => {
    const names = Array.from(new Set(tasks.map((t) => t.phase))).sort(comparePhases);
    return names.map((name) => {
      const list = tasks.filter((t) => t.phase === name);
      const done = list.filter((t) => t.statut === "fait").length;
      const prog = list.filter((t) => t.statut === "encours").length;
      return { name, short: phaseShort(name), total: list.length, done, prog };
    });
  }, [tasks]);

  const owners = useMemo(
    () =>
      [...MEMBERS, ""].map((m) => {
        const list = tasks.filter((t) => t.resp === m);
        return { name: m || "Everyone / unassigned", total: list.length, done: list.filter((t) => t.statut === "fait").length };
      }).filter((o) => o.total),
    [tasks],
  );

  // ---------- Éléments ouverts et tests ----------
  const open = tasks.filter((t) => t.statut !== "fait" && (!openOwner || t.resp === openOwner));
  const tests = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const n = i + 1;
      const t = tasks.find((x) => new RegExp(`^T${n}\\b`).test(x.titre.trim()));
      return { n, task: t };
    });
  }, [tasks]);

  // ---------- Activité récente (dernières modifications connues) ----------
  const activity = useMemo<Activity[]>(() => {
    const stepById = new Map(steps.map((s) => [s.id, s]));
    const items: Activity[] = [
      ...steps.map((s) => ({
        key: `s-${s.id}`,
        at: s.updated_at,
        who: nameOf(s.updated_by),
        area: "Journal" as const,
        text: `${s.num ? s.num + " · " : ""}${s.titre || "Untitled"}`,
        detail: STATUT_LABEL[s.statut],
        onClick: () => onOpenStep(s.id),
      })),
      ...tasks.map((t) => ({
        key: `t-${t.id}`,
        at: t.updated_at,
        who: nameOf(t.updated_by),
        area: "Planning" as const,
        text: t.titre,
        detail: PLAN_STATUT_LABEL[t.statut],
        onClick: () => onOpenView("planning"),
      })),
      ...md.map((r) => ({
        key: `m-${r.id}`,
        at: r.updated_at,
        who: nameOf(r.updated_by),
        area: "Master data" as const,
        text: `${mdTypeLabel(r.type)} ${r.cle || r.nom}`,
        detail: MD_ETAT_LABEL[r.etat],
        onClick: () => onOpenView("master-data"),
      })),
      ...captures
        .filter((c) => c.created_at)
        .map((c) => {
          const s = stepById.get(c.step_id);
          return {
            key: `c-${c.id}`,
            at: c.created_at!,
            area: "Screenshot" as const,
            text: s ? `${s.num ? s.num + " · " : ""}${s.titre || "Untitled"}` : "Screenshot",
            detail: c.legende || undefined,
            onClick: s ? () => onOpenStep(s.id) : undefined,
          };
        }),
    ];
    return items
      .filter((i) => i.at)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 15);
  }, [steps, tasks, md, captures, nameOf, onOpenStep, onOpenView]);

  const AREA_STYLE: Record<Activity["area"], string> = {
    Journal: "bg-blue/10 text-blue",
    Planning: "bg-orange/15 text-orange",
    "Master data": "bg-green/15 text-green",
    Screenshot: "bg-gray/20 text-label3",
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 pb-16 sm:space-y-5">
      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Planning progress" value={`${pct(tDone, tasks.length)}%`} bar={pct(tDone, tasks.length)} sub={`${tasks.length} tasks`} />
        <Kpi
          label="Tasks"
          value={tDone}
          sub={
            <>
              <span className="text-green">{tDone} done</span> · <span className="text-orange">{tProg} in progress</span> · {tTodo} to do
            </>
          }
        />
        <Kpi label="Journal steps done" value={`${sDone}/${steps.length}`} bar={pct(sDone, steps.length)} />
        <Kpi label="Screenshots" value={captures.length} sub={`in ${new Set(captures.map((c) => c.step_id)).size} steps`} />
        <Kpi label="Master data created" value={`${mdCreated}/${md.length}`} bar={pct(mdCreated, md.length)} sub={`${md.length - mdCreated} planned`} />
        <Kpi label="Tests T1–T12 done" value={`${tests.filter((t) => t.task?.statut === "fait").length}/12`} bar={pct(tests.filter((t) => t.task?.statut === "fait").length, 12)} />
      </div>

      <DeliverablesCard docs={docs} onOpenDoc={onOpenDoc} onOpenDocuments={() => onOpenView("documents")} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 lg:grid-cols-2">
        <Card title="Progress by phase" action={<button type="button" className="btn-plain h-7 min-h-0 px-1 text-[13px]" onClick={() => onOpenView("planning")}>Planning</button>}>
          {phases.length === 0 ? (
            <p className="text-[13px] text-label3">No planning tasks yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {phases.map((p) => (
                <li key={p.name} className="grid grid-cols-[52px_minmax(0,1fr)_56px] items-center gap-3" title={p.name}>
                  <span className="truncate text-[13px] font-semibold">{p.short}</span>
                  <span className="flex h-2 overflow-hidden rounded-full bg-fill/20" aria-label={`${p.name}: ${p.done} of ${p.total} done`}>
                    <span className="h-full bg-green" style={{ width: `${(p.done / p.total) * 100}%` }} />
                    <span className="h-full bg-orange" style={{ width: `${(p.prog / p.total) * 100}%` }} />
                  </span>
                  <span className="text-right text-[12.5px] tabular-nums text-label3">
                    {p.done}/{p.total}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Progress by owner">
          {owners.length === 0 ? (
            <p className="text-[13px] text-label3">No planning tasks yet.</p>
          ) : (
            <ul className="space-y-3">
              {owners.map((o) => (
                <li key={o.name}>
                  <div className="mb-1 flex items-baseline justify-between text-[13px]">
                    <span className="font-medium">{o.name}</span>
                    <span className="tabular-nums text-label3">
                      {o.done}/{o.total} · {pct(o.done, o.total)}%
                    </span>
                  </div>
                  <Bar value={pct(o.done, o.total)} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 flex flex-wrap gap-3 text-[12px] text-label3">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-green" /> Done</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange" /> In progress</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-gray" /> To do</span>
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card
          title={`Open items (${open.length})`}
          action={
            <select
              aria-label="Filter open items by owner"
              value={openOwner}
              onChange={(e) => setOpenOwner(e.target.value)}
              className="h-8 rounded-[8px] bg-card2 px-2 text-[13px] outline-none focus:ring-2 focus:ring-blue/50"
            >
              <option value="">All owners</option>
              {MEMBERS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          }
        >
          {open.length === 0 ? (
            <p className="text-[13px] text-label3">Nothing open. 🎉</p>
          ) : (
            <ul className="inset-list -mx-4 max-h-[420px] overflow-y-auto scroll-thin sm:-mx-5">
              {open.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => onOpenView("planning")} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-fill/10 sm:px-5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[t.statut]}`} aria-label={PLAN_STATUT_LABEL[t.statut]} />
                    <span className="w-12 shrink-0 text-[12px] font-semibold text-label3">{phaseShort(t.phase)}</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px]">{t.titre}</span>
                    <span className="shrink-0 text-[12.5px] text-label3">{t.resp || "—"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Tests T1–T12">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {tests.map(({ n, task }) => {
              const st = task?.statut;
              return (
                <li
                  key={n}
                  title={task ? `${task.titre} · ${task.resp || "—"}` : "Not in the planning"}
                  className={`rounded-[10px] px-2.5 py-2 ${st ? STATUS_PILL[st] : "bg-fill/10 text-label3"}`}
                >
                  <p className="text-[14px] font-bold">T{n}</p>
                  <p className="truncate text-[11.5px]">{task ? PLAN_STATUT_LABEL[task.statut] : "—"}</p>
                  <p className="truncate text-[11.5px] opacity-80">{task?.resp || ""}</p>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Card title="Process chain · intercompany transfers">
          <ProcessChain />
        </Card>

        <Card title="Recent activity">
          {activity.length === 0 ? (
            <p className="text-[13px] text-label3">No activity yet.</p>
          ) : (
            <ol className="space-y-0.5">
              {activity.map((a) => (
                <li key={a.key}>
                  <button
                    type="button"
                    onClick={a.onClick}
                    disabled={!a.onClick}
                    className="flex w-full items-start gap-2.5 rounded-[8px] px-1.5 py-1.5 text-left hover:bg-fill/10 disabled:hover:bg-transparent"
                  >
                    <span className={`mt-0.5 w-[78px] shrink-0 rounded-[6px] px-1.5 py-0.5 text-center text-[11px] font-semibold ${AREA_STYLE[a.area]}`}>
                      {a.area}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px]">{a.text}</span>
                      <span className="block text-[12px] text-label3">
                        {a.detail ? `${a.detail} · ` : ""}
                        {a.who ?? "—"} · {relTime(a.at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-[11.5px] text-label3">Latest change of each step, task, master data and screenshot.</p>
        </Card>
      </div>
    </div>
  );
}
