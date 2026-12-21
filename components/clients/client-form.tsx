"use client";
import { useActionState } from "react";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState, type ActionState } from "@/lib/validation/forms";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";
import type { Tables } from "@/types/database";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  members: { userId: string; name: string }[];
  client?: Partial<Tables<"clients">>;
  submitLabel: string;
};

export function ClientForm({ action, members, client, submitLabel }: Props) {
  const [state, formAction] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label="Client name" name="client_name" state={state}>
          <Input id="client_name" name="client_name" defaultValue={client?.client_name ?? ""} required />
        </Field>
        <Field label="Client code" name="client_code" state={state} hint="Short unique code, e.g. ACME">
          <Input id="client_code" name="client_code" defaultValue={client?.client_code ?? ""} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Industry" name="industry" state={state}>
          <Input id="industry" name="industry" defaultValue={client?.industry ?? ""} />
        </Field>
        <Field label="Website" name="website" state={state}>
          <Input id="website" name="website" type="url" placeholder="https://" defaultValue={client?.website ?? ""} />
        </Field>
        <Field label="Status" name="status" state={state}>
          <Select id="status" name="status" defaultValue={client?.status ?? "active"}>
            {Constants.client_status.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Contact name" name="contact_name" state={state}>
          <Input id="contact_name" name="contact_name" defaultValue={client?.contact_name ?? ""} />
        </Field>
        <Field label="Contact email" name="contact_email" state={state}>
          <Input id="contact_email" name="contact_email" type="email" defaultValue={client?.contact_email ?? ""} />
        </Field>
        <Field label="Contact phone" name="contact_phone" state={state}>
          <Input id="contact_phone" name="contact_phone" defaultValue={client?.contact_phone ?? ""} />
        </Field>
      </div>
      <Field label="Account manager" name="account_manager_id" state={state}>
        <Select id="account_manager_id" name="account_manager_id" defaultValue={client?.account_manager_id ?? ""}>
          <option value="">— None —</option>
          {members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </Select>
      </Field>
      <Field label="Notes" name="notes" state={state}>
        <Textarea id="notes" name="notes" rows={4} defaultValue={client?.notes ?? ""} />
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
