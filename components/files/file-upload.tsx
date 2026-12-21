"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { recordAttachment } from "@/modules/tasks/actions";
import { MAX_UPLOAD_BYTES } from "@/lib/validation/schemas";

type EntityType = "project" | "task" | "creative" | "report" | "document";
const FOLDER: Record<EntityType, "tasks" | "creatives" | "reports" | "documents"> = {
  task: "tasks", creative: "creatives", report: "reports", document: "documents", project: "documents",
};

/** Keeps object names portable: no path separators or odd characters. */
const safeName = (name: string) => name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-120) || "file";

/**
 * Uploads straight from the browser to the private bucket at
 * <org>/projects/<project>/<folder>/<uuid>-<name> (storage policies check the
 * caller can contribute to that project), then records the attachment row.
 */
export function FileUpload({
  organizationId, projectId, entityType, entityId, chooseKind = false,
}: { organizationId: string; projectId: string; entityType: EntityType; entityId: string; chooseKind?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<EntityType>(entityType);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  async function upload(files: FileList) {
    setMessage(null);
    const supabase = createClient();
    let done = 0;
    for (const file of Array.from(files)) {
      if (file.size > MAX_UPLOAD_BYTES) {
        setMessage({ ok: false, text: `${file.name} is larger than 50 MB.` });
        continue;
      }
      const path = `${organizationId}/projects/${projectId}/${FOLDER[kind]}/${crypto.randomUUID()}-${safeName(file.name)}`;
      const { error } = await supabase.storage.from("project-files").upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (error) {
        setMessage({ ok: false, text: `Could not upload ${file.name}.` });
        continue;
      }
      const result = await recordAttachment({
        project_id: projectId,
        entity_type: kind,
        entity_id: entityId,
        file_name: file.name.slice(0, 255),
        storage_path: path,
        mime_type: file.type || undefined,
        file_size: file.size,
      });
      if (!result.ok) setMessage({ ok: false, text: result.message ?? `Could not save ${file.name}.` });
      else done++;
    }
    if (done) setMessage((m) => m ?? { ok: true, text: done === 1 ? "File uploaded." : `${done} files uploaded.` });
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chooseKind && (
        <Select value={kind} onChange={(e) => setKind(e.target.value as EntityType)} aria-label="File type" className="h-8 w-36 text-xs">
          <option value="document">Document</option>
          <option value="creative">Creative</option>
          <option value="report">Report</option>
        </Select>
      )}
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        id={`upload-${entityId}`}
        onChange={(e) => e.target.files?.length && startTransition(() => upload(e.target.files!))}
      />
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => inputRef.current?.click()}>
        <Upload /> {pending ? "Uploading…" : "Upload files"}
      </Button>
      {message && <p role="status" className={message.ok ? "text-xs text-emerald-600" : "text-xs text-destructive"}>{message.text}</p>}
    </div>
  );
}
