"use client";
import { useActionState, useEffect, useRef } from "react";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";
import { logWork } from "@/modules/tasks/actions";

type Props = {
  today: string;
  /** Fixed project/task (task page) or a list of projects to choose from (My work). */
  projectId?: string;
  taskId?: string;
  projects?: { id: string; project_name: string }[];
};

export function WorkLogForm({ today, projectId, taskId, projects }: Props) {
  const [state, formAction] = useActionState(logWork, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={formAction} className="grid gap-3">
      {projectId ? (
        <input type="hidden" name="project_id" value={projectId} />
      ) : (
        <Field label="Project" name="project_id" state={state}>
          <Select id="project_id" name="project_id" defaultValue="" required>
            <option value="" disabled>Select a project</option>
            {projects?.map((p) => <option key={p.id} value={p.id}>{p.project_name}</option>)}
          </Select>
        </Field>
      )}
      {taskId && <input type="hidden" name="task_id" value={taskId} />}
      <Field label="What did you work on?" name="description" state={state}>
        <Textarea id="description" name="description" rows={2} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date" name="work_date" state={state}>
          <Input id="work_date" name="work_date" type="date" defaultValue={today} max={today} required />
        </Field>
        <Field label="Minutes" name="time_spent_minutes" state={state}>
          <Input id="time_spent_minutes" name="time_spent_minutes" type="number" min="1" max="1440" step="5" required />
        </Field>
        <Field label="Type" name="work_type" state={state}>
          <Select id="work_type" name="work_type" defaultValue="execution">
            {Constants.work_type.map((w) => <option key={w} value={w}>{humanize(w)}</option>)}
          </Select>
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton size="sm">Log work</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
