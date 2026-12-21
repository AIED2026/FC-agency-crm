"use client";
import { useActionState, useEffect, useRef } from "react";
import { Input, Select } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { ORG_ROLE_LABELS } from "@/lib/permissions";
import { inviteMember } from "@/modules/team/actions";

export function InviteForm() {
  const [state, formAction] = useActionState(inviteMember, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="grid gap-3">
      <Field label="Full name" name="full_name" state={state}>
        <Input id="full_name" name="full_name" required />
      </Field>
      <Field label="Work email" name="email" state={state}>
        <Input id="email" name="email" type="email" required />
      </Field>
      <Field label="Organization role" name="role" state={state} hint="Members only see projects they're added to.">
        <Select id="role" name="role" defaultValue="member">
          {(["member", "operations_manager", "admin"] as const).map((r) => <option key={r} value={r}>{ORG_ROLE_LABELS[r]}</option>)}
        </Select>
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton size="sm" pendingLabel="Sending…">Send invitation</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
