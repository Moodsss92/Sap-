"use client";

import { useEffect, useState } from "react";
import { canPreview, fileKind } from "@/lib/documents";
import { docSignedUrl } from "@/lib/docStorage";

/** Aperçu intégré : PDF (lecteur du navigateur) et images. Les autres fichiers se téléchargent. */
export function DocPreview({ path, type, name }: { path: string; type: string; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const previewable = canPreview(type, name);

  useEffect(() => {
    if (!previewable) return;
    let alive = true;
    setUrl(null);
    setError(null);
    docSignedUrl(path)
      .then((u) => alive && setUrl(u))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [path, previewable]);

  if (!previewable) {
    return (
      <div className="flex h-40 items-center justify-center rounded-[12px] bg-card2 px-4 text-center text-[13.5px] text-label3">
        No preview for this file type. Use Download to open it.
      </div>
    );
  }
  if (error) return <p className="rounded-[12px] bg-red/10 p-3 text-[13.5px] text-red">Could not load the preview: {error}</p>;
  if (!url) return <div className="h-[60vh] animate-pulse rounded-[12px] bg-card2" aria-label="Loading preview" />;
  return fileKind(type, name) === "pdf" ? (
    <iframe src={url} title={`Preview of ${name}`} className="h-[65vh] w-full rounded-[12px] border-0 bg-card2" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} className="max-h-[65vh] w-full rounded-[12px] bg-card2 object-contain" />
  );
}
