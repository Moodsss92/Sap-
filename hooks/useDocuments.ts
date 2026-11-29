"use client";

import { useCallback, useEffect, useMemo } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { docMime, type DocumentMeta, type DocumentRow, type DocumentVersion } from "@/lib/documents";
import { removeDocFiles, uploadDocFile } from "@/lib/docStorage";
import { useRealtimeTable } from "./useRealtimeTable";

/** Documents (dernière version) + historique des versions, en temps réel. */
export function useDocuments(enabled: boolean, meName: string | undefined) {
  const docsT = useRealtimeTable<DocumentRow>("documents", enabled);
  const versT = useRealtimeTable<DocumentVersion>("document_versions", enabled);
  const { reload: reloadDocs, put: putDoc, setRows: setDocs } = docsT;
  const { reload: reloadVers, put: putVer } = versT;

  // La visibilité dépend du nom choisi : on recharge quand il change.
  useEffect(() => {
    if (!enabled || !meName) return;
    reloadDocs();
    reloadVers();
  }, [enabled, meName, reloadDocs, reloadVers]);

  const docs = useMemo(
    () => docsT.rows.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [docsT.rows],
  );
  const versionsOf = useCallback(
    (docId: string) => versT.rows.filter((v) => v.document_id === docId).sort((a, b) => b.version - a.version),
    [versT.rows],
  );

  const upload = useCallback(
    async (file: File, meta: DocumentMeta): Promise<DocumentRow> => {
      const supabase = getSupabase();
      const id = crypto.randomUUID();
      const path = await uploadDocFile(id, 1, file);
      const fileFields = { file_path: path, file_name: file.name, file_type: docMime(file) ?? "", file_size: file.size };
      const { data, error } = await supabase
        .from("documents")
        .insert({ id, ...meta, version: 1, ...fileFields })
        .select()
        .single();
      if (error) {
        await removeDocFiles([path]).catch(() => undefined);
        throw new Error(error.message);
      }
      putDoc(data as DocumentRow);
      const v = await supabase
        .from("document_versions")
        .insert({ document_id: id, version: 1, ...fileFields, uploaded_by_name: meName ?? "" })
        .select()
        .single();
      if (v.data) putVer(v.data as DocumentVersion);
      return data as DocumentRow;
    },
    [meName, putDoc, putVer],
  );

  const uploadVersion = useCallback(
    async (doc: DocumentRow, file: File): Promise<DocumentRow> => {
      const supabase = getSupabase();
      // Numéro suivant d'après l'historique en base (pas seulement l'état local)
      const { data: last } = await supabase
        .from("document_versions")
        .select("version")
        .eq("document_id", doc.id)
        .order("version", { ascending: false })
        .limit(1);
      const n = Math.max(doc.version, last?.[0]?.version ?? 0) + 1;
      const path = await uploadDocFile(doc.id, n, file);
      const fileFields = { file_path: path, file_name: file.name, file_type: docMime(file) ?? "", file_size: file.size };
      const v = await supabase
        .from("document_versions")
        .insert({ document_id: doc.id, version: n, ...fileFields, uploaded_by_name: meName ?? "" })
        .select()
        .single();
      if (v.error) {
        await removeDocFiles([path]).catch(() => undefined);
        throw new Error(
          v.error.code === "23505" ? "Someone uploaded a version at the same time. Try again." : v.error.message,
        );
      }
      putVer(v.data as DocumentVersion);
      const { data, error } = await supabase
        .from("documents")
        .update({ version: n, ...fileFields })
        .eq("id", doc.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      putDoc(data as DocumentRow);
      return data as DocumentRow;
    },
    [meName, putDoc, putVer],
  );

  const updateMeta = useCallback(
    async (id: string, patch: Partial<DocumentMeta>): Promise<void> => {
      const { data, error } = await getSupabase().from("documents").update(patch).eq("id", id).select();
      if (error) throw new Error(error.message);
      if (data?.[0]) putDoc(data[0] as DocumentRow);
      else {
        // Plus visible pour moi (ex. passé en « Only me » par son propriétaire)
        await reloadDocs();
      }
    },
    [putDoc, reloadDocs],
  );

  const remove = useCallback(
    async (doc: DocumentRow): Promise<void> => {
      const supabase = getSupabase();
      const { data: vers } = await supabase.from("document_versions").select("file_path").eq("document_id", doc.id);
      const paths = Array.from(new Set([doc.file_path, ...(vers ?? []).map((v) => v.file_path as string)]));
      if (doc.owner !== meName) throw new Error(`Only the owner (${doc.owner}) can delete this document.`);
      // Fichiers d'abord (la policy Storage vérifie que le document est encore à moi), puis la ligne.
      await removeDocFiles(paths);
      const { data, error } = await supabase.from("documents").delete().eq("id", doc.id).select("id");
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error(`Only the owner (${doc.owner}) can delete this document.`);
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    },
    [meName, setDocs],
  );

  return {
    docs,
    versionsOf,
    loading: docsT.loading,
    error: docsT.error,
    reload: reloadDocs,
    upload,
    uploadVersion,
    updateMeta,
    remove,
  };
}
