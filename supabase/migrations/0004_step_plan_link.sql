-- =====================================================================
-- Lien facultatif entre une fiche du Journal et une tâche du Planning.
-- Changement additif : une colonne nullable, aucune donnée modifiée.
-- =====================================================================
alter table public.steps
  add column if not exists plan_task_id uuid references public.plan_tasks (id) on delete set null;

create index if not exists steps_plan_task_idx on public.steps (plan_task_id);
