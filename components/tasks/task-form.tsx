"use client";
import { useActionState, useEffect, useRef } from "react";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";
import { createTask } from "@/modules/tasks/actions";

type Props = { projectId: string; assignees: { userId: string; name: string }[]; parentTaskId?: string; submitLabel?: string };

export function TaskForm({ projectId, assignees, parentTaskId, submitLabel = "Add task" }: Props) {
  const [state, formAction] = useActionState(createTask, initialActionState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-3">
      <input type="hidden" name="project_id" value={projectId} />
      {parentTaskId && <input type="hidden" name="parent_task_id" value={parentTaskId} />}
      <Field label="Title" name="title" state={state}>
        <Input id="title" name="title" required />
      </Field>
      <Field label="Description" name="description" state={state}>
        <Textarea id="description" name="description" rows={2} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Assignee" name="assigned_to" state={state}>
          <Select id="assigned_to" name="assigned_to" defaultValue="">
            <option value="">Unassigned</option>
            {assignees.map((a) => <option key={a.userId} value={a.userId}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Reviewer" name="reviewer_id" state={state}>
          <Select id="reviewer_id" name="reviewer_id" defaultValue="">
            <option value="">No review</option>
            {assignees.map((a) => <option key={a.userId} value={a.userId}>{a.name}</option>)}
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Priority" name="priority" state={state}>
          <Select id="priority" name="priority" defaultValue="medium">
            {Constants.priority_level.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
          </Select>
        </Field>
        <Field label="Due date" name="due_date" state={state}>
          <Input id="due_date" name="due_date" type="date" />
        </Field>
        <Field label="Est. hours" name="estimated_hours" state={state}>
          <Input id="estimated_hours" name="estimated_hours" type="number" min="0" step="0.25" />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
