"use client";
import { useActionState, useState } from "react";
import { Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { submitReview } from "@/modules/tasks/actions";
import { cn } from "@/lib/utils";

const DECISIONS = [
  { value: "approved", label: "Approve" },
  { value: "changes_requested", label: "Request changes" },
  { value: "rejected", label: "Reject" },
] as const;

export function ReviewForm({ projectId, taskId }: { projectId: string; taskId: string }) {
  const [state, formAction] = useActionState(submitReview.bind(null, projectId), initialActionState);
  const [decision, setDecision] = useState<(typeof DECISIONS)[number]["value"]>("approved");
  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="task_id" value={taskId} />
      <input type="hidden" name="decision" value={decision} />
      <div className="grid grid-cols-3 gap-1 rounded-md border p-0.5 text-xs" role="radiogroup" aria-label="Decision">
        {DECISIONS.map((d) => (
          <button
            key={d.value}
            type="button"
            role="radio"
            aria-checked={decision === d.value}
            onClick={() => setDecision(d.value)}
            className={cn("rounded px-2 py-1.5", decision === d.value ? "bg-primary text-primary-foreground" : "hover:bg-accent")}
          >
            {d.label}
          </button>
        ))}
      </div>
      <Field label={decision === "approved" ? "Feedback (optional)" : "What needs to change?"} name="feedback" state={state}>
        <Textarea id="feedback" name="feedback" rows={3} required={decision !== "approved"} />
      </Field>
      {decision === "approved" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="send_for_approval" className="size-4" />
          Send for client approval instead of completing
        </label>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton size="sm">Submit review</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
