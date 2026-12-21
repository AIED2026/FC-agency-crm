import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { updateTaskStatus } from "@/modules/tasks/actions";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";

export function TaskStatusForm({ taskId, status, className }: { taskId: string; status: string; className?: string }) {
  return (
    <form action={updateTaskStatus}>
      <input type="hidden" name="task_id" value={taskId} />
      <AutoSubmitSelect name="status" defaultValue={status} aria-label="Task status" className={className ?? "h-8 w-44 text-xs"}>
        {Constants.task_status.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
      </AutoSubmitSelect>
    </form>
  );
}
