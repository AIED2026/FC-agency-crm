"use client";
import { useActionState, useEffect, useRef } from "react";
import { Input, Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { createMilestone } from "@/modules/projects/actions";

export function MilestoneForm({ projectId }: { projectId: string }) {
  const [state, formAction] = useActionState(createMilestone, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="grid gap-3">
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Title" name="title" state={state} hint="e.g. Campaign launch, Monthly report">
        <Input id="title" name="title" required />
      </Field>
      <Field label="Due date" name="due_date" state={state}>
        <Input id="due_date" name="due_date" type="date" />
      </Field>
      <Field label="Description" name="description" state={state}>
        <Textarea id="description" name="description" rows={2} />
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton size="sm">Add milestone</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
