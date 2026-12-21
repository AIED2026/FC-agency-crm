"use client";
import { useActionState } from "react";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";
import { updateTask } from "@/modules/tasks/actions";

type Task = {
  id: string; title: string; description: string | null; priority: string; assigned_to: string | null;
  reviewer_id: string | null; start_date: string | null; due_date: string | null; estimated_hours: number | null;
};

export function TaskEditForm({ projectId, task, assignees }: { projectId: string; task: Task; assignees: { userId: string; name: string }[] }) {
  const [state, formAction] = useActionState(updateTask.bind(null, projectId), initialActionState);
  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="task_id" value={task.id} />
      <Field label="Title" name="title" state={state}>
        <Input id="title" name="title" defaultValue={task.title} required />
      </Field>
      <Field label="Description" name="description" state={state}>
        <Textarea id="description" name="description" rows={4} defaultValue={task.description ?? ""} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Assignee" name="assigned_to" state={state}>
          <Select id="assigned_to" name="assigned_to" defaultValue={task.assigned_to ?? ""}>
            <option value="">Unassigned</option>
            {assignees.map((a) => <option key={a.userId} value={a.userId}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Reviewer" name="reviewer_id" state={state}>
          <Select id="reviewer_id" name="reviewer_id" defaultValue={task.reviewer_id ?? ""}>
            <option value="">No review</option>
            {assignees.map((a) => <option key={a.userId} value={a.userId}>{a.name}</option>)}
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Priority" name="priority" state={state}>
          <Select id="priority" name="priority" defaultValue={task.priority}>
            {Constants.priority_level.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
          </Select>
        </Field>
        <Field label="Start" name="start_date" state={state}>
          <Input id="start_date" name="start_date" type="date" defaultValue={task.start_date ?? ""} />
        </Field>
        <Field label="Due" name="due_date" state={state}>
          <Input id="due_date" name="due_date" type="date" defaultValue={task.due_date ?? ""} />
        </Field>
        <Field label="Est. hours" name="estimated_hours" state={state}>
          <Input id="estimated_hours" name="estimated_hours" type="number" min="0" step="0.25" defaultValue={task.estimated_hours ?? ""} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Save changes</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
