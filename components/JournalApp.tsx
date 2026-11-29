"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useJournal } from "@/hooks/useJournal";
import { useMembers } from "@/hooks/useMembers";
import { useSession } from "@/hooks/useSession";
import { usePrefetchSigned } from "@/hooks/useSignedUrl";
import { copyToClipboard, journalToText, stepToText } from "@/lib/exportText";
import { imagesFromDataTransfer } from "@/lib/images";
import { nextGlobalNum, nextNumInBlock } from "@/lib/numbering";
import { copyFiles, uploadCaptures } from "@/lib/storage";
import { EMPTY_FIELDS, STATUT_LABEL, blockLabel, type Block, type DraftCapture, type MemberName, type Statut, type Step, type StepFields } from "@/lib/types";
import { ExportSheet, type ExportKind } from "./ExportSheet";
import { HelpBanner } from "./HelpBanner";
import { NewFromCaptureButton } from "./NewFromCaptureButton";
import { PersonTabs, type Tab } from "./PersonTabs";
import { StepDetail } from "./StepDetail";
import { StepForm, type FormInit, type StepFormHandle } from "./StepForm";
import { StepList, type ListFilters } from "./StepList";
import { WhoAreYouSheet } from "./WhoAreYouSheet";
import { MasterDataView } from "./masterdata/MasterDataView";
import { MdModal, type MdModalState } from "./masterdata/MdModal";
import { PlanningView } from "./planning/PlanningView";
import { OverviewView } from "./overview/OverviewView";
import { GalleryView } from "./GalleryView";
import { PrintView } from "./PrintView";
import { DocumentsView } from "./documents/DocumentsView";
import { useDocuments } from "@/hooks/useDocuments";
import { SegmentedControl } from "./ui/SegmentedControl";
import { useMasterData } from "@/hooks/useMasterData";
import { usePlanTasks } from "@/hooks/usePlanTasks";
import { mdTypeLabel, type MasterData, type MasterDataFields } from "@/lib/masterData";
import { BlockNameSheet } from "./BlockNameSheet";
import { Alert, type AlertOptions } from "./ui/Alert";
import { Icon } from "./ui/Badges";
import { useToast } from "./ui/Toast";

type Progress = { done: number; total: number } | null;

type View = "overview" | "journal" | "planning" | "master-data" | "documents" | "gallery" | "print";
const VIEWS: { value: View; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "journal", label: "Journal" },
  { value: "planning", label: "Planning" },
  { value: "master-data", label: "Master data" },
  { value: "documents", label: "Documents" },
  { value: "gallery", label: "Gallery" },
];
const ALL_VIEWS: View[] = ["overview", "journal", "planning", "master-data", "documents", "gallery", "print"];
/** Vue depuis l'URL (?view=…) ; sans paramètre : Overview. */
function viewFromUrl(): View {
  const v = new URLSearchParams(window.location.search).get("view") as View | null;
  return v && ALL_VIEWS.includes(v) ? v : "overview";
}

function matchesQuery(s: Step, q: string): boolean {
  if (!q) return true;
  const hay = [s.num, s.bloc, s.titre, s.tcode, s.chemin, s.action, s.valeurs, s.controle, s.remarque, s.resp, STATUT_LABEL[s.statut]]
    .join("\n")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

function stepFields(s: Step): StepFields {
  const { block_id, plan_task_id, num, bloc, titre, tcode, chemin, action, valeurs, controle, remarque, resp, statut } = s;
  return { block_id, plan_task_id: plan_task_id ?? null, num, bloc, titre, tcode, chemin, action, valeurs, controle, remarque, resp, statut };
}

export function JournalApp() {
  const toast = useToast();
  const { user, loading: sessionLoading, error: sessionError } = useSession();
  const { me, loaded: membersLoaded, chooseName, nameOf } = useMembers(user?.id);
  const journal = useJournal(!!me);
  const md = useMasterData(!!me);
  const plan = usePlanTasks(!!me);
  const documents = useDocuments(!!me, me?.name);
  const [openDocId, setOpenDocId] = useState<string | null>(null);

  // ---------- Vue active : Journal | Planning | Master data (reflétée dans l'URL ?view=) ----------
  const [view, setViewState] = useState<View>("overview");
  useEffect(() => {
    const read = () => setViewState(viewFromUrl());
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const [mdModal, setMdModal] = useState<MdModalState | null>(null);
  const { steps, capturesByStep } = journal;

  // ---------- État de l'interface ----------
  const [tab, setTab] = useState<Tab>("all");
  const tabInit = useRef(false);
  const [filters, setFilters] = useState<ListFilters>({ q: "", statut: "" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormInit | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const formRef = useRef<StepFormHandle>(null);
  // Bloc sur lequel on travaille : présélectionné pour les nouvelles étapes
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  // Mode « Reorder » (Whole log uniquement) : flèches ↑ ↓ sur chaque étape
  const [reorder, setReorder] = useState(false);
  const [blockSheet, setBlockSheet] = useState<
    { mode: "create"; resolve?: (b: Block | null) => void } | { mode: "rename"; block: Block } | null
  >(null);
  const [newUpload, setNewUpload] = useState<Progress>(null);
  const [detailUpload, setDetailUpload] = useState<Progress>(null);
  const [whoOpen, setWhoOpen] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [alert, setAlert] = useState<(AlertOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  // Par défaut, l'utilisateur arrive sur son propre espace
  useEffect(() => {
    if (me && !tabInit.current) {
      tabInit.current = true;
      setTab(me.name);
    }
  }, [me]);

  // Hauteur du header sticky (pour les éléments collés en dessous)
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty("--header-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, [me]);

  const confirm = useCallback(
    (opts: AlertOptions) => new Promise<boolean>((resolve) => setAlert({ ...opts, resolve })),
    [],
  );
  const closeAlert = (ok: boolean) => {
    alert?.resolve(ok);
    setAlert(null);
  };

  // ---------- Données filtrées ----------
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const s of steps) c[s.resp] = (c[s.resp] ?? 0) + 1;
    return c;
  }, [steps]);

  const visible = useMemo(
    () =>
      steps.filter(
        (s) =>
          (tab === "all" || s.resp === tab) &&
          (!filters.statut || s.statut === filters.statut) &&
          matchesQuery(s, filters.q.trim()),
      ),
    [steps, tab, filters],
  );

  const selected = steps.find((s) => s.id === selectedId) ?? null;
  const selectedCaptures = useMemo(() => (selected ? capturesByStep.get(selected.id) ?? [] : []), [selected, capturesByStep]);
  usePrefetchSigned(selectedCaptures.map((c) => c.path));
  const visibleIndex = selected ? visible.findIndex((s) => s.id === selected.id) : -1;

  // ---------- Navigation protégée (modifications non enregistrées) ----------
  const leaveForm = useCallback(async (): Promise<boolean> => {
    if (!form) return true;
    if (dirty) {
      const ok = await confirm({
        title: "Leave without saving?",
        message: "Your changes and any screenshots you added will be lost.",
        confirmLabel: "Leave",
        destructive: true,
      });
      if (!ok) return false;
    }
    await formRef.current?.discard();
    setForm(null);
    setDirty(false);
    return true;
  }, [form, dirty, confirm]);

  const select = useCallback(
    async (id: string | null) => {
      if (!(await leaveForm())) return;
      setSelectedId(id);
      const blockId = steps.find((st) => st.id === id)?.block_id;
      if (blockId) setActiveBlockId(blockId);
    },
    [leaveForm, steps],
  );

  // ---------- Blocs ----------
  const blocks = journal.blocks;
  /** Bloc par défaut d'une nouvelle étape : le bloc actif, sinon le dernier créé. */
  const defaultBlockId = useCallback(
    (): string | null =>
      (activeBlockId && blocks.some((b) => b.id === activeBlockId) ? activeBlockId : blocks[blocks.length - 1]?.id) ?? null,
    [activeBlockId, blocks],
  );

  /** Ouvre la feuille « New block » ; renvoie le bloc créé, ou null si annulé. */
  const askNewBlock = useCallback(
    () => new Promise<Block | null>((resolve) => setBlockSheet({ mode: "create", resolve })),
    [],
  );

  // ---------- Réorganisation (Whole log) ----------
  const canReorder = tab === "all" && !filters.q && !filters.statut;

  /**
   * Ordre actuel : un groupe par bloc (dans l'ordre), puis les étapes sans bloc.
   * Les numéros sont recalculés par groupe : 1.1, 1.2… dans un bloc, 1, 2… sans bloc.
   */
  type Group = { key: string; block: Block | null; ids: string[] };
  const groupOrder = (): Group[] => {
    const known = new Set(blocks.map((b) => b.id));
    const groups: Group[] = blocks.map((b) => ({
      key: b.id,
      block: b,
      ids: steps.filter((st) => st.block_id === b.id).map((st) => st.id),
    }));
    const loose = steps.filter((st) => !st.block_id || !known.has(st.block_id)).map((st) => st.id);
    if (loose.length) groups.push({ key: "none", block: null, ids: loose });
    return groups;
  };

  const locate = (groups: Group[], stepId: string) => {
    const gi = groups.findIndex((g) => g.ids.includes(stepId));
    return { gi, i: gi < 0 ? -1 : groups[gi].ids.indexOf(stepId) };
  };

  /** Place une étape à `index` dans le groupe `targetKey` (index compté avant retrait). */
  const placeStep = async (stepId: string, targetKey: string, index: number) => {
    const groups = groupOrder();
    const { gi, i } = locate(groups, stepId);
    const ti = groups.findIndex((g) => g.key === targetKey);
    if (gi < 0 || ti < 0) return;
    let at = Math.max(0, Math.min(index, groups[ti].ids.length));
    if (gi === ti && i < at) at -= 1; // l'étape quitte sa place avant d'être réinsérée
    if (gi === ti && at === i) return; // pas de changement
    groups[gi].ids.splice(i, 1);
    groups[ti].ids.splice(at, 0, stepId);

    const layout = Array.from(new Set([gi, ti])).flatMap((k) =>
      groups[k].ids.map((id, idx) => ({
        id,
        block_id: groups[k].block?.id ?? null,
        num: groups[k].block ? `${groups[k].block!.num}.${idx + 1}` : String(idx + 1),
        bloc: groups[k].block ? blockLabel(groups[k].block!) : "",
      })),
    );
    try {
      await journal.applyLayout(layout);
      const now = layout.find((l) => l.id === stepId);
      const where = groups[ti].block ? `Block ${groups[ti].block!.num} · ` : gi !== ti ? "Not in a block · " : "";
      if (now) toast(`Moved to ${gi !== ti ? where : ""}${now.num}`, "success", 1800);
    } catch (e) {
      toast(e instanceof Error ? `Could not move: ${e.message}` : "Could not move.", "error", 6000);
    }
  };

  /** ↑ / ↓ : la voisine du même groupe, ou bascule dans le groupe précédent / suivant. */
  const neighbourTarget = (stepId: string, dir: -1 | 1): { key: string; index: number } | null => {
    const groups = groupOrder();
    const { gi, i } = locate(groups, stepId);
    if (gi < 0) return null;
    const j = i + dir;
    if (j >= 0 && j < groups[gi].ids.length) return { key: groups[gi].key, index: dir < 0 ? j : j + 1 };
    const ng = gi + dir;
    if (ng < 0 || ng >= groups.length) return null;
    return { key: groups[ng].key, index: dir < 0 ? groups[ng].ids.length : 0 };
  };

  const canMove = (step: Step, dir: -1 | 1) => neighbourTarget(step.id, dir) !== null;
  const moveStep = async (step: Step, dir: -1 | 1) => {
    const t = neighbourTarget(step.id, dir);
    if (t) await placeStep(step.id, t.key, t.index);
  };

  const removeBlock = async (b: Block) => {
    const ok = await confirm({
      title: `Delete Block ${b.num} · ${b.name}?`,
      message: "This empty block will be removed for the whole team.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await journal.deleteBlock(b.id);
      toast(`Block ${b.num} deleted`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete.", "error", 6000);
    }
  };

  const openForm = useCallback((init: FormInit) => {
    setForm(init);
    setDirty(false);
    setFormKey((k) => k + 1);
  }, []);


  // ---------- Création depuis des captures ----------
  const createFromFiles = useCallback(
    async (files: File[]) => {
      if (newUpload) return;
      if (!(await leaveForm())) return;
      const id = crypto.randomUUID();
      try {
        const paths = await uploadCaptures(id, files, (done, total) => setNewUpload({ done, total }));
        openForm({
          id,
          isNew: true,
          fields: { ...EMPTY_FIELDS, block_id: defaultBlockId(), resp: me?.name ?? "", statut: "encours" },
          drafts: paths.map((path) => ({ key: path, path, legende: "" })),
          uploaded: paths,
        });
      } catch (e) {
        toast(e instanceof Error ? e.message : "Could not upload the screenshots.", "error", 6000);
      } finally {
        setNewUpload(null);
      }
    },
    [newUpload, leaveForm, me, openForm, toast, defaultBlockId],
  );

  const addToSelected = useCallback(
    async (files: File[]) => {
      if (!selected || detailUpload) return;
      try {
        const paths = await uploadCaptures(selected.id, files, (done, total) => setDetailUpload({ done, total }));
        await journal.appendCaptures(selected.id, paths);
        toast(`${paths.length} screenshot${paths.length > 1 ? "s" : ""} added`, "success");
      } catch (e) {
        toast(e instanceof Error ? e.message : "Could not add.", "error", 6000);
      } finally {
        setDetailUpload(null);
      }
    },
    [selected, detailUpload, journal, toast],
  );

  // Collage Ctrl/Cmd+V : formulaire ouvert → captures du formulaire ;
  // zone « Ajouter d'autres captures » ciblée → fiche affichée ; sinon → nouvelle étape.
  useEffect(() => {
    if (!me || view !== "journal") return;
    const onPaste = (e: ClipboardEvent) => {
      const files = imagesFromDataTransfer(e.clipboardData);
      if (!files.length) return;
      e.preventDefault();
      if (form) {
        formRef.current?.addFiles(files);
        return;
      }
      const active = document.activeElement?.closest?.("[data-paste-target]");
      const hovered = document.querySelector("[data-paste-target]:hover");
      const target = (active ?? hovered)?.getAttribute("data-paste-target");
      if (target?.startsWith("step:") && selected && target === `step:${selected.id}`) addToSelected(files);
      else createFromFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [me, view, form, selected, addToSelected, createFromFiles]);

  // Flèches ↑↓ : étape précédente / suivante
  useEffect(() => {
    if (form || view !== "journal") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [role=radiogroup], [contenteditable=true]")) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!visible.length) return;
      e.preventDefault();
      const i = visibleIndex === -1 ? (e.key === "ArrowDown" ? 0 : visible.length - 1) : visibleIndex + (e.key === "ArrowDown" ? 1 : -1);
      if (i >= 0 && i < visible.length) setSelectedId(visible[i].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [form, view, visible, visibleIndex]);

  // ---------- Actions de la fiche ----------
  const onSave = useCallback(
    async (id: string, fields: StepFields, drafts: DraftCapture[], isNew: boolean) => {
      // Numéro attribué à l'enregistrement : 1.1, 1.2… dans le bloc 1 (ou 1, 2, 3… sans bloc).
      // On renumérote aussi quand l'étape change de bloc.
      const block = blocks.find((b) => b.id === fields.block_id);
      const before = steps.find((st) => st.id === id);
      const moved = !isNew && before?.block_id !== fields.block_id;
      let num = fields.num;
      if (block && (isNew || moved || !num)) num = nextNumInBlock(steps, block.id, block.num, id);
      else if (!block && (isNew || moved) && !num) num = nextGlobalNum(steps);
      const toSave = { ...fields, num, bloc: block ? blockLabel(block) : "" };
      await journal.saveStep(id, toSave, drafts, isNew);
      if (block) setActiveBlockId(block.id);
      setForm(null);
      setDirty(false);
      setSelectedId(id);
      toast(isNew ? "Step created" : "Changes saved", "success");
    },
    [journal, steps, blocks, toast],
  );

  const cancelForm = useCallback(() => {
    leaveForm();
  }, [leaveForm]);

  const edit = (s: Step) =>
    openForm({
      id: s.id,
      isNew: false,
      fields: stepFields(s),
      drafts: (capturesByStep.get(s.id) ?? []).map((c) => ({ key: c.id, id: c.id, path: c.path, legende: c.legende })),
    });

  const duplicate = async (s: Step) => {
    const id = crypto.randomUUID();
    const caps = capturesByStep.get(s.id) ?? [];
    let drafts: DraftCapture[] = [];
    let uploaded: string[] = [];
    try {
      uploaded = await copyFiles(caps.map((c) => c.path), id);
      drafts = uploaded.map((path, i) => ({ key: path, path, legende: caps[i].legende }));
    } catch {
      toast("The screenshots could not be copied.", "error");
    }
    openForm({
      id,
      isNew: true,
      fields: { ...stepFields(s), num: "", bloc: "", resp: me?.name ?? s.resp, titre: s.titre ? `${s.titre} (copy)` : "", statut: "afaire" },
      drafts,
      uploaded,
    });
  };

  const newStep = async (blockId: string | null = defaultBlockId()) => {
    if (!(await leaveForm())) return;
    if (blockId) setActiveBlockId(blockId);
    openForm({
      id: crypto.randomUUID(),
      isNew: true,
      fields: { ...EMPTY_FIELDS, block_id: blockId, resp: me?.name ?? "", statut: "afaire" },
      drafts: [],
    });
  };

  const remove = async (s: Step) => {
    const ok = await confirm({
      title: `Delete "${s.num ? s.num + " " : ""}${s.titre || "this step"}"?`,
      message: "The entry and its screenshots will be deleted for the whole team.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    const i = visible.findIndex((x) => x.id === s.id);
    const neighbour = visible[i + 1] ?? visible[i - 1] ?? null;
    try {
      await journal.deleteStep(s.id);
      setSelectedId(neighbour?.id ?? null);
      toast("Step deleted");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete.", "error");
    }
  };

  const changeStatut = async (s: Step, statut: Statut) => {
    try {
      await journal.updateStatut(s.id, statut);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update.", "error");
    }
  };

  // ---------- Exports ----------
  const scopeLabel = tab === "all" ? "Whole log" : `${tab}'s space`;

  const today = () => new Date().toISOString().slice(0, 10);

  const exportWord = async (team: boolean) => {
    const list = team ? steps : visible;
    if (!list.length) return toast("No steps to export.", "error");
    setExporting("Preparing…");
    try {
      const { exportJournalDocx, downloadBlob } = await import("@/lib/exportDocx");
      const blob = await exportJournalDocx(list, capturesByStep, {
        title: team ? "SAP configuration file · Philo Televisions" : "SAP configuration log · Philo Televisions",
        subtitle: `${team ? "Team: Moad, Armel, Mazen, Thomas" : scopeLabel} · ${list.length} step${list.length > 1 ? "s" : ""} · exported on ${new Date().toLocaleDateString("en-GB")}`,
        team,
        nameOf,
        onProgress: (d, t) => setExporting(t ? `Screenshots ${d}/${t}` : "Generating…"),
      });
      const suffix = team ? "team-file" : tab === "all" ? "log" : tab.toLowerCase();
      downloadBlob(blob, `sap-philo-${suffix}-${today()}.docx`);
      toast(team ? "Team file exported" : "Word document exported", "success");
    } catch (e) {
      toast(e instanceof Error ? `Export failed: ${e.message}` : "Export failed.", "error", 6000);
    } finally {
      setExporting(null);
    }
  };

  const exportZip = async () => {
    if (!steps.length) return toast("No steps to export.", "error");
    setExporting("Preparing…");
    try {
      const [{ exportCapturesZip }, { downloadBlob }] = await Promise.all([import("@/lib/exportZip"), import("@/lib/exportDocx")]);
      const { blob, missing } = await exportCapturesZip(steps, capturesByStep, {
        title: "SAP configuration screenshots · Philo Televisions",
        onProgress: (d, t) => setExporting(t ? `Screenshots ${d}/${t}` : "Compressing…"),
      });
      downloadBlob(blob, `sap-philo-team-screenshots-${today()}.zip`);
      toast(missing ? `ZIP exported (${missing} screenshot${missing > 1 ? "s" : ""} not found)` : "Screenshots exported as ZIP", missing ? "error" : "success", 5000);
    } catch (e) {
      toast(e instanceof Error ? `Export failed: ${e.message}` : "Export failed.", "error", 6000);
    } finally {
      setExporting(null);
    }
  };

  const exportFinal = async (onlyDone: boolean) => {
    const list = onlyDone ? steps.filter((st) => st.statut === "fait") : steps;
    if (!list.length) return toast(onlyDone ? "No steps marked \"Done\" yet." : "The log is empty.", "error");
    setExporting("Laying out…");
    try {
      const { exportFinalDocx, downloadBlob } = await import("@/lib/exportDocx");
      const blob = await exportFinalDocx(steps, capturesByStep, {
        composed: null,
        onlyDone,
        nameOf,
        onProgress: (d, t) => setExporting(t ? `Screenshots ${d}/${t}` : "Laying out…"),
      });
      downloadBlob(blob, `sap-philo-documentation${onlyDone ? "-completed-steps" : ""}-${today()}.docx`);
      toast("Final documentation exported", "success");
    } catch (e) {
      toast(e instanceof Error ? `Export failed: ${e.message}` : "Export failed.", "error", 6000);
    } finally {
      setExporting(null);
    }
  };

  const runExport = (k: ExportKind, opts: { onlyDone: boolean }) => {
    setExportOpen(false);
    if (k === "final-docx") exportFinal(opts.onlyDone);
    else if (k === "team-docx") exportWord(true);
    else if (k === "team-zip") exportZip();
    else if (k === "view-docx") exportWord(false);
    else copyJournal();
  };

  const copyJournal = async () => {
    if (!visible.length) return toast("No steps to copy.", "error");
    try {
      await copyToClipboard(journalToText(visible, capturesByStep, `SAP log · Philo Televisions · ${scopeLabel}`));
      toast(`${visible.length} step${visible.length > 1 ? "s" : ""} copied`, "success");
    } catch {
      toast("Copy failed: allow clipboard access.", "error");
    }
  };

  // ---------- Changement de vue ----------
  const changeView = async (v: View) => {
    if (v === view) return;
    if (!(await leaveForm())) return; // alerte existante si le Journal a des modifications non enregistrées
    setViewState(v);
    const url = new URL(window.location.href);
    url.search = "";
    if (v !== "overview") url.searchParams.set("view", v);
    window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  };

  const openStep = async (id: string) => {
    await changeView("journal");
    setTab("all");
    setSelectedId(id);
  };

  // ---------- Master data ----------
  const saveMd = async (fields: MasterDataFields, id?: string) => {
    try {
      if (id) await md.updateMd(id, fields);
      else await md.addMd(fields);
      setMdModal(null);
      toast(id ? "Master data saved" : `${mdTypeLabel(fields.type)} ${fields.cle || fields.nom} added`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save.", "error", 6000);
    }
  };

  const deleteMd = async (row: MasterData) => {
    const ok = await confirm({
      title: `Delete ${mdTypeLabel(row.type)} ${row.cle || row.nom}?`,
      message: "It will be removed from the register for the whole team.",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    setMdModal(null);
    try {
      await md.deleteMd(row.id);
      toast("Master data deleted");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete.", "error", 6000);
    }
  };

  // ---------- Rendu ----------
  if (sessionLoading || (user && !membersLoaded)) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-label="Loading">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-blue border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="card w-full max-w-[520px] p-6">
          <h1 className="text-[22px] font-bold">Can&apos;t get in right now</h1>
          {sessionError && /anonymous/i.test(sessionError) ? (
            <>
              <p className="mt-2 text-[15px] text-label3">
                Direct access (no email) is not enabled in Supabase yet.
              </p>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-[15px]">
                <li>Supabase › Authentication › Sign In / Providers.</li>
                <li>
                  Turn on <strong>Allow anonymous sign-ins</strong> and save.
                </li>
                <li>Reload this page.</li>
              </ol>
            </>
          ) : (
            <p className="mt-2 text-[15px] text-label3">
              Could not reach the database{sessionError ? ` (${sessionError})` : ""}. Reload the page in a moment.
            </p>
          )}
          <button type="button" className="btn-blue mt-5 w-full" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </main>
    );
  }

  if (!me) {
    return (
      <div className="min-h-screen">
        <WhoAreYouSheet open current={undefined} onChoose={chooseName} />
      </div>
    );
  }

  const showRight = !!form || !!selected;

  return (
    <div className="min-h-screen">
      <header ref={headerRef} className="no-print glass hairline-b sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6">
          <div className="flex min-h-[52px] items-center gap-x-3 py-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h1 className="truncate text-[20px] font-bold tracking-tight">SAP Log</h1>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${journal.live ? "bg-green" : "bg-label3"}`}
                title={journal.live ? "Synced in real time" : "Connecting to real time…"}
                aria-label={journal.live ? "Synced in real time" : "Connecting to real time"}
              />
            </div>
            <nav aria-label="Views" className="hidden w-[720px] shrink-0 xl:block">
              <SegmentedControl label="View" value={view === "print" ? "journal" : view} onChange={changeView} segments={VIEWS} />
            </nav>
            <div className="hidden flex-1 xl:block" />
            <div className="flex shrink-0 items-center justify-end gap-0.5">
              {view === "journal" && (
                <>
                <button type="button" onClick={() => setExportOpen(true)} disabled={!!exporting} aria-label="Export" className="btn-plain px-2 text-[15px]">
                  <Icon name="doc" className="h-[18px] w-[18px]" />
                  <span className={exporting ? "" : "hidden sm:inline"}>{exporting ?? "Export"}</span>
                </button>
              <button type="button" onClick={copyJournal} aria-label="Copy as text" className="btn-plain px-2 text-[15px]">
                <Icon name="copy" className="h-[18px] w-[18px]" />
                <span className="hidden sm:inline">Copy as text</span>
              </button>
                </>
              )}
              <span className="mx-1 hidden h-5 w-[0.5px] bg-sep sm:block" aria-hidden />
              {(view === "journal" || view === "overview") && (
                <button type="button" onClick={() => changeView("print")} aria-label="Print documentation" className="btn-plain px-2 text-[15px]">
                  <Icon name="doc" className="h-[18px] w-[18px]" />
                  <span className="hidden sm:inline">Print</span>
                </button>
              )}
              <span className="hidden text-[15px] text-label3 sm:inline">{me.name}</span>
              <button type="button" onClick={() => setWhoOpen(true)} aria-label={`Change name (currently ${me.name})`} className="btn-plain px-2 text-[15px]">
                Change
              </button>
            </div>
          </div>
          {/* Onglets sur leur propre ligne en dessous de 1024 px (défilement horizontal) */}
          <nav aria-label="Views" className="pb-2 xl:hidden">
            <SegmentedControl label="View" value={view === "print" ? "journal" : view} onChange={changeView} segments={VIEWS} scroll />
          </nav>
          {view === "journal" && (
          <div className="pb-2.5">
            <PersonTabs
              value={tab}
              onChange={(t) => {
                setTab(t);
              }}
              me={me.name as MemberName}
              counts={counts}
              total={steps.length}
            />
          </div>
          )}
        </div>
      </header>

      {view === "overview" && (
        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
          <OverviewView
            steps={steps}
            captures={journal.captures}
            tasks={plan.tasks}
            md={md.rows}
            nameOf={nameOf}
            onOpenStep={openStep}
            onOpenView={changeView}
            docs={documents.docs}
            onOpenDoc={(id) => {
              setOpenDocId(id);
              changeView("documents");
            }}
          />
        </div>
      )}
      {view === "documents" && (
        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
          <DocumentsView
            documents={documents}
            me={me.name as MemberName}
            nameOf={nameOf}
            confirm={confirm}
            openDocId={openDocId}
            onOpenDoc={setOpenDocId}
          />
        </div>
      )}
      {view === "gallery" && (
        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
          <GalleryView steps={steps} captures={journal.captures} blocks={blocks} onOpenStep={openStep} />
        </div>
      )}
      {view === "print" && (
        <div className="px-4 pt-4 sm:px-6 sm:pt-5 print:p-0">
          <PrintView steps={steps} capturesByStep={capturesByStep} blocks={blocks} me={me.name} onBack={() => changeView("journal")} />
        </div>
      )}
      {view === "planning" && (
        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
          <PlanningView me={me.name} confirm={confirm} plan={plan} />
        </div>
      )}
      {view === "master-data" && (
        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
          <MasterDataView
            rows={md.rows}
            loading={md.loading}
            error={md.error}
            steps={steps}
            onAdd={() => setMdModal({ defaults: { resp: me.name } })}
            onEdit={(row) => setMdModal({ row })}
            onOpenStep={openStep}
          />
        </div>
      )}

      {view === "journal" && (
      <main className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-6 px-4 pt-4 sm:px-6 split:grid-cols-[minmax(320px,440px)_minmax(0,1fr)] split:gap-8 split:pt-5">
        <aside
          aria-label="Step list"
          className={`${showRight ? "hidden split:block" : ""} split:sticky split:top-[calc(var(--header-h,120px)+16px)] split:max-h-[calc(100vh-var(--header-h,120px)-16px)] split:overflow-y-auto split:pb-8 scroll-thin`}
        >
          <HelpBanner />
          <div className="mb-4">
            <NewFromCaptureButton onFiles={createFromFiles} progress={newUpload} />
          </div>
          {journal.error && (
            <div role="alert" className="card mb-3 p-3 text-[14px] text-red">
              Could not load the log: {journal.error}
              <button type="button" className="btn-plain ml-1 min-h-0 p-0 text-[14px]" onClick={journal.reload}>
                Retry
              </button>
            </div>
          )}
          <StepList
            steps={visible}
            blocks={blocks}
            onNewBlock={() => setBlockSheet({ mode: "create" })}
            onAddToBlock={(b) => newStep(b.id)}
            onRenameBlock={(b) => setBlockSheet({ mode: "rename", block: b })}
            onDeleteBlock={removeBlock}
            reorder={{
              available: tab === "all",
              enabled: reorder && canReorder,
              blockedReason: canReorder ? null : "Clear the search and status filter to reorder.",
              onToggle: () => setReorder((r) => !r),
              canMove,
              onMove: moveStep,
              onDrop: placeStep,
            }}
            capturesByStep={capturesByStep}
            filters={filters}
            onFilters={setFilters}
            selectedId={form ? null : selectedId}
            onSelect={(id) => select(id)}
            loading={journal.loading}
          />
        </aside>

        <section aria-label="Details" className={`${showRight ? "" : "hidden split:block"} min-w-0`}>
          {form ? (
            <StepForm
              key={formKey}
              ref={formRef}
              init={form}
              blocks={blocks}
              planTasks={plan.tasks}
              onNewBlock={askNewBlock}
              onSave={onSave}
              onCancel={cancelForm}
              onDirtyChange={setDirty}
            />
          ) : selected ? (
            <StepDetail
              key={selected.id}
              step={selected}
              captures={selectedCaptures}
              position={{ index: Math.max(visibleIndex, 0), total: visible.length }}
              onPrev={visibleIndex > 0 ? () => setSelectedId(visible[visibleIndex - 1].id) : undefined}
              onNext={visibleIndex !== -1 && visibleIndex < visible.length - 1 ? () => setSelectedId(visible[visibleIndex + 1].id) : undefined}
              onBack={() => setSelectedId(null)}
              onStatut={(st) => changeStatut(selected, st)}
              onEdit={() => edit(selected)}
              onDuplicate={() => duplicate(selected)}
              onCopy={async () => {
                try {
                  await copyToClipboard(stepToText(selected, selectedCaptures));
                  toast("Entry copied", "success");
                } catch {
                  toast("Copy failed.", "error");
                }
              }}
              onDelete={() => remove(selected)}
              onNewStep={() => newStep(selected.block_id)}
              onAddFiles={addToSelected}
              uploadProgress={detailUpload}
              authorName={nameOf(selected.author_id)}
              updaterName={nameOf(selected.updated_by)}
              linkedMd={md.rows.filter((r) => r.step_id === selected.id)}
              linkedTask={plan.tasks.find((t) => t.id === selected.plan_task_id)}
              onOpenPlanning={() => changeView("planning")}
              onAddMd={() =>
                setMdModal({ defaults: { tcode: selected.tcode, resp: me.name, step_id: selected.id, etat: "cree" } })
              }
              onEditMd={(row) => setMdModal({ row })}
            />
          ) : (
            <div className="flex min-h-[50vh] flex-col items-center justify-center px-6 text-center text-label3">
              <Icon name="doc" className="mb-3 h-12 w-12 opacity-50" />
              <p className="text-[15px] font-semibold text-label">Select a step</p>
              <p className="mt-1 max-w-[360px] text-[15px]">
                Or paste an SAP screenshot (Ctrl/⌘ + V) anywhere to create a new step.
              </p>
            </div>
          )}
        </section>
      </main>
      )}

      <MdModal
        state={mdModal}
        rows={md.rows}
        steps={steps}
        me={me.name}
        onSave={saveMd}
        onDelete={deleteMd}
        onClose={() => setMdModal(null)}
      />

      <WhoAreYouSheet
        open={whoOpen}
        current={me.name as MemberName}
        onChoose={async (n) => {
          await chooseName(n);
          setWhoOpen(false);
          setTab(n);
          toast(`You are now ${n}`, "success");
        }}
        onClose={() => setWhoOpen(false)}
      />
      <ExportSheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onExport={runExport}
        teamCount={steps.length}
        doneCount={steps.filter((st) => st.statut === "fait").length}
        teamCaptures={journal.captures.length}
        viewCount={visible.length}
        scopeLabel={scopeLabel}
      />
      <BlockNameSheet
        open={!!blockSheet}
        mode={blockSheet?.mode ?? "create"}
        nextNum={(blocks[blocks.length - 1]?.num ?? 0) + 1}
        initialName={blockSheet?.mode === "rename" ? blockSheet.block.name : ""}
        onClose={() => {
          if (blockSheet?.mode === "create") blockSheet.resolve?.(null);
          setBlockSheet(null);
        }}
        onSubmit={async (name) => {
          if (blockSheet?.mode === "rename") {
            await journal.renameBlock(blockSheet.block.id, name);
            toast("Block renamed", "success");
          } else {
            const b = await journal.createBlock(name);
            setActiveBlockId(b.id);
            toast(`Block ${b.num} · ${b.name} created`, "success");
            if (blockSheet?.mode === "create") blockSheet.resolve?.(b);
          }
          setBlockSheet(null);
        }}
      />
      <Alert options={alert} onCancel={() => closeAlert(false)} onConfirm={() => closeAlert(true)} />
    </div>
  );
}
