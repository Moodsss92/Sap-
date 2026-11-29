-- =====================================================================
-- Documents : livrables du business case, avec versions et statut de revue.
-- Migration additive : nouvelles tables, nouveau bucket, nouvelles policies.
-- Aucune table ni donnée existante n'est modifiée.
-- =====================================================================

-- Nom (Moad / Armel / Mazen / Thomas) choisi dans l'app par l'utilisateur connecté
create or replace function public.my_member_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select name from public.members where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- documents : un livrable (la dernière version est recopiée ici)
-- ---------------------------------------------------------------------
create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) > 0),
  category     text not null check (category in (
                 'Blueprint', 'Configuration document', 'User manual', 'Test scripts / test log',
                 'Presentation', 'Master data', 'Meeting notes', 'Other')),
  owner        text not null check (owner in ('Moad', 'Armel', 'Mazen', 'Thomas')),
  status       text not null default 'draft' check (status in ('draft', 'review', 'final')),
  visibility   text not null default 'private' check (visibility in ('private', 'team')),
  version      int  not null default 1 check (version >= 1),
  file_path    text not null,
  file_name    text not null,
  file_type    text not null default '',
  file_size    bigint not null default 0 check (file_size >= 0 and file_size <= 52428800),
  notes        text not null default '',
  linked_phase text check (linked_phase is null or linked_phase in
                 ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'Tests')),
  deliverable  text check (deliverable is null or deliverable in
                 ('blueprint', 'config-doc', 'manual-intercompany', 'manual-q2c',
                  'manual-e2e', 'test-log', 'final-presentation')),
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists documents_category_idx on public.documents (category);
create index if not exists documents_owner_idx on public.documents (owner);

-- ---------------------------------------------------------------------
-- document_versions : chaque fichier envoyé (1, 2, 3 …), jamais écrasé
-- ---------------------------------------------------------------------
create table if not exists public.document_versions (
  id               uuid primary key default gen_random_uuid(),
  document_id      uuid not null references public.documents (id) on delete cascade,
  version          int  not null check (version >= 1),
  file_path        text not null,
  file_name        text not null,
  file_type        text not null default '',
  file_size        bigint not null default 0,
  uploaded_by      uuid references auth.users (id) on delete set null default auth.uid(),
  uploaded_by_name text not null default '',
  created_at       timestamptz not null default now(),
  unique (document_id, version)
);

-- ---------------------------------------------------------------------
-- Horodatage + seul le propriétaire change le propriétaire ou la visibilité
-- ---------------------------------------------------------------------
create or replace function public.touch_document()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    if (new.owner is distinct from old.owner or new.visibility is distinct from old.visibility)
       and auth.uid() is not null
       and old.owner is distinct from public.my_member_name() then
      raise exception 'Only the owner (%) can change the owner or the visibility', old.owner
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists documents_touch on public.documents;
create trigger documents_touch
  before insert or update on public.documents
  for each row execute function public.touch_document();

-- ---------------------------------------------------------------------
-- Row Level Security
--  · lecture : documents « Team », ou ceux dont je suis le propriétaire
--  · création : en mon nom (ou directement pour l'équipe)
--  · modification / nouvelle version : propriétaire, ou tout membre si « Team »
--  · suppression : propriétaire uniquement
-- ---------------------------------------------------------------------
alter table public.documents         enable row level security;
alter table public.document_versions enable row level security;

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents
  for select to authenticated
  using (public.is_member() and (visibility = 'team' or owner = public.my_member_name()));

drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents
  for insert to authenticated
  with check (public.is_member() and (visibility = 'team' or owner = public.my_member_name()));

drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents
  for update to authenticated
  using (public.is_member() and (visibility = 'team' or owner = public.my_member_name()))
  with check (public.is_member() and (visibility = 'team' or owner = public.my_member_name()));

drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents
  for delete to authenticated
  using (public.is_member() and owner = public.my_member_name());

-- Les versions suivent la visibilité de leur document (RLS appliquée dans la sous-requête)
drop policy if exists document_versions_select on public.document_versions;
create policy document_versions_select on public.document_versions
  for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id));

drop policy if exists document_versions_insert on public.document_versions;
create policy document_versions_insert on public.document_versions
  for insert to authenticated
  with check (public.is_member() and exists (select 1 from public.documents d where d.id = document_id));

-- ---------------------------------------------------------------------
-- Storage : bucket privé « documents », 50 Mo, PDF / DOCX / XLSX / PPTX / PNG / JPG
-- Fichiers rangés dans documents/<document_id>/v<n>-<uuid>.<ext>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 52428800, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg'
])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lecture : seulement si le document du dossier m'est visible
drop policy if exists documents_files_read on storage.objects;
create policy documents_files_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents' and public.is_member()
    and exists (select 1 from public.documents d where d.id::text = (storage.foldername(name))[1])
  );

-- Envoi : tout membre (le document est créé juste après le premier fichier)
drop policy if exists documents_files_insert on storage.objects;
create policy documents_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and public.is_member());

-- Suppression : propriétaire du document, ou fichier orphelin (envoi interrompu)
drop policy if exists documents_files_delete on storage.objects;
create policy documents_files_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents' and public.is_member()
    and (
      exists (select 1 from public.documents d
               where d.id::text = (storage.foldername(name))[1]
                 and d.owner = public.my_member_name())
      or (owner_id = auth.uid()::text
          and not exists (select 1 from public.documents d where d.id::text = (storage.foldername(name))[1]))
    )
  );

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
alter table public.documents         replica identity full;
alter table public.document_versions replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.documents;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.document_versions;
  exception when duplicate_object then null;
  end;
end $$;
