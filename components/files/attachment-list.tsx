import { FileText, Download } from "lucide-react";
import { deleteAttachment } from "@/modules/tasks/actions";
import { formatDateTime, humanize } from "@/lib/utilities/format";

export type AttachmentRow = {
  id: string; file_name: string; file_size: number | null; mime_type: string | null; entity_type: string;
  created_at: string; uploaded_by: string | null; uploader?: { full_name: string; email: string } | null;
};

export const ATTACHMENT_SELECT = "id, file_name, file_size, mime_type, entity_type, created_at, uploaded_by, uploader:profiles!attachments_uploaded_by_fkey(full_name, email)";

export function formatBytes(n: number | null) {
  if (n == null) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function AttachmentList({
  files, projectId, userId, canManage, timeZone, showKind = false,
}: { files: AttachmentRow[]; projectId: string; userId: string; canManage: boolean; timeZone: string; showKind?: boolean }) {
  if (files.length === 0) return <p className="text-sm text-muted-foreground">No files yet.</p>;
  return (
    <ul className="divide-y">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <a href={`/api/attachments/${f.id}`} target="_blank" rel="noopener" className="block truncate font-medium hover:underline">{f.file_name}</a>
            <p className="text-xs text-muted-foreground">
              {showKind && <>{humanize(f.entity_type)} · </>}
              {formatBytes(f.file_size)} · {f.uploader?.full_name || f.uploader?.email || "Unknown"} · {formatDateTime(f.created_at, timeZone)}
            </p>
          </div>
          <a href={`/api/attachments/${f.id}?download=1`} className="text-muted-foreground hover:text-foreground" aria-label={`Download ${f.file_name}`}>
            <Download className="size-4" />
          </a>
          {(canManage || f.uploaded_by === userId) && (
            <form action={deleteAttachment.bind(null, f.id, projectId)}>
              <button className="text-xs text-muted-foreground hover:text-destructive">Delete</button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
