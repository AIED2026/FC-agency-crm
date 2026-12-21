"use client";
import { useActionState, useEffect, useRef } from "react";
import { Textarea } from "@/components/ui/input";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { addComment } from "@/modules/tasks/actions";

export function CommentForm({ projectId, taskId }: { projectId: string; taskId: string }) {
  const [state, formAction] = useActionState(addComment.bind(null, projectId), initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="grid gap-2">
      <input type="hidden" name="task_id" value={taskId} />
      <Textarea name="comment" rows={3} placeholder="Write a comment… use @name to mention a teammate" required aria-label="Comment" />
      <div className="flex items-center gap-3">
        <SubmitButton size="sm" pendingLabel="Posting…">Comment</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
