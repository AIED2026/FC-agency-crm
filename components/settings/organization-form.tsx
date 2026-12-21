"use client";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { updateOrganization } from "@/modules/settings/actions";

export function OrganizationForm({ name, timezone, currency }: { name: string; timezone: string; currency: string }) {
  const [state, formAction] = useActionState(updateOrganization, initialActionState);
  return (
    <form action={formAction} className="grid gap-4">
      <Field label="Organization name" name="name" state={state}>
        <Input id="name" name="name" defaultValue={name} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Timezone" name="timezone" state={state} hint="IANA name, e.g. Asia/Kolkata. Used for due dates and reports.">
          <Input id="timezone" name="timezone" defaultValue={timezone} required />
        </Field>
        <Field label="Default currency" name="currency" state={state}>
          <Input id="currency" name="currency" defaultValue={currency} maxLength={3} required className="uppercase" />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Save organization</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
