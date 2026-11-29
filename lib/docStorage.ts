"use client";

import { getSupabase } from "./supabase/client";
import { docMime, extOf } from "./documents";

export const DOC_BUCKET = "documents";
const TTL = 60 * 10; // 10 min

/** Envoie un fichier dans documents/<docId>/v<n>-<uuid>.<ext> et renvoie son chemin. */
export async function uploadDocFile(docId: string, version: number, file: File): Promise<string> {
  const type = docMime(file);
  if (!type) throw new Error(`"${file.name}": file type not accepted.`);
  const path = `${docId}/v${version}-${crypto.randomUUID()}.${extOf(file.name)}`;
  const { error } = await getSupabase().storage.from(DOC_BUCKET).upload(path, file, { contentType: type, upsert: false });
  if (error) throw new Error(`Could not upload "${file.name}": ${error.message}`);
  return path;
}

export async function removeDocFiles(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const { error } = await getSupabase().storage.from(DOC_BUCKET).remove(paths);
  if (error) throw new Error(error.message);
}

/** URL signée (courte durée). Avec `downloadName`, le navigateur télécharge le fichier sous ce nom. */
export async function docSignedUrl(path: string, downloadName?: string): Promise<string> {
  const { data, error } = await getSupabase()
    .storage.from(DOC_BUCKET)
    .createSignedUrl(path, TTL, downloadName ? { download: downloadName } : undefined);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? "Could not open the file.");
  return data.signedUrl;
}
