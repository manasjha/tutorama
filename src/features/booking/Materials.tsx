"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/design-v2/primitives";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { fieldClass } from "@/features/learning/styles";
import { createClient } from "@/lib/supabase/client";
import { cancelMaterial, deleteMaterial, finishMaterial, reserveMaterial, viewMaterial } from "./material-actions";
import { bucket, categories, maxFileBytes, type AttachmentSummary } from "./model";

export function Materials({ draftId, initial, busy, onBusy }: {
  draftId: string; initial: AttachmentSummary[]; busy: boolean; onBusy: (busy: boolean) => void;
}) {
  const [files, setFiles] = useState(initial);
  const [file, setFile] = useState<File>();
  const [replacement, setReplacement] = useState<AttachmentSummary>();
  const [category, setCategory] = useState(categories[0]);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [download, setDownload] = useState<{ id: string; url: string }>();
  const picker = useRef<HTMLInputElement>(null);
  const inProgress = useRef(false);

  async function perform(label: string, run: () => Promise<void>) {
    if (inProgress.current) return;
    inProgress.current = true;
    onBusy(true);
    setError("");
    setPending(label);
    try {
      await run();
    } catch {
      setError("We couldn’t confirm that action. Try again.");
    } finally {
      inProgress.current = false;
      setPending("");
      onBusy(false);
    }
  }

  function upload() {
    if (!file) return;
    void perform("upload", async () => {
      if (file.size < 1 || file.size > maxFileBytes) {
        setError("Choose a file up to 10 MB.");
        return;
      }
      const reservation = await reserveMaterial(draftId, {
        filename: file.name, mime: file.type, size: file.size, category, note, replaces: replacement?.id ?? null,
      });
      if ("error" in reservation) {
        setError(reservation.error ?? "Couldn’t start the upload.");
        return;
      }
      let sent = false;
      try {
        const { error: uploadError } = await createClient().storage.from(bucket)
          .uploadToSignedUrl(reservation.path, reservation.token, file, { contentType: file.type });
        if (uploadError) {
          setError("The upload failed. Select Upload to try again.");
          return;
        }
        const result = await finishMaterial(draftId, reservation.id);
        if (!result.file) {
          setError(result.error ?? "Couldn’t confirm the upload.");
          return;
        }
        sent = true;
        setFiles((previous) => [...previous.filter((entry) => entry.id !== replacement?.id), result.file]);
        if (download?.id === replacement?.id) setDownload(undefined);
        setFile(undefined);
        setReplacement(undefined);
        setNote("");
        if (picker.current) picker.current.value = "";
      } finally {
        if (!sent) await cancelMaterial(draftId, reservation.id);
      }
    });
  }

  return (
    <section className="grid min-w-0 gap-3">
      <h2 className="font-heading text-lg font-semibold">Learning materials</h2>
      <p className="text-sm">Add homework, textbook pages or questions to help your tutor prepare (optional).</p>
      <p className="text-sm text-text-muted">Only you and authorised Tutorama staff can access these materials. We may share them securely with your assigned tutor to prepare for the class.</p>
      {files.map((entry) => (
        <div key={entry.id} className="grid gap-2 rounded-xl border border-border-soft p-3 text-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Icon name="file" /><p className="min-w-0 [overflow-wrap:anywhere] font-semibold">{entry.filename}</p>
            <span className="v2-status" data-tone="success">Uploaded</span>
          </div>
          <p>{entry.category}{entry.note && <> · {entry.note}</>}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy} isLoading={pending === `view:${entry.id}`} loadingText="Preparing…"
              onClick={() => void perform(`view:${entry.id}`, async () => {
                const result = await viewMaterial(draftId, entry.id);
                if (result.url) setDownload({ id: entry.id, url: result.url });
                else setError(result.error ?? "This file is unavailable.");
              })}>View</Button>
            <Button variant="ghost" disabled={busy} onClick={() => {
              setReplacement(entry);
              setCategory(entry.category);
              setNote(entry.note ?? "");
              setFile(undefined);
              if (picker.current) picker.current.value = "";
              requestAnimationFrame(() => picker.current?.focus());
            }}>Replace</Button>
            <Button variant="ghost" disabled={busy} isLoading={pending === `delete:${entry.id}`} loadingText="Removing…"
              onClick={() => void perform(`delete:${entry.id}`, async () => {
                const result = await deleteMaterial(draftId, entry.id);
                if (result.deleted) {
                  setFiles((previous) => previous.filter((item) => item.id !== entry.id));
                  if (download?.id === entry.id) setDownload(undefined);
                  if (replacement?.id === entry.id) setReplacement(undefined);
                } else setError(result.error ?? "Couldn’t remove the file.");
              })}>Delete</Button>
          </div>
          {download?.id === entry.id && <a className="min-h-11 content-center text-trust-blue underline" href={download.url}
            referrerPolicy="no-referrer">Open file (link valid for 1 minute)</a>}
        </div>
      ))}
      {(files.length < 5 || replacement) && (
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          {replacement && <p className="break-all text-sm font-semibold">Replacing {replacement.filename}</p>}
          <label className="v2-upload grid min-w-0 gap-2 text-sm font-semibold">
            <span className="flex items-center gap-2"><Icon name="upload" /> Choose a file</span>
            <span className="font-normal text-text-muted">PDF, JPG, JPEG or PNG, up to 10 MB</span>
            <input className={`${fieldClass} w-full`} ref={picker} type="file" accept=".pdf,.jpg,.jpeg,.png"
              onChange={(event) => setFile(event.target.files?.[0])} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Category
            <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">File note (optional)
            <input className={fieldClass} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!file} isLoading={pending === "upload"} loadingText="Uploading and checking…" onClick={upload}>
              {replacement ? "Upload replacement" : "Upload file"}
            </Button>
            {replacement && <Button variant="ghost" onClick={() => {
              setReplacement(undefined);
              setNote("");
              setFile(undefined);
              if (picker.current) picker.current.value = "";
            }}>Cancel replacement</Button>}
          </div>
        </fieldset>
      )}
      {pending === "upload" && <p role="status" className="text-sm">Uploading and checking your file…</p>}
      {error && <div role="alert"><ErrorState title="Learning materials" message={error} /></div>}
    </section>
  );
}
