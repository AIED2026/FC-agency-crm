"use client";
import { useActionState } from "react";
import { Select } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { Constants } from "@/lib/validation/constants";
import { PROJECT_ROLE_LABELS } from "@/lib/permissions";
import { addProjectMember } from "@/modules/projects/actions";

type Props = { projectId: string; candidates: { userId: string; name: string }[]; canGrantAds: boolean };

export function AddMemberForm({ projectId, candidates, canGrantAds }: Props) {
  const [state, formAction] = useActionState(addProjectMember, initialActionState);
  return (
    <form action={formAction} className="grid gap-3">
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Person" name="user_id" state={state}>
        <Select id="user_id" name="user_id" defaultValue="" required>
          <option value="" disabled>Select a team member</option>
          {candidates.map((c) => <option key={c.userId} value={c.userId}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label="Project role" name="role" state={state}>
        <Select id="role" name="role" defaultValue="contributor">
          {Constants.project_role.map((r) => <option key={r} value={r}>{PROJECT_ROLE_LABELS[r]}</option>)}
        </Select>
      </Field>
      {canGrantAds && (
        <fieldset className="grid gap-1.5 text-sm">
          <legend className="mb-1 font-medium">Advertising data</legend>
          <label className="flex items-center gap-2"><input type="checkbox" name="can_view_ads" /> Can view ads performance</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="can_export_ads" /> Can export ads data</label>
          {state.fieldErrors?.can_export_ads && <p className="text-xs text-destructive">{state.fieldErrors.can_export_ads[0]}</p>}
        </fieldset>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton size="sm">Add to project</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
